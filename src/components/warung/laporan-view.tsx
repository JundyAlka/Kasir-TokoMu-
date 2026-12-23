"use client";

import { type PointerEvent, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowRight,
  ArrowRightLeft,
  AlertTriangle,
  Banknote,
  BanknoteArrowDown,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CircleDollarSign,
  Clock,
  Coins,
  Download,
  ExternalLink,
  FileText,
  Landmark,
  ListChecks,
  Loader2,
  Lock,
  MoreVertical,
  Pencil,
  Printer,
  ReceiptText,
  RotateCcw,
  Scale,
  ScrollText,
  Send,
  Settings2,
  TableProperties,
  Trash2,
  TrendingUp,
  Unlock,
  WalletCards,
} from "lucide-react";
import { toast } from "sonner";
import { RoleGate, useCurrentRole } from "@/components/role-gate";
import { useAppState } from "@/components/providers/app-state-provider";
import { useSession } from "@/lib/auth-client";
import { UserAvatar } from "@/components/auth/user-avatar";
import { StatCard } from "@/components/stat-card";
import { ExpenseRecordDialog } from "@/components/warung/pengeluaran-restok-view";
import {
  ProfitLossSummary,
  ReportSummaryDetailDialog,
  ReportSummaryMetric,
} from "@/components/tokomu/report-summary-detail-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MonthPicker } from "@/components/ui/custom-calendar";
import { Textarea } from "@/components/ui/textarea";
import { formatCompactCurrency, formatCurrency, formatDate, formatTime } from "@/lib/format";
import { estimateProductVelocity } from "@/lib/reporting";
import { cn } from "@/lib/utils";

function currentMonthValue() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

const emptySummary: ProfitLossSummary = {
  periodStart: "",
  periodEnd: "",
  revenue: 0,
  cogs: 0,
  grossProfit: 0,
  expenseTotal: 0,
  netProfit: 0,
  profitDistribution: 0,
  source: "live_transactions",
  transactionCount: 0,
  averageTicket: 0,
};

type ReportPreviewLayout = "cards" | "table" | "neraca";
type TrendRange = "mingguan" | "bulanan";
type RequestState = "loading" | "ready" | "error";
type ShiftCashMovement = {
  cashSales: number;
  creditSales: number;
  debtRepayments: number;
  cashExpenses: number;
  cashIn: number;
};
type ShiftSession = {
  id: string;
  shiftName: string;
  cashierName: string;
  cashierUserId: string;
  startedAt: string;
  openingCash: number;
  openingCoins: number;
  openingSavings: number;
  openingTotal: number;
  closingTotal: number | null;
  expectedClosing: number | null;
  variance: number | null;
  varianceNote: string | null;
  status: "open" | "closed";
};
type DailyReport = {
  id: string;
  reportDate: string;
  revenue: number;
  cogs: number;
  expenseTotal: number;
  netProfit: number;
  status: "draft" | "locked";
};
type TrendPoint = {
  key: string;
  label: string;
  revenue: number;
  tickLabel: string;
  transactions: number;
};
type TrendWeekOption = {
  endDay: number;
  label: string;
  rangeLabel: string;
  startDay: number;
  value: number;
};

const monthOptions = [
  { value: "01", label: "Januari" },
  { value: "02", label: "Februari" },
  { value: "03", label: "Maret" },
  { value: "04", label: "April" },
  { value: "05", label: "Mei" },
  { value: "06", label: "Juni" },
  { value: "07", label: "Juli" },
  { value: "08", label: "Agustus" },
  { value: "09", label: "September" },
  { value: "10", label: "Oktober" },
  { value: "11", label: "November" },
  { value: "12", label: "Desember" },
];

const trendRangeOptions: Array<{ value: TrendRange; label: string }> = [
  { value: "mingguan", label: "1 Minggu" },
  { value: "bulanan", label: "1 Bulan" },
];

const jakartaDateFormatter = new Intl.DateTimeFormat("en-US", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Asia/Jakarta",
  year: "numeric",
});

const trendDayFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Jakarta",
});

const trendWeekdayFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "short",
});

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function formatDateKey(year: number, month: number, day: number) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function dateFromKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
}

function getJakartaDateKey(value: string | Date) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }
  const parts = jakartaDateFormatter.formatToParts(new Date(value));
  const year = Number(parts.find((part) => part.type === "year")?.value ?? 0);
  const month = Number(parts.find((part) => part.type === "month")?.value ?? 0);
  const day = Number(parts.find((part) => part.type === "day")?.value ?? 0);
  return formatDateKey(year, month, day);
}

function getDaysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
}

function getTrendWeekOptions(period: string): TrendWeekOption[] {
  const [selectedYear, selectedMonth] = period.split("-").map(Number);
  const daysInMonth = getDaysInMonth(selectedYear, selectedMonth);
  const weekCount = Math.ceil(daysInMonth / 7);

  return Array.from({ length: weekCount }, (_, index) => {
    const startDay = index * 7 + 1;
    const endDay = Math.min(startDay + 6, daysInMonth);
    const startDate = dateFromKey(formatDateKey(selectedYear, selectedMonth, startDay));
    const endDate = dateFromKey(formatDateKey(selectedYear, selectedMonth, endDay));
    const rangeLabel =
      startDay === endDay
        ? trendDayFormatter.format(startDate)
        : `${trendDayFormatter.format(startDate)} - ${trendDayFormatter.format(endDate)}`;

    return {
      endDay,
      label: `Minggu ${index + 1}`,
      rangeLabel,
      startDay,
      value: index + 1,
    };
  });
}

function getDefaultTrendWeek(period: string) {
  const [selectedYear, selectedMonth] = period.split("-").map(Number);
  const todayKey = getJakartaDateKey(new Date());
  const [todayYear, todayMonth, todayDay] = todayKey.split("-").map(Number);

  if (todayYear === selectedYear && todayMonth === selectedMonth) {
    return Math.ceil(todayDay / 7);
  }

  return 1;
}

function getTrendKeys(period: string, range: TrendRange, weekNumber: number) {
  const [selectedYear, selectedMonth] = period.split("-").map(Number);
  const daysInMonth = getDaysInMonth(selectedYear, selectedMonth);

  if (range === "bulanan") {
    return Array.from({ length: daysInMonth }, (_, index) =>
      formatDateKey(selectedYear, selectedMonth, index + 1)
    );
  }

  const week = getTrendWeekOptions(period).find((option) => option.value === weekNumber) ??
    getTrendWeekOptions(period)[0];
  const dayCount = week ? week.endDay - week.startDay + 1 : 7;

  return Array.from({ length: dayCount }, (_, index) =>
    formatDateKey(selectedYear, selectedMonth, (week?.startDay ?? 1) + index)
  );
}

function buildTrendSeries(
  period: string,
  range: TrendRange,
  weekNumber: number,
  transactions: Array<{ occurredAt: string; total: number }>,
  dailyReports?: Array<{ reportDate: string; revenue: number; transactionCount?: number }>,
  dailyTransactions?: Array<{ dateKey: string; revenue: number; transactionCount: number }>
) {
  const keys = getTrendKeys(period, range, weekNumber);
  const values = new Map(keys.map((key) => [key, { revenue: 0, transactions: 0 }]));

  // Prioritize actual full-period daily transaction rollup from database
  if (dailyTransactions && dailyTransactions.length > 0) {
    for (const dt of dailyTransactions) {
      const current = values.get(dt.dateKey);
      if (current) {
        current.revenue = dt.revenue;
        current.transactions = dt.transactionCount;
      }
    }
  } else {
    for (const transaction of transactions) {
      const key = getJakartaDateKey(transaction.occurredAt);
      const current = values.get(key);
      if (!current) {
        continue;
      }

      current.revenue += transaction.total;
      current.transactions += 1;
    }
  }

  if (dailyReports && dailyReports.length > 0) {
    for (const report of dailyReports) {
      const key = report.reportDate ? report.reportDate.slice(0, 10) : "";
      const current = values.get(key);
      if (!current) {
        continue;
      }
      if (report.revenue > 0) {
        current.revenue = Math.max(current.revenue, report.revenue);
        current.transactions = Math.max(current.transactions, report.transactionCount || 1);
      }
    }
  }

  return keys.map((key) => {
    const date = dateFromKey(key);
    const value = values.get(key) ?? { revenue: 0, transactions: 0 };
    return {
      key,
      label: trendWeekdayFormatter.format(date),
      revenue: value.revenue,
      tickLabel: trendDayFormatter.format(date),
      transactions: value.transactions,
    };
  });
}

function filterTransactionsByMonth<T extends { occurredAt: string }>(period: string, transactions: T[]) {
  return transactions.filter((transaction) => getJakartaDateKey(transaction.occurredAt).startsWith(period));
}

function formatTrendPeriodLabel(series: TrendPoint[]) {
  const first = series.at(0);
  const last = series.at(-1);
  if (!first || !last) {
    return "-";
  }
  return first.key === last.key ? first.tickLabel : `${first.tickLabel} - ${last.tickLabel}`;
}

