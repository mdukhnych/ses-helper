"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ClipboardPaste,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Image as ImageIcon,
  Info,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  formatFileSize,
  normalizePromoTableColor,
  normalizePromoTableColumnStyles,
  type ParsedPromoTableDraft,
  type PromoTableColor,
  type PromoTableColumnStyle,
  type PromoTableSheet,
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
  savePromoTableSheetAction,
  type PromoTableActionState,
} from "./actions";

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_EXCEL_BYTES = 15 * 1024 * 1024;
const MAX_QUEUE_SCREENSHOTS = 10;
const MAX_COLUMNS = 30;
const ALLOWED_IMAGE_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);
const EXCEL_ACCEPT =
  ".xlsx,.xls,.xlsb,.ods,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv";

type ImportTab = "screenshot" | "excel";
type TargetMode = "new" | "replace" | "append" | "append_columns";
type StitchDirection = "vertical" | "horizontal";

interface QueuedScreenshot {
  id: string;
  file: File;
  previewUrl: string;
}

interface ParsedExcelWorkbook {
  fileName: string;
  sheets: Array<{
    name: string;
    columns: string[];
    rows: string[][];
  }>;
}

interface PromoTableImportDialogProps {
  sheets: PromoTableSheet[];
  activeSheetId: string | null;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline";
  onSuccess: (state: PromoTableActionState) => void;
}

function normalizeCellKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function rowFingerprint(row: string[]): string {
  return row.map(normalizeCellKey).join(" | ");
}

function isRepeatedHeaderRow(row: string[], columns: string[]): boolean {
  if (columns.length === 0 || row.length === 0) return false;
  let matches = 0;
  let compared = 0;
  for (let i = 0; i < columns.length; i += 1) {
    const colKey = normalizeCellKey(columns[i]);
    const cellKey = normalizeCellKey(row[i] ?? "");
    if (!colKey) continue;
    compared += 1;
    if (cellKey === colKey) {
      matches += 1;
    }
  }
  return compared > 0 && matches / compared >= 0.6;
}

/**
 * Прибирає випадково повторений заголовок і 1–6 дубльованих рядків на вертикальному стику скріншотів.
 */
function deduplicateVerticalContinuation(
  accumulatedRows: string[][],
  nextRows: string[][],
  nextRowColors: PromoTableColor[],
  columns: string[]
): {
  rows: string[][];
  rowColors: PromoTableColor[];
  removedOverlap: number;
} {
  let rows = [...nextRows];
  let colors = [...nextRowColors];

  if (rows.length > 0 && isRepeatedHeaderRow(rows[0], columns)) {
    rows = rows.slice(1);
    colors = colors.slice(1);
  }

  let removedOverlap = 0;
  const maxCheck = Math.min(6, accumulatedRows.length, rows.length);
  for (let k = maxCheck; k >= 1; k -= 1) {
    let allMatch = true;
    for (let i = 0; i < k; i += 1) {
      const prevRow = accumulatedRows[accumulatedRows.length - k + i];
      const nextRow = rows[i];
      if (rowFingerprint(prevRow) !== rowFingerprint(nextRow)) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) {
      removedOverlap = k;
      rows = rows.slice(k);
      colors = colors.slice(k);
      break;
    }
  }

  return { rows, rowColors: colors, removedOverlap };
}

/**
 * Зшиває праву частину таблиці (колонки) до вже розпізнаної лівої частини:
 * - якщо є спільна колонка-якір (напр. Модель або Short), зіставляє рядки по FIFO-черзі якоря і не дублює спільну колонку;
 * - якщо спільної колонки немає, доклеює колонки рядок-до-рядка.
 */
function stitchHorizontalContinuation(
  baseColumns: string[],
  baseStyles: PromoTableColumnStyle[],
  baseRows: string[][],
  baseRowColors: PromoTableColor[],
  nextDraft: ParsedPromoTableDraft
): {
  columns: string[];
  columnStyles: PromoTableColumnStyle[];
  rows: string[][];
  rowColors: PromoTableColor[];
  warning: string | null;
} {
  const nextCols = nextDraft.columns;
  const nextStyles = normalizePromoTableColumnStyles(
    nextDraft.columnStyles,
    nextCols.length
  );
  const nextRows = nextDraft.rows;
  const nextRowColors = nextRows.map((_, idx) =>
    normalizePromoTableColor(nextDraft.rowColors?.[idx])
  );

  const baseColIdxByKey = new Map<string, number>();
  baseColumns.forEach((col, idx) => {
    const key = normalizeCellKey(col);
    if (key && !baseColIdxByKey.has(key)) {
      baseColIdxByKey.set(key, idx);
    }
  });

  let anchorBaseIdx = -1;
  let anchorNextIdx = -1;
  const duplicateNextIndices = new Set<number>();

  nextCols.forEach((col, nIdx) => {
    const key = normalizeCellKey(col);
    const bIdx = baseColIdxByKey.get(key);
    if (bIdx !== undefined) {
      duplicateNextIndices.add(nIdx);
      const isPreferred = /(модел|short|артикул|код|товар|model)/.test(key);
      if (anchorBaseIdx === -1 || isPreferred) {
        anchorBaseIdx = bIdx;
        anchorNextIdx = nIdx;
      }
    }
  });

  const keepNextIndices = nextCols
    .map((_, idx) => idx)
    .filter((idx) => !duplicateNextIndices.has(idx))
    .slice(0, Math.max(0, MAX_COLUMNS - baseColumns.length));

  if (keepNextIndices.length === 0) {
    return {
      columns: baseColumns,
      columnStyles: baseStyles,
      rows: baseRows,
      rowColors: baseRowColors,
      warning:
        "На правому скріншоті не знайдено нових колонок (усі колонки вже присутні в лівій частині).",
    };
  }

  const mergedColumns = [
    ...baseColumns,
    ...keepNextIndices.map((idx) => nextCols[idx]),
  ];
  const mergedStyles = [
    ...baseStyles,
    ...keepNextIndices.map((idx) => nextStyles[idx]),
  ];

  let warning: string | null = null;
  if (baseRows.length !== nextRows.length) {
    warning = `Кількість рядків у лівій (${baseRows.length}) та правій (${nextRows.length}) частинах відрізняється — перевірте вирівнювання перед збереженням.`;
  }

  const mergedRows: string[][] = [];
  const mergedRowColors: PromoTableColor[] = [];

  if (anchorBaseIdx >= 0 && anchorNextIdx >= 0) {
    const queues = new Map<string, string[][]>();
    nextRows.forEach((row) => {
      const key = normalizeCellKey(row[anchorNextIdx] ?? "");
      const extracted = keepNextIndices.map((idx) => row[idx] ?? "");
      const queue = queues.get(key) ?? [];
      queue.push(extracted);
      queues.set(key, queue);
    });

    baseRows.forEach((baseRow, rIdx) => {
      const key = normalizeCellKey(baseRow[anchorBaseIdx] ?? "");
      const queue = queues.get(key);
      const matched =
        queue && queue.length > 0
          ? queue.shift()!
          : Array.from({ length: keepNextIndices.length }, () => "");
      mergedRows.push([...baseRow, ...matched]);
      mergedRowColors.push(baseRowColors[rIdx] ?? "none");
    });
  } else {
    const maxLen = Math.max(baseRows.length, nextRows.length);
    for (let r = 0; r < maxLen; r += 1) {
      const leftCells =
        r < baseRows.length
          ? baseRows[r]
          : Array.from({ length: baseColumns.length }, () => "");
      const rightCells =
        r < nextRows.length
          ? keepNextIndices.map((idx) => nextRows[r][idx] ?? "")
          : Array.from({ length: keepNextIndices.length }, () => "");
      mergedRows.push([...leftCells, ...rightCells]);
      mergedRowColors.push(baseRowColors[r] ?? nextRowColors[r] ?? "none");
    }
  }

  return {
    columns: mergedColumns,
    columnStyles: mergedStyles,
    rows: mergedRows,
    rowColors: mergedRowColors,
    warning,
  };
}

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Не вдалося завантажити зображення."));
    img.src = url;
  });
}

