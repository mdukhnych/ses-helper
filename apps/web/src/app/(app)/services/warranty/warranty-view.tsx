"use client";

import * as React from "react";
import Link from "next/link";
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
  rectSortingStrategy,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Calculator,
  Eye,
  EyeOff,
  FileDown,
  GripVertical,
  LayoutGrid,
  List,
  Loader2,
  Pin,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import {
  WARRANTY_GRID_COLUMNS,
  calculateWarrantyPriceUah,
  formatPercent,
  formatUahDecimal,
  parseDevicePriceInput,
  parseWarrantyViewSettings,
  type WarrantyBookletFormat,
  type WarrantyBookletSettings,
  type WarrantyGridColumns,
  type WarrantyProtection,
  type WarrantyViewLayout,
  type WarrantyViewSettings,
} from "@ses-helper/shared";
import {
  FilePreviewModal,
  FileViewerDialog,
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
import { Label } from "@/components/ui/label";
import { generateWarrantyBookletPdf } from "@/lib/pdf/warranty-booklet";
import { cn } from "@/lib/utils";
import {
  clearAllWarrantiesAction,
  deleteWarrantyAction,
  reorderWarrantyListAction,
  saveWarrantyDefaultViewAction,
  toggleWarrantyActiveAction,
  type WarrantyActionState,
} from "./actions";
import { WarrantyBookletSettingsDialog } from "./warranty-booklet-settings-dialog";
import { WarrantyFormDialog } from "./warranty-form-dialog";

const INITIAL_STATE: WarrantyActionState = { status: "idle", message: null };
const LOCAL_VIEW_STORAGE_KEY = "ses-helper:warranty-view";
const LOCAL_VIEW_EVENT = "ses-helper-warranty-view-change";

function subscribeLocalView(callback: () => void) {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === LOCAL_VIEW_STORAGE_KEY || event.key === null) {
      callback();
    }
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(LOCAL_VIEW_EVENT, callback);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(LOCAL_VIEW_EVENT, callback);
  };
}

