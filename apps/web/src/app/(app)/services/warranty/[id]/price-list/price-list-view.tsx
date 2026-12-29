"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  EyeOff,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  formatDateUk,
  type WarrantyPriceListMeta,
  type WarrantyPriceListRow,
} from "@ses-helper/shared";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addPriceListRowAction,
  clearPriceListAction,
  deletePriceListRowAction,
  updatePriceListRowAction,
  type PriceListActionState,
} from "./actions";
import { ExcelImportDialog } from "./excel-import-dialog";

const PAGE_STEP = 200;

interface PriceListViewProps {
  warranty: {
    id: string;
    name: string;
    isActive: boolean;
  };
  priceList: WarrantyPriceListMeta | null;
  rows: WarrantyPriceListRow[];
  isAdmin: boolean;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function HighlightedCell({
  text,
  tokens,
}: {
  text: string;
  tokens: string[];
}) {
  if (!text) {
    return <span className="text-muted-foreground">—</span>;
  }
  if (tokens.length === 0) {
    return <>{text}</>;
  }

  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join("|")})`, "gi");
  const parts = text.split(pattern);

  return (
    <>
      {parts.map((part, idx) => {
        const isMatch = tokens.some(
          (token) => part.toLowerCase() === token.toLowerCase()
        );
        if (isMatch) {
          return (
            <mark
              key={idx}
              className="rounded-xs bg-amber-200/80 px-0.5 text-foreground dark:bg-amber-500/35"
            >
              {part}
            </mark>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
}

function PriceListRowDialog({
  mode,
  warrantyId,
  columns,
  row,
  onSuccess,
}: {
  mode: "create" | "edit";
  warrantyId: string;
  columns: string[];
  row?: WarrantyPriceListRow;
  onSuccess: (message: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [cells, setCells] = React.useState<string[]>(() =>
    columns.map((_, idx) => row?.cells[idx] ?? "")
  );
  const [isSaving, setIsSaving] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isSaving) return;
    if (nextOpen) {
      setCells(columns.map((_, idx) => row?.cells[idx] ?? ""));
      setErrorMessage(null);
    }
    setOpen(nextOpen);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving) return;

    setErrorMessage(null);
    setIsSaving(true);
    try {
      const result =
        mode === "create"
          ? await addPriceListRowAction(warrantyId, cells)
          : await updatePriceListRowAction(warrantyId, row!.id, cells);

      if (result.status === "error") {
        setErrorMessage(result.message ?? "Не вдалося зберегти позицію.");
        return;
      }

      setOpen(false);
      onSuccess(
        result.message ??
          (mode === "create" ? "Позицію додано." : "Позицію оновлено.")
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {mode === "create" ? (
          <Button type="button" size="sm" variant="outline" className="bg-card">
            <Plus className="h-3.5 w-3.5" />
            <span>Додати рядок</span>
          </Button>
        ) : (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-muted-foreground hover:text-foreground sm:h-7 sm:w-7"
            aria-label="Редагувати рядок"
            title="Редагувати рядок"
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === "create"
              ? "Нова позиція прайс-листа"
              : "Редагувати позицію"}
          </DialogTitle>
          <DialogDescription>
            Заповніть значення для колонок прайс-листа.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {errorMessage ? (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}

          {columns.map((colName, idx) => (
            <div key={idx} className="space-y-1.5">
              <Label htmlFor={`pl-cell-${mode}-${idx}`}>{colName}</Label>
              <Input
                id={`pl-cell-${mode}-${idx}`}
                type="text"
                maxLength={500}
                disabled={isSaving}
                value={cells[idx] ?? ""}
                onChange={(event) => {
                  const next = [...cells];
                  next[idx] = event.target.value;
                  setCells(next);
                }}
              />
            </div>
          ))}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => setOpen(false)}
            >
              Скасувати
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Збереження...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>{mode === "create" ? "Додати" : "Зберегти"}</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ClearPriceListDialog({
  warrantyId,
  rowCount,
  onFeedback,
}: {
  warrantyId: string;
  rowCount: number;
  onFeedback: (state: PriceListActionState) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [isClearing, setIsClearing] = React.useState(false);

  const handleClear = async () => {
    if (isClearing) return;
    setIsClearing(true);
    try {
      const result = await clearPriceListAction(warrantyId);
      onFeedback(result);
      if (result.status === "success") {
        setOpen(false);
      }
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isClearing) return;
        setOpen(nextOpen);
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="bg-card text-muted-foreground hover:border-destructive/50 hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Очистити</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Очистити прайс-лист?</DialogTitle>
          <DialogDescription>
            Буде видалено структуру колонок та всі позиції прайс-листа (
            <span className="font-medium text-foreground">{rowCount}</span>).
            Саму послугу це не видалить.
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={isClearing}
            onClick={() => setOpen(false)}
          >
            Скасувати
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isClearing}
            onClick={handleClear}
          >
            {isClearing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Очищення...</span>
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4" />
                <span>Очистити прайс</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PriceListView({
  warranty,
  priceList,
  rows,
  isAdmin,
}: PriceListViewProps) {
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const [queryOverride, setQueryOverride] = React.useState<{
    baseUrlQuery: string;
    value: string;
  } | null>(null);
  const searchQuery =
    queryOverride && queryOverride.baseUrlQuery === urlQuery
      ? queryOverride.value
      : urlQuery;
  const setSearchQuery = (nextValue: string) => {
    setQueryOverride({ baseUrlQuery: urlQuery, value: nextValue });
  };
  const [visibleCount, setVisibleCount] = React.useState(PAGE_STEP);
  const [deletingRowId, setDeletingRowId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<PriceListActionState | null>(
    null
  );

  const columns = priceList?.columns ?? [];
  const hasData = columns.length > 0 && rows.length > 0;

  const searchTokens = React.useMemo(
    () =>
      searchQuery
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter((token) => token.length > 0),
    [searchQuery]
  );

  const filteredRows = React.useMemo(() => {
    if (searchTokens.length === 0) {
      return rows;
    }
    return rows.filter((row) =>
      searchTokens.every((token) => row.searchText.includes(token))
    );
  }, [rows, searchTokens]);

  const displayedRows = React.useMemo(
    () => filteredRows.slice(0, visibleCount),
    [filteredRows, visibleCount]
  );

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setVisibleCount(PAGE_STEP);
  };

  const handleDeleteRow = async (rowId: string) => {
    if (deletingRowId) return;
    setDeletingRowId(rowId);
    try {
      const result = await deletePriceListRowAction(warranty.id, rowId);
      setFeedback(result);
    } finally {
      setDeletingRowId(null);
    }
  };

  return (
    <div className="space-y-4 animate-page-enter">
      <section className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Button
            asChild
            size="sm"
            variant="outline"
            className="h-8 bg-card px-2.5"
          >
            <Link href="/services/warranty">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Назад</span>
            </Link>
          </Button>
          <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">
            {warranty.name}
          </h1>
          <Badge variant="secondary" className="shrink-0 tabular-nums">
            Позицій: {rows.length}
          </Badge>
          {isAdmin && !warranty.isActive ? (
            <Badge
              variant="outline"
              className="shrink-0 gap-1 text-muted-foreground"
            >
              <EyeOff className="h-3 w-3" />
              <span>Прихована послуга</span>
            </Badge>
          ) : null}
        </div>

        {isAdmin ? (
          <div className="flex flex-wrap items-center gap-2">
            {columns.length > 0 ? (
              <PriceListRowDialog
                mode="create"
                warrantyId={warranty.id}
                columns={columns}
                onSuccess={(message) =>
                  setFeedback({ status: "success", message })
                }
              />
            ) : null}
            {hasData || columns.length > 0 ? (
              <ClearPriceListDialog
                warrantyId={warranty.id}
                rowCount={rows.length}
                onFeedback={setFeedback}
              />
            ) : null}
            <ExcelImportDialog
              warrantyId={warranty.id}
              hasExistingData={hasData}
              onSuccess={(message) =>
                setFeedback({ status: "success", message })
              }
            />
          </div>
        ) : null}
      </section>

      {feedback && feedback.status !== "idle" && feedback.message ? (
        <Alert
          variant={feedback.status === "error" ? "destructive" : "muted"}
        >
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      ) : null}

      {hasData ? (
        <>
          <section className="rounded-xl border border-border bg-card p-2.5 shadow-sm sm:px-3.5 dark:shadow-black/30 animate-card-enter">
            <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
              <div className="relative w-full md:max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="text"
                  value={searchQuery}
                  onChange={(event) => handleSearchChange(event.target.value)}
                  placeholder="Пошук по моделі, коду або будь-якій колонці..."
                  className={
                    searchQuery ? "h-9 pl-9 pr-9 text-sm" : "h-9 pl-9 text-sm"
                  }
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => handleSearchChange("")}
                    aria-label="Очистити пошук"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span>
                  Знайдено:{" "}
                  <strong className="font-semibold tabular-nums text-foreground">
                    {filteredRows.length}
                  </strong>{" "}
                  з {rows.length}
                </span>
                {priceList?.sourceFileName ? (
                  <span className="truncate" title={priceList.sourceFileName}>
                    Файл: {priceList.sourceFileName}
                  </span>
                ) : null}
                {priceList?.updatedAt ? (
                  <span>Оновлено: {formatDateUk(priceList.updatedAt)}</span>
                ) : null}
              </div>
            </div>
          </section>

          {filteredRows.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-card p-8 text-center">
              <p className="text-sm font-medium text-foreground">
                За запитом «{searchQuery.trim()}» нічого не знайдено
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Спробуйте ввести частину назви моделі або артикулу.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm dark:shadow-black/35">
              <div className="overflow-x-auto sm:max-h-[calc(100dvh-16rem)] sm:overflow-auto">
                <table className="w-full border-separate border-spacing-0 text-left text-sm">
                  <thead className="bg-muted sm:sticky sm:top-0 sm:z-20">
                    <tr>
                      <th className="hidden w-12 border-b border-border bg-muted px-3 py-2.5 text-xs font-semibold tabular-nums text-muted-foreground sm:sticky sm:top-0 sm:z-20 sm:table-cell">
                        #
                      </th>
                      {columns.map((col, idx) => (
                        <th
                          key={idx}
                          className={
                            idx === 0
                              ? "sticky left-0 z-30 min-w-[130px] max-w-[200px] border-b border-r border-border bg-muted px-3 py-2.5 text-xs font-semibold text-foreground shadow-[2px_0_6px_-4px_rgba(0,0,0,0.18)] sm:top-0 sm:max-w-none sm:px-3.5 dark:shadow-[2px_0_8px_-4px_rgba(0,0,0,0.55)]"
                              : "whitespace-nowrap border-b border-border bg-muted px-3 py-2.5 text-xs font-semibold text-foreground sm:sticky sm:top-0 sm:z-20 sm:px-3.5"
                          }
                        >
                          {col}
                        </th>
                      ))}
                      {isAdmin ? (
                        <th className="w-20 border-b border-border bg-muted px-3 py-2.5 text-right text-xs font-semibold text-muted-foreground sm:sticky sm:top-0 sm:z-20">
                          Дії
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="[&_tr:last-child_td]:border-b-0">
                    {displayedRows.map((row, idx) => (
                      <tr
                        key={row.id}
                        className="group/pl-row transition-colors hover:bg-accent/50"
                      >
                        <td className="hidden border-b border-border/80 px-3 py-2.5 text-xs tabular-nums text-muted-foreground sm:table-cell">
                          {idx + 1}
                        </td>
                        {columns.map((_, colIdx) => (
                          <td
                            key={colIdx}
                            className={
                              colIdx === 0
                                ? "sticky left-0 z-10 min-w-[130px] max-w-[200px] border-b border-r border-border/80 bg-card px-3 py-2.5 font-medium text-foreground shadow-[2px_0_6px_-4px_rgba(0,0,0,0.14)] sm:max-w-none sm:px-3.5 sm:font-normal dark:shadow-[2px_0_8px_-4px_rgba(0,0,0,0.5)]"
                                : "border-b border-border/80 px-3 py-2.5 text-foreground sm:px-3.5"
                            }
                          >
                            <HighlightedCell
                              text={row.cells[colIdx] ?? ""}
                              tokens={searchTokens}
                            />
                          </td>
                        ))}
                        {isAdmin ? (
                          <td className="border-b border-border/80 px-2.5 py-2 text-right sm:px-3">
                            <div className="inline-flex items-center justify-end gap-0.5">
                              <PriceListRowDialog
                                mode="edit"
                                warrantyId={warranty.id}
                                columns={columns}
                                row={row}
                                onSuccess={(message) =>
                                  setFeedback({ status: "success", message })
                                }
                              />
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                disabled={deletingRowId === row.id}
                                onClick={() => handleDeleteRow(row.id)}
                                className="h-8 w-8 text-muted-foreground hover:text-destructive sm:h-7 sm:w-7"
                                aria-label="Видалити рядок"
                                title="Видалити рядок"
                              >
                                {deletingRowId === row.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredRows.length > displayedRows.length ? (
                <div className="flex items-center justify-between border-t border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
                  <span>
                    Показано {displayedRows.length} з {filteredRows.length}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 bg-card text-xs"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_STEP)}
                  >
                    Показати ще
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-card p-10 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              Прайс-лист ще не завантажено
            </p>
            <p className="max-w-md text-xs text-muted-foreground">
              {isAdmin
                ? "Завантажте Excel-таблицю (.xlsx, .xls або .csv) з моделями та цінами — структура колонок і пошук побудуються автоматично."
                : "Прайс-лист з'явиться тут після завантаження адміністратором."}
            </p>
          </div>
          {isAdmin ? (
            <ExcelImportDialog
              warrantyId={warranty.id}
              hasExistingData={false}
              triggerLabel="Завантажити Excel-прайс"
              onSuccess={(message) =>
                setFeedback({ status: "success", message })
              }
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