/**
 * Склеює кілька скріншотів в один цілісний файл-оригінал для переглядача («Оригінал»).
 */
async function stitchScreenshotsToFile(
  items: QueuedScreenshot[],
  direction: StitchDirection
): Promise<File | null> {
  if (items.length === 0) return null;
  if (items.length === 1) return items[0].file;

  try {
    const images = await Promise.all(
      items.map((item) => loadHtmlImage(item.previewUrl))
    );
    const gap = 8;

    const rawWidth =
      direction === "vertical"
        ? Math.max(...images.map((img) => img.naturalWidth || 1))
        : images.reduce((sum, img) => sum + (img.naturalWidth || 1), 0) +
          gap * (images.length - 1);

    const rawHeight =
      direction === "vertical"
        ? images.reduce((sum, img) => sum + (img.naturalHeight || 1), 0) +
          gap * (images.length - 1)
        : Math.max(...images.map((img) => img.naturalHeight || 1));

    const maxDim = 8000;
    const maxPixels = 20_000_000;
    let scale = 1;
    if (rawWidth > maxDim || rawHeight > maxDim) {
      scale = Math.min(scale, maxDim / Math.max(rawWidth, rawHeight));
    }
    if (rawWidth * rawHeight * scale * scale > maxPixels) {
      scale = Math.min(
        scale,
        Math.sqrt(maxPixels / (rawWidth * rawHeight))
      );
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(rawWidth * scale));
    canvas.height = Math.max(1, Math.round(rawHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return items[0].file;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let offset = 0;
    for (const img of images) {
      const drawW = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      const drawH = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
      if (direction === "vertical") {
        ctx.drawImage(img, 0, offset, drawW, drawH);
        offset += drawH + Math.round(gap * scale);
      } else {
        ctx.drawImage(img, offset, 0, drawW, drawH);
        offset += drawW + Math.round(gap * scale);
      }
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9)
    );
    if (!blob) return items[0].file;

    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}-${String(now.getMinutes()).padStart(2, "0")}`;
    return new File([blob], `promo-table-stitched-${stamp}.jpg`, {
      type: "image/jpeg",
    });
  } catch {
    return items[0].file;
  }
}

function parseExcelMatrix(matrix: unknown[][]): {
  columns: string[];
  rows: string[][];
} {
  if (matrix.length === 0) {
    return { columns: [], rows: [] };
  }

  const headerRow = Array.isArray(matrix[0]) ? matrix[0] : [];
  let maxCols = headerRow.length;
  for (let r = 1; r < matrix.length; r += 1) {
    const row = matrix[r];
    if (Array.isArray(row) && row.length > maxCols) {
      maxCols = row.length;
    }
  }

  let effectiveCols = Math.min(maxCols, MAX_COLUMNS);
  while (effectiveCols > 0) {
    const colIdx = effectiveCols - 1;
    const hasHeader = String(headerRow[colIdx] ?? "").trim().length > 0;
    const hasData = matrix.slice(1).some((row) => {
      if (!Array.isArray(row)) return false;
      return String(row[colIdx] ?? "").trim().length > 0;
    });
    if (hasHeader || hasData) break;
    effectiveCols -= 1;
  }

  if (effectiveCols === 0) {
    return { columns: [], rows: [] };
  }

  const columns: string[] = [];
  for (let c = 0; c < effectiveCols; c += 1) {
    const label = String(headerRow[c] ?? "").trim();
    columns.push(label || `Колонка ${c + 1}`);
  }

  const rows: string[][] = [];
  for (let r = 1; r < matrix.length; r += 1) {
    const rawRow = Array.isArray(matrix[r]) ? matrix[r] : [];
    const cells: string[] = [];
    let hasValue = false;
    for (let c = 0; c < effectiveCols; c += 1) {
      const val = String(rawRow[c] ?? "").trim();
      if (val) hasValue = true;
      cells.push(val);
    }
    if (hasValue) {
      rows.push(cells);
    }
  }

  return { columns, rows };
}

function buildClipboardImageFile(blob: Blob, seq: number): File {
  const mime = ALLOWED_IMAGE_MIME.has(blob.type) ? blob.type : "image/png";
  const ext =
    mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png";
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}-${String(now.getMinutes()).padStart(2, "0")}`;
  return new File([blob], `table-part-${seq}-${stamp}.${ext}`, { type: mime });
}

export function PromoTableImportDialog({
  sheets,
  activeSheetId,
  triggerLabel = "Імпорт (Скріншот / Excel)",
  triggerVariant = "default",
  onSuccess,
}: PromoTableImportDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<ImportTab>("screenshot");
  const [targetMode, setTargetMode] = React.useState<TargetMode>(
    sheets.length > 0 ? "replace" : "new"
  );
  const [selectedSheetId, setSelectedSheetId] = React.useState<string>(
    activeSheetId ?? sheets[0]?.id ?? ""
  );
  const [newSheetName, setNewSheetName] = React.useState("");

  // Черга з кількох скріншотів (AI)
  const [imageQueue, setImageQueue] = React.useState<QueuedScreenshot[]>([]);
  const [stitchDirection, setStitchDirection] =
    React.useState<StitchDirection>("vertical");
  const [saveOriginalSource, setSaveOriginalSource] = React.useState(true);
  const [showImageBesideDraft, setShowImageBesideDraft] = React.useState(true);
  const [parseProgress, setParseProgress] = React.useState<{
    current: number;
    total: number;
  } | null>(null);
  const [isDraggingImage, setIsDraggingImage] = React.useState(false);

  // Стан Excel / CSV
  const [excelFile, setExcelFile] = React.useState<File | null>(null);
  const [excelWorkbook, setExcelWorkbook] =
    React.useState<ParsedExcelWorkbook | null>(null);
  const [excelSheetIdx, setExcelSheetIdx] = React.useState(0);
  const [isParsingExcel, setIsParsingExcel] = React.useState(false);
  const [isDraggingExcel, setIsDraggingExcel] = React.useState(false);

  // Редагована чернетка таблиці
  const [draftColumns, setDraftColumns] = React.useState<string[]>([]);
  const [draftColumnStyles, setDraftColumnStyles] = React.useState<
    PromoTableColumnStyle[]
  >([]);
  const [draftRows, setDraftRows] = React.useState<string[][]>([]);
  const [draftRowColors, setDraftRowColors] = React.useState<PromoTableColor[]>(
    []
  );
  const [draftNotes, setDraftNotes] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  const imageInputRef = React.useRef<HTMLInputElement | null>(null);
  const excelInputRef = React.useRef<HTMLInputElement | null>(null);
  const queueSeqRef = React.useRef(0);
  const liveUrlsRef = React.useRef<Set<string>>(new Set());

  const revokeAllQueueUrls = React.useCallback(() => {
    liveUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    liveUrlsRef.current.clear();
  }, []);

  React.useEffect(() => {
    return () => {
      revokeAllQueueUrls();
    };
  }, [revokeAllQueueUrls]);

  const resetDialogState = React.useCallback(() => {
    revokeAllQueueUrls();
    setImageQueue([]);
    setStitchDirection("vertical");
    setParseProgress(null);
    setErrorMessage(null);
    setDraftColumns([]);
    setDraftColumnStyles([]);
    setDraftRows([]);
    setDraftRowColors([]);
    setDraftNotes(null);
    setExcelFile(null);
    setExcelWorkbook(null);
    setExcelSheetIdx(0);
    setNewSheetName("");
    setSaveOriginalSource(true);
    setShowImageBesideDraft(true);
    setTargetMode(sheets.length > 0 ? "replace" : "new");
    setSelectedSheetId(activeSheetId ?? sheets[0]?.id ?? "");
  }, [activeSheetId, sheets, revokeAllQueueUrls]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      resetDialogState();
    } else {
      revokeAllQueueUrls();
      setImageQueue([]);
    }
  };

  const targetSheet = React.useMemo(
    () =>
      sheets.find((sheet) => sheet.id === selectedSheetId) ?? sheets[0] ?? null,
    [sheets, selectedSheetId]
  );

  const appendImageFiles = React.useCallback((incomingFiles: File[]) => {
    setErrorMessage(null);
    if (incomingFiles.length === 0) return;

    const validEntries: QueuedScreenshot[] = [];
    const errors: string[] = [];

    for (const file of incomingFiles) {
      if (file.size <= 0) {
        errors.push(`Файл «${file.name}» порожній.`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        errors.push(`«${file.name}» перевищує 15 МБ.`);
        continue;
      }
      const mime = file.type.trim().toLowerCase();
      if (!ALLOWED_IMAGE_MIME.has(mime)) {
        errors.push(`«${file.name}» — підтримуються лише PNG, JPG або WebP.`);
        continue;
      }

      queueSeqRef.current += 1;
      const previewUrl = URL.createObjectURL(file);
      liveUrlsRef.current.add(previewUrl);
      validEntries.push({
        id: `shot-${queueSeqRef.current}`,
        file,
        previewUrl,
      });
    }

    if (errors.length > 0) {
      setErrorMessage(errors[0]);
    }

    if (validEntries.length === 0) return;

    setImageQueue((prev) => {
      const remainingSlots = Math.max(0, MAX_QUEUE_SCREENSHOTS - prev.length);
      if (remainingSlots === 0) {
        validEntries.forEach((entry) => {
          URL.revokeObjectURL(entry.previewUrl);
          liveUrlsRef.current.delete(entry.previewUrl);
        });
        setErrorMessage(
          `Максимум ${MAX_QUEUE_SCREENSHOTS} скріншотів за один імпорт.`
        );
        return prev;
      }

      const accepted = validEntries.slice(0, remainingSlots);
      const skipped = validEntries.slice(remainingSlots);
      skipped.forEach((entry) => {
        URL.revokeObjectURL(entry.previewUrl);
        liveUrlsRef.current.delete(entry.previewUrl);
      });
      if (skipped.length > 0) {
        setErrorMessage(
          `Додано ${accepted.length} із ${validEntries.length} (ліміт ${MAX_QUEUE_SCREENSHOTS} скріншотів за раз).`
        );
      }

      return [...prev, ...accepted];
    });
  }, []);

  const handleRemoveQueuedImage = (id: string) => {
    setImageQueue((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        liveUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleMoveQueuedImage = (index: number, delta: -1 | 1) => {
    setImageQueue((prev) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  };

  const handleClearQueue = () => {
    revokeAllQueueUrls();
    setImageQueue([]);
    setDraftColumns([]);
    setDraftColumnStyles([]);
    setDraftRows([]);
    setDraftRowColors([]);
    setDraftNotes(null);
    setErrorMessage(null);
  };

  // Підтримка послідовної вставки скріншотів через Ctrl+V
  React.useEffect(() => {
    if (!open || activeTab !== "screenshot") {
      return;
    }

    const handleWindowPaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;

      const pastedImages: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (blob) {
            queueSeqRef.current += 1;
            pastedImages.push(
              buildClipboardImageFile(blob, queueSeqRef.current)
            );
          }
        }
      }

      if (pastedImages.length > 0) {
        event.preventDefault();
        appendImageFiles(pastedImages);
      }
    };

    window.addEventListener("paste", handleWindowPaste);
    return () => {
      window.removeEventListener("paste", handleWindowPaste);
    };
  }, [open, activeTab, appendImageFiles]);

  const handlePasteFromClipboardButton = async () => {
    setErrorMessage(null);
    if (
      !navigator.clipboard ||
      typeof navigator.clipboard.read !== "function"
    ) {
      setErrorMessage(
        "Браузер не дозволяє читати буфер кнопкою. Натисніть Ctrl+V прямо в цьому вікні або оберіть файли."
      );
      return;
    }

    try {
      const clipboardItems = await navigator.clipboard.read();
      const found: File[] = [];
      for (const item of clipboardItems) {
        const imageType = item.types.find((t) => ALLOWED_IMAGE_MIME.has(t));
        if (imageType) {
          const blob = await item.getType(imageType);
          queueSeqRef.current += 1;
          found.push(buildClipboardImageFile(blob, queueSeqRef.current));
        }
      }
      if (found.length === 0) {
        setErrorMessage(
          "У буфері обміну немає зображення. Зробіть скріншот (Win+Shift+S) і спробуйте ще раз."
        );
        return;
      }
      appendImageFiles(found);
    } catch {
      setErrorMessage(
        "Не вдалося прочитати буфер обміну. Натисніть Ctrl+V у цьому вікні або виберіть файли."
      );
    }
  };

  const isParsingImage = parseProgress !== null;

  const handleRecognizeScreenshots = async () => {
    if (imageQueue.length === 0 || isParsingImage) return;
    setErrorMessage(null);
    setParseProgress({ current: 1, total: imageQueue.length });

    let accColumns: string[] = [];
    let accColumnStyles: PromoTableColumnStyle[] = [];
    let accRows: string[][] = [];
    let accRowColors: PromoTableColor[] = [];
    let suggestedTitle = "";
    const notesList: string[] = [];
    let totalOverlapRemoved = 0;

    try {
      for (let i = 0; i < imageQueue.length; i += 1) {
        setParseProgress({ current: i + 1, total: imageQueue.length });
        const item = imageQueue[i];

        const body = new FormData();
        body.append("file", item.file);

        // Вирівнювання колонок для продовжень вниз або додавання рядків в існуючий аркуш
        if (stitchDirection === "vertical" && i > 0 && accColumns.length > 0) {
          body.append("existingColumns", JSON.stringify(accColumns));
        } else if (
          i === 0 &&
          targetMode === "append" &&
          targetSheet &&
          targetSheet.columns.length > 0
        ) {
          body.append("existingColumns", JSON.stringify(targetSheet.columns));
        }

        const response = await fetch("/api/promos/parse-table-image", {
          method: "POST",
          body,
        });

        const payload = (await response.json().catch(() => null)) as {
          draft?: ParsedPromoTableDraft;
          error?: string;
        } | null;

        if (!response.ok || !payload?.draft) {
          setErrorMessage(
            `Помилка на скріншоті #${i + 1} (${item.file.name}): ${
              payload?.error ?? `код ${response.status}`
            }`
          );
          return;
        }

        const draft = payload.draft;
        const partStyles = normalizePromoTableColumnStyles(
          draft.columnStyles,
          draft.columns.length
        );
        const partRowColors = draft.rows.map((_, rIdx) =>
          normalizePromoTableColor(draft.rowColors?.[rIdx])
        );

        if (draft.notes) {
          notesList.push(
            imageQueue.length > 1 ? `#${i + 1}: ${draft.notes}` : draft.notes
          );
        }

        if (i === 0) {
          accColumns = draft.columns;
          accColumnStyles = partStyles;
          accRows = draft.rows;
          accRowColors = partRowColors;
          if (draft.suggestedTitle) {
            suggestedTitle = draft.suggestedTitle;
          }
        } else if (stitchDirection === "vertical") {
          const deduped = deduplicateVerticalContinuation(
            accRows,
            draft.rows,
            partRowColors,
            accColumns
          );
          totalOverlapRemoved += deduped.removedOverlap;
          accRows = [...accRows, ...deduped.rows];
          accRowColors = [...accRowColors, ...deduped.rowColors];
        } else {
          const stitched = stitchHorizontalContinuation(
            accColumns,
            accColumnStyles,
            accRows,
            accRowColors,
            draft
          );
          accColumns = stitched.columns;
          accColumnStyles = stitched.columnStyles;
          accRows = stitched.rows;
          accRowColors = stitched.rowColors;
          if (stitched.warning) {
            notesList.push(stitched.warning);
          }
        }
      }

      if (totalOverlapRemoved > 0) {
        notesList.unshift(
          `Автоматично прибрано ${totalOverlapRemoved} дубльованих рядків на стику скріншотів.`
        );
      }

      setDraftColumns(accColumns);
      setDraftColumnStyles(accColumnStyles);
      setDraftRows(accRows);
      setDraftRowColors(accRowColors);
      setDraftNotes(notesList.length > 0 ? notesList.join(" · ") : null);

      if (targetMode === "new" && !newSheetName.trim() && suggestedTitle) {
        setNewSheetName(suggestedTitle);
      }
    } catch {
      setErrorMessage(
        "Помилка з'єднання з сервером під час розпізнавання скріншотів."
      );
    } finally {
      setParseProgress(null);
    }
  };

  const handleExcelFileSelected = async (file: File) => {
    setErrorMessage(null);
    if (file.size <= 0) {
      setErrorMessage("Файл порожній.");
      return;
    }
    if (file.size > MAX_EXCEL_BYTES) {
      setErrorMessage("Розмір файлу перевищує 15 МБ.");
      return;
    }

    setIsParsingExcel(true);
    try {
      const [buffer, XLSX] = await Promise.all([
        file.arrayBuffer(),
        import("xlsx"),
      ]);
      const wb = XLSX.read(buffer, { type: "array", raw: false });
      const parsedSheets = wb.SheetNames.map((name) => {
        const ws = wb.Sheets[name];
        const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
          header: 1,
          raw: false,
          defval: "",
        });
        const { columns, rows } = parseExcelMatrix(matrix);
        return { name, columns, rows };
      }).filter((s) => s.columns.length > 0 && s.rows.length > 0);

      if (parsedSheets.length === 0) {
        setErrorMessage(
          "У вибраному Excel/CSV файлі не знайдено жодного непорожнього аркуша з даними."
        );
        return;
      }

      setExcelFile(file);
      setExcelWorkbook({ fileName: file.name, sheets: parsedSheets });
      setExcelSheetIdx(0);
      setDraftColumns(parsedSheets[0].columns);
      setDraftColumnStyles(
        normalizePromoTableColumnStyles([], parsedSheets[0].columns.length)
      );
      setDraftRows(parsedSheets[0].rows);
      setDraftRowColors(parsedSheets[0].rows.map(() => "none"));
      setDraftNotes(null);

      if (targetMode === "new" && !newSheetName.trim()) {
        const defaultName =
          parsedSheets[0].name !== "Sheet1" && parsedSheets[0].name !== "Аркуш1"
            ? parsedSheets[0].name
            : file.name.replace(/\.[^.]+$/, "");
        setNewSheetName(defaultName);
      }
    } catch {
      setErrorMessage(
        "Не вдалося прочитати таблицю. Переконайтеся, що це коректний файл .xlsx, .xls, .ods або .csv."
      );
    } finally {
      setIsParsingExcel(false);
    }
  };

  const handleSelectExcelSheet = (nextIndexStr: string) => {
    if (!excelWorkbook) return;
    const idx = Number(nextIndexStr);
    const chosen = excelWorkbook.sheets[idx];
    if (!chosen) return;
    setExcelSheetIdx(idx);
    setDraftColumns(chosen.columns);
    setDraftColumnStyles(
      normalizePromoTableColumnStyles([], chosen.columns.length)
    );
    setDraftRows(chosen.rows);
    setDraftRowColors(chosen.rows.map(() => "none"));
    setDraftNotes(null);
    if (targetMode === "new") {
      setNewSheetName(chosen.name);
    }
  };

  // Редагування чернетки
  const isColumnsLocked =
    targetMode === "append" &&
    Boolean(targetSheet && targetSheet.columns.length > 0);

  const handleColumnChange = (colIdx: number, value: string) => {
    setDraftColumns((prev) =>
      prev.map((col, idx) => (idx === colIdx ? value : col))
    );
  };

  const handleAddColumn = () => {
    if (draftColumns.length >= MAX_COLUMNS) return;
    setDraftColumns((prev) => [...prev, `Колонка ${prev.length + 1}`]);
    setDraftColumnStyles((prev) => [
      ...prev,
      { headerColor: "none", bodyColor: "none" },
    ]);
    setDraftRows((prev) => prev.map((row) => [...row, ""]));
  };

  const handleDeleteColumn = (colIdx: number) => {
    if (draftColumns.length <= 1) return;
    setDraftColumns((prev) => prev.filter((_, idx) => idx !== colIdx));
    setDraftColumnStyles((prev) => prev.filter((_, idx) => idx !== colIdx));
    setDraftRows((prev) =>
      prev.map((row) => row.filter((_, idx) => idx !== colIdx))
    );
  };

  const handleCellChange = (rowIdx: number, colIdx: number, value: string) => {
    setDraftRows((prev) =>
      prev.map((row, r) =>
        r === rowIdx ? row.map((cell, c) => (c === colIdx ? value : cell)) : row
      )
    );
  };

  const handleAddRow = () => {
    setDraftRows((prev) => [
      ...prev,
      Array.from({ length: draftColumns.length }, () => ""),
    ]);
    setDraftRowColors((prev) => [...prev, "none"]);
  };

  const handleDeleteRow = (rowIdx: number) => {
    setDraftRows((prev) => prev.filter((_, idx) => idx !== rowIdx));
    setDraftRowColors((prev) => prev.filter((_, idx) => idx !== rowIdx));
  };

  const handleSaveDraft = async () => {
    setErrorMessage(null);

    if (draftColumns.length === 0 || draftRows.length === 0) {
      setErrorMessage("Немає даних для збереження.");
      return;
    }

    if (targetMode === "new" && !newSheetName.trim()) {
      setErrorMessage("Вкажіть назву нового аркуша.");
      return;
    }

    if (targetMode !== "new" && !targetSheet) {
      setErrorMessage("Оберіть цільовий аркуш.");
      return;
    }

    setIsSaving(true);
    try {
      const formData = new FormData();
      if (targetMode === "new") {
        formData.append("name", newSheetName.trim());
        formData.append("mode", "replace");
      } else if (targetSheet) {
        formData.append("sheetId", targetSheet.id);
        formData.append("name", targetSheet.name);
        formData.append("mode", targetMode);
      }

      formData.append("columnsJson", JSON.stringify(draftColumns));
      formData.append("columnStylesJson", JSON.stringify(draftColumnStyles));
      formData.append("rowsJson", JSON.stringify(draftRows));
      formData.append("rowColorsJson", JSON.stringify(draftRowColors));

      if (
        activeTab === "screenshot" &&
        saveOriginalSource &&
        imageQueue.length > 0
      ) {
        const stitchedFile = await stitchScreenshotsToFile(
          imageQueue,
          stitchDirection
        );
        if (stitchedFile) {
          formData.append("sourceFile", stitchedFile);
        }
      } else if (activeTab === "excel" && saveOriginalSource && excelFile) {
        formData.append("sourceFile", excelFile);
      }

      const result = await savePromoTableSheetAction(formData);
      if (result.status === "error") {
        setErrorMessage(result.message ?? "Не вдалося зберегти аркуш.");
        return;
      }

      setOpen(false);
      onSuccess(result);
    } finally {
      setIsSaving(false);
    }
  };

  const hasDraft = draftColumns.length > 0 && draftRows.length > 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant={triggerVariant}
          className={triggerVariant === "outline" ? "bg-card" : undefined}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{triggerLabel}</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-3.5 sm:px-6">
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <Sparkles className="h-4 w-4 text-primary" />
            <span>Імпорт таблиці акцій</span>
          </DialogTitle>
          <DialogDescription>
            Додайте один або кілька скріншотів таблиці (по висоті чи по ширині)
            для автоматичного склеювання й розпізнавання через AI, або
            завантажте Excel/CSV.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {/* Перемикач джерела: Скріншоти (AI) / Excel */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Джерело імпорту"
              className="inline-flex items-center rounded-lg border border-border bg-muted/50 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "screenshot"}
                onClick={() => {
                  setActiveTab("screenshot");
                  setErrorMessage(null);
                }}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                  activeTab === "screenshot"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>Із скріншотів (AI)</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "excel"}
                onClick={() => {
                  setActiveTab("excel");
                  setErrorMessage(null);
                }}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                  activeTab === "excel"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Із Excel / CSV</span>
              </button>
            </div>

            <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs text-muted-foreground hover:text-foreground">
              <input
                type="checkbox"
                checked={saveOriginalSource}
                onChange={(e) => setSaveOriginalSource(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-input accent-primary"
              />
              <span>Зберегти оригінал для звірки</span>
            </label>
          </div>

          {/* Куди зберегти: Новий аркуш / Замінити / Додати рядки / Додати колонки */}
          <div className="grid gap-3 rounded-lg border border-border bg-muted/25 p-3 lg:grid-cols-[1.35fr_1fr]">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Режим збереження
              </Label>
              <div
                role="group"
                aria-label="Режим збереження аркуша"
                className="grid grid-cols-2 gap-0.5 rounded-md border border-border bg-muted/60 p-0.5 sm:grid-cols-4"
              >
                <button
                  type="button"
                  onClick={() => setTargetMode("new")}
                  className={cn(
                    "h-7 rounded-sm px-2 text-xs font-medium transition-colors",
                    targetMode === "new"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Новий аркуш
                </button>
                <button
                  type="button"
                  disabled={sheets.length === 0}
                  onClick={() => setTargetMode("replace")}
                  className={cn(
                    "h-7 rounded-sm px-2 text-xs font-medium transition-colors disabled:opacity-45",
                    targetMode === "replace"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Замінити
                </button>
                <button
                  type="button"
                  disabled={sheets.length === 0}
                  onClick={() => setTargetMode("append")}
                  title="Додати рядки вниз у вибраний аркуш"
                  className={cn(
                    "h-7 rounded-sm px-2 text-xs font-medium transition-colors disabled:opacity-45",
                    targetMode === "append"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Додати рядки
                </button>
                <button
                  type="button"
                  disabled={sheets.length === 0}
                  onClick={() => setTargetMode("append_columns")}
                  title="Додати нові колонки справа до вибраного аркуша (для широких таблиць 2×2)"
                  className={cn(
                    "h-7 rounded-sm px-2 text-xs font-medium transition-colors disabled:opacity-45",
                    targetMode === "append_columns"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Додати колонки
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              {targetMode === "new" ? (
                <>
                  <Label
                    htmlFor="promo-table-new-sheet-name"
                    className="text-xs text-muted-foreground"
                  >
                    Назва нового аркуша
                  </Label>
                  <Input
                    id="promo-table-new-sheet-name"
                    value={newSheetName}
                    onChange={(e) => setNewSheetName(e.target.value)}
                    placeholder="Наприклад: Смартфони, ТВ, Побутова техніка..."
                    className="h-8 bg-background text-sm"
                  />
                </>
              ) : (
                <>
                  <Label className="text-xs text-muted-foreground">
                    Цільовий аркуш
                  </Label>
                  <AppSelect
                    ariaLabel="Цільовий аркуш"
                    size="sm"
                    value={targetSheet?.id ?? ""}
                    onValueChange={setSelectedSheetId}
                    className="w-full bg-background"
                    options={sheets.map((s) => ({
                      value: s.id,
                      label: s.name,
                      hint: `${s.rowCount} р.`,
                    }))}
                  />
                </>
              )}
            </div>

            {targetMode === "append_columns" && targetSheet ? (
              <p className="text-[11px] leading-snug text-muted-foreground lg:col-span-2">
                Нові колонки приклеяться справа до «{targetSheet.name}». Якщо є
                спільна колонка (напр. <strong>Модель</strong> чи{" "}
                <strong>Short</strong>), рядки зіставляться по ній без
                дублювання, інакше — рядок-до-рядка.
              </p>
            ) : null}
          </div>

          {/* Вкладка 1: Черга скріншотів (AI) */}
          {activeTab === "screenshot" ? (
            <div className="space-y-3">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingImage(true);
                }}
                onDragLeave={() => setIsDraggingImage(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingImage(false);
                  const dropped = Array.from(e.dataTransfer.files ?? []);
                  if (dropped.length > 0) {
                    appendImageFiles(dropped);
                  }
                }}
                className={cn(
                  "rounded-xl border-2 border-dashed p-3.5 transition-colors",
                  isDraggingImage
                    ? "border-primary bg-primary/5"
                    : "border-border bg-muted/20"
                )}
              >
                <input
                  ref={imageInputRef}
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files ?? []);
                    if (picked.length > 0) {
                      appendImageFiles(picked);
                    }
                    e.target.value = "";
                  }}
                />

                {imageQueue.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2.5 py-4 text-center">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                      <ImageIcon className="h-5 w-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-foreground">
                        Перетягніть один або кілька скріншотів чи натискайте{" "}
                        <kbd className="rounded border border-border bg-background px-1.5 py-0.5 text-xs font-semibold">
                          Ctrl+V
                        </kbd>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Можна додати до {MAX_QUEUE_SCREENSHOTS} частин однієї
                        таблиці (зверху вниз або зліва направо) · дублікати на
                        стиках прибираються автоматично
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="bg-card"
                        onClick={() => imageInputRef.current?.click()}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>Обрати файли</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => void handlePasteFromClipboardButton()}
                      >
                        <ClipboardPaste className="h-3.5 w-3.5" />
                        <span>Вставити з буфера</span>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Шапка черги + перемикач напрямку склейки + кнопка запуску AI */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="secondary"
                          className="text-xs tabular-nums"
                        >
                          Скріншотів: {imageQueue.length}
                        </Badge>

                        {imageQueue.length > 1 ? (
                          <div
                            role="group"
                            aria-label="Напрямок склеювання скріншотів"
                            className="inline-flex items-center rounded-md border border-border bg-muted/60 p-0.5"
                          >
                            <button
                              type="button"
                              disabled={isParsingImage}
                              onClick={() => setStitchDirection("vertical")}
                              aria-pressed={stitchDirection === "vertical"}
                              title="Скріншоти продовжують таблицю зверху вниз (по висоті)"
                              className={cn(
                                "inline-flex h-6 items-center gap-1 rounded-sm px-2 text-xs font-medium transition-colors",
                                stitchDirection === "vertical"
                                  ? "bg-background text-foreground shadow-xs"
                                  : "text-muted-foreground hover:text-foreground"
                              )}
                            >
                              <ArrowDown className="h-3 w-3" />
                              <span>Вниз (рядки)</span>
                            </button>
                            <button
                              type="button"
                              disabled={isParsingImage}
                              onClick={() => setStitchDirection("horizontal")}
                              aria-pressed={stitchDirection === "horizontal"}
                              title="Скріншоти продовжують таблицю зліва направо (по ширині)"
                              className={cn(
                                "inline-flex h-6 items-center gap-1 rounded-sm px-2 text-xs font-medium transition-colors",
                                stitchDirection === "horizontal"
                                  ? "bg-background text-foreground shadow-xs"
                                  : "text-muted-foreground hover:text-foreground"
                              )}
                            >
                              <ArrowRight className="h-3 w-3" />
                              <span>Вправо (колонки)</span>
                            </button>
                          </div>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 bg-card px-2 text-xs"
                          disabled={
                            isParsingImage ||
                            isSaving ||
                            imageQueue.length >= MAX_QUEUE_SCREENSHOTS
                          }
                          onClick={() => imageInputRef.current?.click()}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Додати ще</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 bg-card px-2 text-xs"
                          disabled={
                            isParsingImage ||
                            isSaving ||
                            imageQueue.length >= MAX_QUEUE_SCREENSHOTS
                          }
                          onClick={() => void handlePasteFromClipboardButton()}
                          title="Вставити наступну частину з буфера (або натисніть Ctrl+V)"
                        >
                          <ClipboardPaste className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Ctrl+V</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                          disabled={isParsingImage || isSaving}
                          onClick={handleClearQueue}
                        >
                          Очистити
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="h-8"
                          disabled={isParsingImage || isSaving}
                          onClick={() => void handleRecognizeScreenshots()}
                        >
                          {parseProgress ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>
                                {parseProgress.total > 1
                                  ? `Скріншот ${parseProgress.current} з ${parseProgress.total}...`
                                  : "Розпізнавання..."}
                              </span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-3.5 w-3.5" />
                              <span>
                                {hasDraft
                                  ? "Розпізнати повторно"
                                  : imageQueue.length > 1
                                    ? `Розпізнати всі (${imageQueue.length})`
                                    : "Розпізнати таблицю (AI)"}
                              </span>
                            </>
                          )}
                        </Button>
                      </div>
                    </div>

                    {/* Пронумерована стрічка скріншотів у черзі */}
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {imageQueue.map((item, idx) => (
                        <div
                          key={item.id}
                          className={cn(
                            "flex items-center gap-2 rounded-lg border border-border bg-card p-2",
                            parseProgress?.current === idx + 1 &&
                              "border-primary ring-1 ring-primary/40"
                          )}
                        >
                          <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded border border-border bg-muted">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.previewUrl}
                              alt={`Скріншот ${idx + 1}`}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute left-1 top-1 rounded bg-black/75 px-1 text-[10px] font-semibold tabular-nums text-white">
                              #{idx + 1}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-foreground">
                              {item.file.name}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatFileSize(item.file.size)}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-0.5">
                            {imageQueue.length > 1 ? (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0 || isParsingImage}
                                  onClick={() => handleMoveQueuedImage(idx, -1)}
                                  title="Перемістити раніше"
                                  aria-label={`Перемістити скріншот ${idx + 1} раніше`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-35"
                                >
                                  <ArrowLeft className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    idx === imageQueue.length - 1 ||
                                    isParsingImage
                                  }
                                  onClick={() => handleMoveQueuedImage(idx, 1)}
                                  title="Перемістити пізніше"
                                  aria-label={`Перемістити скріншот ${idx + 1} пізніше`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-35"
                                >
                                  <ArrowRight className="h-3 w-3" />
                                </button>
                              </>
                            ) : null}
                            <button
                              type="button"
                              disabled={isParsingImage}
                              onClick={() => handleRemoveQueuedImage(item.id)}
                              title="Видалити з черги"
                              aria-label={`Видалити скріншот ${idx + 1}`}
                              className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-35"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Вкладка 2: Excel / CSV */
            <div className="space-y-3">
              <Alert>
                <Info className="h-4 w-4" />
                <AlertDescription className="text-xs">
                  Перший рядок вибраного аркуша використовується як назви колонок.
                  Підтримуються формати <strong>.xlsx</strong>,{" "}
                  <strong>.xls</strong>, <strong>.xlsb</strong>,{" "}
                  <strong>.ods</strong> та <strong>.csv</strong>.
                </AlertDescription>
              </Alert>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingExcel(true);
                }}
                onDragLeave={() => setIsDraggingExcel(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingExcel(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) {
                    void handleExcelFileSelected(dropped);
                  }
                }}
                className={cn(
                  "rounded-xl border-2 border-dashed p-4 transition-colors",
                  isDraggingExcel
                    ? "border-primary bg-primary/5"
                    : "border-border bg-muted/20"
                )}
              >
                <input
                  ref={excelInputRef}
                  type="file"
                  accept={EXCEL_ACCEPT}
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    if (picked) {
                      void handleExcelFileSelected(picked);
                    }
                    e.target.value = "";
                  }}
                />

                {!excelWorkbook ? (
                  <div className="flex flex-col items-center justify-center gap-2 py-4 text-center">
                    <FileSpreadsheet className="h-7 w-7 text-muted-foreground" />
                    <p className="text-sm font-medium text-foreground">
                      Перетягніть Excel / CSV файл або оберіть із ПК
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="bg-card"
                      disabled={isParsingExcel}
                      onClick={() => excelInputRef.current?.click()}
                    >
                      {isParsingExcel ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>Обрати Excel / CSV</span>
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span className="truncate text-sm font-medium">
                        {excelWorkbook.fileName}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {excelWorkbook.sheets.length > 1 ? (
                        <AppSelect
                          ariaLabel="Аркуш Excel"
                          size="xs"
                          value={String(excelSheetIdx)}
                          onValueChange={handleSelectExcelSheet}
                          className="w-44 bg-background"
                          options={excelWorkbook.sheets.map((s, idx) => ({
                            value: String(idx),
                            label: s.name,
                            hint: `${s.rows.length} р.`,
                          }))}
                        />
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 bg-card text-xs"
                        onClick={() => excelInputRef.current?.click()}
                      >
                        Інший файл
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {errorMessage ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs sm:text-sm">
                {errorMessage}
              </AlertDescription>
            </Alert>
          ) : null}

          {draftNotes ? (
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription className="text-xs">
                <strong>Примітка:</strong> {draftNotes}
              </AlertDescription>
            </Alert>
          ) : null}

          {/* Інтерактивна редагована таблиця-прев'ю */}
          {hasDraft ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Перевірка перед збереженням
                  </span>
                  <Badge
                    variant="secondary"
                    className="text-[11px] tabular-nums"
                  >
                    {draftColumns.length} кол. · {draftRows.length} рядків
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {activeTab === "screenshot" && imageQueue.length > 0 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 bg-card px-2 text-xs"
                      onClick={() =>
                        setShowImageBesideDraft((prev) => !prev)
                      }
                    >
                      {showImageBesideDraft ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {showImageBesideDraft
                          ? "Сховати скріншоти"
                          : "Показати скріншоти"}
                      </span>
                    </Button>
                  ) : null}

                  {!isColumnsLocked ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 bg-card px-2 text-xs"
                      disabled={draftColumns.length >= MAX_COLUMNS}
                      onClick={handleAddColumn}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Колонка</span>
                    </Button>
                  ) : null}

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 bg-card px-2 text-xs"
                    onClick={handleAddRow}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Рядок</span>
                  </Button>
                </div>
              </div>

              {/* Оригінали скріншотів для швидкої візуальної звірки */}
              {activeTab === "screenshot" &&
              imageQueue.length > 0 &&
              showImageBesideDraft ? (
                <div className="max-h-56 space-y-2 overflow-auto rounded-lg border border-border bg-muted/40 p-2">
                  {imageQueue.map((item, idx) => (
                    <div key={item.id} className="space-y-1">
                      {imageQueue.length > 1 ? (
                        <span className="inline-block rounded bg-background/90 px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                          Частина #{idx + 1} — {item.file.name}
                        </span>
                      ) : null}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.previewUrl}
                        alt={`Скріншот ${idx + 1} для звірки`}
                        className="mx-auto max-w-full rounded border border-border/60 bg-white"
                      />
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="max-h-[42dvh] overflow-auto rounded-lg border border-border bg-card">
                <table className="w-full border-separate border-spacing-0 text-left text-xs">
                  <thead className="sticky top-0 z-20 bg-muted">
                    <tr>
                      <th className="sticky left-0 top-0 z-30 w-9 border-b border-r border-border bg-muted px-2 py-1.5 text-center font-medium text-muted-foreground">
                        #
                      </th>
                      {draftColumns.map((col, colIdx) => (
                        <th
                          key={colIdx}
                          className="min-w-[130px] border-b border-r border-border bg-muted p-1"
                        >
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={col}
                              disabled={isColumnsLocked}
                              onChange={(e) =>
                                handleColumnChange(colIdx, e.target.value)
                              }
                              aria-label={`Назва колонки ${colIdx + 1}`}
                              className="h-7 w-full min-w-0 rounded border border-transparent bg-background/80 px-2 text-xs font-semibold text-foreground outline-none focus:border-primary disabled:opacity-75"
                            />
                            {!isColumnsLocked && draftColumns.length > 1 ? (
                              <button
                                type="button"
                                onClick={() => handleDeleteColumn(colIdx)}
                                title="Видалити колонку"
                                aria-label={`Видалити колонку ${col}`}
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            ) : null}
                          </div>
                        </th>
                      ))}
                      <th className="w-9 border-b border-border bg-muted p-1" />
                    </tr>
                  </thead>
                  <tbody>
                    {draftRows.map((row, rowIdx) => (
                      <tr key={rowIdx} className="hover:bg-accent/30">
                        <td className="sticky left-0 z-10 border-b border-r border-border/80 bg-card px-2 py-1 text-center tabular-nums text-muted-foreground">
                          {rowIdx + 1}
                        </td>
                        {draftColumns.map((_, colIdx) => (
                          <td
                            key={colIdx}
                            className="border-b border-r border-border/80 p-1"
                          >
                            <input
                              type="text"
                              value={row[colIdx] ?? ""}
                              onChange={(e) =>
                                handleCellChange(rowIdx, colIdx, e.target.value)
                              }
                              aria-label={`Рядок ${rowIdx + 1}, колонка ${colIdx + 1}`}
                              className="h-7 w-full min-w-[110px] rounded border border-transparent bg-transparent px-2 text-xs text-foreground outline-none hover:border-border/80 focus:border-primary focus:bg-background"
                            />
                          </td>
                        ))}
                        <td className="border-b border-border/80 p-1 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(rowIdx)}
                            title="Видалити рядок"
                            aria-label={`Видалити рядок ${rowIdx + 1}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter className="shrink-0 border-t border-border bg-muted/20 px-4 py-3 sm:px-6">
          <Button
            type="button"
            variant="outline"
            disabled={isSaving || isParsingImage}
            onClick={() => setOpen(false)}
          >
            Скасувати
          </Button>
          <Button
            type="button"
            disabled={!hasDraft || isSaving || isParsingImage}
            onClick={() => void handleSaveDraft()}
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Збереження...</span>
              </>
            ) : targetMode === "append_columns" ? (
              <span>Додати колонки ({draftColumns.length})</span>
            ) : targetMode === "append" ? (
              <span>Додати {draftRows.length} рядків</span>
            ) : targetMode === "replace" ? (
              <span>Оновити аркуш ({draftRows.length} р.)</span>
            ) : (
              <span>Створити аркуш ({draftRows.length} р.)</span>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
