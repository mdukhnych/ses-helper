"use client";

import * as React from "react";
import {
  AlertTriangle,
  FileSpreadsheet,
  Loader2,
  Upload,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  importWarrantyPriceListAction,
  type PriceListActionState,
} from "./actions";

const EXCEL_ACCEPT =
  ".xlsx,.xls,.xlsb,.ods,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv";
const MAX_EXCEL_FILE_BYTES = 20 * 1024 * 1024;
const PREVIEW_ROW_LIMIT = 5;

interface ParsedSheetData {
  sheetName: string;
  columns: string[];
  rows: string[][];
}

interface ParsedWorkbookState {
  fileName: string;
  sheets: ParsedSheetData[];
}

interface ExcelImportDialogProps {
  warrantyId: string;
  hasExistingData: boolean;
  triggerLabel?: string;
  onSuccess: (message: string) => void;
}

function parseRawMatrixToSheet(
  sheetName: string,
  matrix: unknown[][]
): ParsedSheetData {
  if (matrix.length === 0) {
    return { sheetName, columns: [], rows: [] };
  }

  const headerRow = Array.isArray(matrix[0]) ? matrix[0] : [];

  // Визначаємо останню непорожню колонку з урахуванням заголовка та даних
  let maxColCount = headerRow.length;
  for (let r = 1; r < matrix.length; r += 1) {
    const row = matrix[r];
    if (Array.isArray(row) && row.length > maxColCount) {
      maxColCount = row.length;
    }
  }

  // Прибираємо повністю порожні хвостові колонки
  let effectiveCols = maxColCount;
  while (effectiveCols > 0) {
    const colIdx = effectiveCols - 1;
    const headerVal = String(headerRow[colIdx] ?? "").trim();
    const hasData = matrix.slice(1).some((row) => {
      if (!Array.isArray(row)) return false;
      return String(row[colIdx] ?? "").trim().length > 0;
    });
    if (headerVal || hasData) {
      break;
    }
    effectiveCols -= 1;
  }

  if (effectiveCols === 0) {
    return { sheetName, columns: [], rows: [] };
  }

  const columns: string[] = [];
  for (let c = 0; c < effectiveCols; c += 1) {
    const rawHeader = String(headerRow[c] ?? "").trim();
    columns.push(rawHeader || `Колонка ${c + 1}`);
  }

  const rows: string[][] = [];
  for (let r = 1; r < matrix.length; r += 1) {
    const rawRow = Array.isArray(matrix[r]) ? matrix[r] : [];
    const cells: string[] = [];
    let hasNonEmpty = false;
    for (let c = 0; c < effectiveCols; c += 1) {
      const value = String(rawRow[c] ?? "").trim();
      if (value) hasNonEmpty = true;
      cells.push(value);
    }
    if (hasNonEmpty) {
      rows.push(cells);
    }
  }

  return { sheetName, columns, rows };
}

