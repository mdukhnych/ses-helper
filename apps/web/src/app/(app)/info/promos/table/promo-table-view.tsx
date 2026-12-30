"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Columns3,
  EyeOff,
  FileSpreadsheet,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import {
  PROMO_TABLE_COLORS,
  PROMO_TABLE_COLOR_LABELS,
  type PromoTableColor,
  type PromoTableColumnStyle,
  type PromoTableRow,
  type PromoTableSheet,
  type StoredFileMeta,
} from "@ses-helper/shared";
import {
  FilePreviewModal,
  type PreviewFileSource,
} from "@/components/files/file-viewer-dialog";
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
import { AppSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  clearAllPromoTableSheetsAction,
  createEmptyPromoTableSheetAction,
  deletePromoTableRowAction,
  deletePromoTableSheetAction,
  renamePromoTableSheetAction,
  updatePromoTableColumnsAction,
  upsertPromoTableRowAction,
  type PromoTableActionState,
} from "./actions";
import { PromoTableImportDialog } from "./promo-table-import-dialog";

const PAGE_STEP = 200;
/** Мінімальна довжина повторюваного тексту промо/умов, при якій сусідні рядки візуально зливаються в один `rowSpan`. */
const MIN_MERGE_TEXT_LENGTH = 22;

/**
 * Непрозорі кольори заголовків колонок (безпечні для sticky-шапки, адаптовані під Light і Dark теми).
 */
const HEADER_COLOR_CLASS: Record<PromoTableColor, string> = {
  none: "bg-muted text-foreground",
  lime: "bg-[#c9f38b] text-zinc-950 dark:bg-[#2a3f1f] dark:text-lime-100",
  blue: "bg-[#5b9bd5] text-white dark:bg-[#1e3a63] dark:text-blue-100",
  red: "bg-[#d9534f] text-white dark:bg-[#5c2328] dark:text-red-100",
  green: "bg-[#22c55e] text-zinc-950 dark:bg-[#184725] dark:text-green-100",
  sky: "bg-[#b4c6e7] text-zinc-950 dark:bg-[#1d344e] dark:text-sky-100",
  slate: "bg-[#6e747c] text-white dark:bg-[#32363e] dark:text-zinc-100",
  emerald: "bg-[#548235] text-white dark:bg-[#1e4028] dark:text-emerald-100",
  pink: "bg-[#d995a8] text-zinc-950 dark:bg-[#4e2638] dark:text-pink-100",
  amber: "bg-[#f6d06b] text-zinc-950 dark:bg-[#4a3918] dark:text-amber-100",
  violet: "bg-[#b9a0e6] text-zinc-950 dark:bg-[#382756] dark:text-violet-100",
};

/**
 * Непрозорі кольори тіла колонки (наприклад, стовпці банків розстрочки).
 */
const BODY_COLOR_CLASS: Record<PromoTableColor, string> = {
  none: "bg-card text-foreground",
  lime: "bg-[#eaf9d1] text-zinc-950 dark:bg-[#202e19] dark:text-lime-100",
  blue: "bg-[#dcebfa] text-zinc-950 dark:bg-[#192b46] dark:text-blue-100",
  red: "bg-[#e36c68] text-zinc-950 dark:bg-[#4a1e23] dark:text-red-100",
  green: "bg-[#3dd65c] text-zinc-950 dark:bg-[#153a20] dark:text-green-100",
  sky: "bg-[#ccd9ef] text-zinc-950 dark:bg-[#1a2c42] dark:text-sky-100",
  slate: "bg-[#888e96] text-zinc-950 dark:bg-[#2c3037] dark:text-zinc-100",
  emerald: "bg-[#6c9a4c] text-zinc-950 dark:bg-[#1a3622] dark:text-emerald-100",
  pink: "bg-[#e1a7b7] text-zinc-950 dark:bg-[#402030] dark:text-pink-100",
  amber: "bg-[#f9df8e] text-zinc-950 dark:bg-[#3d3015] dark:text-amber-100",
  violet: "bg-[#d4c2f2] text-zinc-950 dark:bg-[#2d2045] dark:text-violet-100",
};

/**
 * М'яка підсвітка виділених рядків (наприклад, окрема лінійка моделей як Fold 7).
 */
const ROW_TINT_CLASS: Record<PromoTableColor, string> = {
  none: "bg-card text-foreground",
  lime: "bg-[#f1fbe1] text-zinc-950 dark:bg-[#1e2a18] dark:text-lime-50",
  blue: "bg-[#e6f0fc] text-zinc-950 dark:bg-[#162438] dark:text-blue-50",
  red: "bg-[#fce8e8] text-zinc-950 dark:bg-[#32191c] dark:text-red-50",
  green: "bg-[#e5f8ea] text-zinc-950 dark:bg-[#152c1d] dark:text-green-50",
  sky: "bg-[#e4f0fb] text-zinc-950 dark:bg-[#172638] dark:text-sky-50",
  slate: "bg-[#eceef2] text-zinc-950 dark:bg-[#25282e] dark:text-zinc-100",
  emerald: "bg-[#e7f5ea] text-zinc-950 dark:bg-[#172c1e] dark:text-emerald-50",
  pink: "bg-[#f9e9ef] text-zinc-950 dark:bg-[#301b26] dark:text-pink-50",
  amber: "bg-[#fdf4d7] text-zinc-950 dark:bg-[#302614] dark:text-amber-50",
  violet: "bg-[#f1eafc] text-zinc-950 dark:bg-[#251b38] dark:text-violet-50",
};

const COLOR_DOT_CLASS: Record<PromoTableColor, string> = {
  none: "border border-border bg-background",
  lime: "bg-[#b8eb6c]",
  blue: "bg-[#5b9bd5]",
  red: "bg-[#d9534f]",
  green: "bg-[#22c55e]",
  sky: "bg-[#8fb4e3]",
  slate: "bg-[#6e747c]",
  emerald: "bg-[#548235]",
  pink: "bg-[#d995a8]",
  amber: "bg-[#f6d06b]",
  violet: "bg-[#b9a0e6]",
};

