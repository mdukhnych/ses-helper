"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpDown,
  Calendar,
  ChevronDown,
  Clock,
  Columns3,
  Eye,
  EyeOff,
  FileDown,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Paperclip,
  RectangleHorizontal,
  RectangleVertical,
  Search,
  Table2,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  DEFAULT_PROMO_PDF_OPTIONS,
  PROMO_PDF_COLUMNS,
  PROMO_SORT_LABELS,
  PROMO_STATUS_FILTER_LABELS,
  PROMO_STATUS_LABELS,
  formatDaysUk,
  formatFileSize,
  formatPromoPeriod,
  getPromoDaysRemaining,
  getPromoDaysUntilStart,
  getPromoStatus,
  isSpreadsheetFile,
  type PromoCategory,
  type PromoItem,
  type PromoPdfColumns,
  type PromoPdfFormat,
  type PromoPdfOptions,
  type PromoPdfOrientation,
  type PromoPdfScope,
  type PromoSortMode,
  type PromoStatus,
  type PromoStatusFilter,
  type StoredFileMeta,
} from "@ses-helper/shared";
import {
  FilePreviewModal,
  PdfSettingsCheckbox,
  PdfSettingsSection,
  type PreviewFileSource,
} from "@/components/files/file-viewer-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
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
import { generatePromosPdf } from "@/lib/pdf/promos-pdf";
import { cn } from "@/lib/utils";
import {
  deletePromoAction,
  deletePromosByIdsAction,
  togglePromoActiveAction,
  type PromoActionState,
} from "./actions";
import { ManagePromoCategoriesDialog } from "./manage-promo-categories-dialog";
import { PromoFormDialog } from "./promo-form-dialog";

interface PromosViewProps {
  promos: PromoItem[];
  categories: PromoCategory[];
  todayIso: string;
  isAdmin: boolean;
  allowPdfExport: boolean;
  hasPromoTable: boolean;
  pageTitle: string;
  isSectionHidden?: boolean;
}

const STATUS_FILTER_ORDER: PromoStatusFilter[] = [
  "active",
  "upcoming",
  "ended",
  "all",
];

const SORT_MODE_ORDER: PromoSortMode[] = [
  "title_asc",
  "ending_soon",
  "newest",
];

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
        const isMatch = tokens.some(
          (token) => part.toLowerCase() === token.toLowerCase()
        );
        return isMatch ? (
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

function renderInlineRichText(text: string): React.ReactNode[] {
  const tokenPattern = /(\*\*[^*]+\*\*|https?:\/\/[^\s)]+)/g;
  const parts = text.split(tokenPattern);

  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={index} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={index}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all font-medium text-primary underline underline-offset-2 hover:opacity-80"
        >
          {part}
        </a>
      );
    }
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}

function FormattedPromoDescription({ text }: { text: string }) {
  const trimmed = text.trim();
  if (!trimmed) {
    return (
      <p className="text-sm italic text-muted-foreground">
        Детальний опис акції ще не додано.
      </p>
    );
  }

  const lines = trimmed.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let bulletItems: string[] = [];
  let numberedItems: { marker: string; text: string }[] = [];
  let paragraphLines: string[] = [];

  const flushBullets = (key: string) => {
    if (bulletItems.length === 0) return;
    blocks.push(
      <ul key={key} className="list-disc space-y-1 pl-5 text-sm leading-relaxed">
        {bulletItems.map((entry, idx) => (
          <li key={idx}>{renderInlineRichText(entry)}</li>
        ))}
      </ul>
    );
    bulletItems = [];
  };

  const flushNumbered = (key: string) => {
    if (numberedItems.length === 0) return;
    blocks.push(
      <ol key={key} className="space-y-1 pl-1 text-sm leading-relaxed">
        {numberedItems.map((entry, idx) => (
          <li key={idx} className="flex items-start gap-2">
            <span className="min-w-5 shrink-0 text-right font-semibold tabular-nums text-muted-foreground">
              {entry.marker}.
            </span>
            <span className="min-w-0 flex-1">
              {renderInlineRichText(entry.text)}
            </span>
          </li>
        ))}
      </ol>
    );
    numberedItems = [];
  };

  const flushParagraph = (key: string) => {
    if (paragraphLines.length === 0) return;
    blocks.push(
      <p key={key} className="text-sm leading-relaxed">
        {paragraphLines.map((line, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 ? <br /> : null}
            {renderInlineRichText(line)}
          </React.Fragment>
        ))}
      </p>
    );
    paragraphLines = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushBullets(`ul-${index}`);
      flushNumbered(`ol-${index}`);
      flushParagraph(`p-${index}`);
      return;
    }

    const headingMatch = /^#{1,3}\s+(.+)$/.exec(line);
    if (headingMatch) {
      flushBullets(`ul-${index}`);
      flushNumbered(`ol-${index}`);
      flushParagraph(`p-${index}`);
      blocks.push(
        <h4
          key={`h-${index}`}
          className="pt-1 text-sm font-semibold text-foreground"
        >
          {renderInlineRichText(headingMatch[1])}
        </h4>
      );
      return;
    }

    const numberedMatch = /^(\d+)[.)]\s+(.+)$/.exec(line);
    if (numberedMatch) {
      flushBullets(`ul-${index}`);
      flushParagraph(`p-${index}`);
      numberedItems.push({
        marker: numberedMatch[1],
        text: numberedMatch[2],
      });
      return;
    }

    const bulletMatch = /^[-•*]\s+(.+)$/.exec(line);
    if (bulletMatch) {
      flushNumbered(`ol-${index}`);
      flushParagraph(`p-${index}`);
      bulletItems.push(bulletMatch[1]);
      return;
    }

    flushBullets(`ul-${index}`);
    flushNumbered(`ol-${index}`);
    paragraphLines.push(line);
  });

  flushBullets("ul-end");
  flushNumbered("ol-end");
  flushParagraph("p-end");

  return <div className="space-y-2.5 text-foreground">{blocks}</div>;
}