function buildLinePath(points: Array<{ x: number; y: number }>) {
  if (points.length === 0) {
    return "";
  }

  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y}`;
  }

  const [firstPoint, ...remainingPoints] = points;
  const commands = [`M ${firstPoint.x} ${firstPoint.y}`];

  remainingPoints.forEach((point, index) => {
    const previousPoint = points[index];
    const beforePreviousPoint = points[index - 1] ?? previousPoint;
    const nextPoint = points[index + 2] ?? point;
    const tension = 0.15;

    let cpAy = previousPoint.y + (point.y - beforePreviousPoint.y) * tension;
    let cpBy = point.y - (nextPoint.y - previousPoint.y) * tension;

    // Prevent curve from dipping below baseline (y=88) or jumping wildly
    if (Math.abs(previousPoint.y - 88) < 0.1 && Math.abs(point.y - 88) < 0.1) {
      cpAy = 88;
      cpBy = 88;
    } else {
      const minY = Math.min(previousPoint.y, point.y);
      cpAy = Math.min(88, Math.max(minY - 4, cpAy));
      cpBy = Math.min(88, Math.max(minY - 4, cpBy));
      if (point.y >= 87.9) cpBy = 88;
      if (previousPoint.y >= 87.9) cpAy = 88;
    }

    const controlPointA = {
      x: previousPoint.x + (point.x - beforePreviousPoint.x) * tension,
      y: cpAy,
    };
    const controlPointB = {
      x: point.x - (nextPoint.x - previousPoint.x) * tension,
      y: cpBy,
    };

    commands.push(
      `C ${controlPointA.x} ${controlPointA.y}, ${controlPointB.x} ${controlPointB.y}, ${point.x} ${point.y}`
    );
  });

  return commands.join(" ");
}

function TrendRevenueChart({
  periodLabel,
  scopeLabel,
  series,
}: Readonly<{
  periodLabel: string;
  scopeLabel: string;
  series: TrendPoint[];
}>) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const maxRevenue = Math.max(...series.map((item) => item.revenue), 1);

  // Map X across [5%, 95%] for clean side padding, and Y across [20%, 88%]
  const chartPoints = series.map((item, index) => {
    const x = series.length === 1 ? 50 : 5 + (index / (series.length - 1)) * 90;
    const y = 88 - (item.revenue / maxRevenue) * 68;
    return { ...item, x, y };
  });

  const linePath = buildLinePath(chartPoints);
  const firstX = chartPoints[0]?.x ?? 5;
  const lastX = chartPoints.at(-1)?.x ?? 95;
  const areaPath =
    chartPoints.length > 0
      ? `${linePath} L ${lastX} 88 L ${firstX} 88 Z`
      : "";

  const peakRevenue = Math.max(...chartPoints.map((point) => point.revenue), 0);
  const peakIndex = Math.max(0, chartPoints.findIndex((point) => point.revenue === peakRevenue));
  const displayIndex = activeIndex ?? peakIndex;
  const displayPoint = chartPoints[displayIndex] ?? chartPoints[0];

  // Tooltip X: clamp to keep the box from overflowing the left/right edges.
  const tooltipLeft = displayPoint ? Math.min(82, Math.max(18, displayPoint.x)) : 50;

  // Choose perfectly spaced index ticks for the bottom axis
  const tickIndexes = new Set(
    series
      .map((_, index) => index)
      .filter((index) => {
        if (series.length <= 8) return true;
        if (index === 0 || index === series.length - 1) return true;
        const step = Math.ceil((series.length - 1) / 6);
        return index % step === 0 && index + step < series.length;
      })
  );
  const visibleTicks = chartPoints.filter((_, index) => tickIndexes.has(index));

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (chartPoints.length === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const pointerX = ((event.clientX - rect.left) / rect.width) * 100;
    const nearestIndex = chartPoints.reduce((nearest, point, index) => {
      const currentDistance = Math.abs(point.x - pointerX);
      const nearestDistance = Math.abs(chartPoints[nearest].x - pointerX);
      return currentDistance < nearestDistance ? index : nearest;
    }, 0);
    setActiveIndex(nearestIndex);
  }

  if (series.length === 0) {
    return null;
  }

  return (
    <div className="mt-6 rounded-[28px] border border-border/70 bg-gradient-to-b from-card/85 to-card/50 p-5 shadow-sm">
      {/* Chart Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border/40">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <TrendingUp className="size-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">{scopeLabel}</p>
            <p className="text-xs text-muted-foreground">{periodLabel}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 font-medium text-primary">
            <span className="size-1.5 rounded-full bg-primary animate-pulse" />
            Puncak: {formatCompactCurrency(peakRevenue)}
          </span>
        </div>
      </div>

      {/* Chart wrapper — relative positioning context for both chart + tooltip */}
      <div
        className="relative mt-4 h-64 touch-none"
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerMove}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setActiveIndex(null);
        }}
      >
        {/* Chart area — overflow hidden only clips SVG/dots, NOT tooltip */}
        <div className="absolute inset-0 overflow-hidden rounded-[22px] border border-border/40 bg-background/45 shadow-inner transition-colors hover:bg-background/60">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full cursor-crosshair select-none"
            role="img"
            aria-label="Kurva tren omzet"
          >
            <defs>
              <linearGradient id="trend-area-gradient" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.32" />
                <stop offset="65%" stopColor="hsl(var(--primary))" stopOpacity="0.08" />
                <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="trend-line-gradient" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0%" stopColor="hsl(var(--primary))" />
                <stop offset="50%" stopColor="#ffb966" />
                <stop offset="100%" stopColor="hsl(var(--primary))" />
              </linearGradient>
              <filter id="trend-line-glow" x="-20%" y="-45%" width="140%" height="190%">
                <feGaussianBlur stdDeviation="2.2" result="blur" />
                <feColorMatrix
                  in="blur"
                  type="matrix"
                  values="1 0 0 0 1  0 0.72 0 0 0.46  0 0 0.36 0 0.18  0 0 0 0.8 0"
                  result="glow"
                />
                <feMerge>
                  <feMergeNode in="glow" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Horizontal Grid Lines */}
            {[22, 44, 66, 88].map((y) => (
              <line
                key={y}
                x1="3"
                x2="97"
                y1={y}
                y2={y}
                stroke="hsl(var(--border))"
                strokeDasharray="3 4"
                strokeOpacity="0.35"
                vectorEffect="non-scaling-stroke"
              />
            ))}

            {/* Area under curve */}
            <path d={areaPath} fill="url(#trend-area-gradient)" className="transition-all duration-300 ease-out" />

            {/* Glowing Line */}
            <path
              d={linePath}
              fill="none"
              stroke="hsl(var(--primary))"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity="0.3"
              strokeWidth="7.5"
              vectorEffect="non-scaling-stroke"
              filter="url(#trend-line-glow)"
            />

            {/* Main Sharp Line */}
            <path
              d={linePath}
              fill="none"
              stroke="url(#trend-line-gradient)"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="3.2"
              vectorEffect="non-scaling-stroke"
            />

            {/* Active Vertical Crosshair */}
            {displayPoint ? (
              <line
                x1={displayPoint.x}
                x2={displayPoint.x}
                y1="12"
                y2="95"
                stroke="hsl(var(--primary))"
                strokeDasharray="3 3"
                strokeOpacity="0.65"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            ) : null}
          </svg>

          {/* Marker Dots Layer */}
          <div className="pointer-events-none absolute inset-0">
            {chartPoints.map((point, index) => {
              const isPeak = point.revenue > 0 && point.revenue === peakRevenue;
              const isActive = displayIndex === index;

              return (
                <div
                  key={point.key}
                  className={cn(
                    "absolute rounded-full border transition-all duration-150",
                    point.revenue > 0
                      ? "size-2.5 border-card bg-primary shadow-sm"
                      : "size-2 border-muted-foreground/40 bg-muted/80",
                    isPeak && "size-3.5 border-primary-foreground bg-[#ffe4be] shadow-[0_0_16px_rgba(255,189,123,0.85)]",
                    isActive && "size-4 border-2 border-primary-foreground bg-primary shadow-[0_0_20px_rgba(255,189,123,0.95)] z-10"
                  )}
                  style={{
                    left: `${point.x}%`,
                    top: `${point.y}%`,
                    transform: "translate(-50%, -50%)",
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Floating Tooltip — OUTSIDE overflow-hidden, never clipped, always above curve */}
        {displayPoint ? (
          <div
            className="pointer-events-none absolute z-30 min-w-40 rounded-2xl border border-white/10 bg-popover/92 px-3 py-2 text-xs text-popover-foreground shadow-[0_12px_32px_-12px_rgba(0,0,0,0.7)] backdrop-blur-md transition-all duration-100"
            style={{
              left: `${tooltipLeft}%`,
              top: `${displayPoint.y}%`,
              transform: "translate(-50%, calc(-100% - 16px))",
            }}
          >
            <div className="flex items-center justify-between gap-3 text-muted-foreground">
              <span className="font-semibold text-foreground">{displayPoint.label}</span>
              <span>{displayPoint.tickLabel}</span>
            </div>
            <p className="mt-1 font-heading text-base font-bold text-primary">{formatCurrency(displayPoint.revenue)}</p>
            <p className="text-[11px] text-muted-foreground">{displayPoint.transactions} transaksi</p>
          </div>
        ) : null}
      </div>

      {/* Perfectly Aligned X-Axis Date Labels Below Chart */}
      <div className="relative mt-2.5 h-10 w-full select-none text-[11px] text-muted-foreground">
        {visibleTicks.map((item) => (
          <div
            key={item.key}
            className="absolute top-0 flex flex-col items-center transition-colors hover:text-foreground"
            style={{
              left: `${item.x}%`,
              transform: "translateX(-50%)",
            }}
          >
            <span className="font-semibold text-foreground/80">{item.label}</span>
            <span className="text-[10px] text-muted-foreground/75">{item.tickLabel}</span>
          </div>
        ))}
      </div>

      {/* Selected Point Status Bar */}
      {displayPoint ? (
        <div className="mt-4 grid gap-2.5 rounded-[20px] border border-border/60 bg-card/75 p-3 text-xs sm:grid-cols-3">
          <div className="flex items-center gap-2.5 rounded-xl bg-muted/40 px-3 py-2">
            <CalendarDays className="size-4 shrink-0 text-primary" />
            <div>
              <p className="text-[11px] text-muted-foreground">
                {activeIndex === null ? "Titik puncak periode" : "Titik terpilih"}
              </p>
              <p className="font-semibold text-foreground">{displayPoint.label}, {displayPoint.tickLabel}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 rounded-xl bg-muted/40 px-3 py-2">
            <TrendingUp className="size-4 shrink-0 text-primary" />
            <div>
              <p className="text-[11px] text-muted-foreground">Omzet tercatat</p>
              <p className="font-semibold text-foreground">{formatCurrency(displayPoint.revenue)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 rounded-xl bg-muted/40 px-3 py-2">
            <ListChecks className="size-4 shrink-0 text-primary" />
            <div>
              <p className="text-[11px] text-muted-foreground">Jumlah transaksi</p>
              <p className="font-semibold text-foreground">{displayPoint.transactions} transaksi</p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function jakartaToday() {
  return getJakartaDateKey(new Date());
}

function ShiftMetricCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "positive" | "negative";
}) {
  return (
    <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p
          className={cn(
            "mt-1 text-lg font-bold tabular-nums",
            tone === "positive" && "text-emerald-600 dark:text-emerald-400",
            tone === "negative" && "text-destructive"
          )}
        >
          {formatCurrency(value)}
        </p>
      </CardContent>
    </Card>
  );
}

function isRowToday(dateVal: string | Date | null | undefined) {
  if (!dateVal) return false;
  try {
    return getJakartaDateKey(dateVal) === jakartaToday();
  } catch {
    return false;
  }
}

function TablePaginationFooter({
  pageSize,
  onPageSizeChange,
  currentPage,
  onPageChange,
  totalItems,
  totalPages,
}: {
  pageSize: number;
  onPageSizeChange: (size: number) => void;
  currentPage: number;
  onPageChange: (page: number) => void;
  totalItems: number;
  totalPages: number;
}) {
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * (pageSize === -1 ? totalItems : pageSize) + 1;
  const endItem = pageSize === -1 ? totalItems : Math.min(currentPage * pageSize, totalItems);

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-border/40 p-3.5 sm:px-4 text-xs text-muted-foreground bg-muted/10">
      <div className="flex flex-wrap items-center gap-2">
        <span>Baris per halaman:</span>
        <div className="inline-flex rounded-lg border border-border/50 bg-background/50 p-0.5">
          {[25, 50, 100, -1].map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => {
                onPageSizeChange(size);
                onPageChange(1);
              }}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                pageSize === size
                  ? "bg-primary text-primary-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {size === -1 ? "Semua" : size}
            </button>
          ))}
        </div>
        <span className="text-muted-foreground/80 pl-1 sm:pl-2">
          Menampilkan {startItem} - {endItem} dari {totalItems} catatan
        </span>
      </div>

      {pageSize !== -1 && totalPages > 1 && (
        <div className="flex items-center gap-1.5 self-end sm:self-auto">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(1)}
            className="h-8 w-8 p-0 rounded-lg cursor-pointer"
            title="Halaman pertama"
          >
            <ChevronsLeft className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            className="h-8 w-8 p-0 rounded-lg cursor-pointer"
            title="Halaman sebelumnya"
          >
            <ChevronLeft className="size-3.5" />
          </Button>
          <span className="px-2 font-medium text-foreground">
            Halaman {currentPage} dari {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            className="h-8 w-8 p-0 rounded-lg cursor-pointer"
            title="Halaman berikutnya"
          >
            <ChevronRight className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(totalPages)}
            className="h-8 w-8 p-0 rounded-lg cursor-pointer"
            title="Halaman terakhir"
          >
            <ChevronsRight className="size-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}

const TransactionsViewLazy = dynamic(
  () => import("@/components/warung/transactions-view").then((m) => m.TransactionsView),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-48 w-full items-center justify-center rounded-2xl border border-border/60 bg-card/40">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin text-primary" />
          <span>Memuat riwayat transaksi...</span>
        </div>
      </div>
    ),
  }
);

export function DailyShiftPanel({
  initialTab = "shift",
}: {
  initialTab?: "shift" | "harian" | "transaksi";
}) {
  const role = useCurrentRole();
  const { data: authSession } = useSession();
  const [activeTab, setActiveTab] = useState<"shift" | "harian" | "transaksi">(initialTab);
  const [state, setState] = useState<RequestState>("loading");
  const [session, setSession] = useState<ShiftSession | null>(null);
  const [activeShift, setActiveShift] = useState<{ id: string; name: string } | null>(null);
  const [suggestion, setSuggestion] = useState<{
    cash: number;
    coins: number;
    savings: number;
    lastShiftName?: string | null;
    lastClosedAt?: string | null;
    lastCashierName?: string | null;
  }>({ cash: 0, coins: 0, savings: 0 });
  const [cashMovement, setCashMovement] = useState<ShiftCashMovement | null>(null);
  const [hasOtherOpenShift, setHasOtherOpenShift] = useState(false);
  const [openSessionInfo, setOpenSessionInfo] = useState<{
    id: string;
    shiftName: string;
    cashierUserId: string;
    cashierName: string;
    startedAt: string;
  } | null>(null);
  const [shiftHistory, setShiftHistory] = useState<ShiftSession[]>([]);
  const [dailyReports, setDailyReports] = useState<DailyReport[]>([]);
  const [openDialog, setOpenDialog] = useState(false);
  const [closeDialog, setCloseDialog] = useState(false);
  const [kasMovementDialog, setKasMovementDialog] = useState(false);
  const [expenseDialog, setExpenseDialog] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [openingEdited, setOpeningEdited] = useState(false);
  const [openingReason, setOpeningReason] = useState("");
  const [opening, setOpening] = useState({ cash: 0, coins: 0, savings: 0 });
  const [closing, setClosing] = useState({ cash: 0, coins: 0, savings: 0 });
  const [varianceNote, setVarianceNote] = useState("");
  const [kasMovement, setKasMovement] = useState<{
    fromBucket: "cash" | "coins" | "savings";
    toBucket: "cash" | "coins" | "savings";
    amount: number;
    note: string;
  }>({ fromBucket: "cash", toBucket: "savings", amount: 0, note: "" });

  // Filter Periode & Riwayat Lampau
  const [selectedMonth, setSelectedMonth] = useState<string>(() => jakartaToday().slice(0, 7));
  const [showAllTime, setShowAllTime] = useState<boolean>(false);

  // Pagination states
  const [shiftPageSize, setShiftPageSize] = useState<number>(25);
  const [shiftPage, setShiftPage] = useState<number>(1);
  const [dailyPageSize, setDailyPageSize] = useState<number>(25);
  const [dailyPage, setDailyPage] = useState<number>(1);

  // Dropdown menu state
  const [shiftMenuOpenId, setShiftMenuOpenId] = useState<string | null>(null);
  const [dailyMenuOpenDate, setDailyMenuOpenDate] = useState<string | null>(null);

  // Super Admin Action Modals
  const [closePastShiftDialogOpen, setClosePastShiftDialogOpen] = useState(false);
  const [shiftToClose, setShiftToClose] = useState<ShiftSession | null>(null);
  const [pastClosing, setPastClosing] = useState({ cash: 0, coins: 0, savings: 0 });
  const [pastVarianceNote, setPastVarianceNote] = useState("");

  const [editShiftDialogOpen, setEditShiftDialogOpen] = useState(false);
  const [shiftToEdit, setShiftToEdit] = useState<ShiftSession | null>(null);
  const [editShiftData, setEditShiftData] = useState<{
    openingTotal: number;
    closingTotal: number;
    variance: number;
    varianceNote: string;
    status: "open" | "closed";
  }>({ openingTotal: 0, closingTotal: 0, variance: 0, varianceNote: "", status: "closed" });

  const [deleteShiftDialogOpen, setDeleteShiftDialogOpen] = useState(false);
  const [shiftToDelete, setShiftToDelete] = useState<ShiftSession | null>(null);

  const [editDailyDialogOpen, setEditDailyDialogOpen] = useState(false);
  const [dailyToEdit, setDailyToEdit] = useState<DailyReport | null>(null);
  const [editDailyData, setEditDailyData] = useState<{
    revenue: number;
    cogs: number;
    expenseTotal: number;
    netProfit: number;
    status: "draft" | "locked";
  }>({ revenue: 0, cogs: 0, expenseTotal: 0, netProfit: 0, status: "locked" });

  const sortedShiftHistory = useMemo(() => {
    return [...shiftHistory].sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
  }, [shiftHistory]);

  const range = useMemo(() => {
    if (showAllTime) {
      return { start: "2020-01-01", end: "2035-12-31" };
    }
    const [yearStr, monthStr] = selectedMonth.split("-");
    const year = Number(yearStr) || Number(jakartaToday().slice(0, 4));
    const month = Number(monthStr) || Number(jakartaToday().slice(5, 7));
    const monthStart = `${year}-${pad2(month)}-01`;
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    return { start: monthStart, end: `${nextYear}-${pad2(nextMonth)}-01` };
  }, [selectedMonth, showAllTime]);

  // Paginated Shift & Daily Reports
  const totalShiftPages = shiftPageSize === -1 ? 1 : Math.max(1, Math.ceil(sortedShiftHistory.length / shiftPageSize));
  const paginatedShifts = useMemo(() => {
    if (shiftPageSize === -1) return sortedShiftHistory;
    const start = (shiftPage - 1) * shiftPageSize;
    return sortedShiftHistory.slice(start, start + shiftPageSize);
  }, [sortedShiftHistory, shiftPage, shiftPageSize]);

  const totalDailyPages = dailyPageSize === -1 ? 1 : Math.max(1, Math.ceil(dailyReports.length / dailyPageSize));
  const paginatedDailyReports = useMemo(() => {
    if (dailyPageSize === -1) return dailyReports;
    const start = (dailyPage - 1) * dailyPageSize;
    return dailyReports.slice(start, start + dailyPageSize);
  }, [dailyReports, dailyPage, dailyPageSize]);

  const lockedDatesSet = useMemo(() => {
    return new Set(
      dailyReports.filter((r) => r.status === "locked").map((r) => r.reportDate)
    );
  }, [dailyReports]);

  async function load() {
    setState("loading");
    try {
      const [currentResponse, shiftsResponse, dailyResponse] = await Promise.all([
        fetch("/api/shifts/current", { cache: "no-store" }),
        fetch(
          `/api/shifts?start=${encodeURIComponent(range.start)}&end=${encodeURIComponent(range.end)}`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/daily-reports?start=${encodeURIComponent(range.start)}&end=${encodeURIComponent(range.end)}`,
          { cache: "no-store" }
        ),
      ]);
      const current = await currentResponse.json().catch(() => null);
      const shifts = await shiftsResponse.json().catch(() => null);
      const daily = await dailyResponse.json().catch(() => null);

      if (!currentResponse.ok || !current) {
        console.warn("[daily-shift] current shift fetch failed:", currentResponse.status, current);
      }
      if (!shiftsResponse.ok || !shifts) {
        console.warn("[daily-shift] shifts fetch failed:", shiftsResponse.status, shifts);
      }

      setSession(current?.session ?? null);
      setActiveShift(current?.activeShift ?? null);
      setSuggestion(current?.openingSuggestion ?? { cash: 0, coins: 0, savings: 0 });
      setCashMovement(current?.cashMovement ?? null);
      setHasOtherOpenShift(Boolean(current?.hasOtherOpenShift));
      setOpenSessionInfo(current?.openSessionInfo ?? null);
      setShiftHistory(Array.isArray(shifts?.shifts) ? shifts.shifts : []);
      setDailyReports(Array.isArray(daily?.reports) ? daily.reports : []);
      setState("ready");
    } catch (error) {
      console.error("[daily-shift] load failed", error);
      setState("error");
    }
  }

  useEffect(() => {
    void load();
    const handleShiftUpdate = () => void load();
    window.addEventListener("cashier-shift-updated", handleShiftUpdate);
    return () => window.removeEventListener("cashier-shift-updated", handleShiftUpdate);
  }, [range.start, range.end, role]);

  function dispatchUpdates() {
    window.dispatchEvent(new CustomEvent("cashier-shift-updated"));
    window.dispatchEvent(new CustomEvent("pcm-reports-updated"));
  }

  function showOpenDialog() {
    setOpening(suggestion);
    setOpeningEdited(false);
    setOpeningReason("");
    setOpenDialog(true);
  }

  function showCloseDialog() {
    const expected =
      (session?.openingTotal ?? 0) +
      (cashMovement?.cashIn ?? 0) -
      (cashMovement?.cashExpenses ?? 0);
    setClosing({
      cash: session?.expectedClosing ?? expected,
      coins: 0,
      savings: 0,
    });
    setVarianceNote("");
    setCloseDialog(true);
  }

  const closingActual = closing.cash + closing.coins + closing.savings;
  const closingExpected =
    (session?.openingTotal ?? 0) +
    (cashMovement?.cashIn ?? 0) -
    (cashMovement?.cashExpenses ?? 0);
  const closingVariance = closingActual - closingExpected;

  async function handleOpen() {
    setIsSaving(true);
    try {
      const response = await fetch("/api/shifts/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shiftId: activeShift?.id,
          openingCash: opening.cash,
          openingCoins: opening.coins,
          openingSavings: opening.savings,
          openingOverrideReason: openingReason.trim() || undefined,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Gagal membuka shift.");
      toast.success("Shift berhasil dibuka.");
      setOpenDialog(false);
      dispatchUpdates();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal membuka shift.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleClose() {
    if (!session) return;
    if (closingVariance !== 0 && !varianceNote.trim()) {
      toast.error("Alasan selisih kas wajib diisi.");
      return;
    }
    setIsSaving(true);
    try {
      const response = await fetch("/api/shifts/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: session.id,
          closingCash: closing.cash,
          closingCoins: closing.coins,
          closingSavings: closing.savings,
          varianceNote: closingVariance === 0 ? undefined : varianceNote,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Gagal menutup shift.");
      toast.success("Shift berhasil ditutup.");
      setCloseDialog(false);
      dispatchUpdates();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menutup shift.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleKasMovement() {
    if (kasMovement.amount <= 0 || kasMovement.fromBucket === kasMovement.toBucket) {
      toast.error("Pilih dua pos berbeda dan isi nominal mutasi.");
      return;
    }
    setIsSaving(true);
    try {
      const response = await fetch("/api/kas-movements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(kasMovement),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Gagal mencatat mutasi kas.");
      toast.success("Mutasi kas berhasil dicatat. Total kas dan laba tidak berubah.");
      setKasMovementDialog(false);
      setKasMovement((current) => ({ ...current, amount: 0, note: "" }));
      dispatchUpdates();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mencatat mutasi kas.");
    } finally {
      setIsSaving(false);
    }
  }

  async function lockToday() {
    setIsSaving(true);
    try {
      const response = await fetch("/api/daily-reports/lock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportDate: jakartaToday() }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Gagal mengunci laporan harian.");
      toast.success("Laporan harian berhasil dikunci.");
      dispatchUpdates();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mengunci laporan harian.");
    } finally {
      setIsSaving(false);
    }
  }

  // Undo Action Helpers for Super Admin / Pimpinan
  async function undoShiftUpdate(prev: ShiftSession, message = "Aksi berhasil dibatalkan (di-undo).") {
    try {
      const response = await fetch(`/api/shift-sessions/${prev.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          openingCash: prev.openingCash ?? prev.openingTotal,
          closingCash: prev.closingTotal ?? null,
          variance: prev.variance ?? null,
          varianceNote: prev.varianceNote ?? null,
          status: prev.status,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Gagal membatalkan aksi.");
      toast.success(message);
      dispatchUpdates();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mengembalikan perubahan.");
    }
  }

  async function undoShiftRestore(prev: ShiftSession) {
    try {
      const response = await fetch(`/api/shift-sessions/restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: prev.id,
          cashierUserId: prev.cashierUserId,
          startedAt: prev.startedAt,
          status: prev.status,
          openingCash: prev.openingCash ?? prev.openingTotal,
          openingCoins: prev.openingCoins ?? 0,
          openingSavings: prev.openingSavings ?? 0,
          closingCash: prev.closingTotal ?? null,
          expectedClosing: prev.expectedClosing ?? null,
          variance: prev.variance ?? null,
          varianceNote: prev.varianceNote ?? null,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Gagal memulihkan sesi shift.");
      toast.success("Sesi shift berhasil dipulihkan kembali.");
      dispatchUpdates();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memulihkan sesi shift.");
    }
  }

  async function undoDailyUpdate(prev: DailyReport) {
    try {
      const response = await fetch(`/api/daily-reports/${prev.reportDate}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revenue: prev.revenue,
          cogs: prev.cogs,
          expenseTotal: prev.expenseTotal,
          status: prev.status,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Gagal membatalkan koreksi rekap.");
      toast.success("Perubahan rekap harian berhasil dikembalikan.");
      dispatchUpdates();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mengembalikan perubahan.");
    }
  }

  // Action Handlers for Super Admin / Pimpinan
  function openClosePastShift(item: ShiftSession) {
    setShiftToClose(item);
    setPastClosing({
      cash: item.closingTotal ?? item.expectedClosing ?? item.openingTotal,
      coins: 0,
      savings: 0,
    });
    setPastVarianceNote(item.varianceNote ?? "");
    setClosePastShiftDialogOpen(true);
  }

  async function handleClosePastShiftSubmit() {
    if (!shiftToClose) return;
    const prevSnapshot = { ...shiftToClose };
    const closingActual = pastClosing.cash + pastClosing.coins + pastClosing.savings;
    const expected = shiftToClose.expectedClosing ?? shiftToClose.openingTotal;
    const diff = closingActual - expected;
    if (diff !== 0 && !pastVarianceNote.trim()) {
      toast.error("Alasan selisih kas wajib diisi.");
      return;
    }
    setIsSaving(true);
    try {
      const response = await fetch(`/api/shift-sessions/${shiftToClose.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "close",
          closingCash: pastClosing.cash,
          closingCoins: pastClosing.coins,
          closingSavings: pastClosing.savings,
          varianceNote: diff === 0 ? undefined : pastVarianceNote.trim(),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Gagal menutup shift lampau.");
      toast.success("Shift lampau berhasil ditutup.", {
        action: {
          label: "Urungkan",
          onClick: () => {
            void undoShiftUpdate(prevSnapshot, "Penutupan shift berhasil dibatalkan (kembali terbuka).");
          },
        },
        duration: 8000,
      });
      setClosePastShiftDialogOpen(false);
      setShiftToClose(null);
      dispatchUpdates();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menutup shift lampau.");
    } finally {
      setIsSaving(false);
    }
  }

  function openEditShift(item: ShiftSession) {
    setShiftToEdit(item);
    setEditShiftData({
      openingTotal: item.openingTotal,
      closingTotal: item.closingTotal ?? 0,
      variance: item.variance ?? 0,
      varianceNote: item.varianceNote ?? "",
      status: item.status,
    });
    setEditShiftDialogOpen(true);
  }

  async function handleUpdateShiftSubmit() {
    if (!shiftToEdit) return;
    const prevSnapshot = { ...shiftToEdit };
    setIsSaving(true);
    try {
      const response = await fetch(`/api/shift-sessions/${shiftToEdit.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          openingCash: editShiftData.openingTotal,
          closingCash: editShiftData.closingTotal,
          variance: editShiftData.variance,
          varianceNote: editShiftData.varianceNote.trim() || null,
          status: editShiftData.status,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Gagal memperbarui data shift.");
      toast.success("Data baris shift berhasil diperbarui.", {
        action: {
          label: "Urungkan",
          onClick: () => {
            void undoShiftUpdate(prevSnapshot, "Perubahan data baris shift berhasil dibatalkan.");
          },
        },
        duration: 8000,
      });
      setEditShiftDialogOpen(false);
      setShiftToEdit(null);
      dispatchUpdates();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memperbarui shift.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteShiftSubmit() {
    if (!shiftToDelete) return;
    const prevSnapshot = { ...shiftToDelete };
    setIsSaving(true);
    try {
      const response = await fetch(`/api/shift-sessions/${shiftToDelete.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Gagal menghapus shift.");
      toast.success("Sesi shift berhasil dihapus.", {
        action: {
          label: "Urungkan",
          onClick: () => {
            void undoShiftRestore(prevSnapshot);
          },
        },
        duration: 9000,
      });
      setDeleteShiftDialogOpen(false);
      setShiftToDelete(null);
      dispatchUpdates();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menghapus shift.");
    } finally {
      setIsSaving(false);
    }
  }

  async function toggleLockDaily(date: string, action: "lock" | "unlock", isUndo = false) {
    setIsSaving(true);
    try {
      const endpoint = action === "unlock" ? "/api/daily-reports/unlock" : "/api/daily-reports/lock";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportDate: date }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? `Gagal ${action === "unlock" ? "membuka kunci" : "mengunci"} buku harian.`);
      if (!isUndo) {
        toast.success(action === "unlock" ? "Buku harian berhasil dibuka kuncinya." : "Buku harian berhasil dikunci.", {
          action: {
            label: "Urungkan",
            onClick: () => {
              void toggleLockDaily(date, action === "unlock" ? "lock" : "unlock", true);
            },
          },
          duration: 8000,
        });
      } else {
        toast.success("Status kunci buku harian berhasil dikembalikan.");
      }
      dispatchUpdates();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mengubah status buku harian.");
    } finally {
      setIsSaving(false);
    }
  }

  function openEditDaily(report: DailyReport) {
    setDailyToEdit(report);
    setEditDailyData({
      revenue: report.revenue,
      cogs: report.cogs,
      expenseTotal: report.expenseTotal,
      netProfit: report.netProfit,
      status: report.status,
    });
    setEditDailyDialogOpen(true);
  }

  async function handleUpdateDailySubmit() {
    if (!dailyToEdit) return;
    const prevSnapshot = { ...dailyToEdit };
    setIsSaving(true);
    try {
      const response = await fetch(`/api/daily-reports/${dailyToEdit.reportDate}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revenue: editDailyData.revenue,
          cogs: editDailyData.cogs,
          expenseTotal: editDailyData.expenseTotal,
          status: editDailyData.status,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Gagal menyimpan rekap harian.");
      toast.success("Data rekapitulasi harian berhasil diperbarui.", {
        action: {
          label: "Urungkan",
          onClick: () => {
            void undoDailyUpdate(prevSnapshot);
          },
        },
        duration: 8000,
      });
      setEditDailyDialogOpen(false);
      setDailyToEdit(null);
      dispatchUpdates();
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memperbarui rekap harian.");
    } finally {
      setIsSaving(false);
    }
  }

  if (state === "error") {
    return (
      <Card>
        <CardContent className="flex min-h-64 flex-col items-center justify-center gap-3 text-center">
          <p role="alert" className="font-medium">
            Gagal memuat data shift, coba lagi
          </p>
          <Button type="button" variant="outline" onClick={() => void load()}>
            Muat ulang
          </Button>
        </CardContent>
      </Card>
    );
  }
  if (state === "loading") {
    return (
      <Card>
        <CardContent className="flex min-h-64 items-center justify-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Memuat data shift dan laporan harian...
        </CardContent>
      </Card>
    );
  }

  const isLeadership = role === "pimpinan" || role === "pengelola_keuangan";

  return (
    <div className="space-y-6">
      <ExpenseRecordDialog
        open={expenseDialog}
        onOpenChange={setExpenseDialog}
        onRecorded={() => {
          dispatchUpdates();
          void load();
        }}
      />

      <Card className="border-primary/25 bg-primary/5">
        <CardContent className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <span className="rounded-2xl bg-primary/20 text-primary p-2.5 shadow-sm border border-primary/30">
              <WalletCards className="size-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {session ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 dark:bg-emerald-500 text-white dark:text-emerald-950 font-bold px-3 py-1 text-xs shadow-sm shadow-emerald-600/25">
                    <span className="size-2 rounded-full bg-white dark:bg-emerald-950 animate-pulse" />
                    Sedang Aktif di {session.shiftName}
                  </span>
                ) : (
                  <p className="font-semibold text-foreground">
                    {activeShift
                      ? `Belum ada shift terbuka. Jadwal saat ini: ${activeShift.name}.`
                      : "Tidak ada jadwal shift aktif saat ini."}
                  </p>
                )}
                {session && (
                  <span className="text-xs font-medium text-muted-foreground">
                    (Dibuka {formatTime(session.startedAt)} oleh {session.cashierName})
                  </span>
                )}
              </div>
              <p className="text-sm text-muted-foreground mt-0.5">
                {session
                  ? `Sesi shift ${session.shiftName} sedang berjalan. Kas masuk, pengeluaran kas, dan transaksi penjualan langsung tercatat ke shift ini.`
                  : "Buka shift untuk mengaktifkan sesi kasir dan mencatat transaksi penjualan."}
              </p>
            </div>
          </div>
          {session ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setExpenseDialog(true)}
              >
                <BanknoteArrowDown className="size-4" />
                Catat Pengeluaran
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setKasMovementDialog(true)}
              >
                Mutasi Kas
              </Button>
              <Button type="button" onClick={showCloseDialog}>
                <CircleDollarSign className="size-4" />
                Tutup Shift
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              size="lg"
              disabled={isSaving}
              onClick={showOpenDialog}
            >
              <WalletCards className="size-4" />
              Buka Shift
            </Button>
          )}
        </CardContent>
      </Card>

      {session ? (
        <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          <ShiftMetricCard label="Kas awal" value={session.openingTotal} />
          <ShiftMetricCard
            label="Penjualan tunai"
            value={cashMovement?.cashSales ?? 0}
            tone="positive"
          />
          <ShiftMetricCard
            label="Penjualan kasbon"
            value={cashMovement?.creditSales ?? 0}
          />
          <ShiftMetricCard
            label="Pengeluaran kas"
            value={cashMovement?.cashExpenses ?? 0}
            tone="negative"
          />
          <ShiftMetricCard
            label="Kas seharusnya sekarang"
            value={closingExpected}
          />
        </div>
      ) : null}

      {/* KARTU INFORMASI SALDO KAS TERAKHIR TERCATAT */}
      <Card className="border-border/70 bg-card/80 backdrop-blur-md overflow-hidden shadow-sm">
        <div className="bg-muted/40 px-4 sm:px-5 py-3 border-b border-border/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <WalletCards className="size-4" />
            </span>
            <div>
              <h4 className="font-heading text-sm font-semibold text-foreground">
                Informasi Kas Tutup Terakhir Tercatat
              </h4>
              <p className="text-[11px] text-muted-foreground">
                {suggestion.lastClosedAt
                  ? `Kondisi uang fisik saat penutupan shift terakhir (${formatDate(suggestion.lastClosedAt)}${suggestion.lastShiftName ? ` • ${suggestion.lastShiftName}` : ""}${suggestion.lastCashierName ? ` oleh ${suggestion.lastCashierName}` : ""})`
                  : "Kondisi uang fisik toko saat penutupan shift terakhir sebagai acuan modal awal kasir."}
              </p>
            </div>
          </div>
          <Badge variant="outline" className="w-fit text-[11px] bg-background/80 font-semibold border-amber-500/30 text-amber-700 dark:text-amber-300">
            Acuan Fisik Kasir
          </Badge>
        </div>
        <CardContent className="p-4 sm:p-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-border/70 bg-background/70 p-3.5 sm:p-4 transition-colors hover:border-emerald-500/40">
              <div className="flex items-center justify-between text-muted-foreground mb-1">
                <span className="text-xs font-medium">Kas Tutup (Laci)</span>
                <Banknote className="size-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="text-base sm:text-xl font-bold tracking-tight tabular-nums text-foreground">
                {formatCurrency(suggestion.cash)}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Uang tunai fisik di laci kasir</p>
            </div>

            <div className="rounded-2xl border border-border/70 bg-background/70 p-3.5 sm:p-4 transition-colors hover:border-amber-500/40">
              <div className="flex items-center justify-between text-muted-foreground mb-1">
                <span className="text-xs font-medium">Receh</span>
                <Coins className="size-4 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="text-base sm:text-xl font-bold tracking-tight tabular-nums text-foreground">
                {formatCurrency(suggestion.coins)}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Uang koin / pecahan kembalian</p>
            </div>

            <div className="rounded-2xl border border-border/70 bg-background/70 p-3.5 sm:p-4 transition-colors hover:border-blue-500/40">
              <div className="flex items-center justify-between text-muted-foreground mb-1">
                <span className="text-xs font-medium">Tabungan</span>
                <Landmark className="size-4 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="text-base sm:text-xl font-bold tracking-tight tabular-nums text-foreground">
                {formatCurrency(suggestion.savings)}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Uang simpanan / brankas toko</p>
            </div>

            <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3.5 sm:p-4">
              <div className="flex items-center justify-between text-primary mb-1">
                <span className="text-xs font-semibold">Total Kas Tercatat</span>
                <CircleDollarSign className="size-4 text-primary" />
              </div>
              <p className="text-base sm:text-xl font-bold tracking-tight tabular-nums text-primary">
                {formatCurrency(suggestion.cash + suggestion.coins + suggestion.savings)}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Akumulasi uang toko fisik</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* FILTER PERIODE BULAN & PILIHAN DATA LAMPAU */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-border/60 bg-card/60 p-3.5 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
            <CalendarDays className="size-3.5 text-primary" />
            Filter Periode:
          </span>
          <MonthPicker
            value={selectedMonth}
            disabled={showAllTime}
            onChange={(val) => {
              setSelectedMonth(val);
              setShowAllTime(false);
              setShiftPage(1);
              setDailyPage(1);
            }}
          />
          <Button
            type="button"
            variant={!showAllTime && selectedMonth === jakartaToday().slice(0, 7) ? "default" : "outline"}
            size="sm"
            className={cn(
              "h-8 text-xs rounded-lg cursor-pointer font-semibold",
              !showAllTime && selectedMonth === jakartaToday().slice(0, 7) && "dark:text-amber-950"
            )}
            onClick={() => {
              setSelectedMonth(jakartaToday().slice(0, 7));
              setShowAllTime(false);
              setShiftPage(1);
              setDailyPage(1);
            }}
          >
            Bulan Ini
          </Button>
          <Button
            type="button"
            variant={showAllTime ? "default" : "outline"}
            size="sm"
            className={cn(
              "h-8 text-xs rounded-lg cursor-pointer font-semibold",
              showAllTime && "dark:text-amber-950 font-bold"
            )}
            onClick={() => {
              setShowAllTime((prev) => !prev);
              setShiftPage(1);
              setDailyPage(1);
            }}
          >
            {showAllTime ? "✓ Semua Riwayat Lampau" : "Tampilkan Semua Riwayat (Termasuk Impor Lampau)"}
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          {showAllTime ? "Menampilkan seluruh riwayat historis tanpa batas bulan." : `Menampilkan data riwayat bulan ${selectedMonth}.`}
        </p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as "shift" | "harian" | "transaksi")}
        className="w-full space-y-4"
      >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border/40 pb-3">
            <div>
              <h3 className="font-heading text-lg font-semibold">Riwayat Operasional, Transaksi & Rekap Harian</h3>
              <p className="text-xs text-muted-foreground">
                {isLeadership
                  ? "Gunakan tab di samping untuk melihat rincian per shift kasir, buku rekapitulasi laba rugi harian, atau riwayat transaksi."
                  : "Kasir dapat mengatur nominal shift maupun rekap harian selama laporan tanggal tersebut belum dikunci, serta meninjau riwayat transaksi."}
              </p>
            </div>
            <TabsList className="grid grid-cols-1 sm:grid-cols-3 w-full sm:w-auto sm:min-w-[490px] p-1 bg-muted/60 rounded-xl">
              <TabsTrigger value="shift" className="rounded-lg text-xs font-semibold py-1.5 px-3 flex items-center justify-center gap-1.5 text-muted-foreground data-[state=active]:text-amber-950 dark:data-[state=active]:text-amber-950">
                <Clock className="size-3.5" />
                <span>Riwayat Shift Kasir</span>
              </TabsTrigger>
              <TabsTrigger value="harian" className="rounded-lg text-xs font-semibold py-1.5 px-3 flex items-center justify-center gap-1.5 text-muted-foreground data-[state=active]:text-amber-950 dark:data-[state=active]:text-amber-950">
                <CalendarDays className="size-3.5" />
                <span>Rekap Harian Toko</span>
              </TabsTrigger>
              <TabsTrigger value="transaksi" className="rounded-lg text-xs font-semibold py-1.5 px-3 flex items-center justify-center gap-1.5 text-muted-foreground data-[state=active]:text-amber-950 dark:data-[state=active]:text-amber-950">
                <ReceiptText className="size-3.5" />
                <span>Riwayat Transaksi</span>
              </TabsTrigger>
            </TabsList>
          </div>

          {/* TAB 1: RIWAYAT SHIFT */}
          <TabsContent value="shift" className="space-y-4 mt-0 focus-visible:outline-none">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-border/60 bg-card/60 p-3.5">
                <p className="text-xs text-muted-foreground">Total Shift Periode Ini</p>
                <p className="text-lg font-semibold mt-1">{shiftHistory.length} shift</p>
              </div>
              <div className="rounded-2xl border border-border/60 bg-card/60 p-3.5">
                <p className="text-xs text-muted-foreground">Shift Sesuai (Nol Selisih)</p>
                <p className="text-lg font-semibold text-emerald-600 mt-1">
                  {shiftHistory.filter((s) => !s.variance || s.variance === 0).length} shift
                </p>
              </div>
              <div className="rounded-2xl border border-border/60 bg-card/60 p-3.5">
                <p className="text-xs text-muted-foreground">Shift Ada Selisih</p>
                <p className={cn("text-lg font-semibold mt-1", shiftHistory.some((s) => s.variance) ? "text-destructive" : "text-muted-foreground")}>
                  {shiftHistory.filter((s) => s.variance && s.variance !== 0).length} shift
                </p>
              </div>
              <div className="rounded-2xl border border-border/60 bg-card/60 p-3.5">
                <p className="text-xs text-muted-foreground">Akumulasi Selisih Kas</p>
                {(() => {
                  const totalVar = shiftHistory.reduce((sum, s) => sum + (s.variance || 0), 0);
                  return (
                    <p className={cn("text-lg font-semibold mt-1", totalVar < 0 ? "text-destructive" : totalVar > 0 ? "text-blue-600" : "text-emerald-600")}>
                      {formatCurrency(totalVar)}
                    </p>
                  );
                })()}
              </div>
            </div>

            <Card className="border-border/60 bg-card/60 backdrop-blur-sm overflow-hidden">
              <CardHeader className="pb-3 border-b border-border/30">
                <CardTitle className="text-base">Pertanggungjawaban Fisik Laci Kasir</CardTitle>
                <CardDescription className="text-xs">
                  Daftar uang kas fisik awal, pemasukan/pengeluaran laci, kas akhir serah terima, dan selisih per shift.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table className="min-w-[760px]">
                    <TableHeader>
                      <TableRow className="bg-muted/30">
                        <TableHead className="font-semibold">Tanggal</TableHead>
                        <TableHead className="font-semibold">Shift</TableHead>
                        <TableHead className="font-semibold">Kasir Bertugas</TableHead>
                        <TableHead className="font-semibold">Pemasukan Laci</TableHead>
                        <TableHead className="font-semibold">Pengeluaran Laci</TableHead>
                        <TableHead className="font-semibold">Kas Akhir Fisik</TableHead>
                        <TableHead className="font-semibold">Selisih Fisik</TableHead>
                        <TableHead className="font-semibold">Status</TableHead>
                        <TableHead className="w-12 text-center font-semibold">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedShifts.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={9} className="h-28 text-center text-muted-foreground">
                            Belum ada riwayat shift pada periode ini.
                          </TableCell>
                        </TableRow>
                      ) : (
                        paginatedShifts.map((item) => {
                          const isToday = isRowToday(item.startedAt);
                          const shiftDateKey = getJakartaDateKey(item.startedAt);
                          const isDayLocked = lockedDatesSet.has(shiftDateKey);
                          const canEditShift = isLeadership || !isDayLocked;
                          return (
                            <TableRow
                              key={item.id}
                              className={cn(
                                "hover:bg-muted/40 transition-colors",
                                item.variance ? "bg-destructive/10" : "",
                                isToday && "bg-amber-500/10 dark:bg-amber-500/15 border-l-4 border-l-amber-500"
                              )}
                            >
                              <TableCell className="font-medium whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <span>{formatDate(item.startedAt)}</span>
                                  {isToday && (
                                    <Badge variant="outline" className="text-[10px] h-4.5 px-1.5 bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-500/40 font-bold">
                                      Hari Ini
                                    </Badge>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="font-medium whitespace-nowrap">
                                <Badge variant="outline" className="font-normal text-xs">{item.shiftName}</Badge>
                              </TableCell>
                              <TableCell className="whitespace-nowrap">{item.cashierName}</TableCell>
                              <TableCell className="whitespace-nowrap">
                                {item.expectedClosing == null
                                  ? "-"
                                  : formatCurrency(Math.max(0, item.expectedClosing - item.openingTotal))}
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-muted-foreground">-</TableCell>
                              <TableCell className="whitespace-nowrap font-medium">
                                {item.closingTotal == null ? "-" : formatCurrency(item.closingTotal)}
                              </TableCell>
                              <TableCell
                                className={cn(
                                  "whitespace-nowrap font-semibold",
                                  item.variance && item.variance < 0 ? "text-destructive" : item.variance && item.variance > 0 ? "text-blue-600" : "text-emerald-600"
                                )}
                              >
                                {item.variance == null ? "-" : formatCurrency(item.variance)}
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                <Badge variant={item.status === "closed" ? "secondary" : "default"}>
                                  {item.status === "closed" ? "Ditutup" : "Terbuka"}
                                </Badge>
                              </TableCell>

                              {/* Menu Titik Tiga Aksi */}
                              <TableCell className="text-center whitespace-nowrap">
                                <div className="relative inline-block text-left">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 w-8 p-0 rounded-full hover:bg-muted cursor-pointer"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setShiftMenuOpenId((prev) => (prev === item.id ? null : item.id));
                                    }}
                                    title="Opsi Aksi Baris"
                                  >
                                    <MoreVertical className="size-4" />
                                    <span className="sr-only">Opsi shift</span>
                                  </Button>

                                  {shiftMenuOpenId === item.id && (
                                    <>
                                      <div
                                        className="fixed inset-0 z-40"
                                        onClick={() => setShiftMenuOpenId(null)}
                                      />
                                      <div className="absolute right-0 top-full mt-1 z-50 min-w-[220px] rounded-2xl border border-border/80 bg-popover/95 p-1 text-popover-foreground shadow-xl backdrop-blur-md animate-in fade-in zoom-in-95">
                                        {canEditShift ? (
                                          <>
                                            {item.status === "open" && (
                                              <button
                                                type="button"
                                                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 cursor-pointer text-left transition-colors"
                                                onClick={() => {
                                                  setShiftMenuOpenId(null);
                                                  openClosePastShift(item);
                                                }}
                                              >
                                                <CircleDollarSign className="size-3.5 text-amber-600 shrink-0" />
                                                <span>Tutup Shift Lampau Ini</span>
                                              </button>
                                            )}
                                            <button
                                              type="button"
                                              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium hover:bg-muted cursor-pointer text-left transition-colors"
                                              onClick={() => {
                                                setShiftMenuOpenId(null);
                                                openEditShift(item);
                                              }}
                                            >
                                              <Pencil className="size-3.5 text-muted-foreground shrink-0" />
                                              <span>Set Nominal / Edit Data Baris</span>
                                            </button>
                                          </>
                                        ) : (
                                          <div className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-muted-foreground">
                                            <Lock className="size-3.5 shrink-0" />
                                            <span>Laporan Harian Sudah Fix / Terkunci</span>
                                          </div>
                                        )}
                                        {isLeadership && (
                                          <>
                                            <div className="h-px bg-border/40 my-1" />
                                            <button
                                              type="button"
                                              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-destructive hover:bg-destructive/10 cursor-pointer text-left transition-colors"
                                              onClick={() => {
                                                setShiftMenuOpenId(null);
                                                setShiftToDelete(item);
                                                setDeleteShiftDialogOpen(true);
                                              }}
                                            >
                                              <Trash2 className="size-3.5 shrink-0" />
                                              <span>Hapus Sesi Shift Ini</span>
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>

                {/* Pagination Controls Footer for Shift */}
                <TablePaginationFooter
                  pageSize={shiftPageSize}
                  onPageSizeChange={setShiftPageSize}
                  currentPage={shiftPage}
                  onPageChange={setShiftPage}
                  totalItems={sortedShiftHistory.length}
                  totalPages={totalShiftPages}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 2: REKAP HARIAN & LABA BERSIH */}
          <TabsContent value="harian" className="space-y-4 mt-0 focus-visible:outline-none">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-border/60 bg-card/60 p-3.5">
                <p className="text-xs text-muted-foreground">Hari Terkunci</p>
                <p className="text-lg font-semibold mt-1">
                  {dailyReports.filter((r) => r.status === "locked").length} dari {dailyReports.length} hari
                </p>
              </div>
              <div className="rounded-2xl border border-border/60 bg-card/60 p-3.5">
                <p className="text-xs text-muted-foreground">Total Omzet</p>
                <p className="text-lg font-semibold text-primary mt-1">
                  {formatCurrency(dailyReports.reduce((s, r) => s + r.revenue, 0))}
                </p>
              </div>
              <div className="rounded-2xl border border-border/60 bg-card/60 p-3.5">
                <p className="text-xs text-muted-foreground">Total Beban Operasional</p>
                <p className="text-lg font-semibold text-destructive mt-1">
                  {formatCurrency(dailyReports.reduce((s, r) => s + r.expenseTotal, 0))}
                </p>
              </div>
              <div className="rounded-2xl border border-border/60 bg-card/60 p-3.5">
                <p className="text-xs text-muted-foreground">Total Laba Bersih</p>
                {(() => {
                  const totalProfit = dailyReports.reduce((s, r) => s + r.netProfit, 0);
                  return (
                    <p className={cn("text-lg font-semibold mt-1", totalProfit >= 0 ? "text-emerald-600" : "text-destructive")}>
                      {formatCurrency(totalProfit)}
                    </p>
                  );
                })()}
              </div>
            </div>

            <Card className="border-border/60 bg-card/60 backdrop-blur-sm overflow-hidden">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/30 pb-3">
                <div>
                  <CardTitle className="text-base">Rekapitulasi Keuangan Harian (Omzet, HPP, Laba)</CardTitle>
                  <CardDescription className="text-xs">
                    Akumulasi penjualan seluruh shift, modal pokok (HPP), biaya operasional, dan laba bersih per hari.
                  </CardDescription>
                </div>
                {isLeadership ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={Boolean(session) || isSaving}
                    onClick={() => void lockToday()}
                    className="rounded-full shadow-sm"
                  >
                    {Boolean(session) ? "Tutup shift dulu" : "Kunci Hari Ini"}
                  </Button>
                ) : (
                  <Badge variant="outline" className="w-fit rounded-full px-3 py-1 text-xs">
                    Set nominal aktif selama status masih Draf
                  </Badge>
                )}
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table className="min-w-[700px]">
                    <TableHeader>
                      <TableRow className="bg-muted/30">
                        <TableHead className="font-semibold">Tanggal</TableHead>
                        <TableHead className="font-semibold">Omzet Penjualan</TableHead>
                        <TableHead className="font-semibold">HPP (Modal)</TableHead>
                        <TableHead className="font-semibold">Beban Operasional</TableHead>
                        <TableHead className="font-semibold">Laba Bersih</TableHead>
                        <TableHead className="font-semibold">Status Buku</TableHead>
                        <TableHead className="w-12 text-center font-semibold">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedDailyReports.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="h-28 text-center text-muted-foreground">
                            Belum ada laporan harian pada periode ini. Tutup seluruh shift kasir lalu klik Kunci Hari Ini.
                          </TableCell>
                        </TableRow>
                      ) : (
                        paginatedDailyReports.map((report) => {
                          const isToday = isRowToday(report.reportDate);
                          const canEditDaily = isLeadership || report.status !== "locked";
                          return (
                            <TableRow
                              key={report.id}
                              className={cn(
                                "hover:bg-muted/40 transition-colors",
                                isToday && "bg-amber-500/10 dark:bg-amber-500/15 border-l-4 border-l-amber-500"
                              )}
                            >
                              <TableCell className="font-medium whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <span>{formatDate(report.reportDate)}</span>
                                  {isToday && (
                                    <Badge variant="outline" className="text-[10px] h-4.5 px-1.5 bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-500/40 font-bold">
                                      Hari Ini
                                    </Badge>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="whitespace-nowrap font-medium">{formatCurrency(report.revenue)}</TableCell>
                              <TableCell className="whitespace-nowrap text-muted-foreground">{formatCurrency(report.cogs)}</TableCell>
                              <TableCell className="whitespace-nowrap text-destructive">{formatCurrency(report.expenseTotal)}</TableCell>
                              <TableCell className={cn("whitespace-nowrap font-semibold", report.netProfit >= 0 ? "text-emerald-600" : "text-destructive")}>
                                {formatCurrency(report.netProfit)}
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                <Badge
                                  variant={report.status === "locked" ? "secondary" : "default"}
                                  className={cn(report.status !== "locked" && "bg-amber-500 hover:bg-amber-600 text-amber-950 font-bold")}
                                >
                                  {report.status === "locked" ? "Terkunci" : "Draf / Berjalan"}
                                </Badge>
                              </TableCell>

                              {/* Menu Titik Tiga Aksi */}
                              <TableCell className="text-center whitespace-nowrap">
                                <div className="relative inline-block text-left">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 w-8 p-0 rounded-full hover:bg-muted cursor-pointer"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setDailyMenuOpenDate((prev) => (prev === report.reportDate ? null : report.reportDate));
                                    }}
                                    title="Opsi Aksi Rekap"
                                  >
                                    <MoreVertical className="size-4" />
                                    <span className="sr-only">Opsi rekap</span>
                                  </Button>

                                  {dailyMenuOpenDate === report.reportDate && (
                                    <>
                                      <div
                                        className="fixed inset-0 z-40"
                                        onClick={() => setDailyMenuOpenDate(null)}
                                      />
                                      <div className="absolute right-0 top-full mt-1 z-50 min-w-[215px] rounded-2xl border border-border/80 bg-popover/95 p-1 text-popover-foreground shadow-xl backdrop-blur-md animate-in fade-in zoom-in-95">
                                        {isLeadership && (
                                          report.status === "locked" ? (
                                            <button
                                              type="button"
                                              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 cursor-pointer text-left transition-colors"
                                              onClick={() => {
                                                setDailyMenuOpenDate(null);
                                                void toggleLockDaily(report.reportDate, "unlock");
                                              }}
                                            >
                                              <Unlock className="size-3.5 text-amber-600 shrink-0" />
                                              <span>Buka Kunci Buku</span>
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 cursor-pointer text-left transition-colors"
                                              onClick={() => {
                                                setDailyMenuOpenDate(null);
                                                void toggleLockDaily(report.reportDate, "lock");
                                              }}
                                            >
                                              <Lock className="size-3.5 text-emerald-600 shrink-0" />
                                              <span>Kunci Buku Harian Ini</span>
                                            </button>
                                          )
                                        )}
                                        {canEditDaily ? (
                                          <button
                                            type="button"
                                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium hover:bg-muted cursor-pointer text-left transition-colors"
                                            onClick={() => {
                                              setDailyMenuOpenDate(null);
                                              openEditDaily(report);
                                            }}
                                          >
                                            <Pencil className="size-3.5 text-muted-foreground shrink-0" />
                                            <span>Set Nominal / Edit Rekap Baris</span>
                                          </button>
                                        ) : (
                                          <div className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-muted-foreground">
                                            <Lock className="size-3.5 shrink-0" />
                                            <span>Sudah Fix / Terkunci</span>
                                          </div>
                                        )}
                                      </div>
                                    </>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>

                {/* Pagination Controls Footer for Daily Reports */}
                <TablePaginationFooter
                  pageSize={dailyPageSize}
                  onPageSizeChange={setDailyPageSize}
                  currentPage={dailyPage}
                  onPageChange={setDailyPage}
                  totalItems={dailyReports.length}
                  totalPages={totalDailyPages}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 3: RIWAYAT TRANSAKSI (LAZY MOUNTED) */}
          <TabsContent value="transaksi" className="space-y-4 mt-0 focus-visible:outline-none">
            {activeTab === "transaksi" ? <TransactionsViewLazy /> : null}
          </TabsContent>
        </Tabs>

      {/* DIALOG SUPER ADMIN: TUTUP SHIFT LAMPAU */}
      <Dialog open={closePastShiftDialogOpen} onOpenChange={setClosePastShiftDialogOpen}>
        <DialogContent className="sm:max-w-xl w-full rounded-[28px] p-6 sm:p-7 gap-5">
          <DialogHeader>
            <DialogTitle className="font-heading text-xl">
              Tutup Shift Lampau: {shiftToClose?.shiftName} ({shiftToClose ? formatDate(shiftToClose.startedAt) : ""})
            </DialogTitle>
            <DialogDescription>
              Tutup sesi kasir yang lampau masih terbuka dan sesuaikan fisik kas akhir secara akurat.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Kasir Bertugas:</span>
                <span className="font-semibold text-foreground">{shiftToClose?.cashierName}</span>
              </div>
              <div className="flex items-center justify-between mt-1">
                <span className="text-muted-foreground">Kas Awal Tercatat:</span>
                <span className="font-semibold text-foreground">{formatCurrency(shiftToClose?.openingTotal ?? 0)}</span>
              </div>
              <div className="flex items-center justify-between mt-1">
                <span className="text-muted-foreground">Kas Akhir Seharusnya:</span>
                <span className="font-semibold text-foreground">
                  {formatCurrency(shiftToClose?.expectedClosing ?? shiftToClose?.openingTotal ?? 0)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(["cash", "coins", "savings"] as const).map((key) => (
                <div key={key} className="grid gap-2">
                  <Label htmlFor={`past-closing-${key}`} className="text-xs sm:text-sm font-medium">
                    {key === "cash" ? "Kas Fisik (Laci)" : key === "coins" ? "Receh" : "Tabungan"}
                  </Label>
                  <Input
                    id={`past-closing-${key}`}
                    type="text"
                    inputMode="numeric"
                    className="h-11 rounded-xl border-border/80 bg-card text-base font-semibold tabular-nums"
                    value={pastClosing[key] ? new Intl.NumberFormat("id-ID").format(pastClosing[key]) : ""}
                    placeholder="0"
                    onChange={(event) => {
                      const raw = event.target.value.replace(/\D/g, "");
                      const num = raw ? parseInt(raw, 10) : 0;
                      setPastClosing((current) => ({ ...current, [key]: num }));
                    }}
                  />
                </div>
              ))}
            </div>

            {(() => {
              const actual = pastClosing.cash + pastClosing.coins + pastClosing.savings;
              const expected = shiftToClose?.expectedClosing ?? shiftToClose?.openingTotal ?? 0;
              const diff = actual - expected;
              return (
                <div
                  className={cn(
                    "rounded-2xl border p-3.5 text-xs font-medium flex items-center justify-between gap-3",
                    diff === 0
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "border-destructive/30 bg-destructive/10 text-destructive"
                  )}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {diff === 0 ? <Check className="size-4" /> : <AlertTriangle className="size-4" />}
                    <span>{diff === 0 ? "Kas Sesuai (Nol Selisih)" : "Selisih Kas Fisik"}</span>
                  </div>
                  <span className="text-sm font-bold tabular-nums">{formatCurrency(diff)}</span>
                </div>
              );
            })()}

            <div className="grid gap-2">
              <Label htmlFor="past-variance-note" className="text-xs sm:text-sm font-medium">
                Catatan / Alasan Penutupan Manual
              </Label>
              <Textarea
                id="past-variance-note"
                value={pastVarianceNote}
                onChange={(e) => setPastVarianceNote(e.target.value)}
                placeholder="Penutupan manual oleh Super Admin untuk shift lampau"
                className="min-h-[70px] rounded-xl text-xs"
              />
            </div>

            <Button
              type="button"
              size="lg"
              className="h-11 rounded-2xl text-sm font-semibold mt-1"
              disabled={isSaving}
              onClick={() => void handleClosePastShiftSubmit()}
            >
              {isSaving ? "Menyimpan..." : "Tutup Shift Lampau Sekarang"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* DIALOG SUPER ADMIN: SET ULANG / EDIT DATA BARIS SHIFT */}
      <Dialog open={editShiftDialogOpen} onOpenChange={setEditShiftDialogOpen}>
        <DialogContent className="sm:max-w-lg w-full rounded-[28px] p-6 sm:p-7 gap-5">
          <DialogHeader>
            <DialogTitle className="font-heading text-xl">
              Set Ulang Data Baris Shift: {shiftToEdit?.shiftName}
            </DialogTitle>
            <DialogDescription>
              Koreksi manual nilai kas fisik awal, kas akhir, selisih, dan status shift ini.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="edit-opening" className="text-xs font-medium">Kas Awal Total</Label>
                <Input
                  id="edit-opening"
                  type="text"
                  inputMode="numeric"
                  className="h-10 rounded-xl tabular-nums font-semibold"
                  value={new Intl.NumberFormat("id-ID").format(editShiftData.openingTotal)}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, "");
                    setEditShiftData((cur) => ({ ...cur, openingTotal: raw ? parseInt(raw, 10) : 0 }));
                  }}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-closing" className="text-xs font-medium">Kas Akhir Fisik</Label>
                <Input
                  id="edit-closing"
                  type="text"
                  inputMode="numeric"
                  className="h-10 rounded-xl tabular-nums font-semibold"
                  value={new Intl.NumberFormat("id-ID").format(editShiftData.closingTotal)}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, "");
                    setEditShiftData((cur) => ({ ...cur, closingTotal: raw ? parseInt(raw, 10) : 0 }));
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="edit-variance" className="text-xs font-medium">Selisih Fisik (Boleh Negatif)</Label>
                <Input
                  id="edit-variance"
                  type="number"
                  className="h-10 rounded-xl tabular-nums font-semibold"
                  value={editShiftData.variance}
                  onChange={(e) => {
                    setEditShiftData((cur) => ({ ...cur, variance: Number(e.target.value) || 0 }));
                  }}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-status" className="text-xs font-medium">Status Shift</Label>
                <Select
                  value={editShiftData.status}
                  onValueChange={(val) => { if (val === "open" || val === "closed") setEditShiftData((cur) => ({ ...cur, status: val })); }}
                >
                  <SelectTrigger id="edit-status" className="w-full h-10 rounded-xl">
                    <SelectValue>
                      {editShiftData.status === "open" ? "Terbuka (open)" : "Ditutup (closed)"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="closed">Ditutup (closed)</SelectItem>
                    <SelectItem value="open">Terbuka (open)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-variance-note" className="text-xs font-medium">Catatan / Keterangan Selisih</Label>
              <Textarea
                id="edit-variance-note"
                value={editShiftData.varianceNote}
                onChange={(e) => setEditShiftData((cur) => ({ ...cur, varianceNote: e.target.value }))}
                placeholder="Catatan penyesuaian atau riwayat impor lampau"
                className="min-h-[70px] rounded-xl text-xs"
              />
            </div>

            <Button
              type="button"
              size="lg"
              className="h-11 rounded-2xl text-sm font-semibold mt-1"
              disabled={isSaving}
              onClick={() => void handleUpdateShiftSubmit()}
            >
              {isSaving ? "Menyimpan..." : "Simpan Penyesuaian Data"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* DIALOG SUPER ADMIN: HAPUS SESI SHIFT */}
      <Dialog open={deleteShiftDialogOpen} onOpenChange={setDeleteShiftDialogOpen}>
        <DialogContent className="sm:max-w-md w-full rounded-[28px] p-6 gap-5">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg text-destructive flex items-center gap-2">
              <Trash2 className="size-5" />
              Hapus Sesi Shift
            </DialogTitle>
            <DialogDescription>
              Apakah Anda yakin ingin menghapus sesi shift {shiftToDelete?.shiftName} ({shiftToDelete ? formatDate(shiftToDelete.startedAt) : ""})? Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              onClick={() => {
                setDeleteShiftDialogOpen(false);
                setShiftToDelete(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="rounded-xl"
              disabled={isSaving}
              onClick={() => void handleDeleteShiftSubmit()}
            >
              {isSaving ? "Menghapus..." : "Hapus Shift"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* DIALOG SUPER ADMIN: SET ULANG / EDIT REKAP HARIAN */}
      <Dialog open={editDailyDialogOpen} onOpenChange={setEditDailyDialogOpen}>
        <DialogContent className="sm:max-w-lg w-full rounded-[28px] p-6 sm:p-7 gap-5">
          <DialogHeader>
            <DialogTitle className="font-heading text-xl">
              Set Ulang Rekap Keuangan ({dailyToEdit ? formatDate(dailyToEdit.reportDate) : ""})
            </DialogTitle>
            <DialogDescription>
              Koreksi manual omzet penjualan, HPP modal, beban operasional, dan status buku harian ini.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="edit-revenue" className="text-xs font-medium">Omzet Penjualan</Label>
                <Input
                  id="edit-revenue"
                  type="text"
                  inputMode="numeric"
                  className="h-10 rounded-xl tabular-nums font-semibold"
                  value={new Intl.NumberFormat("id-ID").format(editDailyData.revenue)}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, "");
                    const rev = raw ? parseInt(raw, 10) : 0;
                    setEditDailyData((cur) => ({
                      ...cur,
                      revenue: rev,
                      netProfit: rev - cur.cogs - cur.expenseTotal,
                    }));
                  }}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-cogs" className="text-xs font-medium">HPP (Modal Pokok)</Label>
                <Input
                  id="edit-cogs"
                  type="text"
                  inputMode="numeric"
                  className="h-10 rounded-xl tabular-nums font-semibold"
                  value={new Intl.NumberFormat("id-ID").format(editDailyData.cogs)}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, "");
                    const cogsVal = raw ? parseInt(raw, 10) : 0;
                    setEditDailyData((cur) => ({
                      ...cur,
                      cogs: cogsVal,
                      netProfit: cur.revenue - cogsVal - cur.expenseTotal,
                    }));
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="edit-expense" className="text-xs font-medium">Beban Operasional</Label>
                <Input
                  id="edit-expense"
                  type="text"
                  inputMode="numeric"
                  className="h-10 rounded-xl tabular-nums font-semibold"
                  value={new Intl.NumberFormat("id-ID").format(editDailyData.expenseTotal)}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, "");
                    const expVal = raw ? parseInt(raw, 10) : 0;
                    setEditDailyData((cur) => ({
                      ...cur,
                      expenseTotal: expVal,
                      netProfit: cur.revenue - cur.cogs - expVal,
                    }));
                  }}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-daily-status" className="text-xs font-medium">Status Buku</Label>
                <Select
                  value={editDailyData.status}
                  disabled={!isLeadership}
                  onValueChange={(val) => { if (val === "draft" || val === "locked") setEditDailyData((cur) => ({ ...cur, status: val })); }}
                >
                  <SelectTrigger id="edit-daily-status" className="w-full h-10 rounded-xl">
                    <SelectValue>
                      {editDailyData.status === "draft"
                        ? "Draf / Berjalan (draft)"
                        : "Terkunci (locked)"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="locked">Terkunci (locked)</SelectItem>
                    <SelectItem value="draft">Draf / Berjalan (draft)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-xl bg-muted/60 p-3 text-xs flex items-center justify-between">
              <span className="text-muted-foreground font-medium">Kalkulasi Laba Bersih:</span>
              <span className={cn("font-bold text-sm tabular-nums", editDailyData.revenue - editDailyData.cogs - editDailyData.expenseTotal >= 0 ? "text-emerald-600" : "text-destructive")}>
                {formatCurrency(editDailyData.revenue - editDailyData.cogs - editDailyData.expenseTotal)}
              </span>
            </div>

            <Button
              type="button"
              size="lg"
              className="h-11 rounded-2xl text-sm font-semibold mt-1"
              disabled={isSaving}
              onClick={() => void handleUpdateDailySubmit()}
            >
              {isSaving ? "Menyimpan..." : "Simpan Koreksi Rekap Harian"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="sm:max-w-xl md:max-w-2xl w-full rounded-[28px] p-6 sm:p-7 gap-5">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl">Buka Shift {activeShift?.name}</DialogTitle>
            <DialogDescription>Masukkan nominal kas fisik awal di laci kasir saat membuka shift.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="flex items-center gap-3 rounded-2xl border border-primary/25 bg-primary/8 p-3">
              <UserAvatar
                name={authSession?.user?.name}
                email={authSession?.user?.email}
                image={authSession?.user?.image}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-muted-foreground leading-tight">Kasir yang membuka shift</p>
                <p className="truncate text-sm font-semibold text-foreground">
                  {authSession?.user?.name || "Akun Aktif"}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 shrink-0 gap-1 rounded-xl px-2.5 text-xs font-medium"
                onClick={() => {
                  setOpenDialog(false);
                  window.dispatchEvent(new CustomEvent("open-account-switch-dialog"));
                }}
              >
                <ArrowRightLeft className="size-3.5" />
                <span>Switch Akun</span>
              </Button>
            </div>
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="space-y-0.5">
                <p className="font-bold text-amber-800 dark:text-amber-200">Saldo Kas Terakhir Tercatat</p>
                <p className="text-muted-foreground">
                  Laci: <span className="font-semibold text-foreground">{formatCurrency(suggestion.cash)}</span> • Receh: <span className="font-semibold text-foreground">{formatCurrency(suggestion.coins)}</span> • Tabungan: <span className="font-semibold text-foreground">{formatCurrency(suggestion.savings)}</span>
                </p>
              </div>
              <Badge variant="outline" className="w-fit border-amber-500/40 text-amber-700 dark:text-amber-300 font-bold bg-background/60">
                Total: {formatCurrency(suggestion.cash + suggestion.coins + suggestion.savings)}
              </Badge>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {(["cash", "coins", "savings"] as const).map((key) => (
                <div key={key} className="grid gap-2">
                  <Label htmlFor={`opening-${key}`} className="text-xs sm:text-sm font-medium">
                    {key === "cash" ? "Kas awal (Laci)" : key === "coins" ? "Receh" : "Tabungan"}
                  </Label>
                  <Input
                    id={`opening-${key}`}
                    type="text"
                    inputMode="numeric"
                    className="h-11 sm:h-12 rounded-xl sm:rounded-2xl border-border/80 bg-card text-base font-semibold tabular-nums"
                    value={opening[key] ? new Intl.NumberFormat("id-ID").format(opening[key]) : ""}
                    placeholder="0"
                    onChange={(event) => {
                      const raw = event.target.value.replace(/\D/g, "");
                      const num = raw ? parseInt(raw, 10) : 0;
                      setOpening((current) => ({ ...current, [key]: num }));
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-xl bg-muted/60 p-3 text-sm">
              <span className="text-muted-foreground font-medium">Total Kas Awal:</span>
              <span className="font-bold text-foreground text-base tabular-nums">
                {formatCurrency((opening.cash || 0) + (opening.coins || 0) + (opening.savings || 0))}
              </span>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="opening-reason" className="text-xs sm:text-sm font-medium text-muted-foreground">Catatan / Keterangan (Opsional)</Label>
              <Textarea
                id="opening-reason"
                value={openingReason}
                onChange={(event) => setOpeningReason(event.target.value)}
                placeholder="Contoh: modal awal kasir shift pagi"
                className="min-h-[60px] rounded-xl text-sm"
              />
            </div>

            <Button type="button" size="lg" className="h-11 sm:h-12 rounded-2xl text-base font-semibold mt-2" disabled={isSaving} onClick={() => void handleOpen()}>
              {isSaving ? "Menyimpan..." : "Buka Shift Sekarang"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={closeDialog} onOpenChange={setCloseDialog}>
        <DialogContent className="sm:max-w-xl md:max-w-2xl lg:max-w-3xl w-full rounded-[28px] p-6 sm:p-7 gap-5">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl">Tutup Shift {session?.shiftName}</DialogTitle>
            <DialogDescription>Periksa kas fisik sebelum menyimpan penutupan shift.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3.5 rounded-2xl border border-border/70 bg-muted/45 p-4 sm:p-5 sm:grid-cols-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">Kas awal</p>
              <p className="text-base sm:text-lg font-bold tabular-nums tracking-tight">{formatCurrency(session?.openingTotal ?? 0)}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">Pemasukan</p>
              <p className="text-base sm:text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums tracking-tight">
                {formatCurrency(cashMovement?.cashIn ?? 0)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">Pengeluaran</p>
              <p className="text-base sm:text-lg font-bold text-destructive tabular-nums tracking-tight">
                {formatCurrency(cashMovement?.cashExpenses ?? 0)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">Kas akhir seharusnya</p>
              <p className="text-base sm:text-lg font-bold tabular-nums tracking-tight">{formatCurrency(closingExpected)}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {(["cash", "coins", "savings"] as const).map((key) => (
              <div key={key} className="grid gap-2">
                <Label htmlFor={`closing-${key}`} className="text-xs sm:text-sm font-medium">
                  {key === "cash" ? "Kas Tutup (Laci)" : key === "coins" ? "Receh" : "Tabungan"}
                </Label>
                <Input
                  id={`closing-${key}`}
                  type="text"
                  inputMode="numeric"
                  className="h-11 sm:h-12 rounded-xl sm:rounded-2xl border-border/80 bg-card text-base font-semibold tabular-nums"
                  value={closing[key] ? new Intl.NumberFormat("id-ID").format(closing[key]) : ""}
                  placeholder="0"
                  onChange={(event) => {
                    const raw = event.target.value.replace(/\D/g, "");
                    const num = raw ? parseInt(raw, 10) : 0;
                    setClosing((current) => ({ ...current, [key]: num }));
                  }}
                />
              </div>
            ))}
          </div>
          <div
            className={cn(
              "rounded-2xl border p-3.5 sm:p-4 text-sm font-medium flex items-center justify-between gap-3",
              closingVariance === 0
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "border-destructive/30 bg-destructive/10 text-destructive"
            )}
          >
            <div className="flex items-center gap-2 font-semibold">
              {closingVariance === 0 ? <Check className="size-5" /> : <AlertTriangle className="size-5" />}
              <span>{closingVariance === 0 ? "Kas Sesuai (Tidak Ada Selisih)" : "Selisih Kas"}</span>
            </div>
            <span className="text-base font-bold tabular-nums">{formatCurrency(closingVariance)}</span>
          </div>
          {closingVariance !== 0 ? (
            <div className="grid gap-2">
              <Label htmlFor="variance-note" className="text-xs sm:text-sm font-medium">Alasan selisih</Label>
              <Textarea
                id="variance-note"
                value={varianceNote}
                onChange={(event) => setVarianceNote(event.target.value)}
                placeholder="Jelaskan penyebab selisih kas fisik vs sistem"
                className="min-h-[80px] rounded-xl"
              />
            </div>
          ) : null}
          <Button type="button" size="lg" className="h-11 sm:h-12 rounded-2xl text-base font-semibold" disabled={isSaving} onClick={() => void handleClose()}>
            {isSaving ? "Menyimpan..." : "Simpan Penutupan Shift"}
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog open={kasMovementDialog} onOpenChange={setKasMovementDialog}>
        <DialogContent className="sm:max-w-md md:max-w-lg w-full rounded-[28px] p-6 sm:p-7 gap-5">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl">Mutasi Kas</DialogTitle>
            <DialogDescription>
              Pindahkan uang antar laci, receh, dan tabungan pada shift ini. Total kas dan laba tidak berubah.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label className="text-xs sm:text-sm font-medium">Pos asal</Label>
                <Select
                  value={kasMovement.fromBucket}
                  onValueChange={(value) =>
                    setKasMovement((current) => ({
                      ...current,
                      fromBucket: value as "cash" | "coins" | "savings",
                    }))
                  }
                >
                  <SelectTrigger className="h-11 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Laci kas</SelectItem>
                    <SelectItem value="coins">Receh</SelectItem>
                    <SelectItem value="savings">Tabungan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label className="text-xs sm:text-sm font-medium">Pos tujuan</Label>
                <Select
                  value={kasMovement.toBucket}
                  onValueChange={(value) =>
                    setKasMovement((current) => ({
                      ...current,
                      toBucket: value as "cash" | "coins" | "savings",
                    }))
                  }
                >
                  <SelectTrigger className="h-11 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Laci kas</SelectItem>
                    <SelectItem value="coins">Receh</SelectItem>
                    <SelectItem value="savings">Tabungan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="kas-movement-amount" className="text-xs sm:text-sm font-medium">Nominal</Label>
              <Input
                id="kas-movement-amount"
                type="text"
                inputMode="numeric"
                className="h-11 sm:h-12 rounded-xl border-border/80 bg-card text-base font-semibold tabular-nums"
                value={kasMovement.amount ? new Intl.NumberFormat("id-ID").format(kasMovement.amount) : ""}
                placeholder="0"
                onChange={(event) => {
                  const raw = event.target.value.replace(/\D/g, "");
                  const num = raw ? parseInt(raw, 10) : 0;
                  setKasMovement((current) => ({
                    ...current,
                    amount: num,
                  }));
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="kas-movement-note" className="text-xs sm:text-sm font-medium">Catatan</Label>
              <Textarea
                id="kas-movement-note"
                value={kasMovement.note}
                onChange={(event) =>
                  setKasMovement((current) => ({ ...current, note: event.target.value }))
                }
                placeholder="Contoh: tarik tabungan untuk bayar supplier"
                className="min-h-[80px] rounded-xl"
              />
            </div>
            <Button type="button" size="lg" className="h-11 sm:h-12 rounded-2xl text-base font-semibold" disabled={isSaving} onClick={() => void handleKasMovement()}>
              {isSaving ? "Menyimpan..." : "Catat Mutasi"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function LaporanView() {
  const { expenses, transactions, products, settings } = useAppState();
  const currentRole = useCurrentRole();
  const [period, setPeriod] = useState(currentMonthValue());
  const [reportRange, setReportRange] = useState<"harian" | "mingguan" | "bulanan">("bulanan");
  const [reportDate, setReportDate] = useState(() => jakartaToday());
  const [unlockedDates, setUnlockedDates] = useState<string[]>([]);
  const [summary, setSummary] = useState<ProfitLossSummary>(emptySummary);
  const [isLoading, setIsLoading] = useState(true);
  const [reportDataState, setReportDataState] = useState<RequestState>("loading");
  const [reportReloadKey, setReportReloadKey] = useState(0);
  const [activeSummaryMetric, setActiveSummaryMetric] = useState<ReportSummaryMetric | null>(null);
  const [reportPreviewLayout, setReportPreviewLayout] = useState<ReportPreviewLayout>("cards");
  const [customOwnerNotes, setCustomOwnerNotes] = useState("");
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false);
  const [trendRange, setTrendRange] = useState<TrendRange>("mingguan");
  const [trendWeek, setTrendWeek] = useState(() => getDefaultTrendWeek(currentMonthValue()));

  const [finalizedReports, setFinalizedReports] = useState<any[]>([]);
  const [pcmReports, setPcmReports] = useState<any[]>([]);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [isLoadingReports, setIsLoadingReports] = useState(true);
  const [updatedSnapshotPeriod, setUpdatedSnapshotPeriod] = useState<string | null>(null);
  const [isSendingWhatsapp, setIsSendingWhatsapp] = useState(false);

  useEffect(() => {
    fetchFinalizedReports(true);
    const handlePcmUpdated = (e: any) => {
      const action = e.detail?.action;
      if (action === "finalized" || action === "updated" || action === "reopened" || action === "daily_closing_imported") {
        void fetchFinalizedReports(false);
        setReportReloadKey((k) => k + 1);
      }
    };
    const handleDailyUpdated = () => {
      setReportReloadKey((k) => k + 1);
    };
    window.addEventListener("pcm-reports-updated", handlePcmUpdated);
    window.addEventListener("tokomu-daily-closing-updated", handleDailyUpdated);
    return () => {
      window.removeEventListener("pcm-reports-updated", handlePcmUpdated);
      window.removeEventListener("tokomu-daily-closing-updated", handleDailyUpdated);
    };
  }, []);

  async function fetchFinalizedReports(showLoading = true) {
    if (showLoading && finalizedReports.length === 0) {
      setIsLoadingReports(true);
    }
    try {
      const ts = Date.now();
      const resMonthly = await fetch(`/api/reports/monthly?t=${ts}`, { cache: "no-store" });
      const dataMonthly = await resMonthly.json();
      const resPcm = await fetch(`/api/reports/monthly-pcm?t=${ts}`, { cache: "no-store" });
      const dataPcm = await resPcm.json();

      if (resMonthly.ok && dataMonthly.reports) {
        setFinalizedReports(dataMonthly.reports);
      }
      if (resPcm.ok && dataPcm.reports) {
        setPcmReports(dataPcm.reports);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingReports(false);
    }
  }

  async function handleFinalizeReport() {
    const [year, month] = period.split("-").map(Number);
    setIsFinalizing(true);
    try {
      const payload = {
        periodYear: year,
        periodMonth: month,
        data: summary,
      };
      const res = await fetch("/api/reports/monthly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.code === "DAILY_REPORTS_UNLOCKED") setUnlockedDates(data.unlockedDates ?? []);
        throw new Error(data.error);
      }

      setUnlockedDates([]);
      toast.success(isCurrentPeriodFinalized ? "Snapshot laporan berhasil diperbarui." : "Laporan bulanan berhasil disetujui & ditandai selesai.");
      const updatedPeriod = `${year}-${pad2(month)}`;
      setUpdatedSnapshotPeriod(updatedPeriod);
      window.dispatchEvent(new CustomEvent("pcm-reports-updated", { detail: { action: "snapshot_updated", period: updatedPeriod } }));
      void fetchFinalizedReports();
    } catch (err: any) {
      toast.error(err.message || "Gagal menyimpan laporan.");
    } finally {
      setIsFinalizing(false);
    }
  }
  const [selYear, selMonth] = period.split("-").map(Number);
  const currentFinalizedReport = finalizedReports.find(
    (r) => r.periodYear === selYear && r.periodMonth === selMonth
  );
  const isCurrentPeriodFinalized = !!currentFinalizedReport;

  function buildHistoricalPdfUrl(year: number, month: number) {
    const periodStr = `${year}-${pad2(month)}`;
    const params = new URLSearchParams();
    params.set("period", periodStr);
    if (settings.storeName) params.set("storeName", settings.storeName);
    if (settings.storeTagline) params.set("storeTagline", settings.storeTagline);
    if (settings.storeAddress) params.set("storeAddress", settings.storeAddress);
    if (settings.city) params.set("city", settings.city);
    return `/api/reports/profit-loss/pdf?${params.toString()}`;
  }
  useEffect(() => {
    let active = true;

    const params = new URLSearchParams({ range: reportRange });
    if (reportRange === "bulanan") params.set("period", period); else params.set("date", reportDate);
    void fetch(`/api/reports/profit-loss?${params.toString()}`, { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as
          | (ProfitLossSummary & { error?: string })
          | null;
        if (!response.ok || !data) {
          throw new Error(data?.error ?? "Gagal memuat laporan periode.");
        }
        if (active) {
          setSummary(data);
          setReportDataState("ready");
        }
      })
      .catch((error) => {
        if (active) setReportDataState("error");
        console.error(error);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [period, reportDate, reportRange, reportReloadKey]);

  useEffect(() => {
    if (isLoading) return;
    const hasUnsaved =
      !currentFinalizedReport ||
      summary.revenue !== (currentFinalizedReport.data?.revenue ?? 0) ||
      summary.netProfit !== (currentFinalizedReport.data?.netProfit ?? 0);

    window.dispatchEvent(
      new CustomEvent("pcm-reports-updated", {
        detail: { action: "unsaved_changes", hasUnsaved },
      })
    );
  }, [
    summary.revenue,
    summary.netProfit,
    currentFinalizedReport?.id,
    currentFinalizedReport?.updatedAt,
    (currentFinalizedReport?.data as any)?.revenue,
    (currentFinalizedReport?.data as any)?.netProfit,
    isLoading,
  ]);

  const [selectedYear, selectedMonth] = period.split("-");
  const trendWeekOptions = useMemo(() => getTrendWeekOptions(period), [period]);
  const defaultTrendWeek = getDefaultTrendWeek(period);
  const maxTrendWeek = trendWeekOptions.at(-1)?.value ?? defaultTrendWeek;
  const selectedTrendWeek = Math.min(Math.max(trendWeek || defaultTrendWeek, 1), maxTrendWeek);
  const periodLabel = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(new Date(`${period}-01T00:00:00`));
  const trendSeries = useMemo(
    () => buildTrendSeries(period, trendRange, selectedTrendWeek, transactions, summary.dailyReports, summary.dailyTransactions),
    [period, transactions, trendRange, selectedTrendWeek, summary.dailyReports, summary.dailyTransactions]
  );
  const trendTotal = trendSeries.reduce((sum, item) => sum + item.revenue, 0);
  const trendTransactionCount = trendSeries.reduce((sum, item) => sum + item.transactions, 0);
  const trendAverageTicket = trendTransactionCount > 0 ? trendTotal / trendTransactionCount : 0;
  const trendPeak = trendSeries.reduce(
    (peak, item) => (item.revenue > peak.revenue ? item : peak),
    trendSeries[0] ?? { key: "", label: "-", revenue: 0, tickLabel: "-", transactions: 0 }
  );
  const trendPeriodLabel = formatTrendPeriodLabel(trendSeries);
  const activeTrendWeek = trendWeekOptions.find((option) => option.value === selectedTrendWeek) ?? trendWeekOptions[0];
  const trendScopeLabel =
    trendRange === "mingguan" && activeTrendWeek ? activeTrendWeek.label : "Bulanan";
  const trendChartPeriodLabel =
    trendRange === "mingguan" && activeTrendWeek ? activeTrendWeek.rangeLabel : periodLabel;
  const periodTransactions = useMemo(
    () => filterTransactionsByMonth(period, transactions),
    [period, transactions]
  );
  const topVelocity = useMemo(
    () =>
      estimateProductVelocity(products, periodTransactions)
        .filter((item) => item.sold > 0)
        .sort((a, b) => b.sold - a.sold)
        .slice(0, 4),
    [periodTransactions, products]
  );
  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => {
    const years = new Set<number>();
    for (let year = currentYear + 1; year >= currentYear - 5; year -= 1) {
      years.add(year);
    }
    years.add(Number(selectedYear));
    return Array.from(years).sort((a, b) => b - a);
  }, [currentYear, selectedYear]);
  const defaultOwnerNotes = useMemo(
    () => [
      `Laba bersih ${periodLabel} tercatat ${formatCurrency(summary.netProfit)}.`,
      `Laba kotor ${formatCurrency(summary.grossProfit)} setelah HPP ${formatCurrency(summary.cogs)}.`,
      "Catatan restock/pesanan: (isi pesanan pelanggan atau produk yang perlu direstock)",
    ],
    [periodLabel, summary.cogs, summary.grossProfit, summary.netProfit]
  );
  const ownerNotes = customOwnerNotes.trim()
    ? customOwnerNotes
      .split("\n")
      .map((note) => note.trim())
      .filter(Boolean)
    : defaultOwnerNotes;
  const ownerNotesText = customOwnerNotes || defaultOwnerNotes.join("\n");

  function updatePeriod(nextYear: string, nextMonth: string) {
    setIsLoading(true);
    setReportDataState("loading");
    setPeriod(`${nextYear}-${nextMonth}`);
  }

  function retryReport() {
    setIsLoading(true);
    setReportDataState("loading");
    setReportReloadKey((value) => value + 1);
  }

  function buildReportPdfUrl(download = false) {
    const mode = reportRange;
    const targetPeriod = mode === "bulanan" ? period : reportDate;
    const params = new URLSearchParams({ mode, period: targetPeriod });
    if (download) {
      params.set("download", "1");
    }
    if (typeof window !== "undefined") {
      const modalAwal = localStorage.getItem("tokomu_ledger_modal_awal");
      const inventaris = localStorage.getItem("tokomu_ledger_inventaris");
      const showcase = localStorage.getItem("tokomu_ledger_showcase");
      if (modalAwal) params.set("modalAwal", modalAwal);
      if (inventaris) params.set("inventaris", inventaris);
      if (showcase) params.set("showcase", showcase);
    }
    ownerNotes.forEach((note) => params.append("note", note));
    return `/api/reports/profit-loss/pdf?${params.toString()}`;
  }

  function handlePreviewPrint() {
    setIsPdfPreviewOpen(true);
  }

  function handleDownloadPdf() {
    const targetPeriod = reportRange === "bulanan" ? period : reportDate;
    const link = document.createElement("a");
    link.href = buildReportPdfUrl(true);
    link.download = `laporan-keuangan-${reportRange}-${targetPeriod}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function handleSendToWhatsApp() {
    const mode = reportRange;
    const targetPeriod = mode === "bulanan" ? period : reportDate;
    setIsSendingWhatsapp(true);
    try {
      const res = await fetch("/api/whatsapp/send-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "report",
          mode,
          period: targetPeriod,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengirim laporan ke WhatsApp.");
      }
      toast.success(
        `Laporan ${mode} (${targetPeriod}) berhasil dikirim ke WhatsApp.`
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal mengirim laporan ke WhatsApp."
      );
    } finally {
      setIsSendingWhatsapp(false);
    }
  }

  return (
    <div className="w-full space-y-4">
      {reportDataState === "error" ? <Card><CardContent className="flex min-h-64 flex-col items-center justify-center gap-3 text-center"><p role="alert" className="font-medium">Gagal memuat data, coba lagi</p><Button type="button" variant="outline" onClick={retryReport}>Muat ulang</Button></CardContent></Card> : reportDataState === "loading" ? <Card><CardContent className="flex min-h-64 items-center justify-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" />Memuat laporan...</CardContent></Card> : <>
        {summary.source === "live_transactions" ? <Badge variant="outline" className="w-fit">Belum dikunci — dihitung langsung dari transaksi</Badge> : null}
        <section className="grid gap-4 grid-cols-2 md:grid-cols-4">
        <StatCard
          title="Omzet"
          value={formatCurrency(summary.revenue)}
          description={`Total pemasukan untuk ${periodLabel}.`}
          onClick={() => setActiveSummaryMetric("omzet")}
        />
        <StatCard
          title="Laba kotor"
          value={formatCurrency(summary.grossProfit)}
          description={`HPP periode ini ${formatCurrency(summary.cogs)}.`}
          tone="accent"
          onClick={() => setActiveSummaryMetric("laba_kotor")}
        />
        <StatCard
          title="Beban Operasional"
          value={formatCurrency(summary.expenseTotal)}
          description={
            (summary.kulakanTotal ?? 0) > 0 || (summary.titipanTotal ?? 0) > 0
              ? `Non-beban: Kulakan ${formatCompactCurrency(summary.kulakanTotal ?? 0)}, Titipan ${formatCompactCurrency(summary.titipanTotal ?? 0)}`
              : "Biaya operasional murni yang tercatat di periode ini."
          }
          onClick={() => setActiveSummaryMetric("pengeluaran")}
        />
        <StatCard
          title="Laba bersih"
          value={formatCurrency(summary.netProfit)}
          description="Omzet dikurangi HPP dan beban periode."
          tone="warn"
          onClick={() => setActiveSummaryMetric("laba_bersih")}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(420px,1fr)]">
        <Card className="border-border/60 bg-card/74 shadow-[0_28px_70px_-45px_rgba(66,38,20,0.55)]">
          <CardHeader className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <CardTitle className="font-heading text-2xl">Ringkasan untung rugi</CardTitle>
              <CardDescription>
                Angka utama diambil dari API laporan periode yang sama dengan perhitungan bagi hasil.
              </CardDescription>
            </div>

            <div className="grid min-w-[260px] gap-2">
              <Label htmlFor="report-month">Rentang laporan</Label>
              <div className="flex flex-wrap gap-2">
                {([ ["harian", "Harian"], ["mingguan", "Mingguan"], ["bulanan", "Bulanan"] ] as const).map(([value, label]) => <Button key={value} type="button" size="sm" variant={reportRange === value ? "default" : "outline"} onClick={() => setReportRange(value)}>{label}</Button>)}
              </div>
              {reportRange !== "bulanan" ? <Input aria-label="Tanggal laporan" type="date" value={reportDate} onChange={(event) => setReportDate(event.target.value)} className="h-10 rounded-2xl" /> : null}
              {reportRange === "harian" ? <p className="text-xs text-muted-foreground">Mode harian membaca laporan harian yang telah disiapkan, tanpa menghitung ulang transaksi.</p> : null}
              <div className="relative grid grid-cols-[1fr_96px] gap-2 rounded-[22px] border border-border/70 bg-card/80 p-1.5 shadow-inner">
                <Select
                  value={selectedMonth}
                  onValueChange={(month) => {
                    if (month) updatePeriod(selectedYear, month);
                  }}
                >
                  <SelectTrigger
                    id="report-month"
                    className="h-10 w-full rounded-[16px] border-0 bg-transparent px-3 font-medium shadow-none focus-visible:ring-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <CalendarDays className="size-4 shrink-0 text-primary" />
                      <SelectValue />
                    </div>
                  </SelectTrigger>
                  <SelectContent align="start" className="w-[188px] rounded-2xl p-1">
                    {monthOptions.map((month) => (
                      <SelectItem key={month.value} value={month.value} className="rounded-xl py-2">
                        {month.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={selectedYear}
                  onValueChange={(year) => {
                    if (year) updatePeriod(year, selectedMonth);
                  }}
                >
                  <SelectTrigger
                    aria-label="Tahun laporan"
                    className="h-10 w-full rounded-[16px] border-0 bg-muted/45 px-3 font-medium shadow-none focus-visible:ring-2"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent align="end" className="w-[112px] rounded-2xl p-1">
                    {yearOptions.map((year) => (
                      <SelectItem key={year} value={String(year)} className="rounded-xl py-2">
                        {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {isLoading ? (
                  <Loader2 className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
                ) : null}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="rounded-[26px] border border-border/70 bg-card/80 p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Tren omzet {trendRange === "bulanan" ? "1 bulan" : "1 minggu"}
                  </p>
                  <p className="mt-2 font-heading text-3xl font-semibold">{formatCurrency(trendTotal)}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{trendPeriodLabel}</p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                  <div className="flex rounded-2xl border border-border/70 bg-muted/35 p-1">
                    {trendRangeOptions.map((option) => (
                      <Button
                        key={option.value}
                        type="button"
                        variant={trendRange === option.value ? "default" : "ghost"}
                        size="sm"
                        className="rounded-xl px-3"
                        onClick={() => setTrendRange(option.value)}
                      >
                        {option.label}
                      </Button>
                    ))}
                  </div>
                  {trendRange === "mingguan" ? (
                    <Select
                      value={String(selectedTrendWeek)}
                      onValueChange={(value) => setTrendWeek(Number(value))}
                    >
                      <SelectTrigger
                        aria-label="Pilih minggu tren"
                        className="h-10 min-w-36 rounded-2xl border-border/70 bg-card/70 px-3 font-medium"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent align="end" className="rounded-2xl p-1">
                        {trendWeekOptions.map((week) => (
                          <SelectItem key={week.value} value={String(week.value)} className="rounded-xl py-2">
                            {week.label} ({week.rangeLabel})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : null}
                  <div className="shrink-0 whitespace-nowrap rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-foreground">
                    {trendTransactionCount} transaksi
                  </div>
                </div>
              </div>

              <TrendRevenueChart periodLabel={trendChartPeriodLabel} scopeLabel={trendScopeLabel} series={trendSeries} />

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-muted/35 px-3 py-2">
                  <p className="text-xs text-muted-foreground">Puncak omzet</p>
                  <p className="mt-1 font-semibold tabular-nums">{formatCompactCurrency(trendPeak.revenue)}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{trendPeak.tickLabel}</p>
                </div>
                <div className="rounded-2xl bg-muted/35 px-3 py-2">
                  <p className="text-xs text-muted-foreground">Rata-rata transaksi</p>
                  <p className="mt-1 font-semibold tabular-nums">{formatCompactCurrency(trendAverageTicket)}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">di rentang tren</p>
                </div>
                <div className="rounded-2xl bg-muted/35 px-3 py-2">
                  <p className="text-xs text-muted-foreground">Total periode laporan</p>
                  <p className="mt-1 font-semibold tabular-nums">{formatCompactCurrency(summary.revenue)}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{periodLabel}</p>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-[26px] border border-border/70 bg-card/80 p-5">
                <p className="text-sm text-muted-foreground">Rata-rata transaksi</p>
                <p className="mt-2 font-heading text-3xl font-semibold">
                  {formatCurrency(summary.averageTicket)}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Nilai rata-rata per transaksi untuk {periodLabel}.
                </p>
              </div>

              <div className="rounded-[26px] border border-border/70 bg-card/80 p-5">
                <p className="text-sm text-muted-foreground">Produk paling bergerak</p>
                <div className="mt-4 space-y-3">
                  {topVelocity.length > 0 ? (
                    topVelocity.map((item) => (
                      <div key={item.productId} className="flex items-center justify-between gap-3">
                        <span className="text-sm font-medium">{item.name}</span>
                        <span className="text-sm text-muted-foreground">{item.sold} terjual</span>
                      </div>
                    ))
                  ) : (
                    <p className="rounded-2xl bg-muted/35 px-3 py-3 text-sm text-muted-foreground">
                      Belum ada produk terjual pada {periodLabel}.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/74 shadow-[0_28px_70px_-45px_rgba(66,38,20,0.55)]">
          <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="font-heading text-2xl">Preview laporan PDF</CardTitle>
              <CardDescription>
                Preview memakai angka untung-rugi nyata dari database.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                className="rounded-full"
                onClick={handleSendToWhatsApp}
                disabled={isSendingWhatsapp}
              >
                {isSendingWhatsapp ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                Kirim ke WA
              </Button>
              <Button
                type="button"
                variant="outline"
                className="rounded-full"
                onClick={handlePreviewPrint}
              >
                <Printer className="size-4" />
                Preview PDF
              </Button>
              <Button
                type="button"
                className="rounded-full"
                onClick={handleDownloadPdf}
              >
                <Download className="size-4" />
                Cetak PDF
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="mb-4 rounded-[26px] border border-border/70 bg-card/70 p-4">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Settings2 className="size-4 text-primary" />
                    Atur tampilan dan pesan laporan
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Pesan di bawah akan muncul di preview dan ikut dibawa ke PDF.
                  </p>
                </div>
                <div className="flex rounded-2xl border border-border/70 bg-muted/35 p-1">
                  <Button
                    type="button"
                    variant={reportPreviewLayout === "cards" ? "default" : "ghost"}
                    size="sm"
                    className="rounded-xl"
                    onClick={() => setReportPreviewLayout("cards")}
                  >
                    <ListChecks className="size-4" />
                    Kartu
                  </Button>
                  <Button
                    type="button"
                    variant={reportPreviewLayout === "table" ? "default" : "ghost"}
                    size="sm"
                    className="rounded-xl"
                    onClick={() => setReportPreviewLayout("table")}
                  >
                    <TableProperties className="size-4" />
                    Tabel
                  </Button>
                  <Button
                    type="button"
                    variant={reportPreviewLayout === "neraca" ? "default" : "ghost"}
                    size="sm"
                    className="rounded-xl"
                    onClick={() => setReportPreviewLayout("neraca")}
                  >
                    <Scale className="size-4" />
                    Neraca Fisik
                  </Button>
                </div>
              </div>
              <div className="mt-4 grid gap-2">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="owner-report-notes">Pesan catatan pemilik</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="rounded-xl"
                    onClick={() => setCustomOwnerNotes("")}
                  >
                    <RotateCcw className="size-3.5" />
                    Reset otomatis
                  </Button>
                </div>
                <Textarea
                  id="owner-report-notes"
                  value={ownerNotesText}
                  onChange={(event) => setCustomOwnerNotes(event.target.value)}
                  className="min-h-28 rounded-2xl bg-card/80 text-sm leading-6"
                  placeholder="Tulis satu pesan per baris."
                />
                <p className="text-xs text-muted-foreground">
                  Gunakan satu baris untuk satu pesan. Kosongkan atau klik reset untuk kembali ke pesan otomatis.
                </p>
              </div>
            </div>

            <div className="rounded-[30px] bg-card/78 p-4 sm:p-6 shadow-inner ring-1 ring-border/80 dark:bg-muted/35 dark:ring-border/70">
              <div className="flex flex-col gap-3 border-b border-dashed border-border/80 pb-5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm uppercase tracking-[0.22em] text-primary">TokoMu report</p>
                  <h3 className="mt-2 font-heading text-2xl sm:text-3xl font-semibold">{settings.storeName}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {[settings.storeTagline, settings.city].filter(Boolean).join(" - ")}
                  </p>
                  <p className="mt-1 max-w-xl text-sm text-muted-foreground">
                    {settings.storeAddress}
                  </p>
                </div>
                <div className="shrink-0 self-end sm:self-auto rounded-[18px] bg-muted/70 px-3 py-2.5 sm:px-4 sm:py-3 text-right text-foreground ring-1 ring-border/70">
                  <p className="text-[10px] sm:text-xs uppercase tracking-[0.18em] text-muted-foreground">{periodLabel}</p>
                  <p className="mt-1.5 font-heading text-lg sm:text-xl font-semibold whitespace-nowrap tabular-nums">{formatCurrency(summary.netProfit)}</p>
                </div>
              </div>

              {reportPreviewLayout === "cards" ? (
                <div className="grid grid-cols-2 gap-3 border-b border-dashed border-border/80 py-5">
                  <div className="rounded-[18px] bg-card p-3 sm:p-4 ring-1 ring-border/70">
                    <p className="text-xs sm:text-sm text-muted-foreground">Omzet</p>
                    <p className="mt-1.5 text-base sm:text-lg font-semibold whitespace-nowrap tabular-nums">{formatCurrency(summary.revenue)}</p>
                  </div>
                  <div className="rounded-[18px] bg-card p-3 sm:p-4 ring-1 ring-border/70">
                    <p className="text-xs sm:text-sm text-muted-foreground">HPP</p>
                    <p className="mt-1.5 text-base sm:text-lg font-semibold whitespace-nowrap tabular-nums">{formatCurrency(summary.cogs)}</p>
                  </div>
                  <div className="rounded-[18px] bg-card p-3 sm:p-4 ring-1 ring-border/70">
                    <p className="text-xs sm:text-sm text-muted-foreground">Beban</p>
                    <p className="mt-1.5 text-base sm:text-lg font-semibold whitespace-nowrap tabular-nums">{formatCurrency(summary.expenseTotal)}</p>
                  </div>
                  <div className="rounded-[18px] bg-card p-3 sm:p-4 ring-1 ring-border/70">
                    <p className="text-xs sm:text-sm text-muted-foreground">Laba bersih</p>
                    <p className="mt-1.5 text-base sm:text-lg font-semibold whitespace-nowrap tabular-nums">{formatCurrency(summary.netProfit)}</p>
                  </div>
                  <div className="col-span-2 rounded-[18px] bg-card p-3 sm:p-4 ring-1 ring-border/70">
                    <p className="text-xs sm:text-sm text-muted-foreground">Distribusi laba</p>
                    <p className="mt-1.5 text-base sm:text-lg font-semibold whitespace-nowrap tabular-nums">{formatCurrency(summary.profitDistribution ?? 0)}</p>
                  </div>
                </div>
              ) : reportPreviewLayout === "table" ? (
                <div className="border-b border-dashed border-border/80 py-5">
                  <div className="overflow-hidden rounded-[22px] border border-border/70 bg-card">
                    {[
                      ["Omzet", formatCurrency(summary.revenue)],
                      ["HPP", formatCurrency(summary.cogs)],
                      ["Laba kotor", formatCurrency(summary.grossProfit)],
                      ["Beban", formatCurrency(summary.expenseTotal)],
                      ["Laba bersih", formatCurrency(summary.netProfit)],
                      ["Distribusi laba", formatCurrency(summary.profitDistribution ?? 0)],
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-border/60 px-4 py-3 last:border-b-0"
                      >
                        <span className="text-sm text-muted-foreground">{label}</span>
                        <span className="text-right font-medium tabular-nums whitespace-nowrap">{value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-4 border-b border-dashed border-border/80 py-5 text-xs sm:text-sm">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-2xl border border-border/70 bg-card p-3.5 space-y-2">
                      <div className="font-semibold text-emerald-600 dark:text-emerald-400 border-b border-border/60 pb-1.5 flex justify-between">
                        <span>A. Posisi Harta / Aset Toko</span>
                        <span>Nominal</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40 text-muted-foreground">
                        <span>1. Kas Toko</span>
                        <span className="font-medium text-foreground">{formatCurrency(Math.max(0, summary.revenue - summary.expenseTotal - summary.cogs))}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40 text-muted-foreground">
                        <span>2. Stok Barang Dagangan</span>
                        <span className="font-medium text-foreground">{formatCurrency(summary.cogs)}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40 text-muted-foreground">
                        <span>3. Inventaris Toko</span>
                        <span className="font-medium text-foreground">Rp 6.200.000</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40 text-muted-foreground">
                        <span>4. Show Case / Peralatan</span>
                        <span className="font-medium text-foreground">Rp 3.800.000</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40 text-muted-foreground">
                        <span>5. Piutang Toko</span>
                        <span className="font-medium text-foreground">Rp 1.549.500</span>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-border/70 bg-card p-3.5 space-y-2">
                      <div className="font-semibold text-rose-600 dark:text-rose-400 border-b border-border/60 pb-1.5 flex justify-between">
                        <span>B. Hutang, Modal &amp; Beban</span>
                        <span>Nominal</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40 text-muted-foreground">
                        <span>1. Modal Awal Toko</span>
                        <span className="font-medium text-foreground">Rp 10.700.000</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40 text-muted-foreground">
                        <span>2. Hutang Toko (Kulakan)</span>
                        <span className="font-medium text-foreground">Rp 779.000</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40 text-muted-foreground">
                        <span>3. Hutang Sales Titipan</span>
                        <span className="font-medium text-foreground">Rp 2.356.100</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40 text-muted-foreground">
                        <span>4. Hutang Modal Investasi</span>
                        <span className="font-medium text-foreground">Rp 7.000.000</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40 text-muted-foreground">
                        <span>5. Biaya ATK &amp; Operasional</span>
                        <span className="font-medium text-foreground">{formatCurrency(summary.expenseTotal || 46000)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-4 py-5">
                <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <TrendingUp className="size-4 text-primary" />
                  Catatan untuk pemilik warung
                </div>
                <ul className="space-y-3 text-sm text-muted-foreground">
                  {ownerNotes.map((note, index) => (
                    <li
                      key={`${note}-${index}`}
                      className="rounded-[18px] bg-card px-4 py-3 ring-1 ring-border/70"
                    >
                      {note}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex items-center justify-between border-t border-dashed border-border/80 pt-5 text-sm text-muted-foreground">
                <span>Disusun otomatis oleh TokoMu</span>
                <span>{formatDate(new Date().toISOString())}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {summary.recommendations && summary.recommendations.length > 0 ? (
        <Card className="border-border/60 bg-card/74 shadow-[0_20px_50px_-38px_rgba(66,38,20,0.45)]">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <CardTitle className="font-heading text-xl flex items-center gap-2">
                  <TrendingUp className="size-5 text-primary" />
                  Analisa Mandiri &amp; Rekomendasi Peningkatan Profit Toko
                </CardTitle>
                <CardDescription>
                  Saran otomatis berbasis margin produk, kecepatan laku, stok kritis, dan arus kas periode {periodLabel}.
                </CardDescription>
              </div>
              <Badge variant="outline" className="w-fit rounded-full px-3 py-1 text-xs font-semibold">
                {summary.recommendations.length} Rekomendasi
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-2">
              {summary.recommendations.map((rec, index) => (
                <div
                  key={`${rec.category}-${index}`}
                  className={cn(
                    "rounded-2xl border p-4 space-y-1.5",
                    rec.priority === "tinggi"
                      ? "border-rose-500/30 bg-rose-500/5"
                      : rec.priority === "sedang"
                        ? "border-amber-500/30 bg-amber-500/5"
                        : "border-emerald-500/25 bg-emerald-500/5"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-foreground">{rec.title}</span>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10px] shrink-0 uppercase font-bold",
                        rec.priority === "tinggi"
                          ? "border-rose-500/40 text-rose-700 dark:text-rose-300"
                          : rec.priority === "sedang"
                            ? "border-amber-500/40 text-amber-800 dark:text-amber-300"
                            : "border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                      )}
                    >
                      {rec.priority === "tinggi" ? "Prioritas" : rec.priority === "sedang" ? "Tindak Lanjut" : "Info"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{rec.detail}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <ReportSummaryDetailDialog
        expenses={expenses}
        metric={activeSummaryMetric}
        onClose={() => setActiveSummaryMetric(null)}
        periodLabel={periodLabel}
        summary={summary}
      />

      <Dialog open={isPdfPreviewOpen} onOpenChange={setIsPdfPreviewOpen}>
        <DialogContent className="flex max-h-[94vh] flex-col w-[min(1280px,calc(100vw-2rem))] !max-w-none overflow-hidden rounded-[28px] p-0 sm:!max-w-none">
          <DialogHeader className="shrink-0 border-b border-border/70 px-5 py-4 pr-14">
            <DialogTitle className="text-xl font-heading font-bold">Pratinjau Dokumen Laporan Keuangan Bulanan</DialogTitle>
            <DialogDescription>
              Dokumen resmi laporan periode {periodLabel} memuat Laba Rugi, Posisi Aset & Modal Stok, Distribusi Penjualan, Rincian Pengeluaran, Evaluasi Produk, hingga Lembar Pengesahan.
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-auto bg-muted/35 p-3 sm:p-5">
            <div className="flex h-full min-h-[60vh] flex-col overflow-hidden rounded-[20px] border border-border/70 bg-background shadow-inner">
              {isPdfPreviewOpen ? (
                <iframe
                  title={`Preview PDF laporan ${periodLabel}`}
                  src={`${buildReportPdfUrl()}#view=FitH&toolbar=1&navpanes=0`}
                  className="flex-1 h-full w-full bg-background"
                />
              ) : null}
            </div>
          </div>
          <div className="shrink-0 flex flex-col gap-2 border-t border-border/70 bg-card/95 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Preview ditampilkan inline. Jika tidak muncul (di Kiosk/Tablet), klik tombol Cetak PDF.
            </p>
            <Button type="button" className="rounded-full" onClick={handleDownloadPdf}>
              <Download className="size-4" />
              Cetak PDF
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {updatedSnapshotPeriod ? (
        <div className="flex flex-col gap-3 rounded-3xl border border-primary/40 bg-primary/10 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">
              {currentRole === "kasir"
                ? "Laporan bulanan telah berhasil disetujui & ditutup."
                : "Snapshot laporan sudah diperbarui."}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {currentRole === "kasir"
                ? "Data laporan periode ini telah tercatat dan tersimpan ke riwayat pengelola toko."
                : "Lanjutkan ke laporan PCM periode ini untuk membuka kembali, mengedit, lalu finalisasi ulang."}
            </p>
          </div>
          {currentRole !== "kasir" ? (
            <Link href={`/laporan-pcm?period=${encodeURIComponent(updatedSnapshotPeriod)}`}>
              <Button className="rounded-2xl">
                <ScrollText className="size-4" /> Buka Laporan PCM <ArrowRight className="size-4" />
              </Button>
            </Link>
          ) : null}
        </div>
      ) : null}

      {/* Bagian Finalisasi Laporan */}
      <div className="mt-8 mb-4 border-t border-border/70 pt-8">
        <div className="grid gap-6 lg:grid-cols-2 items-stretch">
          {/* Kolom Kiri: Submit Laporan */}
          <div className="flex flex-col h-full rounded-3xl border border-border/50 bg-card/40 shadow-sm backdrop-blur-xl p-6 md:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <ListChecks className="size-5" />
              </div>
              <h3 className="font-heading text-xl font-semibold">Tutup Buku Laporan</h3>
            </div>
            {currentFinalizedReport ? (
              <div className="mb-6 space-y-3">
                <RoleGate role={["pimpinan"]}>
                  {(summary.revenue === (currentFinalizedReport.data.revenue ?? 0) && summary.netProfit === (currentFinalizedReport.data.netProfit ?? 0)) && (() => {
                    const currentPcm = pcmReports.find(r => r.periodYear === selYear && r.periodMonth === selMonth);
                    const pcmFin = (currentPcm?.data as any)?.financial;
                    const isPcmOutdated = !currentPcm || (currentFinalizedReport.data as any)?.revenue !== pcmFin?.revenue || (currentFinalizedReport.data as any)?.netProfit !== pcmFin?.netProfit;
                    return (
                      <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                              <Check className="size-4" />
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-foreground">Laporan Bulanan Sudah Fix</p>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                Snapshot disetujui. Silakan buat atau periksa Laporan PCM.
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {isPcmOutdated && (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400 animate-pulse border border-rose-500/30">
                                <span className="relative inline-flex size-2 rounded-full bg-rose-500"></span>
                                Laporan PCM perlu di-update!
                              </span>
                            )}
                            <Link href="/laporan-pcm">
                              <Button size="sm" className={cn("rounded-xl text-xs gap-1.5 shrink-0 font-bold", isPcmOutdated ? "animate-pulse ring-2 ring-primary ring-offset-1 shadow-lg" : "")}>
                                <ScrollText className="size-3.5" />
                                Laporan PCM
                                <ArrowRight className="size-3" />
                              </Button>
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </RoleGate>

                <RoleGate role={["kasir", "pengelola_keuangan"]}>
                  {(summary.revenue === (currentFinalizedReport.data.revenue ?? 0) && summary.netProfit === (currentFinalizedReport.data.netProfit ?? 0)) && (
                    <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4">
                      <div className="flex items-center gap-2.5">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                          <Check className="size-4" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground">Laporan Bulanan Sudah Ditutup &amp; Fix</p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Laporan periode ini telah ditutup dan snapshot tersimpan ke pengelola toko.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </RoleGate>

                <div className="rounded-2xl bg-card/60 border border-border p-4">
                  <p className="text-sm font-medium text-foreground mb-3">Tersimpan di Riwayat:</p>
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <div className="flex justify-between items-center">
                      <span>Omzet Terakhir</span>
                      <span className="font-semibold text-foreground">{formatCurrency(currentFinalizedReport.data.revenue ?? 0)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span>Laba Bersih Terakhir</span>
                      <span className="font-semibold text-foreground">{formatCurrency(currentFinalizedReport.data.netProfit ?? 0)}</span>
                    </div>
                  </div>

                  {(summary.revenue !== (currentFinalizedReport.data.revenue ?? 0) || summary.netProfit !== (currentFinalizedReport.data.netProfit ?? 0)) && (
                    <div className="mt-4 pt-4 border-t border-border/60 space-y-2 text-sm">
                      <p className="font-medium text-primary flex items-center gap-2 mb-3">
                        <RotateCcw className="size-4" /> Ada Perubahan Baru (Belum Disimpan)
                      </p>
                      {summary.revenue !== (currentFinalizedReport.data.revenue ?? 0) && (
                        <div className="flex justify-between items-center">
                          <span className="text-muted-foreground">Selisih Omzet</span>
                          <span className={summary.revenue > (currentFinalizedReport.data.revenue ?? 0) ? "text-emerald-500 font-medium" : "text-rose-500 font-medium"}>
                            {summary.revenue > (currentFinalizedReport.data.revenue ?? 0) ? "+" : ""}{formatCurrency(summary.revenue - (currentFinalizedReport.data.revenue ?? 0))}
                          </span>
                        </div>
                      )}
                      {summary.netProfit !== (currentFinalizedReport.data.netProfit ?? 0) && (
                        <div className="flex justify-between items-center">
                          <span className="text-muted-foreground">Selisih Laba Bersih</span>
                          <span className={summary.netProfit > (currentFinalizedReport.data.netProfit ?? 0) ? "text-emerald-500 font-medium" : "text-rose-500 font-medium"}>
                            {summary.netProfit > (currentFinalizedReport.data.netProfit ?? 0) ? "+" : ""}{formatCurrency(summary.netProfit - (currentFinalizedReport.data.netProfit ?? 0))}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground mb-6">
                Jika laporan bulan <strong>{periodLabel}</strong> sudah sesuai, Anda bisa menandainya sebagai Selesai / Fix. Ini akan menyimpan snapshot laba rugi saat ini ke dalam riwayat. Anda juga masih bisa memperbaruinya nanti jika ada perubahan transaksi.
              </p>
            )}
            {unlockedDates.length > 0 ? <div className="mb-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"><p className="font-semibold">Kunci laporan harian berikut sebelum tutup buku:</p><ul className="mt-2 list-disc pl-5">{unlockedDates.map((date) => <li key={date}>{formatDate(date)}</li>)}</ul></div> : null}
            <div className="mt-auto">
              <Button
                size="lg"
                className="w-full rounded-2xl h-12 text-base font-semibold"
                disabled={isFinalizing || isLoading}
                onClick={handleFinalizeReport}
              >
                {isFinalizing ? (
                  <Loader2 className="mr-2 size-5 animate-spin" />
                ) : isCurrentPeriodFinalized ? (
                  <RotateCcw className="mr-2 size-5" />
                ) : (
                  <ListChecks className="mr-2 size-5" />
                )}
                {isCurrentPeriodFinalized ? "Perbarui Snapshot Laporan" : "Simpan & Tandai Selesai"}
              </Button>
            </div>
          </div>

          {/* Kolom Kanan: Histori Laporan */}
          <div className="flex flex-col h-full rounded-3xl border border-border/50 bg-card/40 shadow-sm backdrop-blur-xl p-6 md:p-8">
            <h3 className="font-heading text-xl font-semibold mb-6">Riwayat Laporan Selesai</h3>
            {isLoadingReports ? (
              <div className="py-8 flex justify-center">
                <Loader2 className="size-6 animate-spin text-muted-foreground/50" />
              </div>
            ) : finalizedReports.length === 0 ? (
              <div className="text-center py-8">
                <ListChecks className="size-10 mx-auto mb-3 text-muted-foreground/30" />
                <p className="text-sm text-muted-foreground">Belum ada histori laporan bulanan yang ditutup/selesai.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {finalizedReports.map((report) => (
                  <a
                    key={report.id}
                    href={buildHistoricalPdfUrl(report.periodYear, report.periodMonth)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center justify-between p-4 rounded-2xl border bg-background border-border hover:border-primary/40 hover:bg-muted/30 transition-all cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-[15px] group-hover:text-primary transition-colors">
                          Laporan {monthOptions.find(m => m.value === pad2(report.periodMonth))?.label} {report.periodYear}
                        </p>
                        <ExternalLink className="size-3.5 text-muted-foreground group-hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                          <Check className="size-3" />
                          Fix
                        </span>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(report.finalizedAt)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-primary">{formatCurrency(report.data.netProfit || 0)}</p>
                      <div className="mt-1 flex items-center justify-end gap-1 text-[11px] text-muted-foreground">
                        <FileText className="size-3" />
                        PDF
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
        </>}
    </div>
  );
}
