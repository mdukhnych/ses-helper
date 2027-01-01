"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowDownWideNarrow,
  ClipboardPaste,
  Copy,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Trophy,
} from "lucide-react";
import {
  MOTIVATION_AUDIENCE_LABELS,
  MOTIVATION_AUDIENCE_SHORT_LABELS,
  MOTIVATION_COLUMN_FORMATS,
  MOTIVATION_COLUMN_FORMAT_LABELS,
  formatPeriodMonthUk,
  normalizeNetworkNpsRowIdentity,
  type MotivationAudience,
  type MotivationBoardColumn,
  type MotivationColumnFormat,
  type RatingEmployeeRef,
  type RatingMotivationBoard,
  type RatingMotivationEntry,
  type RatingStoreRef,
} from "@ses-helper/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { parsePastedMotivationTsv } from "@/lib/ratings/network-motivations-parser";
import {
  saveManualMotivationBoardAction,
  type MotivationBoardEntryInput,
  type RatingsActionState,
} from "./actions";

interface ManageMotivationBoardDialogProps {
  mode: "create" | "edit";
  periodMonth: string;
  snapshotDate: string;
  snapshotLabel: string;
  isMonthlySummary: boolean;
  stores: RatingStoreRef[];
  employees: RatingEmployeeRef[];
  storeReportAliases?: Record<string, string>;
  board?: RatingMotivationBoard;
  entries?: RatingMotivationEntry[];
  /** Існуючі дошки (поточного або попередніх зрізів) для швидкого копіювання структури в 1 клік. */
  templateBoards?: RatingMotivationBoard[];
  entriesByBoardId?: Map<string, RatingMotivationEntry[]>;
  trigger?: React.ReactNode;
  onSuccess: (state: RatingsActionState) => void;
}

interface EditableRow {
  uid: string;
  rankLabel: string;
  storeName: string;
  storeId: string | null;
  employeeName: string;
  employeeId: string | null;
  cells: Record<string, string>;
  rewardText: string;
  isWinner: boolean;
}

interface ColumnPreset {
  id: string;
  label: string;
  columns: MotivationBoardColumn[];
}

const COLUMN_PRESETS: ColumnPreset[] = [
  {
    id: "simple_pct",
    label: "Простий рейтинг (%)",
    columns: [{ key: "col_0", label: "Факт, %", format: "percent", isPrimary: true }],
  },
  {
    id: "growth",
    label: "Динаміка / приріст",
    columns: [
      { key: "col_0", label: "База, %", format: "percent", isPrimary: false },
      { key: "col_1", label: "Факт, %", format: "percent", isPrimary: false },
      { key: "col_2", label: "Динаміка, %", format: "percent", isPrimary: true },
    ],
  },
  {
    id: "plan_fact",
    label: "План / Факт / %",
    columns: [
      { key: "col_0", label: "План, грн", format: "money", isPrimary: false },
      { key: "col_1", label: "Факт, грн", format: "money", isPrimary: false },
      { key: "col_2", label: "Виконання, %", format: "percent", isPrimary: true },
    ],
  },
  {
    id: "pcs_points",
    label: "Штуки / Бали",
    columns: [
      { key: "col_0", label: "Кількість, шт", format: "number", isPrimary: false },
      { key: "col_1", label: "Бали", format: "number", isPrimary: true },
    ],
  },
  {
    id: "blank",
    label: "Порожній",
    columns: [{ key: "col_0", label: "Результат", format: "text", isPrimary: true }],
  },
];

const AUDIENCE_OPTIONS: Array<{ value: MotivationAudience; label: string }> = [
  { value: "employee", label: MOTIVATION_AUDIENCE_LABELS.employee },
  { value: "dm", label: MOTIVATION_AUDIENCE_LABELS.dm },
  { value: "store", label: MOTIVATION_AUDIENCE_LABELS.store },
];