export function ExcelImportDialog({
  warrantyId,
  hasExistingData,
  triggerLabel,
  onSuccess,
}: ExcelImportDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [workbook, setWorkbook] = React.useState<ParsedWorkbookState | null>(
    null
  );
  const [selectedSheetIndex, setSelectedSheetIndex] = React.useState(0);
  const [isParsing, setIsParsing] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const activeSheet = workbook?.sheets[selectedSheetIndex] ?? null;

  const resetDialogState = () => {
    setWorkbook(null);
    setSelectedSheetIndex(0);
    setErrorMessage(null);
    setIsParsing(false);
    setIsSaving(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (isParsing || isSaving)) {
      return;
    }
    if (!nextOpen) {
      resetDialogState();
    }
    setOpen(nextOpen);
  };

  const handleFileSelect = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    setErrorMessage(null);
    setWorkbook(null);
    setSelectedSheetIndex(0);

    if (!file) {
      return;
    }

    if (file.size <= 0 || file.size > MAX_EXCEL_FILE_BYTES) {
      setErrorMessage("Розмір файлу має бути від 1 байта до 20 МБ.");
      event.target.value = "";
      return;
    }

    setIsParsing(true);
    try {
      const XLSX = await import("xlsx");
      const buffer = await file.arrayBuffer();
      const parsedWb = XLSX.read(buffer, {
        type: "array",
        raw: false,
      });

      const sheets: ParsedSheetData[] = parsedWb.SheetNames.map((name) => {
        const ws = parsedWb.Sheets[name];
        const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
          header: 1,
          raw: false,
          defval: "",
        });
        return parseRawMatrixToSheet(name, matrix);
      });

      const firstNonEmptyIdx = sheets.findIndex(
        (sheet) => sheet.columns.length > 0 && sheet.rows.length > 0
      );

      if (sheets.length === 0 || firstNonEmptyIdx === -1) {
        setErrorMessage(
          "У файлі не знайдено таблиці з даними. Перевірте, що в 1-му рядку вказані назви колонок, а нижче — позиції прайсу."
        );
        return;
      }

      setWorkbook({
        fileName: file.name,
        sheets,
      });
      setSelectedSheetIndex(firstNonEmptyIdx);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Не вдалося прочитати файл.";
      setErrorMessage(
        `Помилка читання Excel-файлу (${message}). Перевірте формат (.xlsx, .xls, .csv).`
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleImport = async () => {
    if (!workbook || !activeSheet || isSaving) {
      return;
    }
    if (activeSheet.columns.length === 0 || activeSheet.rows.length === 0) {
      setErrorMessage("Обраний аркуш не містить даних для імпорту.");
      return;
    }

    setErrorMessage(null);
    setIsSaving(true);
    try {
      const result: PriceListActionState = await importWarrantyPriceListAction({
        warrantyId,
        sourceFileName: workbook.fileName,
        sheetName: activeSheet.sheetName,
        columns: activeSheet.columns,
        rows: activeSheet.rows,
      });

      if (result.status === "error") {
        setErrorMessage(result.message ?? "Не вдалося зберегти прайс-лист.");
        return;
      }

      resetDialogState();
      setOpen(false);
      onSuccess(result.message ?? "Прайс-лист успішно імпортовано.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Сталася помилка під час збереження прайс-листа."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" size="sm">
          <FileSpreadsheet className="h-4 w-4" />
          <span>
            {triggerLabel ??
              (hasExistingData ? "Оновити з Excel" : "Завантажити Excel")}
          </span>
        </Button>
      </DialogTrigger>

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Імпорт прайс-листа з Excel</DialogTitle>
          <DialogDescription>
            Підтримуються сучасні та старі формати таблиць: .xlsx, .xls, .xlsb,
            .ods та .csv (до 20 МБ).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Alert variant="muted">
            <AlertDescription className="flex items-start gap-2 text-xs leading-relaxed">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong className="font-semibold text-foreground">
                  Зверніть увагу:
                </strong>{" "}
                перший рядок таблиці завжди використовується як{" "}
                <strong className="font-semibold text-foreground">
                  назви колонок
                </strong>{" "}
                (шапка прайс-листа), а всі наступні рядки — як позиції моделей.
                {hasExistingData
                  ? " Імпорт нового файлу повністю замінить поточний прайс-лист."
                  : ""}
              </span>
            </AlertDescription>
          </Alert>

          {errorMessage ? (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="excel-price-file">Файл Excel (.xlsx, .xls, .csv)</Label>
            <input
              ref={fileInputRef}
              id="excel-price-file"
              type="file"
              accept={EXCEL_ACCEPT}
              onChange={handleFileSelect}
              disabled={isParsing || isSaving}
              className="block w-full cursor-pointer rounded-md border border-input bg-background px-3 py-2 text-xs text-muted-foreground file:mr-3 file:cursor-pointer file:rounded-sm file:border-0 file:bg-secondary file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-secondary-foreground hover:file:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          {isParsing ? (
            <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-4 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Читання структури таблиці...</span>
            </div>
          ) : null}

          {workbook && activeSheet ? (
            <div className="space-y-3 rounded-lg border bg-muted/30 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary">
                    Колонок: {activeSheet.columns.length}
                  </Badge>
                  <Badge variant="secondary">
                    Рядків: {activeSheet.rows.length}
                  </Badge>
                </div>

                {workbook.sheets.length > 1 ? (
                  <div className="flex items-center gap-2">
                    <Label
                      htmlFor="excel-sheet-select"
                      className="text-xs text-muted-foreground"
                    >
                      Аркуш:
                    </Label>
                    <select
                      id="excel-sheet-select"
                      value={selectedSheetIndex}
                      disabled={isSaving}
                      onChange={(event) =>
                        setSelectedSheetIndex(Number(event.target.value))
                      }
                      className="h-8 rounded-md border border-input bg-background px-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {workbook.sheets.map((sheet, idx) => (
                        <option key={`${sheet.sheetName}-${idx}`} value={idx}>
                          {sheet.sheetName} ({sheet.rows.length})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>

              {activeSheet.columns.length === 0 ||
              activeSheet.rows.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  На обраному аркуші немає рядків даних після першого рядка.
                </p>
              ) : (
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">
                    Попередній перегляд (перші{" "}
                    {Math.min(PREVIEW_ROW_LIMIT, activeSheet.rows.length)} з{" "}
                    {activeSheet.rows.length}):
                  </p>
                  <div className="overflow-x-auto rounded-md border bg-card">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="border-b bg-muted/60">
                        <tr>
                          {activeSheet.columns.map((col, idx) => (
                            <th
                              key={idx}
                              className="whitespace-nowrap px-3 py-2 font-semibold text-foreground"
                            >
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {activeSheet.rows
                          .slice(0, PREVIEW_ROW_LIMIT)
                          .map((cells, rIdx) => (
                            <tr key={rIdx}>
                              {cells.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="max-w-[240px] truncate px-3 py-1.5 text-foreground"
                                  title={cell}
                                >
                                  {cell || "—"}
                                </td>
                              ))}
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={isParsing || isSaving}
            onClick={() => handleOpenChange(false)}
          >
            Скасувати
          </Button>
          <Button
            type="button"
            disabled={
              isParsing ||
              isSaving ||
              !activeSheet ||
              activeSheet.columns.length === 0 ||
              activeSheet.rows.length === 0
            }
            onClick={handleImport}
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Імпорт...</span>
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                <span>
                  {hasExistingData
                    ? "Замінити прайс-лист"
                    : "Імпортувати прайс-лист"}
                </span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
