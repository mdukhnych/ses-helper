"use client";

import * as React from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Printer,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { formatFileSize, type StoredFileMeta } from "@ses-helper/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/page-loader";
import { useIsMobile } from "@/hooks/use-mobile";

const ZOOM_LEVELS = [
  20, 25, 35, 50, 75, 100, 125, 150, 175, 200, 250,
] as const;
const MIN_ZOOM = ZOOM_LEVELS[0];
const MAX_ZOOM = ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
const DEFAULT_ZOOM = 100;
/** Перерахунок PDF pt (72 DPI) у стандартні CSS px (96 DPI), щоб 100% відповідало реальному розміру аркуша. */
const PDF_CSS_UNITS = 96 / 72;

export interface PreviewFileSource {
  id: string;
  inlineUrl: string;
  downloadUrl: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  withCredentials?: boolean;
}

interface FilePreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source: PreviewFileSource | null;
  heading: string;
  headerActions?: React.ReactNode;
}

interface FileViewerDialogProps {
  file: StoredFileMeta;
  title?: string;
  triggerLabel?: string;
  triggerClassName?: string;
}

function getFileExtensionLabel(fileName: string): string {
  const lastDot = fileName.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === fileName.length - 1) {
    return "FILE";
  }
  return fileName.slice(lastDot + 1).toUpperCase();
}

function stepZoom(current: number, direction: 1 | -1): number {
  if (direction > 0) {
    const next = ZOOM_LEVELS.find((level) => level > current);
    return next ?? MAX_ZOOM;
  }
  for (let i = ZOOM_LEVELS.length - 1; i >= 0; i -= 1) {
    if (ZOOM_LEVELS[i] < current) {
      return ZOOM_LEVELS[i];
    }
  }
  return MIN_ZOOM;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  zoom,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    async function renderPage() {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext("2d");
        if (!context) return;

        const scale = (zoom / 100) * PDF_CSS_UNITS;
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const task = page.render({
          canvas,
          canvasContext: context,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        renderTask = task;
        await task.promise;
      } catch (err) {
        const isCancelError =
          err instanceof Error &&
          (err.name === "RenderingCancelledException" ||
            err.message.includes("cancelled"));
        if (!cancelled && !isCancelError) {
          console.error("PDF page render error:", err);
        }
      }
    }

    renderPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        renderTask.cancel();
      }
    };
  }, [pdfDoc, pageNumber, zoom]);

  return (
    <div className="bg-white shadow-md ring-1 ring-black/10 dark:ring-white/10">
      <canvas ref={canvasRef} className="block" />
    </div>
  );
}

