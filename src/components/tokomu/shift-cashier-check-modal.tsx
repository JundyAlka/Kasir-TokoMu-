"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Loader2,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useSession } from "@/lib/auth-client";
import { UserAvatar } from "@/components/auth/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Role } from "@/lib/server/rbac";
import { cn } from "@/lib/utils";

type SwitchableUser = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  role: string;
};

type ShiftCurrentPayload = {
  session?: {
    id: string;
    shiftName: string;
    cashierUserId: string;
    cashierName: string;
  } | null;
  activeShift?: {
    id: string;
    name: string;
  } | null;
};

type CheckMode = "pre-open" | "active" | "mismatch";

type ShiftCheckState = {
  storageKey: string;
  mode: CheckMode;
  shiftName: string;
  sessionCashierName: string | null;
  isPreview: boolean;
};

const STORAGE_PREFIX = "tokomu.shift-cashier-check.v1";

const roleBadge: Record<string, { label: string; className: string }> = {
  pimpinan: {
    label: "Pimpinan",
    className: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  },
  pengelola_keuangan: {
    label: "Keuangan",
    className: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  },
  kasir: {
    label: "Kasir",
    className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  },
};

function getJakartaNow() {
  const now = new Date();
  const dateKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const hourStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    hour12: false,
  }).format(now);
  const hour = Number(hourStr);
  return { dateKey, hour: Number.isFinite(hour) ? hour : 8 };
}

function setGlobalFlag(isOpen: boolean) {
  (window as unknown as { __tokomuShiftCheckOpen?: boolean }).__tokomuShiftCheckOpen = isOpen;
}

