"use client";

import * as React from "react";
import { Calculator, Loader2, Pencil, Store, Users } from "lucide-react";
import {
  computeNpsMetrics,
  formatRatingValue,
  type NpsThresholds,
  type RatingEmployeeRef,
  type RatingNpsEntry,
  type RatingSnapshot,
} from "@ses-helper/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { cn } from "@/lib/utils";
import {
  saveSnapshotNpsAction,
  type NpsEntryInput,
  type RatingsActionState,
} from "./actions";

interface EditNpsDialogProps {
  snapshot: RatingSnapshot;
  storeName: string;
  storeEmployees: RatingEmployeeRef[];
  currentNpsEntries: RatingNpsEntry[];
  thresholds: NpsThresholds;
  initialTab?: "store" | "employees";
  /** Якщо false (роль store) — доступне редагування NPS лише по працівниках. */
  allowStoreEdit?: boolean;
  trigger?: React.ReactNode;
  onSuccess: (state: RatingsActionState) => void;
}

interface NpsDraftRow {
  totalChecks: string;
  loyaltyChecks: string;
  promotersCount: string;
  passivesCount: string;
  detractorsCount: string;
  npsPercent: string;
  loyaltySharePercent: string;
  responseSharePercent: string;
  comment: string;
}

const EMPTY_DRAFT: NpsDraftRow = {
  totalChecks: "",
  loyaltyChecks: "",
  promotersCount: "",
  passivesCount: "",
  detractorsCount: "",
  npsPercent: "",
  loyaltySharePercent: "",
  responseSharePercent: "",
  comment: "",
};

function parseOptInt(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : null;
}

function parseOptFloat(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, "").replace(",", ".");
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function draftToComputed(draft: NpsDraftRow, thresholds: NpsThresholds) {
  return computeNpsMetrics(
    {
      totalChecks: parseOptInt(draft.totalChecks),
      loyaltyChecks: parseOptInt(draft.loyaltyChecks),
      promotersCount: parseOptInt(draft.promotersCount),
      passivesCount: parseOptInt(draft.passivesCount),
      detractorsCount: parseOptInt(draft.detractorsCount),
      npsPercent: parseOptFloat(draft.npsPercent),
      loyaltySharePercent: parseOptFloat(draft.loyaltySharePercent),
      responseSharePercent: parseOptFloat(draft.responseSharePercent),
    },
    thresholds
  );
}