function PdfDocumentViewer({
  source,
  zoom,
  onPageCountChange,
  onBaseWidthChange,
}: {
  source: PreviewFileSource;
  zoom: number;
  onPageCountChange: (count: number) => void;
  onBaseWidthChange: (widthPx: number) => void;
}) {
  const [pdfDoc, setPdfDoc] = React.useState<PDFDocumentProxy | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    let loadingTask: {
      promise: Promise<PDFDocumentProxy>;
      destroy: () => Promise<void>;
    } | null = null;

    async function loadPdf() {
      try {
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const task = pdfjsLib.getDocument({
          url: source.inlineUrl,
          withCredentials: source.withCredentials ?? false,
        });
        loadingTask = task;

        const doc = await task.promise;
        if (cancelled) {
          await task.destroy();
          return;
        }

        const firstPage = await doc.getPage(1);
        if (cancelled) {
          await task.destroy();
          return;
        }
        const baseViewport = firstPage.getViewport({ scale: PDF_CSS_UNITS });

        setPdfDoc(doc);
        onPageCountChange(doc.numPages);
        onBaseWidthChange(baseViewport.width);
      } catch (err) {
        if (!cancelled) {
          const message =
            err instanceof Error
              ? err.message
              : "Не вдалося завантажити PDF-документ.";
          setErrorMessage(message);
        }
      }
    }

    loadPdf();

    return () => {
      cancelled = true;
      if (loadingTask) {
        loadingTask.destroy().catch(() => {});
      }
    };
  }, [
    source.inlineUrl,
    source.withCredentials,
    onPageCountChange,
    onBaseWidthChange,
  ]);

  if (errorMessage) {
    return (
      <div className="flex h-full w-full items-center justify-center p-6">
        <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border bg-card p-6 text-center shadow-sm">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            <FileText className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-foreground">
            Не вдалося відобразити PDF у переглядачі
          </p>
          <p className="text-xs text-muted-foreground">{errorMessage}</p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Button asChild size="sm" variant="outline">
              <a
                href={source.inlineUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Нова вкладка</span>
              </a>
            </Button>
            <Button asChild size="sm">
              <a href={source.downloadUrl} download={source.originalName}>
                <Download className="h-3.5 w-3.5" />
                <span>Завантажити</span>
              </a>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!pdfDoc) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2.5">
        <Spinner size="md" />
        <span className="text-xs text-muted-foreground">
          Завантаження документа...
        </span>
      </div>
    );
  }

  const pageNumbers = Array.from(
    { length: pdfDoc.numPages },
    (_, idx) => idx + 1
  );

  return (
    <div className="mx-auto flex w-max min-w-full flex-col items-center gap-3 p-3 sm:gap-4 sm:p-6">
      {pageNumbers.map((pageNumber) => (
        <PdfPageCanvas
          key={pageNumber}
          pdfDoc={pdfDoc}
          pageNumber={pageNumber}
          zoom={zoom}
        />
      ))}
    </div>
  );
}

function ImageDocumentViewer({
  source,
  zoom,
  viewportRef,
}: {
  source: PreviewFileSource;
  zoom: number;
  viewportRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [naturalSize, setNaturalSize] = React.useState<{
    width: number;
    height: number;
  } | null>(null);
  const [availableWidth, setAvailableWidth] = React.useState<number | null>(
    null
  );
  const [hasError, setHasError] = React.useState(false);

  React.useEffect(() => {
    const container = viewportRef.current;
    if (!container) {
      return;
    }

    const updateWidth = () => {
      const padding = window.innerWidth >= 640 ? 48 : 32;
      const nextWidth = Math.max(
        240,
        Math.floor(container.clientWidth - padding)
      );
      setAvailableWidth((prev) => (prev === nextWidth ? prev : nextWidth));
    };

    const observer = new ResizeObserver(updateWidth);
    observer.observe(container);
    return () => {
      observer.disconnect();
    };
  }, [viewportRef]);

  if (hasError) {
    return (
      <div className="flex h-full w-full items-center justify-center p-6">
        <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border bg-card p-6 text-center shadow-sm">
          <FileText className="h-6 w-6 text-muted-foreground" />
          <p className="text-sm font-semibold text-foreground">
            Не вдалося завантажити зображення
          </p>
          <Button asChild size="sm">
            <a href={source.downloadUrl} download={source.originalName}>
              <Download className="h-3.5 w-3.5" />
              <span>Завантажити файл</span>
            </a>
          </Button>
        </div>
      </div>
    );
  }

  let scaledStyle: React.CSSProperties | undefined;
  if (naturalSize) {
    const maxStartWidth = availableWidth ?? naturalSize.width;
    const baseWidth = Math.min(naturalSize.width, maxStartWidth);
    const baseHeight = baseWidth * (naturalSize.height / naturalSize.width);
    scaledStyle = {
      width: `${Math.max(1, Math.round(baseWidth * (zoom / 100)))}px`,
      height: `${Math.max(1, Math.round(baseHeight * (zoom / 100)))}px`,
    };
  }

  return (
    <div className="relative mx-auto flex min-h-full w-max min-w-full items-center justify-center p-4 sm:p-6">
      {!naturalSize ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2">
          <Spinner size="md" />
          <span className="text-xs text-muted-foreground">
            Завантаження зображення...
          </span>
        </div>
      ) : null}

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={source.inlineUrl}
        alt={source.originalName}
        style={scaledStyle}
        onLoad={(event) => {
          const img = event.currentTarget;
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            const container = viewportRef.current;
            if (container) {
              const padding = window.innerWidth >= 640 ? 48 : 32;
              setAvailableWidth(
                Math.max(240, Math.floor(container.clientWidth - padding))
              );
            }
            setNaturalSize({
              width: img.naturalWidth,
              height: img.naturalHeight,
            });
          }
        }}
        onError={() => setHasError(true)}
        className={
          naturalSize
            ? "block max-w-none rounded-md bg-white shadow-md ring-1 ring-black/10 dark:ring-white/10"
            : "block max-w-full opacity-0"
        }
      />
    </div>
  );
}

