"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BanknoteArrowDown,
  CalendarClock,
  ChevronsLeft,
  ChevronsRight,
  FileChartColumn,
  HandCoins,
  Gauge,
  Info,
  Landmark,
  ListChecks,
  MessageSquare,
  Package2,
  ScrollText,
  Settings2,
  ShoppingBasket,
  Sparkles,
  Store,
  UserCog,
  Wallet,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { AccountPanel } from "@/components/auth/account-panel";
const AIAssistantPanel = dynamic(
  () => import("@/components/warung/ai-assistant-panel").then((mod) => mod.AIAssistantPanel),
  { ssr: false }
);
import { ShiftCashierCheckModal } from "@/components/tokomu/shift-cashier-check-modal";
import { TitipanAuditReminderModal } from "@/components/tokomu/titipan-audit-reminder-modal";
import { useAppState } from "@/components/providers/app-state-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { RoleProvider } from "@/components/role-gate";
import { cn } from "@/lib/utils";
import { isCashierRestrictedPath } from "@/lib/transaction-import-ui";
import { isReportReminderWindow } from "@/lib/report-reminder";
import type { Role } from "@/lib/server/rbac";
import { toast } from "sonner";

const navigation = [
  { href: "/kasir", label: "Kasir", icon: ShoppingBasket, roles: ["pimpinan", "pengelola_keuangan", "kasir"] },
  { href: "/dashboard", label: "Dashboard", icon: Gauge, roles: ["pimpinan", "pengelola_keuangan", "kasir"] },
  { href: "/inventaris", label: "Inventaris", icon: Package2, roles: ["pimpinan", "pengelola_keuangan", "kasir"] },
  { href: "/pengeluaran", label: "Pengeluaran & Restok", icon: BanknoteArrowDown, roles: ["pimpinan", "pengelola_keuangan", "kasir"] },
  { href: "/harian-shift", label: "Harian & Shift", icon: CalendarClock, roles: ["pimpinan", "pengelola_keuangan", "kasir"] },
  { href: "/buku-hutang", label: "Buku Hutang", icon: Wallet, roles: ["pimpinan", "pengelola_keuangan", "kasir"] },
  { href: "/investor", label: "Investor", icon: Landmark, roles: ["pimpinan", "pengelola_keuangan", "kasir"] },
  { href: "/bagi-hasil", label: "Bagi Hasil", icon: HandCoins, roles: ["pimpinan", "pengelola_keuangan", "kasir"] },
  { href: "/laporan", label: "Laporan", icon: FileChartColumn, roles: ["pimpinan", "pengelola_keuangan", "kasir"] },
  { href: "/laporan-pcm", label: "Laporan PCM", icon: ScrollText, roles: ["pimpinan"] },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings2, roles: ["pimpinan", "pengelola_keuangan", "kasir"] },
  { href: "/pengaturan/whatsapp", label: "WhatsApp Laporan", icon: MessageSquare, roles: ["pimpinan", "pengelola_keuangan"] },
  { href: "/pengaturan/karyawan", label: "Kelola Karyawan", icon: UserCog, roles: ["pimpinan"] },
  { href: "/pengaturan/audit-log", label: "Audit Log", icon: ListChecks, roles: ["pimpinan"] },
] satisfies Array<{ href: string; label: string; icon: typeof Gauge; roles: Role[] }>;

const layoutStorageKey = "warungos.shell.layout.v2";
const defaultSidebarWidth = 280;
const defaultAiWidth = 320;
const minSidebarWidth = 260;
const maxSidebarWidth = 320;
const minAiWidth = 280;
const maxAiWidth = 460;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

const POS_TAGLINE = "Kasir Cepat, Pembukuan Rapi";

