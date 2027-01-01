"use client";

import * as React from "react";
import {
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  EyeOff,
  Loader2,
  Search,
  Target,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import {
  MOTIVATION_AUDIENCE_LABELS,
  MOTIVATION_AUDIENCE_SHORT_LABELS,
  computeMotivationPrizeHint,
  type MotivationAudience,
  type RatingEmployeeRef,
  type RatingMotivationBoard,
  type RatingMotivationEntry,
  type RatingStoreRef,
} from "@ses-helper/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  deleteMotivationBoardAction,
  type RatingsActionState,
} from "./actions";
import { ManageMotivationBoardDialog } from "./manage-motivation-board-dialog";

type AdminRowFilter = "all" | "connected" | "winners";
type AdminAudienceFilter = "all" | MotivationAudience;

function AudienceIcon({
  audience,
  className = "h-3.5 w-3.5 shrink-0",
}: {
  audience: MotivationAudience;
  className?: string;
}) {
  if (audience === "employee") return <Users className={className} />;
  if (audience === "dm") return <Briefcase className={className} />;
  return <Building2 className={className} />;
}

function PrizeHintPill({
  board,
  entry,
}: {
  board: RatingMotivationBoard;
  entry: RatingMotivationEntry;
}) {
  const hint = computeMotivationPrizeHint(board, entry);
  if (!hint.text) return null;

  if (hint.status === "winner") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
        <Trophy className="h-3 w-3 shrink-0" />
        <span>{hint.text}</span>
      </span>
    );
  }

  if (hint.status === "chasing") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
        <Target className="h-3 w-3 shrink-0" />
        <span>{hint.text}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/60 px-2 py-0.5 text-[11px] text-muted-foreground">
      <span>{hint.text}</span>
    </span>
  );
}

/* ============================================================================
 * 1. Адмін-таблиця мережевих додаткових мотивацій («Огляд мережі»)
 * ============================================================================ */

interface NetworkMotivationsAdminBoardProps {
  boards: RatingMotivationBoard[];
  entriesByBoardId: Map<string, RatingMotivationEntry[]>;
  periodMonth: string;
  snapshotDate: string;
  snapshotLabel: string;
  isMonthlySummary: boolean;
  stores: RatingStoreRef[];
  employees: RatingEmployeeRef[];
  storeReportAliases?: Record<string, string>;
  readOnly?: boolean;
  onFeedback?: (state: RatingsActionState) => void;
}