export function ShiftCashierCheckModal({ role }: Readonly<{ role: Role }>) {
  const { data: session } = useSession();
  const currentUserId = session?.user?.id ?? null;
  const currentUserName = session?.user?.name || "Akun Aktif";
  const currentUserEmail = session?.user?.email || "";

  const [open, setOpen] = useState(false);
  const [check, setCheck] = useState<ShiftCheckState | null>(null);
  const [avatarImage, setAvatarImage] = useState<string | null>(null);
  const [switchableUsers, setSwitchableUsers] = useState<SwitchableUser[]>([]);
  const [showSwitchList, setShowSwitchList] = useState(false);
  const [isSwitching, setIsSwitching] = useState<string | null>(null);
  const hasEvaluatedRef = useRef(false);

  useEffect(() => {
    setAvatarImage(session?.user?.image ?? null);
  }, [currentUserId, session?.user?.image]);

  useEffect(() => {
    function handleAvatarUpdated(event: Event) {
      const detail = (event as CustomEvent<{ userId?: string; image?: string | null }>).detail;
      if (!detail || !currentUserId) return;
      if (detail.userId === currentUserId) {
        setAvatarImage(detail.image ?? null);
      } else {
        setSwitchableUsers((prev) =>
          prev.map((u) => (u.id === detail.userId ? { ...u, image: detail.image ?? null } : u))
        );
      }
    }

    window.addEventListener("user-avatar-updated", handleAvatarUpdated);
    return () => window.removeEventListener("user-avatar-updated", handleAvatarUpdated);
  }, [currentUserId]);

  const evaluateShiftCheck = useCallback(
    async (forceCheck = false) => {
      if (!currentUserId) return;
      if (!forceCheck && hasEvaluatedRef.current) return;
      hasEvaluatedRef.current = true;

      const { dateKey, hour } = getJakartaNow();
      const params = new URLSearchParams(window.location.search);
      const isPreview = params.get("previewShiftCheck") === "1";

      let shiftData: ShiftCurrentPayload | null = null;
      try {
        const shiftRes = await fetch("/api/shifts/current", { cache: "no-store" });
        if (shiftRes.ok) {
          shiftData = (await shiftRes.json().catch(() => null)) as ShiftCurrentPayload | null;
        }
      } catch {
        return;
      }

      let mode: CheckMode = "pre-open";
      let contextKey = "";
      let shiftName = "";
      let sessionCashierName: string | null = null;

      if (shiftData?.session?.id) {
        const isMismatch = shiftData.session.cashierUserId !== currentUserId;
        contextKey = `session:${shiftData.session.id}`;
        shiftName = shiftData.session.shiftName || "Shift Aktif";
        sessionCashierName = shiftData.session.cashierName || null;
        mode = isMismatch ? "mismatch" : "active";
      } else {
        const fallbackSlot = hour < 14 ? "shift-1" : "shift-2";
        const fallbackLabel = hour < 14 ? "Shift 1 (Pagi)" : "Shift 2 (Sore)";
        const slotId = shiftData?.activeShift?.id || fallbackSlot;
        shiftName = shiftData?.activeShift?.name || fallbackLabel;
        contextKey = `pre-open:${slotId}`;
        mode = "pre-open";
      }

      const storageKey = `${STORAGE_PREFIX}:${dateKey}:${contextKey}:${currentUserId}`;

      if (!isPreview) {
        try {
          if (window.localStorage.getItem(storageKey) === "1") {
            setGlobalFlag(false);
            return;
          }
        } catch {
          // Proceed to show modal if storage is unavailable
        }
      }

      // Only fetch switchable users when the modal is actually going to open
      try {
        const usersRes = await fetch("/api/auth/switchable-users", { cache: "no-store" });
        if (usersRes.ok) {
          const usersData = (await usersRes.json().catch(() => null)) as {
            users?: SwitchableUser[];
            currentUserImage?: string | null;
          } | null;
          if (usersData) {
            setSwitchableUsers(usersData.users ?? []);
            if (usersData.currentUserImage !== undefined) {
              setAvatarImage(usersData.currentUserImage ?? null);
            }
          }
        }
      } catch {
        // Ignore switchable users error; modal still renders active cashier info
      }

      setCheck({
        storageKey,
        mode,
        shiftName,
        sessionCashierName,
        isPreview,
      });
      setShowSwitchList(false);
      setGlobalFlag(true);
      setOpen(true);
    },
    [currentUserId]
  );

  useEffect(() => {
    if (!currentUserId) return;
    const timer = window.setTimeout(() => {
      void evaluateShiftCheck(false);
    }, 300);

    const handleShiftUpdated = () => {
      void evaluateShiftCheck(true);
    };

    window.addEventListener("cashier-shift-updated", handleShiftUpdated);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("cashier-shift-updated", handleShiftUpdated);
      setGlobalFlag(false);
    };
  }, [currentUserId, evaluateShiftCheck]);

  function handleConfirm() {
    if (check && !check.isPreview) {
      try {
        window.localStorage.setItem(check.storageKey, "1");
      } catch {
        // Ignore storage quota errors
      }
    }
    setOpen(false);
    setGlobalFlag(false);
    window.dispatchEvent(new CustomEvent("shift-cashier-check-closed"));
  }

  async function handleSwitch(target: SwitchableUser) {
    setIsSwitching(target.id);
    try {
      const res = await fetch("/api/auth/switch-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: target.id }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "Gagal ganti akun.");
      }

      toast.success(`Berhasil beralih ke akun ${target.name}`);
      setOpen(false);
      setGlobalFlag(false);
      window.location.reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal ganti akun.");
    } finally {
      setIsSwitching(null);
    }
  }

  if (!check || !currentUserId) return null;

  const badge = roleBadge[role];
  const headerBadge =
    check.mode === "mismatch"
      ? {
          label: "Peringatan Pergantian Shift",
          className: "bg-amber-600 text-white hover:bg-amber-600",
        }
      : check.mode === "active"
        ? {
            label: "Konfirmasi Shift Aktif",
            className: "bg-emerald-600 text-white hover:bg-emerald-600",
          }
        : {
            label: "Persiapan Buka Shift",
            className: "bg-primary text-primary-foreground hover:bg-primary",
          };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          handleConfirm();
        }
      }}
    >
      <DialogContent className="sm:max-w-md rounded-[28px] border border-primary/30 bg-card p-0 gap-0 overflow-hidden shadow-2xl">
        <DialogHeader className="p-5 sm:p-6 pb-4 bg-gradient-to-b from-primary/14 to-transparent border-b border-border/60 text-left">
          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            <Badge className={cn("rounded-full text-[11px] font-bold px-2.5 py-0.5", headerBadge.className)}>
              {headerBadge.label}
            </Badge>
            <Badge
              variant="outline"
              className="rounded-full border-border bg-background/80 text-[11px] font-medium gap-1"
            >
              <Clock className="size-3 text-primary" />
              {check.shiftName}
            </Badge>
          </div>
          <DialogTitle className="font-heading text-xl font-bold tracking-tight flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary shrink-0" />
            <span>Konfirmasi Akun Kasir</span>
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm text-muted-foreground mt-1 leading-relaxed">
            Pastikan nama akun di bawah ini sudah sesuai dengan kasir yang bertugas sebelum memulai transaksi.
          </DialogDescription>
        </DialogHeader>

        <div className="p-5 sm:p-6 space-y-4">
          {/* Active cashier spotlight card */}
          <div className="flex flex-col items-center text-center rounded-2xl border border-primary/25 bg-primary/8 px-4 py-5">
            <UserAvatar
              name={currentUserName}
              email={currentUserEmail}
              image={avatarImage}
              size="xl"
              className="ring-2 ring-primary/35 shadow-md"
            />
            <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Akun Kasir yang Aktif
            </p>
            <p className="mt-1 font-heading text-2xl font-bold tracking-tight text-foreground">
              {currentUserName}
            </p>
            <div className="mt-1.5 flex items-center justify-center gap-2">
              {badge && (
                <span
                  className={cn(
                    "rounded-md px-2 py-0.5 text-[11px] font-semibold leading-none",
                    badge.className
                  )}
                >
                  {badge.label}
                </span>
              )}
              {currentUserEmail && (
                <span className="truncate text-xs text-muted-foreground max-w-[200px]">
                  {currentUserEmail}
                </span>
              )}
            </div>
            <p className="mt-2.5 rounded-full bg-background/85 border border-border/60 px-3 py-1 text-xs font-medium text-foreground">
              {check.mode === "pre-open"
                ? `Akan Membuka: ${check.shiftName}`
                : `Shift Aktif: ${check.shiftName}`}
            </p>
          </div>

          {/* Mismatch warning strip */}
          {check.mode === "mismatch" && check.sessionCashierName && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/12 p-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                Shift ini dibuka atas nama <strong>{check.sessionCashierName}</strong>, namun akun yang login saat ini adalah <strong>{currentUserName}</strong>. Jika berganti kasir, silakan switch akun terlebih dahulu.
              </span>
            </div>
          )}

          {/* Action buttons */}
          <div className="space-y-2">
            <Button
              type="button"
              size="lg"
              className="h-11 w-full rounded-2xl font-semibold gap-2"
              onClick={handleConfirm}
              disabled={isSwitching !== null}
            >
              <CheckCircle2 className="size-4" />
              <span>Oke, Nama Kasir Sudah Benar</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-10 w-full rounded-2xl font-medium gap-2"
              onClick={() => setShowSwitchList((prev) => !prev)}
              disabled={isSwitching !== null}
            >
              <ArrowRightLeft className="size-4" />
              <span>{showSwitchList ? "Tutup Daftar Akun" : "Bukan Saya / Switch Akun"}</span>
              {switchableUsers.length > 0 && !showSwitchList && (
                <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold">
                  {switchableUsers.length}
                </span>
              )}
            </Button>
          </div>

          {/* Inline 1-click Switch Account List */}
          {showSwitchList && (
            <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/30 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Users className="size-3.5" />
                Pilih Akun Kasir (1-Klik Switch)
              </p>
              {switchableUsers.length > 0 ? (
                <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
                  {switchableUsers.map((user) => {
                    const userBadge = roleBadge[user.role];
                    const switching = isSwitching === user.id;
                    return (
                      <div
                        key={user.id}
                        className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-card p-2.5"
                      >
                        <UserAvatar
                          name={user.name}
                          email={user.email}
                          image={user.image}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-semibold">{user.name}</p>
                            {userBadge && (
                              <span
                                className={cn(
                                  "shrink-0 rounded px-1.5 py-0.5 text-[9px] font-medium leading-none",
                                  userBadge.className
                                )}
                              >
                                {userBadge.label}
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 shrink-0 gap-1 rounded-lg px-2.5 text-xs font-semibold"
                          onClick={() => void handleSwitch(user)}
                          disabled={isSwitching !== null}
                        >
                          {switching ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <ArrowRightLeft className="size-3" />
                          )}
                          <span>{switching ? "..." : "Switch"}</span>
                        </Button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="py-2 text-center text-xs text-muted-foreground">
                  Belum ada akun kasir lain di toko ini. Anda dapat menambahkan akun di menu Kelola Karyawan.
                </p>
              )}
            </div>
          )}

          {check.mode === "pre-open" && (
            <div className="flex justify-center pt-0.5">
              <Link
                href="/harian-shift"
                onClick={handleConfirm}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <span>Buka Halaman Harian &amp; Shift</span>
                <ArrowRight className="size-3" />
              </Link>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
