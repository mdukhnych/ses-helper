"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  formatFileSize,
  getInstructionFileCategory,
  getInstructionFileFormatLabel,
  type InstructionCategory,
  type InstructionItem,
  type InstructionSortDirection,
  type InstructionSortField,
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
import { AppSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  deleteInstructionAction,
  deleteInstructionsByIdsAction,
  toggleInstructionActiveAction,
  type InstructionActionState,
} from "./actions";
import { InstructionFormDialog } from "./instruction-form-dialog";
import { ManageInstructionCategoriesDialog } from "./manage-instruction-categories-dialog";

interface InstructionsViewProps {
  instructions: InstructionItem[];
  categories: InstructionCategory[];
  isAdmin: boolean;
  pageTitle: string;
  isSectionHidden?: boolean;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function HighlightedText({
  text,
  tokens,
}: {
  text: string;
  tokens: string[];
}) {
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
            className="rounded-xs bg-amber-300/60 px-0.5 text-inherit dark:bg-amber-400/30"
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

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

function FormatBadge({
  mimeType,
  originalName,
}: {
  mimeType: string;
  originalName: string;
}) {
  const kind = getInstructionFileCategory(mimeType, originalName);
  const label = getInstructionFileFormatLabel(mimeType, originalName);

  const colorClass =
    kind === "pdf"
      ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
      : kind === "spreadsheet"
        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
        : kind === "image"
          ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
          : "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300";

  const Icon =
    kind === "spreadsheet"
      ? FileSpreadsheet
      : kind === "image"
        ? ImageIcon
        : FileText;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tracking-wide",
        colorClass
      )}
    >
      <Icon className="h-3 w-3" />
      <span>{label}</span>
    </span>
  );
}