export function EditNpsDialog({
  snapshot,
  storeName,
  storeEmployees,
  currentNpsEntries,
  thresholds,
  initialTab = "store",
  allowStoreEdit = true,
  trigger,
  onSuccess,
}: EditNpsDialogProps) {
  const [open, setOpen] = React.useState(false);
  const effectiveInitialTab = allowStoreEdit ? initialTab : "employees";
  const [tab, setTab] = React.useState<"store" | "employees">(
    effectiveInitialTab
  );
  const [drafts, setDrafts] = React.useState<Record<string, NpsDraftRow>>({});
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const initDrafts = React.useCallback(() => {
    const map: Record<string, NpsDraftRow> = {};
    for (const entry of currentNpsEntries) {
      const key = entry.employeeId ?? "store";
      map[key] = {
        totalChecks: entry.totalChecks !== null ? String(entry.totalChecks) : "",
        loyaltyChecks:
          entry.loyaltyChecks !== null ? String(entry.loyaltyChecks) : "",
        promotersCount:
          entry.promotersCount !== null ? String(entry.promotersCount) : "",
        passivesCount:
          entry.passivesCount !== null ? String(entry.passivesCount) : "",
        detractorsCount:
          entry.detractorsCount !== null ? String(entry.detractorsCount) : "",
        npsPercent: entry.npsPercent !== null ? String(entry.npsPercent) : "",
        loyaltySharePercent:
          entry.loyaltySharePercent !== null
            ? String(entry.loyaltySharePercent)
            : "",
        responseSharePercent:
          entry.responseSharePercent !== null
            ? String(entry.responseSharePercent)
            : "",
        comment: entry.comment,
      };
    }
    setDrafts(map);
    setTab(effectiveInitialTab);
    setErrorMessage(null);
  }, [currentNpsEntries, effectiveInitialTab]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      initDrafts();
    }
  };

  const getRow = (key: string): NpsDraftRow => drafts[key] ?? EMPTY_DRAFT;

  const updateRow = (key: string, patch: Partial<NpsDraftRow>) => {
    setDrafts((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] ?? EMPTY_DRAFT),
        ...patch,
      },
    }));
  };

  const handleSumEmployeesToStore = () => {
    let totalChecks = 0;
    let loyaltyChecks = 0;
    let promoters = 0;
    let passives = 0;
    let detractors = 0;
    let hasChecks = false;
    let hasLoyalty = false;
    let hasRatings = false;

    for (const emp of storeEmployees) {
      const r = getRow(emp.id);
      const tc = parseOptInt(r.totalChecks);
      const lc = parseOptInt(r.loyaltyChecks);
      const p = parseOptInt(r.promotersCount);
      const pa = parseOptInt(r.passivesCount);
      const d = parseOptInt(r.detractorsCount);

      if (tc !== null) {
        totalChecks += tc;
        hasChecks = true;
      }
      if (lc !== null) {
        loyaltyChecks += lc;
        hasLoyalty = true;
      }
      if (p !== null || pa !== null || d !== null) {
        promoters += p ?? 0;
        passives += pa ?? 0;
        detractors += d ?? 0;
        hasRatings = true;
      }
    }

    updateRow("store", {
      totalChecks: hasChecks ? String(totalChecks) : "",
      loyaltyChecks: hasLoyalty ? String(loyaltyChecks) : "",
      promotersCount: hasRatings ? String(promoters) : "",
      passivesCount: hasRatings ? String(passives) : "",
      detractorsCount: hasRatings ? String(detractors) : "",
      npsPercent: "",
      loyaltySharePercent: "",
      responseSharePercent: "",
    });
  };

  const handleSave = async () => {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const keysToSave = allowStoreEdit
        ? ["store", ...storeEmployees.map((e) => e.id)]
        : storeEmployees.map((e) => e.id);
      const entries: NpsEntryInput[] = keysToSave.map((key) => {
        const r = getRow(key);
        return {
          employeeId: key === "store" ? null : key,
          totalChecks: parseOptInt(r.totalChecks),
          loyaltyChecks: parseOptInt(r.loyaltyChecks),
          promotersCount: parseOptInt(r.promotersCount),
          passivesCount: parseOptInt(r.passivesCount),
          detractorsCount: parseOptInt(r.detractorsCount),
          npsPercent: parseOptFloat(r.npsPercent),
          loyaltySharePercent: parseOptFloat(r.loyaltySharePercent),
          responseSharePercent: parseOptFloat(r.responseSharePercent),
          comment: r.comment,
        };
      });

      const res = await saveSnapshotNpsAction({
        snapshotId: snapshot.id,
        entries,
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

  const storeDraft = getRow("store");
  const storePreview = draftToComputed(storeDraft, thresholds);

  const toneClass = (pass: boolean | null) =>
    pass === null
      ? "border-border bg-muted/30 text-muted-foreground"
      : pass
        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
        : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" size="sm" variant="outline" className="bg-card">
            <Pencil className="h-3.5 w-3.5" />
            <span>Внести NPS</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-3.5 sm:px-6">
          <DialogTitle>
            {allowStoreEdit
              ? `NPS та програма лояльності — ${snapshot.label}`
              : `NPS працівників — ${snapshot.label}`}
          </DialogTitle>
          <DialogDescription>
            {allowStoreEdit
              ? "Введіть чеки та оцінки (9–10, 7–8, 0–6) — відсотки порахуються автоматично. Або впишіть будь-який відсоток вручну, щоб перевизначити формулу."
              : "Офіційний NPS самого магазину завантажує адміністратор. Тут ви можете вносити й оновлювати особистий NPS працівників вашого магазину."}
          </DialogDescription>
        </DialogHeader>

        {allowStoreEdit ? (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/20 px-4 py-2.5 sm:px-6">
            <div
              role="tablist"
              className="grid max-w-sm grid-cols-2 gap-0.5 rounded-lg border border-border bg-muted/50 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "store"}
                onClick={() => setTab("store")}
                className={cn(
                  "inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                  tab === "store"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Store className="h-3.5 w-3.5" />
                <span>Магазин ({storeName})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "employees"}
                onClick={() => setTab("employees")}
                className={cn(
                  "inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                  tab === "employees"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Працівники ({storeEmployees.length})</span>
              </button>
            </div>

            {tab === "store" && storeEmployees.length > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 bg-card text-xs"
                onClick={handleSumEmployeesToStore}
                title="Підсумувати чеки та оцінки всіх працівників магазину"
              >
                <Calculator className="h-3.5 w-3.5" />
                <span>Підсумувати з працівників</span>
              </Button>
            ) : null}
          </div>
        ) : null}

        <div className="min-h-0 flex-1 overflow-auto px-4 py-4 sm:px-6">
          {errorMessage ? (
            <Alert variant="destructive" className="mb-3">
              <AlertDescription className="text-xs">
                {errorMessage}
              </AlertDescription>
            </Alert>
          ) : null}

          {tab === "store" ? (
            <div className="space-y-4">
              {/* Живий попередній підрахунок із 2-колірним порогом */}
              <div className="grid gap-2.5 sm:grid-cols-3">
                <div
                  className={cn(
                    "rounded-xl border px-3 py-2.5",
                    toneClass(storePreview.npsPass)
                  )}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span>NPS (поріг ≥ {thresholds.minNpsPercent}%)</span>
                    {storePreview.isNpsManual ? <span>вручну</span> : null}
                  </div>
                  <div className="mt-1 text-xl font-bold tabular-nums">
                    {formatRatingValue(storePreview.effectiveNpsPercent, "%")}
                  </div>
                </div>

                <div
                  className={cn(
                    "rounded-xl border px-3 py-2.5",
                    toneClass(storePreview.loyaltyPass)
                  )}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span>
                      Доля ПЛ (поріг ≥ {thresholds.minLoyaltySharePercent}%)
                    </span>
                    {storePreview.isLoyaltyShareManual ? (
                      <span>вручну</span>
                    ) : null}
                  </div>
                  <div className="mt-1 text-xl font-bold tabular-nums">
                    {formatRatingValue(
                      storePreview.effectiveLoyaltySharePercent,
                      "%"
                    )}
                  </div>
                </div>

                <div
                  className={cn(
                    "rounded-xl border px-3 py-2.5",
                    toneClass(storePreview.responsePass)
                  )}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span>
                      Доля відгуків (поріг ≥ {thresholds.minResponseSharePercent}
                      %)
                    </span>
                    {storePreview.isResponseShareManual ? (
                      <span>вручну</span>
                    ) : null}
                  </div>
                  <div className="mt-1 text-xl font-bold tabular-nums">
                    {formatRatingValue(
                      storePreview.effectiveResponseSharePercent,
                      "%"
                    )}
                  </div>
                </div>
              </div>

              {/* Чеки та оцінки */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-1.5">
                  <Label htmlFor="store-total-checks">Усього чеків</Label>
                  <Input
                    id="store-total-checks"
                    inputMode="numeric"
                    value={storeDraft.totalChecks}
                    onChange={(e) =>
                      updateRow("store", { totalChecks: e.target.value })
                    }
                    placeholder="0"
                    className="tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="store-loyalty-checks">Чеки з ПЛ</Label>
                  <Input
                    id="store-loyalty-checks"
                    inputMode="numeric"
                    value={storeDraft.loyaltyChecks}
                    onChange={(e) =>
                      updateRow("store", { loyaltyChecks: e.target.value })
                    }
                    placeholder="0"
                    className="tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="store-promoters"
                    className="text-emerald-700 dark:text-emerald-400"
                  >
                    Хороші (9–10)
                  </Label>
                  <Input
                    id="store-promoters"
                    inputMode="numeric"
                    value={storeDraft.promotersCount}
                    onChange={(e) =>
                      updateRow("store", { promotersCount: e.target.value })
                    }
                    placeholder="0"
                    className="tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="store-passives">Нейтральні (7–8)</Label>
                  <Input
                    id="store-passives"
                    inputMode="numeric"
                    value={storeDraft.passivesCount}
                    onChange={(e) =>
                      updateRow("store", { passivesCount: e.target.value })
                    }
                    placeholder="0"
                    className="tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="store-detractors"
                    className="text-rose-700 dark:text-rose-400"
                  >
                    Погані (0–6)
                  </Label>
                  <Input
                    id="store-detractors"
                    inputMode="numeric"
                    value={storeDraft.detractorsCount}
                    onChange={(e) =>
                      updateRow("store", { detractorsCount: e.target.value })
                    }
                    placeholder="0"
                    className="tabular-nums"
                  />
                </div>
              </div>

              {/* Опціональне ручне введення відсотків */}
              <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-3">
                <p className="text-xs font-medium text-foreground">
                  Ручне введення відсотків{" "}
                  <span className="font-normal text-muted-foreground">
                    (залиште порожнім для авторозрахунку за формулою)
                  </span>
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor="store-manual-nps" className="text-xs">
                      NPS % (вручну)
                    </Label>
                    <Input
                      id="store-manual-nps"
                      inputMode="decimal"
                      value={storeDraft.npsPercent}
                      onChange={(e) =>
                        updateRow("store", { npsPercent: e.target.value })
                      }
                      placeholder={
                        storePreview.autoNpsPercent !== null
                          ? `Авто: ${formatRatingValue(storePreview.autoNpsPercent, "%")}`
                          : "Авто"
                      }
                      className="h-8 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="store-manual-loyalty" className="text-xs">
                      Доля ПЛ % (вручну)
                    </Label>
                    <Input
                      id="store-manual-loyalty"
                      inputMode="decimal"
                      value={storeDraft.loyaltySharePercent}
                      onChange={(e) =>
                        updateRow("store", {
                          loyaltySharePercent: e.target.value,
                        })
                      }
                      placeholder={
                        storePreview.autoLoyaltySharePercent !== null
                          ? `Авто: ${formatRatingValue(storePreview.autoLoyaltySharePercent, "%")}`
                          : "Авто"
                      }
                      className="h-8 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="store-manual-response" className="text-xs">
                      Доля відгуків % (вручну)
                    </Label>
                    <Input
                      id="store-manual-response"
                      inputMode="decimal"
                      value={storeDraft.responseSharePercent}
                      onChange={(e) =>
                        updateRow("store", {
                          responseSharePercent: e.target.value,
                        })
                      }
                      placeholder={
                        storePreview.autoResponseSharePercent !== null
                          ? `Авто: ${formatRatingValue(storePreview.autoResponseSharePercent, "%")}`
                          : "Авто"
                      }
                      className="h-8 text-sm tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="store-nps-comment">
                  Коментар{" "}
                  <span className="font-normal text-muted-foreground">
                    (необов&apos;язково)
                  </span>
                </Label>
                <Input
                  id="store-nps-comment"
                  value={storeDraft.comment}
                  onChange={(e) =>
                    updateRow("store", { comment: e.target.value })
                  }
                  placeholder="Наприклад: 1 негативний відгук через чергу на касі"
                />
              </div>
            </div>
          ) : storeEmployees.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              За цим магазином ще не закріплено працівників.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/60 font-semibold text-muted-foreground">
                    <th className="sticky left-0 z-10 min-w-[160px] border-r border-border/70 bg-muted/95 px-2.5 py-2">
                      Працівник
                    </th>
                    <th className="w-20 border-r border-border/70 px-2 py-2 text-center">
                      Усі чеки
                    </th>
                    <th className="w-20 border-r border-border/70 px-2 py-2 text-center">
                      Чеки ПЛ
                    </th>
                    <th className="w-20 border-r border-border/70 px-2 py-2 text-center text-emerald-700 dark:text-emerald-400">
                      9–10
                    </th>
                    <th className="w-20 border-r border-border/70 px-2 py-2 text-center">
                      7–8
                    </th>
                    <th className="w-20 border-r border-border/70 px-2 py-2 text-center text-rose-700 dark:text-rose-400">
                      0–6
                    </th>
                    <th className="w-24 border-r border-border/70 px-2 py-2 text-center">
                      NPS %
                    </th>
                    <th className="w-24 border-r border-border/70 px-2 py-2 text-center">
                      Доля ПЛ %
                    </th>
                    <th className="w-24 px-2 py-2 text-center">Відгуки %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80">
                  {storeEmployees.map((emp) => {
                    const row = getRow(emp.id);
                    const calc = draftToComputed(row, thresholds);

                    return (
                      <tr key={emp.id}>
                        <td className="sticky left-0 z-10 border-r border-border/70 bg-card px-2.5 py-1.5">
                          <div className="font-medium text-foreground">
                            {emp.displayName}
                          </div>
                          {emp.positionName ? (
                            <div className="text-[10px] text-muted-foreground">
                              {emp.positionName}
                            </div>
                          ) : null}
                        </td>
                        <td className="border-r border-border/70 px-1.5 py-1.5">
                          <Input
                            inputMode="numeric"
                            value={row.totalChecks}
                            onChange={(e) =>
                              updateRow(emp.id, { totalChecks: e.target.value })
                            }
                            placeholder="—"
                            className="h-7 px-1.5 text-center text-xs tabular-nums"
                          />
                        </td>
                        <td className="border-r border-border/70 px-1.5 py-1.5">
                          <Input
                            inputMode="numeric"
                            value={row.loyaltyChecks}
                            onChange={(e) =>
                              updateRow(emp.id, {
                                loyaltyChecks: e.target.value,
                              })
                            }
                            placeholder="—"
                            className="h-7 px-1.5 text-center text-xs tabular-nums"
                          />
                        </td>
                        <td className="border-r border-border/70 px-1.5 py-1.5">
                          <Input
                            inputMode="numeric"
                            value={row.promotersCount}
                            onChange={(e) =>
                              updateRow(emp.id, {
                                promotersCount: e.target.value,
                              })
                            }
                            placeholder="—"
                            className="h-7 px-1.5 text-center text-xs tabular-nums"
                          />
                        </td>
                        <td className="border-r border-border/70 px-1.5 py-1.5">
                          <Input
                            inputMode="numeric"
                            value={row.passivesCount}
                            onChange={(e) =>
                              updateRow(emp.id, {
                                passivesCount: e.target.value,
                              })
                            }
                            placeholder="—"
                            className="h-7 px-1.5 text-center text-xs tabular-nums"
                          />
                        </td>
                        <td className="border-r border-border/70 px-1.5 py-1.5">
                          <Input
                            inputMode="numeric"
                            value={row.detractorsCount}
                            onChange={(e) =>
                              updateRow(emp.id, {
                                detractorsCount: e.target.value,
                              })
                            }
                            placeholder="—"
                            className="h-7 px-1.5 text-center text-xs tabular-nums"
                          />
                        </td>
                        <td className="border-r border-border/70 px-1.5 py-1.5">
                          <Input
                            inputMode="decimal"
                            value={row.npsPercent}
                            onChange={(e) =>
                              updateRow(emp.id, { npsPercent: e.target.value })
                            }
                            placeholder={
                              calc.autoNpsPercent !== null
                                ? `${calc.autoNpsPercent}%`
                                : "Авто"
                            }
                            className={cn(
                              "h-7 px-1.5 text-center text-xs font-medium tabular-nums",
                              calc.npsPass === true &&
                                "border-emerald-500/40 text-emerald-700 dark:text-emerald-300",
                              calc.npsPass === false &&
                                "border-rose-500/40 text-rose-700 dark:text-rose-300"
                            )}
                          />
                        </td>
                        <td className="border-r border-border/70 px-1.5 py-1.5">
                          <Input
                            inputMode="decimal"
                            value={row.loyaltySharePercent}
                            onChange={(e) =>
                              updateRow(emp.id, {
                                loyaltySharePercent: e.target.value,
                              })
                            }
                            placeholder={
                              calc.autoLoyaltySharePercent !== null
                                ? `${calc.autoLoyaltySharePercent}%`
                                : "Авто"
                            }
                            className={cn(
                              "h-7 px-1.5 text-center text-xs font-medium tabular-nums",
                              calc.loyaltyPass === true &&
                                "border-emerald-500/40 text-emerald-700 dark:text-emerald-300",
                              calc.loyaltyPass === false &&
                                "border-rose-500/40 text-rose-700 dark:text-rose-300"
                            )}
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <Input
                            inputMode="decimal"
                            value={row.responseSharePercent}
                            onChange={(e) =>
                              updateRow(emp.id, {
                                responseSharePercent: e.target.value,
                              })
                            }
                            placeholder={
                              calc.autoResponseSharePercent !== null
                                ? `${calc.autoResponseSharePercent}%`
                                : "Авто"
                            }
                            className={cn(
                              "h-7 px-1.5 text-center text-xs font-medium tabular-nums",
                              calc.responsePass === true &&
                                "border-emerald-500/40 text-emerald-700 dark:text-emerald-300",
                              calc.responsePass === false &&
                                "border-rose-500/40 text-rose-700 dark:text-rose-300"
                            )}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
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
            disabled={isSubmitting}
            onClick={() => void handleSave()}
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : null}
            <span>Зберегти NPS</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