interface PromoTableViewProps {
  sheets: PromoTableSheet[];
  rowsBySheetId: Record<string, PromoTableRow[]>;
  isAdmin: boolean;
  promosPageTitle: string;
  isSectionHidden?: boolean;
}

type ColumnAlign = "left" | "center" | "right";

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
    return null;
  }
  if (tokens.length === 0) {
    return <>{text}</>;
  }
  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join("|")})`, "gi");
  const parts = text.split(pattern);

  return (
    <>
      {parts.map((part, idx) => {
        const matched = tokens.some(
          (token) => part.toLowerCase() === token.toLowerCase()
        );
        return matched ? (
          <mark
            key={idx}
            className="rounded-xs bg-amber-300/80 px-0.5 text-zinc-950 dark:bg-amber-400/45 dark:text-white"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        );
      })}
    </>
  );
}

/**
 * Автоматично визначає, яку колонку закріплювати ліворуч при горизонтальному скролі:
 * якщо перша колонка — це Дата/Період, а друга — Модель/Товар, закріплюємо саме Модель.
 */
function detectStickyColumnIndex(columns: string[]): number {
  if (columns.length < 2) return 0;
  const col0 = columns[0].trim().toLowerCase();
  const col1 = columns[1].trim().toLowerCase();
  const firstIsDateOrIdx = /^(дата|період|date|№|#)$/.test(col0);
  const secondIsModel = /(модел|товар|найменув|назв|пристр|model|наимен)/.test(
    col1
  );
  return firstIsDateOrIdx && secondIsModel ? 1 : 0;
}

/**
 * Якщо аркуш ще не має збережених кольорів (наприклад, імпортований до оновлення),
 * акуратно підставляє фірмові кольори впізнаваних банківських та промо-колонок.
 */
function resolveEffectiveColumnStyles(
  columns: string[],
  savedStyles: PromoTableColumnStyle[]
): PromoTableColumnStyle[] {
  const hasAnySavedColor = savedStyles.some(
    (style) => style.headerColor !== "none" || style.bodyColor !== "none"
  );

  if (hasAnySavedColor) {
    return columns.map((_, idx) => ({
      headerColor: savedStyles[idx]?.headerColor ?? "none",
      bodyColor: savedStyles[idx]?.bodyColor ?? "none",
    }));
  }

  let matchedBankCount = 0;
  const inferred: PromoTableColumnStyle[] = columns.map((col) => {
    const lower = col.trim().toLowerCase();
    if (lower === "visa") {
      matchedBankCount += 1;
      return { headerColor: "blue", bodyColor: "none" };
    }
    if (lower.includes("пумб") || lower.includes("pumb")) {
      matchedBankCount += 1;
      return { headerColor: "red", bodyColor: "red" };
    }
    if (lower.includes("отп") || lower.includes("otp")) {
      matchedBankCount += 1;
      return { headerColor: "green", bodyColor: "green" };
    }
    if (lower.includes("sense") || lower.includes("сенс")) {
      matchedBankCount += 1;
      return { headerColor: "sky", bodyColor: "sky" };
    }
    if (lower.includes("моно") || lower.includes("mono")) {
      matchedBankCount += 1;
      return { headerColor: "slate", bodyColor: "slate" };
    }
    if (lower.includes("приват") || lower.includes("privat")) {
      matchedBankCount += 1;
      return { headerColor: "emerald", bodyColor: "emerald" };
    }
    if (
      lower.includes("а банк") ||
      lower.includes("а-банк") ||
      lower.includes("abank")
    ) {
      matchedBankCount += 1;
      return { headerColor: "pink", bodyColor: "pink" };
    }
    if (lower.includes("ідея") || lower.includes("idea")) {
      matchedBankCount += 1;
      return { headerColor: "amber", bodyColor: "amber" };
    }
    return { headerColor: "none", bodyColor: "none" };
  });

  // Якщо виявлено банківські колонки прайс-матриці — підсвічуємо решту заголовків салатовим, як у шапці Excel
  if (matchedBankCount >= 2) {
    return inferred.map((style) =>
      style.headerColor === "none"
        ? { headerColor: "lime", bodyColor: "none" }
        : style
    );
  }

  return inferred;
}

/**
 * Автоматичне вирівнювання колонок (ціни — по правому краю, короткі значення/банки — по центру, моделі — по лівому).
 */
function detectColumnAlignments(
  columns: string[],
  rows: PromoTableRow[],
  stickyColIdx: number
): ColumnAlign[] {
  return columns.map((col, cIdx) => {
    if (cIdx === stickyColIdx) return "left";

    const lower = col.trim().toLowerCase();
    if (/(ррц|ціна|знижк|варт|price)/.test(lower)) {
      return "right";
    }
    if (/(модел|товар|найменув|назв|пристр)/.test(lower)) {
      return "left";
    }
    if (/(подарун|умов|механік|опис|приміт)/.test(lower)) {
      return "center";
    }

    const nonEmpty = rows
      .map((r) => (r.cells[cIdx] ?? "").trim())
      .filter(Boolean)
      .slice(0, 40);

    if (nonEmpty.length === 0) return "center";

    const priceLikeCount = nonEmpty.filter((v) =>
      /^\d{1,3}(\s\d{3})+([.,]\d+)?$/.test(v)
    ).length;
    if (priceLikeCount / nonEmpty.length >= 0.6) {
      return "right";
    }

    const shortCount = nonEmpty.filter((v) => v.length <= 12).length;
    if (shortCount / nonEmpty.length >= 0.75) {
      return "center";
    }

    return "left";
  });
}

/**
 * Обчислює вертикальне об'єднання (`rowSpan`) сусідніх ідентичних довгих промо-комірок
 * та індекси рядків, де починається новий промо-блок (для виразної роздільної межі).
 */
function computeExcelRowSpanLayout(
  columns: string[],
  rows: PromoTableRow[],
  stickyColIdx: number
): {
  spans: number[][];
  groupBreakRows: Set<number>;
} {
  const rowCount = rows.length;
  const colCount = columns.length;
  const spans: number[][] = Array.from({ length: rowCount }, () =>
    Array.from({ length: colCount }, () => 1)
  );
  const groupBreakRows = new Set<number>();

  for (let c = 0; c < colCount; c += 1) {
    if (c === stickyColIdx || c === 0) continue;

    let r = 0;
    while (r < rowCount) {
      const value = (rows[r].cells[c] ?? "").trim();
      if (value.length < MIN_MERGE_TEXT_LENGTH) {
        r += 1;
        continue;
      }

      let end = r + 1;
      while (end < rowCount && (rows[end].cells[c] ?? "").trim() === value) {
        end += 1;
      }

      const spanLen = end - r;
      if (spanLen > 1) {
        spans[r][c] = spanLen;
        for (let k = r + 1; k < end; k += 1) {
          spans[k][c] = 0;
        }
        if (r > 0) {
          groupBreakRows.add(r);
        }
        if (end < rowCount) {
          groupBreakRows.add(end);
        }
      }

      r = end;
    }
  }

  return { spans, groupBreakRows };
}

function CreateBlankSheetDialog({
  onSuccess,
}: {
  onSuccess: (state: PromoTableActionState) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [columnsInput, setColumnsInput] = React.useState(
    "Дата, Модель, Short, РРЦ, Знижка, Промо ціна, Подарунок/АСС Промо"
  );
  const [isPending, setIsPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Вкажіть назву аркуша.");
      return;
    }
    const cols = columnsInput
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);

    setIsPending(true);
    try {
      const res = await createEmptyPromoTableSheetAction(trimmedName, cols);
      if (res.status === "error") {
        setError(res.message);
        return;
      }
      setName("");
      setOpen(false);
      onSuccess(res);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="bg-card">
          <Plus className="h-3.5 w-3.5" />
          <span>Аркуш</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Новий порожній аркуш</DialogTitle>
          <DialogDescription>
            Створіть окрему вкладку для категорії або промо-періоду, щоб потім
            заповнити її вручну або імпортом.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="blank-sheet-name">Назва аркуша</Label>
            <Input
              id="blank-sheet-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Наприклад: Смартфони S-серія"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="blank-sheet-cols">Колонки (через кому)</Label>
            <Input
              id="blank-sheet-cols"
              value={columnsInput}
              onChange={(e) => setColumnsInput(e.target.value)}
              placeholder="Дата, Модель, Short, РРЦ, Знижка, Промо ціна"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setOpen(false)}
            >
              Скасувати
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>Створити</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RenameSheetDialog({
  sheet,
  onSuccess,
}: {
  sheet: PromoTableSheet;
  onSuccess: (state: PromoTableActionState) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState(sheet.name);
  const [isPending, setIsPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setName(sheet.name);
      setError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsPending(true);
    try {
      const res = await renamePromoTableSheetAction(sheet.id, name);
      if (res.status === "error") {
        setError(res.message);
        return;
      }
      setOpen(false);
      onSuccess(res);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 bg-card px-2 text-xs"
          title="Перейменувати поточний аркуш"
        >
          <Pencil className="h-3 w-3" />
          <span className="hidden sm:inline">Назва</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Перейменувати аркуш</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="rename-sheet-input">Нова назва</Label>
            <Input
              id="rename-sheet-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setOpen(false)}
            >
              Скасувати
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>Зберегти</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditColumnsDialog({
  sheet,
  effectiveStyles,
  onSuccess,
}: {
  sheet: PromoTableSheet;
  effectiveStyles: PromoTableColumnStyle[];
  onSuccess: (state: PromoTableActionState) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [cols, setCols] = React.useState<string[]>(sheet.columns);
  const [styles, setStyles] =
    React.useState<PromoTableColumnStyle[]>(effectiveStyles);
  const [isPending, setIsPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const colorOptions = React.useMemo(
    () =>
      PROMO_TABLE_COLORS.map((color) => ({
        value: color,
        label: PROMO_TABLE_COLOR_LABELS[color],
      })),
    []
  );

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setCols(sheet.columns.length > 0 ? [...sheet.columns] : ["Колонка 1"]);
      setStyles(
        sheet.columns.length > 0
          ? effectiveStyles.map((s) => ({ ...s }))
          : [{ headerColor: "none", bodyColor: "none" }]
      );
      setError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsPending(true);
    try {
      const res = await updatePromoTableColumnsAction(sheet.id, cols, styles);
      if (res.status === "error") {
        setError(res.message);
        return;
      }
      setOpen(false);
      onSuccess(res);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 bg-card px-2 text-xs"
          title="Редагувати заголовки та кольори колонок"
        >
          <Columns3 className="h-3 w-3" />
          <span className="hidden sm:inline">Колонки</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Колонки та кольори «{sheet.name}»</DialogTitle>
          <DialogDescription>
            Налаштуйте назви, колір шапки та колір заливки тіла кожної колонки.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid grid-cols-[1fr_7.5rem_7.5rem_2rem] gap-2 px-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            <span>Назва колонки</span>
            <span>Колір шапки</span>
            <span>Колір стовпця</span>
            <span />
          </div>

          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {cols.map((col, idx) => {
              const style = styles[idx] ?? {
                headerColor: "none" as PromoTableColor,
                bodyColor: "none" as PromoTableColor,
              };
              return (
                <div
                  key={idx}
                  className="grid grid-cols-[1fr_7.5rem_7.5rem_2rem] items-center gap-2"
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "h-3 w-3 shrink-0 rounded-full",
                        COLOR_DOT_CLASS[
                          style.bodyColor !== "none"
                            ? style.bodyColor
                            : style.headerColor
                        ]
                      )}
                    />
                    <Input
                      value={col}
                      onChange={(e) =>
                        setCols((prev) =>
                          prev.map((c, i) => (i === idx ? e.target.value : c))
                        )
                      }
                      className="h-8 text-xs sm:text-sm"
                    />
                  </div>

                  <AppSelect
                    ariaLabel={`Колір шапки колонки ${col}`}
                    size="xs"
                    value={style.headerColor}
                    onValueChange={(nextColor) =>
                      setStyles((prev) =>
                        prev.map((s, i) =>
                          i === idx
                            ? {
                                ...s,
                                headerColor: nextColor as PromoTableColor,
                              }
                            : s
                        )
                      )
                    }
                    className="w-full"
                    options={colorOptions}
                  />

                  <AppSelect
                    ariaLabel={`Колір стовпця ${col}`}
                    size="xs"
                    value={style.bodyColor}
                    onValueChange={(nextColor) =>
                      setStyles((prev) =>
                        prev.map((s, i) =>
                          i === idx
                            ? { ...s, bodyColor: nextColor as PromoTableColor }
                            : s
                        )
                      )
                    }
                    className="w-full"
                    options={colorOptions}
                  />

                  {cols.length > 1 ? (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => {
                        setCols((prev) => prev.filter((_, i) => i !== idx));
                        setStyles((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      aria-label={`Видалити колонку ${idx + 1}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  ) : (
                    <span />
                  )}
                </div>
              );
            })}
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            className="w-full"
            disabled={cols.length >= 30}
            onClick={() => {
              setCols((prev) => [...prev, `Колонка ${prev.length + 1}`]);
              setStyles((prev) => [
                ...prev,
                { headerColor: "none", bodyColor: "none" },
              ]);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Додати колонку</span>
          </Button>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setOpen(false)}
            >
              Скасувати
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>Зберегти</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PromoTableRowDialog({
  sheet,
  row,
  trigger,
  onSuccess,
}: {
  sheet: PromoTableSheet;
  row?: PromoTableRow;
  trigger: React.ReactNode;
  onSuccess: (state: PromoTableActionState) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [cells, setCells] = React.useState<string[]>([]);
  const [rowColor, setRowColor] = React.useState<PromoTableColor>("none");
  const [isPending, setIsPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const colorOptions = React.useMemo(
    () =>
      PROMO_TABLE_COLORS.map((color) => ({
        value: color,
        label: PROMO_TABLE_COLOR_LABELS[color],
      })),
    []
  );

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setCells(sheet.columns.map((_, idx) => row?.cells[idx] ?? ""));
      setRowColor(row?.rowColor ?? "none");
      setError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsPending(true);
    try {
      const res = await upsertPromoTableRowAction({
        sheetId: sheet.id,
        rowId: row?.id,
        cells,
        rowColor,
      });
      if (res.status === "error") {
        setError(res.message);
        return;
      }
      setOpen(false);
      onSuccess(res);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {row ? "Редагувати рядок" : "Новий рядок таблиці"}
          </DialogTitle>
          <DialogDescription>Аркуш «{sheet.name}»</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">
              Виділення рядка кольором
            </Label>
            <AppSelect
              ariaLabel="Колір виділення рядка"
              size="sm"
              value={rowColor}
              onValueChange={(next) => setRowColor(next as PromoTableColor)}
              className="w-full"
              options={colorOptions}
            />
          </div>

          <div className="max-h-[50dvh] space-y-2.5 overflow-y-auto pr-1">
            {sheet.columns.map((col, idx) => (
              <div key={idx} className="space-y-1">
                <Label
                  htmlFor={`row-cell-${idx}`}
                  className="text-xs text-muted-foreground"
                >
                  {col}
                </Label>
                <Input
                  id={`row-cell-${idx}`}
                  value={cells[idx] ?? ""}
                  onChange={(e) =>
                    setCells((prev) =>
                      prev.map((val, cIdx) =>
                        cIdx === idx ? e.target.value : val
                      )
                    )
                  }
                  className="h-8 text-sm"
                />
              </div>
            ))}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setOpen(false)}
            >
              Скасувати
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>{row ? "Зберегти" : "Додати"}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ClearAllSheetsDialog({
  sheetsCount,
  totalRowsCount,
  onSuccess,
}: {
  sheetsCount: number;
  totalRowsCount: number;
  onSuccess: (state: PromoTableActionState) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [isPending, setIsPending] = React.useState(false);

  const handleConfirm = async () => {
    setIsPending(true);
    try {
      const res = await clearAllPromoTableSheetsAction();
      setOpen(false);
      onSuccess(res);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={sheetsCount === 0}
          className="bg-card text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Очистити</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Очистити всю таблицю акцій?</DialogTitle>
          <DialogDescription>
            Буде безповоротно видалено всі аркуші (
            <strong className="text-foreground">{sheetsCount}</strong>) та всі
            рядки (
            <strong className="text-foreground">{totalRowsCount}</strong>) разом
            із збереженими оригіналами скріншотів.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => setOpen(false)}
          >
            Скасувати
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isPending}
            onClick={() => void handleConfirm()}
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>Видалити все</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Компактна Excel-таблиця одного аркуша з об'єднаними промо-комірками (`rowSpan`),
 * роздільниками груп, кольорами колонок/рядків і закріпленням колонки моделі.
 */
function ExcelPromoDataTable({
  sheet,
  rows,
  searchTokens,
  isAdmin,
  deletingRowId,
  onActionResult,
  onDeleteRow,
  maxHeightClass,
}: {
  sheet: PromoTableSheet;
  rows: PromoTableRow[];
  searchTokens: string[];
  isAdmin: boolean;
  deletingRowId: string | null;
  onActionResult: (res: PromoTableActionState) => void;
  onDeleteRow: (sheetId: string, rowId: string) => void;
  maxHeightClass?: string;
}) {
  const stickyColIdx = React.useMemo(
    () => detectStickyColumnIndex(sheet.columns),
    [sheet.columns]
  );

  const effectiveStyles = React.useMemo(
    () => resolveEffectiveColumnStyles(sheet.columns, sheet.columnStyles),
    [sheet.columns, sheet.columnStyles]
  );

  const columnAligns = React.useMemo(
    () => detectColumnAlignments(sheet.columns, rows, stickyColIdx),
    [sheet.columns, rows, stickyColIdx]
  );

  const { spans, groupBreakRows } = React.useMemo(
    () => computeExcelRowSpanLayout(sheet.columns, rows, stickyColIdx),
    [sheet.columns, rows, stickyColIdx]
  );

  return (
    <div
      className={cn(
        "overflow-x-auto",
        maxHeightClass ?? "md:max-h-[calc(100dvh-15.5rem)] md:overflow-auto"
      )}
    >
      <table className="w-full border-separate border-spacing-0 text-left text-[11.5px] leading-tight sm:text-xs">
        <thead className="sticky top-0 z-20">
          <tr>
            {sheet.columns.map((col, cIdx) => {
              const style = effectiveStyles[cIdx] ?? {
                headerColor: "none" as PromoTableColor,
                bodyColor: "none" as PromoTableColor,
              };
              const isStickyCol = cIdx === stickyColIdx;
              const align = columnAligns[cIdx] ?? "center";

              return (
                <th
                  key={cIdx}
                  className={cn(
                    "sticky top-0 border-b-2 border-r border-foreground/20 px-2 py-2 font-semibold leading-snug last:border-r-0 dark:border-border",
                    HEADER_COLOR_CLASS[style.headerColor],
                    align === "right"
                      ? "text-right"
                      : align === "left"
                        ? "text-left"
                        : "text-center",
                    isStickyCol
                      ? "left-0 z-30 min-w-[145px] max-w-[210px] shadow-[2px_0_6px_-4px_rgba(0,0,0,0.22)] sm:max-w-none dark:shadow-[2px_0_8px_-4px_rgba(0,0,0,0.65)]"
                      : "z-20"
                  )}
                >
                  <span className="line-clamp-2">{col}</span>
                </th>
              );
            })}
            {isAdmin ? (
              <th className="sticky top-0 z-20 w-16 border-b-2 border-foreground/20 bg-muted px-1.5 py-2 text-center font-semibold text-muted-foreground dark:border-border">
                Дії
              </th>
            ) : null}
          </tr>
        </thead>

        <tbody>
          {rows.map((row, rIdx) => {
            const isGroupStart = groupBreakRows.has(rIdx);
            const rowTint = row.rowColor ?? "none";

            return (
              <tr key={row.id} className="group">
                {sheet.columns.map((_, cIdx) => {
                  const span = spans[rIdx]?.[cIdx] ?? 1;
                  if (span === 0) {
                    return null;
                  }

                  const isMerged = span > 1;
                  const isStickyCol = cIdx === stickyColIdx;
                  const style = effectiveStyles[cIdx] ?? {
                    headerColor: "none" as PromoTableColor,
                    bodyColor: "none" as PromoTableColor,
                  };
                  const align = isMerged
                    ? "center"
                    : (columnAligns[cIdx] ?? "center");
                  const cellValue = row.cells[cIdx] ?? "";

                  const isNeutralCell =
                    style.bodyColor === "none" && rowTint === "none";

                  const bgClass =
                    style.bodyColor !== "none"
                      ? cn(
                          BODY_COLOR_CLASS[style.bodyColor],
                          !isMerged &&
                            "group-hover:brightness-[0.87] group-hover:saturate-125 dark:group-hover:brightness-125"
                        )
                      : rowTint !== "none" && !isMerged
                        ? cn(
                            ROW_TINT_CLASS[rowTint],
                            "group-hover:brightness-[0.93] dark:group-hover:brightness-125"
                          )
                        : isMerged
                          ? "bg-card text-foreground"
                          : "bg-card text-foreground group-hover:bg-[#dbeafe] dark:group-hover:bg-[#1e324a]";

                  const hoverRailClass = isMerged
                    ? ""
                    : isStickyCol
                      ? "group-hover:shadow-[inset_0_2px_0_0_#2563eb,inset_0_-2px_0_0_#2563eb,2px_0_6px_-4px_rgba(0,0,0,0.22)] dark:group-hover:shadow-[inset_0_2px_0_0_#60a5fa,inset_0_-2px_0_0_#60a5fa,2px_0_8px_-4px_rgba(0,0,0,0.7)]"
                      : cIdx === 0
                        ? "group-hover:shadow-[inset_3px_0_0_0_#2563eb,inset_0_2px_0_0_#2563eb,inset_0_-2px_0_0_#2563eb] dark:group-hover:shadow-[inset_3px_0_0_0_#60a5fa,inset_0_2px_0_0_#60a5fa,inset_0_-2px_0_0_#60a5fa]"
                        : "group-hover:shadow-[inset_0_2px_0_0_#2563eb,inset_0_-2px_0_0_#2563eb] dark:group-hover:shadow-[inset_0_2px_0_0_#60a5fa,inset_0_-2px_0_0_#60a5fa]";

                  return (
                    <td
                      key={cIdx}
                      rowSpan={isMerged ? span : undefined}
                      className={cn(
                        "border-b border-r border-border/90 px-2 py-1.5 align-middle transition-[background-color,filter,box-shadow] duration-100 last:border-r-0",
                        isGroupStart &&
                          "border-t-2 border-t-foreground/30 dark:border-t-foreground/25",
                        bgClass,
                        hoverRailClass,
                        isStickyCol
                          ? "sticky left-0 z-10 min-w-[145px] max-w-[210px] whitespace-nowrap font-medium shadow-[2px_0_6px_-4px_rgba(0,0,0,0.16)] sm:max-w-none dark:shadow-[2px_0_8px_-4px_rgba(0,0,0,0.55)]"
                          : isMerged
                            ? "min-w-[190px] max-w-[290px] whitespace-pre-wrap bg-card px-2.5 text-center font-semibold leading-snug text-foreground"
                            : align === "right"
                              ? "whitespace-nowrap text-right tabular-nums"
                              : align === "center"
                                ? "whitespace-nowrap text-center tabular-nums"
                                : "max-w-[280px] whitespace-pre-wrap text-left",
                        (style.bodyColor !== "none" ||
                          (isNeutralCell && isStickyCol)) &&
                          "font-semibold"
                      )}
                    >
                      <HighlightedCell text={cellValue} tokens={searchTokens} />
                    </td>
                  );
                })}

                {isAdmin ? (
                  <td
                    className={cn(
                      "border-b border-border/90 bg-card px-1 py-0.5 text-center align-middle transition-[background-color,box-shadow] duration-100 group-hover:bg-[#dbeafe] group-hover:shadow-[inset_0_2px_0_0_#2563eb,inset_0_-2px_0_0_#2563eb] dark:group-hover:bg-[#1e324a] dark:group-hover:shadow-[inset_0_2px_0_0_#60a5fa,inset_0_-2px_0_0_#60a5fa]",
                      isGroupStart &&
                        "border-t-2 border-t-foreground/30 dark:border-t-foreground/25"
                    )}
                  >
                    <div className="inline-flex items-center gap-0.5">
                      <PromoTableRowDialog
                        sheet={sheet}
                        row={row}
                        onSuccess={onActionResult}
                        trigger={
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-muted-foreground hover:text-foreground"
                            aria-label="Редагувати рядок"
                            title="Редагувати рядок"
                          >
                            <Pencil className="h-3 w-3" />
                          </Button>
                        }
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={deletingRowId === row.id}
                        onClick={() => onDeleteRow(sheet.id, row.id)}
                        className="h-6 w-6 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        aria-label="Видалити рядок"
                        title="Видалити рядок"
                      >
                        {deletingRowId === row.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                      </Button>
                    </div>
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function PromoTableView({
  sheets,
  rowsBySheetId,
  isAdmin,
  promosPageTitle,
  isSectionHidden = false,
}: PromoTableViewProps) {
  const searchParams = useSearchParams();
  const urlSheetId = searchParams.get("sheet") ?? "";
  const urlQuery = searchParams.get("q") ?? "";

  const [selectedSheetOverride, setSelectedSheetOverride] = React.useState<{
    baseUrlSheet: string;
    sheetId: string;
  } | null>(null);
  const [queryOverride, setQueryOverride] = React.useState<{
    baseUrlQuery: string;
    value: string;
  } | null>(null);
  const [searchScope, setSearchScope] = React.useState<"sheet" | "all">(
    "sheet"
  );
  const [visibleCount, setVisibleCount] = React.useState(PAGE_STEP);
  const [feedback, setFeedback] = React.useState<PromoTableActionState | null>(
    null
  );
  const [confirmDeleteSheet, setConfirmDeleteSheet] = React.useState(false);
  const [deletingSheetId, setDeletingSheetId] = React.useState<string | null>(
    null
  );
  const [deletingRowId, setDeletingRowId] = React.useState<string | null>(null);
  const [sourcePreview, setSourcePreview] = React.useState<{
    sheetName: string;
    file: StoredFileMeta;
  } | null>(null);

  const searchQuery =
    queryOverride && queryOverride.baseUrlQuery === urlQuery
      ? queryOverride.value
      : urlQuery;

  const setSearchQuery = (nextValue: string) => {
    setQueryOverride({ baseUrlQuery: urlQuery, value: nextValue });
    setVisibleCount(PAGE_STEP);
  };

  const preferredSheetId =
    selectedSheetOverride && selectedSheetOverride.baseUrlSheet === urlSheetId
      ? selectedSheetOverride.sheetId
      : urlSheetId;

  const activeSheet = React.useMemo(() => {
    if (sheets.length === 0) return null;
    return (
      sheets.find((sheet) => sheet.id === preferredSheetId) ?? sheets[0] ?? null
    );
  }, [sheets, preferredSheetId]);

  const activeSheetEffectiveStyles = React.useMemo(
    () =>
      activeSheet
        ? resolveEffectiveColumnStyles(
            activeSheet.columns,
            activeSheet.columnStyles
          )
        : [],
    [activeSheet]
  );

  const handleSelectSheet = (sheetId: string) => {
    setSelectedSheetOverride({ baseUrlSheet: urlSheetId, sheetId });
    setConfirmDeleteSheet(false);
    setVisibleCount(PAGE_STEP);
  };

  const handleActionResult = (result: PromoTableActionState) => {
    setFeedback(result);
    if (result.sheetId) {
      setSelectedSheetOverride({
        baseUrlSheet: urlSheetId,
        sheetId: result.sheetId,
      });
    }
  };

  const totalRowsAllSheets = React.useMemo(
    () =>
      sheets.reduce(
        (sum, s) => sum + (rowsBySheetId[s.id]?.length ?? s.rowCount),
        0
      ),
    [sheets, rowsBySheetId]
  );

  const searchTokens = React.useMemo(
    () =>
      searchQuery
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter((token) => token.length > 0),
    [searchQuery]
  );

  const activeSheetRows = React.useMemo(
    () => (activeSheet ? (rowsBySheetId[activeSheet.id] ?? []) : []),
    [activeSheet, rowsBySheetId]
  );

  const filteredActiveRows = React.useMemo(() => {
    if (searchTokens.length === 0) {
      return activeSheetRows;
    }
    return activeSheetRows.filter((row) => {
      const haystack = row.cells.join(" ").toLowerCase();
      return searchTokens.every((token) => haystack.includes(token));
    });
  }, [activeSheetRows, searchTokens]);

  const crossSheetMatches = React.useMemo(() => {
    if (searchScope !== "all" || searchTokens.length === 0) {
      return [];
    }
    return sheets
      .map((sheet) => {
        const rows = rowsBySheetId[sheet.id] ?? [];
        const matched = rows.filter((row) => {
          const haystack = `${sheet.name} ${row.cells.join(" ")}`.toLowerCase();
          return searchTokens.every((token) => haystack.includes(token));
        });
        return { sheet, rows: matched };
      })
      .filter((entry) => entry.rows.length > 0);
  }, [searchScope, searchTokens, sheets, rowsBySheetId]);

  const displayedActiveRows = React.useMemo(
    () => filteredActiveRows.slice(0, visibleCount),
    [filteredActiveRows, visibleCount]
  );

  const handleDeleteActiveSheet = async () => {
    if (!activeSheet || deletingSheetId) return;
    setDeletingSheetId(activeSheet.id);
    try {
      const res = await deletePromoTableSheetAction(activeSheet.id);
      setConfirmDeleteSheet(false);
      setFeedback(res);
    } finally {
      setDeletingSheetId(null);
    }
  };

  const handleDeleteRow = async (sheetId: string, rowId: string) => {
    if (deletingRowId) return;
    setDeletingRowId(rowId);
    try {
      const res = await deletePromoTableRowAction(sheetId, rowId);
      setFeedback(res);
    } finally {
      setDeletingRowId(null);
    }
  };

  const previewSource = React.useMemo<PreviewFileSource | null>(() => {
    if (!sourcePreview) return null;
    const f = sourcePreview.file;
    return {
      id: f.id,
      inlineUrl: `/api/files/${f.id}`,
      downloadUrl: `/api/files/${f.id}?download=1`,
      originalName: f.originalName,
      mimeType: f.mimeType,
      sizeBytes: f.sizeBytes,
      withCredentials: true,
    };
  }, [sourcePreview]);

  const showCrossSheetResults =
    searchScope === "all" && searchTokens.length > 0 && sheets.length > 1;

  return (
    <div className="space-y-4 animate-page-enter">
      {/* Шапка сторінки з кнопкою повернення назад */}
      <section className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Button
            asChild
            type="button"
            size="sm"
            variant="outline"
            className="bg-card"
            title={`Повернутися до «${promosPageTitle}»`}
          >
            <Link href="/info/promos">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Назад</span>
            </Link>
          </Button>

          <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">
            Таблиця акцій
          </h1>

          <Badge
            variant="secondary"
            className="shrink-0 tabular-nums"
            title={`Аркушів: ${sheets.length}, усього рядків: ${totalRowsAllSheets}`}
          >
            {totalRowsAllSheets}
          </Badge>

          {isAdmin && isSectionHidden ? (
            <Badge
              variant="outline"
              className="shrink-0 gap-1 text-muted-foreground"
              title="Розділ приховано від працівників і магазинів"
            >
              <EyeOff className="h-3 w-3" />
              <span>Приховано</span>
            </Badge>
          ) : null}
        </div>

        {isAdmin ? (
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <PromoTableImportDialog
              sheets={sheets}
              activeSheetId={activeSheet?.id ?? null}
              onSuccess={handleActionResult}
            />
            <CreateBlankSheetDialog onSuccess={handleActionResult} />
            {sheets.length > 0 ? (
              <ClearAllSheetsDialog
                sheetsCount={sheets.length}
                totalRowsCount={totalRowsAllSheets}
                onSuccess={handleActionResult}
              />
            ) : null}
          </div>
        ) : null}
      </section>

      {feedback?.message ? (
        <Alert
          variant={feedback.status === "error" ? "destructive" : "default"}
          className="animate-card-enter"
        >
          <div className="flex items-center justify-between gap-2">
            <AlertDescription className="text-xs sm:text-sm">
              {feedback.message}
            </AlertDescription>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Сховати повідомлення"
              className="rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </Alert>
      ) : null}

      {sheets.length === 0 ? (
        <section className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            <Table2 className="h-6 w-6" />
          </div>
          <div className="max-w-md space-y-1">
            <h2 className="text-base font-semibold text-foreground">
              Загальну таблицю акцій ще не заповнено
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {isAdmin
                ? "Вставте скріншот таблиці через AI-розпізнавання або завантажте Excel/CSV — дані перетворяться на зручну інтерактивну таблицю з пошуком по моделях та артикулах."
                : "Адміністратор ще не додав аркуші до загальної таблиці акцій."}
            </p>
          </div>
          {isAdmin ? (
            <div className="pt-1">
              <PromoTableImportDialog
                sheets={sheets}
                activeSheetId={null}
                triggerLabel="Імпортувати скріншот або Excel"
                onSuccess={handleActionResult}
              />
            </div>
          ) : null}
        </section>
      ) : (
        <>
          {/* Панель вкладок аркушів + пошук */}
          <section className="space-y-2.5 rounded-xl border border-border bg-card p-2.5 shadow-sm sm:px-3.5 dark:shadow-black/30 animate-card-enter">
            {/* Рядок 1: вкладки аркушів і дії для активного аркуша */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Аркуші таблиці акцій"
                className="-mx-0.5 flex max-w-full items-center overflow-x-auto px-0.5 pb-0.5 sm:mx-0 sm:px-0 sm:pb-0"
              >
                <div className="inline-flex items-center gap-1 rounded-md border bg-muted/40 p-0.5">
                  {sheets.map((sheet) => {
                    const isSelected = activeSheet?.id === sheet.id;
                    const count =
                      rowsBySheetId[sheet.id]?.length ?? sheet.rowCount;
                    return (
                      <button
                        key={sheet.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => handleSelectSheet(sheet.id)}
                        className={cn(
                          "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors",
                          isSelected
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <span className="max-w-[200px] truncate">
                          {sheet.name}
                        </span>
                        <span className="text-[11px] tabular-nums opacity-70">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeSheet ? (
                <div className="flex max-w-full flex-wrap items-center gap-1.5">
                  {activeSheet.sourceFile ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 bg-card px-2 text-xs"
                      onClick={() =>
                        setSourcePreview({
                          sheetName: activeSheet.name,
                          file: activeSheet.sourceFile!,
                        })
                      }
                      title={`Переглянути збережений оригінал: ${activeSheet.sourceFile.originalName}`}
                    >
                      {activeSheet.sourceFile.mimeType.startsWith("image/") ? (
                        <ImageIcon className="h-3.5 w-3.5" />
                      ) : (
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                      )}
                      <span>Оригінал</span>
                    </Button>
                  ) : null}

                  {isAdmin ? (
                    <>
                      <PromoTableRowDialog
                        sheet={activeSheet}
                        onSuccess={handleActionResult}
                        trigger={
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 bg-card px-2 text-xs"
                          >
                            <Plus className="h-3 w-3" />
                            <span>Рядок</span>
                          </Button>
                        }
                      />
                      <EditColumnsDialog
                        sheet={activeSheet}
                        effectiveStyles={activeSheetEffectiveStyles}
                        onSuccess={handleActionResult}
                      />
                      <RenameSheetDialog
                        sheet={activeSheet}
                        onSuccess={handleActionResult}
                      />

                      {confirmDeleteSheet ? (
                        <div className="inline-flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/5 px-2 py-0.5">
                          <span className="text-xs font-medium text-destructive">
                            Видалити?
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            className="h-6 px-2 text-xs"
                            disabled={deletingSheetId === activeSheet.id}
                            onClick={() => void handleDeleteActiveSheet()}
                          >
                            {deletingSheetId === activeSheet.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              "Так"
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5 text-xs"
                            onClick={() => setConfirmDeleteSheet(false)}
                          >
                            Ні
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => setConfirmDeleteSheet(true)}
                          title="Видалити поточний аркуш"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Рядок 2: пошук + область пошуку (Цей аркуш / Усі аркуші) */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative min-w-0 flex-1 sm:max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Пошук по моделі, артикулу, ціні або умовах..."
                  className="h-9 pl-9 pr-8 text-sm"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Очистити пошук"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                {sheets.length > 1 ? (
                  <div
                    role="group"
                    aria-label="Область пошуку"
                    className="inline-flex items-center rounded-md border border-border bg-muted/40 p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setSearchScope("sheet")}
                      aria-pressed={searchScope === "sheet"}
                      className={cn(
                        "h-6 rounded-sm px-2 text-xs font-medium transition-colors",
                        searchScope === "sheet"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Цей аркуш
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchScope("all")}
                      aria-pressed={searchScope === "all"}
                      className={cn(
                        "h-6 rounded-sm px-2 text-xs font-medium transition-colors",
                        searchScope === "all"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Усі аркуші
                    </button>
                  </div>
                ) : null}

                <span className="text-xs tabular-nums text-muted-foreground">
                  {showCrossSheetResults ? (
                    <>
                      Знайдено:{" "}
                      <strong className="font-semibold text-foreground">
                        {crossSheetMatches.reduce(
                          (sum, g) => sum + g.rows.length,
                          0
                        )}
                      </strong>{" "}
                      у {crossSheetMatches.length} арк.
                    </>
                  ) : (
                    <>
                      Рядків:{" "}
                      <strong className="font-semibold text-foreground">
                        {filteredActiveRows.length}
                      </strong>
                      {filteredActiveRows.length !== activeSheetRows.length
                        ? ` з ${activeSheetRows.length}`
                        : ""}
                    </>
                  )}
                </span>
              </div>
            </div>
          </section>

          {/* Результати пошуку по ВСІХ аркушах */}
          {showCrossSheetResults ? (
            crossSheetMatches.length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-10 text-center shadow-sm">
                <p className="text-sm font-medium text-foreground">
                  За запитом «{searchQuery.trim()}» нічого не знайдено в жодному
                  аркуші
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {crossSheetMatches.map(({ sheet, rows }) => (
                  <section
                    key={sheet.id}
                    className="overflow-hidden rounded-xl border border-border bg-card shadow-sm dark:shadow-black/30"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-3.5 py-2">
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectSheet(sheet.id);
                          setSearchScope("sheet");
                        }}
                        className="inline-flex items-center gap-2 text-left text-sm font-semibold text-foreground hover:text-primary"
                      >
                        <Table2 className="h-4 w-4 text-muted-foreground" />
                        <span>{sheet.name}</span>
                        <Badge
                          variant="secondary"
                          className="text-[11px] tabular-nums"
                        >
                          {rows.length}
                        </Badge>
                      </button>
                    </div>
                    <ExcelPromoDataTable
                      sheet={sheet}
                      rows={rows.slice(0, 100)}
                      searchTokens={searchTokens}
                      isAdmin={false}
                      deletingRowId={null}
                      onActionResult={handleActionResult}
                      onDeleteRow={handleDeleteRow}
                      maxHeightClass="max-h-[480px] overflow-auto"
                    />
                  </section>
                ))}
              </div>
            )
          ) : activeSheet ? (
            /* Таблиця активного аркуша */
            <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm dark:shadow-black/30 animate-card-enter">
              {filteredActiveRows.length === 0 ? (
                <div className="p-10 text-center">
                  <p className="text-sm font-medium text-foreground">
                    {activeSheetRows.length === 0
                      ? `Аркуш «${activeSheet.name}» поки порожній`
                      : `За запитом «${searchQuery.trim()}» нічого не знайдено`}
                  </p>
                  {isAdmin && activeSheetRows.length === 0 ? (
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <PromoTableImportDialog
                        sheets={sheets}
                        activeSheetId={activeSheet.id}
                        triggerLabel="Імпортувати зі скріншота або Excel"
                        onSuccess={handleActionResult}
                      />
                    </div>
                  ) : null}
                </div>
              ) : (
                <>
                  <ExcelPromoDataTable
                    sheet={activeSheet}
                    rows={displayedActiveRows}
                    searchTokens={searchTokens}
                    isAdmin={isAdmin}
                    deletingRowId={deletingRowId}
                    onActionResult={handleActionResult}
                    onDeleteRow={handleDeleteRow}
                  />

                  {filteredActiveRows.length > displayedActiveRows.length ? (
                    <div className="flex items-center justify-between border-t border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
                      <span>
                        Показано {displayedActiveRows.length} з{" "}
                        {filteredActiveRows.length}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 bg-card text-xs"
                        onClick={() =>
                          setVisibleCount((prev) => prev + PAGE_STEP)
                        }
                      >
                        Показати ще
                      </Button>
                    </div>
                  ) : null}
                </>
              )}
            </section>
          ) : null}
        </>
      )}

      {/* Вбудований переглядач збереженого оригіналу скріншота / Excel */}
      <FilePreviewModal
        open={Boolean(sourcePreview)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setSourcePreview(null);
          }
        }}
        source={previewSource}
        heading={
          sourcePreview
            ? `Оригінал — ${sourcePreview.sheetName}`
            : "Оригінал таблиці"
        }
      />
    </div>
  );
}