export function NetworkMotivationsAdminBoard({
  boards,
  entriesByBoardId,
  periodMonth,
  snapshotDate,
  snapshotLabel,
  isMonthlySummary,
  stores,
  employees,
  storeReportAliases = {},
  readOnly = false,
  onFeedback,
}: NetworkMotivationsAdminBoardProps) {
  const [audienceFilter, setAudienceFilter] =
    React.useState<AdminAudienceFilter>("all");
  const [selectedBoardId, setSelectedBoardId] = React.useState<string>("");
  const [rowFilter, setRowFilter] = React.useState<AdminRowFilter>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [deletingBoardId, setDeletingBoardId] = React.useState<string | null>(
    null
  );

  const audienceCounts = React.useMemo(() => {
    const counts: Record<MotivationAudience, number> = {
      employee: 0,
      dm: 0,
      store: 0,
    };
    for (const b of boards) {
      counts[b.audience] += 1;
    }
    return counts;
  }, [boards]);

  const distinctAudiencesCount = (
    ["employee", "dm", "store"] as const
  ).filter((a) => audienceCounts[a] > 0).length;

  const visibleBoards = React.useMemo(
    () =>
      audienceFilter === "all"
        ? boards
        : boards.filter((b) => b.audience === audienceFilter),
    [boards, audienceFilter]
  );

  const activeBoard = React.useMemo(
    () =>
      visibleBoards.find((b) => b.id === selectedBoardId) ??
      visibleBoards[0] ??
      null,
    [visibleBoards, selectedBoardId]
  );

  const activeEntries = React.useMemo(
    () => (activeBoard ? (entriesByBoardId.get(activeBoard.id) ?? []) : []),
    [activeBoard, entriesByBoardId]
  );

  const storeById = React.useMemo(
    () => new Map(stores.map((s) => [s.id, s])),
    [stores]
  );

  const filteredEntries = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeEntries.filter((entry) => {
      if (rowFilter === "connected") {
        if (!entry.storeId && !entry.employeeId) return false;
      } else if (rowFilter === "winners") {
        if (!entry.isWinner) return false;
      }
      if (!q) return true;
      return (
        entry.storeName.toLowerCase().includes(q) ||
        entry.employeeName.toLowerCase().includes(q) ||
        entry.rewardText.toLowerCase().includes(q)
      );
    });
  }, [activeEntries, rowFilter, searchQuery]);

  const connectedCount = React.useMemo(
    () => activeEntries.filter((e) => e.storeId || e.employeeId).length,
    [activeEntries]
  );
  const winnersCount = React.useMemo(
    () => activeEntries.filter((e) => e.isWinner).length,
    [activeEntries]
  );

  const showRewardColumn = React.useMemo(
    () => activeEntries.some((e) => e.rewardText.trim() !== ""),
    [activeEntries]
  );

  const showDmPersonColumn = React.useMemo(
    () =>
      activeBoard?.audience === "dm" &&
      activeEntries.some((e) => e.employeeName.trim() !== ""),
    [activeBoard, activeEntries]
  );

  const handleDeleteBoard = async (board: RatingMotivationBoard) => {
    if (
      !window.confirm(
        `Видалити таблицю мотивації «${board.programName} — ${board.title}»?`
      )
    ) {
      return;
    }
    setDeletingBoardId(board.id);
    try {
      const res = await deleteMotivationBoardAction(board.id);
      onFeedback?.(res);
    } finally {
      setDeletingBoardId(null);
    }
  };

  if (boards.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
        Додаткові мережеві мотивації за цей зріз ще не завантажено. Натисніть{" "}
        <strong className="text-foreground">«Імпорт Excel»</strong> або{" "}
        <strong className="text-foreground">«Конструктор вручну»</strong> у шапці блоку.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Фільтр аудиторії (Продавці / ДМ / Магазини) */}
      {distinctAudiencesCount > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `Усі (${boards.length})` },
              ...(audienceCounts.employee > 0
                ? [{ id: "employee" as const, label: `Продавці (${audienceCounts.employee})` }]
                : []),
              ...(audienceCounts.dm > 0
                ? [{ id: "dm" as const, label: `Директори ДМ (${audienceCounts.dm})` }]
                : []),
              ...(audienceCounts.store > 0
                ? [{ id: "store" as const, label: `Магазини (${audienceCounts.store})` }]
                : []),
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setAudienceFilter(tab.id);
                setSearchQuery("");
                setRowFilter("all");
              }}
              className={cn(
                "rounded-md border px-2.5 py-1 text-xs transition-colors",
                audienceFilter === tab.id
                  ? "border-primary bg-primary text-primary-foreground font-medium"
                  : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Вибір таблиці / програми */}
      <div className="flex flex-wrap gap-1.5">
        {visibleBoards.map((board) => {
          const isSelected = activeBoard?.id === board.id;
          const rowsCount =
            entriesByBoardId.get(board.id)?.length ?? board.totalParticipants;
          return (
            <button
              key={board.id}
              type="button"
              onClick={() => {
                setSelectedBoardId(board.id);
                setSearchQuery("");
                setRowFilter("all");
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors",
                isSelected
                  ? "border-primary bg-primary/10 font-medium text-foreground shadow-xs"
                  : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground"
              )}
            >
              <AudienceIcon
                audience={board.audience}
                className="h-3.5 w-3.5 shrink-0 text-primary/80"
              />
              <span className="font-medium">{board.programName}</span>
              <span className="text-muted-foreground">·</span>
              <span>{board.title}</span>
              <Badge variant="outline" className="h-4 px-1 text-[10px] font-normal">
                {MOTIVATION_AUDIENCE_SHORT_LABELS[board.audience]}
              </Badge>
              <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                {rowsCount}
              </Badge>
            </button>
          );
        })}
      </div>

      {activeBoard && (
        <div className="space-y-2.5">
          {/* Панель деталей активної таблиці + дії */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="outline" className="gap-1">
                <AudienceIcon audience={activeBoard.audience} className="h-3 w-3" />
                <span>{MOTIVATION_AUDIENCE_LABELS[activeBoard.audience]}</span>
              </Badge>

              {activeBoard.audience === "dm" && !activeBoard.visibleToEmployees && (
                <Badge
                  variant="outline"
                  className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                >
                  <EyeOff className="h-3 w-3" />
                  <span>Приховано від продавців</span>
                </Badge>
              )}

              {activeBoard.prizePlacesCount && activeBoard.prizeCutoffValue ? (
                <Badge
                  variant="outline"
                  className="gap-1 border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                >
                  <Trophy className="h-3 w-3" />
                  <span>
                    ТОП-{activeBoard.prizePlacesCount} · поріг{" "}
                    {activeBoard.prizeCutoffValue}
                    {activeBoard.prizeRewardSummary
                      ? ` · ${activeBoard.prizeRewardSummary}`
                      : ""}
                  </span>
                </Badge>
              ) : activeBoard.prizePlacesCount ? (
                <Badge variant="outline" className="gap-1">
                  <Trophy className="h-3 w-3" />
                  <span>ТОП-{activeBoard.prizePlacesCount}</span>
                </Badge>
              ) : null}

              {activeBoard.notes ? (
                <span className="text-muted-foreground">{activeBoard.notes}</span>
              ) : null}
            </div>

            {!readOnly && (
              <div className="flex items-center gap-1">
                <ManageMotivationBoardDialog
                  mode="edit"
                  periodMonth={periodMonth}
                  snapshotDate={snapshotDate}
                  snapshotLabel={snapshotLabel}
                  isMonthlySummary={isMonthlySummary}
                  stores={stores}
                  employees={employees}
                  storeReportAliases={storeReportAliases}
                  board={activeBoard}
                  entries={activeEntries}
                  onSuccess={(res) => onFeedback?.(res)}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                  disabled={deletingBoardId === activeBoard.id}
                  onClick={() => void handleDeleteBoard(activeBoard)}
                  title="Видалити таблицю мотивації"
                >
                  {deletingBoardId === activeBoard.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">Видалити</span>
                </Button>
              </div>
            )}
          </div>

          {/* Фільтр + пошук */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
              {(
                [
                  { id: "all", label: `Усі (${activeEntries.length})` },
                  { id: "connected", label: `Підключені (${connectedCount})` },
                  { id: "winners", label: `Призери (${winnersCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRowFilter(tab.id)}
                  className={cn(
                    "rounded-md px-2.5 py-1 transition-colors",
                    rowFilter === tab.id
                      ? "bg-card font-medium text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeBoard.audience === "employee"
                    ? "Пошук за працівником або магазином..."
                    : "Пошук за магазином..."
                }
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>

          {/* Sticky-таблиця учасників */}
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm dark:shadow-black/30">
            <div className="max-h-[68dvh] overflow-auto">
              <table className="w-full border-separate border-spacing-0 text-left text-xs">
                <thead className="sticky top-0 z-20">
                  <tr>
                    <th className="sticky left-0 top-0 z-30 w-14 min-w-14 border-b-2 border-r border-border bg-muted px-2 py-2.5 text-center font-semibold text-muted-foreground">
                      Місце
                    </th>
                    {activeBoard.audience === "employee" ? (
                      <>
                        <th className="sticky left-14 top-0 z-30 min-w-[200px] border-b-2 border-r border-border bg-muted px-3 py-2.5 font-semibold text-muted-foreground shadow-[2px_0_4px_-2px_rgba(0,0,0,0.2)]">
                          Працівник
                        </th>
                        <th className="sticky top-0 z-20 min-w-[175px] border-b-2 border-r border-border bg-muted px-3 py-2.5 font-semibold text-muted-foreground">
                          Магазин
                        </th>
                      </>
                    ) : (
                      <>
                        <th className="sticky left-14 top-0 z-30 min-w-[210px] border-b-2 border-r border-border bg-muted px-3 py-2.5 font-semibold text-muted-foreground shadow-[2px_0_4px_-2px_rgba(0,0,0,0.2)]">
                          Магазин
                        </th>
                        {showDmPersonColumn && (
                          <th className="sticky top-0 z-20 min-w-[180px] border-b-2 border-r border-border bg-muted px-3 py-2.5 font-semibold text-muted-foreground">
                            Директор (ДМ)
                          </th>
                        )}
                      </>
                    )}

                    {activeBoard.columns.map((col) => (
                      <th
                        key={col.key}
                        className={cn(
                          "sticky top-0 z-20 min-w-[105px] max-w-[140px] border-b-2 border-r border-border bg-muted px-2.5 py-2 text-right font-semibold leading-tight whitespace-normal last:border-r-0",
                          col.isPrimary ? "text-foreground" : "text-muted-foreground"
                        )}
                      >
                        {col.label}
                      </th>
                    ))}

                    {showRewardColumn && (
                      <th className="sticky top-0 z-20 min-w-[150px] border-b-2 border-border bg-muted px-3 py-2.5 font-semibold text-muted-foreground">
                        Винагорода
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.length === 0 ? (
                    <tr>
                      <td
                        colSpan={
                          activeBoard.columns.length +
                          (activeBoard.audience === "employee" || showDmPersonColumn
                            ? 3
                            : 2) +
                          (showRewardColumn ? 1 : 0)
                        }
                        className="px-4 py-8 text-center text-muted-foreground"
                      >
                        За вашим фільтром рядків не знайдено.
                      </td>
                    </tr>
                  ) : (
                    filteredEntries.map((entry) => {
                      const isConnected = Boolean(entry.storeId || entry.employeeId);
                      const connectedStoreName = entry.storeId
                        ? storeById.get(entry.storeId)?.storeName
                        : null;
                      const stickyRowBg = entry.isWinner
                        ? "bg-emerald-50 dark:bg-emerald-950/60 group-hover:bg-emerald-100/80 dark:group-hover:bg-emerald-950/80"
                        : "bg-card group-hover:bg-accent";
                      return (
                        <tr
                          key={entry.id}
                          className={cn(
                            "group transition-colors hover:bg-accent/50",
                            entry.isWinner && "bg-emerald-500/8 hover:bg-emerald-500/14"
                          )}
                        >
                          <td
                            className={cn(
                              "sticky left-0 z-10 border-b border-r border-border/70 px-2 py-2 text-center font-semibold group-last:border-b-0",
                              stickyRowBg
                            )}
                          >
                            {entry.rankPosition !== null ? (
                              <span
                                className={cn(
                                  "inline-flex min-w-6 items-center justify-center rounded-md px-1.5 py-0.5 text-[11px]",
                                  entry.isWinner
                                    ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                                    : "text-muted-foreground"
                                )}
                              >
                                {entry.rankPosition}
                              </span>
                            ) : (
                              <span className="text-[10px] font-normal text-muted-foreground">
                                {entry.rankLabel || "—"}
                              </span>
                            )}
                          </td>

                          {activeBoard.audience === "employee" ? (
                            <>
                              <td
                                className={cn(
                                  "sticky left-14 z-10 border-b border-r border-border/70 px-3 py-2 font-medium text-foreground shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] group-last:border-b-0",
                                  stickyRowBg
                                )}
                              >
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate">{entry.employeeName || "—"}</span>
                                  {entry.employeeId && (
                                    <CheckCircle2
                                      className="h-3.5 w-3.5 shrink-0 text-emerald-500"
                                      aria-label="Прив'язано до профілю працівника"
                                    />
                                  )}
                                </div>
                              </td>
                              <td className="border-b border-r border-border/70 px-3 py-2 text-muted-foreground whitespace-nowrap group-last:border-b-0">
                                <span>{entry.storeName || "—"}</span>
                                {connectedStoreName &&
                                  connectedStoreName !== entry.storeName && (
                                    <span className="ml-1.5 text-[10px] text-primary">
                                      ({connectedStoreName})
                                    </span>
                                  )}
                              </td>
                            </>
                          ) : (
                            <>
                              <td
                                className={cn(
                                  "sticky left-14 z-10 border-b border-r border-border/70 px-3 py-2 font-medium text-foreground shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] group-last:border-b-0",
                                  stickyRowBg
                                )}
                              >
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate">{entry.storeName || "—"}</span>
                                  {isConnected && (
                                    <Badge
                                      variant="outline"
                                      className="h-4 shrink-0 border-emerald-500/35 bg-emerald-500/10 px-1.5 text-[10px] text-emerald-700 dark:text-emerald-300"
                                    >
                                      {connectedStoreName || "Підключений"}
                                    </Badge>
                                  )}
                                </div>
                              </td>
                              {showDmPersonColumn && (
                                <td className="border-b border-r border-border/70 px-3 py-2 text-muted-foreground whitespace-nowrap group-last:border-b-0">
                                  {entry.employeeName || "—"}
                                </td>
                              )}
                            </>
                          )}

                          {activeBoard.columns.map((col) => (
                            <td
                              key={col.key}
                              className={cn(
                                "border-b border-r border-border/70 px-2.5 py-2 text-right tabular-nums whitespace-nowrap group-last:border-b-0 last:border-r-0",
                                col.isPrimary
                                  ? "font-bold text-foreground"
                                  : "text-muted-foreground"
                              )}
                            >
                              {entry.cells[col.key] || "—"}
                            </td>
                          ))}

                          {showRewardColumn && (
                            <td className="border-b border-border/70 px-3 py-2 font-medium text-emerald-700 dark:text-emerald-300 whitespace-nowrap group-last:border-b-0">
                              {entry.rewardText || "—"}
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. Мотивації конкретного магазину («Мій магазин» для store/admin та «Історія»)
 * ============================================================================ */

function StoreHighlightCard({
  board,
  entry,
}: {
  board: RatingMotivationBoard;
  entry: RatingMotivationEntry;
}) {
  const secondaryCols = board.columns.filter((c) => !c.isPrimary);
  return (
    <div
      className={cn(
        "rounded-xl border bg-card p-3 shadow-xs space-y-2",
        entry.isWinner
          ? "border-emerald-500/40 bg-emerald-500/5"
          : "border-border"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-[11px] text-muted-foreground truncate">
              {board.programName}
            </p>
            <Badge variant="outline" className="h-4 px-1 text-[10px] font-normal">
              {MOTIVATION_AUDIENCE_SHORT_LABELS[board.audience]}
            </Badge>
          </div>
          <p className="text-sm font-semibold text-foreground truncate">
            {board.title}
          </p>
        </div>
        <Badge
          variant={entry.isWinner ? "default" : "secondary"}
          className={cn(
            "shrink-0 tabular-nums",
            entry.isWinner && "bg-emerald-600 text-white"
          )}
        >
          {entry.rankPosition !== null
            ? `#${entry.rankPosition}${
                board.totalParticipants > 0 ? ` з ${board.totalParticipants}` : ""
              }`
            : entry.rankLabel || "—"}
        </Badge>
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <span className="text-lg font-bold tabular-nums text-foreground">
          {entry.primaryValue || "—"}
        </span>
        <span className="text-[11px] text-muted-foreground">
          {board.columns.find((c) => c.isPrimary)?.label ?? ""}
        </span>
      </div>

      <PrizeHintPill board={board} entry={entry} />

      {secondaryCols.length > 0 && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-border/60 pt-2 text-[11px]">
          {secondaryCols.map((col) => (
            <div
              key={col.key}
              className="flex items-center justify-between gap-1 min-w-0"
            >
              <span className="truncate text-muted-foreground">{col.label}:</span>
              <span className="shrink-0 font-medium tabular-nums text-foreground">
                {entry.cells[col.key] || "—"}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface StoreMotivationsBoardProps {
  boards: RatingMotivationBoard[];
  entriesByBoardId: Map<string, RatingMotivationEntry[]>;
  storeId: string;
  storeEmployeeIds: Set<string>;
  /** Якщо true (`employee`), показуємо лише результати магазину (без таблиці колег). */
  storeOnly?: boolean;
}

export function StoreMotivationsBoard({
  boards,
  entriesByBoardId,
  storeId,
  storeEmployeeIds,
  storeOnly = false,
}: StoreMotivationsBoardProps) {
  const dmBoards = React.useMemo(() => {
    return boards
      .filter(
        (b) => b.audience === "dm" && (!storeOnly || b.visibleToEmployees)
      )
      .map((board) => {
        const entries = entriesByBoardId.get(board.id) ?? [];
        const entry = entries.find((e) => e.storeId === storeId) ?? null;
        return { board, entry };
      })
      .filter(
        (item): item is { board: RatingMotivationBoard; entry: RatingMotivationEntry } =>
          item.entry !== null
      );
  }, [boards, entriesByBoardId, storeId, storeOnly]);

  const storeBoards = React.useMemo(() => {
    return boards
      .filter((b) => b.audience === "store")
      .map((board) => {
        const entries = entriesByBoardId.get(board.id) ?? [];
        const entry = entries.find((e) => e.storeId === storeId) ?? null;
        return { board, entry };
      })
      .filter(
        (item): item is { board: RatingMotivationBoard; entry: RatingMotivationEntry } =>
          item.entry !== null
      );
  }, [boards, entriesByBoardId, storeId]);

  const employeeBoards = React.useMemo(() => {
    if (storeOnly) return [];
    return boards
      .filter((b) => b.audience === "employee")
      .map((board) => {
        const entries = (entriesByBoardId.get(board.id) ?? []).filter(
          (e) =>
            e.storeId === storeId ||
            (e.employeeId !== null && storeEmployeeIds.has(e.employeeId))
        );
        return { board, entries };
      })
      .filter((item) => item.entries.length > 0);
  }, [boards, entriesByBoardId, storeId, storeEmployeeIds, storeOnly]);

  const [selectedEmpBoardId, setSelectedEmpBoardId] = React.useState<string>("");

  const activeEmpBoardItem = React.useMemo(
    () =>
      employeeBoards.find((item) => item.board.id === selectedEmpBoardId) ??
      employeeBoards[0] ??
      null,
    [employeeBoards, selectedEmpBoardId]
  );

  if (
    dmBoards.length === 0 &&
    storeBoards.length === 0 &&
    employeeBoards.length === 0
  ) {
    return null;
  }

  return (
    <div className="space-y-4">
      {/* Мотивації директора магазину (ДМ) */}
      {dmBoards.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Briefcase className="h-3.5 w-3.5 text-primary" />
            <span>
              {storeOnly
                ? `Рейтинг магазину (ДМ) (${dmBoards.length})`
                : `Мотивації директора магазину (ДМ) (${dmBoards.length})`}
            </span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {dmBoards.map(({ board, entry }) => (
              <StoreHighlightCard key={board.id} board={board} entry={entry} />
            ))}
          </div>
        </div>
      )}

      {/* Командні мотивації всього магазину */}
      {storeBoards.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Building2 className="h-3.5 w-3.5 text-primary" />
            <span>Командні мотивації магазину ({storeBoards.length})</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {storeBoards.map(({ board, entry }) => (
              <StoreHighlightCard key={board.id} board={board} entry={entry} />
            ))}
          </div>
        </div>
      )}

      {/* Результати всіх продавців магазину (лише admin / store) */}
      {!storeOnly && employeeBoards.length > 0 && activeEmpBoardItem && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Users className="h-3.5 w-3.5 text-primary" />
              <span>Продавці магазину в мережевих мотиваціях</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {employeeBoards.map(({ board, entries }) => {
                const isSelected = activeEmpBoardItem.board.id === board.id;
                return (
                  <button
                    key={board.id}
                    type="button"
                    onClick={() => setSelectedEmpBoardId(board.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors",
                      isSelected
                        ? "border-primary bg-primary/10 font-medium text-foreground"
                        : "border-border bg-card text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <span>
                      {board.programName} · {board.title}
                    </span>
                    <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                      {entries.length}
                    </Badge>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Знеособлена плашка порогу ТОП-N */}
          {activeEmpBoardItem.board.prizePlacesCount &&
          activeEmpBoardItem.board.prizeCutoffValue ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge
                variant="outline"
                className="gap-1 border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              >
                <Trophy className="h-3 w-3" />
                <span>
                  Орієнтир ТОП-{activeEmpBoardItem.board.prizePlacesCount} по мережі:{" "}
                  {activeEmpBoardItem.board.prizeCutoffValue}
                  {activeEmpBoardItem.board.prizeRewardSummary
                    ? ` (${activeEmpBoardItem.board.prizeRewardSummary})`
                    : ""}
                </span>
              </Badge>
              <span>
                Усього учасників по мережі:{" "}
                <strong className="text-foreground">
                  {activeEmpBoardItem.board.totalParticipants}
                </strong>
              </span>
            </div>
          ) : null}

          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full border-separate border-spacing-0 text-left text-xs">
              <thead>
                <tr className="bg-muted text-muted-foreground">
                  <th className="border-b border-r border-border px-2.5 py-2 text-center font-semibold">
                    Місце (мережа)
                  </th>
                  <th className="border-b border-r border-border px-3 py-2 font-semibold">
                    Продавець
                  </th>
                  {activeEmpBoardItem.board.columns.map((col) => (
                    <th
                      key={col.key}
                      className={cn(
                        "min-w-[95px] max-w-[135px] border-b border-r border-border px-2.5 py-2 text-right font-semibold leading-tight whitespace-normal",
                        col.isPrimary && "text-foreground"
                      )}
                    >
                      {col.label}
                    </th>
                  ))}
                  <th className="border-b border-border px-3 py-2 font-semibold">
                    Призова зона / статус
                  </th>
                </tr>
              </thead>
              <tbody>
                {activeEmpBoardItem.entries.map((entry) => (
                  <tr
                    key={entry.id}
                    className={cn(
                      "transition-colors hover:bg-accent/40",
                      entry.isWinner && "bg-emerald-500/8"
                    )}
                  >
                    <td className="border-b border-r border-border/70 px-2.5 py-2 text-center font-semibold whitespace-nowrap">
                      {entry.rankPosition !== null ? (
                        <span
                          className={cn(
                            "inline-flex rounded px-1.5 py-0.5 text-[11px]",
                            entry.isWinner
                              ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                              : "text-foreground"
                          )}
                        >
                          #{entry.rankPosition}
                          {activeEmpBoardItem.board.totalParticipants > 0
                            ? ` / ${activeEmpBoardItem.board.totalParticipants}`
                            : ""}
                        </span>
                      ) : (
                        <span className="text-[11px] font-normal text-muted-foreground">
                          {entry.rankLabel || "—"}
                        </span>
                      )}
                    </td>
                    <td className="border-b border-r border-border/70 px-3 py-2 font-medium text-foreground whitespace-nowrap">
                      {entry.employeeName || "—"}
                    </td>
                    {activeEmpBoardItem.board.columns.map((col) => (
                      <td
                        key={col.key}
                        className={cn(
                          "border-b border-r border-border/70 px-2.5 py-2 text-right tabular-nums whitespace-nowrap",
                          col.isPrimary
                            ? "font-bold text-foreground"
                            : "text-muted-foreground"
                        )}
                      >
                        {entry.cells[col.key] || "—"}
                      </td>
                    ))}
                    <td className="border-b border-border/70 px-3 py-2">
                      <PrizeHintPill
                        board={activeEmpBoardItem.board}
                        entry={entry}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 3. Особистий блок працівника (Варіант 1: лише свої результати + місце магазину + ТОП-N)
 * ============================================================================ */

interface PersonalMotivationsCardsProps {
  boards: RatingMotivationBoard[];
  entriesByBoardId: Map<string, RatingMotivationEntry[]>;
  employeeId: string;
  ownStoreId: string | null;
}

export function PersonalMotivationsCards({
  boards,
  entriesByBoardId,
  employeeId,
  ownStoreId,
}: PersonalMotivationsCardsProps) {
  const myPersonalItems = React.useMemo(() => {
    return boards
      .filter((b) => b.audience === "employee")
      .map((board) => {
        const entries = entriesByBoardId.get(board.id) ?? [];
        const myEntry = entries.find((e) => e.employeeId === employeeId) ?? null;
        return { board, entry: myEntry };
      })
      .filter(
        (item): item is { board: RatingMotivationBoard; entry: RatingMotivationEntry } =>
          item.entry !== null
      );
  }, [boards, entriesByBoardId, employeeId]);

  const myStoreItems = React.useMemo(() => {
    if (!ownStoreId) return [];
    return boards
      .filter(
        (b) =>
          b.audience === "store" ||
          (b.audience === "dm" && b.visibleToEmployees)
      )
      .map((board) => {
        const entries = entriesByBoardId.get(board.id) ?? [];
        const storeEntry = entries.find((e) => e.storeId === ownStoreId) ?? null;
        return { board, entry: storeEntry };
      })
      .filter(
        (item): item is { board: RatingMotivationBoard; entry: RatingMotivationEntry } =>
          item.entry !== null
      );
  }, [boards, entriesByBoardId, ownStoreId]);

  if (myPersonalItems.length === 0 && myStoreItems.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      {myPersonalItems.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Trophy className="h-3.5 w-3.5 text-primary" />
            <span>Мої додаткові мотивації ({myPersonalItems.length})</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {myPersonalItems.map(({ board, entry }) => {
              const secondaryCols = board.columns.filter((c) => !c.isPrimary);
              return (
                <div
                  key={board.id}
                  className={cn(
                    "rounded-xl border bg-card p-3 shadow-xs space-y-2",
                    entry.isWinner
                      ? "border-emerald-500/40 bg-emerald-500/5"
                      : "border-border"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-muted-foreground truncate">
                        {board.programName}
                      </p>
                      <p className="text-sm font-semibold text-foreground truncate">
                        {board.title}
                      </p>
                    </div>
                    <Badge
                      variant={entry.isWinner ? "default" : "secondary"}
                      className={cn(
                        "shrink-0 tabular-nums",
                        entry.isWinner && "bg-emerald-600 text-white"
                      )}
                    >
                      {entry.rankPosition !== null
                        ? `#${entry.rankPosition}${
                            board.totalParticipants > 0
                              ? ` з ${board.totalParticipants}`
                              : ""
                          }`
                        : entry.rankLabel || "—"}
                    </Badge>
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xl font-bold tabular-nums text-foreground">
                      {entry.primaryValue || "—"}
                    </span>
                    <span className="text-[11px] text-muted-foreground text-right">
                      {board.columns.find((c) => c.isPrimary)?.label ?? ""}
                    </span>
                  </div>

                  <PrizeHintPill board={board} entry={entry} />

                  {secondaryCols.length > 0 && (
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-border/60 pt-2 text-[11px]">
                      {secondaryCols.map((col) => (
                        <div
                          key={col.key}
                          className="flex items-center justify-between gap-1 min-w-0"
                        >
                          <span className="truncate text-muted-foreground">
                            {col.label}:
                          </span>
                          <span className="shrink-0 font-medium tabular-nums text-foreground">
                            {entry.cells[col.key] || "—"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {myStoreItems.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Award className="h-3.5 w-3.5 text-primary" />
            <span>Місце нашого магазину в мотиваціях ({myStoreItems.length})</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {myStoreItems.map(({ board, entry }) => (
              <div
                key={board.id}
                className={cn(
                  "rounded-lg border bg-card/80 p-2.5 space-y-1.5 text-xs",
                  entry.isWinner
                    ? "border-emerald-500/40 bg-emerald-500/5"
                    : "border-border"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold text-foreground truncate">
                      {board.programName} · {board.title}
                    </span>
                    <Badge
                      variant="outline"
                      className="h-4 shrink-0 px-1 text-[10px] font-normal"
                    >
                      {MOTIVATION_AUDIENCE_SHORT_LABELS[board.audience]}
                    </Badge>
                  </div>
                  <Badge variant="secondary" className="shrink-0 text-[10px]">
                    {entry.rankPosition !== null
                      ? `#${entry.rankPosition}/${board.totalParticipants || "?"}`
                      : entry.rankLabel || "—"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold tabular-nums text-foreground">
                    {entry.primaryValue || "—"}
                  </span>
                  <span className="text-[11px] text-muted-foreground truncate">
                    {board.columns.find((c) => c.isPrimary)?.label ?? ""}
                  </span>
                </div>
                <PrizeHintPill board={board} entry={entry} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
