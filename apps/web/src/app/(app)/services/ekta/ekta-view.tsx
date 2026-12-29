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
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  GripVertical,
  Loader2,
  RectangleHorizontal,
  RectangleVertical,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  DEFAULT_EKTA_PDF_OPTIONS,
  formatUahGrn,
  type EktaPdfFormat,
  type EktaPdfOptions,
  type EktaPdfOrientation,
  type EktaService,
  type EktaServiceGroup,
  type StoredFileMeta,
} from "@ses-helper/shared";
import {
  FilePreviewModal,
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
import { generateEktaPriceListPdf } from "@/lib/pdf/ekta-pricelist-pdf";
import { cn } from "@/lib/utils";
import {
  clearAllEktaGroupsAction,
  deleteEktaGroupAction,
  deleteEktaServiceAction,
  reorderEktaGroupsAction,
  reorderEktaServicesAction,
  toggleEktaGroupActiveAction,
  toggleEktaServiceActiveAction,
  type EktaActionState,
} from "./actions";
import { EktaGroupDialog } from "./ekta-group-dialog";
import { EktaServiceDialog } from "./ekta-service-dialog";

const INITIAL_STATE: EktaActionState = { status: "idle", message: null };

interface EktaViewProps {
  groups: EktaServiceGroup[];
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

function ClearAllEktaDialog({
  groupsCount,
  servicesCount,
  onFeedback,
}: {
  groupsCount: number;
  servicesCount: number;
  onFeedback: (state: EktaActionState) => void;
}) {
  const [open, setOpen] = React.useState(false);

  const [, clearAction, isClearing] = React.useActionState(async () => {
    const result = await clearAllEktaGroupsAction();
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
          disabled={groupsCount === 0}
          className="bg-card text-muted-foreground hover:border-destructive/50 hover:text-destructive"
          title={
            groupsCount === 0
              ? "Немає груп для очищення"
              : "Видалити всі групи та послуги ЕКТА сервіс"
          }
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Очистити</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Очистити всі сервіси ЕКТА?</DialogTitle>
          <DialogDescription>
            Буде безповоротно видалено всі групи (
            <span className="font-medium text-foreground">{groupsCount}</span>),
            позиції послуг (
            <span className="font-medium text-foreground">{servicesCount}</span>
            ) та прикріплені файли регламентів. Цю дію неможливо скасувати.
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

interface ServiceRowProps {
  service: EktaService;
  allGroups: EktaServiceGroup[];
  searchTokens: string[];
  isAdmin: boolean;
  canDrag: boolean;
  onOpenRegulation: (serviceName: string, file: StoredFileMeta) => void;
  onFeedback: (state: EktaActionState) => void;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
  isDragging?: boolean;
  rowRef?: (node: HTMLDivElement | null) => void;
  rowStyle?: React.CSSProperties;
}

function ServiceTableRow({
  service,
  allGroups,
  searchTokens,
  isAdmin,
  canDrag,
  onOpenRegulation,
  onFeedback,
  dragHandleProps,
  isDragging = false,
  rowRef,
  rowStyle,
}: ServiceRowProps) {
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [isBusy, setIsBusy] = React.useState(false);

  const handleToggleActive = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await toggleEktaServiceActiveAction(
        service.id,
        !service.isActive
      );
      onFeedback(result);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await deleteEktaServiceAction(service.id);
      onFeedback(result);
    } finally {
      setIsBusy(false);
      setConfirmDelete(false);
    }
  };

  const desktopGridColsClass = isAdmin
    ? "sm:grid-cols-[32px_112px_minmax(240px,1fr)_144px_112px]"
    : "sm:grid-cols-[120px_minmax(240px,1fr)_152px]";

  return (
    <div
      ref={rowRef}
      style={rowStyle}
      className={cn(
        "border-t border-border/80 bg-card text-sm transition-colors hover:bg-muted/35",
        !service.isActive && "bg-muted/20 opacity-70",
        isDragging && "z-10 shadow-md ring-1 ring-primary/30"
      )}
    >
      {/* Мобільний компактний 2-рядковий вигляд без горизонтального скролу (< sm) */}
      <div className="flex items-start gap-2 px-3 py-2.5 sm:hidden">
        {isAdmin ? (
          <button
            type="button"
            disabled={!canDrag}
            aria-label="Перетягнути послугу"
            title={
              canDrag
                ? "Перетягнути для зміни порядку"
                : "Очистіть пошук для зміни порядку"
            }
            className={cn(
              "-ml-1 mt-0.5 shrink-0 touch-none rounded p-1.5 text-muted-foreground/70 transition-colors",
              canDrag
                ? "cursor-grab hover:bg-accent hover:text-foreground active:cursor-grabbing"
                : "cursor-not-allowed opacity-30"
            )}
            {...(canDrag ? dragHandleProps : {})}
          >
            <GripVertical className="h-4 w-4" />
          </button>
        ) : null}

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start justify-between gap-2.5">
            <span className="min-w-0 font-medium leading-snug text-foreground">
              <HighlightedText text={service.name} tokens={searchTokens} />
            </span>
            <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">
              {formatUahGrn(service.price)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-muted/70 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                <HighlightedText
                  text={service.productCode}
                  tokens={searchTokens}
                />
              </span>

              {service.regulationFile ? (
                <button
                  type="button"
                  onClick={() => {
                    if (service.regulationFile) {
                      onOpenRegulation(service.name, service.regulationFile);
                    }
                  }}
                  title={`Відкрити регламент: ${service.regulationFile.originalName}`}
                  className="inline-flex min-h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-border bg-secondary/70 px-2 py-0.5 text-[11px] font-medium text-secondary-foreground transition-colors hover:border-primary/40 hover:bg-secondary active:scale-95"
                >
                  <FileText className="h-3 w-3" />
                  <span>Регламент</span>
                </button>
              ) : null}

              {isAdmin && !service.isActive ? (
                <Badge
                  variant="outline"
                  className="h-5 shrink-0 px-1.5 text-[10px] text-muted-foreground"
                >
                  Приховано
                </Badge>
              ) : null}
            </div>

            {isAdmin ? (
              <div className="flex items-center gap-0.5">
                {confirmDelete ? (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      className="h-7 px-2 text-xs"
                      disabled={isBusy}
                      onClick={handleDelete}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        "Так"
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      disabled={isBusy}
                      onClick={() => setConfirmDelete(false)}
                      aria-label="Скасувати видалення"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <EktaServiceDialog
                      mode="edit"
                      groups={allGroups}
                      defaultGroupId={service.groupId}
                      service={service}
                      onSuccess={(message) =>
                        onFeedback({ status: "success", message })
                      }
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                      disabled={isBusy}
                      onClick={handleToggleActive}
                      aria-label={
                        service.isActive
                          ? "Приховати послугу"
                          : "Показати послугу"
                      }
                      title={service.isActive ? "Приховати" : "Показати"}
                    >
                      {service.isActive ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      disabled={isBusy}
                      onClick={() => setConfirmDelete(true)}
                      aria-label="Видалити послугу"
                      title="Видалити"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Планшетний / десктопний табличний рядок (>= sm) */}
      <div className={cn("hidden items-center sm:grid", desktopGridColsClass)}>
        {isAdmin ? (
          <div className="flex items-center justify-center pl-1.5">
            <button
              type="button"
              disabled={!canDrag}
              aria-label="Перетягнути послугу"
              title={
                canDrag
                  ? "Перетягнути для зміни порядку"
                  : "Очистіть пошук для зміни порядку"
              }
              className={cn(
                "touch-none rounded p-1 text-muted-foreground/70 transition-colors",
                canDrag
                  ? "cursor-grab hover:bg-accent hover:text-foreground active:cursor-grabbing"
                  : "cursor-not-allowed opacity-30"
              )}
              {...(canDrag ? dragHandleProps : {})}
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        <div className="px-4 py-2.5 font-mono text-sm tabular-nums text-muted-foreground">
          <HighlightedText text={service.productCode} tokens={searchTokens} />
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2 border-l border-border/60 px-4 py-2.5">
          <span className="min-w-0 font-medium leading-snug text-foreground">
            <HighlightedText text={service.name} tokens={searchTokens} />
          </span>

          {service.regulationFile ? (
            <button
              type="button"
              onClick={() => {
                if (service.regulationFile) {
                  onOpenRegulation(service.name, service.regulationFile);
                }
              }}
              title={`Відкрити регламент: ${service.regulationFile.originalName}`}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-border bg-secondary/70 px-1.5 py-0.5 text-[11px] font-medium text-secondary-foreground transition-colors hover:border-primary/40 hover:bg-secondary"
            >
              <FileText className="h-3 w-3" />
              <span>Регламент</span>
            </button>
          ) : null}

          {isAdmin && !service.isActive ? (
            <Badge
              variant="outline"
              className="h-5 shrink-0 px-1.5 text-[10px] text-muted-foreground"
            >
              Приховано
            </Badge>
          ) : null}
        </div>

        <div className="whitespace-nowrap border-l border-border/60 px-4 py-2.5 text-right font-medium tabular-nums text-foreground">
          {formatUahGrn(service.price)}
        </div>

        {isAdmin ? (
          <div className="flex items-center justify-end gap-0.5 border-l border-border/60 px-2 py-1.5">
            {confirmDelete ? (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="h-6 px-1.5 text-[11px]"
                  disabled={isBusy}
                  onClick={handleDelete}
                >
                  {isBusy ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    "Так"
                  )}
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-6 w-6"
                  disabled={isBusy}
                  onClick={() => setConfirmDelete(false)}
                  aria-label="Скасувати видалення"
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ) : (
              <>
                <EktaServiceDialog
                  mode="edit"
                  groups={allGroups}
                  defaultGroupId={service.groupId}
                  service={service}
                  onSuccess={(message) =>
                    onFeedback({ status: "success", message })
                  }
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                  disabled={isBusy}
                  onClick={handleToggleActive}
                  aria-label={
                    service.isActive ? "Приховати послугу" : "Показати послугу"
                  }
                  title={service.isActive ? "Приховати" : "Показати"}
                >
                  {service.isActive ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                  disabled={isBusy}
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Видалити послугу"
                  title="Видалити"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SortableServiceTableRow(props: Omit<ServiceRowProps, "dragHandleProps" | "isDragging" | "rowRef" | "rowStyle">) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: props.service.id,
    disabled: !props.canDrag,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <ServiceTableRow
      {...props}
      rowRef={setNodeRef}
      rowStyle={style}
      isDragging={isDragging}
      dragHandleProps={{ ...attributes, ...listeners }}
    />
  );
}

interface GroupAccordionProps {
  group: EktaServiceGroup;
  visibleServices: EktaService[];
  allGroups: EktaServiceGroup[];
  isOpen: boolean;
  onToggleOpen: () => void;
  searchTokens: string[];
  isAdmin: boolean;
  allowPdfExport: boolean;
  canDragGroup: boolean;
  canDragServices: boolean;
  isGeneratingPdf: boolean;
  onGenerateGroupPdf: (groupId: string) => void;
  onReorderServices: (groupId: string, nextServices: EktaService[]) => void;
  onOpenRegulation: (serviceName: string, file: StoredFileMeta) => void;
  onFeedback: (state: EktaActionState) => void;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
  isDragging?: boolean;
  cardRef?: (node: HTMLDivElement | null) => void;
  cardStyle?: React.CSSProperties;
}

function GroupAccordionCard({
  group,
  visibleServices,
  allGroups,
  isOpen,
  onToggleOpen,
  searchTokens,
  isAdmin,
  allowPdfExport,
  canDragGroup,
  canDragServices,
  isGeneratingPdf,
  onGenerateGroupPdf,
  onReorderServices,
  onOpenRegulation,
  onFeedback,
  dragHandleProps,
  isDragging = false,
  cardRef,
  cardStyle,
}: GroupAccordionProps) {
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [isBusy, setIsBusy] = React.useState(false);

  const rowSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 5 },
    })
  );

  const activeServicesCount = React.useMemo(
    () => group.services.filter((entry) => entry.isActive).length,
    [group.services]
  );

  const canExportGroupPdf =
    allowPdfExport && group.isActive && activeServicesCount > 0;

  const handleToggleGroupActive = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await toggleEktaGroupActiveAction(
        group.id,
        !group.isActive
      );
      onFeedback(result);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await deleteEktaGroupAction(group.id);
      onFeedback(result);
    } finally {
      setIsBusy(false);
      setConfirmDelete(false);
    }
  };

  const handleServiceDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = group.services.findIndex((s) => s.id === active.id);
    const newIndex = group.services.findIndex((s) => s.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const nextServices = arrayMove(group.services, oldIndex, newIndex);
    onReorderServices(group.id, nextServices);
  };

  const tableHeaderColsClass = isAdmin
    ? "sm:grid-cols-[32px_112px_minmax(240px,1fr)_144px_112px]"
    : "sm:grid-cols-[120px_minmax(240px,1fr)_152px]";

  return (
    <div
      ref={cardRef}
      style={cardStyle}
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-shadow dark:shadow-black/35",
        !group.isActive && "border-dashed opacity-75",
        isDragging && "z-20 shadow-lg ring-2 ring-primary/30"
      )}
    >
      <Collapsible open={isOpen} onOpenChange={onToggleOpen}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {isAdmin ? (
              <button
                type="button"
                disabled={!canDragGroup}
                aria-label="Перетягнути групу"
                title={
                  canDragGroup
                    ? "Перетягнути групу для зміни порядку"
                    : "Очистіть пошук для зміни порядку"
                }
                className={cn(
                  "shrink-0 touch-none rounded p-1 text-muted-foreground/75 transition-colors",
                  canDragGroup
                    ? "cursor-grab hover:bg-accent hover:text-foreground active:cursor-grabbing"
                    : "cursor-not-allowed opacity-30"
                )}
                {...(canDragGroup ? dragHandleProps : {})}
              >
                <GripVertical className="h-4 w-4" />
              </button>
            ) : null}

            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md py-0.5 text-left transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200",
                    isOpen && "rotate-180 text-foreground"
                  )}
                />
                <span className="truncate text-sm font-semibold tracking-tight text-foreground sm:text-base">
                  <HighlightedText text={group.name} tokens={searchTokens} />
                </span>
                <Badge
                  variant="secondary"
                  className="shrink-0 tabular-nums text-[11px]"
                >
                  {visibleServices.length}
                </Badge>
                {isAdmin && !group.isActive ? (
                  <Badge
                    variant="outline"
                    className="shrink-0 text-[10px] text-muted-foreground"
                  >
                    Приховано
                  </Badge>
                ) : null}
              </button>
            </CollapsibleTrigger>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {canExportGroupPdf ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                disabled={isGeneratingPdf}
                onClick={() => onGenerateGroupPdf(group.id)}
                title={`Згенерувати PDF-прайс лише для групи «${group.name}»`}
              >
                <FileDown className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">PDF</span>
              </Button>
            ) : null}

            {isAdmin ? (
              confirmDelete ? (
                <div className="flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/5 px-2 py-0.5">
                  <span className="text-xs font-medium text-destructive">
                    Видалити?
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    className="h-6 px-2 text-xs"
                    disabled={isBusy}
                    onClick={handleDeleteGroup}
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
                    disabled={isBusy}
                    onClick={() => setConfirmDelete(false)}
                  >
                    Ні
                  </Button>
                </div>
              ) : (
                <>
                  <EktaGroupDialog
                    mode="edit"
                    group={group}
                    onSuccess={(message) =>
                      onFeedback({ status: "success", message })
                    }
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-foreground"
                    disabled={isBusy}
                    onClick={handleToggleGroupActive}
                    aria-label={
                      group.isActive ? "Приховати групу" : "Показати групу"
                    }
                    title={group.isActive ? "Приховати групу" : "Показати групу"}
                  >
                    {group.isActive ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    disabled={isBusy}
                    onClick={() => setConfirmDelete(true)}
                    aria-label="Видалити групу"
                    title="Видалити групу"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </>
              )
            ) : null}
          </div>
        </div>

        <CollapsibleContent>
          <div className="border-t border-border">
            <div className="bg-muted/35 px-3 py-1.5 text-[11px] text-muted-foreground sm:px-4">
              Натисніть на «Регламент» у рядку послуги, щоб відкрити:{" "}
              <span className="font-medium text-foreground/80">
                РЕГЛАМЕНТ ВИКОНАННЯ ПІДРЯДНИКОМ РОБІТ
              </span>
            </div>

            {visibleServices.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                {group.services.length === 0
                  ? "У цій групі ще немає доданих послуг."
                  : "У цій групі немає позицій за вашим запитом."}
              </div>
            ) : (
              <div className="sm:overflow-x-auto">
                <div className="sm:min-w-fit">
                  {/* Заголовки колонок таблиці (>= sm) */}
                  <div
                    className={cn(
                      "hidden items-center border-t border-border bg-muted/65 text-xs font-semibold text-foreground sm:grid dark:bg-muted/45",
                      tableHeaderColsClass
                    )}
                  >
                    {isAdmin ? <div className="py-2" /> : null}
                    <div className="px-4 py-2">Код товару</div>
                    <div className="border-l border-border/60 px-4 py-2">
                      Найменування
                    </div>
                    <div className="border-l border-border/60 px-4 py-2 text-right">
                      Ціна
                    </div>
                    {isAdmin ? (
                      <div className="border-l border-border/60 px-2 py-2 text-right">
                        Дії
                      </div>
                    ) : null}
                  </div>

                  {/* Рядки послуг */}
                  {isAdmin ? (
                    <DndContext
                      id={`ekta-services-dnd-${group.id}`}
                      sensors={rowSensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleServiceDragEnd}
                    >
                      <SortableContext
                        items={visibleServices.map((s) => s.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        {visibleServices.map((service) => (
                          <SortableServiceTableRow
                            key={service.id}
                            service={service}
                            allGroups={allGroups}
                            searchTokens={searchTokens}
                            isAdmin
                            canDrag={canDragServices}
                            onOpenRegulation={onOpenRegulation}
                            onFeedback={onFeedback}
                          />
                        ))}
                      </SortableContext>
                    </DndContext>
                  ) : (
                    visibleServices.map((service) => (
                      <ServiceTableRow
                        key={service.id}
                        service={service}
                        allGroups={allGroups}
                        searchTokens={searchTokens}
                        isAdmin={false}
                        canDrag={false}
                        onOpenRegulation={onOpenRegulation}
                        onFeedback={onFeedback}
                      />
                    ))
                  )}
                </div>
              </div>
            )}

            {isAdmin ? (
              <div className="flex items-center justify-between gap-2 border-t border-border bg-muted/30 px-3 py-2 sm:px-4">
                <EktaServiceDialog
                  mode="create"
                  groups={allGroups}
                  defaultGroupId={group.id}
                  onSuccess={(message) =>
                    onFeedback({ status: "success", message })
                  }
                />
                {canDragServices && group.services.length > 1 ? (
                  <span className="hidden text-[11px] text-muted-foreground sm:inline">
                    Перетягуйте рядки за ⋮⋮ для зміни порядку
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}

function SortableGroupAccordionCard(
  props: Omit<
    GroupAccordionProps,
    "dragHandleProps" | "isDragging" | "cardRef" | "cardStyle"
  >
) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: props.group.id,
    disabled: !props.canDragGroup,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <GroupAccordionCard
      {...props}
      cardRef={setNodeRef}
      cardStyle={style}
      isDragging={isDragging}
      dragHandleProps={{ ...attributes, ...listeners }}
    />
  );
}

export function EktaView({
  groups,
  isAdmin,
  allowPdfExport,
  pageTitle,
  isSectionHidden = false,
}: EktaViewProps) {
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
  const [openGroupIds, setOpenGroupIds] = React.useState<string[]>([]);
  const [feedback, setFeedback] = React.useState<EktaActionState | null>(null);

  // Вбудований перегляд файлу регламенту
  const [regulationPreview, setRegulationPreview] = React.useState<{
    serviceName: string;
    file: StoredFileMeta;
  } | null>(null);

  // Вбудований перегляд згенерованого PDF-прайсу
  const [pdfOpen, setPdfOpen] = React.useState(false);
  const [pdfOptions, setPdfOptions] = React.useState<EktaPdfOptions>(
    DEFAULT_EKTA_PDF_OPTIONS
  );
  const [isGeneratingPdf, setIsGeneratingPdf] = React.useState(false);
  const [pdfSource, setPdfSource] = React.useState<PreviewFileSource | null>(
    null
  );
  const pdfBlobUrlRef = React.useRef<string | null>(null);

  type OptimisticAction =
    | { type: "reorderGroups"; nextGroups: EktaServiceGroup[] }
    | {
        type: "reorderServices";
        groupId: string;
        nextServices: EktaService[];
      };

  const [optimisticGroups, dispatchOptimistic] = React.useOptimistic(
    groups,
    (
      currentGroups: EktaServiceGroup[],
      action: OptimisticAction
    ): EktaServiceGroup[] => {
      if (action.type === "reorderGroups") {
        return action.nextGroups;
      }
      return currentGroups.map((group) =>
        group.id === action.groupId
          ? { ...group, services: action.nextServices }
          : group
      );
    }
  );

  const groupSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 5 },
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

  const isSearching = searchTokens.length > 0;
  const canDrag = isAdmin && !isSearching;

  const totalServicesCount = React.useMemo(
    () =>
      optimisticGroups.reduce((sum, group) => sum + group.services.length, 0),
    [optimisticGroups]
  );

  const activeGroupsWithServices = React.useMemo(
    () =>
      optimisticGroups
        .filter((group) => group.isActive)
        .map((group) => ({
          ...group,
          services: group.services.filter((service) => service.isActive),
        }))
        .filter((group) => group.services.length > 0),
    [optimisticGroups]
  );

  const canGeneratePdf = activeGroupsWithServices.length > 0;

  const filteredEntries = React.useMemo(() => {
    if (!isSearching) {
      return optimisticGroups.map((group) => ({
        group,
        visibleServices: group.services,
      }));
    }

    const result: Array<{
      group: EktaServiceGroup;
      visibleServices: EktaService[];
    }> = [];

    for (const group of optimisticGroups) {
      const groupHaystack = group.name.toLowerCase();
      const groupMatchesAll = searchTokens.every((token) =>
        groupHaystack.includes(token)
      );

      if (groupMatchesAll) {
        result.push({ group, visibleServices: group.services });
        continue;
      }

      const matchedServices = group.services.filter((service) => {
        const rowHaystack =
          `${group.name} ${service.productCode} ${service.name}`.toLowerCase();
        return searchTokens.every((token) => rowHaystack.includes(token));
      });

      if (matchedServices.length > 0) {
        result.push({ group, visibleServices: matchedServices });
      }
    }

    return result;
  }, [optimisticGroups, isSearching, searchTokens]);

  const allExpanded =
    optimisticGroups.length > 0 &&
    optimisticGroups.every((group) => openGroupIds.includes(group.id));

  const toggleGroupOpen = (groupId: string) => {
    setOpenGroupIds((prev) =>
      prev.includes(groupId)
        ? prev.filter((id) => id !== groupId)
        : [...prev, groupId]
    );
  };

  const handleToggleAllGroups = () => {
    if (allExpanded) {
      setOpenGroupIds([]);
    } else {
      setOpenGroupIds(optimisticGroups.map((group) => group.id));
    }
  };

  const handleGroupDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = optimisticGroups.findIndex((g) => g.id === active.id);
    const newIndex = optimisticGroups.findIndex((g) => g.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const nextGroups = arrayMove(optimisticGroups, oldIndex, newIndex);
    React.startTransition(async () => {
      dispatchOptimistic({ type: "reorderGroups", nextGroups });
      const result = await reorderEktaGroupsAction(
        nextGroups.map((entry) => entry.id)
      );
      if (result.status === "error") {
        setFeedback(result);
      }
    });
  };

  const handleReorderServices = (
    groupId: string,
    nextServices: EktaService[]
  ) => {
    React.startTransition(async () => {
      dispatchOptimistic({ type: "reorderServices", groupId, nextServices });
      const result = await reorderEktaServicesAction(
        groupId,
        nextServices.map((entry) => entry.id)
      );
      if (result.status === "error") {
        setFeedback(result);
      }
    });
  };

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

  const generatePdfWithOptions = async (nextOptions: EktaPdfOptions) => {
    if (isGeneratingPdf || !canGeneratePdf) {
      return;
    }

    setIsGeneratingPdf(true);
    try {
      const generated = await generateEktaPriceListPdf(
        optimisticGroups,
        pageTitle,
        nextOptions
      );
      revokePdfUrl();
      const blobUrl = URL.createObjectURL(generated.blob);
      pdfBlobUrlRef.current = blobUrl;

      setPdfOptions(nextOptions);
      setPdfSource({
        id: `ekta-pdf-${nextOptions.groupId}-${nextOptions.format}-${nextOptions.orientation}-${Date.now()}`,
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
          : "Не вдалося згенерувати PDF-прайс.";
      setFeedback({
        status: "error",
        message: `Помилка генерації PDF: ${message}`,
      });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleOpenAllPdf = () => {
    void generatePdfWithOptions({ ...pdfOptions, groupId: "all" });
  };

  const handleOpenSingleGroupPdf = (groupId: string) => {
    void generatePdfWithOptions({ ...pdfOptions, groupId });
  };

  const handleChangePdfScope = (nextGroupId: string) => {
    if (nextGroupId === pdfOptions.groupId || isGeneratingPdf) return;
    void generatePdfWithOptions({ ...pdfOptions, groupId: nextGroupId });
  };

  const handleChangePdfFormat = (nextFormat: EktaPdfFormat) => {
    if (nextFormat === pdfOptions.format || isGeneratingPdf) return;
    void generatePdfWithOptions({ ...pdfOptions, format: nextFormat });
  };

  const handleChangePdfOrientation = (nextOrientation: EktaPdfOrientation) => {
    if (nextOrientation === pdfOptions.orientation || isGeneratingPdf) return;
    void generatePdfWithOptions({
      ...pdfOptions,
      orientation: nextOrientation,
    });
  };

  const selectedPdfGroup =
    pdfOptions.groupId !== "all"
      ? activeGroupsWithServices.find((g) => g.id === pdfOptions.groupId)
      : null;

  const pdfHeading = `${selectedPdfGroup ? selectedPdfGroup.name : pageTitle} (${pdfOptions.format.toUpperCase()} · ${
    pdfOptions.orientation === "landscape" ? "Альбомна" : "Книжкова"
  })`;

  const regulationSource: PreviewFileSource | null = regulationPreview
    ? {
        id: regulationPreview.file.id,
        inlineUrl: `/api/files/${regulationPreview.file.id}`,
        downloadUrl: `/api/files/${regulationPreview.file.id}?download=1`,
        originalName: regulationPreview.file.originalName,
        mimeType: regulationPreview.file.mimeType,
        sizeBytes: regulationPreview.file.sizeBytes,
        withCredentials: true,
      }
    : null;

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
            title={`Кількість послуг: ${totalServicesCount}`}
          >
            {totalServicesCount}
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
                onClick={handleOpenAllPdf}
                title={
                  !canGeneratePdf
                    ? "Додайте хоча б одну активну групу з послугами для генерації PDF"
                    : "Згенерувати PDF-прайс по всіх активних сервісах"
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
                <ClearAllEktaDialog
                  groupsCount={optimisticGroups.length}
                  servicesCount={totalServicesCount}
                  onFeedback={setFeedback}
                />
                <EktaGroupDialog
                  mode="create"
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
        aria-label="Пошук по коду товару або найменуванню"
        className="rounded-xl border border-border bg-card p-2.5 shadow-sm sm:px-3.5 dark:shadow-black/30 animate-card-enter"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Пошук по коду товару, найменуванню або групі..."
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

          {optimisticGroups.length > 1 && !isSearching ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 self-start text-xs text-muted-foreground sm:self-auto"
              onClick={handleToggleAllGroups}
            >
              {allExpanded ? (
                <>
                  <ChevronsDownUp className="h-3.5 w-3.5" />
                  <span>Згорнути всі</span>
                </>
              ) : (
                <>
                  <ChevronsUpDown className="h-3.5 w-3.5" />
                  <span>Розгорнути всі</span>
                </>
              )}
            </Button>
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

      {optimisticGroups.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-card p-10 text-center">
          <p className="text-sm font-medium text-foreground">
            Групи сервісів ЕКТА ще не додано
          </p>
          <p className="max-w-md text-xs text-muted-foreground">
            {isAdmin
              ? "Натисніть «Додати групу», щоб створити перший акордеон (напр. «Встановлення TV») та додати позиції з цінами."
              : "Список сервісів з'явиться тут після наповнення адміністратором."}
          </p>
          {isAdmin ? (
            <EktaGroupDialog
              mode="create"
              triggerLabel="Додати першу групу"
              onSuccess={(message) =>
                setFeedback({ status: "success", message })
              }
            />
          ) : null}
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center">
          <p className="text-sm font-medium text-foreground">
            За запитом «{searchQuery.trim()}» нічого не знайдено
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Спробуйте ввести інший код товару або ключове слово.
          </p>
        </div>
      ) : isAdmin ? (
        <DndContext
          id="ekta-groups-dnd"
          sensors={groupSensors}
          collisionDetection={closestCenter}
          onDragEnd={handleGroupDragEnd}
        >
          <SortableContext
            items={filteredEntries.map((entry) => entry.group.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-3">
              {filteredEntries.map(({ group, visibleServices }) => (
                <SortableGroupAccordionCard
                  key={group.id}
                  group={group}
                  visibleServices={visibleServices}
                  allGroups={optimisticGroups}
                  isOpen={isSearching || openGroupIds.includes(group.id)}
                  onToggleOpen={() => toggleGroupOpen(group.id)}
                  searchTokens={searchTokens}
                  isAdmin
                  allowPdfExport={allowPdfExport}
                  canDragGroup={canDrag}
                  canDragServices={canDrag}
                  isGeneratingPdf={isGeneratingPdf}
                  onGenerateGroupPdf={handleOpenSingleGroupPdf}
                  onReorderServices={handleReorderServices}
                  onOpenRegulation={(serviceName, file) =>
                    setRegulationPreview({ serviceName, file })
                  }
                  onFeedback={setFeedback}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      ) : (
        <div className="space-y-3">
          {filteredEntries.map(({ group, visibleServices }) => (
            <GroupAccordionCard
              key={group.id}
              group={group}
              visibleServices={visibleServices}
              allGroups={optimisticGroups}
              isOpen={isSearching || openGroupIds.includes(group.id)}
              onToggleOpen={() => toggleGroupOpen(group.id)}
              searchTokens={searchTokens}
              isAdmin={false}
              allowPdfExport={allowPdfExport}
              canDragGroup={false}
              canDragServices={false}
              isGeneratingPdf={isGeneratingPdf}
              onGenerateGroupPdf={handleOpenSingleGroupPdf}
              onReorderServices={handleReorderServices}
              onOpenRegulation={(serviceName, file) =>
                setRegulationPreview({ serviceName, file })
              }
              onFeedback={setFeedback}
            />
          ))}
        </div>
      )}

      {/* Переглядач файлу регламенту виконання робіт */}
      <FilePreviewModal
        open={Boolean(regulationPreview)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setRegulationPreview(null);
          }
        }}
        source={regulationSource}
        heading={
          regulationPreview
            ? `РЕГЛАМЕНТ — ${regulationPreview.serviceName}`
            : "Регламент"
        }
      />

      {/* Переглядач згенерованого PDF-прайс-листа */}
      {allowPdfExport ? (
        <FilePreviewModal
          open={pdfOpen}
          onOpenChange={handlePdfOpenChange}
          source={pdfSource}
          heading={pdfHeading}
          isUpdating={isGeneratingPdf}
          sidePanel={
            <>
              <PdfSettingsSection label="Обсяг прайс-листа">
                <AppSelect
                  ariaLabel="Обсяг прайс-листа"
                  size="sm"
                  disabled={isGeneratingPdf}
                  value={selectedPdfGroup ? selectedPdfGroup.id : "all"}
                  onValueChange={handleChangePdfScope}
                  className="w-full bg-muted/40 font-medium"
                  options={[
                    { value: "all", label: "Усі групи" },
                    ...activeGroupsWithServices.map((grp) => ({
                      value: grp.id,
                      label: grp.name,
                    })),
                  ]}
                />
              </PdfSettingsSection>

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
                </div>
              </PdfSettingsSection>
            </>
          }
        />
      ) : null}
    </div>
  );
}