function UnsupportedFileCard({ source }: { source: PreviewFileSource }) {
  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border bg-card p-6 text-center shadow-sm">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
          <FileText className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <p className="break-all text-sm font-semibold text-foreground">
              {source.originalName}
            </p>
            <Badge variant="secondary">
              {getFileExtensionLabel(source.originalName)}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Розмір: {formatFileSize(source.sizeBytes)}
          </p>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Цей формат документа не підтримує вбудований перегляд у браузері.
          Завантажте файл, щоб відкрити його на пристрої.
        </p>
        <div className="pt-1">
          <Button asChild size="sm">
            <a href={source.downloadUrl} download={source.originalName}>
              <Download className="h-4 w-4" />
              <span>Завантажити документ</span>
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}

function FilePreviewModalBody({
  open,
  source,
  heading,
  headerActions,
}: {
  open: boolean;
  source: PreviewFileSource;
  heading: string;
  headerActions?: React.ReactNode;
}) {
  const isMobile = useIsMobile();
  const [manualZoomState, setManualZoomState] = React.useState<{
    sourceId: string;
    zoom: number;
  } | null>(null);
  const [pdfMetrics, setPdfMetrics] = React.useState<{
    sourceId: string;
    pageCount: number | null;
    baseWidth: number | null;
  }>({
    sourceId: source.id,
    pageCount: null,
    baseWidth: null,
  });
  const [viewportWidth, setViewportWidth] = React.useState<number | null>(null);
  const [isPrinting, setIsPrinting] = React.useState(false);
  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const printFrameRef = React.useRef<HTMLIFrameElement | null>(null);

  const isPdf = source.mimeType === "application/pdf";
  const isImage = source.mimeType.startsWith("image/");
  const isPreviewable = isPdf || isImage;

  const pageCount =
    pdfMetrics.sourceId === source.id ? pdfMetrics.pageCount : null;
  const pdfBaseWidth =
    pdfMetrics.sourceId === source.id ? pdfMetrics.baseWidth : null;

  const autoZoom = React.useMemo(() => {
    if (!isPdf || !isMobile || !pdfBaseWidth || !viewportWidth) {
      return DEFAULT_ZOOM;
    }
    const horizontalPadding = viewportWidth >= 640 ? 48 : 24;
    const availableWidth = Math.max(220, viewportWidth - horizontalPadding);
    const fitPercent = Math.floor((availableWidth / pdfBaseWidth) * 100);
    return Math.max(MIN_ZOOM, Math.min(DEFAULT_ZOOM, fitPercent));
  }, [isPdf, isMobile, pdfBaseWidth, viewportWidth]);

  const manualZoom =
    manualZoomState && manualZoomState.sourceId === source.id
      ? manualZoomState.zoom
      : null;
  const zoom = manualZoom ?? autoZoom;

  const handlePageCountChange = React.useCallback(
    (count: number) => {
      setPdfMetrics((prev) => ({
        sourceId: source.id,
        pageCount: count,
        baseWidth: prev.sourceId === source.id ? prev.baseWidth : null,
      }));
    },
    [source.id]
  );

  const handleBaseWidthChange = React.useCallback(
    (widthPx: number) => {
      setPdfMetrics((prev) => ({
        sourceId: source.id,
        pageCount: prev.sourceId === source.id ? prev.pageCount : null,
        baseWidth: widthPx,
      }));
    },
    [source.id]
  );

  const handleStepZoom = React.useCallback(
    (direction: 1 | -1) => {
      setManualZoomState((prev) => {
        const current =
          prev && prev.sourceId === source.id ? prev.zoom : autoZoom;
        return {
          sourceId: source.id,
          zoom: stepZoom(current, direction),
        };
      });
    },
    [source.id, autoZoom]
  );

  const handleResetZoom = React.useCallback(() => {
    if (isPdf && isMobile && autoZoom < DEFAULT_ZOOM) {
      if (manualZoom === null) {
        setManualZoomState({ sourceId: source.id, zoom: DEFAULT_ZOOM });
      } else {
        setManualZoomState(null);
      }
      return;
    }
    setManualZoomState(null);
  }, [isPdf, isMobile, autoZoom, manualZoom, source.id]);

  const cleanupPrintFrame = React.useCallback(() => {
    if (printFrameRef.current) {
      printFrameRef.current.remove();
      printFrameRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      cleanupPrintFrame();
    };
  }, [cleanupPrintFrame]);

  React.useEffect(() => {
    if (!open || !isPreviewable) {
      return;
    }
    const container = viewportRef.current;
    if (!container) {
      return;
    }

    const updateWidth = () => {
      const nextWidth = Math.floor(container.clientWidth);
      if (nextWidth > 0) {
        setViewportWidth((prev) => (prev === nextWidth ? prev : nextWidth));
      }
    };

    const observer = new ResizeObserver(updateWidth);
    observer.observe(container);
    return () => {
      observer.disconnect();
    };
  }, [open, isPreviewable]);

  React.useEffect(() => {
    if (!open || !isPreviewable) {
      return;
    }
    const container = viewportRef.current;
    if (!container) {
      return;
    }

    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }
      event.preventDefault();
      const direction: 1 | -1 = event.deltaY < 0 ? 1 : -1;
      handleStepZoom(direction);
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      container.removeEventListener("wheel", handleWheel);
    };
  }, [open, isPreviewable, handleStepZoom]);

  const handlePrint = () => {
    if (!isPreviewable || isPrinting) {
      return;
    }

    cleanupPrintFrame();
    setIsPrinting(true);

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.style.visibility = "hidden";
    iframe.setAttribute("aria-hidden", "true");
    document.body.appendChild(iframe);
    printFrameRef.current = iframe;

    const fallbackCleanup = window.setTimeout(() => {
      setIsPrinting(false);
    }, 8000);

    const triggerPrint = () => {
      window.clearTimeout(fallbackCleanup);
      const printWindow = iframe.contentWindow;
      if (!printWindow) {
        setIsPrinting(false);
        cleanupPrintFrame();
        return;
      }

      const handleAfterPrint = () => {
        printWindow.removeEventListener("afterprint", handleAfterPrint);
        cleanupPrintFrame();
      };
      printWindow.addEventListener("afterprint", handleAfterPrint);

      try {
        printWindow.focus();
        printWindow.print();
      } catch {
        window.open(source.inlineUrl, "_blank", "noopener,noreferrer");
      } finally {
        setIsPrinting(false);
      }
    };

    if (isPdf) {
      iframe.onload = () => {
        window.setTimeout(triggerPrint, 250);
      };
      iframe.onerror = () => {
        window.clearTimeout(fallbackCleanup);
        setIsPrinting(false);
        cleanupPrintFrame();
      };
      iframe.src = source.inlineUrl;
      return;
    }

    const doc = iframe.contentDocument;
    if (!doc) {
      window.clearTimeout(fallbackCleanup);
      setIsPrinting(false);
      cleanupPrintFrame();
      return;
    }

    const safeTitle = escapeHtml(source.originalName);
    const safeUrl = escapeHtml(source.inlineUrl);
    doc.open();
    doc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${safeTitle}</title>
    <style>
      @page { margin: 10mm; }
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #fff;
      }
      img {
        max-width: 100%;
        max-height: 100vh;
        object-fit: contain;
        display: block;
      }
    </style>
  </head>
  <body>
    <img id="print-target" src="${safeUrl}" alt="${safeTitle}" />
  </body>