export function AppShell({
  children,
  role,
  initialStoreName,
}: Readonly<{
  children: React.ReactNode;
  role: Role;
  initialStoreName?: string;
}>) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { settings } = useAppState();
  const displayStoreName = settings.storeName?.trim() || initialStoreName?.trim() || "TokoMu";
  const visibleNavigation = useMemo(
    () => navigation.filter((item) => item.roles.includes(role)),
    [role]
  );
  const [optimisticHref, setOptimisticHref] = useState<string | null>(null);
  const effectivePathname = optimisticHref ?? pathname;
  const exactActiveHref = visibleNavigation.find((item) => effectivePathname === item.href)?.href;
  const isNavigating = optimisticHref !== null && optimisticHref !== pathname;
  const [aiOpen, setAiOpen] = useState(false);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [tabletSidebarExpanded, setTabletSidebarExpanded] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(defaultSidebarWidth);
  const [aiWidth, setAiWidth] = useState(defaultAiWidth);
  const [isResizing, setIsResizing] = useState(false);
  const [hasPendingMonthlyReport, setHasPendingMonthlyReport] = useState(false);
  const [hasPendingPcmReport, setHasPendingPcmReport] = useState(false);
  const [pendingPcmPeriod, setPendingPcmPeriod] = useState<string | null>(null);
  const [liveClock, setLiveClock] = useState("");
  const unsavedTransactionsRef = useRef(false);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const datePart = new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        weekday: "short",
        day: "numeric",
        month: "short",
      }).format(now);
      const timePart = new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
        .format(now)
        .replace(".", ":");
      setLiveClock(`${datePart} • ${timePart}`);
    };
    updateClock();
    const id = window.setInterval(updateClock, 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (isCashierRestrictedPath(role, pathname)) {
      router.replace("/dashboard?notice=akses-dibatasi");
      return;
    }

    if (searchParams.get("notice") === "akses-dibatasi") {
      toast.error("Halaman ini hanya tersedia untuk pimpinan atau pengelola keuangan.");
      router.replace("/dashboard");
    }
  }, [pathname, role, router, searchParams]);

  useEffect(() => {
    document.title = `${displayStoreName} — ${POS_TAGLINE}`;
  }, [displayStoreName]);

  useEffect(() => {
    setOptimisticHref(null);
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [pathname]);

  // Warm up primary dashboard routes during idle time for instant menu switching
  useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const item of visibleNavigation.slice(0, 6)) {
        if (item.href !== pathname) {
          router.prefetch(item.href);
        }
      }
    }, 1500);
    return () => window.clearTimeout(timer);
    // Run once per role/initial load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  useEffect(() => {
    if (!tabletSidebarExpanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setTabletSidebarExpanded(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tabletSidebarExpanded]);

  useEffect(() => {
    let mounted = true;
    let refetchTimer: ReturnType<typeof setTimeout> | null = null;

    function fetchReportsStatus() {
      if (role === "kasir") {
        setHasPendingMonthlyReport(false);
        setHasPendingPcmReport(false);
        return;
      }

      const ts = Date.now();
      fetch(`/api/reports/monthly?t=${ts}`, { cache: "no-store" }).then((res) => (res.ok ? res.json() : null)).catch(() => null).then((monthlyData) => {
        if (!mounted) return;

        const now = new Date();
        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth() + 1;
        const currentPeriodStr = `${currentYear}-${String(currentMonth).padStart(2, "0")}`;

        const currentSnapshot = monthlyData?.reports?.find((r: any) =>
          r.periodYear === currentYear && r.periodMonth === currentMonth
        );
        const staleSnapshotPeriod = monthlyData?.notifications?.snapshotOutdatedPeriods?.find((p: string) => p === currentPeriodStr) ?? null;
        const stalePcmPeriod = monthlyData?.notifications?.pcmOutdatedPeriods?.find((p: string) => p === currentPeriodStr) ?? null;

        // Info 'Perbarui' hanya muncul jika user SUDAH mengaktifkan/menyimpan snapshot (final),
        // dan kemudian ada transaksi baru atau perubahan yang menyebabkan snapshot stale.
        const isSnapshotActiveAndFinalized = Boolean(currentSnapshot && currentSnapshot.status === "final");
        const monthlyPending = isSnapshotActiveAndFinalized && Boolean(staleSnapshotPeriod);
        setHasPendingMonthlyReport(monthlyPending);

        // PCM becomes actionable only once its source snapshot is finalized and PCM data is outdated.
        setHasPendingPcmReport(isSnapshotActiveAndFinalized && Boolean(stalePcmPeriod));
        setPendingPcmPeriod(stalePcmPeriod);
      });
    }

    const initialTimer = setTimeout(fetchReportsStatus, 1200);

    function handlePcmUpdate(e: any) {
      if (role === "kasir") {
        setHasPendingMonthlyReport(false);
        setHasPendingPcmReport(false);
        return;
      }
      if (e.detail?.action === "snapshot_updated" || e.detail?.action === "finalized") {
        unsavedTransactionsRef.current = false;
        setHasPendingMonthlyReport(false);
      } else if (e.detail?.action === "updated") {
        setHasPendingPcmReport(false);
      }
      if (refetchTimer) clearTimeout(refetchTimer);
      refetchTimer = setTimeout(fetchReportsStatus, 600);
    }

    window.addEventListener("pcm-reports-updated", handlePcmUpdate);
    return () => {
      mounted = false;
      clearTimeout(initialTimer);
      if (refetchTimer) clearTimeout(refetchTimer);
      window.removeEventListener("pcm-reports-updated", handlePcmUpdate);
    };
  }, [role]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        const saved = JSON.parse(window.localStorage.getItem(layoutStorageKey) ?? "{}") as {
          sidebarWidth?: number;
          aiWidth?: number;
        };
        if (typeof saved.sidebarWidth === "number") {
          setSidebarWidth(clamp(saved.sidebarWidth, minSidebarWidth, maxSidebarWidth));
        }
        if (typeof saved.aiWidth === "number") {
          setAiWidth(clamp(saved.aiWidth, minAiWidth, maxAiWidth));
        }
      } catch {
        // Layout preferences are optional.
      }
    });

    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    window.localStorage.setItem(
      layoutStorageKey,
      JSON.stringify({ sidebarWidth, aiWidth })
    );
  }, [aiWidth, sidebarWidth]);

  const handleAiOpenChange = (open: boolean) => {
    setAiOpen(open);
  };

  function handleSidebarResizeStart(event: React.PointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = sidebarWidth;
    setIsResizing(true);

    const handleMove = (moveEvent: PointerEvent) => {
      setSidebarWidth(clamp(startWidth + moveEvent.clientX - startX, minSidebarWidth, maxSidebarWidth));
    };
    const handleEnd = () => {
      setIsResizing(false);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleEnd);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleEnd);
  }

  function handleAiResizeStart(event: React.PointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = aiWidth;
    setIsResizing(true);

    const handleMove = (moveEvent: PointerEvent) => {
      setAiWidth(clamp(startWidth + startX - moveEvent.clientX, minAiWidth, maxAiWidth));
    };
    const handleEnd = () => {
      setIsResizing(false);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleEnd);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleEnd);
  }

  return (
    <div suppressHydrationWarning className={cn("relative flex flex-col h-full w-full overflow-hidden bg-background", isResizing && "select-none cursor-col-resize")}>
      <ShiftCashierCheckModal role={role} />
      <TitipanAuditReminderModal role={role} />
      {/* Instant non-blocking route transition bar */}
      {isNavigating ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 bg-primary/85 transition-opacity duration-150"
        />
      ) : null}

      {/* Zero-reflow backdrop when tablet sidebar overlay is open */}
      {tabletSidebarExpanded ? (
        <div
          aria-hidden="true"
          onClick={() => setTabletSidebarExpanded(false)}
          className="fixed inset-0 z-30 bg-black/20 max-md:hidden 2xl:hidden"
        />
      ) : null}

      <div className="flex flex-1 min-h-0 w-full max-w-none gap-2 p-2 sm:gap-2.5 sm:p-2.5 lg:gap-3 lg:p-3">
        {/* Static 60px rail spacer on tablet when sidebar is expanded as overlay so <main> NEVER reflows */}
        {tabletSidebarExpanded ? (
          <div aria-hidden="true" className="hidden md:block 2xl:hidden w-[60px] shrink-0" />
        ) : null}

        <aside
          className={cn(
            "glass-panel flex max-md:hidden shrink-0 flex-col overflow-hidden rounded-[26px] border border-border/60 shadow-[0_32px_80px_-50px_rgba(68,39,20,0.65)]",
            tabletSidebarExpanded
              ? "fixed inset-y-2 left-2 z-40 w-[260px] items-stretch p-3 shadow-2xl animate-in fade-in-0 slide-in-from-left-2 duration-150 2xl:static 2xl:inset-auto 2xl:z-auto 2xl:h-full 2xl:animate-none"
              : "h-full w-[60px] items-center px-1.5 py-2.5",
            leftCollapsed
              ? "2xl:w-[88px] 2xl:items-center 2xl:px-5 2xl:py-4"
              : "2xl:items-stretch 2xl:p-5 2xl:[width:var(--sidebar-width)]",
          )}
          style={{ "--sidebar-width": `${sidebarWidth}px` } as React.CSSProperties}
        >
          {leftCollapsed ? (
            <div
              title={`${displayStoreName} — ${POS_TAGLINE}`}
              className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm ring-1 ring-orange-400/50"
            >
              <Store className="size-5" />
            </div>
          ) : (
            <div
              className={cn(
                "flex shrink-0",
                tabletSidebarExpanded
                  ? "items-center justify-between gap-2"
                  : "flex-col items-center gap-2",
                "2xl:hidden"
              )}
            >
              {tabletSidebarExpanded ? (
                <div className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-border/70 bg-card/90 px-2.5 py-1 text-[11px] font-semibold text-foreground/85 shadow-2xs">
                  <span className="size-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
                  <span className="truncate">{liveClock || "Live • Kasir"}</span>
                </div>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className={cn(
                  "h-8 w-8 shrink-0 rounded-xl",
                  tabletSidebarExpanded
                    ? "border border-orange-500/35 bg-orange-500/12 text-orange-600 hover:bg-orange-500/20 dark:border-orange-400/35 dark:bg-orange-500/15 dark:text-orange-300 shadow-2xs"
                    : ""
                )}
                onClick={() => setTabletSidebarExpanded((value) => !value)}
                aria-label={tabletSidebarExpanded ? "Ringkas sidebar" : "Lebarkan sidebar"}
                title={tabletSidebarExpanded ? "Ringkas sidebar" : "Lebarkan sidebar"}
              >
                {tabletSidebarExpanded ? (
                  <ChevronsLeft className="size-4" />
                ) : (
                  <ChevronsRight className="size-4" />
                )}
              </Button>
            </div>
          )}

          {!leftCollapsed ? (
            <div className="mb-2.5 hidden shrink-0 items-center justify-between gap-2 2xl:flex">
              <div className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-border/70 bg-card/90 px-2.5 py-1 text-[11px] font-semibold text-foreground/85 shadow-2xs">
                <span className="size-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
                <span className="truncate">{liveClock || "Live • Kasir"}</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setLeftCollapsed(true)}
                aria-label="Tutup sidebar"
                title="Tutup sidebar"
                className="h-8 w-8 shrink-0 rounded-xl border border-orange-500/35 bg-orange-500/12 text-orange-600 shadow-2xs hover:bg-orange-500/20 dark:border-orange-400/35 dark:bg-orange-500/15 dark:text-orange-300"
              >
                <ChevronsLeft className="size-4" />
              </Button>
            </div>
          ) : null}

          {!leftCollapsed ? (
            <div
              className={cn(
                "sidebar-content-fade rounded-[20px] border border-orange-400/70 bg-gradient-to-br from-orange-500 via-orange-500 to-amber-500 px-3.5 py-3 text-white shadow-[0_14px_30px_-14px_rgba(234,88,12,0.75)] dark:border-orange-400/40 dark:from-orange-600 dark:via-orange-600 dark:to-amber-600",
                tabletSidebarExpanded ? "mt-2.5 block sidebar-content-visible" : "hidden 2xl:block 2xl:rounded-[22px] 2xl:px-4 2xl:py-3.5 sidebar-content-visible"
              )}
            >
              <div className="flex items-center gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white ring-1 ring-white/35 2xl:size-10">
                  <Store className="size-4 2xl:size-[18px]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    title={displayStoreName}
                    className="font-heading truncate text-sm font-bold leading-snug tracking-tight text-white 2xl:text-[15px]"
                  >
                    {displayStoreName}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-medium leading-tight text-white/90">
                    {POS_TAGLINE}
                  </p>
                </div>
              </div>
              <div className="mt-2.5 border-t border-white/25 pt-2.5">
                <ThemeToggle variant="brand" />
              </div>
            </div>
          ) : null}

          {leftCollapsed ? (
            <Button
              variant="ghost"
              size="default"
              onClick={() => setLeftCollapsed(false)}
              aria-label="Buka sidebar"
              title="Buka sidebar"
              className="mt-3 hidden size-12 rounded-xl border border-orange-500/35 bg-orange-500/12 p-0 text-orange-600 hover:bg-orange-500/20 2xl:inline-flex dark:border-orange-400/35 dark:bg-orange-500/15 dark:text-orange-300"
            >
              <ChevronsRight className="size-4" />
            </Button>
          ) : null}

          <nav
            className={cn(
              "mt-2.5 flex-1 overflow-y-auto 2xl:mt-3",
              leftCollapsed
                ? "flex flex-col items-center gap-1.5"
                : tabletSidebarExpanded
                  ? "space-y-1.5"
                  : "flex flex-col items-center gap-1.5 2xl:block 2xl:space-y-2",
            )}
          >
            {visibleNavigation.map((item) => {
              const Icon = item.icon;
              const isActive = exactActiveHref
                ? effectivePathname === item.href
                : effectivePathname.startsWith(`${item.href}/`);

              const href = item.href === "/laporan-pcm" && pendingPcmPeriod
                ? `${item.href}?period=${encodeURIComponent(pendingPcmPeriod)}`
                : item.href;

              return (
                <Link
                  key={item.href}
                  href={href}
                  prefetch={true}
                  onMouseEnter={() => router.prefetch(href)}
                  onTouchStart={() => router.prefetch(href)}
                  onClick={() => {
                    if (pathname !== item.href) {
                      setOptimisticHref(item.href);
                    }
                    if (tabletSidebarExpanded) {
                      setTabletSidebarExpanded(false);
                    }
                  }}
                  title={item.label}
                  className={cn(
                    "relative flex items-center gap-2.5 rounded-xl text-xs font-medium transition-colors duration-100 sm:text-sm 2xl:rounded-2xl",
                    leftCollapsed
                      ? "size-12 justify-center"
                      : tabletSidebarExpanded
                        ? "w-full justify-start px-3 py-2 2xl:px-4 2xl:py-3"
                        : "size-10 justify-center 2xl:size-auto 2xl:justify-start 2xl:px-4 2xl:py-3",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-[0_20px_45px_-28px_rgba(186,92,35,0.75)]"
                      : "text-foreground/70 hover:bg-card/50 hover:text-foreground",
                  )}
                >
                  <Icon className={cn("shrink-0", leftCollapsed ? "size-5" : "size-4")} />
                  {!leftCollapsed && (
                    <span className={cn(tabletSidebarExpanded ? "block" : "hidden 2xl:block", "whitespace-nowrap")}>
                      {item.label}
                    </span>
                  )}
                  {/* Badge Notifikasi 1: Laporan Bulanan (/laporan) */}
                  {hasPendingMonthlyReport && role !== "kasir" && item.href === "/laporan" && (
                    <>
                      {/* Expanded Pill Badge */}
                      <span className={cn(
                        "relative ml-auto hidden shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold leading-none tracking-tight text-amber-900 shadow-sm dark:bg-amber-300/25 dark:text-amber-100 dark:border-amber-200/45 border border-amber-500/45",
                        !leftCollapsed && (tabletSidebarExpanded ? "flex" : "2xl:flex"),
                        isActive && "!border-[#f0ae67] !bg-[#fff7ea] !text-[#9a4c1d] shadow-md dark:!border-[#ffbd7b]/80 dark:!bg-[#3c2419] dark:!text-[#ffbd7b]"
                      )}>
                        <Info className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
                        Perbarui
                      </span>
                      {/* Collapsed Dot Badge */}
                      <span
                        className={cn(
                          "absolute top-1 right-1 flex size-2.5 shrink-0 z-10",
                          !leftCollapsed && (tabletSidebarExpanded ? "hidden" : "2xl:hidden")
                        )}
                        title="Ada transaksi baru, perlu perbarui snapshot laporan"
                      >
                        <span
                          className={cn(
                            "relative inline-flex size-2.5 rounded-full ring-2 ring-sidebar",
                            isActive ? "!bg-[#9a4c1d] !ring-[#fff7ea] dark:!bg-[#3c2419] dark:!ring-[#ffbd7b]" : "bg-amber-400"
                          )}
                        />
                      </span>
                    </>
                  )}

                  {/* Badge Notifikasi 2: Laporan PCM (/laporan-pcm) */}
                  {hasPendingPcmReport && role !== "kasir" && item.href === "/laporan-pcm" && (
                    <>
                      {/* Expanded Pill Badge */}
                      <span className={cn(
                        "relative ml-auto hidden shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold leading-none tracking-tight text-amber-900 shadow-sm dark:bg-amber-300/25 dark:text-amber-100 dark:border-amber-200/45 border border-amber-500/45",
                        !leftCollapsed && (tabletSidebarExpanded ? "flex" : "2xl:flex"),
                        isActive && "!border-[#f0ae67] !bg-[#fff7ea] !text-[#9a4c1d] shadow-md dark:!border-[#ffbd7b]/80 dark:!bg-[#3c2419] dark:!text-[#ffbd7b]"
                      )}>
                        <Info className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
                        Update
                      </span>
                      {/* Collapsed Dot Badge */}
                      <span
                        className={cn(
                          "absolute top-1 right-1 flex size-2.5 shrink-0 z-10",
                          !leftCollapsed && (tabletSidebarExpanded ? "hidden" : "2xl:hidden")
                        )}
                        title="Laporan PCM perlu diperbarui"
                      >
                        <span
                          className={cn(
                            "relative inline-flex size-2.5 rounded-full ring-2 ring-sidebar",
                            isActive ? "!bg-[#9a4c1d] !ring-[#fff7ea] dark:!bg-[#3c2419] dark:!ring-[#ffbd7b]" : "bg-amber-400"
                          )}
                        />
                      </span>
                    </>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* AI Chat toggle button */}
          <button
            type="button"
            onClick={() => setAiOpen((v) => !v)}
            aria-label={aiOpen ? "Tutup Asisten AI" : "Buka Asisten AI"}
            title={aiOpen ? "Tutup Asisten AI" : "Buka Asisten AI"}
            className={cn(
              "mt-2 flex items-center gap-2.5 rounded-xl text-xs font-medium transition-all sm:text-sm",
              leftCollapsed
                ? "size-12 justify-center"
                : tabletSidebarExpanded
                  ? "w-full justify-start px-3 py-2 2xl:px-4 2xl:py-3"
                  : "size-10 justify-center 2xl:size-auto 2xl:justify-start 2xl:px-4 2xl:py-3",
              aiOpen
                ? "bg-gradient-to-r from-purple-500/20 to-pink-500/20 text-purple-700 dark:text-purple-300 ring-1 ring-purple-400/30 shadow-sm"
                : "text-foreground/70 hover:bg-card/50 hover:text-foreground",
            )}
          >
            {aiOpen ? (
              <X className={cn("shrink-0", leftCollapsed ? "size-5" : "size-4")} />
            ) : (
              <Sparkles className={cn("shrink-0", leftCollapsed ? "size-5" : "size-4")} />
            )}
            {!leftCollapsed && (
              <span className={cn(tabletSidebarExpanded ? "block" : "hidden 2xl:block", "whitespace-nowrap")}>
                {aiOpen ? "Tutup AI" : "Asisten AI"}
              </span>
            )}
          </button>

          <AccountPanel
            leftCollapsed={leftCollapsed}
            tabletSidebarExpanded={tabletSidebarExpanded}
          />
        </aside>

        {!leftCollapsed ? (
          <button
            type="button"
            aria-label="Atur lebar sidebar"
            title="Tarik untuk mengatur lebar sidebar"
            onPointerDown={handleSidebarResizeStart}
            className="group -mx-2 hidden w-5 shrink-0 touch-none cursor-col-resize items-center justify-center rounded-full 2xl:flex"
          >
            <span className="h-14 w-0.5 rounded-full bg-border transition-colors group-hover:w-1 group-hover:bg-primary/70 group-active:w-1 group-active:bg-primary" />
          </button>
        ) : null}

        <RoleProvider role={role}>
          <main ref={mainRef} className="flex h-full min-w-0 flex-1 flex-col overflow-y-auto px-1 py-0.5 sm:px-2 sm:py-1 2xl:min-w-[680px] pb-20 md:pb-0 [contain:layout]">
            {children}
          </main>
        </RoleProvider>

        {aiOpen ? (
          <button
            type="button"
            aria-label="Atur lebar asisten AI"
            title="Tarik untuk mengatur lebar asisten AI"
            onPointerDown={handleAiResizeStart}
            className="group -mx-2 hidden w-5 shrink-0 touch-none cursor-col-resize items-center justify-center rounded-full md:flex"
          >
            <span className="h-16 w-0.5 rounded-full bg-border transition-colors group-hover:w-1 group-hover:bg-primary/70 group-active:w-1 group-active:bg-primary" />
          </button>
        ) : null}

        {aiOpen ? (
          <AIAssistantPanel open={aiOpen} onOpenChange={handleAiOpenChange} width={aiWidth} role={role} />
        ) : null}
      </div>

      {/* Mobile floating AI chat button */}
      <button
        type="button"
        onClick={() => setAiOpen((v) => !v)}
        aria-label={aiOpen ? "Tutup Asisten AI" : "Buka Asisten AI"}
        className={cn(
          "fixed bottom-20 right-3 z-40 flex size-12 items-center justify-center rounded-full shadow-lg transition-all md:hidden",
          aiOpen
            ? "bg-gradient-to-br from-purple-600 to-pink-500 text-white ring-2 ring-purple-300/50"
            : "bg-gradient-to-br from-purple-500 to-pink-400 text-white hover:scale-105 active:scale-95"
        )}
      >
        {aiOpen ? <X className="size-5" /> : <Sparkles className="size-5" />}
      </button>

      {/* Mobile Bottom Navigation - only shown on screens smaller than md */}
      <nav className="md:hidden flex-shrink-0 border-t border-border/60 bg-card/90 backdrop-blur-md">
        <div className="flex items-center justify-around px-1 py-1.5">
          {visibleNavigation.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const isActive = exactActiveHref
              ? effectivePathname === item.href
              : effectivePathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onTouchStart={() => router.prefetch(item.href)}
                onClick={() => {
                  if (pathname !== item.href) {
                    setOptimisticHref(item.href);
                  }
                }}
                title={item.label}
                className={cn(
                  "relative flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition-colors",
                  isActive
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span className={cn(
                  "flex size-8 items-center justify-center rounded-xl transition-colors",
                  isActive ? "bg-primary/15" : ""
                )}>
                  <Icon className="size-4" />
                </span>
                <span className="truncate">{item.label}</span>
                {/* Red dot for laporan */}
                {hasPendingMonthlyReport && role !== "kasir" && item.href === "/laporan" && (
                  <span className="absolute top-1 right-3 size-2 rounded-full bg-rose-500" />
                )}
                {hasPendingPcmReport && role !== "kasir" && item.href === "/laporan-pcm" && (
                  <span className="absolute top-1 right-3 size-2 rounded-full bg-rose-500" />
                )}
              </Link>
            );
          })}
          {visibleNavigation.length > 5 && (
            <button
              type="button"
              onClick={() => setTabletSidebarExpanded((v) => !v)}
              className="relative flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <span className="flex size-8 items-center justify-center rounded-xl">
                <Settings2 className="size-4" />
              </span>
              <span>Lainnya</span>
            </button>
          )}
        </div>
        {/* Expanded mobile menu for extra nav items */}
        {tabletSidebarExpanded && visibleNavigation.length > 5 && (
          <div className="border-t border-border/40 px-2 pb-2 pt-1.5 grid grid-cols-3 gap-1.5">
            {visibleNavigation.slice(5).map((item) => {
              const Icon = item.icon;
              const isActive = exactActiveHref
                ? pathname === item.href
                : pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setTabletSidebarExpanded(false)}
                  className={cn(
                    "relative flex flex-col items-center gap-0.5 rounded-xl p-2 text-[10px] font-medium transition-colors",
                    isActive
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  )}
                >
                  <Icon className="size-4" />
                  <span className="truncate text-center">{item.label}</span>
                </Link>
              );
            })}
          </div>
        )}
      </nav>
    </div>
  );
}
