"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
} from "lucide-react";
import {
  computeNpsMetrics,
  formatRatingValue,
  type NpsThresholds,
  type RatingEmployeeRef,
  type RatingMetric,
  type RatingMotivationStatus,
  type RatingSnapshot,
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
import { Label } from "@/components/ui/label";
import { AppSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  importRatingsFromTableAction,
  saveSnapshotNpsAction,
  type ImportMotivationInput,
  type NpsEntryInput,
  type RatingsActionState,
} from "./actions";

interface ImportRatingsDialogProps {
  snapshot: RatingSnapshot;
  storeName: string;
  metrics: RatingMetric[];
  storeEmployees: RatingEmployeeRef[];
  npsThresholds: NpsThresholds;
  /** Якщо false (роль store) — у режимі NPS рядок самого магазину пропускається (лише працівники). */
  allowStoreNpsEdit?: boolean;
  onSuccess: (state: RatingsActionState) => void;
}

type ImportMode = "nps" | "values" | "motivations";

interface ParsedSheet {
  name: string;
  headers: string[];
  rows: string[][];
}

type MetricColumnRole =
  | "ignore"
  | "who"
  | `actual:${string}`
  | `target:${string}`;

function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/\s+/g, " ");
}

function parseTableNumber(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/\u00a0/g, " ")
    .replace(/[₴%]/g, "")
    .replace(/грн\.?/gi, "")
    .replace(/шт\.?/gi, "")
    .replace(/місце/gi, "")
    .replace(/бали?/gi, "")
    .replace(/−/g, "-")
    .replace(/\s+/g, "")
    .replace(",", ".");
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseTableInt(raw: string): number | null {
  const num = parseTableNumber(raw);
  return num !== null && num >= 0 ? Math.round(num) : null;
}

function parseMotivationStatus(raw: string): RatingMotivationStatus {
  const norm = normalizeText(raw);
  if (
    norm.includes("не викон") ||
    norm.includes("провал") ||
    norm === "not_achieved" ||
    norm === "ні"
  ) {
    return "not_achieved";
  }
  if (
    norm.includes("викон") ||
    norm.includes("готово") ||
    norm.includes("досягн") ||
    norm === "achieved" ||
    norm === "так"
  ) {
    return "achieved";
  }
  return "in_progress";
}

function autoMatchTarget(
  rawWho: string,
  storeName: string,
  employees: RatingEmployeeRef[]
): string {
  const norm = normalizeText(rawWho);
  if (!norm) return "skip";

  const normStore = normalizeText(storeName);
  if (
    norm === "магазин" ||
    norm.startsWith("магазин ") ||
    norm.includes("магазин (загалом)") ||
    norm === "разом" ||
    norm === "всього" ||
    norm === "підсумок" ||
    norm === "итого" ||
    norm === "total" ||
    (normStore.length >= 3 && norm === normStore)
  ) {
    return "store";
  }

  for (const emp of employees) {
    const empNorm = normalizeText(emp.displayName);
    if (empNorm === norm) return emp.id;

    const parts = empNorm.split(" ").filter(Boolean);
    if (parts.length >= 2) {
      const reversed = [...parts].reverse().join(" ");
      if (reversed === norm) return emp.id;
      if (parts.every((part) => norm.includes(part))) return emp.id;
    }
  }

  const surnameMatches = employees.filter((emp) => {
    const firstWord = normalizeText(emp.displayName).split(" ")[0] ?? "";
    return firstWord.length >= 3 && norm.includes(firstWord);
  });
  if (surnameMatches.length === 1) {
    return surnameMatches[0].id;
  }

  return "skip";
}

function autoDetectMetricColumns(
  headers: string[],
  metrics: RatingMetric[]
): MetricColumnRole[] {
  const usedTargets = new Set<string>();
  let whoAssigned = false;

  return headers.map((header, idx) => {
    const norm = normalizeText(header);
    if (
      !whoAssigned &&
      (idx === 0 ||
        norm.includes("працівник") ||
        norm.includes("продавец") ||
        norm.includes("піб") ||
        norm.includes("прізвище") ||
        norm.includes("співробітник") ||
        norm.includes("магазин") ||
        norm === "ім'я" ||
        norm === "імя")
    ) {
      whoAssigned = true;
      return "who";
    }

    const isTargetCol =
      norm.includes("(план)") ||
      norm.includes(" план") ||
      norm.endsWith("план") ||
      norm.includes("target");

    for (const metric of metrics) {
      const mNorm = normalizeText(metric.name);
      const matched =
        norm === mNorm ||
        norm.includes(mNorm) ||
        (mNorm.length >= 4 && mNorm.includes(norm) && norm.length >= 3);
      if (!matched) continue;

      if (isTargetCol && metric.hasTarget) {
        const key: MetricColumnRole = `target:${metric.id}`;
        if (!usedTargets.has(key)) {
          usedTargets.add(key);
          return key;
        }
      } else {
        const key: MetricColumnRole = `actual:${metric.id}`;
        if (!usedTargets.has(key)) {
          usedTargets.add(key);
          return key;
        }
        if (metric.hasTarget) {
          const targetKey: MetricColumnRole = `target:${metric.id}`;
          if (!usedTargets.has(targetKey)) {
            usedTargets.add(targetKey);
            return targetKey;
          }
        }
      }
    }

    return "ignore";
  });
}