</html>`);
    doc.close();

    const imgEl = doc.getElementById("print-target") as HTMLImageElement | null;
    if (!imgEl) {
      window.setTimeout(triggerPrint, 150);
      return;
    }

    if (imgEl.complete) {
      window.setTimeout(triggerPrint, 100);
    } else {
      imgEl.onload = () => window.setTimeout(triggerPrint, 100);
      imgEl.onerror = () => {
        window.clearTimeout(fallbackCleanup);
        setIsPrinting(false);
        cleanupPrintFrame();
      };
    }
  };

  const zoomResetTitle =
    isPdf && isMobile && autoZoom < DEFAULT_ZOOM
      ? manualZoom === null
        ? "Перемкнути на масштаб 100%"
        : `Підігнати по ширині екрана (${autoZoom}%)`
      : "Скинути масштаб на 100%";

  const zoomControls = isPreviewable ? (
    <div
      role="group"
      aria-label="Масштаб документа"
      className="inline-flex shrink-0 items-center rounded-md border border-border bg-muted/50 p-0.5"
    >
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-6 w-6"
        disabled={zoom <= MIN_ZOOM}
        onClick={() => handleStepZoom(-1)}
        aria-label="Зменшити масштаб"
        title="Зменшити масштаб"
      >
        <ZoomOut className="h-3.5 w-3.5" />
      </Button>
      <button
        type="button"
        onClick={handleResetZoom}
        title={zoomResetTitle}
        className="h-6 min-w-11 rounded-sm px-1 text-xs font-medium tabular-nums text-foreground transition-colors hover:bg-background"
      >
        {zoom}%
      </button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-6 w-6"
        disabled={zoom >= MAX_ZOOM}
        onClick={() => handleStepZoom(1)}
        aria-label="Збільшити масштаб"
        title="Збільшити масштаб"
      >
        <ZoomIn className="h-3.5 w-3.5" />
      </Button>
    </div>
  ) : null;

  return (
    <>
      <div className="shrink-0 border-b border-border bg-card">
        <div className="flex items-center justify-between gap-2 px-3 py-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
            <DialogTitle
              className="truncate text-sm font-medium leading-tight"
              title={`${source.originalName} (${formatFileSize(source.sizeBytes)})`}
            >
              {heading}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {source.originalName}, {formatFileSize(source.sizeBytes)}
            </DialogDescription>
            {pageCount !== null ? (
              <Badge
                variant="secondary"
                className="hidden h-5 shrink-0 px-1.5 text-[11px] tabular-nums sm:inline-flex"
              >
                {pageCount} стор.
              </Badge>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {!isMobile && headerActions ? (
              <div className="flex items-center gap-1.5">{headerActions}</div>
            ) : null}

            {!isMobile && zoomControls ? zoomControls : null}

            {isPreviewable ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 bg-card px-2 text-xs sm:px-2.5"
                disabled={isPrinting}
                onClick={handlePrint}
                title="Роздрукувати без завантаження"
              >
                {isPrinting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Printer className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">Друк</span>
              </Button>
            ) : null}

            <Button
              asChild
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              title="Відкрити в новій вкладці"
            >
              <a
                href={source.inlineUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Відкрити в новій вкладці"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>

            <Button
              asChild
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              title={`Завантажити (${formatFileSize(source.sizeBytes)})`}
            >
              <a
                href={source.downloadUrl}
                download={source.originalName}
                aria-label="Завантажити файл"
              >
                <Download className="h-3.5 w-3.5" />
              </a>
            </Button>

            <div className="mx-0.5 h-4 w-px bg-border" />

            <DialogClose asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                aria-label="Закрити переглядач"
                title="Закрити (Esc)"
              >
                <X className="h-4 w-4" />
              </Button>
            </DialogClose>
          </div>
        </div>

        {/* Компактний 2-й рядок контролів для смартфонів (один горизонтальний скрол-рядок) */}
        {isMobile && (zoomControls || headerActions) ? (
          <div className="flex items-center gap-2 overflow-x-auto border-t border-border/70 bg-muted/25 px-3 py-1.5">
            {zoomControls}
            {headerActions ? (
              <div className="flex shrink-0 items-center gap-1.5">
                {headerActions}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div
        ref={viewportRef}
        className="min-h-0 flex-1 overflow-auto bg-muted/50"
      >
        {open ? (
          isPdf ? (
            <PdfDocumentViewer
              key={source.id}
              source={source}
              zoom={zoom}
              onPageCountChange={handlePageCountChange}
              onBaseWidthChange={handleBaseWidthChange}
            />
          ) : isImage ? (
            <ImageDocumentViewer
              key={source.id}
              source={source}
              zoom={zoom}
              viewportRef={viewportRef}
            />
          ) : (
            <UnsupportedFileCard source={source} />
          )
        ) : null}
      </div>
    </>
  );
}

/**
 * Контрольоване модальне вікно перегляду файлу (підтримує як `/api/files/[id]`, так і згенеровані Blob URL).
 */
export function FilePreviewModal({
  open,
  onOpenChange,
  source,
  heading,
  headerActions,
}: FilePreviewModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideCloseButton
        className="flex h-[100dvh] max-h-[100dvh] w-full max-w-full flex-col gap-0 overflow-hidden rounded-none border-0 bg-card p-0 sm:h-[95dvh] sm:max-h-[95dvh] sm:w-[calc(100%-1rem)] sm:max-w-[96vw] sm:rounded-xl sm:border"
      >
        {open && source ? (
          <FilePreviewModalBody
            open={open}
            source={source}
            heading={heading}
            headerActions={headerActions}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Кнопка-тригер + вбудований переглядач для збережених у БД файлів (`StoredFileMeta`).
 */
export function FileViewerDialog({
  file,
  title,
  triggerLabel = "Пам'ятка",
  triggerClassName,
}: FileViewerDialogProps) {
  const [open, setOpen] = React.useState(false);

  const source = React.useMemo<PreviewFileSource>(
    () => ({
      id: file.id,
      inlineUrl: `/api/files/${file.id}`,
      downloadUrl: `/api/files/${file.id}?download=1`,
      originalName: file.originalName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      withCredentials: true,
    }),
    [file]
  );

  const heading = title ? `${triggerLabel}: ${title}` : file.originalName;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className={triggerClassName}
          title={`${file.originalName} (${formatFileSize(file.sizeBytes)})`}
        >
          <FileText className="h-3.5 w-3.5" />
          <span>{triggerLabel}</span>
        </Button>
      </DialogTrigger>

      <DialogContent
        hideCloseButton
        className="flex h-[100dvh] max-h-[100dvh] w-full max-w-full flex-col gap-0 overflow-hidden rounded-none border-0 bg-card p-0 sm:h-[95dvh] sm:max-h-[95dvh] sm:w-[calc(100%-1rem)] sm:max-w-[96vw] sm:rounded-xl sm:border"
      >
        {open ? (
          <FilePreviewModalBody
            key={source.id}
            open={open}
            source={source}
            heading={heading}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