function getLocalViewSnapshot(): string | null {
  try {
    return window.localStorage.getItem(LOCAL_VIEW_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getLocalViewServerSnapshot(): string | null {
  return null;
}

function writeLocalViewPreference(settings: WarrantyViewSettings | null) {
  try {
    if (settings === null) {
      window.localStorage.removeItem(LOCAL_VIEW_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        LOCAL_VIEW_STORAGE_KEY,
        JSON.stringify(settings)
      );
    }
    window.dispatchEvent(new Event(LOCAL_VIEW_EVENT));
  } catch {
    // Ігноруємо помилки доступу до localStorage у приватному режимі
  }
}

interface WarrantyViewProps {
  items: WarrantyProtection[];
  isAdmin: boolean;
  allowPdfExport: boolean;
  pageTitle: string;
  isSectionHidden?: boolean;
  defaultViewSettings: WarrantyViewSettings;
  bookletSettings: WarrantyBookletSettings;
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

function FormattedDescription({ text }: { text: string }) {
  const trimmed = text.trim();
  if (!trimmed) {
    return (
      <p className="text-sm italic text-muted-foreground">
        Опис послуги ще не додано.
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

  return <div className="space-y-2.5 text-foreground">{blocks}</div>;
}

interface WarrantyAccordionCardProps {
  item: WarrantyProtection;
  devicePrice: number | null;
  isAdmin: boolean;
  defaultOpen?: boolean;
  isHighlighted?: boolean;
  isDragging?: boolean;
  dragHandleProps?: React.ButtonHTMLAttributes<HTMLButtonElement>;
  onFeedback: (state: WarrantyActionState) => void;
}

function WarrantyAccordionCard({
  item,
  devicePrice,
  isAdmin,
  defaultOpen = false,
  isHighlighted = false,
  isDragging = false,
  dragHandleProps,
  onFeedback,
}: WarrantyAccordionCardProps) {
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const [, toggleAction, isToggling] = React.useActionState(
    async (prevState: WarrantyActionState, formData: FormData) => {
      const result = await toggleWarrantyActiveAction(prevState, formData);
      onFeedback(result);
      return result;
    },
    INITIAL_STATE
  );

  const [, deleteAction, isDeleting] = React.useActionState(
    async (prevState: WarrantyActionState, formData: FormData) => {
      const result = await deleteWarrantyAction(prevState, formData);
      onFeedback(result);
      return result;
    },
    INITIAL_STATE
  );

  const isPriceList = item.pricingType === "price_list";
  const calculatedPrice =
    !isPriceList && devicePrice !== null && item.percent !== null
      ? calculateWarrantyPriceUah(devicePrice, item.percent)
      : null;

  const showFooter = isAdmin || isPriceList || item.memoFile !== null;

  return (
    <Collapsible
      id={`warranty-card-${item.id}`}
      defaultOpen={defaultOpen}
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-[border-color,box-shadow,opacity] duration-200 hover:border-foreground/25 hover:shadow-md data-[state=open]:border-foreground/20 data-[state=open]:shadow-md dark:shadow-black/35",
        isHighlighted && "ring-2 ring-primary/50 border-primary/40",
        isDragging && "opacity-95 shadow-lg ring-2 ring-ring/50"
      )}
    >
      <div className={cn(!item.isActive && "opacity-70")}>
        <div
          className={cn(
            "flex w-full items-center transition-colors hover:bg-accent/60",
            isDragging && "bg-accent/50"
          )}
        >
          {isAdmin ? (
            <div className="flex shrink-0 items-center pl-2">
              <button
                type="button"
                aria-label="Перетягнути послугу для зміни порядку"
                title="Перетягнути для зміни порядку"
                className="touch-none cursor-grab rounded p-1.5 text-muted-foreground/75 transition-colors hover:bg-accent hover:text-foreground active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...dragHandleProps}
              >
                <GripVertical className="h-4 w-4" />
              </button>
            </div>
          ) : null}

          <CollapsibleTrigger asChild>
            <button
              type="button"
              className={cn(
                "flex min-w-0 flex-1 items-center justify-between gap-3 py-3.5 pr-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                isAdmin ? "pl-1.5" : "pl-4"
              )}
            >
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <span className="text-sm font-semibold leading-snug text-foreground sm:text-base">
                  {item.name}
                </span>
                {isAdmin && !item.isActive ? (
                  <Badge variant="outline" className="text-muted-foreground">
                    Приховано
                  </Badge>
                ) : null}
              </div>

              <div className="shrink-0">
                {isPriceList ? (
                  <span className="whitespace-nowrap text-sm font-semibold text-foreground sm:text-base">
                    За прайсом
                  </span>
                ) : (
                  <span className="whitespace-nowrap text-base font-semibold tabular-nums text-foreground sm:text-lg">
                    {formatUahDecimal(calculatedPrice ?? 0)}
                  </span>
                )}
              </div>
            </button>
          </CollapsibleTrigger>
        </div>

        <CollapsibleContent>
          <div className="flow-root border-t border-border p-4 sm:p-5">
            <span
              title={
                isPriceList
                  ? "Фіксовані ціни по моделях у прайс-листі"
                  : "Відсоток від вартості пристрою"
              }
              className="float-right -mr-4 -mt-4 mb-2 ml-3 select-none rounded-bl-lg border-b border-l border-border bg-secondary px-3 py-1.5 text-xs font-semibold tabular-nums text-secondary-foreground sm:-mr-5 sm:-mt-5 sm:px-3.5"
            >
              {isPriceList
                ? "Прайс"
                : item.percent !== null
                  ? formatPercent(item.percent)
                  : "—"}
            </span>
            <FormattedDescription text={item.description} />
          </div>

          {showFooter ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/70 px-4 py-2.5 dark:bg-muted/35">
              <div className="flex flex-wrap items-center gap-1.5">
                {isPriceList ? (
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="bg-card shadow-2xs"
                  >
                    <Link href={`/services/warranty/${item.id}/price-list`}>
                      <Table2 className="h-3.5 w-3.5" />
                      <span>Прайс-лист</span>
                      {item.priceListRowCount > 0 ? (
                        <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-secondary-foreground">
                          {item.priceListRowCount}
                        </span>
                      ) : null}
                    </Link>
                  </Button>
                ) : item.memoFile ? (
                  <FileViewerDialog
                    file={item.memoFile}
                    title={item.name}
                    triggerLabel="Пам'ятка"
                    triggerClassName="bg-card shadow-2xs"
                  />
                ) : null}
              </div>

              {isAdmin ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <WarrantyFormDialog
                    mode="edit"
                    item={item}
                    onSuccess={(message) =>
                      onFeedback({ status: "success", message })
                    }
                  />

                  <form action={toggleAction}>
                    <input type="hidden" name="id" value={item.id} />
                    <input
                      type="hidden"
                      name="nextActive"
                      value={item.isActive ? "false" : "true"}
                    />
                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      className="bg-card"
                      disabled={isToggling}
                    >
                      {isToggling ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : item.isActive ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      <span>{item.isActive ? "Приховати" : "Показати"}</span>
                    </Button>
                  </form>

                  {confirmDelete ? (
                    <div className="flex items-center gap-1.5 pl-1">
                      <span className="text-xs text-muted-foreground">
                        Видалити?
                      </span>
                      <form action={deleteAction}>
                        <input type="hidden" name="id" value={item.id} />
                        <Button
                          type="submit"
                          size="sm"
                          variant="destructive"
                          disabled={isDeleting}
                        >
                          {isDeleting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            "Так"
                          )}
                        </Button>
                      </form>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="bg-card"
                        disabled={isDeleting}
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
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Видалити</span>
                    </Button>
                  )}
                </div>
              ) : null}
            </div>
          ) : null}
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
}

interface SortableWarrantyAccordionItemProps {
  item: WarrantyProtection;
  devicePrice: number | null;
  defaultOpen?: boolean;
  isHighlighted?: boolean;
  onFeedback: (state: WarrantyActionState) => void;
}

function SortableWarrantyAccordionItem({
  item,
  devicePrice,
  defaultOpen = false,
  isHighlighted = false,
  onFeedback,
}: SortableWarrantyAccordionItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(isDragging && "relative z-20")}
    >
      <WarrantyAccordionCard
        item={item}
        devicePrice={devicePrice}
        isAdmin
        defaultOpen={defaultOpen}
        isHighlighted={isHighlighted}
        isDragging={isDragging}
        dragHandleProps={{
          ...attributes,
          ...listeners,
        }}
        onFeedback={onFeedback}
      />
    </div>
  );
}

function ClearAllWarrantiesDialog({
  count,
  onFeedback,
}: {
  count: number;
  onFeedback: (state: WarrantyActionState) => void;
}) {
  const [open, setOpen] = React.useState(false);

  const [, clearAction, isClearing] = React.useActionState(
    async () => {
      const result = await clearAllWarrantiesAction();
      onFeedback(result);
      if (result.status === "success") {
        setOpen(false);
      }
      return result;
    },
    INITIAL_STATE
  );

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
              ? "Немає послуг для очищення"
              : "Видалити всі послуги гарантійного захисту"
          }
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Очистити</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Очистити всі послуги?</DialogTitle>
          <DialogDescription>
            Буде безповоротно видалено всі послуги гарантійного захисту (
            <span className="font-medium text-foreground">{count}</span>) разом
            із прикріпленими файлами-пам&apos;ятками. Цю дію неможливо скасувати.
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

const GRID_COLUMNS_CLASS: Record<WarrantyGridColumns, string> = {
  2: "grid items-start gap-3 sm:grid-cols-2",
  3: "grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3",
  4: "grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4",
};

export function WarrantyView({
  items,
  isAdmin,
  allowPdfExport,
  pageTitle,
  isSectionHidden = false,
  defaultViewSettings,
  bookletSettings,
}: WarrantyViewProps) {
  const searchParams = useSearchParams();
  const focusedItemId = searchParams.get("item");

  React.useEffect(() => {
    if (!focusedItemId) return;
    const element = document.getElementById(`warranty-card-${focusedItemId}`);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [focusedItemId]);

  const [orderedItems, setOptimisticOrder] = React.useOptimistic(
    items,
    (_currentItems: WarrantyProtection[], nextItems: WarrantyProtection[]) =>
      nextItems
  );
  const [priceInput, setPriceInput] = React.useState("");
  const [feedback, setFeedback] = React.useState<WarrantyActionState | null>(
    null
  );
  const [isGeneratingPdf, setIsGeneratingPdf] = React.useState(false);
  const [bookletOpen, setBookletOpen] = React.useState(false);
  const [bookletFormat, setBookletFormat] =
    React.useState<WarrantyBookletFormat>(bookletSettings.defaultFormat);
  const [bookletSource, setBookletSource] =
    React.useState<PreviewFileSource | null>(null);
  const bookletBlobUrlRef = React.useRef<string | null>(null);

  const activeItems = React.useMemo(
    () => orderedItems.filter((entry) => entry.isActive),
    [orderedItems]
  );

  const revokeBookletUrl = React.useCallback(() => {
    if (bookletBlobUrlRef.current) {
      URL.revokeObjectURL(bookletBlobUrlRef.current);
      bookletBlobUrlRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      revokeBookletUrl();
    };
  }, [revokeBookletUrl]);

  const handleBookletOpenChange = (nextOpen: boolean) => {
    setBookletOpen(nextOpen);
    if (!nextOpen) {
      setBookletSource(null);
      revokeBookletUrl();
    }
  };

  const generateBookletForFormat = async (
    targetFormat: WarrantyBookletFormat
  ) => {
    if (isGeneratingPdf || activeItems.length === 0) {
      return;
    }

    setIsGeneratingPdf(true);
    try {
      const generated = await generateWarrantyBookletPdf(
        activeItems,
        bookletSettings,
        targetFormat
      );
      revokeBookletUrl();
      const blobUrl = URL.createObjectURL(generated.blob);
      bookletBlobUrlRef.current = blobUrl;

      setBookletFormat(targetFormat);
      setBookletSource({
        id: `warranty-booklet-${targetFormat}-${Date.now()}`,
        inlineUrl: blobUrl,
        downloadUrl: blobUrl,
        originalName: generated.fileName,
        mimeType: "application/pdf",
        sizeBytes: generated.sizeBytes,
        withCredentials: false,
      });
      setBookletOpen(true);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Не вдалося згенерувати PDF-буклет.";
      setFeedback({
        status: "error",
        message: `Помилка генерації PDF: ${message}`,
      });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleGeneratePdf = () => {
    void generateBookletForFormat(bookletSettings.defaultFormat);
  };

  const handleSwitchBookletFormat = (nextFormat: WarrantyBookletFormat) => {
    if (nextFormat === bookletFormat || isGeneratingPdf) {
      return;
    }
    void generateBookletForFormat(nextFormat);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 5 },
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }

    const oldIndex = orderedItems.findIndex((entry) => entry.id === active.id);
    const newIndex = orderedItems.findIndex((entry) => entry.id === over.id);
    if (oldIndex === -1 || newIndex === -1) {
      return;
    }

    const nextItems = arrayMove(orderedItems, oldIndex, newIndex);

    React.startTransition(async () => {
      setOptimisticOrder(nextItems);
      const result = await reorderWarrantyListAction(
        nextItems.map((entry) => entry.id)
      );
      if (result.status === "error") {
        setFeedback(result);
      }
    });
  };

  const localRaw = React.useSyncExternalStore(
    subscribeLocalView,
    getLocalViewSnapshot,
    getLocalViewServerSnapshot
  );

  const viewSettings = React.useMemo<WarrantyViewSettings>(() => {
    if (!localRaw) {
      return defaultViewSettings;
    }
    try {
      return parseWarrantyViewSettings(JSON.parse(localRaw));
    } catch {
      return defaultViewSettings;
    }
  }, [localRaw, defaultViewSettings]);

  const isDifferentFromDefault =
    viewSettings.layout !== defaultViewSettings.layout ||
    (viewSettings.layout === "grid" &&
      viewSettings.columns !== defaultViewSettings.columns);

  const [, saveDefaultAction, isSavingDefault] = React.useActionState(
    async (prevState: WarrantyActionState, formData: FormData) => {
      const result = await saveWarrantyDefaultViewAction(prevState, formData);
      setFeedback(result);
      if (result.status === "success") {
        writeLocalViewPreference(null);
      }
      return result;
    },
    INITIAL_STATE
  );

  const handleLayoutChange = (nextLayout: WarrantyViewLayout) => {
    writeLocalViewPreference({
      layout: nextLayout,
      columns: viewSettings.columns,
    });
  };

  const handleColumnsChange = (nextColumns: WarrantyGridColumns) => {
    writeLocalViewPreference({
      layout: "grid",
      columns: nextColumns,
    });
  };

  const devicePrice = React.useMemo(
    () => parseDevicePriceInput(priceInput),
    [priceInput]
  );

  const handlePriceChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value.replace(/[^\d\s.,]/g, "");
    setPriceInput(raw);
  };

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
            title={`Кількість послуг: ${items.length}`}
          >
            {items.length}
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
            <ClearAllWarrantiesDialog
              count={orderedItems.length}
              onFeedback={setFeedback}
            />
            <WarrantyFormDialog
              mode="create"
              onSuccess={(message) =>
                setFeedback({ status: "success", message })
              }
            />
          </div>
        ) : null}
      </section>

      <section
        aria-label="Розрахунок вартості та налаштування вигляду"
        className="rounded-xl border border-border bg-card p-2.5 shadow-sm sm:px-3.5 dark:shadow-black/30 animate-card-enter"
      >
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
            <div className="w-full sm:w-80 md:w-96">
              <Label htmlFor="device-price-input" className="sr-only">
                Вартість пристрою (₴)
              </Label>
              <div className="relative">
                <Calculator className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="device-price-input"
                  type="text"
                  inputMode="decimal"
                  placeholder="Вартість пристрою (напр. 29 999)"
                  value={priceInput}
                  onChange={handlePriceChange}
                  className={cn(
                    "h-9 pl-9 text-sm font-medium tabular-nums",
                    priceInput ? "pr-14" : "pr-8"
                  )}
                />
                <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
                  {priceInput ? (
                    <button
                      type="button"
                      onClick={() => setPriceInput("")}
                      aria-label="Очистити вартість"
                      className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                  <span className="select-none text-sm font-medium text-muted-foreground">
                    ₴
                  </span>
                </div>
              </div>
            </div>

            {priceInput.trim() && devicePrice === null ? (
              <p className="text-xs text-destructive">
                Введіть коректну суму (напр. 29999 або 29999,50).
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 md:justify-end">
            {allowPdfExport ? (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 bg-card"
                  disabled={activeItems.length === 0 || isGeneratingPdf}
                  onClick={handleGeneratePdf}
                  title={
                    activeItems.length === 0
                      ? "Немає активних послуг для буклета"
                      : "Згенерувати інформаційний PDF-буклет по всіх активних послугах"
                  }
                >
                  {isGeneratingPdf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileDown className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isGeneratingPdf ? "Генерація..." : "Згенерувати PDF"}
                  </span>
                </Button>

                {isAdmin ? (
                  <WarrantyBookletSettingsDialog
                    settings={bookletSettings}
                    onSuccess={(message) =>
                      setFeedback({ status: "success", message })
                    }
                  />
                ) : null}
              </div>
            ) : null}

            <div
              role="group"
              aria-label="Вигляд списку послуг"
              className="hidden items-center rounded-md border bg-muted/40 p-0.5 sm:inline-flex"
            >
              <button
                type="button"
                onClick={() => handleLayoutChange("list")}
                aria-pressed={viewSettings.layout === "list"}
                title="Списком"
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-sm px-2 text-xs font-medium transition-colors",
                  viewSettings.layout === "list"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <List className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Список</span>
              </button>
              <button
                type="button"
                onClick={() => handleLayoutChange("grid")}
                aria-pressed={viewSettings.layout === "grid"}
                title="Плитками"
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-sm px-2 text-xs font-medium transition-colors",
                  viewSettings.layout === "grid"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Плитки</span>
              </button>
            </div>

            {viewSettings.layout === "grid" ? (
              <div
                role="group"
                aria-label="Кількість плиток у ряд"
                className="hidden items-center rounded-md border bg-muted/40 p-0.5 lg:inline-flex"
              >
                {WARRANTY_GRID_COLUMNS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => handleColumnsChange(col)}
                    aria-pressed={viewSettings.columns === col}
                    title={`По ${col} в ряд`}
                    className={cn(
                      "inline-flex h-7 w-7 items-center justify-center rounded-sm text-xs font-medium tabular-nums transition-colors",
                      viewSettings.columns === col
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {col}
                  </button>
                ))}
              </div>
            ) : null}

            {isAdmin && isDifferentFromDefault ? (
              <form action={saveDefaultAction}>
                <input
                  type="hidden"
                  name="layout"
                  value={viewSettings.layout}
                />
                <input
                  type="hidden"
                  name="columns"
                  value={String(viewSettings.columns)}
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="outline"
                  className="h-8"
                  disabled={isSavingDefault}
                  title="Зберегти поточний вигляд як початковий для всіх користувачів"
                >
                  {isSavingDefault ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Pin className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">За замовчуванням</span>
                </Button>
              </form>
            ) : null}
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

      <section aria-label="Доступні пакети захисту">
        {orderedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-8 text-center">
            <p className="text-sm font-medium">
              Послуги гарантійного захисту ще не додано
            </p>
            <p className="max-w-md text-xs text-muted-foreground">
              {isAdmin
                ? "Натисніть «Додати захист», щоб створити перший пакет із назвою, відсотком вартості та описом."
                : "Список послуг з'явиться тут після наповнення адміністратором."}
            </p>
            {isAdmin ? (
              <WarrantyFormDialog
                mode="create"
                triggerLabel="Додати перший захист"
                onSuccess={(message) =>
                  setFeedback({ status: "success", message })
                }
              />
            ) : null}
          </div>
        ) : isAdmin ? (
          <DndContext
            id="warranty-dnd-context"
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={orderedItems.map((entry) => entry.id)}
              strategy={
                viewSettings.layout === "grid"
                  ? rectSortingStrategy
                  : verticalListSortingStrategy
              }
            >
              <div
                className={
                  viewSettings.layout === "grid"
                    ? GRID_COLUMNS_CLASS[viewSettings.columns]
                    : "space-y-2.5"
                }
              >
                {orderedItems.map((item) => {
                  const isFocused = item.id === focusedItemId;
                  return (
                    <SortableWarrantyAccordionItem
                      key={`${item.id}-${isFocused ? "focus" : "idle"}`}
                      item={item}
                      devicePrice={devicePrice}
                      defaultOpen={isFocused}
                      isHighlighted={isFocused}
                      onFeedback={setFeedback}
                    />
                  );
                })}
              </div>
            </SortableContext>
          </DndContext>
        ) : (
          <div
            className={
              viewSettings.layout === "grid"
                ? GRID_COLUMNS_CLASS[viewSettings.columns]
                : "space-y-2.5"
            }
          >
            {orderedItems.map((item) => {
              const isFocused = item.id === focusedItemId;
              return (
                <WarrantyAccordionCard
                  key={`${item.id}-${isFocused ? "focus" : "idle"}`}
                  item={item}
                  devicePrice={devicePrice}
                  isAdmin={false}
                  defaultOpen={isFocused}
                  isHighlighted={isFocused}
                  onFeedback={setFeedback}
                />
              );
            })}
          </div>
        )}
      </section>

      {allowPdfExport ? (
        <FilePreviewModal
          open={bookletOpen}
          onOpenChange={handleBookletOpenChange}
          source={bookletSource}
          heading={`Буклет: ${pageTitle} (${bookletFormat.toUpperCase()})`}
          isUpdating={isGeneratingPdf}
          sidePanel={
            <PdfSettingsSection label="Формат буклета">
              <div
                role="group"
                aria-label="Формат PDF-буклета"
                className="grid w-full grid-cols-2 gap-0.5 rounded-lg border border-border bg-muted/50 p-0.5"
              >
                <button
                  type="button"
                  disabled={isGeneratingPdf}
                  onClick={() => handleSwitchBookletFormat("a4")}
                  aria-pressed={bookletFormat === "a4"}
                  title="A4 альбомний (1 буклет на лист)"
                  className={cn(
                    "inline-flex h-7 items-center justify-center rounded-md px-2 text-xs font-medium transition-colors disabled:opacity-60",
                    bookletFormat === "a4"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  A4
                </button>
                <button
                  type="button"
                  disabled={isGeneratingPdf}
                  onClick={() => handleSwitchBookletFormat("a5")}
                  aria-pressed={bookletFormat === "a5"}
                  title="A5 (2 буклети на вертикальному A4, під двосторонній друк)"
                  className={cn(
                    "inline-flex h-7 items-center justify-center rounded-md px-2 text-xs font-medium transition-colors disabled:opacity-60",
                    bookletFormat === "a5"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  A5 (2 шт.)
                </button>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                {bookletFormat === "a4"
                  ? "Повнорозмірний альбомний аркуш A4 (1 буклет на лист)."
                  : "2 копії формату A5 на вертикальному A4 із лінією розрізу — зручно для двостороннього друку."}
              </p>
            </PdfSettingsSection>
          }
        />
      ) : null}
    </div>
  );
}
