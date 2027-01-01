"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Link2,
  Loader2,
  SlidersHorizontal,
  Trophy,
  Upload,
  X,
} from "lucide-react";
import {
  MOTIVATION_AUDIENCE_LABELS,
  MOTIVATION_AUDIENCE_SHORT_LABELS,
  MOTIVATION_COLUMN_FORMATS,
  MOTIVATION_COLUMN_FORMAT_LABELS,
  computeMotivationBoardPrizeStats,
  formatPeriodMonthUk,
  type MotivationAudience,
  type MotivationColumnFormat,
  type RatingEmployeeRef,
  type RatingStoreRef,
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
import { AppSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  buildMotivationBoardFromBlock,
  parseMotivationWorkbook,
  type MotivationImportColRole,
  type ParsedMotivationBlock,
} from "@/lib/ratings/network-motivations-parser";
import {
  importNetworkMotivationBoardsAction,
  type RatingsActionState,
} from "./actions";

interface ImportMotivationsDialogProps {
  periodMonth: string;
  snapshotDate: string;
  snapshotLabel: string;
  isMonthlySummary: boolean;
  stores: RatingStoreRef[];
  employees: RatingEmployeeRef[];
  storeReportAliases: Record<string, string>;
  trigger?: React.ReactNode;
  onSuccess: (state: RatingsActionState) => void;
}

interface EditableMotivationBlock {
  uid: string;
  sourceFileName: string;
  block: ParsedMotivationBlock;
  included: boolean;
  programName: string;
  title: string;
  audience: MotivationAudience;
  visibleToEmployees: boolean;
  prizePlacesInput: string;
  columnRoles: MotivationImportColRole[];
  columnFormats: MotivationColumnFormat[];
  columnLabels: string[];
  manualStoreOverrides: Record<number, string | null>;
  manualEmployeeOverrides: Record<number, string | null>;
}

type PreviewRowFilter = "all" | "connected" | "winners";

const ROLE_OPTIONS: Array<{ value: MotivationImportColRole; label: string }> = [
  { value: "store", label: "Магазин" },
  { value: "employee", label: "Працівник / ДМ (ПІБ)" },
  { value: "primary", label: "Головний показник" },
  { value: "metric", label: "Додатковий показник" },
  { value: "rank", label: "Місце" },
  { value: "reward", label: "Винагорода" },
  { value: "ignore", label: "— Пропустити —" },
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

export function ImportMotivationsDialog({
  periodMonth,
  snapshotDate,
  snapshotLabel,
  isMonthlySummary,
  stores,
  employees,
  storeReportAliases,
  trigger,
  onSuccess,
}: ImportMotivationsDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<EditableMotivationBlock[]>([]);
  const [activeUid, setActiveUid] = React.useState<string>("");
  const [showColumnMapper, setShowColumnMapper] = React.useState(false);
  const [editingLinkRowKey, setEditingLinkRowKey] = React.useState<string | null>(
    null
  );
  const [rowFilter, setRowFilter] = React.useState<PreviewRowFilter>("all");
  const [replaceAllInSlice, setReplaceAllInSlice] = React.useState(false);
  const [parseWarnings, setParseWarnings] = React.useState<string[]>([]);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isParsing, setIsParsing] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const resetState = React.useCallback(() => {
    setItems([]);
    setActiveUid("");
    setShowColumnMapper(false);
    setRowFilter("all");
    setReplaceAllInSlice(false);
    setParseWarnings([]);
    setErrorMessage(null);
    setIsParsing(false);
    setIsSubmitting(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      resetState();
    }
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMessage(null);
    setIsParsing(true);

    try {
      const XLSX = await import("xlsx");
      const newItems: EditableMotivationBlock[] = [];
      const warnings: string[] = [];

      for (const file of Array.from(fileList)) {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: "array" });
        const parsed = parseMotivationWorkbook(file.name, wb, XLSX);
        warnings.push(...parsed.warnings);

        for (const block of parsed.blocks) {
          const uid = `${file.name}::${block.blockId}::${Math.random().toString(36).slice(2, 7)}`;
          newItems.push({
            uid,
            sourceFileName: file.name,
            block,
            included: true,
            programName: block.programName,
            title: block.title,
            audience: block.audience,
            visibleToEmployees: true,
            prizePlacesInput:
              block.detectedPrizePlacesCount !== null
                ? String(block.detectedPrizePlacesCount)
                : "",
            columnRoles: block.columns.map((c) => c.detectedRole),
            columnFormats: block.columns.map((c) => c.detectedFormat),
            columnLabels: block.columns.map((c) => c.header),
            manualStoreOverrides: {},
            manualEmployeeOverrides: {},
          });
        }
      }

      if (newItems.length === 0) {
        setErrorMessage(
          warnings[0] ??
            "У вибраних файлах не вдалося розпізнати жодної таблиці мотивацій."
        );
        return;
      }

      setParseWarnings((prev) => [...prev, ...warnings]);
      setItems((prev) => {
        const merged = [...prev, ...newItems];
        return merged;
      });
      setActiveUid((prev) => prev || newItems[0].uid);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? `Помилка читання Excel-файлу: ${err.message}`
          : "Не вдалося прочитати Excel-файл."
      );
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const activeItem = React.useMemo(
    () => items.find((i) => i.uid === activeUid) ?? items[0] ?? null,
    [items, activeUid]
  );

  const updateItem = React.useCallback(
    (uid: string, updater: (prev: EditableMotivationBlock) => EditableMotivationBlock) => {
      setItems((prev) => prev.map((it) => (it.uid === uid ? updater(it) : it)));
    },
    []
  );

  const removeItem = React.useCallback(
    (uid: string) => {
      setItems((prev) => {
        const next = prev.filter((it) => it.uid !== uid);
        if (activeUid === uid) {
          setActiveUid(next[0]?.uid ?? "");
        }
        return next;
      });
    },
    [activeUid]
  );

  const builtByUid = React.useMemo(() => {
    const map = new Map<string, ReturnType<typeof buildMotivationBoardFromBlock>>();
    for (const item of items) {
      const parsedPrize = item.prizePlacesInput.trim()
        ? Number.parseInt(item.prizePlacesInput.trim(), 10)
        : null;
      const prizePlacesCount =
        parsedPrize !== null && Number.isFinite(parsedPrize) && parsedPrize > 0
          ? parsedPrize
          : null;

      map.set(
        item.uid,
        buildMotivationBoardFromBlock(item.block, {
          programName: item.programName,
          title: item.title,
          audience: item.audience,
          columnRoles: item.columnRoles,
          columnFormats: item.columnFormats,
          columnLabels: item.columnLabels,
          prizePlacesCount,
          sourceFileName: item.sourceFileName,
          stores,
          employees,
          storeReportAliases,
          manualStoreOverrides: item.manualStoreOverrides,
          manualEmployeeOverrides: item.manualEmployeeOverrides,
        })
      );
    }
    return map;
  }, [items, stores, employees, storeReportAliases]);

  const activeBuilt = activeItem ? builtByUid.get(activeItem.uid) ?? null : null;

  const activePrizeStats = React.useMemo(() => {
    if (!activeBuilt) return null;
    return computeMotivationBoardPrizeStats(
      activeBuilt.entries,
      activeBuilt.prizePlacesCount
    );
  }, [activeBuilt]);

  const includedItems = React.useMemo(
    () => items.filter((it) => it.included),
    [items]
  );

  const totalIncludedEntries = React.useMemo(
    () =>
      includedItems.reduce(
        (sum, it) => sum + (builtByUid.get(it.uid)?.entries.length ?? 0),
        0
      ),
    [includedItems, builtByUid]
  );

  const storeSelectOptions = React.useMemo(
    () => [
      { value: "__none__", label: "— Не прив'язано —" },
      ...stores.map((s) => ({ value: s.id, label: s.storeName })),
    ],
    [stores]
  );

  const employeeSelectOptions = React.useMemo(
    () => [
      { value: "__none__", label: "— Не прив'язано —" },
      ...employees.map((e) => ({
        value: e.id,
        label: e.positionName ? `${e.displayName} (${e.positionName})` : e.displayName,
      })),
    ],
    [employees]
  );

  const filteredPreviewRows = React.useMemo(() => {
    if (!activeBuilt) return [];
    const indexed = activeBuilt.entries.map((entry, rowIdx) => ({ entry, rowIdx }));
    if (rowFilter === "connected") {
      return indexed.filter(({ entry }) => entry.storeId !== null || entry.employeeId !== null);
    }
    if (rowFilter === "winners") {
      return indexed.filter(({ entry }) => entry.isWinner);
    }
    return indexed;
  }, [activeBuilt, rowFilter]);

  const handleSubmit = async () => {
    if (includedItems.length === 0) {
      setErrorMessage("Позначте хоча б одну таблицю для імпорту.");
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const updatedAliases: Record<string, string | null> = {};
      const boardsPayload = includedItems
        .map((item) => {
          const built = builtByUid.get(item.uid);
          if (!built || built.entries.length === 0) return null;

          // Збираємо ручні прив'язки магазинів у аліаси
          for (const [rIdxStr, storeId] of Object.entries(
            item.manualStoreOverrides
          )) {
            const rIdx = Number(rIdxStr);
            const entry = built.entries[rIdx];
            if (entry?.canonicalStoreKey && storeId) {
              updatedAliases[entry.canonicalStoreKey] = storeId;
            }
          }

          return {
            programName: built.programName,
            title: built.title,
            audience: built.audience,
            visibleToEmployees: item.visibleToEmployees,
            columns: built.columns,
            prizePlacesCount: built.prizePlacesCount,
            sourceFileName: built.sourceFileName,
            entries: built.entries.map((e) => ({
              rankPosition: e.rankPosition,
              rankLabel: e.rankLabel,
              storeName: e.storeName,
              canonicalStoreKey: e.canonicalStoreKey,
              storeId: e.storeId,
              employeeName: e.employeeName,
              employeeId: e.employeeId,
              primaryValue: e.primaryValue,
              primaryNumeric: e.primaryNumeric,
              cells: e.cells,
              rewardText: e.rewardText,
              isWinner: e.isWinner,
            })),
          };
        })
        .filter((b): b is NonNullable<typeof b> => b !== null);

      if (boardsPayload.length === 0) {
        setErrorMessage("У вибраних таблицях немає рядків для збереження.");
        return;
      }

      const res = await importNetworkMotivationBoardsAction({
        periodMonth,
        snapshotDate,
        label: snapshotLabel,
        isMonthlySummary,
        replaceAllInSlice,
        boards: boardsPayload,
        updatedAliases:
          Object.keys(updatedAliases).length > 0 ? updatedAliases : undefined,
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
        {trigger ?? (
          <Button type="button" size="sm" variant="outline" className="bg-card">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Імпорт Excel</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="flex max-h-[92dvh] max-w-5xl flex-col overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-4 w-4 text-primary" />
            <span>Імпорт додаткових мотивацій з Excel</span>
          </DialogTitle>
          <DialogDescription>
            Можна завантажити один або кілька файлів одразу (напр. «Flagship / Attachment» та
            «Битва Гільдій»). Збережеться у зріз{" "}
            <strong className="text-foreground">«{snapshotLabel}»</strong> (
            {formatPeriodMonthUk(periodMonth)}) без затирання інших програм.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {errorMessage && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

          {parseWarnings.length > 0 && (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription className="text-xs">
                {parseWarnings.join(" ")}
              </AlertDescription>
            </Alert>
          )}

          {/* Зона вибору файлів */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-border bg-muted/30 px-4 py-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-medium text-foreground">
                {items.length > 0
                  ? `Розпізнано таблиць: ${items.length} (вибрано для імпорту: ${includedItems.length})`
                  : "Оберіть один або кілька файлів мотивацій (.xlsx, .xls, .csv)"}
              </p>
              <p className="text-xs text-muted-foreground">
                Парсер автоматично розділяє аркуші й паралельні таблиці поруч, зберігає всі
                колонки й дозволяє перепризначити будь-яку колонку для нових форматів у майбутньому.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                multiple
                className="hidden"
                onChange={(e) => void handleFilesSelected(e.target.files)}
              />
              <Button
                type="button"
                size="sm"
                variant={items.length > 0 ? "outline" : "default"}
                disabled={isParsing}
                onClick={() => fileInputRef.current?.click()}
              >
                {isParsing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{items.length > 0 ? "Додати ще файл" : "Обрати файли"}</span>
              </Button>
            </div>
          </div>

          {items.length > 0 && activeItem && activeBuilt && (
            <>
              {/* Вкладки розпізнаних таблиць */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    Знайдені таблиці мотивацій (натисніть для налаштування та прев&apos;ю):
                  </span>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 rounded border-border accent-primary"
                      checked={replaceAllInSlice}
                      onChange={(e) => setReplaceAllInSlice(e.target.checked)}
                    />
                    <span>Очистити інші мотивації цього зрізу перед імпортом</span>
                  </label>
                </div>

                <div className="flex flex-wrap gap-2">
                  {items.map((item) => {
                    const built = builtByUid.get(item.uid);
                    const isSelected = item.uid === activeItem.uid;
                    return (
                      <div
                        key={item.uid}
                        className={cn(
                          "group flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors",
                          isSelected
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                          !item.included && "opacity-55"
                        )}
                      >
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 rounded border-border accent-primary"
                          checked={item.included}
                          onChange={(e) =>
                            updateItem(item.uid, (prev) => ({
                              ...prev,
                              included: e.target.checked,
                            }))
                          }
                          aria-label={`Імпортувати ${item.title}`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setActiveUid(item.uid);
                            setRowFilter("all");
                          }}
                          className="flex items-center gap-1.5 text-left"
                        >
                          <span className="font-medium text-foreground">
                            {item.programName}
                          </span>
                          <span className="text-muted-foreground">·</span>
                          <span>{item.title}</span>
                          <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                            {MOTIVATION_AUDIENCE_SHORT_LABELS[item.audience]} ·{" "}
                            {built?.entries.length ?? 0}
                          </Badge>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(item.uid)}
                          className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                          title="Прибрати зі списку імпорту"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Параметри активної таблиці */}
              <div className="rounded-lg border border-border bg-card p-3.5 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1">
                    <Label className="text-xs">Програма мотивації</Label>
                    <Input
                      value={activeItem.programName}
                      onChange={(e) =>
                        updateItem(activeItem.uid, (prev) => ({
                          ...prev,
                          programName: e.target.value,
                        }))
                      }
                      className="h-8 text-xs"
                      placeholder="Напр. Битва Гільдій"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Назва таблиці</Label>
                    <Input
                      value={activeItem.title}
                      onChange={(e) =>
                        updateItem(activeItem.uid, (prev) => ({
                          ...prev,
                          title: e.target.value,
                        }))
                      }
                      className="h-8 text-xs"
                      placeholder="Напр. Flagship, %"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Аудиторія</Label>
                    <AppSelect
                      value={activeItem.audience}
                      onValueChange={(v) =>
                        updateItem(activeItem.uid, (prev) => ({
                          ...prev,
                          audience: v as MotivationAudience,
                        }))
                      }
                      options={AUDIENCE_OPTIONS}
                      size="sm" className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Призові місця (ТОП-N)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={500}
                      value={activeItem.prizePlacesInput}
                      onChange={(e) =>
                        updateItem(activeItem.uid, (prev) => ({
                          ...prev,
                          prizePlacesInput: e.target.value,
                        }))
                      }
                      className="h-8 text-xs"
                      placeholder="Авто / без ТОП"
                    />
                  </div>
                </div>

                {activeItem.audience === "dm" && (
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 rounded border-border accent-primary"
                      checked={activeItem.visibleToEmployees}
                      onChange={(e) =>
                        updateItem(activeItem.uid, (prev) => ({
                          ...prev,
                          visibleToEmployees: e.target.checked,
                        }))
                      }
                    />
                    <span>
                      Показувати місце нашого магазину продавцям у блоці «Мій магазин у
                      додаткових мотиваціях»
                    </span>
                  </label>
                )}

                {/* Зведена стрічка матчингу й призової зони + перемикач конструктора колонок */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="outline" className="gap-1 font-normal">
                      <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                      <span>
                        Магазинів підключено: {activeBuilt.matchedStoresCount}
                      </span>
                    </Badge>
                    {activeItem.audience === "employee" && (
                      <Badge variant="outline" className="gap-1 font-normal">
                        <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                        <span>
                          Працівників знайдено: {activeBuilt.matchedEmployeesCount}
                        </span>
                      </Badge>
                    )}
                    {activeBuilt.prizePlacesCount && activePrizeStats?.prizeCutoffValue ? (
                      <Badge
                        variant="outline"
                        className="gap-1 border-emerald-500/40 bg-emerald-500/10 font-normal text-emerald-700 dark:text-emerald-300"
                      >
                        <Trophy className="h-3 w-3" />
                        <span>
                          ТОП-{activeBuilt.prizePlacesCount} · поріг{" "}
                          {activePrizeStats.prizeCutoffValue}
                          {activePrizeStats.prizeRewardSummary
                            ? ` (${activePrizeStats.prizeRewardSummary})`
                            : ""}
                        </span>
                      </Badge>
                    ) : null}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => setShowColumnMapper((v) => !v)}
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    <span>
                      {showColumnMapper
                        ? "Сховати колонки"
                        : `Налаштувати колонки (${activeItem.block.columns.length})`}
                    </span>
                  </Button>
                </div>

                {/* Інтерактивний мапер колонок (для будь-яких майбутніх форматів таблиць) */}
                {showColumnMapper && (
                  <div className="grid gap-2 rounded-md border border-border bg-muted/25 p-3 sm:grid-cols-2 lg:grid-cols-3">
                    {activeItem.block.columns.map((col, idx) => {
                      const role = activeItem.columnRoles[idx] ?? "metric";
                      const format = activeItem.columnFormats[idx] ?? "text";
                      const label = activeItem.columnLabels[idx] ?? col.header;
                      const showFormat = role === "primary" || role === "metric";
                      return (
                        <div
                          key={col.colIndex}
                          className={cn(
                            "space-y-1.5 rounded-md border border-border bg-card p-2",
                            role === "ignore" && "opacity-55"
                          )}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <Input
                              value={label}
                              onChange={(e) =>
                                updateItem(activeItem.uid, (prev) => {
                                  const nextLabels = [...prev.columnLabels];
                                  nextLabels[idx] = e.target.value;
                                  return { ...prev, columnLabels: nextLabels };
                                })
                              }
                              className="h-7 text-xs font-medium"
                              title={`Вихідний заголовок Excel: ${col.header}`}
                            />
                          </div>
                          <div className="grid grid-cols-1 gap-1.5">
                            <AppSelect
                              value={role}
                              onValueChange={(nextRole) =>
                                updateItem(activeItem.uid, (prev) => {
                                  const nextRoles = [...prev.columnRoles];
                                  // Унікальні ролі (`primary`, `store`, `employee`, `rank`, `reward`) переміщаємо чисто
                                  if (
                                    nextRole === "primary" ||
                                    nextRole === "store" ||
                                    nextRole === "employee" ||
                                    nextRole === "rank" ||
                                    nextRole === "reward"
                                  ) {
                                    for (let i = 0; i < nextRoles.length; i += 1) {
                                      if (i !== idx && nextRoles[i] === nextRole) {
                                        nextRoles[i] =
                                          nextRole === "primary" ? "metric" : "ignore";
                                      }
                                    }
                                  }
                                  nextRoles[idx] = nextRole as MotivationImportColRole;
                                  return { ...prev, columnRoles: nextRoles };
                                })
                              }
                              options={ROLE_OPTIONS}
                              size="sm" className="h-7 text-[11px]"
                            />
                            {showFormat && (
                              <AppSelect
                                value={format}
                                onValueChange={(nextFmt) =>
                                  updateItem(activeItem.uid, (prev) => {
                                    const nextFormats = [...prev.columnFormats];
                                    nextFormats[idx] = nextFmt as MotivationColumnFormat;
                                    return { ...prev, columnFormats: nextFormats };
                                  })
                                }
                                options={FORMAT_OPTIONS}
                                size="sm" className="h-7 text-[11px]"
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Прев'ю рядків таблиці */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                    {(
                      [
                        { id: "all", label: `Усі (${activeBuilt.entries.length})` },
                        {
                          id: "connected",
                          label: `Підключені (${
                            activeBuilt.entries.filter(
                              (e) => e.storeId !== null || e.employeeId !== null
                            ).length
                          })`,
                        },
                        {
                          id: "winners",
                          label: `Призери (${
                            activeBuilt.entries.filter((e) => e.isWinner).length
                          })`,
                        },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setRowFilter(tab.id)}
                        className={cn(
                          "rounded-md px-2.5 py-1 transition-colors",
                          rowFilter === tab.id
                            ? "bg-card font-medium text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    Показано перші {Math.min(filteredPreviewRows.length, 40)} з{" "}
                    {filteredPreviewRows.length} рядків (імпортуються всі{" "}
                    {activeBuilt.entries.length})
                  </span>
                </div>

                <p className="text-[11px] text-muted-foreground">
                  У рейтинг мережі імпортуються <strong className="text-foreground">усі рядки</strong>.
                  Зелена прив&apos;язка потрібна лише підключеним у SES-helper магазинам і
                  працівникам, щоб вони бачили свій результат у профілі.
                </p>

                <div className="max-h-[300px] overflow-auto rounded-lg border border-border">
                  <table className="w-full border-separate border-spacing-0 text-left text-xs">
                    <thead>
                      <tr className="bg-muted text-muted-foreground">
                        <th className="sticky top-0 z-10 border-b border-border bg-muted px-2.5 py-2 font-medium">
                          Місце
                        </th>
                        <th className="sticky top-0 z-10 border-b border-border bg-muted px-2.5 py-2 font-medium">
                          Магазин
                        </th>
                        {activeItem.audience === "employee" && (
                          <th className="sticky top-0 z-10 border-b border-border bg-muted px-2.5 py-2 font-medium">
                            Працівник
                          </th>
                        )}
                        <th className="sticky top-0 z-10 border-b border-border bg-muted px-2.5 py-2 font-medium">
                          Прив&apos;язка в системі
                        </th>
                        {activeBuilt.columns.map((col) => (
                          <th
                            key={col.key}
                            className={cn(
                              "sticky top-0 z-10 border-b border-border bg-muted px-2.5 py-2 text-right font-medium",
                              col.isPrimary && "text-foreground"
                            )}
                          >
                            {col.label}
                          </th>
                        ))}
                        {activeBuilt.entries.some((e) => e.rewardText) && (
                          <th className="sticky top-0 z-10 border-b border-border bg-muted px-2.5 py-2 font-medium">
                            Винагорода
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPreviewRows.slice(0, 40).map(({ entry, rowIdx }) => {
                        const showRewardCol = activeBuilt.entries.some(
                          (e) => e.rewardText
                        );
                        const rowLinkKey = `${activeItem.uid}::${rowIdx}`;
                        const isEditingLink = editingLinkRowKey === rowLinkKey;
                        const matchedStoreName = entry.storeId
                          ? stores.find((s) => s.id === entry.storeId)?.storeName
                          : null;
                        const matchedEmpName = entry.employeeId
                          ? employees.find((e) => e.id === entry.employeeId)?.displayName
                          : null;

                        return (
                          <tr
                            key={`${activeItem.uid}-${rowIdx}`}
                            className={cn(
                              "border-b border-border/60 transition-colors hover:bg-accent/40",
                              entry.isWinner && "bg-emerald-500/8"
                            )}
                          >
                            <td className="border-b border-border/60 px-2.5 py-1.5 font-medium whitespace-nowrap">
                              {entry.rankPosition !== null ? (
                                <span
                                  className={cn(
                                    "inline-flex items-center rounded px-1.5 py-0.5 text-[11px]",
                                    entry.isWinner
                                      ? "bg-emerald-500/20 font-semibold text-emerald-700 dark:text-emerald-300"
                                      : "text-muted-foreground"
                                  )}
                                >
                                  #{entry.rankPosition}
                                </span>
                              ) : (
                                <span className="text-[11px] text-muted-foreground">
                                  {entry.rankLabel || "—"}
                                </span>
                              )}
                            </td>
                            <td className="border-b border-border/60 px-2.5 py-1.5 whitespace-nowrap">
                              {entry.storeName || "—"}
                            </td>
                            {activeItem.audience === "employee" && (
                              <td className="border-b border-border/60 px-2.5 py-1.5 font-medium whitespace-nowrap">
                                {entry.employeeName || "—"}
                              </td>
                            )}
                            <td className="border-b border-border/60 px-2.5 py-1.5 min-w-[170px]">
                              {isEditingLink ? (
                                <div className="flex items-center gap-1">
                                  {activeItem.audience === "employee" ? (
                                    <AppSelect
                                      value={entry.employeeId ?? "__none__"}
                                      onValueChange={(v) => {
                                        updateItem(activeItem.uid, (prev) => ({
                                          ...prev,
                                          manualEmployeeOverrides: {
                                            ...prev.manualEmployeeOverrides,
                                            [rowIdx]: v === "__none__" ? null : v,
                                          },
                                        }));
                                        setEditingLinkRowKey(null);
                                      }}
                                      options={employeeSelectOptions}
                                      size="sm"
                                      className="h-7 flex-1 text-[11px]"
                                    />
                                  ) : (
                                    <AppSelect
                                      value={entry.storeId ?? "__none__"}
                                      onValueChange={(v) => {
                                        updateItem(activeItem.uid, (prev) => ({
                                          ...prev,
                                          manualStoreOverrides: {
                                            ...prev.manualStoreOverrides,
                                            [rowIdx]: v === "__none__" ? null : v,
                                          },
                                        }));
                                        setEditingLinkRowKey(null);
                                      }}
                                      options={storeSelectOptions}
                                      size="sm"
                                      className="h-7 flex-1 text-[11px]"
                                    />
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setEditingLinkRowKey(null)}
                                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                                    title="Закрити"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
                              ) : activeItem.audience === "employee" ? (
                                matchedEmpName ? (
                                  <div className="flex items-center gap-1.5">
                                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                                      <span className="truncate max-w-[130px]">
                                        {matchedEmpName}
                                      </span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setEditingLinkRowKey(rowLinkKey)}
                                      className="text-[11px] text-muted-foreground hover:text-foreground"
                                      title="Змінити прив'язку"
                                    >
                                      Змінити
                                    </button>
                                  </div>
                                ) : entry.storeId ? (
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[11px] text-amber-600 dark:text-amber-400">
                                      {matchedStoreName} · без акаунта
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setEditingLinkRowKey(rowLinkKey)}
                                      className="inline-flex items-center gap-0.5 text-[11px] text-primary hover:underline"
                                    >
                                      <Link2 className="h-3 w-3" />
                                      <span>Прив&apos;язати</span>
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-muted-foreground">
                                    Лише в мережі
                                  </span>
                                )
                              ) : matchedStoreName ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                                    <span className="truncate max-w-[130px]">
                                      {matchedStoreName}
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setEditingLinkRowKey(rowLinkKey)}
                                    className="text-[11px] text-muted-foreground hover:text-foreground"
                                  >
                                    Змінити
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] text-muted-foreground">
                                    Лише в мережі
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setEditingLinkRowKey(rowLinkKey)}
                                    className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground/80 hover:text-primary"
                                    title="Прив'язати до підключеного магазину"
                                  >
                                    <Link2 className="h-3 w-3" />
                                    <span>Прив&apos;язати</span>
                                  </button>
                                </div>
                              )}
                            </td>
                            {activeBuilt.columns.map((col) => (
                              <td
                                key={col.key}
                                className={cn(
                                  "border-b border-border/60 px-2.5 py-1.5 text-right tabular-nums whitespace-nowrap",
                                  col.isPrimary && "font-semibold text-foreground"
                                )}
                              >
                                {entry.cells[col.key] || "—"}
                              </td>
                            ))}
                            {showRewardCol && (
                              <td className="border-b border-border/60 px-2.5 py-1.5 text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                                {entry.rewardText || "—"}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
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
          <Button
            type="button"
            disabled={isSubmitting || includedItems.length === 0 || totalIncludedEntries === 0}
            onClick={() => void handleSubmit()}
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            <span>
              Імпортувати ({includedItems.length} табл. · {totalIncludedEntries} рядк.)
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