const FORMAT_OPTIONS: Array<{ value: MotivationColumnFormat; label: string }> =
  MOTIVATION_COLUMN_FORMATS.map((f) => ({
    value: f,
    label: MOTIVATION_COLUMN_FORMAT_LABELS[f],
  }));

function parseNumericFromDisplay(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/\u00a0/g, "")
    .replace(/−/g, "-")
    .replace(/\s+/g, "")
    .replace(/%/g, "")
    .replace(/грн\.?$/i, "")
    .replace(/₴/g, "")
    .replace(/,/g, ".");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function makeUid(): string {
  return Math.random().toString(36).slice(2, 9);
}

export function ManageMotivationBoardDialog({
  mode,
  periodMonth,
  snapshotDate,
  snapshotLabel,
  isMonthlySummary,
  stores,
  employees,
  storeReportAliases = {},
  board,
  entries = [],
  templateBoards = [],
  entriesByBoardId,
  trigger,
  onSuccess,
}: ManageMotivationBoardDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [programName, setProgramName] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [audience, setAudience] = React.useState<MotivationAudience>("employee");
  const [visibleToEmployees, setVisibleToEmployees] = React.useState(true);
  const [includeDmNameCol, setIncludeDmNameCol] = React.useState(false);
  const [prizePlacesInput, setPrizePlacesInput] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [columns, setColumns] = React.useState<MotivationBoardColumn[]>([]);
  const [rows, setRows] = React.useState<EditableRow[]>([]);

  const [showPasteBox, setShowPasteBox] = React.useState(false);
  const [pasteText, setPasteText] = React.useState("");
  const [pasteHint, setPasteHint] = React.useState<string | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = React.useState("__none__");

  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setErrorMessage(null);
      setShowPasteBox(false);
      setPasteText("");
      setPasteHint(null);
      setSelectedTemplateId("__none__");
      if (mode === "edit" && board) {
        setProgramName(board.programName);
        setTitle(board.title);
        setAudience(board.audience);
        setVisibleToEmployees(board.visibleToEmployees);
        setIncludeDmNameCol(
          board.audience === "dm" && entries.some((e) => e.employeeName.trim() !== "")
        );
        setPrizePlacesInput(
          board.prizePlacesCount !== null ? String(board.prizePlacesCount) : ""
        );
        setNotes(board.notes);
        setColumns(
          board.columns.length > 0
            ? board.columns.map((c) => ({ ...c }))
            : [{ key: "col_0", label: "Результат", format: "percent", isPrimary: true }]
        );
        setRows(
          entries.map((e) => ({
            uid: e.id || makeUid(),
            rankLabel:
              e.rankLabel || (e.rankPosition !== null ? String(e.rankPosition) : ""),
            storeName: e.storeName,
            storeId: e.storeId,
            employeeName: e.employeeName,
            employeeId: e.employeeId,
            cells: { ...e.cells },
            rewardText: e.rewardText,
            isWinner: e.isWinner,
          }))
        );
      } else {
        setProgramName("");
        setTitle("");
        setAudience("employee");
        setVisibleToEmployees(true);
        setIncludeDmNameCol(false);
        setPrizePlacesInput("3");
        setNotes("");
        setColumns(COLUMN_PRESETS[0].columns.map((c) => ({ ...c })));
        setRows([]);
      }
    }
  };

  const showPersonCol =
    audience === "employee" || (audience === "dm" && includeDmNameCol);

  const storeById = React.useMemo(
    () => new Map(stores.map((s) => [s.id, s])),
    [stores]
  );
  const employeeById = React.useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees]
  );

  const storeOptions = React.useMemo(
    () => [
      { value: "__custom__", label: "Інший (вручну)" },
      ...stores.map((s) => ({ value: s.id, label: s.storeName })),
    ],
    [stores]
  );

  const employeeOptions = React.useMemo(
    () => [
      { value: "__custom__", label: "Інший (вручну)" },
      ...employees.map((e) => ({
        value: e.id,
        label: e.positionName ? `${e.displayName} (${e.positionName})` : e.displayName,
      })),
    ],
    [employees]
  );

  // Унікальні шаблони існуючих дощок для копіювання структури
  const templateOptions = React.useMemo(() => {
    const seen = new Set<string>();
    const opts: Array<{ value: string; label: string }> = [
      { value: "__none__", label: "— Скопіювати з попередньої таблиці —" },
    ];
    for (const tb of templateBoards) {
      const sig = `${tb.programName.toLowerCase()}::${tb.title.toLowerCase()}::${tb.audience}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      opts.push({
        value: tb.id,
        label: `${tb.programName} · ${tb.title} (${MOTIVATION_AUDIENCE_SHORT_LABELS[tb.audience]})`,
      });
    }
    return opts;
  }, [templateBoards]);

  const applyTemplateBoard = (templateId: string) => {
    setSelectedTemplateId(templateId);
    if (templateId === "__none__") return;
    const tpl = templateBoards.find((b) => b.id === templateId);
    if (!tpl) return;
    setProgramName(tpl.programName);
    setTitle(tpl.title);
    setAudience(tpl.audience);
    setVisibleToEmployees(tpl.visibleToEmployees);
    setPrizePlacesInput(
      tpl.prizePlacesCount !== null ? String(tpl.prizePlacesCount) : ""
    );
    setNotes(tpl.notes);
    setColumns(
      tpl.columns.length > 0
        ? tpl.columns.map((c) => ({ ...c }))
        : COLUMN_PRESETS[0].columns.map((c) => ({ ...c }))
    );

    const tplEntries = entriesByBoardId?.get(tpl.id) ?? [];
    setIncludeDmNameCol(
      tpl.audience === "dm" && tplEntries.some((e) => e.employeeName.trim() !== "")
    );
    if (tplEntries.length > 0) {
      setRows(
        tplEntries.map((e, idx) => ({
          uid: makeUid(),
          rankLabel: String(idx + 1),
          storeName: e.storeName,
          storeId: e.storeId,
          employeeName: e.employeeName,
          employeeId: e.employeeId,
          cells: {},
          rewardText: "",
          isWinner: false,
        }))
      );
    }
  };

  const applyColumnPreset = (preset: ColumnPreset) => {
    setColumns(preset.columns.map((c) => ({ ...c })));
  };

  const handleApplyPastedTable = () => {
    setErrorMessage(null);
    setPasteHint(null);
    const parsedPrize = prizePlacesInput.trim()
      ? Number.parseInt(prizePlacesInput.trim(), 10)
      : null;
    const result = parsePastedMotivationTsv(pasteText, {
      audience,
      stores,
      employees,
      storeReportAliases,
      prizePlacesCount:
        parsedPrize !== null && Number.isFinite(parsedPrize) && parsedPrize > 0
          ? parsedPrize
          : null,
    });
    if (!result) {
      setErrorMessage(
        "Не вдалося розібрати вставлений текст. Скопіюйте в Excel хоча б 2 стовпці (наприклад, Магазин/ПІБ і Показник) і вставте через Ctrl+V."
      );
      return;
    }

    setColumns(result.columns);
    if (
      audience === "dm" &&
      result.entries.some((e) => e.employeeName.trim() !== "")
    ) {
      setIncludeDmNameCol(true);
    }
    setRows(
      result.entries.map((e) => ({
        uid: makeUid(),
        rankLabel:
          e.rankLabel || (e.rankPosition !== null ? String(e.rankPosition) : ""),
        storeName: e.storeName,
        storeId: e.storeId,
        employeeName: e.employeeName,
        employeeId: e.employeeId,
        cells: { ...e.cells },
        rewardText: e.rewardText,
        isWinner: e.isWinner,
      }))
    );
    setPasteHint(
      `Вставлено колонок: ${result.columns.length}, рядків: ${result.entries.length}. Перевірте дані й натисніть «${mode === "edit" ? "Зберегти зміни" : "Створити таблицю"}».`
    );
    setShowPasteBox(false);
    setPasteText("");
  };

  const addColumn = () => {
    const nextIdx = columns.length;
    setColumns((prev) => [
      ...prev,
      {
        key: `col_${Date.now()}_${nextIdx}`,
        label: `Показник ${nextIdx + 1}`,
        format: "number",
        isPrimary: prev.length === 0,
      },
    ]);
  };

  const removeColumn = (key: string) => {
    if (columns.length <= 1) return;
    setColumns((prev) => {
      const next = prev.filter((c) => c.key !== key);
      if (next.length > 0 && !next.some((c) => c.isPrimary)) {
        next[next.length - 1] = { ...next[next.length - 1], isPrimary: true };
      }
      return next;
    });
  };

  const addEmptyRow = () => {
    setRows((prev) => [
      ...prev,
      {
        uid: makeUid(),
        rankLabel: String(prev.length + 1),
        storeName: "",
        storeId: null,
        employeeName: "",
        employeeId: null,
        cells: {},
        rewardText: "",
        isWinner: false,
      },
    ]);
  };

  const prefillConnected = () => {
    if (audience === "store" || audience === "dm") {
      const existingIds = new Set(rows.map((r) => r.storeId).filter(Boolean));
      const toAdd: EditableRow[] = stores
        .filter((s) => !existingIds.has(s.id))
        .map((s, idx) => ({
          uid: makeUid(),
          rankLabel: String(rows.length + idx + 1),
          storeName: s.storeName,
          storeId: s.id,
          employeeName: "",
          employeeId: null,
          cells: {},
          rewardText: "",
          isWinner: false,
        }));
      if (toAdd.length > 0) setRows((prev) => [...prev, ...toAdd]);
    } else {
      const existingIds = new Set(rows.map((r) => r.employeeId).filter(Boolean));
      const toAdd: EditableRow[] = employees
        .filter((e) => e.isActive && !existingIds.has(e.id))
        .map((e, idx) => ({
          uid: makeUid(),
          rankLabel: String(rows.length + idx + 1),
          storeName: e.storeId ? (storeById.get(e.storeId)?.storeName ?? "") : "",
          storeId: e.storeId,
          employeeName: e.displayName,
          employeeId: e.id,
          cells: {},
          rewardText: "",
          isWinner: false,
        }));
      if (toAdd.length > 0) setRows((prev) => [...prev, ...toAdd]);
    }
  };

  const sortRowsByPrimaryDesc = () => {
    const primaryKey =
      columns.find((c) => c.isPrimary)?.key ?? columns[columns.length - 1]?.key;
    if (!primaryKey) return;
    setRows((prev) => {
      const sorted = [...prev].sort((a, b) => {
        const na = parseNumericFromDisplay(a.cells[primaryKey] ?? "");
        const nb = parseNumericFromDisplay(b.cells[primaryKey] ?? "");
        if (na === null && nb === null) return 0;
        if (na === null) return 1;
        if (nb === null) return -1;
        return nb - na;
      });
      return sorted.map((r, idx) => ({
        ...r,
        rankLabel: String(idx + 1),
      }));
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanProgram = programName.trim();
    const cleanTitle = title.trim();
    if (!cleanProgram || !cleanTitle) {
      setErrorMessage("Заповніть назву програми та назву таблиці.");
      return;
    }

    const parsedPrize = prizePlacesInput.trim()
      ? Number.parseInt(prizePlacesInput.trim(), 10)
      : null;
    const prizePlacesCount =
      parsedPrize !== null && Number.isFinite(parsedPrize) && parsedPrize > 0
        ? parsedPrize
        : null;

    const primaryCol =
      columns.find((c) => c.isPrimary) ?? columns[columns.length - 1];

    const entriesPayload: MotivationBoardEntryInput[] = rows
      .map((r) => {
        const storeName = r.storeName.trim();
        const employeeName = showPersonCol ? r.employeeName.trim() : "";
        if (audience === "employee" && !employeeName && !storeName) return null;
        if (audience === "dm" && !storeName && !employeeName) return null;
        if (audience === "store" && !storeName) return null;

        const trimmedRank = r.rankLabel.trim();
        const rankInt = /^\d+$/.test(trimmedRank)
          ? Number.parseInt(trimmedRank, 10)
          : null;
        const primaryValue = primaryCol ? (r.cells[primaryCol.key] ?? "").trim() : "";
        const primaryNumeric = parseNumericFromDisplay(primaryValue);

        return {
          rankPosition: rankInt && rankInt >= 1 ? rankInt : null,
          rankLabel: trimmedRank,
          storeName,
          canonicalStoreKey: storeName
            ? normalizeNetworkNpsRowIdentity(storeName).canonicalKey
            : "",
          storeId: r.storeId,
          employeeName,
          employeeId: showPersonCol ? r.employeeId : null,
          primaryValue,
          primaryNumeric,
          cells: r.cells,
          rewardText: r.rewardText.trim(),
          isWinner: r.isWinner,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    setIsSubmitting(true);
    try {
      const res = await saveManualMotivationBoardAction({
        periodMonth,
        snapshotDate,
        label: snapshotLabel,
        isMonthlySummary,
        board: {
          boardId: mode === "edit" ? board?.id : undefined,
          programName: cleanProgram,
          title: cleanTitle,
          audience,
          visibleToEmployees,
          columns,
          prizePlacesCount,
          notes: notes.trim(),
          entries: entriesPayload,
        },
      });

      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }

      setOpen(false);
      onSuccess(res);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ??
          (mode === "create" ? (
            <Button type="button" size="sm" variant="outline" className="bg-card">
              <Plus className="h-3.5 w-3.5" />
              <span>Конструктор вручну</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              title="Редагувати таблицю мотивації"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Редагувати</span>
            </Button>
          ))}
      </DialogTrigger>

      <DialogContent className="flex max-h-[92dvh] max-w-5xl flex-col overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Trophy className="h-4 w-4 text-primary" />
            <span>
              {mode === "edit"
                ? "Редагування таблиці додаткової мотивації"
                : "Конструктор додаткової мотивації"}
            </span>
          </DialogTitle>
          <DialogDescription>
            Зріз <strong className="text-foreground">«{snapshotLabel}»</strong> (
            {formatPeriodMonthUk(periodMonth)}). Оберіть шаблон колонок, скопіюйте структуру
            з попереднього тижня або вставте готові рядки прямо з Excel через{" "}
            <kbd className="rounded border border-border bg-muted px-1 py-0.5 text-[10px]">
              Ctrl+V
            </kbd>
            .
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {errorMessage && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}

            {pasteHint && (
              <Alert>
                <Sparkles className="h-4 w-4 text-primary" />
                <AlertDescription className="text-xs">{pasteHint}</AlertDescription>
              </Alert>
            )}

            {/* Швидкий старт: копіювання з існуючої таблиці + вставка з Excel */}
            {mode === "create" && templateOptions.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/25 px-3 py-2">
                <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="text-xs font-medium text-foreground">
                  Шаблон із минулого зрізу:
                </span>
                <div className="min-w-[240px] flex-1">
                  <AppSelect
                    value={selectedTemplateId}
                    onValueChange={applyTemplateBoard}
                    options={templateOptions}
                    size="sm"
                    className="h-7 text-xs"
                  />
                </div>
              </div>
            )}

            {/* Основні параметри дошки */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">Програма мотивації *</Label>
                <Input
                  value={programName}
                  onChange={(e) => setProgramName(e.target.value)}
                  placeholder="Напр. Спринт Galaxy S26"
                  className="h-8 text-xs"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Назва таблиці *</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Напр. Продавці / ДМ / Штуки"
                  className="h-8 text-xs"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Аудиторія</Label>
                <AppSelect
                  value={audience}
                  onValueChange={(v) => setAudience(v as MotivationAudience)}
                  options={AUDIENCE_OPTIONS}
                  size="sm"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Призові місця (ТОП-N)</Label>
                <Input
                  type="number"
                  min={0}
                  max={500}
                  value={prizePlacesInput}
                  onChange={(e) => setPrizePlacesInput(e.target.value)}
                  placeholder="Напр. 3 або 5"
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {audience === "dm" && (
              <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border/80 bg-muted/20 px-3 py-2 text-xs">
                <label className="flex cursor-pointer items-center gap-2 text-foreground">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 rounded border-border accent-primary"
                    checked={visibleToEmployees}
                    onChange={(e) => setVisibleToEmployees(e.target.checked)}
                  />
                  <span>Показувати місце магазину продавцям</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 rounded border-border accent-primary"
                    checked={includeDmNameCol}
                    onChange={(e) => setIncludeDmNameCol(e.target.checked)}
                  />
                  <span>Додати колонку ПІБ директора</span>
                </label>
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs">
                Коротка умова / примітка (необов&apos;язково)
              </Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Напр. Період 01.01–31.01 · ТОП-5 отримують премію"
                className="h-8 text-xs"
              />
            </div>

            {/* Колонки метрик + пресети */}
            <div className="space-y-2.5 rounded-lg border border-border bg-muted/20 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-foreground">
                    Колонки ({columns.length}):
                  </span>
                  {COLUMN_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyColumnPreset(preset)}
                      className="rounded-md border border-border bg-card px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={addColumn}
                >
                  <Plus className="h-3 w-3" />
                  <span>Додати колонку</span>
                </Button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {columns.map((col, idx) => (
                  <div
                    key={col.key}
                    className="flex items-center gap-1.5 rounded-md border border-border bg-card p-1.5"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setColumns((prev) =>
                          prev.map((c) => ({ ...c, isPrimary: c.key === col.key }))
                        )
                      }
                      className={cn(
                        "shrink-0 rounded p-1 transition-colors",
                        col.isPrimary
                          ? "text-amber-500"
                          : "text-muted-foreground/40 hover:text-foreground"
                      )}
                      title={
                        col.isPrimary
                          ? "Головний показник рейтингу"
                          : "Зробити головним показником"
                      }
                    >
                      <Star
                        className={cn("h-3.5 w-3.5", col.isPrimary && "fill-current")}
                      />
                    </button>
                    <Input
                      value={col.label}
                      onChange={(e) =>
                        setColumns((prev) =>
                          prev.map((c, i) =>
                            i === idx ? { ...c, label: e.target.value } : c
                          )
                        )
                      }
                      className="h-7 min-w-0 flex-1 text-xs"
                      placeholder="Назва колонки"
                    />
                    <AppSelect
                      value={col.format}
                      onValueChange={(v) =>
                        setColumns((prev) =>
                          prev.map((c, i) =>
                            i === idx
                              ? { ...c, format: v as MotivationColumnFormat }
                              : c
                          )
                        )
                      }
                      options={FORMAT_OPTIONS}
                      size="sm"
                      className="h-7 w-[108px] shrink-0 text-[11px]"
                    />
                    {columns.length > 1 && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={() => removeColumn(col.key)}
                        aria-label="Видалити колонку"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Швидка вставка з буфера (Ctrl+V з Excel / Google Sheets) */}
            {showPasteBox && (
              <div className="space-y-2 rounded-lg border border-primary/40 bg-primary/5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    Вставка таблиці з Excel / Google Sheets (Ctrl+V)
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-xs"
                    onClick={() => setShowPasteBox(false)}
                  >
                    Закрити
                  </Button>
                </div>
                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  rows={5}
                  placeholder="Виділіть потрібні колонки й рядки в Excel (разом із шапкою або без неї), натисніть Ctrl+C і вставте сюди (Ctrl+V)..."
                  className="w-full rounded-md border border-border bg-card p-2 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="default"
                    className="h-7 text-xs"
                    disabled={!pasteText.trim()}
                    onClick={handleApplyPastedTable}
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" />
                    <span>Розібрати і заповнити таблицю</span>
                  </Button>
                </div>
              </div>
            )}

            {/* Рядки учасників */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-foreground">
                  Учасники ({rows.length})
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={showPasteBox ? "default" : "outline"}
                    className="h-7 text-xs"
                    onClick={() => setShowPasteBox((v) => !v)}
                  >
                    <ClipboardPaste className="h-3 w-3" />
                    <span>Вставити з Excel (Ctrl+V)</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={prefillConnected}
                  >
                    <Plus className="h-3 w-3" />
                    <span>
                      {audience === "employee"
                        ? "Додати підключених продавців"
                        : "Додати підключені магазини"}
                    </span>
                  </Button>
                  {rows.length > 1 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={sortRowsByPrimaryDesc}
                    >
                      <ArrowDownWideNarrow className="h-3 w-3" />
                      <span>Сортувати</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-7 text-xs"
                    onClick={addEmptyRow}
                  >
                    <Plus className="h-3 w-3" />
                    <span>Рядок</span>
                  </Button>
                </div>
              </div>

              {rows.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                  Поки немає рядків. Скористайтеся{" "}
                  <strong className="text-foreground">«Вставити з Excel (Ctrl+V)»</strong>,
                  додайте підключених або створіть рядок вручну.
                </div>
              ) : (
                <div className="max-h-[300px] overflow-auto rounded-lg border border-border">
                  <table className="w-full border-separate border-spacing-0 text-left text-xs">
                    <thead>
                      <tr className="bg-muted text-muted-foreground">
                        <th className="sticky top-0 z-10 w-16 border-b border-border bg-muted px-2 py-1.5 font-medium">
                          Місце
                        </th>
                        <th className="sticky top-0 z-10 min-w-[170px] border-b border-border bg-muted px-2 py-1.5 font-medium">
                          Магазин
                        </th>
                        {showPersonCol && (
                          <th className="sticky top-0 z-10 min-w-[180px] border-b border-border bg-muted px-2 py-1.5 font-medium">
                            {audience === "dm" ? "Директор (ДМ)" : "Працівник"}
                          </th>
                        )}
                        {columns.map((col) => (
                          <th
                            key={col.key}
                            className="sticky top-0 z-10 min-w-[110px] border-b border-border bg-muted px-2 py-1.5 font-medium"
                          >
                            {col.label}
                          </th>
                        ))}
                        <th className="sticky top-0 z-10 min-w-[140px] border-b border-border bg-muted px-2 py-1.5 font-medium">
                          Винагорода
                        </th>
                        <th className="sticky top-0 z-10 w-14 border-b border-border bg-muted px-2 py-1.5 text-center font-medium">
                          Приз
                        </th>
                        <th className="sticky top-0 z-10 w-9 border-b border-border bg-muted px-1 py-1.5" />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, rowIdx) => (
                        <tr key={row.uid} className="hover:bg-accent/30">
                          <td className="border-b border-border/60 px-2 py-1">
                            <Input
                              value={row.rankLabel}
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((r, i) =>
                                    i === rowIdx ? { ...r, rankLabel: e.target.value } : r
                                  )
                                )
                              }
                              className="h-7 w-14 px-1.5 text-xs"
                              placeholder="#"
                            />
                          </td>
                          <td className="border-b border-border/60 px-2 py-1 space-y-1">
                            <AppSelect
                              value={row.storeId ?? "__custom__"}
                              onValueChange={(v) =>
                                setRows((prev) =>
                                  prev.map((r, i) => {
                                    if (i !== rowIdx) return r;
                                    if (v === "__custom__") {
                                      return { ...r, storeId: null };
                                    }
                                    const st = storeById.get(v);
                                    return {
                                      ...r,
                                      storeId: v,
                                      storeName: st?.storeName ?? r.storeName,
                                    };
                                  })
                                )
                              }
                              options={storeOptions}
                              size="sm"
                              className="h-7 text-[11px]"
                            />
                            {!row.storeId && (
                              <Input
                                value={row.storeName}
                                onChange={(e) =>
                                  setRows((prev) =>
                                    prev.map((r, i) =>
                                      i === rowIdx
                                        ? { ...r, storeName: e.target.value }
                                        : r
                                    )
                                  )
                                }
                                placeholder="Назва магазину"
                                className="h-7 text-xs"
                              />
                            )}
                          </td>
                          {showPersonCol && (
                            <td className="border-b border-border/60 px-2 py-1 space-y-1">
                              <AppSelect
                                value={row.employeeId ?? "__custom__"}
                                onValueChange={(v) =>
                                  setRows((prev) =>
                                    prev.map((r, i) => {
                                      if (i !== rowIdx) return r;
                                      if (v === "__custom__") {
                                        return { ...r, employeeId: null };
                                      }
                                      const emp = employeeById.get(v);
                                      const empStore = emp?.storeId
                                        ? storeById.get(emp.storeId)
                                        : null;
                                      return {
                                        ...r,
                                        employeeId: v,
                                        employeeName: emp?.displayName ?? r.employeeName,
                                        storeId: emp?.storeId ?? r.storeId,
                                        storeName: empStore?.storeName ?? r.storeName,
                                      };
                                    })
                                  )
                                }
                                options={employeeOptions}
                                size="sm"
                                className="h-7 text-[11px]"
                              />
                              {!row.employeeId && (
                                <Input
                                  value={row.employeeName}
                                  onChange={(e) =>
                                    setRows((prev) =>
                                      prev.map((r, i) =>
                                        i === rowIdx
                                          ? { ...r, employeeName: e.target.value }
                                          : r
                                      )
                                    )
                                  }
                                  placeholder={
                                    audience === "dm" ? "ПІБ директора" : "ПІБ працівника"
                                  }
                                  className="h-7 text-xs"
                                />
                              )}
                            </td>
                          )}
                          {columns.map((col) => (
                            <td key={col.key} className="border-b border-border/60 px-2 py-1">
                              <Input
                                value={row.cells[col.key] ?? ""}
                                onChange={(e) =>
                                  setRows((prev) =>
                                    prev.map((r, i) =>
                                      i === rowIdx
                                        ? {
                                            ...r,
                                            cells: {
                                              ...r.cells,
                                              [col.key]: e.target.value,
                                            },
                                          }
                                        : r
                                    )
                                  )
                                }
                                placeholder={
                                  col.format === "percent" ? "87,5%" : "0"
                                }
                                className="h-7 text-xs tabular-nums"
                              />
                            </td>
                          ))}
                          <td className="border-b border-border/60 px-2 py-1">
                            <Input
                              value={row.rewardText}
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((r, i) =>
                                    i === rowIdx
                                      ? { ...r, rewardText: e.target.value }
                                      : r
                                  )
                                )
                              }
                              placeholder="Напр. 2 дні відпустки"
                              className="h-7 text-xs"
                            />
                          </td>
                          <td className="border-b border-border/60 px-2 py-1 text-center">
                            <input
                              type="checkbox"
                              className="h-3.5 w-3.5 rounded border-border accent-emerald-600"
                              checked={row.isWinner}
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((r, i) =>
                                    i === rowIdx
                                      ? { ...r, isWinner: e.target.checked }
                                      : r
                                  )
                                )
                              }
                              aria-label="Призове місце"
                            />
                          </td>
                          <td className="border-b border-border/60 px-1 py-1">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              onClick={() =>
                                setRows((prev) => prev.filter((_, i) => i !== rowIdx))
                              }
                              aria-label="Видалити рядок"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="shrink-0 border-t border-border bg-muted/20 px-5 py-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isSubmitting}
            >
              Скасувати
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{mode === "edit" ? "Зберегти зміни" : "Створити таблицю"}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