function autoDetectNpsColumns(headers: string[]) {
  const findCol = (
    pred: (norm: string) => boolean,
    fallback = -1,
    exclude: number[] = []
  ) => {
    const idx = headers.findIndex((h, i) => !exclude.includes(i) && pred(normalizeText(h)));
    return idx >= 0 ? idx : fallback;
  };

  const whoCol = findCol(
    (n) =>
      n.includes("працівник") ||
      n.includes("продавец") ||
      n.includes("піб") ||
      n.includes("магазин"),
    0
  );
  const totalChecksCol = findCol(
    (n) =>
      (n.includes("усього чек") ||
        n.includes("всього чек") ||
        n.includes("усі чек") ||
        n.includes("всі чек") ||
        n === "чеки" ||
        n === "чеків") &&
      !n.includes("пл") &&
      !n.includes("бонус") &&
      !n.includes("%") &&
      !n.includes("дол"),
    -1,
    [whoCol]
  );
  const loyaltyChecksCol = findCol(
    (n) =>
      (n.includes("чек") && (n.includes("пл") || n.includes("бонус") || n.includes("лоял"))) &&
      !n.includes("%") &&
      !n.includes("дол"),
    -1,
    [whoCol, totalChecksCol]
  );
  const promotersCol = findCol(
    (n) =>
      n.includes("9-10") ||
      n.includes("9–10") ||
      n.includes("10-9") ||
      n.includes("хорош") ||
      n.includes("промоут"),
    -1,
    [whoCol]
  );
  const passivesCol = findCol(
    (n) =>
      n.includes("7-8") ||
      n.includes("7–8") ||
      n.includes("8-7") ||
      n.includes("нейтрал") ||
      n.includes("пасив"),
    -1,
    [whoCol]
  );
  const detractorsCol = findCol(
    (n) =>
      n.includes("0-6") ||
      n.includes("0–6") ||
      n.includes("поган") ||
      n.includes("негатив") ||
      n.includes("детракт"),
    -1,
    [whoCol]
  );
  const npsPercentCol = findCol(
    (n) => n === "nps" || n.includes("nps %") || n.includes("nps%"),
    -1,
    [whoCol]
  );
  const loyaltyShareCol = findCol(
    (n) =>
      (n.includes("дол") || n.includes("частк") || n.includes("%")) &&
      (n.includes("пл") || n.includes("лоял") || n.includes("бонус")),
    -1,
    [whoCol, loyaltyChecksCol]
  );
  const responseShareCol = findCol(
    (n) =>
      (n.includes("дол") || n.includes("частк") || n.includes("%")) &&
      (n.includes("відгук") || n.includes("оцін")),
    -1,
    [whoCol]
  );
  const commentCol = findCol(
    (n) => n.includes("коментар") || n.includes("примітк"),
    -1,
    [whoCol]
  );

  return {
    whoCol,
    totalChecksCol,
    loyaltyChecksCol,
    promotersCol,
    passivesCol,
    detractorsCol,
    npsPercentCol,
    loyaltyShareCol,
    responseShareCol,
    commentCol,
  };
}

function autoDetectMotivationColumns(headers: string[]) {
  const findCol = (keywords: string[], fallback = -1) => {
    const idx = headers.findIndex((h) => {
      const norm = normalizeText(h);
      return keywords.some((kw) => norm.includes(kw));
    });
    return idx >= 0 ? idx : fallback;
  };

  return {
    whoCol: findCol(["працівник", "продавец", "піб", "магазин"], 0),
    titleCol: findCol(
      ["мотивац", "назва", "програм", "акц"],
      headers.length > 1 ? 1 : -1
    ),
    progressCol: findCol(
      ["прогрес", "виконання", "факт", "кільк"],
      headers.length > 2 ? 2 : -1
    ),
    rewardCol: findCol(
      ["результат", "бонус", "сума", "виплата", "винагород", "наразі"],
      headers.length > 3 ? 3 : -1
    ),
    statusCol: findCol(["статус", "стан"], -1),
    commentCol: findCol(["коментар", "примітк"], -1),
  };
}