function getFileExtBadge(fileName: string): string {
  const lastDot = fileName.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === fileName.length - 1) {
    return "FILE";
  }
  return fileName.slice(lastDot + 1).toUpperCase();
}

function PromoStatusBadge({
  promo,
  status,
  todayIso,
}: {
  promo: PromoItem;
  status: PromoStatus;
  todayIso: string;
}) {
  if (status === "active") {
    const daysLeft = getPromoDaysRemaining(promo.endsAt, todayIso);
    if (daysLeft === 0) {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
          <Clock className="h-3 w-3" />
          <span>Останній день</span>
        </span>
      );
    }
    if (daysLeft !== null && daysLeft > 0 && daysLeft <= 3) {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
          <Clock className="h-3 w-3" />
          <span>Ще {formatDaysUk(daysLeft)}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex shrink-0 items-center rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
        {PROMO_STATUS_LABELS.active}
      </span>
    );
  }

  if (status === "upcoming") {
    const daysUntil = getPromoDaysUntilStart(promo.startsAt, todayIso);
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-500/35 bg-blue-500/12 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-400">
        <span>
          {daysUntil !== null && daysUntil <= 7
            ? `Через ${formatDaysUk(daysUntil)}`
            : PROMO_STATUS_LABELS.upcoming}
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center rounded-md border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
      {PROMO_STATUS_LABELS.ended}
    </span>
  );
}

