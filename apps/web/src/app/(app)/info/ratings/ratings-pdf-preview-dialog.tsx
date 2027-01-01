"use client";

import * as React from "react";
import { RectangleHorizontal, RectangleVertical } from "lucide-react";
import {
  FilePreviewModal,
  PdfSettingsSection,
  type PreviewFileSource,
} from "@/components/files/file-viewer-dialog";
import {
  generateRatingsSectionPdf,
  getDefaultOrientationForRatingsPdf,
  getHeadingForRatingsPdf,
  type RatingsPdfFormat,
  type RatingsPdfOptions,
  type RatingsPdfOrientation,
  type RatingsPdfPayload,
} from "@/lib/pdf/ratings-pdf";
import { cn } from "@/lib/utils";

interface RatingsPdfPreviewDialogProps {
  payload: RatingsPdfPayload | null;
  onClose: () => void;
  onError?: (message: string) => void;
}

interface PdfOptionsOverride {
  forPayload: RatingsPdfPayload;
  options: RatingsPdfOptions;
}

interface PdfRenderResult {
  forPayload: RatingsPdfPayload;
  optionsKey: string;
  source: PreviewFileSource;
}

function serializeOptions(opts: RatingsPdfOptions): string {
  return `${opts.format}:${opts.orientation}:${opts.includeSalary ? "1" : "0"}`;
}

export function RatingsPdfPreviewDialog({
  payload,
  onClose,
  onError,
}: RatingsPdfPreviewDialogProps) {
  const [optionsOverride, setOptionsOverride] =
    React.useState<PdfOptionsOverride | null>(null);
  const [renderResult, setRenderResult] =
    React.useState<PdfRenderResult | null>(null);

  const blobUrlRef = React.useRef<string | null>(null);
  const onCloseRef = React.useRef(onClose);
  const onErrorRef = React.useRef(onError);
  React.useEffect(() => {
    onCloseRef.current = onClose;
    onErrorRef.current = onError;
  }, [onClose, onError]);

  const revokeCurrentBlob = React.useCallback(() => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      revokeCurrentBlob();
    };
  }, [revokeCurrentBlob]);

  const options = React.useMemo<RatingsPdfOptions>(() => {
    if (!payload) {
      return {
        format: "a4",
        orientation: "landscape",
        includeSalary: true,
      };
    }
    if (optionsOverride && optionsOverride.forPayload === payload) {
      return optionsOverride.options;
    }
    return {
      format: "a4",
      orientation: getDefaultOrientationForRatingsPdf(payload.kind),
      includeSalary: true,
    };
  }, [payload, optionsOverride]);

  const optionsKey = serializeOptions(options);

  // Асинхронна генерація PDF при відкритті нового блоку або зміні параметрів аркуша
  React.useEffect(() => {
    if (!payload) {
      revokeCurrentBlob();
      return;
    }

    let cancelled = false;

    const generate = async () => {
      try {
        const result = await generateRatingsSectionPdf(payload, options);
        if (cancelled) return;
        revokeCurrentBlob();
        const url = URL.createObjectURL(result.blob);
        blobUrlRef.current = url;
        setRenderResult({
          forPayload: payload,
          optionsKey,
          source: {
            id: `ratings-pdf-${payload.kind}-${optionsKey}`,
            inlineUrl: url,
            downloadUrl: url,
            originalName: result.fileName,
            mimeType: "application/pdf",
            sizeBytes: result.sizeBytes,
            withCredentials: false,
          },
        });
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Не вдалося згенерувати PDF-звіт.";
        onErrorRef.current?.(msg);
        onCloseRef.current();
      }
    };

    void generate();

    return () => {
      cancelled = true;
    };
  }, [payload, options, optionsKey, revokeCurrentBlob]);

  const pdfSource =
    payload && renderResult && renderResult.forPayload === payload
      ? renderResult.source
      : null;

  const isGenerating =
    Boolean(payload) &&
    (!renderResult ||
      renderResult.forPayload !== payload ||
      renderResult.optionsKey !== optionsKey);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      revokeCurrentBlob();
      setRenderResult(null);
      setOptionsOverride(null);
      onClose();
    }
  };

  const handleChangeFormat = (nextFormat: RatingsPdfFormat) => {
    if (!payload || options.format === nextFormat) return;
    setOptionsOverride({
      forPayload: payload,
      options: { ...options, format: nextFormat },
    });
  };

  const handleChangeOrientation = (nextOrientation: RatingsPdfOrientation) => {
    if (!payload || options.orientation === nextOrientation) return;
    setOptionsOverride({
      forPayload: payload,
      options: { ...options, orientation: nextOrientation },
    });
  };

  const handleToggleSalary = (checked: boolean) => {
    if (!payload) return;
    setOptionsOverride({
      forPayload: payload,
      options: { ...options, includeSalary: checked },
    });
  };

  const heading = payload ? getHeadingForRatingsPdf(payload) : "Звіт PDF";

  return (
    <FilePreviewModal
      open={Boolean(payload)}
      onOpenChange={handleOpenChange}
      source={pdfSource}
      heading={heading}
      isUpdating={isGenerating}
      sidePanel={
        <>
          <PdfSettingsSection label="Аркуш">
            <div className="space-y-2.5">
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground">Формат</span>
                <div
                  role="group"
                  aria-label="Формат аркуша"
                  className="grid w-full grid-cols-2 gap-0.5 rounded-lg border border-border bg-muted/50 p-0.5"
                >
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => handleChangeFormat("a4")}
                    aria-pressed={options.format === "a4"}
                    title="Формат A4 (1 сторінка на аркуш)"
                    className={cn(
                      "inline-flex h-7 items-center justify-center rounded-md px-2 text-xs font-medium transition-colors disabled:opacity-60",
                      options.format === "a4"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    A4
                  </button>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => handleChangeFormat("a5")}
                    aria-pressed={options.format === "a5"}
                    title="Формат A5 (2 копії на аркуші A4 із лінією різу)"
                    className={cn(
                      "inline-flex h-7 items-center justify-center rounded-md px-2 text-xs font-medium transition-colors disabled:opacity-60",
                      options.format === "a5"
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
                    disabled={isGenerating}
                    onClick={() => handleChangeOrientation("portrait")}
                    aria-pressed={options.orientation === "portrait"}
                    title="Книжкова орієнтація"
                    className={cn(
                      "inline-flex h-7 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors disabled:opacity-60",
                      options.orientation === "portrait"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <RectangleVertical className="h-3.5 w-3.5" />
                    <span>Книжкова</span>
                  </button>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => handleChangeOrientation("landscape")}
                    aria-pressed={options.orientation === "landscape"}
                    title="Альбомна орієнтація"
                    className={cn(
                      "inline-flex h-7 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors disabled:opacity-60",
                      options.orientation === "landscape"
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

          {payload?.kind === "store_plan" ? (
            <PdfSettingsSection label="Вміст звіту">
              <label className="flex cursor-pointer select-none items-start gap-2 rounded-lg border border-border/70 bg-muted/25 p-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={options.includeSalary}
                  disabled={isGenerating}
                  onChange={(e) => handleToggleSalary(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-input accent-primary"
                />
                <span className="leading-snug">
                  Показувати колонки ЗП{" "}
                  <span className="block text-[11px] text-muted-foreground">
                    Зніміть позначку, щоб роздрукувати таблицю для колективу без
                    зарплат
                  </span>
                </span>
              </label>
            </PdfSettingsSection>
          ) : null}
        </>
      }
    />
  );
}