export function ImportRatingsDialog({
  snapshot,
  storeName,
  metrics,
  storeEmployees,
  npsThresholds,
  allowStoreNpsEdit = true,
  onSuccess,
}: ImportRatingsDialogProps) {
  const activeMetrics = React.useMemo(
    () => metrics.filter((m) => m.isActive),
    [metrics]
  );

  const [open, setOpen] = React.useState(false);
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [sheets, setSheets] = React.useState<ParsedSheet[]>([]);
  const [selectedSheetIndex, setSelectedSheetIndex] = React.useState(0);
  const [importMode, setImportMode] = React.useState<ImportMode>("nps");

  const [metricColRoles, setMetricColRoles] = React.useState<
    MetricColumnRole[]
  >([]);
  const [npsCols, setNpsCols] = React.useState({
    whoCol: 0,
    totalChecksCol: -1,
    loyaltyChecksCol: -1,
    promotersCol: -1,
    passivesCol: -1,
    detractorsCol: -1,
    npsPercentCol: -1,
    loyaltyShareCol: -1,
    responseShareCol: -1,
    commentCol: -1,
  });
  const [motCols, setMotCols] = React.useState({
    whoCol: 0,
    titleCol: 1,
    progressCol: 2,
    rewardCol: 3,
    statusCol: -1,
    commentCol: -1,
  });

  const [rowTargets, setRowTargets] = React.useState<string[]>([]);
  const [replaceExisting, setReplaceExisting] = React.useState(false);

  const [isParsing, setIsParsing] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const currentSheet = sheets[selectedSheetIndex] ?? null;

  const applySheetDefaults = React.useCallback(
    (sheet: ParsedSheet, preferredMode?: ImportMode) => {
      const sheetNameNorm = normalizeText(sheet.name);
      const headerLine = sheet.headers.map(normalizeText).join(" ");

      const detectedMode: ImportMode =
        preferredMode ??
        (sheetNameNorm.includes("nps") ||
        headerLine.includes("nps") ||
        headerLine.includes("9-10") ||
        headerLine.includes("9–10") ||
        headerLine.includes("чеків")
          ? "nps"
          : sheetNameNorm.includes("мотивац") ||
              headerLine.includes("мотивац") ||
              headerLine.includes("бонус")
            ? "motivations"
            : "values");

      setImportMode(detectedMode);

      const detectedMetricRoles = autoDetectMetricColumns(
        sheet.headers,
        activeMetrics
      );
      setMetricColRoles(detectedMetricRoles);

      const detectedNps = autoDetectNpsColumns(sheet.headers);
      setNpsCols(detectedNps);

      const detectedMot = autoDetectMotivationColumns(sheet.headers);
      setMotCols(detectedMot);

      const whoIdx =
        detectedMode === "nps"
          ? Math.max(0, detectedNps.whoCol)
          : detectedMode === "motivations"
            ? Math.max(0, detectedMot.whoCol)
            : Math.max(
                0,
                detectedMetricRoles.findIndex((r) => r === "who")
              );

      setRowTargets(
        sheet.rows.map((row) =>
          autoMatchTarget(row[whoIdx] ?? "", storeName, storeEmployees)
        )
      );
    },
    [activeMetrics, storeEmployees, storeName]
  );

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setFileName(null);
      setSheets([]);
      setSelectedSheetIndex(0);
      setRowTargets([]);
      setReplaceExisting(false);
      setErrorMessage(null);
    }
  };

  const handleDownloadTemplate = async () => {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();

    // Аркуш 1: NPS і програма лояльності
    const npsHeaders = [
      "Працівник / Магазин",
      "Усього чеків",
      "Чеки з ПЛ",
      "Хороші (9-10)",
      "Нейтральні (7-8)",
      "Погані (0-6)",
      "NPS % (вручну)",
      "Доля ПЛ % (вручну)",
      "Доля відгуків % (вручну)",
      "Коментар",
    ];
    const npsRows: string[][] = [
      npsHeaders,
      ...(allowStoreNpsEdit
        ? [["Магазин (загалом)", "", "", "", "", "", "", "", "", ""]]
        : []),
      ...storeEmployees.map((emp) => [
        emp.displayName,
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
      ]),
    ];
    const npsSheet = XLSX.utils.aoa_to_sheet(npsRows);
    npsSheet["!cols"] = [
      { wch: 28 },
      { wch: 14 },
      { wch: 14 },
      { wch: 15 },
      { wch: 17 },
      { wch: 14 },
      { wch: 16 },
      { wch: 18 },
      { wch: 22 },
      { wch: 24 },
    ];
    XLSX.utils.book_append_sheet(wb, npsSheet, "NPS");

    // Аркуш 2: Інші показники (KPI)
    const kpiHeaders: string[] = ["Працівник / Магазин"];
    for (const metric of activeMetrics) {
      kpiHeaders.push(
        metric.hasTarget ? `${metric.name} (Факт)` : metric.name
      );
      if (metric.hasTarget) {
        kpiHeaders.push(`${metric.name} (План)`);
      }
    }

    const kpiRows: (string | number)[][] = [
      kpiHeaders,
      ["Магазин (загалом)", ...kpiHeaders.slice(1).map(() => "")],
      ...storeEmployees.map((emp) => [
        emp.displayName,
        ...kpiHeaders.slice(1).map(() => ""),
      ]),
    ];

    const kpiSheet = XLSX.utils.aoa_to_sheet(kpiRows);
    kpiSheet["!cols"] = kpiHeaders.map((_, idx) => ({
      wch: idx === 0 ? 28 : 18,
    }));
    XLSX.utils.book_append_sheet(wb, kpiSheet, "Показники");

    // Аркуш 3: Мотивації
    const motRows: string[][] = [
      [
        "Працівник / Магазин",
        "Назва мотивації",
        "Поточний прогрес",
        "Результат / Бонус",
        "Статус",
        "Коментар",
      ],
      [
        "Магазин (загалом)",
        "Приклад: Мотивація Galaxy",
        "18 з 20 шт.",
        "4 500 грн",
        "У процесі",
        "Ще 2 шт. до наступного рівня",
      ],
      ...storeEmployees.slice(0, 3).map((emp) => [
        emp.displayName,
        "",
        "",
        "",
        "У процесі",
        "",
      ]),
    ];
    const motSheet = XLSX.utils.aoa_to_sheet(motRows);
    motSheet["!cols"] = [
      { wch: 26 },
      { wch: 28 },
      { wch: 18 },
      { wch: 20 },
      { wch: 14 },
      { wch: 28 },
    ];
    XLSX.utils.book_append_sheet(wb, motSheet, "Мотивації");

    const safeName = storeName.replace(/[\\/:*?"<>|]+/g, "_");
    XLSX.writeFile(wb, `Шаблон_рейтинг_${safeName}_${snapshot.periodMonth}.xlsx`);
  };

  const handleFileSelected = async (file: File) => {
    setErrorMessage(null);
    setIsParsing(true);
    try {
      const XLSX = await import("xlsx");
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });

      const parsedSheets: ParsedSheet[] = [];
      for (const sheetName of workbook.SheetNames) {
        const ws = workbook.Sheets[sheetName];
        if (!ws) continue;
        const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
          header: 1,
          defval: "",
          raw: false,
        });
        const nonEmpty = aoa
          .map((r) =>
            Array.isArray(r) ? r.map((c) => String(c ?? "").trim()) : []
          )
          .filter((r) => r.some((cell) => cell.length > 0));

        if (nonEmpty.length < 2) continue;
        const maxCols = Math.max(...nonEmpty.map((r) => r.length));
        const headers = Array.from({ length: maxCols }, (_, idx) => {
          const val = nonEmpty[0][idx] ?? "";
          return val || `Колонка ${idx + 1}`;
        });
        const rows = nonEmpty
          .slice(1)
          .map((r) =>
            Array.from({ length: maxCols }, (_, idx) => r[idx] ?? "")
          );
        parsedSheets.push({ name: sheetName, headers, rows });
      }

      if (parsedSheets.length === 0) {
        setErrorMessage(
          "У файлі не знайдено заповнених таблиць (потрібен рядок заголовків і хоча б 1 рядок даних)."
        );
        return;
      }

      setFileName(file.name);
      setSheets(parsedSheets);
      setSelectedSheetIndex(0);
      applySheetDefaults(parsedSheets[0]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? `Не вдалося прочитати таблицю: ${err.message}`
          : "Не вдалося прочитати файл таблиці."
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleSheetChange = (nextIdxStr: string) => {
    const idx = Number(nextIdxStr);
    if (!Number.isFinite(idx) || !sheets[idx]) return;
    setSelectedSheetIndex(idx);
    applySheetDefaults(sheets[idx]);
  };

  const handleModeChange = (nextMode: ImportMode) => {
    setImportMode(nextMode);
    if (currentSheet) {
      const whoIdx =
        nextMode === "nps"
          ? Math.max(0, npsCols.whoCol)
          : nextMode === "motivations"
            ? Math.max(0, motCols.whoCol)
            : Math.max(
                0,
                metricColRoles.findIndex((r) => r === "who")
              );
      setRowTargets(
        currentSheet.rows.map((row) =>
          autoMatchTarget(row[whoIdx] ?? "", storeName, storeEmployees)
        )
      );
    }
  };

  // Підготовка фінального payload для прев'ю та збереження
  const preparedPayload = React.useMemo(() => {
    if (!currentSheet) {
      return {
        npsEntries: [] as NpsEntryInput[],
        values: [] as Array<{
          metricId: string;
          employeeId: string | null;
          actualValue: number;
          targetValue: number | null;
        }>,
        motivations: [] as ImportMotivationInput[],
      };
    }

    if (importMode === "nps") {
      const npsEntries: NpsEntryInput[] = [];
      currentSheet.rows.forEach((row, rIdx) => {
        const target = rowTargets[rIdx] ?? "skip";
        if (target === "skip") return;
        if (target === "store" && !allowStoreNpsEdit) return;
        const employeeId = target === "store" ? null : target;

        const entry: NpsEntryInput = {
          employeeId,
          totalChecks:
            npsCols.totalChecksCol >= 0
              ? parseTableInt(row[npsCols.totalChecksCol] ?? "")
              : null,
          loyaltyChecks:
            npsCols.loyaltyChecksCol >= 0
              ? parseTableInt(row[npsCols.loyaltyChecksCol] ?? "")
              : null,
          promotersCount:
            npsCols.promotersCol >= 0
              ? parseTableInt(row[npsCols.promotersCol] ?? "")
              : null,
          passivesCount:
            npsCols.passivesCol >= 0
              ? parseTableInt(row[npsCols.passivesCol] ?? "")
              : null,
          detractorsCount:
            npsCols.detractorsCol >= 0
              ? parseTableInt(row[npsCols.detractorsCol] ?? "")
              : null,
          npsPercent:
            npsCols.npsPercentCol >= 0
              ? parseTableNumber(row[npsCols.npsPercentCol] ?? "")
              : null,
          loyaltySharePercent:
            npsCols.loyaltyShareCol >= 0
              ? parseTableNumber(row[npsCols.loyaltyShareCol] ?? "")
              : null,
          responseSharePercent:
            npsCols.responseShareCol >= 0
              ? parseTableNumber(row[npsCols.responseShareCol] ?? "")
              : null,
          comment:
            npsCols.commentCol >= 0 ? (row[npsCols.commentCol] ?? "").trim() : "",
        };

        const computed = computeNpsMetrics(entry, npsThresholds);
        if (computed.hasAnyData) {
          npsEntries.push(entry);
        }
      });

      return { npsEntries, values: [], motivations: [] };
    }

    if (importMode === "values") {
      const values: Array<{
        metricId: string;
        employeeId: string | null;
        actualValue: number;
        targetValue: number | null;
      }> = [];

      currentSheet.rows.forEach((row, rIdx) => {
        const target = rowTargets[rIdx] ?? "skip";
        if (target === "skip") return;
        const employeeId = target === "store" ? null : target;

        const actualByMetric = new Map<string, number>();
        const targetByMetric = new Map<string, number>();

        metricColRoles.forEach((role, cIdx) => {
          if (role.startsWith("actual:")) {
            const metricId = role.slice("actual:".length);
            const num = parseTableNumber(row[cIdx] ?? "");
            if (num !== null) actualByMetric.set(metricId, num);
          } else if (role.startsWith("target:")) {
            const metricId = role.slice("target:".length);
            const num = parseTableNumber(row[cIdx] ?? "");
            if (num !== null) targetByMetric.set(metricId, num);
          }
        });

        for (const [metricId, actualValue] of actualByMetric.entries()) {
          values.push({
            metricId,
            employeeId,
            actualValue,
            targetValue: targetByMetric.get(metricId) ?? null,
          });
        }
      });

      return { npsEntries: [], values, motivations: [] };
    }

    const motivations: ImportMotivationInput[] = [];
    currentSheet.rows.forEach((row, rIdx) => {
      const target = rowTargets[rIdx] ?? "skip";
      if (target === "skip") return;
      const employeeId = target === "store" ? null : target;
      const title =
        motCols.titleCol >= 0 ? (row[motCols.titleCol] ?? "").trim() : "";
      if (!title) return;

      motivations.push({
        employeeId,
        title,
        progressText:
          motCols.progressCol >= 0
            ? (row[motCols.progressCol] ?? "").trim()
            : "",
        rewardText:
          motCols.rewardCol >= 0 ? (row[motCols.rewardCol] ?? "").trim() : "",
        status:
          motCols.statusCol >= 0
            ? parseMotivationStatus(row[motCols.statusCol] ?? "")
            : "in_progress",
        comment:
          motCols.commentCol >= 0 ? (row[motCols.commentCol] ?? "").trim() : "",
      });
    });

    return { npsEntries: [], values: [], motivations };
  }, [
    currentSheet,
    importMode,
    allowStoreNpsEdit,
    metricColRoles,
    npsCols,
    npsThresholds,
    motCols,
    rowTargets,
  ]);

  const metricColumnSelectOptions = React.useMemo(() => {
    const opts: Array<{ value: string; label: string }> = [
      { value: "ignore", label: "— Пропустити —" },
      { value: "who", label: "Працівник / Магазин" },
    ];
    for (const metric of activeMetrics) {
      opts.push({
        value: `actual:${metric.id}`,
        label: `${metric.name} (Факт)`,
      });
      if (metric.hasTarget) {
        opts.push({
          value: `target:${metric.id}`,
          label: `${metric.name} (План)`,
        });
      }
    }
    return opts;
  }, [activeMetrics]);

  const rowTargetSelectOptions = React.useMemo(
    () => [
      { value: "skip", label: "Пропустити рядок" },
      ...(importMode !== "nps" || allowStoreNpsEdit
        ? [{ value: "store", label: `Магазин (${storeName})` }]
        : []),
      ...storeEmployees.map((emp) => ({
        value: emp.id,
        label: emp.displayName,
      })),
    ],
    [importMode, allowStoreNpsEdit, storeEmployees, storeName]
  );

  const headerOptions = React.useMemo(() => {
    if (!currentSheet) return [];
    return [
      { value: "-1", label: "— Не використовувати —" },
      ...currentSheet.headers.map((h, idx) => ({
        value: String(idx),
        label: `${idx + 1}. ${h}`,
      })),
    ];
  }, [currentSheet]);

  const matchedRowsCount = rowTargets.filter((t) => t !== "skip").length;
  const readyItemsCount =
    importMode === "nps"
      ? preparedPayload.npsEntries.length
      : importMode === "values"
        ? preparedPayload.values.length
        : preparedPayload.motivations.length;

  const handleImportSubmit = async () => {
    if (readyItemsCount === 0 || isSubmitting) return;
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const res =
        importMode === "nps"
          ? await saveSnapshotNpsAction({
              snapshotId: snapshot.id,
              entries: preparedPayload.npsEntries,
              replaceExisting,
            })
          : await importRatingsFromTableAction({
              snapshotId: snapshot.id,
              replaceExistingValues:
                importMode === "values" ? replaceExisting : false,
              values: preparedPayload.values,
              replaceExistingMotivations:
                importMode === "motivations" ? replaceExisting : false,
              motivations: preparedPayload.motivations,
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

  const whoColIndex =
    importMode === "nps"
      ? npsCols.whoCol
      : importMode === "motivations"
        ? motCols.whoCol
        : metricColRoles.findIndex((r) => r === "who");

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="bg-card">
          <FileSpreadsheet className="h-3.5 w-3.5" />
          <span>Імпорт Excel</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-3.5 sm:px-6">
          <DialogTitle>Імпорт із таблиці — {snapshot.label}</DialogTitle>
          <DialogDescription>
            Завантажте файл Excel / CSV (.xlsx, .xls, .csv) або скачайте готовий
            шаблон для магазину «{storeName}» (аркуші NPS, Показники та
            Мотивації).
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {errorMessage ? (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">
                {errorMessage}
              </AlertDescription>
            </Alert>
          ) : null}

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
            className="hidden"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (picked) void handleFileSelected(picked);
              e.target.value = "";
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border bg-muted/20 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="default"
                disabled={isParsing}
                onClick={() => fileInputRef.current?.click()}
              >
                {isParsing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>
                  {fileName ? "Обрати інший файл" : "Обрати Excel / CSV"}
                </span>
              </Button>
              {fileName ? (
                <Badge variant="secondary" className="max-w-[260px] truncate">
                  {fileName}
                </Badge>
              ) : null}
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="bg-card"
              onClick={() => void handleDownloadTemplate()}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Завантажити шаблон .xlsx</span>
            </Button>
          </div>

          {currentSheet ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Аркуш таблиці</Label>
                  <AppSelect
                    ariaLabel="Аркуш Excel"
                    size="sm"
                    value={String(selectedSheetIndex)}
                    onValueChange={handleSheetChange}
                    className="w-full"
                    options={sheets.map((s, idx) => ({
                      value: String(idx),
                      label: s.name,
                      hint: `${s.rows.length} ряд.`,
                    }))}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Що імпортуємо з цього аркуша</Label>
                  <div className="grid grid-cols-3 gap-0.5 rounded-lg border border-border bg-muted/50 p-0.5">
                    <button
                      type="button"
                      onClick={() => handleModeChange("nps")}
                      className={cn(
                        "h-8 rounded-md px-2 text-xs font-medium transition-colors",
                        importMode === "nps"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      NPS і ПЛ
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeChange("values")}
                      className={cn(
                        "h-8 rounded-md px-2 text-xs font-medium transition-colors",
                        importMode === "values"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      KPI
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeChange("motivations")}
                      className={cn(
                        "h-8 rounded-md px-2 text-xs font-medium transition-colors",
                        importMode === "motivations"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Мотивації
                    </button>
                  </div>
                </div>
              </div>

              {/* Співставлення колонок */}
              {importMode === "nps" ? (
                <div className="space-y-2 rounded-xl border border-border bg-card p-3">
                  <p className="text-xs font-semibold text-foreground">
                    Співставлення колонок NPS і програми лояльності
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {(
                      [
                        ["whoCol", "Працівник / Магазин"],
                        ["totalChecksCol", "Усього чеків"],
                        ["loyaltyChecksCol", "Чеки з ПЛ (бонус. карта)"],
                        ["promotersCol", "Хороші оцінки (9–10)"],
                        ["passivesCol", "Нейтральні оцінки (7–8)"],
                        ["detractorsCol", "Погані оцінки (0–6)"],
                        ["npsPercentCol", "NPS % (якщо готовий)"],
                        ["loyaltyShareCol", "Доля ПЛ % (якщо готова)"],
                        ["responseShareCol", "Доля відгуків % (якщо готова)"],
                      ] as const
                    ).map(([field, fieldLabel]) => (
                      <div key={field} className="space-y-1">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {fieldLabel}
                        </span>
                        <AppSelect
                          ariaLabel={fieldLabel}
                          size="sm"
                          value={String(npsCols[field])}
                          onValueChange={(v) => {
                            const idx = Number(v);
                            setNpsCols((prev) => ({ ...prev, [field]: idx }));
                            if (field === "whoCol" && idx >= 0) {
                              setRowTargets(
                                currentSheet.rows.map((row) =>
                                  autoMatchTarget(
                                    row[idx] ?? "",
                                    storeName,
                                    storeEmployees
                                  )
                                )
                              );
                            }
                          }}
                          className="w-full"
                          options={headerOptions}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : importMode === "values" ? (
                <div className="space-y-2 rounded-xl border border-border bg-card p-3">
                  <p className="text-xs font-semibold text-foreground">
                    Співставлення колонок таблиці з показниками
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {currentSheet.headers.map((header, cIdx) => (
                      <div key={cIdx} className="space-y-1">
                        <span className="block truncate text-[11px] font-medium text-muted-foreground">
                          Колонка {cIdx + 1}: «{header}»
                        </span>
                        <AppSelect
                          ariaLabel={`Роль колонки ${header}`}
                          size="sm"
                          value={metricColRoles[cIdx] ?? "ignore"}
                          onValueChange={(val) => {
                            const nextRole = val as MetricColumnRole;
                            setMetricColRoles((prev) =>
                              prev.map((r, i) => (i === cIdx ? nextRole : r))
                            );
                            if (nextRole === "who") {
                              setRowTargets(
                                currentSheet.rows.map((row) =>
                                  autoMatchTarget(
                                    row[cIdx] ?? "",
                                    storeName,
                                    storeEmployees
                                  )
                                )
                              );
                            }
                          }}
                          className="w-full"
                          options={metricColumnSelectOptions}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-border bg-card p-3">
                  <p className="text-xs font-semibold text-foreground">
                    Співставлення колонок мотивацій
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {(
                      [
                        ["whoCol", "Працівник / Магазин"],
                        ["titleCol", "Назва мотивації *"],
                        ["progressCol", "Поточний прогрес"],
                        ["rewardCol", "Результат / Бонус"],
                        ["statusCol", "Статус"],
                        ["commentCol", "Коментар"],
                      ] as const
                    ).map(([field, fieldLabel]) => (
                      <div key={field} className="space-y-1">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {fieldLabel}
                        </span>
                        <AppSelect
                          ariaLabel={fieldLabel}
                          size="sm"
                          value={String(motCols[field])}
                          onValueChange={(v) => {
                            const idx = Number(v);
                            setMotCols((prev) => ({ ...prev, [field]: idx }));
                            if (field === "whoCol" && idx >= 0) {
                              setRowTargets(
                                currentSheet.rows.map((row) =>
                                  autoMatchTarget(
                                    row[idx] ?? "",
                                    storeName,
                                    storeEmployees
                                  )
                                )
                              );
                            }
                          }}
                          className="w-full"
                          options={headerOptions}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Прев'ю рядків */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-foreground">
                    Перевірка рядків ({matchedRowsCount} з{" "}
                    {currentSheet.rows.length} прив&apos;язано)
                  </span>
                  <span className="text-muted-foreground">
                    Готово до запису:{" "}
                    <strong className="text-foreground">
                      {readyItemsCount}
                    </strong>
                  </span>
                </div>

                <div className="max-h-64 overflow-auto rounded-lg border border-border">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="sticky top-0 z-10 border-b border-border bg-muted/90 font-semibold text-muted-foreground">
                        <th className="border-r border-border/70 px-2.5 py-2">
                          Значення в таблиці
                        </th>
                        <th className="w-56 border-r border-border/70 px-2.5 py-2">
                          Прив&apos;язка в системі
                        </th>
                        <th className="px-2.5 py-2">Розпізнані дані</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/80">
                      {currentSheet.rows.map((row, rIdx) => {
                        const target = rowTargets[rIdx] ?? "skip";
                        const rawWho =
                          whoColIndex >= 0
                            ? (row[whoColIndex] ?? "—")
                            : `Рядок ${rIdx + 1}`;
                        const isMatched = target !== "skip";

                        let previewSummary = "";
                        if (importMode === "nps") {
                          const calc = computeNpsMetrics(
                            {
                              totalChecks:
                                npsCols.totalChecksCol >= 0
                                  ? parseTableInt(
                                      row[npsCols.totalChecksCol] ?? ""
                                    )
                                  : null,
                              loyaltyChecks:
                                npsCols.loyaltyChecksCol >= 0
                                  ? parseTableInt(
                                      row[npsCols.loyaltyChecksCol] ?? ""
                                    )
                                  : null,
                              promotersCount:
                                npsCols.promotersCol >= 0
                                  ? parseTableInt(
                                      row[npsCols.promotersCol] ?? ""
                                    )
                                  : null,
                              passivesCount:
                                npsCols.passivesCol >= 0
                                  ? parseTableInt(
                                      row[npsCols.passivesCol] ?? ""
                                    )
                                  : null,
                              detractorsCount:
                                npsCols.detractorsCol >= 0
                                  ? parseTableInt(
                                      row[npsCols.detractorsCol] ?? ""
                                    )
                                  : null,
                              npsPercent:
                                npsCols.npsPercentCol >= 0
                                  ? parseTableNumber(
                                      row[npsCols.npsPercentCol] ?? ""
                                    )
                                  : null,
                              loyaltySharePercent:
                                npsCols.loyaltyShareCol >= 0
                                  ? parseTableNumber(
                                      row[npsCols.loyaltyShareCol] ?? ""
                                    )
                                  : null,
                              responseSharePercent:
                                npsCols.responseShareCol >= 0
                                  ? parseTableNumber(
                                      row[npsCols.responseShareCol] ?? ""
                                    )
                                  : null,
                            },
                            npsThresholds
                          );
                          const parts: string[] = [];
                          if (calc.effectiveNpsPercent !== null) {
                            parts.push(
                              `NPS: ${formatRatingValue(calc.effectiveNpsPercent, "%")}`
                            );
                          }
                          if (calc.effectiveLoyaltySharePercent !== null) {
                            parts.push(
                              `ПЛ: ${formatRatingValue(calc.effectiveLoyaltySharePercent, "%")}`
                            );
                          }
                          if (calc.effectiveResponseSharePercent !== null) {
                            parts.push(
                              `Відг.: ${formatRatingValue(calc.effectiveResponseSharePercent, "%")}`
                            );
                          }
                          previewSummary = parts.join(" · ") || "Немає даних";
                        } else if (importMode === "values") {
                          const parts: string[] = [];
                          metricColRoles.forEach((role, cIdx) => {
                            if (role.startsWith("actual:")) {
                              const metricId = role.slice("actual:".length);
                              const metric = activeMetrics.find(
                                (m) => m.id === metricId
                              );
                              const val = parseTableNumber(row[cIdx] ?? "");
                              if (metric && val !== null) {
                                parts.push(
                                  `${metric.name}: ${formatRatingValue(val, metric.unit)}`
                                );
                              }
                            }
                          });
                          previewSummary = parts.join(" · ") || "Немає чисел";
                        } else {
                          const t =
                            motCols.titleCol >= 0
                              ? (row[motCols.titleCol] ?? "").trim()
                              : "";
                          const p =
                            motCols.progressCol >= 0
                              ? (row[motCols.progressCol] ?? "").trim()
                              : "";
                          const rew =
                            motCols.rewardCol >= 0
                              ? (row[motCols.rewardCol] ?? "").trim()
                              : "";
                          previewSummary =
                            [t, p, rew].filter(Boolean).join(" · ") ||
                            "Порожньо";
                        }

                        return (
                          <tr
                            key={rIdx}
                            className={cn(
                              !isMatched && "bg-muted/20 opacity-70"
                            )}
                          >
                            <td className="border-r border-border/70 px-2.5 py-1.5 font-medium">
                              <div className="flex items-center gap-1.5">
                                {isMatched ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                                )}
                                <span className="truncate">{rawWho}</span>
                              </div>
                            </td>
                            <td className="border-r border-border/70 px-2 py-1">
                              <AppSelect
                                ariaLabel={`Прив'язка для ${rawWho}`}
                                size="sm"
                                value={target}
                                onValueChange={(nextTarget) =>
                                  setRowTargets((prev) =>
                                    prev.map((item, i) =>
                                      i === rIdx ? nextTarget : item
                                    )
                                  )
                                }
                                className="w-full"
                                options={rowTargetSelectOptions}
                              />
                            </td>
                            <td className="max-w-xs truncate px-2.5 py-1.5 text-muted-foreground">
                              {previewSummary}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <label className="inline-flex cursor-pointer select-none items-center gap-2 pt-1 text-xs text-muted-foreground hover:text-foreground">
                  <input
                    type="checkbox"
                    checked={replaceExisting}
                    onChange={(e) => setReplaceExisting(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-input accent-primary"
                  />
                  <span>
                    Очистити попередні{" "}
                    {importMode === "nps"
                      ? "дані NPS"
                      : importMode === "values"
                        ? "показники"
                        : "мотивації"}{" "}
                    у цьому зрізі перед імпортом
                  </span>
                </label>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-border bg-muted/15 p-6 text-center text-xs text-muted-foreground">
              Оберіть таблицю Excel / CSV вище — система автоматично розпізнає
              колонки NPS, KPI або мотивацій та ПІБ працівників магазину.
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t border-border bg-muted/20 px-4 py-3 sm:px-6">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => setOpen(false)}
          >
            Скасувати
          </Button>
          <Button
            type="button"
            disabled={isSubmitting || readyItemsCount === 0}
            onClick={() => void handleImportSubmit()}
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : null}
            <span>Імпортувати ({readyItemsCount})</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