function ClearFilteredInstructionsDialog({
  itemsToDelete,
  filterSummary,
  onFeedback,
}: {
  itemsToDelete: InstructionItem[];
  filterSummary: string;
  onFeedback: (state: InstructionActionState) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [isPending, setIsPending] = React.useState(false);

  const handleConfirm = async () => {
    setIsPending(true);
    try {
      const res = await deleteInstructionsByIdsAction(
        itemsToDelete.map((item) => item.id)
      );
      setOpen(false);
      onFeedback(res);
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
          disabled={itemsToDelete.length === 0}
          className="bg-card text-destructive hover:bg-destructive/10 hover:text-destructive"
          title={`Видалити відфільтровані інструкції (${itemsToDelete.length})`}
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>
            Очистити{itemsToDelete.length > 0 ? ` (${itemsToDelete.length})` : ""}
          </span>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Видалити інструкції ({itemsToDelete.length})?</DialogTitle>
          <DialogDescription>
            Буде безповоротно видалено{" "}
            <strong className="text-foreground">{itemsToDelete.length}</strong>{" "}
            інструкцій за поточним фільтром («{filterSummary}») разом із їхніми
            файлами у сховищі. Цю дію неможливо скасувати.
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
            <span>Видалити ({itemsToDelete.length})</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SortableColumnHeader({
  label,
  field,
  activeField,
  direction,
  onToggle,
  className,
}: {
  label: string;
  field: InstructionSortField;
  activeField: InstructionSortField;
  direction: InstructionSortDirection;
  onToggle: (field: InstructionSortField) => void;
  className?: string;
}) {
  const isActive = activeField === field;
  return (
    <th
      aria-sort={
        isActive ? (direction === "asc" ? "ascending" : "descending") : "none"
      }
      className={cn(
        "border-b border-r border-border border-r-border/70 bg-muted/60 px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground last:border-r-0",
        className
      )}
    >
      <button
        type="button"
        onClick={() => onToggle(field)}
        className={cn(
          "inline-flex items-center gap-1 transition-colors hover:text-foreground",
          isActive && "text-foreground"
        )}
      >
        <span>{label}</span>
        {isActive ? (
          direction === "asc" ? (
            <ArrowUp className="h-3.5 w-3.5" />
          ) : (
            <ArrowDown className="h-3.5 w-3.5" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-50" />
        )}
      </button>
    </th>
  );
}

export function InstructionsView({
  instructions,
  categories,
  isAdmin,
  pageTitle,
  isSectionHidden = false,
}: InstructionsViewProps) {
  const searchParams = useSearchParams();
  const focusedItemId = searchParams.get("item");
  const urlQuery = searchParams.get("q") ?? "";

  const [queryOverride, setQueryOverride] = React.useState<{
    baseUrlQuery: string;
    value: string;
  } | null>(null);
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [sortField, setSortField] =
    React.useState<InstructionSortField>("title");
  const [sortDirection, setSortDirection] =
    React.useState<InstructionSortDirection>("asc");

  const [feedback, setFeedback] = React.useState<InstructionActionState | null>(
    null
  );
  const [busyRowId, setBusyRowId] = React.useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );
  const [previewItem, setPreviewItem] = React.useState<InstructionItem | null>(
    null
  );

  const searchQuery =
    queryOverride && queryOverride.baseUrlQuery === urlQuery
      ? queryOverride.value
      : urlQuery;

  const setSearchQuery = (nextValue: string) => {
    setQueryOverride({ baseUrlQuery: urlQuery, value: nextValue });
  };

  // Прокручуємо до підсвіченої інструкції при переході з глобального пошуку (?item=...)
  React.useEffect(() => {
    if (!focusedItemId) return;
    const el = document.getElementById(`instruction-row-${focusedItemId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [focusedItemId]);

  const countByCategoryId = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of instructions) {
      if (item.categoryId) {
        counts[item.categoryId] = (counts[item.categoryId] ?? 0) + 1;
      }
    }
    return counts;
  }, [instructions]);

  const uncategorizedCount = React.useMemo(
    () => instructions.filter((item) => !item.categoryId).length,
    [instructions]
  );

  const effectiveCategoryFilter = React.useMemo(() => {
    if (categoryFilter === "all" || categoryFilter === "uncategorized") {
      return categoryFilter;
    }
    return categories.some((cat) => cat.id === categoryFilter)
      ? categoryFilter
      : "all";
  }, [categories, categoryFilter]);

  const searchTokens = React.useMemo(
    () =>
      searchQuery
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter((token) => token.length > 0),
    [searchQuery]
  );

  const handleToggleSort = (field: InstructionSortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection(field === "updatedAt" ? "desc" : "asc");
    }
  };

  const filteredAndSorted = React.useMemo(() => {
    const filtered = instructions.filter((item) => {
      if (effectiveCategoryFilter === "uncategorized" && item.categoryId) {
        return false;
      }
      if (
        effectiveCategoryFilter !== "all" &&
        effectiveCategoryFilter !== "uncategorized" &&
        item.categoryId !== effectiveCategoryFilter
      ) {
        return false;
      }

      if (searchTokens.length > 0) {
        const haystack = [
          item.title,
          item.notes,
          item.categoryName ?? "",
          item.file.originalName,
        ]
          .join(" ")
          .toLowerCase();
        if (!searchTokens.every((token) => haystack.includes(token))) {
          return false;
        }
      }

      return true;
    });

    const dir = sortDirection === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortField === "title") {
        return a.title.localeCompare(b.title, "uk") * dir;
      }
      if (sortField === "category") {
        const catA = a.categoryName ?? "яяя";
        const catB = b.categoryName ?? "яяя";
        const cmp = catA.localeCompare(catB, "uk");
        return cmp !== 0 ? cmp * dir : a.title.localeCompare(b.title, "uk");
      }
      if (sortField === "file") {
        const fmtA = getInstructionFileFormatLabel(
          a.file.mimeType,
          a.file.originalName
        );
        const fmtB = getInstructionFileFormatLabel(
          b.file.mimeType,
          b.file.originalName
        );
        const cmp = fmtA.localeCompare(fmtB, "en");
        if (cmp !== 0) return cmp * dir;
        return (a.file.sizeBytes - b.file.sizeBytes) * dir;
      }
      // updatedAt
      const cmp = a.updatedAt.localeCompare(b.updatedAt);
      return cmp !== 0 ? cmp * dir : a.title.localeCompare(b.title, "uk");
    });
  }, [
    instructions,
    effectiveCategoryFilter,
    searchTokens,
    sortField,
    sortDirection,
  ]);

  const categorySelectOptions = React.useMemo(() => {
    const opts = [
      {
        value: "all",
        label: "Усі категорії",
        hint: String(instructions.length),
      },
      ...categories.map((cat) => ({
        value: cat.id,
        label: cat.name,
        hint: String(countByCategoryId[cat.id] ?? 0),
      })),
    ];
    if (uncategorizedCount > 0) {
      opts.push({
        value: "uncategorized",
        label: "Без категорії",
        hint: String(uncategorizedCount),
      });
    }
    return opts;
  }, [categories, countByCategoryId, instructions.length, uncategorizedCount]);

  const filterSummary = React.useMemo(() => {
    const parts: string[] = [];
    if (effectiveCategoryFilter === "uncategorized") {
      parts.push("Без категорії");
    } else if (effectiveCategoryFilter !== "all") {
      const cat = categories.find((c) => c.id === effectiveCategoryFilter);
      if (cat) parts.push(cat.name);
    }
    if (searchQuery.trim()) {
      parts.push(`пошук «${searchQuery.trim()}»`);
    }
    return parts.length > 0 ? parts.join(", ") : "Усі інструкції";
  }, [effectiveCategoryFilter, categories, searchQuery]);

  const handleToggleActive = async (item: InstructionItem) => {
    if (busyRowId) return;
    setBusyRowId(item.id);
    try {
      const res = await toggleInstructionActiveAction(item.id, !item.isActive);
      setFeedback(res);
    } finally {
      setBusyRowId(null);
    }
  };

  const handleDelete = async (item: InstructionItem) => {
    if (busyRowId) return;
    setBusyRowId(item.id);
    try {
      const res = await deleteInstructionAction(item.id);
      setConfirmDeleteId(null);
      setFeedback(res);
    } finally {
      setBusyRowId(null);
    }
  };

  const previewSource = React.useMemo<PreviewFileSource | null>(() => {
    if (!previewItem) return null;
    const f = previewItem.file;
    return {
      id: f.id,
      inlineUrl: `/api/files/${f.id}`,
      downloadUrl: `/api/files/${f.id}?download=1`,
      originalName: f.originalName,
      mimeType: f.mimeType,
      sizeBytes: f.sizeBytes,
      withCredentials: true,
    };
  }, [previewItem]);

  const mobileSortValue = `${sortField}:${sortDirection}`;
  const handleMobileSortChange = (value: string) => {
    const [f, d] = value.split(":");
    if (
      (f === "title" || f === "category" || f === "file" || f === "updatedAt") &&
      (d === "asc" || d === "desc")
    ) {
      setSortField(f);
      setSortDirection(d);
    }
  };

  const hasActiveFilters =
    effectiveCategoryFilter !== "all" || searchQuery.trim().length > 0;

  return (
    <div className="space-y-4 animate-page-enter">
      {/* Шапка сторінки */}
      <section className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">
            {pageTitle}
          </h1>
          <Badge
            variant="secondary"
            className="shrink-0 tabular-nums"
            title={`Усього інструкцій: ${instructions.length}`}
          >
            {instructions.length}
          </Badge>
          {isAdmin && isSectionHidden ? (
            <Badge
              variant="outline"
              className="shrink-0 gap-1 text-muted-foreground"
              title="Цей розділ приховано від працівників і магазинів"
            >
              <EyeOff className="h-3 w-3" />
              <span>Приховано</span>
            </Badge>
          ) : null}
        </div>

        {isAdmin ? (
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <ManageInstructionCategoriesDialog
              categories={categories}
              countByCategoryId={countByCategoryId}
              onFeedback={setFeedback}
            />
            <ClearFilteredInstructionsDialog
              itemsToDelete={filteredAndSorted}
              filterSummary={filterSummary}
              onFeedback={setFeedback}
            />
            <InstructionFormDialog
              mode="create"
              categories={categories}
              defaultCategoryId={
                effectiveCategoryFilter !== "all" &&
                effectiveCategoryFilter !== "uncategorized"
                  ? effectiveCategoryFilter
                  : null
              }
              onSuccess={(message) =>
                setFeedback({ status: "success", message })
              }
            />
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

      {/* Панель пошуку та фільтрів */}
      <section
        aria-label="Пошук та фільтри інструкцій"
        className="rounded-xl border border-border bg-card p-2.5 shadow-sm sm:px-3.5 dark:shadow-black/30 animate-card-enter"
      >
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div className="relative min-w-0 flex-1 md:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Пошук за назвою, приміткою або файлом..."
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

          <div className="flex flex-wrap items-center gap-2">
            <AppSelect
              ariaLabel="Фільтр за категорією"
              size="sm"
              value={effectiveCategoryFilter}
              onValueChange={setCategoryFilter}
              className="w-full sm:w-52"
              options={categorySelectOptions}
            />

            {/* Сортування для мобільних екранів (на десктопі сортується кліком по заголовках таблиці) */}
            <div className="w-full sm:w-44 md:hidden">
              <AppSelect
                ariaLabel="Сортування списку"
                size="sm"
                value={mobileSortValue}
                onValueChange={handleMobileSortChange}
                className="w-full"
                options={[
                  { value: "title:asc", label: "Назва (А → Я)" },
                  { value: "title:desc", label: "Назва (Я → А)" },
                  { value: "category:asc", label: "Категорія (А → Я)" },
                  { value: "updatedAt:desc", label: "Спочатку новіші" },
                  { value: "updatedAt:asc", label: "Спочатку старіші" },
                ]}
              />
            </div>

            {hasActiveFilters ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setSearchQuery("");
                  setCategoryFilter("all");
                }}
              >
                Скинути
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Порожній стан або список інструкцій */}
      {instructions.length === 0 ? (
        <section className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            <BookOpen className="h-6 w-6" />
          </div>
          <div className="max-w-md space-y-1">
            <h2 className="text-base font-semibold text-foreground">
              Інструкцій поки немає
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {isAdmin
                ? "Додайте першу інструкцію або завантажте одразу кілька файлів пакетом (PDF, фото, Word, Excel/CSV)."
                : "Адміністратор ще не додав файли інструкцій у цей розділ."}
            </p>
          </div>
          {isAdmin ? (
            <div className="pt-1">
              <InstructionFormDialog
                mode="create"
                categories={categories}
                onSuccess={(message) =>
                  setFeedback({ status: "success", message })
                }
              />
            </div>
          ) : null}
        </section>
      ) : filteredAndSorted.length === 0 ? (
        <section className="rounded-xl border border-border bg-card p-10 text-center shadow-sm">
          <p className="text-sm font-medium text-foreground">
            За вибраними фільтрами інструкцій не знайдено
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Спробуйте змінити пошуковий запит або категорію.
          </p>
        </section>
      ) : (
        <>
          {/* Десктопна сортована таблиця */}
          <section className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-sm md:block dark:shadow-black/30 animate-card-enter">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr>
                    <SortableColumnHeader
                      label="Назва"
                      field="title"
                      activeField={sortField}
                      direction={sortDirection}
                      onToggle={handleToggleSort}
                    />
                    <SortableColumnHeader
                      label="Категорія"
                      field="category"
                      activeField={sortField}
                      direction={sortDirection}
                      onToggle={handleToggleSort}
                      className="w-48"
                    />
                    <SortableColumnHeader
                      label="Файл"
                      field="file"
                      activeField={sortField}
                      direction={sortDirection}
                      onToggle={handleToggleSort}
                      className="w-40"
                    />
                    <SortableColumnHeader
                      label="Оновлено"
                      field="updatedAt"
                      activeField={sortField}
                      direction={sortDirection}
                      onToggle={handleToggleSort}
                      className="w-28"
                    />
                    <th className="w-36 border-b border-border bg-muted/60 px-3 py-2.5 text-right text-xs font-semibold text-muted-foreground">
                      Дії
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80">
                  {filteredAndSorted.map((item) => {
                    const isFocused = focusedItemId === item.id;
                    const isConfirmingDelete = confirmDeleteId === item.id;
                    const isBusy = busyRowId === item.id;

                    return (
                      <tr
                        key={item.id}
                        id={`instruction-row-${item.id}`}
                        className={cn(
                          "transition-colors hover:bg-accent/45",
                          !item.isActive && "opacity-65",
                          isFocused && "bg-primary/10 ring-1 ring-inset ring-primary/40"
                        )}
                      >
                        <td className="border-r border-border/70 px-3 py-2.5 align-middle">
                          <div className="flex items-start gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewItem(item)}
                              className="group min-w-0 flex-1 text-left"
                              title={`Відкрити «${item.file.originalName}»`}
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium text-foreground group-hover:text-primary group-hover:underline">
                                  <HighlightedText
                                    text={item.title}
                                    tokens={searchTokens}
                                  />
                                </span>
                                {isAdmin && !item.isActive ? (
                                  <Badge
                                    variant="outline"
                                    className="h-5 gap-1 px-1.5 text-[10px] text-muted-foreground"
                                  >
                                    <EyeOff className="h-2.5 w-2.5" />
                                    <span>Приховано</span>
                                  </Badge>
                                ) : null}
                              </div>
                              {item.notes ? (
                                <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                                  <HighlightedText
                                    text={item.notes}
                                    tokens={searchTokens}
                                  />
                                </p>
                              ) : null}
                            </button>
                          </div>
                        </td>

                        <td className="border-r border-border/70 px-3 py-2.5 align-middle">
                          {item.categoryName ? (
                            <Badge variant="secondary" className="font-normal">
                              <HighlightedText
                                text={item.categoryName}
                                tokens={searchTokens}
                              />
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Без категорії
                            </span>
                          )}
                        </td>

                        <td className="border-r border-border/70 px-3 py-2.5 align-middle">
                          <div className="flex items-center gap-2">
                            <FormatBadge
                              mimeType={item.file.mimeType}
                              originalName={item.file.originalName}
                            />
                            <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                              {formatFileSize(item.file.sizeBytes)}
                            </span>
                          </div>
                        </td>

                        <td className="whitespace-nowrap border-r border-border/70 px-3 py-2.5 align-middle text-xs tabular-nums text-muted-foreground">
                          {formatShortDate(item.updatedAt)}
                        </td>

                        <td className="px-3 py-2 align-middle text-right">
                          <div className="inline-flex items-center justify-end gap-0.5">
                            {isConfirmingDelete ? (
                              <div className="inline-flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/5 px-1.5 py-0.5">
                                <span className="text-[11px] font-medium text-destructive">
                                  Видалити?
                                </span>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  className="h-6 px-2 text-xs"
                                  disabled={isBusy}
                                  onClick={() => void handleDelete(item)}
                                >
                                  {isBusy ? (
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
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Ні
                                </Button>
                              </div>
                            ) : (
                              <>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8"
                                  onClick={() => setPreviewItem(item)}
                                  aria-label="Переглянути файл"
                                  title="Переглянути файл"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </Button>

                                <Button
                                  asChild
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8"
                                  title={`Завантажити (${item.file.originalName})`}
                                >
                                  <a
                                    href={`/api/files/${item.file.id}?download=1`}
                                    download={item.file.originalName}
                                    aria-label="Завантажити файл"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                  </a>
                                </Button>

                                {isAdmin ? (
                                  <>
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleToggleActive(item)
                                      }
                                      aria-label={
                                        item.isActive
                                          ? "Приховати інструкцію"
                                          : "Показати інструкцію"
                                      }
                                      title={
                                        item.isActive
                                          ? "Приховати від працівників і магазинів"
                                          : "Показати працівникам і магазинам"
                                      }
                                    >
                                      {isBusy ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : item.isActive ? (
                                        <EyeOff className="h-3.5 w-3.5" />
                                      ) : (
                                        <Eye className="h-3.5 w-3.5" />
                                      )}
                                    </Button>

                                    <InstructionFormDialog
                                      mode="edit"
                                      categories={categories}
                                      instruction={item}
                                      onSuccess={(message) =>
                                        setFeedback({
                                          status: "success",
                                          message,
                                        })
                                      }
                                    />

                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                      disabled={isBusy}
                                      onClick={() =>
                                        setConfirmDeleteId(item.id)
                                      }
                                      aria-label="Видалити інструкцію"
                                      title="Видалити інструкцію"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                ) : null}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Мобільні адаптивні картки (< md) */}
          <section className="space-y-2.5 md:hidden animate-card-enter">
            {filteredAndSorted.map((item) => {
              const isFocused = focusedItemId === item.id;
              const isConfirmingDelete = confirmDeleteId === item.id;
              const isBusy = busyRowId === item.id;

              return (
                <article
                  key={item.id}
                  id={`instruction-card-${item.id}`}
                  className={cn(
                    "rounded-xl border border-border bg-card p-3 shadow-sm dark:shadow-black/30",
                    !item.isActive && "opacity-70",
                    isFocused && "border-primary ring-1 ring-primary/40"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="w-full text-left"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold leading-snug text-foreground">
                        <HighlightedText
                          text={item.title}
                          tokens={searchTokens}
                        />
                      </span>
                      <FormatBadge
                        mimeType={item.file.mimeType}
                        originalName={item.file.originalName}
                      />
                    </div>

                    {item.notes ? (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        <HighlightedText
                          text={item.notes}
                          tokens={searchTokens}
                        />
                      </p>
                    ) : null}

                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      {item.categoryName ? (
                        <Badge
                          variant="secondary"
                          className="h-5 px-1.5 text-[11px] font-normal"
                        >
                          {item.categoryName}
                        </Badge>
                      ) : null}
                      {isAdmin && !item.isActive ? (
                        <Badge
                          variant="outline"
                          className="h-5 gap-1 px-1.5 text-[10px]"
                        >
                          <EyeOff className="h-2.5 w-2.5" />
                          <span>Приховано</span>
                        </Badge>
                      ) : null}
                      <span className="tabular-nums">
                        {formatFileSize(item.file.sizeBytes)}
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">
                        {formatShortDate(item.updatedAt)}
                      </span>
                    </div>
                  </button>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-border/70 pt-2">
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="h-7 px-2.5 text-xs"
                        onClick={() => setPreviewItem(item)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Відкрити</span>
                      </Button>
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="h-7 bg-card px-2 text-xs"
                      >
                        <a
                          href={`/api/files/${item.file.id}?download=1`}
                          download={item.file.originalName}
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    </div>

                    {isAdmin ? (
                      isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            className="h-7 px-2 text-xs"
                            disabled={isBusy}
                            onClick={() => void handleDelete(item)}
                          >
                            {isBusy ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              "Видалити"
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Ні
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-0.5">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            disabled={isBusy}
                            onClick={() => void handleToggleActive(item)}
                            aria-label={
                              item.isActive ? "Приховати" : "Показати"
                            }
                          >
                            {item.isActive ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </Button>
                          <InstructionFormDialog
                            mode="edit"
                            categories={categories}
                            instruction={item}
                            onSuccess={(message) =>
                              setFeedback({ status: "success", message })
                            }
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label="Видалити"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )
                    ) : null}
                  </div>
                </article>
              );
            })}
          </section>
        </>
      )}

      {/* Вбудований переглядач файлів */}
      <FilePreviewModal
        open={Boolean(previewItem)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setPreviewItem(null);
          }
        }}
        source={previewSource}
        heading={previewItem ? previewItem.title : "Перегляд інструкції"}
      />
    </div>
  );
}