function ClearFilteredPromosDialog({
  promosToDelete,
  filterSummary,
  onFeedback,
}: {
  promosToDelete: PromoItem[];
  filterSummary: string;
  onFeedback: (state: PromoActionState) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [isClearing, setIsClearing] = React.useState(false);

  const count = promosToDelete.length;
  const totalFiles = React.useMemo(
    () => promosToDelete.reduce((sum, promo) => sum + promo.files.length, 0),
    [promosToDelete]
  );

  const handleConfirm = async () => {
    if (isClearing || count === 0) return;
    setIsClearing(true);
    try {
      const result = await deletePromosByIdsAction(
        promosToDelete.map((p) => p.id)
      );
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
          disabled={count === 0}
          className="bg-card text-muted-foreground hover:border-destructive/50 hover:text-destructive"
          title={
            count === 0
              ? "У поточному фільтрі немає акцій для очищення"
              : `Видалити відфільтровані акції (${filterSummary}: ${count})`
          }
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Очистити{count > 0 ? ` (${count})` : ""}</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Очистити відфільтровані акції?</DialogTitle>
          <DialogDescription>
            Обраний фільтр:{" "}
            <strong className="font-medium text-foreground">
              {filterSummary}
            </strong>
            . Буде безповоротно видалено акцій:{" "}
            <strong className="font-medium text-foreground">{count}</strong>
            {totalFiles > 0 ? (
              <>
                {" "}
                разом із прикріпленими файлами (
                <strong className="font-medium text-foreground">
                  {totalFiles}
                </strong>
                )
              </>
            ) : null}
            . Цю дію неможливо скасувати.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border bg-muted/35 p-2.5 text-xs">
          {promosToDelete.slice(0, 6).map((promo) => (
            <div
              key={promo.id}
              className="flex items-center justify-between gap-2 text-foreground"
            >
              <span className="truncate font-medium">{promo.title}</span>
              <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                {formatPromoPeriod(promo.startsAt, promo.endsAt)}
              </span>
            </div>
          ))}
          {count > 6 ? (
            <p className="pt-1 text-[11px] text-muted-foreground">
              …та ще {count - 6} акцій
            </p>
          ) : null}
        </div>

        <DialogFooter className="pt-1">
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
            onClick={handleConfirm}
          >
            {isClearing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Видалення...</span>
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4" />
                <span>Видалити ({count})</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface PromoAccordionCardProps {
  promo: PromoItem;
  status: PromoStatus;
  todayIso: string;
  categories: PromoCategory[];
  searchTokens: string[];
  isAdmin: boolean;
  defaultOpen?: boolean;
  isHighlighted?: boolean;
  onOpenFile: (promoTitle: string, file: StoredFileMeta) => void;
  onFeedback: (state: PromoActionState) => void;
}

function PromoAccordionCard({
  promo,
  status,
  todayIso,
  categories,
  searchTokens,
  isAdmin,
  defaultOpen = false,
  isHighlighted = false,
  onOpenFile,
  onFeedback,
}: PromoAccordionCardProps) {
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [isBusy, setIsBusy] = React.useState(false);

  const imageFiles = React.useMemo(
    () => promo.files.filter((file) => file.mimeType.startsWith("image/")),
    [promo.files]
  );
  const documentFiles = React.useMemo(
    () => promo.files.filter((file) => !file.mimeType.startsWith("image/")),
    [promo.files]
  );

  const handleToggleActive = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await togglePromoActiveAction(promo.id, !promo.isActive);
      onFeedback(result);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await deletePromoAction(promo.id);
      onFeedback(result);
    } finally {
      setIsBusy(false);
      setConfirmDelete(false);
    }
  };

  const periodLabel = formatPromoPeriod(promo.startsAt, promo.endsAt);

  return (
    <Collapsible
      id={`promo-card-${promo.id}`}
      defaultOpen={defaultOpen}
      className={cn(
        "group/promo overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-[border-color,box-shadow,opacity] duration-200 hover:border-foreground/25 hover:shadow-md data-[state=open]:border-foreground/20 data-[state=open]:shadow-md dark:shadow-black/35",
        status === "ended" && "opacity-85",
        !promo.isActive && "border-dashed opacity-70",
        isHighlighted && "border-primary/45 ring-2 ring-primary/50"
      )}
    >
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="flex w-full flex-col gap-2 px-3.5 py-3 text-left transition-colors hover:bg-accent/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-4 md:flex-row md:items-center md:justify-between md:gap-4"
        >
          <div className="min-w-0 flex-1 space-y-1.5 md:space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <PromoStatusBadge
                promo={promo}
                status={status}
                todayIso={todayIso}
              />
              {promo.categoryName ? (
                <Badge
                  variant="secondary"
                  className="h-5 px-2 text-[11px] font-medium"
                >
                  <HighlightedText
                    text={promo.categoryName}
                    tokens={searchTokens}
                  />
                </Badge>
              ) : null}
              {isAdmin && !promo.isActive ? (
                <Badge
                  variant="outline"
                  className="h-5 gap-1 px-1.5 text-[10px] text-muted-foreground"
                >
                  <EyeOff className="h-3 w-3" />
                  <span>Приховано</span>
                </Badge>
              ) : null}
            </div>

            <p className="text-sm font-semibold leading-snug text-foreground sm:text-base">
              <HighlightedText text={promo.title} tokens={searchTokens} />
            </p>
          </div>

          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border/60 pt-2 md:justify-end md:border-t-0 md:pt-0">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium tabular-nums text-foreground/85">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span>{periodLabel}</span>
              </span>

              {promo.files.length > 0 ? (
                <span
                  title={`Прикріплено файлів: ${promo.files.length}`}
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/50 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-foreground/85"
                >
                  <Paperclip className="h-3 w-3 text-muted-foreground" />
                  <span>{promo.files.length}</span>
                </span>
              ) : null}
            </div>

            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]/promo:rotate-180" />
          </div>
        </button>
      </CollapsibleTrigger>

      <CollapsibleContent>
        <div className="space-y-4 border-t border-border px-3.5 py-4 sm:px-5">
          <FormattedPromoDescription text={promo.description} />

          {promo.files.length > 0 ? (
            <div className="space-y-3 border-t border-border/70 pt-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Paperclip className="h-3.5 w-3.5" />
                <span>Прикріплені матеріали ({promo.files.length})</span>
              </div>

              {imageFiles.length > 0 ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                  {imageFiles.map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => onOpenFile(promo.title, file)}
                      className="group/thumb flex flex-col overflow-hidden rounded-lg border border-border bg-muted/30 text-left transition-all hover:border-foreground/30 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/api/files/${file.id}`}
                          alt={file.originalName}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover/thumb:scale-[1.03]"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 px-2 py-1.5">
                        <ImageIcon className="h-3 w-3 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 truncate text-[11px] font-medium text-foreground">
                          <HighlightedText
                            text={file.originalName}
                            tokens={searchTokens}
                          />
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              ) : null}

              {documentFiles.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {documentFiles.map((file) => {
                    const isExcel = isSpreadsheetFile(
                      file.mimeType,
                      file.originalName
                    );
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => onOpenFile(promo.title, file)}
                        title={`Відкрити ${file.originalName} (${formatFileSize(file.sizeBytes)})`}
                        className="inline-flex max-w-full cursor-pointer items-center gap-2 rounded-lg border border-border bg-muted/35 px-3 py-2 text-left text-xs transition-colors hover:border-foreground/30 hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {isExcel ? (
                          <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <FileText className="h-4 w-4 shrink-0 text-primary" />
                        )}
                        <span className="min-w-0 truncate font-medium text-foreground">
                          <HighlightedText
                            text={file.originalName}
                            tokens={searchTokens}
                          />
                        </span>
                        <Badge
                          variant="secondary"
                          className="h-5 shrink-0 px-1.5 text-[10px]"
                        >
                          {getFileExtBadge(file.originalName)}
                        </Badge>
                        <span className="hidden shrink-0 text-[11px] tabular-nums text-muted-foreground sm:inline">
                          {formatFileSize(file.sizeBytes)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {isAdmin ? (
          <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-border bg-muted/55 px-3.5 py-2.5 sm:px-4 dark:bg-muted/35">
            <PromoFormDialog
              mode="edit"
              categories={categories}
              promo={promo}
              onSuccess={(message) =>
                onFeedback({ status: "success", message })
              }
            />

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="bg-card"
              disabled={isBusy}
              onClick={handleToggleActive}
            >
              {isBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : promo.isActive ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              <span>{promo.isActive ? "Приховати" : "Показати"}</span>
            </Button>

            {confirmDelete ? (
              <div className="flex items-center gap-1.5 pl-1">
                <span className="text-xs text-muted-foreground">Видалити?</span>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={isBusy}
                  onClick={handleDelete}
                >
                  {isBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Так"
                  )}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="bg-card"
                  disabled={isBusy}
                  onClick={() => setConfirmDelete(false)}
                >
                  Ні
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-muted-foreground hover:text-destructive"
                disabled={isBusy}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Видалити</span>
              </Button>
            )}
          </div>
        ) : null}
      </CollapsibleContent>
    </Collapsible>
  );
}

export function PromosView({
  promos,
  categories,
  todayIso,
  isAdmin,
  allowPdfExport,
  hasPromoTable,
  pageTitle,
  isSectionHidden = false,
}: PromosViewProps) {
  const searchParams = useSearchParams();
  const focusedItemId = searchParams.get("item");
  const urlQuery = searchParams.get("q") ?? "";

  const focusedPromo = React.useMemo(
    () =>
      focusedItemId
        ? (promos.find((entry) => entry.id === focusedItemId) ?? null)
        : null,
    [promos, focusedItemId]
  );

  const defaultStatusFilter: PromoStatusFilter = focusedPromo
    ? getPromoStatus(focusedPromo, todayIso)
    : "active";

  const baseFocusKey = focusedItemId ?? "";
  const [statusOverride, setStatusOverride] = React.useState<{
    baseKey: string;
    value: PromoStatusFilter;
  } | null>(null);
  const statusFilter =
    statusOverride && statusOverride.baseKey === baseFocusKey
      ? statusOverride.value
      : defaultStatusFilter;
  const setStatusFilter = (next: PromoStatusFilter) => {
    setStatusOverride({ baseKey: baseFocusKey, value: next });
  };

  const [queryOverride, setQueryOverride] = React.useState<{
    baseUrlQuery: string;
    value: string;
  } | null>(null);
  const searchQuery =
    queryOverride && queryOverride.baseUrlQuery === urlQuery
      ? queryOverride.value
      : urlQuery;
  const setSearchQuery = (next: string) => {
    setQueryOverride({ baseUrlQuery: urlQuery, value: next });
  };

  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [sortMode, setSortMode] = React.useState<PromoSortMode>("title_asc");
  const [feedback, setFeedback] = React.useState<PromoActionState | null>(null);
  const [previewFile, setPreviewFile] = React.useState<{
    promoTitle: string;
    file: StoredFileMeta;
  } | null>(null);

  // Вбудований перегляд згенерованого PDF по акціях
  const [pdfOpen, setPdfOpen] = React.useState(false);
  const [pdfOptions, setPdfOptions] = React.useState<PromoPdfOptions>(
    DEFAULT_PROMO_PDF_OPTIONS
  );
  const [isGeneratingPdf, setIsGeneratingPdf] = React.useState(false);
  const [pdfSource, setPdfSource] = React.useState<PreviewFileSource | null>(
    null
  );
  const pdfBlobUrlRef = React.useRef<string | null>(null);
  const pdfRenderSeqRef = React.useRef(0);

  const revokePdfUrl = React.useCallback(() => {
    if (pdfBlobUrlRef.current) {
      URL.revokeObjectURL(pdfBlobUrlRef.current);
      pdfBlobUrlRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      revokePdfUrl();
    };
  }, [revokePdfUrl]);

  React.useEffect(() => {
    if (!focusedItemId) return;
    const element = document.getElementById(`promo-card-${focusedItemId}`);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [focusedItemId, statusFilter]);

  const enrichedPromos = React.useMemo(
    () =>
      promos.map((promo) => ({
        promo,
        status: getPromoStatus(promo, todayIso),
      })),
    [promos, todayIso]
  );

  const statusCounts = React.useMemo(() => {
    const counts: Record<PromoStatusFilter, number> = {
      active: 0,
      upcoming: 0,
      ended: 0,
      all: enrichedPromos.length,
    };
    for (const entry of enrichedPromos) {
      counts[entry.status] += 1;
    }
    return counts;
  }, [enrichedPromos]);

  const promoCountByCategoryId = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const promo of promos) {
      if (promo.categoryId) {
        counts[promo.categoryId] = (counts[promo.categoryId] ?? 0) + 1;
      }
    }
    return counts;
  }, [promos]);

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

  const filteredEntries = React.useMemo(() => {
    const matched = enrichedPromos.filter(({ promo, status }) => {
      if (statusFilter !== "all" && status !== statusFilter) {
        return false;
      }
      if (effectiveCategoryFilter === "uncategorized") {
        if (promo.categoryId !== null) return false;
      } else if (
        effectiveCategoryFilter !== "all" &&
        promo.categoryId !== effectiveCategoryFilter
      ) {
        return false;
      }
      if (searchTokens.length > 0) {
        const filesText = promo.files.map((f) => f.originalName).join(" ");
        const haystack =
          `${promo.title} ${promo.categoryName ?? ""} ${promo.description} ${filesText}`.toLowerCase();
        if (!searchTokens.every((token) => haystack.includes(token))) {
          return false;
        }
      }
      return true;
    });

    const sorted = [...matched];
    sorted.sort((a, b) => {
      if (sortMode === "title_asc") {
        return a.promo.title.localeCompare(b.promo.title, "uk");
      }
      if (sortMode === "newest") {
        return b.promo.createdAt.localeCompare(a.promo.createdAt);
      }

      // ending_soon: спочатку активні (найближча дата закінчення зверху, безстрокові нижче),
      // потім заплановані (найближчий старт зверху), потім завершені (нещодавно завершені зверху)
      const statusWeight: Record<PromoStatus, number> = {
        active: 0,
        upcoming: 1,
        ended: 2,
      };
      if (statusWeight[a.status] !== statusWeight[b.status]) {
        return statusWeight[a.status] - statusWeight[b.status];
      }
      if (a.status === "active") {
        const endA = a.promo.endsAt ?? "9999-12-31";
        const endB = b.promo.endsAt ?? "9999-12-31";
        if (endA !== endB) return endA.localeCompare(endB);
      } else if (a.status === "upcoming") {
        const startA = a.promo.startsAt ?? "9999-12-31";
        const startB = b.promo.startsAt ?? "9999-12-31";
        if (startA !== startB) return startA.localeCompare(startB);
      } else {
        const endA = a.promo.endsAt ?? "0000-01-01";
        const endB = b.promo.endsAt ?? "0000-01-01";
        if (endA !== endB) return endB.localeCompare(endA);
      }
      return b.promo.createdAt.localeCompare(a.promo.createdAt);
    });

    return sorted;
  }, [
    enrichedPromos,
    statusFilter,
    effectiveCategoryFilter,
    searchTokens,
    sortMode,
  ]);

  const filterSummary = React.useMemo(() => {
    const parts = [PROMO_STATUS_FILTER_LABELS[statusFilter]];
    if (effectiveCategoryFilter === "uncategorized") {
      parts.push("Без категорії");
    } else if (effectiveCategoryFilter !== "all") {
      const cat = categories.find((c) => c.id === effectiveCategoryFilter);
      if (cat) parts.push(cat.name);
    }
    if (searchQuery.trim()) {
      parts.push(`«${searchQuery.trim()}»`);
    }
    return parts.join(" · ");
  }, [statusFilter, effectiveCategoryFilter, categories, searchQuery]);

  const previewSource: PreviewFileSource | null = previewFile
    ? {
        id: previewFile.file.id,
        inlineUrl: `/api/files/${previewFile.file.id}`,
        downloadUrl: `/api/files/${previewFile.file.id}?download=1`,
        originalName: previewFile.file.originalName,
        mimeType: previewFile.file.mimeType,
        sizeBytes: previewFile.file.sizeBytes,
        withCredentials: true,
      }
    : null;

  const hasUncategorized = React.useMemo(
    () => promos.some((promo) => promo.categoryId === null),
    [promos]
  );

  const activeVisiblePromos = React.useMemo(
    () =>
      enrichedPromos
        .filter(({ promo, status }) => promo.isActive && status === "active")
        .map(({ promo }) => promo),
    [enrichedPromos]
  );

  const filteredVisiblePromos = React.useMemo(
    () =>
      filteredEntries
        .filter(({ promo }) => promo.isActive)
        .map(({ promo }) => promo),
    [filteredEntries]
  );

  const canGeneratePdf =
    activeVisiblePromos.length > 0 || filteredVisiblePromos.length > 0;

  const currentPdfTargetPromos = React.useMemo(() => {
    if (pdfOptions.scope === "filtered") {
      return filteredVisiblePromos;
    }
    return activeVisiblePromos.length > 0
      ? activeVisiblePromos
      : filteredVisiblePromos;
  }, [pdfOptions.scope, activeVisiblePromos, filteredVisiblePromos]);

  const pdfTargetAttachmentCounts = React.useMemo(() => {
    let images = 0;
    let tables = 0;
    let pdfs = 0;
    for (const promo of currentPdfTargetPromos) {
      for (const file of promo.files) {
        if (file.mimeType.startsWith("image/")) {
          images += 1;
        } else if (isSpreadsheetFile(file.mimeType, file.originalName)) {
          tables += 1;
        } else if (file.mimeType === "application/pdf") {
          pdfs += 1;
        }
      }
    }
    return { images, tables, pdfs };
  }, [currentPdfTargetPromos]);

  const handlePdfOpenChange = (nextOpen: boolean) => {
    setPdfOpen(nextOpen);
    if (!nextOpen) {
      setPdfSource(null);
      revokePdfUrl();
    }
  };

  const generatePdfWithOptions = async (nextOptions: PromoPdfOptions) => {
    if (isGeneratingPdf) return;

    const targetPromos =
      nextOptions.scope === "filtered"
        ? filteredVisiblePromos
        : activeVisiblePromos;

    if (targetPromos.length === 0) {
      setFeedback({
        status: "error",
        message:
          nextOptions.scope === "active"
            ? "Немає активних акцій для генерації PDF."
            : "У поточному фільтрі немає видимих акцій для генерації PDF.",
      });
      return;
    }

    const scopeSubtitle =
      nextOptions.scope === "active"
        ? `Активні акції (${targetPromos.length})`
        : `${filterSummary} (${targetPromos.length})`;

    setIsGeneratingPdf(true);
    try {
      const generated = await generatePromosPdf({
        promos: targetPromos,
        todayIso,
        pageTitle,
        scopeSubtitle,
        options: nextOptions,
      });

      revokePdfUrl();
      const blobUrl = URL.createObjectURL(generated.blob);
      pdfBlobUrlRef.current = blobUrl;

      pdfRenderSeqRef.current += 1;
      setPdfOptions(nextOptions);
      setPdfSource({
        id: `promos-pdf-${nextOptions.scope}-${nextOptions.format}-${nextOptions.orientation}-${nextOptions.columns}col-${nextOptions.includeImages ? "img" : "noimg"}-${nextOptions.includeTables ? "tbl" : "notbl"}-${nextOptions.includePdfs ? "pdf" : "nopdf"}-${nextOptions.includePageNumbers ? "pgnum" : "nopgnum"}-${pdfRenderSeqRef.current}`,
        inlineUrl: blobUrl,
        downloadUrl: blobUrl,
        originalName: generated.fileName,
        mimeType: "application/pdf",
        sizeBytes: generated.sizeBytes,
        withCredentials: false,
      });
      setPdfOpen(true);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Не вдалося згенерувати PDF по акціях.";
      setFeedback({
        status: "error",
        message: `Помилка генерації PDF: ${message}`,
      });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleOpenPdf = () => {
    const initialScope: PromoPdfScope =
      activeVisiblePromos.length > 0 ? "active" : "filtered";
    void generatePdfWithOptions({ ...pdfOptions, scope: initialScope });
  };

  const handleChangePdfScope = (nextScope: PromoPdfScope) => {
    if (nextScope === pdfOptions.scope || isGeneratingPdf) return;
    void generatePdfWithOptions({ ...pdfOptions, scope: nextScope });
  };

  const handleChangePdfFormat = (nextFormat: PromoPdfFormat) => {
    if (nextFormat === pdfOptions.format || isGeneratingPdf) return;
    void generatePdfWithOptions({ ...pdfOptions, format: nextFormat });
  };

  const handleChangePdfOrientation = (nextOrientation: PromoPdfOrientation) => {
    if (nextOrientation === pdfOptions.orientation || isGeneratingPdf) return;
    void generatePdfWithOptions({
      ...pdfOptions,
      orientation: nextOrientation,
    });
  };

  const handleChangePdfColumns = (nextColumns: PromoPdfColumns) => {
    if (nextColumns === pdfOptions.columns || isGeneratingPdf) return;
    void generatePdfWithOptions({
      ...pdfOptions,
      columns: nextColumns,
    });
  };

  const handleTogglePdfImages = (checked: boolean) => {
    if (checked === pdfOptions.includeImages || isGeneratingPdf) return;
    void generatePdfWithOptions({ ...pdfOptions, includeImages: checked });
  };

  const handleTogglePdfTables = (checked: boolean) => {
    if (checked === pdfOptions.includeTables || isGeneratingPdf) return;
    void generatePdfWithOptions({ ...pdfOptions, includeTables: checked });
  };

  const handleTogglePdfFiles = (checked: boolean) => {
    if (checked === pdfOptions.includePdfs || isGeneratingPdf) return;
    void generatePdfWithOptions({ ...pdfOptions, includePdfs: checked });
  };

  const handleTogglePdfPageNumbers = (checked: boolean) => {
    if (checked === pdfOptions.includePageNumbers || isGeneratingPdf) return;
    void generatePdfWithOptions({ ...pdfOptions, includePageNumbers: checked });
  };

  const pdfHeading = `${pageTitle} (${pdfOptions.format.toUpperCase()} · ${
    pdfOptions.orientation === "landscape" ? "Альбомна" : "Книжкова"
  })`;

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
            title={`Активних акцій: ${statusCounts.active}, усього: ${statusCounts.all}`}
          >
            {statusCounts.active}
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

        {isAdmin || hasPromoTable || allowPdfExport ? (
          <div className="flex max-w-full flex-wrap items-center gap-2">
            {isAdmin || hasPromoTable ? (
              <Button
                asChild
                type="button"
                size="sm"
                variant="outline"
                className="bg-card"
                title="Відкрити загальну таблицю акцій з пошуком по моделях"
              >
                <Link href="/info/promos/table">
                  <Table2 className="h-3.5 w-3.5" />
                  <span>Таблиця акцій</span>
                </Link>
              </Button>
            ) : null}

            {allowPdfExport ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="bg-card"
                disabled={!canGeneratePdf || isGeneratingPdf}
                onClick={handleOpenPdf}
                title={
                  !canGeneratePdf
                    ? "Немає видимих акцій для генерації PDF"
                    : "Згенерувати компактний PDF-аркуш по акціях"
                }
              >
                {isGeneratingPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileDown className="h-3.5 w-3.5" />
                )}
                <span>Згенерувати PDF</span>
              </Button>
            ) : null}

            {isAdmin ? (
              <>
                <ManagePromoCategoriesDialog
                  categories={categories}
                  promoCountByCategoryId={promoCountByCategoryId}
                  onFeedback={setFeedback}
                />
                <ClearFilteredPromosDialog
                  promosToDelete={filteredEntries.map((entry) => entry.promo)}
                  filterSummary={filterSummary}
                  onFeedback={setFeedback}
                />
                <PromoFormDialog
                  mode="create"
                  categories={categories}
                  onSuccess={(message) =>
                    setFeedback({ status: "success", message })
                  }
                />
              </>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Панель статусів, пошуку, категорій та сортування */}
      <section
        aria-label="Фільтри та пошук акцій"
        className="space-y-2.5 rounded-xl border border-border bg-card p-2.5 shadow-sm sm:px-3.5 dark:shadow-black/30 animate-card-enter"
      >
        {/* Рядок 1: таби статусів */}
        <div
          role="group"
          aria-label="Фільтр за статусом акції"
          className="-mx-0.5 flex items-center overflow-x-auto px-0.5 pb-0.5 sm:mx-0 sm:px-0 sm:pb-0"
        >
          <div className="inline-flex items-center gap-1 rounded-md border bg-muted/40 p-0.5">
            {STATUS_FILTER_ORDER.map((statusKey) => {
              const isSelected = statusFilter === statusKey;
              return (
                <button
                  key={statusKey}
                  type="button"
                  onClick={() => setStatusFilter(statusKey)}
                  aria-pressed={isSelected}
                  className={cn(
                    "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors",
                    isSelected
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span>{PROMO_STATUS_FILTER_LABELS[statusKey]}</span>
                  <span
                    className={cn(
                      "rounded px-1 py-0.5 text-[10px] leading-none tabular-nums",
                      isSelected
                        ? "bg-secondary text-secondary-foreground"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {statusCounts[statusKey]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Рядок 2: пошук + випадаючий список категорій + сортування */}
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Пошук по назві, умовам, категорії або файлу..."
              className={
                searchQuery ? "h-9 pl-9 pr-9 text-sm" : "h-9 pl-9 text-sm"
              }
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Очистити пошук"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:shrink-0 lg:items-center">
            {categories.length > 0 || hasUncategorized ? (
              <AppSelect
                ariaLabel="Фільтр за категорією"
                value={effectiveCategoryFilter}
                onValueChange={setCategoryFilter}
                icon={<Tag className="h-3.5 w-3.5" />}
                className="text-xs font-medium lg:w-52"
                options={[
                  { value: "all", label: "Усі категорії" },
                  ...categories.map((cat) => {
                    const count = promoCountByCategoryId[cat.id] ?? 0;
                    return {
                      value: cat.id,
                      label: cat.name,
                      hint: count > 0 ? String(count) : undefined,
                    };
                  }),
                  ...(hasUncategorized
                    ? [{ value: "uncategorized", label: "Без категорії" }]
                    : []),
                ]}
              />
            ) : null}

            <AppSelect
              ariaLabel="Сортування акцій"
              value={sortMode}
              onValueChange={(next) => setSortMode(next as PromoSortMode)}
              icon={<ArrowUpDown className="h-3.5 w-3.5" />}
              className="text-xs font-medium lg:w-52"
              align="end"
              options={SORT_MODE_ORDER.map((mode) => ({
                value: mode,
                label: PROMO_SORT_LABELS[mode],
              }))}
            />
          </div>
        </div>
      </section>

      {feedback && feedback.status !== "idle" && feedback.message ? (
        <Alert
          variant={feedback.status === "error" ? "destructive" : "muted"}
        >
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      ) : null}

      {/* Список акцій */}
      {promos.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            <Megaphone className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              Акцій та промо поки немає
            </p>
            <p className="max-w-md text-xs text-muted-foreground">
              {isAdmin
                ? "Натисніть «Додати акцію», щоб додати умови, дати дії, Excel-таблиці або скріншоти."
                : "Актуальні акції та промо-пропозиції з'являться тут після додавання адміністратором."}
            </p>
          </div>
          {isAdmin ? (
            <PromoFormDialog
              mode="create"
              categories={categories}
              triggerLabel="Додати першу акцію"
              onSuccess={(message) =>
                setFeedback({ status: "success", message })
              }
            />
          ) : null}
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
          <p className="text-sm font-medium text-foreground">
            За обраними фільтрами акцій не знайдено
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {statusFilter === "active" && statusCounts.all > 0
              ? "Наразі немає активних акцій. Перевірте вкладки «Заплановані» або «Завершені»."
              : "Спробуйте змінити статус, категорію або пошуковий запит."}
          </p>
          {statusFilter !== "all" ||
          effectiveCategoryFilter !== "all" ||
          searchQuery.trim() ? (
            <div className="mt-3">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setStatusFilter("all");
                  setCategoryFilter("all");
                  setSearchQuery("");
                }}
              >
                Показати всі акції ({statusCounts.all})
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredEntries.map(({ promo, status }) => {
            const isFocused = promo.id === focusedItemId;
            return (
              <PromoAccordionCard
                key={`${promo.id}-${isFocused ? "focus" : "idle"}`}
                promo={promo}
                status={status}
                todayIso={todayIso}
                categories={categories}
                searchTokens={searchTokens}
                isAdmin={isAdmin}
                defaultOpen={isFocused}
                isHighlighted={isFocused}
                onOpenFile={(promoTitle, file) =>
                  setPreviewFile({ promoTitle, file })
                }
                onFeedback={setFeedback}
              />
            );
          })}
        </div>
      )}

      {/* Вбудований переглядач файлів (PDF, скріншоти/зображення, Excel/CSV) */}
      <FilePreviewModal
        open={Boolean(previewFile)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setPreviewFile(null);
          }
        }}
        source={previewSource}
        heading={
          previewFile
            ? `${previewFile.promoTitle} — ${previewFile.file.originalName}`
            : "Перегляд файлу"
        }
      />

      {/* Вбудований переглядач згенерованого PDF по акціях */}
      {allowPdfExport ? (
        <FilePreviewModal
          open={pdfOpen}
          onOpenChange={handlePdfOpenChange}
          source={pdfSource}
          heading={pdfHeading}
          isUpdating={isGeneratingPdf}
          sidePanel={
            <>
              <PdfSettingsSection label="Вибірка акцій">
                <div
                  role="group"
                  aria-label="Обсяг акцій у PDF"
                  className="grid w-full grid-cols-2 gap-0.5 rounded-lg border border-border bg-muted/50 p-0.5"
                >
                  <button
                    type="button"
                    disabled={
                      isGeneratingPdf || activeVisiblePromos.length === 0
                    }
                    onClick={() => handleChangePdfScope("active")}
                    aria-pressed={pdfOptions.scope === "active"}
                    title={`Усі активні акції (${activeVisiblePromos.length})`}
                    className={cn(
                      "inline-flex h-7 items-center justify-center gap-1 rounded-md px-2 text-xs font-medium transition-colors disabled:opacity-50",
                      pdfOptions.scope === "active"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <span>Активні</span>
                    <span className="text-[11px] tabular-nums opacity-70">
                      ({activeVisiblePromos.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      isGeneratingPdf || filteredVisiblePromos.length === 0
                    }
                    onClick={() => handleChangePdfScope("filtered")}
                    aria-pressed={pdfOptions.scope === "filtered"}
                    title={`За поточним фільтром: ${filterSummary} (${filteredVisiblePromos.length})`}
                    className={cn(
                      "inline-flex h-7 items-center justify-center gap-1 rounded-md px-2 text-xs font-medium transition-colors disabled:opacity-50",
                      pdfOptions.scope === "filtered"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <span>Фільтр</span>
                    <span className="text-[11px] tabular-nums opacity-70">
                      ({filteredVisiblePromos.length})
                    </span>
                  </button>
                </div>
              </PdfSettingsSection>

              <PdfSettingsSection label="Аркуш і сітка">
                <div className="space-y-2">
                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground">
                      Формат
                    </span>
                    <div
                      role="group"
                      aria-label="Формат аркуша"
                      className="grid w-full grid-cols-2 gap-0.5 rounded-lg border border-border bg-muted/50 p-0.5"
                    >
                      <button
                        type="button"
                        disabled={isGeneratingPdf}
                        onClick={() => handleChangePdfFormat("a4")}
                        aria-pressed={pdfOptions.format === "a4"}
                        title="Формат A4 (1 сторінка на аркуш)"
                        className={cn(
                          "inline-flex h-7 items-center justify-center rounded-md px-2 text-xs font-medium transition-colors disabled:opacity-60",
                          pdfOptions.format === "a4"
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        A4
                      </button>
                      <button
                        type="button"
                        disabled={isGeneratingPdf}
                        onClick={() => handleChangePdfFormat("a5")}
                        aria-pressed={pdfOptions.format === "a5"}
                        title="Формат A5 (2 копії на аркуші A4 із лінією різу)"
                        className={cn(
                          "inline-flex h-7 items-center justify-center rounded-md px-2 text-xs font-medium transition-colors disabled:opacity-60",
                          pdfOptions.format === "a5"
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        A5 (2 шт.)
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground">
                      Орієнтація
                    </span>
                    <div
                      role="group"
                      aria-label="Орієнтація сторінки"
                      className="grid w-full grid-cols-2 gap-0.5 rounded-lg border border-border bg-muted/50 p-0.5"
                    >
                      <button
                        type="button"
                        disabled={isGeneratingPdf}
                        onClick={() => handleChangePdfOrientation("portrait")}
                        aria-pressed={pdfOptions.orientation === "portrait"}
                        title="Книжкова орієнтація"
                        className={cn(
                          "inline-flex h-7 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors disabled:opacity-60",
                          pdfOptions.orientation === "portrait"
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <RectangleVertical className="h-3.5 w-3.5" />
                        <span>Книжкова</span>
                      </button>
                      <button
                        type="button"
                        disabled={isGeneratingPdf}
                        onClick={() => handleChangePdfOrientation("landscape")}
                        aria-pressed={pdfOptions.orientation === "landscape"}
                        title="Альбомна орієнтація"
                        className={cn(
                          "inline-flex h-7 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors disabled:opacity-60",
                          pdfOptions.orientation === "landscape"
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <RectangleHorizontal className="h-3.5 w-3.5" />
                        <span>Альбомна</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Columns3 className="h-3 w-3" />
                      <span>Колонки карток</span>
                    </span>
                    <div
                      role="group"
                      aria-label="Кількість колонок у PDF"
                      className="grid w-full grid-cols-3 gap-0.5 rounded-lg border border-border bg-muted/50 p-0.5"
                    >
                      {PROMO_PDF_COLUMNS.map((colCount) => (
                        <button
                          key={colCount}
                          type="button"
                          disabled={isGeneratingPdf}
                          onClick={() => handleChangePdfColumns(colCount)}
                          aria-pressed={pdfOptions.columns === colCount}
                          title={
                            colCount === 1
                              ? "1 колонка на всю ширину"
                              : `${colCount} колонки (щільна розкладка)`
                          }
                          className={cn(
                            "inline-flex h-7 items-center justify-center rounded-md text-xs font-medium tabular-nums transition-colors disabled:opacity-60",
                            pdfOptions.columns === colCount
                              ? "bg-background text-foreground shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {colCount}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </PdfSettingsSection>

              <PdfSettingsSection label="Вкладення">
                <PdfSettingsCheckbox
                  checked={
                    pdfOptions.includeImages &&
                    pdfTargetAttachmentCounts.images > 0
                  }
                  disabled={
                    isGeneratingPdf || pdfTargetAttachmentCounts.images === 0
                  }
                  onChange={handleTogglePdfImages}
                  label="Зображення"
                  count={pdfTargetAttachmentCounts.images}
                  hint="Фото й скріншоти всередині карток"
                  title={
                    pdfTargetAttachmentCounts.images === 0
                      ? "У вибраних акціях немає прикріплених фото або скріншотів"
                      : `Вбудувати прикріплені фото та скріншоти всередину карток (${pdfTargetAttachmentCounts.images})`
                  }
                />

                <PdfSettingsCheckbox
                  checked={
                    pdfOptions.includeTables &&
                    pdfTargetAttachmentCounts.tables > 0
                  }
                  disabled={
                    isGeneratingPdf || pdfTargetAttachmentCounts.tables === 0
                  }
                  onChange={handleTogglePdfTables}
                  label="Таблиці Excel"
                  count={pdfTargetAttachmentCounts.tables}
                  hint="Нумеровані додатки після всіх акцій"
                  title={
                    pdfTargetAttachmentCounts.tables === 0
                      ? "У вибраних акціях немає прикріплених Excel/CSV таблиць"
                      : `Додати Excel/CSV таблиці як нумеровані додатки (${pdfTargetAttachmentCounts.tables})`
                  }
                />

                <PdfSettingsCheckbox
                  checked={
                    pdfOptions.includePdfs && pdfTargetAttachmentCounts.pdfs > 0
                  }
                  disabled={
                    isGeneratingPdf || pdfTargetAttachmentCounts.pdfs === 0
                  }
                  onChange={handleTogglePdfFiles}
                  label="PDF-файли"
                  count={pdfTargetAttachmentCounts.pdfs}
                  hint="Вшити сторінки PDF наприкінці"
                  title={
                    pdfTargetAttachmentCounts.pdfs === 0
                      ? "У вибраних акціях немає прикріплених PDF-файлів"
                      : `Вшити сторінки прикріплених PDF-файлів як нумеровані додатки (${pdfTargetAttachmentCounts.pdfs})`
                  }
                />
              </PdfSettingsSection>

              <PdfSettingsSection label="Оформлення">
                <PdfSettingsCheckbox
                  checked={pdfOptions.includePageNumbers}
                  disabled={isGeneratingPdf}
                  onChange={handleTogglePdfPageNumbers}
                  label="Нумерація сторінок"
                  hint="Підпис «Сторінка X з Y» унизу аркушів"
                  title="Показувати нумерацію сторінок унизу аркушів"
                />
              </PdfSettingsSection>
            </>
          }
        />
      ) : null}
    </div>
  );
}
