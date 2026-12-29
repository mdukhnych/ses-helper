"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  GripVertical,
  LayoutList,
  Loader2,
  Minus,
  Pencil,
  RectangleHorizontal,
  RectangleVertical,
  Save,
  Search,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import {
  DEFAULT_SETUP_PDF_OPTIONS,
  type SetupPackage,
  type SetupPdfFormat,
  type SetupPdfOptions,
  type SetupPdfOrientation,
  type SetupTask,
  type SmartphoneSetupSettings,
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
import { useIsMobile } from "@/hooks/use-mobile";
import { generateSmartphoneSetupPdf } from "@/lib/pdf/smartphone-setup-pdf";
import { cn } from "@/lib/utils";
import {
  clearAllSetupTasksAction,
  deleteSetupTaskAction,
  reorderSetupTasksAction,
  saveSetupTableTitleAction,
  toggleSetupMatrixCellAction,
  toggleSetupTaskActiveAction,
  type SetupActionState,
} from "./actions";
import { ManagePackagesDialog } from "./manage-packages-dialog";
import { SetupTaskDialog } from "./setup-task-dialog";

const INITIAL_STATE: SetupActionState = { status: "idle", message: null };

interface SetupViewProps {
  packages: SetupPackage[];
  tasks: SetupTask[];
  settings: SmartphoneSetupSettings;
  isAdmin: boolean;
  allowPdfExport: boolean;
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

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={index} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}

function FormattedInstructions({ text }: { text: string }) {
  const trimmed = text.trim();
  if (!trimmed) {
    return (
      <p className="text-sm italic text-muted-foreground">
        Опис дій для цього пункту ще не додано.
      </p>
    );
  }

  const lines = trimmed.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let paragraphLines: string[] = [];

  const flushList = (key: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={key} className="list-disc space-y-1 pl-5 text-sm leading-relaxed">
        {listItems.map((entry, idx) => (
          <li key={idx}>{renderInlineBold(entry)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  const flushParagraph = (key: string) => {
    if (paragraphLines.length === 0) return;
    blocks.push(
      <p key={key} className="text-sm leading-relaxed">
        {paragraphLines.map((line, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 ? <br /> : null}
            {renderInlineBold(line)}
          </React.Fragment>
        ))}
      </p>
    );
    paragraphLines = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`list-${index}`);
      flushParagraph(`p-${index}`);
      return;
    }

    const bulletMatch = /^[-•*]\s+(.+)$/.exec(line);
    if (bulletMatch) {
      flushParagraph(`p-${index}`);
      listItems.push(bulletMatch[1]);
      return;
    }

    const headingMatch = /^#{1,3}\s+(.+)$/.exec(line);
    if (headingMatch) {
      flushList(`list-${index}`);
      flushParagraph(`p-${index}`);
      blocks.push(
        <h4
          key={`h-${index}`}
          className="pt-1 text-sm font-semibold text-foreground"
        >
          {renderInlineBold(headingMatch[1])}
        </h4>
      );
      return;
    }

    flushList(`list-${index}`);
    paragraphLines.push(line);
  });

  flushList("list-end");
  flushParagraph("p-end");

  return <div className="space-y-2 text-foreground">{blocks}</div>;
}

interface MatrixTaskRowProps {
  task: SetupTask;
  visiblePackages: SetupPackage[];
  allPackages: SetupPackage[];
  gridTemplateColumns: string;
  matrixViewportWidth: number | null;
  searchTokens: string[];
  isAdmin: boolean;
  canDrag: boolean;
  isDragging?: boolean;
  dragHandleProps?: React.ButtonHTMLAttributes<HTMLButtonElement>;
  onToggleCell: (packageId: string, taskId: string, nextIncluded: boolean) => void;
  onFeedback: (state: SetupActionState) => void;
}

function MatrixTaskRow({
  task,
  visiblePackages,
  allPackages,
  gridTemplateColumns,
  matrixViewportWidth,
  searchTokens,
  isAdmin,
  canDrag,
  isDragging = false,
  dragHandleProps,
  onToggleCell,
  onFeedback,
}: MatrixTaskRowProps) {
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [isBusy, setIsBusy] = React.useState(false);

  const hasInstructions = task.instructions.trim().length > 0;
  const packageIdSet = React.useMemo(
    () => new Set(task.packageIds),
    [task.packageIds]
  );

  const handleToggleActive = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await toggleSetupTaskActiveAction(task.id, !task.isActive);
      onFeedback(result);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await deleteSetupTaskAction(task.id);
      onFeedback(result);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Collapsible
      className={cn(
        "group/setup-row border-t border-dashed border-border/80 bg-card transition-colors",
        !task.isActive && "opacity-65",
        isDragging && "relative z-20 rounded-md border-solid shadow-lg ring-2 ring-ring/50"
      )}
    >
      <div
        className="grid items-stretch transition-colors hover:bg-accent/45"
        style={{ gridTemplateColumns }}
      >
        <div className="sticky left-0 z-10 flex min-w-0 items-center border-r border-border/70 bg-card shadow-[2px_0_6px_-4px_rgba(0,0,0,0.16)] dark:shadow-[2px_0_8px_-4px_rgba(0,0,0,0.55)]">
          {isAdmin && canDrag ? (
            <button
              type="button"
              {...dragHandleProps}
              className="flex h-full shrink-0 touch-none cursor-grab items-center pl-2.5 pr-1 text-muted-foreground/60 transition-colors hover:bg-accent/45 hover:text-foreground active:cursor-grabbing"
              aria-label="Перетягнути для зміни порядку"
              title="Перетягнути для зміни порядку"
            >
              <GripVertical className="h-4 w-4" />
            </button>
          ) : null}

          <CollapsibleTrigger asChild>
            <button
              type="button"
              className={cn(
                "flex h-full min-w-0 flex-1 items-center justify-between gap-2 py-3 pr-2.5 text-left transition-colors hover:bg-accent/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:gap-2.5 sm:pr-3",
                isAdmin && canDrag ? "pl-1.5" : "pl-3 sm:pl-4"
              )}
            >
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="text-xs leading-snug text-foreground sm:text-sm">
                  <HighlightedText text={task.title} tokens={searchTokens} />
                </span>
                {hasInstructions ? (
                  <span
                    title="Є детальний опис дій"
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-secondary-foreground"
                  >
                    <FileText className="h-3 w-3" />
                    <span className="hidden sm:inline">Інструкція</span>
                  </span>
                ) : null}
                {isAdmin && !task.isActive ? (
                  <Badge
                    variant="outline"
                    className="h-5 px-1.5 text-[10px] text-muted-foreground"
                  >
                    Приховано
                  </Badge>
                ) : null}
              </div>

              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]/setup-row:rotate-180" />
            </button>
          </CollapsibleTrigger>
        </div>

        {visiblePackages.map((pkg, pkgIdx) => {
          const isIncluded = packageIdSet.has(pkg.id);

          return (
            <div
              key={pkg.id}
              className={cn(
                "flex items-center justify-center px-2 py-2",
                pkgIdx > 0 && "border-l border-border/70"
              )}
            >
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => onToggleCell(pkg.id, task.id, !isIncluded)}
                  aria-pressed={isIncluded}
                  aria-label={`${task.title} — ${pkg.name}: ${
                    isIncluded ? "входить" : "не входить"
                  }`}
                  title={
                    isIncluded
                      ? `Прибрати з пакета «${pkg.name}»`
                      : `Додати до пакета «${pkg.name}»`
                  }
                  className={cn(
                    "inline-flex h-8 w-8 items-center justify-center rounded-md transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isIncluded
                      ? "bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400 dark:hover:bg-emerald-500/25"
                      : "text-muted-foreground/40 hover:bg-accent hover:text-foreground"
                  )}
                >
                  {isIncluded ? (
                    <Check className="h-4 w-4 stroke-[2.5]" />
                  ) : (
                    <Minus className="h-3.5 w-3.5" />
                  )}
                </button>
              ) : isIncluded ? (
                <span
                  aria-label={`Входить у пакет ${pkg.name}`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                >
                  <Check className="h-4 w-4 stroke-[2.5]" />
                </span>
              ) : (
                <span
                  aria-label={`Не входить у пакет ${pkg.name}`}
                  className="text-muted-foreground/30"
                >
                  <Minus className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
          );
        })}
      </div>

      <CollapsibleContent>
        <div className="border-t border-border bg-muted/55 dark:bg-muted/30">
          <div
            className="sticky left-0 space-y-3 px-4 py-4 sm:px-5"
            style={
              matrixViewportWidth
                ? { width: `${matrixViewportWidth}px`, maxWidth: "100%" }
                : undefined
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Опис дій
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {allPackages
                  .filter((pkg) => packageIdSet.has(pkg.id))
                  .map((pkg) => (
                    <Badge
                      key={pkg.id}
                      variant="secondary"
                      className="text-[11px]"
                    >
                      {pkg.name}
                    </Badge>
                  ))}
              </div>
            </div>

            <FormattedInstructions text={task.instructions} />

            {isAdmin ? (
              <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-border/70 pt-3">
                <SetupTaskDialog
                  mode="edit"
                  packages={allPackages}
                  task={task}
                  triggerLabel={
                    hasInstructions ? "Редагувати" : "Додати опис / редагувати"
                  }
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
                  ) : task.isActive ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                  <span>{task.isActive ? "Приховати" : "Показати"}</span>
                </Button>

                {confirmDelete ? (
                  <div className="flex items-center gap-1.5 pl-1">
                    <span className="text-xs text-muted-foreground">
                      Видалити?
                    </span>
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
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

interface MobileTaskCardProps {
  task: SetupTask;
  allPackages: SetupPackage[];
  showPackageChips: boolean;
  searchTokens: string[];
  isAdmin: boolean;
  canDrag: boolean;
  isDragging?: boolean;
  dragHandleProps?: React.ButtonHTMLAttributes<HTMLButtonElement>;
  onToggleCell: (packageId: string, taskId: string, nextIncluded: boolean) => void;
  onFeedback: (state: SetupActionState) => void;
}

function MobileTaskCard({
  task,
  allPackages,
  showPackageChips,
  searchTokens,
  isAdmin,
  canDrag,
  isDragging = false,
  dragHandleProps,
  onToggleCell,
  onFeedback,
}: MobileTaskCardProps) {
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [isBusy, setIsBusy] = React.useState(false);

  const hasInstructions = task.instructions.trim().length > 0;
  const packageIdSet = React.useMemo(
    () => new Set(task.packageIds),
    [task.packageIds]
  );

  const includedPackages = React.useMemo(
    () => allPackages.filter((pkg) => packageIdSet.has(pkg.id)),
    [allPackages, packageIdSet]
  );

  const handleToggleActive = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await toggleSetupTaskActiveAction(task.id, !task.isActive);
      onFeedback(result);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await deleteSetupTaskAction(task.id);
      onFeedback(result);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Collapsible
      className={cn(
        "group/mobile-setup overflow-hidden rounded-xl border border-border bg-card shadow-xs transition-[border-color,box-shadow,opacity]",
        !task.isActive && "border-dashed opacity-70",
        isDragging && "relative z-20 shadow-lg ring-2 ring-ring/50"
      )}
    >
      <div className="flex items-stretch">
        {isAdmin && canDrag ? (
          <button
            type="button"
            {...dragHandleProps}
            className="flex shrink-0 touch-none cursor-grab items-center pl-2.5 pr-1 text-muted-foreground/65 transition-colors hover:text-foreground active:cursor-grabbing"
            aria-label="Перетягнути для зміни порядку"
            title="Перетягнути для зміни порядку"
          >
            <GripVertical className="h-4 w-4" />
          </button>
        ) : null}

        <CollapsibleTrigger asChild>
          <button
            type="button"
            className={cn(
              "flex min-w-0 flex-1 items-start justify-between gap-2.5 py-3 pr-3.5 text-left transition-colors active:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              isAdmin && canDrag ? "pl-1.5" : "pl-3.5"
            )}
          >
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-medium leading-snug text-foreground">
                <HighlightedText text={task.title} tokens={searchTokens} />
              </p>

              {hasInstructions || (isAdmin && !task.isActive) ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {hasInstructions ? (
                    <span className="inline-flex items-center gap-1 rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-secondary-foreground">
                      <FileText className="h-3 w-3" />
                      <span>Інструкція</span>
                    </span>
                  ) : null}
                  {isAdmin && !task.isActive ? (
                    <Badge
                      variant="outline"
                      className="h-5 px-1.5 text-[10px] text-muted-foreground"
                    >
                      Приховано
                    </Badge>
                  ) : null}
                </div>
              ) : null}
            </div>

            <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]/mobile-setup:rotate-180" />
          </button>
        </CollapsibleTrigger>
      </div>

      {showPackageChips && allPackages.length > 0 ? (
        <div
          className={cn(
            "flex flex-wrap items-center gap-1.5 border-t border-border/60 bg-muted/25 py-2 pr-3.5",
            isAdmin && canDrag ? "pl-9" : "pl-3.5"
          )}
        >
          {isAdmin ? (
            allPackages.map((pkg) => {
              const isIncluded = packageIdSet.has(pkg.id);
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => onToggleCell(pkg.id, task.id, !isIncluded)}
                  aria-pressed={isIncluded}
                  className={cn(
                    "inline-flex min-h-7 items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors active:scale-95",
                    isIncluded
                      ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-400"
                      : "border-dashed border-border bg-card text-muted-foreground hover:text-foreground",
                    !pkg.isActive && "opacity-65"
                  )}
                >
                  {isIncluded ? (
                    <Check className="h-3 w-3 stroke-[2.5]" />
                  ) : (
                    <Minus className="h-3 w-3 opacity-60" />
                  )}
                  <span>{pkg.name}</span>
                </button>
              );
            })
          ) : includedPackages.length > 0 ? (
            includedPackages.map((pkg) => (
              <span
                key={pkg.id}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
              >
                <Check className="h-3 w-3 stroke-[2.5]" />
                <span>{pkg.name}</span>
              </span>
            ))
          ) : (
            <span className="text-[11px] text-muted-foreground">
              Не входить у жоден пакет
            </span>
          )}
        </div>
      ) : null}

      <CollapsibleContent>
        <div className="space-y-3 border-t border-border bg-muted/50 px-3.5 py-3.5 dark:bg-muted/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Опис дій
            </span>
            {!showPackageChips && includedPackages.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1">
                {includedPackages.map((pkg) => (
                  <Badge
                    key={pkg.id}
                    variant="secondary"
                    className="text-[11px]"
                  >
                    {pkg.name}
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>

          <FormattedInstructions text={task.instructions} />

          {isAdmin ? (
            <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-border/70 pt-3">
              <SetupTaskDialog
                mode="edit"
                packages={allPackages}
                task={task}
                triggerLabel={
                  hasInstructions ? "Редагувати" : "Додати опис / редагувати"
                }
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
                ) : task.isActive ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
                <span>{task.isActive ? "Приховати" : "Показати"}</span>
              </Button>

              {confirmDelete ? (
                <div className="flex items-center gap-1.5 pl-1">
                  <span className="text-xs text-muted-foreground">
                    Видалити?
                  </span>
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
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function SortableMobileTaskCard(props: MobileTaskCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: props.task.id, disabled: !props.canDrag });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <MobileTaskCard
        {...props}
        isDragging={isDragging}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

function SortableMatrixTaskRow(props: MatrixTaskRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: props.task.id, disabled: !props.canDrag });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <MatrixTaskRow
        {...props}
        isDragging={isDragging}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

function ClearAllSetupTasksDialog({
  count,
  onFeedback,
}: {
  count: number;
  onFeedback: (state: SetupActionState) => void;
}) {
  const [open, setOpen] = React.useState(false);

  const [, clearAction, isClearing] = React.useActionState(async () => {
    const result = await clearAllSetupTasksAction();
    onFeedback(result);
    if (result.status === "success") {
      setOpen(false);
    }
    return result;
  }, INITIAL_STATE);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isClearing) {
      return;
    }
    setOpen(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={count === 0}
          className="bg-card text-muted-foreground hover:border-destructive/50 hover:text-destructive"
          title={
            count === 0
              ? "Немає пунктів робіт для очищення"
              : "Видалити всі пункти робіт налаштування"
          }
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Очистити</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Очистити всі пункти робіт?</DialogTitle>
          <DialogDescription>
            Буде безповоротно видалено всі пункти робіт (
            <span className="font-medium text-foreground">{count}</span>) разом
            із їхніми описами дій та позначками в пакетах. Самі пакети (колонки
            таблиці) залишаться. Цю дію неможливо скасувати.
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
          <form action={clearAction}>
            <Button
              type="submit"
              variant="destructive"
              disabled={isClearing}
              className="w-full sm:w-auto"
            >
              {isClearing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Очищення...</span>
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4" />
                  <span>Видалити все</span>
                </>
              )}
            </Button>
          </form>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SetupView({
  packages,
  tasks,
  settings,
  isAdmin,
  allowPdfExport,
  pageTitle,
  isSectionHidden = false,
}: SetupViewProps) {
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const urlPackage = searchParams.get("package") ?? "all";
  const [queryOverride, setQueryOverride] = React.useState<{
    baseUrlQuery: string;
    value: string;
  } | null>(null);
  const [packageOverride, setPackageOverride] = React.useState<{
    baseUrlPackage: string;
    value: string;
  } | null>(null);

  const searchQuery =
    queryOverride && queryOverride.baseUrlQuery === urlQuery
      ? queryOverride.value
      : urlQuery;
  const setSearchQuery = (nextValue: string) => {
    setQueryOverride({ baseUrlQuery: urlQuery, value: nextValue });
  };

  const packageFilter =
    packageOverride && packageOverride.baseUrlPackage === urlPackage
      ? packageOverride.value
      : urlPackage;
  const setPackageFilter = (nextValue: string) => {
    setPackageOverride({ baseUrlPackage: urlPackage, value: nextValue });
  };
  const isMobile = useIsMobile();
  const [mobileViewMode, setMobileViewMode] = React.useState<
    "cards" | "matrix"
  >("cards");
  const showCardsMode = isMobile && mobileViewMode === "cards";

  const matrixScrollRef = React.useRef<HTMLDivElement | null>(null);
  const [matrixViewportWidth, setMatrixViewportWidth] = React.useState<
    number | null
  >(null);

  const [editingTitle, setEditingTitle] = React.useState(false);
  const [titleDraft, setTitleDraft] = React.useState(settings.tableTitle);
  const [feedback, setFeedback] = React.useState<SetupActionState | null>(null);
  const [pdfOpen, setPdfOpen] = React.useState(false);
  const [pdfOptions, setPdfOptions] = React.useState<SetupPdfOptions>(
    DEFAULT_SETUP_PDF_OPTIONS
  );
  const [isGeneratingPdf, setIsGeneratingPdf] = React.useState(false);
  const [pdfSource, setPdfSource] = React.useState<PreviewFileSource | null>(
    null
  );
  const pdfBlobUrlRef = React.useRef<string | null>(null);

  type OptimisticAction =
    | { type: "reorder"; nextTasks: SetupTask[] }
    | {
        type: "toggleCell";
        packageId: string;
        taskId: string;
        nextIncluded: boolean;
      };

  const [optimisticTasks, dispatchOptimistic] = React.useOptimistic(
    tasks,
    (currentTasks: SetupTask[], action: OptimisticAction): SetupTask[] => {
      if (action.type === "reorder") {
        return action.nextTasks;
      }
      return currentTasks.map((task) => {
        if (task.id !== action.taskId) return task;
        const exists = task.packageIds.includes(action.packageId);
        if (action.nextIncluded && !exists) {
          return {
            ...task,
            packageIds: [...task.packageIds, action.packageId],
          };
        }
        if (!action.nextIncluded && exists) {
          return {
            ...task,
            packageIds: task.packageIds.filter((id) => id !== action.packageId),
          };
        }
        return task;
      });
    }
  );

  const [, saveTitleAction, isSavingTitle] = React.useActionState(
    async (prevState: SetupActionState, formData: FormData) => {
      const result = await saveSetupTableTitleAction(prevState, formData);
      setFeedback(result);
      if (result.status === "success") {
        setEditingTitle(false);
      }
      return result;
    },
    INITIAL_STATE
  );

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 5 },
    })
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

  const effectivePackageFilter = React.useMemo(() => {
    if (
      packageFilter !== "all" &&
      packages.some((pkg) => pkg.id === packageFilter)
    ) {
      return packageFilter;
    }
    return "all";
  }, [packages, packageFilter]);

  const isFiltered =
    searchTokens.length > 0 || effectivePackageFilter !== "all";
  const canDragRows = isAdmin && !isFiltered;

  const filteredTasks = React.useMemo(() => {
    return optimisticTasks.filter((task) => {
      if (
        effectivePackageFilter !== "all" &&
        !task.packageIds.includes(effectivePackageFilter)
      ) {
        return false;
      }
      if (searchTokens.length === 0) {
        return true;
      }
      const haystack = `${task.title} ${task.instructions}`.toLowerCase();
      return searchTokens.every((token) => haystack.includes(token));
    });
  }, [optimisticTasks, effectivePackageFilter, searchTokens]);

  const selectedPackage = React.useMemo(
    () =>
      effectivePackageFilter === "all"
        ? null
        : (packages.find((pkg) => pkg.id === effectivePackageFilter) ?? null),
    [packages, effectivePackageFilter]
  );

  const visiblePackages = React.useMemo(() => {
    if (effectivePackageFilter === "all") {
      return packages;
    }
    const matched = packages.filter(
      (pkg) => pkg.id === effectivePackageFilter
    );
    return matched.length > 0 ? matched : packages;
  }, [packages, effectivePackageFilter]);

  const gridTemplateColumns = React.useMemo(() => {
    if (visiblePackages.length === 0) {
      return "minmax(220px, 1fr)";
    }
    if (isMobile) {
      return `minmax(168px, 1fr) repeat(${visiblePackages.length}, minmax(82px, 108px))`;
    }
    const pkgCol =
      visiblePackages.length >= 5
        ? "minmax(94px, 128px)"
        : "minmax(108px, 144px)";
    return `minmax(260px, 1fr) repeat(${visiblePackages.length}, ${pkgCol})`;
  }, [visiblePackages.length, isMobile]);

  React.useEffect(() => {
    const container = matrixScrollRef.current;
    if (!container || showCardsMode) {
      return;
    }

    const updateWidth = () => {
      const next = Math.floor(container.clientWidth);
      if (next > 0) {
        setMatrixViewportWidth((prev) => (prev === next ? prev : next));
      }
    };

    const observer = new ResizeObserver(updateWidth);
    observer.observe(container);
    return () => {
      observer.disconnect();
    };
  }, [showCardsMode, optimisticTasks.length]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }

    const oldIndex = optimisticTasks.findIndex(
      (entry) => entry.id === active.id
    );
    const newIndex = optimisticTasks.findIndex((entry) => entry.id === over.id);
    if (oldIndex === -1 || newIndex === -1) {
      return;
    }

    const nextTasks = arrayMove(optimisticTasks, oldIndex, newIndex);
    React.startTransition(async () => {
      dispatchOptimistic({ type: "reorder", nextTasks });
      const result = await reorderSetupTasksAction(
        nextTasks.map((entry) => entry.id)
      );
      if (result.status === "error") {
        setFeedback(result);
      }
    });
  };

  const handleToggleCell = (
    packageId: string,
    taskId: string,
    nextIncluded: boolean
  ) => {
    React.startTransition(async () => {
      dispatchOptimistic({
        type: "toggleCell",
        packageId,
        taskId,
        nextIncluded,
      });
      const result = await toggleSetupMatrixCellAction(
        packageId,
        taskId,
        nextIncluded
      );
      if (result.status === "error") {
        setFeedback(result);
      }
    });
  };

  const activePackages = React.useMemo(
    () => packages.filter((pkg) => pkg.isActive),
    [packages]
  );

  const activeTasks = React.useMemo(
    () => optimisticTasks.filter((task) => task.isActive),
    [optimisticTasks]
  );

  const canGeneratePdf =
    activePackages.length > 0 && activeTasks.length > 0;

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

  const handlePdfOpenChange = (nextOpen: boolean) => {
    setPdfOpen(nextOpen);
    if (!nextOpen) {
      setPdfSource(null);
      revokePdfUrl();
    }
  };

  const generatePdfWithOptions = async (nextOptions: SetupPdfOptions) => {
    if (isGeneratingPdf || !canGeneratePdf) {
      return;
    }

    setIsGeneratingPdf(true);
    try {
      const generated = await generateSmartphoneSetupPdf(
        activePackages,
        activeTasks,
        settings.tableTitle,
        nextOptions
      );
      revokePdfUrl();
      const blobUrl = URL.createObjectURL(generated.blob);
      pdfBlobUrlRef.current = blobUrl;

      setPdfOptions(nextOptions);
      setPdfSource({
        id: `setup-pdf-${nextOptions.format}-${nextOptions.orientation}-${nextOptions.includeInstructions ? (nextOptions.includeEmptyInstructions ? "full-all" : "full-filled") : "table"}-${Date.now()}`,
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
          : "Не вдалося згенерувати PDF-документ.";
      setFeedback({
        status: "error",
        message: `Помилка генерації PDF: ${message}`,
      });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleOpenPdf = () => {
    void generatePdfWithOptions(pdfOptions);
  };

  const handleChangePdfFormat = (nextFormat: SetupPdfFormat) => {
    if (nextFormat === pdfOptions.format || isGeneratingPdf) {
      return;
    }
    void generatePdfWithOptions({ ...pdfOptions, format: nextFormat });
  };

  const handleChangePdfOrientation = (nextOrientation: SetupPdfOrientation) => {
    if (nextOrientation === pdfOptions.orientation || isGeneratingPdf) {
      return;
    }
    void generatePdfWithOptions({
      ...pdfOptions,
      orientation: nextOrientation,
    });
  };

  const handleTogglePdfInstructions = (checked: boolean) => {
    if (checked === pdfOptions.includeInstructions || isGeneratingPdf) {
      return;
    }
    void generatePdfWithOptions({
      ...pdfOptions,
      includeInstructions: checked,
    });
  };

  const handleTogglePdfEmptyInstructions = (checked: boolean) => {
    if (checked === pdfOptions.includeEmptyInstructions || isGeneratingPdf) {
      return;
    }
    void generatePdfWithOptions({
      ...pdfOptions,
      includeEmptyInstructions: checked,
    });
  };

  const pdfHeading = `${settings.tableTitle} (${pdfOptions.format.toUpperCase()} · ${
    pdfOptions.orientation === "landscape" ? "Альбомна" : "Книжкова"
  }${pdfOptions.includeInstructions ? " · з інструкцією" : ""})`;

  return (
    <div className="space-y-4 animate-page-enter">
      <section className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">
            {pageTitle}
          </h1>
          <Badge
            variant="secondary"
            className="shrink-0 tabular-nums"
            title={`Кількість пунктів робіт: ${optimisticTasks.length}`}
          >
            {optimisticTasks.length}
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

        {allowPdfExport || isAdmin ? (
          <div className="flex max-w-full flex-wrap items-center gap-2">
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
                    ? "Додайте хоча б один активний пакет та пункт робіт для генерації PDF"
                    : "Згенерувати PDF-прайс для друку"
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
                <ManagePackagesDialog
                  packages={packages}
                  onFeedback={setFeedback}
                />
                <ClearAllSetupTasksDialog
                  count={optimisticTasks.length}
                  onFeedback={setFeedback}
                />
                <SetupTaskDialog
                  mode="create"
                  packages={packages}
                  onSuccess={(message) =>
                    setFeedback({ status: "success", message })
                  }
                />
              </>
            ) : null}
          </div>
        ) : null}
      </section>

      <section
        aria-label="Пошук та фільтр пакетів"
        className="rounded-xl border border-border bg-card p-2.5 shadow-sm sm:px-3.5 dark:shadow-black/30 animate-card-enter"
      >
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2 md:flex-1">
            <div className="relative min-w-0 flex-1 md:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Пошук по роботах або опису дій..."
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

            {/* Перемикач Картки / Таблиця лише на мобільних екранах */}
            <div
              role="group"
              aria-label="Режим відображення на смартфоні"
              className="inline-flex shrink-0 items-center rounded-md border bg-muted/40 p-0.5 md:hidden"
            >
              <button
                type="button"
                onClick={() => setMobileViewMode("cards")}
                aria-pressed={mobileViewMode === "cards"}
                title="Картковий список"
                className={cn(
                  "inline-flex h-8 items-center gap-1 rounded-sm px-2 text-xs font-medium transition-colors",
                  mobileViewMode === "cards"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <LayoutList className="h-3.5 w-3.5" />
                <span className="hidden min-[390px]:inline">Картки</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileViewMode("matrix")}
                aria-pressed={mobileViewMode === "matrix"}
                title="Порівняльна таблиця"
                className={cn(
                  "inline-flex h-8 items-center gap-1 rounded-sm px-2 text-xs font-medium transition-colors",
                  mobileViewMode === "matrix"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Table2 className="h-3.5 w-3.5" />
                <span className="hidden min-[390px]:inline">Таблиця</span>
              </button>
            </div>
          </div>

          {packages.length > 0 ? (
            <>
              {/* Мобільна горизонтально прокручувана стрічка пакетів із цінами (масштабується на 4–10+ пакетів) */}
              <div
                role="group"
                aria-label="Фільтр за пакетом"
                className="-mx-0.5 flex items-stretch gap-1.5 overflow-x-auto px-0.5 pb-0.5 md:hidden"
              >
                <button
                  type="button"
                  onClick={() => setPackageFilter("all")}
                  aria-pressed={effectivePackageFilter === "all"}
                  className={cn(
                    "flex shrink-0 flex-col justify-center rounded-lg border px-3 py-1.5 text-left transition-colors",
                    effectivePackageFilter === "all"
                      ? "border-primary bg-primary text-primary-foreground shadow-xs"
                      : "border-border bg-muted/35 text-foreground hover:bg-muted/60"
                  )}
                >
                  <span className="text-xs font-semibold leading-tight">
                    Усі пакети
                  </span>
                  <span
                    className={cn(
                      "mt-0.5 text-[10px] leading-tight tabular-nums",
                      effectivePackageFilter === "all"
                        ? "text-primary-foreground/80"
                        : "text-muted-foreground"
                    )}
                  >
                    {packages.length} шт.
                  </span>
                </button>

                {packages.map((pkg) => {
                  const isSelected = effectivePackageFilter === pkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setPackageFilter(pkg.id)}
                      aria-pressed={isSelected}
                      className={cn(
                        "flex shrink-0 flex-col justify-center rounded-lg border px-3 py-1.5 text-left transition-colors",
                        isSelected
                          ? "border-primary bg-primary text-primary-foreground shadow-xs"
                          : "border-border bg-muted/35 text-foreground hover:bg-muted/60",
                        !pkg.isActive && !isSelected && "border-dashed opacity-70"
                      )}
                    >
                      <span className="flex items-center gap-1 text-xs font-semibold leading-tight">
                        <span>{pkg.name}</span>
                        {isAdmin && !pkg.isActive ? (
                          <EyeOff className="h-3 w-3 opacity-75" />
                        ) : null}
                      </span>
                      <span
                        className={cn(
                          "mt-0.5 text-[10px] leading-tight tabular-nums",
                          isSelected
                            ? "text-primary-foreground/80"
                            : "text-muted-foreground"
                        )}
                      >
                        {pkg.priceLabel || "—"}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Десктопний/планшетний сегментований фільтр із прокруткою при великій кількості пакетів */}
              <div
                role="group"
                aria-label="Фільтр за пакетом"
                className="hidden max-w-full items-center gap-1 overflow-x-auto rounded-md border bg-muted/40 p-0.5 md:flex"
              >
                <button
                  type="button"
                  onClick={() => setPackageFilter("all")}
                  aria-pressed={effectivePackageFilter === "all"}
                  className={cn(
                    "inline-flex h-7 shrink-0 items-center rounded-sm px-2.5 text-xs font-medium transition-colors",
                    effectivePackageFilter === "all"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Усі пакети
                </button>
                {packages.map((pkg) => (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setPackageFilter(pkg.id)}
                    aria-pressed={effectivePackageFilter === pkg.id}
                    className={cn(
                      "inline-flex h-7 shrink-0 items-center gap-1 rounded-sm px-2.5 text-xs font-medium transition-colors",
                      effectivePackageFilter === pkg.id
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <span>{pkg.name}</span>
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </section>

      {feedback && feedback.status !== "idle" && feedback.message ? (
        <Alert
          variant={feedback.status === "error" ? "destructive" : "muted"}
        >
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      ) : null}

      {optimisticTasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-card p-10 text-center">
          <p className="text-sm font-medium text-foreground">
            Список робіт налаштування ще порожній
          </p>
          <p className="max-w-md text-xs text-muted-foreground">
            {isAdmin
              ? "Натисніть «Додати роботу», щоб створити пункт робіт, позначити пакети та додати опис дій."
              : "Список послуг з'явиться тут після наповнення адміністратором."}
          </p>
          {isAdmin ? (
            <SetupTaskDialog
              mode="create"
              packages={packages}
              triggerLabel="Додати першу роботу"
              onSuccess={(message) =>
                setFeedback({ status: "success", message })
              }
            />
          ) : null}
        </div>
      ) : showCardsMode ? (
        <div className="space-y-2.5">
          {/* Заголовок таблиці та банер обраного пакета на смартфоні */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-xs">
            {editingTitle && isAdmin ? (
              <form
                action={saveTitleAction}
                className="flex w-full items-center gap-1.5"
              >
                <Input
                  name="tableTitle"
                  type="text"
                  maxLength={120}
                  required
                  disabled={isSavingTitle}
                  value={titleDraft}
                  onChange={(event) => setTitleDraft(event.target.value)}
                  className="h-8 bg-background text-sm font-semibold"
                />
                <Button
                  type="submit"
                  size="icon"
                  className="h-8 w-8 shrink-0"
                  disabled={isSavingTitle}
                  aria-label="Зберегти заголовок"
                >
                  {isSavingTitle ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 shrink-0"
                  disabled={isSavingTitle}
                  onClick={() => {
                    setTitleDraft(settings.tableTitle);
                    setEditingTitle(false);
                  }}
                  aria-label="Скасувати"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </form>
            ) : (
              <>
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-sm font-semibold tracking-wide text-foreground">
                    {selectedPackage
                      ? `${selectedPackage.name}`
                      : settings.tableTitle}
                  </span>
                  {selectedPackage ? (
                    <Badge
                      variant="secondary"
                      className="shrink-0 text-xs font-semibold tabular-nums"
                    >
                      {selectedPackage.priceLabel || "—"}
                    </Badge>
                  ) : isAdmin ? (
                    <button
                      type="button"
                      onClick={() => {
                        setTitleDraft(settings.tableTitle);
                        setEditingTitle(true);
                      }}
                      className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      aria-label="Змінити заголовок таблиці"
                      title="Змінити заголовок таблиці"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>

                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  Робіт: {filteredTasks.length}
                </span>
              </>
            )}
          </div>

          {filteredTasks.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-card p-8 text-center">
              <p className="text-sm font-medium text-foreground">
                За обраними умовами нічого не знайдено
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Спробуйте змінити пошуковий запит або скинути фільтр пакета.
              </p>
            </div>
          ) : isAdmin ? (
            <DndContext
              id="setup-tasks-dnd"
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={filteredTasks.map((entry) => entry.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-2.5">
                  {filteredTasks.map((task) => (
                    <SortableMobileTaskCard
                      key={task.id}
                      task={task}
                      allPackages={packages}
                      showPackageChips={effectivePackageFilter === "all"}
                      searchTokens={searchTokens}
                      isAdmin
                      canDrag={canDragRows}
                      onToggleCell={handleToggleCell}
                      onFeedback={setFeedback}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          ) : (
            <div className="space-y-2.5">
              {filteredTasks.map((task) => (
                <MobileTaskCard
                  key={task.id}
                  task={task}
                  allPackages={packages}
                  showPackageChips={effectivePackageFilter === "all"}
                  searchTokens={searchTokens}
                  isAdmin={false}
                  canDrag={false}
                  onToggleCell={handleToggleCell}
                  onFeedback={setFeedback}
                />
              ))}
            </div>
          )}

          <p className="px-1 text-xs text-muted-foreground">
            {isAdmin
              ? "Натисніть на роботу для опису дій; торкайтесь чіпів пакетів для зміни галочок ✓."
              : "Натисніть на будь-який пункт робіт, щоб відкрити опис дій."}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm dark:shadow-black/35">
          <div
            ref={matrixScrollRef}
            className="max-h-[calc(100dvh-14rem)] overflow-auto"
          >
            <div className="min-w-fit">
              {/* Закріплена шапка матриці */}
              <div
                className="sticky top-0 z-20 grid items-stretch border-b border-border bg-muted shadow-[0_1px_0_0_var(--border)]"
                style={{ gridTemplateColumns }}
              >
                <div className="sticky left-0 z-30 flex items-center justify-between gap-2 border-r border-border bg-muted px-3 py-3 shadow-[2px_0_6px_-4px_rgba(0,0,0,0.2)] sm:px-4 sm:py-3.5 dark:shadow-[2px_0_8px_-4px_rgba(0,0,0,0.6)]">
                  {editingTitle && isAdmin ? (
                    <form
                      action={saveTitleAction}
                      className="flex w-full max-w-md items-center gap-1.5"
                    >
                      <Input
                        name="tableTitle"
                        type="text"
                        maxLength={120}
                        required
                        disabled={isSavingTitle}
                        value={titleDraft}
                        onChange={(event) => setTitleDraft(event.target.value)}
                        className="h-8 bg-card text-sm font-semibold"
                      />
                      <Button
                        type="submit"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        disabled={isSavingTitle}
                        aria-label="Зберегти заголовок"
                      >
                        {isSavingTitle ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 shrink-0"
                        disabled={isSavingTitle}
                        onClick={() => {
                          setTitleDraft(settings.tableTitle);
                          setEditingTitle(false);
                        }}
                        aria-label="Скасувати"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </form>
                  ) : (
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-xs font-semibold tracking-wide text-foreground sm:text-base">
                        {settings.tableTitle}
                      </span>
                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={() => {
                            setTitleDraft(settings.tableTitle);
                            setEditingTitle(true);
                          }}
                          className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                          aria-label="Змінити заголовок таблиці"
                          title="Змінити заголовок таблиці"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>

                {visiblePackages.map((pkg, pkgIdx) => (
                  <div
                    key={pkg.id}
                    className={cn(
                      "flex flex-col items-center justify-center bg-muted px-2 py-2.5 text-center sm:px-2.5",
                      pkgIdx > 0 && "border-l border-border",
                      !pkg.isActive && "opacity-60"
                    )}
                  >
                    <span className="text-xs font-semibold leading-tight text-foreground sm:text-base">
                      {pkg.name}
                    </span>
                    <span className="mt-1 border-t border-dashed border-border/80 pt-1 text-[11px] font-medium text-muted-foreground sm:text-xs">
                      {pkg.priceLabel || "—"}
                    </span>
                    {isAdmin && !pkg.isActive ? (
                      <Badge
                        variant="outline"
                        className="mt-1 h-4 px-1 text-[9px] text-muted-foreground"
                      >
                        Приховано
                      </Badge>
                    ) : null}
                  </div>
                ))}
              </div>

              {/* Рядки матриці */}
              {filteredTasks.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm font-medium text-foreground">
                    За обраними умовами нічого не знайдено
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Спробуйте змінити пошуковий запит або скинути фільтр пакета.
                  </p>
                </div>
              ) : isAdmin ? (
                <DndContext
                  id="setup-tasks-dnd"
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={filteredTasks.map((entry) => entry.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {filteredTasks.map((task) => (
                      <SortableMatrixTaskRow
                        key={task.id}
                        task={task}
                        visiblePackages={visiblePackages}
                        allPackages={packages}
                        gridTemplateColumns={gridTemplateColumns}
                        matrixViewportWidth={matrixViewportWidth}
                        searchTokens={searchTokens}
                        isAdmin
                        canDrag={canDragRows}
                        onToggleCell={handleToggleCell}
                        onFeedback={setFeedback}
                      />
                    ))}
                  </SortableContext>
                </DndContext>
              ) : (
                filteredTasks.map((task) => (
                  <MatrixTaskRow
                    key={task.id}
                    task={task}
                    visiblePackages={visiblePackages}
                    allPackages={packages}
                    gridTemplateColumns={gridTemplateColumns}
                    matrixViewportWidth={matrixViewportWidth}
                    searchTokens={searchTokens}
                    isAdmin={false}
                    canDrag={false}
                    onToggleCell={handleToggleCell}
                    onFeedback={setFeedback}
                  />
                ))
              )}
            </div>
          </div>

          {isAdmin ? (
            <div className="border-t border-border bg-muted/35 px-4 py-2 text-xs text-muted-foreground">
              Натисніть на пункт робіт, щоб переглянути або відредагувати опис
              дій; клікайте по комірках пакетів для швидкої зміни галочок ✓
              {canDragRows
                ? "; перетягуйте рядки за іконку ⋮⋮ для зміни порядку."
                : "."}
            </div>
          ) : (
            <div className="border-t border-border bg-muted/35 px-4 py-2 text-xs text-muted-foreground">
              Натисніть на будь-який пункт списку робіт, щоб відкрити опис дій.
            </div>
          )}
        </div>
      )}

      {allowPdfExport ? (
        <FilePreviewModal
          open={pdfOpen}
          onOpenChange={handlePdfOpenChange}
          source={pdfSource}
          heading={pdfHeading}
          isUpdating={isGeneratingPdf}
          sidePanel={
            <>
              <PdfSettingsSection label="Аркуш">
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
                    </div>
                  </div>
                </div>
              </PdfSettingsSection>

              <PdfSettingsSection label="Вміст">
                <PdfSettingsCheckbox
                  checked={pdfOptions.includeInstructions}
                  disabled={isGeneratingPdf}
                  onChange={handleTogglePdfInstructions}
                  label="Інструкція дій"
                  hint="Окремі сторінки з описом по кожному пункту робіт"
                  title="Додати окремими сторінками детальний опис дій по кожному пункту робіт"
                />

                {pdfOptions.includeInstructions ? (
                  <PdfSettingsCheckbox
                    checked={pdfOptions.includeEmptyInstructions}
                    disabled={isGeneratingPdf}
                    onChange={handleTogglePdfEmptyInstructions}
                    label="І без опису"
                    hint="Включати пункти, у яких опис дій ще не заповнено"
                    title="Включати в інструкцію також пункти робіт, у яких опис дій ще не заповнено"
                  />
                ) : null}
              </PdfSettingsSection>
            </>
          }
        />
      ) : null}
    </div>
  );
}
