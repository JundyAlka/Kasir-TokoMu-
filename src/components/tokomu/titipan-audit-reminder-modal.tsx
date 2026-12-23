"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2, ClipboardCheck, Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Role } from "@/lib/server/rbac";

const ACTIVE_AUDIT_DATES = ["2026-12-24", "2026-12-25", "2026-12-26"] as const;
const STORAGE_PREFIX = "tokomu.titipan-audit-ack.v1";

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

type AuditNoticeState = {
  storageKey: string;
  dayNumber: number;
  shiftLabel: string;
  isPreview: boolean;
};

export function TitipanAuditReminderModal({ role }: Readonly<{ role: Role }>) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<AuditNoticeState | null>(null);

  useEffect(() => {
    let active = true;

    let onShiftCheckClosed: (() => void) | null = null;

    async function checkNotice() {
      const { dateKey, hour } = getJakartaNow();
      const params = new URLSearchParams(window.location.search);
      const isPreview = params.get("previewTitipanNotice") === "1";
      const dayIndex = ACTIVE_AUDIT_DATES.indexOf(
        dateKey as (typeof ACTIVE_AUDIT_DATES)[number]
      );

      if (dayIndex === -1 && !isPreview) {
        return;
      }

      let sessionId = "";
      let sessionShiftName = "";
      try {
        const res = await fetch("/api/shifts/current", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as {
            session?: { id?: string; shiftName?: string } | null;
          };
          if (data?.session?.id) {
            sessionId = data.session.id;
            sessionShiftName = data.session.shiftName ?? "";
          }
        }
      } catch {
        // Fallback to time-based shift slot
      }

      if (!active) return;

      const fallbackSlot = hour < 14 ? "shift-1" : "shift-2";
      const fallbackLabel = hour < 14 ? "Shift 1 (Pagi)" : "Shift 2 (Sore)";
      const shiftLabel = sessionShiftName.trim() || fallbackLabel;
      const slotKey = sessionId || fallbackSlot;
      const storageKey = `${STORAGE_PREFIX}:${dateKey}:${slotKey}`;

      if (!isPreview) {
        try {
          if (window.localStorage.getItem(storageKey) === "1") {
            return;
          }
        } catch {
          // Ignore storage error and show modal
        }
      }

      setNotice({
        storageKey,
        dayNumber: dayIndex >= 0 ? dayIndex + 1 : 1,
        shiftLabel,
        isPreview,
      });

      const isShiftCheckOpen = Boolean(
        (window as unknown as { __tokomuShiftCheckOpen?: boolean }).__tokomuShiftCheckOpen
      );
      if (isShiftCheckOpen) {
        onShiftCheckClosed = () => {
          if (active) setOpen(true);
        };
        window.addEventListener("shift-cashier-check-closed", onShiftCheckClosed, { once: true });
      } else {
        setOpen(true);
      }
    }

    const timer = window.setTimeout(() => {
      void checkNotice();
    }, 1200);

    return () => {
      active = false;
      window.clearTimeout(timer);
      if (onShiftCheckClosed) {
        window.removeEventListener("shift-cashier-check-closed", onShiftCheckClosed);
      }
    };
  }, []);

  function handleAcknowledge() {
    if (notice && !notice.isPreview) {
      try {
        window.localStorage.setItem(notice.storageKey, "1");
      } catch {
        // Ignore quota errors
      }
    }
    setOpen(false);
  }

  if (!notice) return null;

  const isCashier = role === "kasir";

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          handleAcknowledge();
        }
      }}
    >
      <DialogContent className="sm:max-w-lg rounded-3xl border border-amber-500/40 bg-card p-0 gap-0 shadow-2xl overflow-hidden">
        <DialogHeader className="p-5 sm:p-6 pb-4 bg-gradient-to-b from-amber-500/14 to-transparent border-b border-border/60 text-left">
          <div className="flex flex-wrap items-center gap-2 mb-2.5">
            <Badge className="rounded-full bg-amber-600 text-white hover:bg-amber-600 text-[11px] font-bold px-2.5 py-0.5">
              Hari {notice.dayNumber} dari 3
            </Badge>
            <Badge
              variant="outline"
              className="rounded-full border-amber-500/40 bg-background/80 text-amber-800 dark:text-amber-300 text-[11px] font-semibold"
            >
              {notice.shiftLabel}
            </Badge>
          </div>
          <div className="flex items-start gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
              <ClipboardCheck className="size-5" />
            </div>
            <div>
              <DialogTitle className="font-heading text-xl font-bold tracking-tight text-foreground">
                Koreksi Data Barang Titipan
              </DialogTitle>
              <DialogDescription className="text-xs sm:text-sm text-muted-foreground mt-1 leading-relaxed">
                Ada pembaruan daftar barang titipan &amp; pengelompokan pemilik. Mohon bantu periksa dan koreksi data produk saat shift ini.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-5 sm:p-6 space-y-3.5 text-xs sm:text-sm">
          <div className="rounded-2xl border border-border/70 bg-muted/40 p-3.5 space-y-2">
            <p className="font-semibold text-foreground flex items-center gap-2">
              <Package className="size-4 text-primary shrink-0" />
              Hal yang perlu dikoreksi:
            </p>
            <ul className="space-y-1.5 text-muted-foreground list-disc pl-5 leading-relaxed">
              <li>
                <strong className="text-foreground">Nama pemilik / penitip</strong> (contoh: <em>Bapak</em>, <em>Raden</em>, <em>Alfinda</em>, <em>Padimas</em>, <em>Slondok</em>, <em>Kerupuk</em>, <em>Arshaka</em>, <em>Intern Parfum</em>, dll.).
              </li>
              <li>
                <strong className="text-foreground">Nama produk &amp; varian</strong> agar sesuai barang fisik di rak toko.
              </li>
              <li>
                <strong className="text-foreground">Harga titip (modal) &amp; harga jual</strong>, terutama item bertanda <span className="font-semibold text-amber-700 dark:text-amber-400">CEK ULANG</span> atau yang harga jualnya terlihat tidak wajar.
              </li>
              <li>
                <strong className="text-foreground">Jumlah stok fisik</strong> yang tersedia saat ini.
              </li>
            </ul>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <AlertCircle className="size-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              Pemberitahuan ini tampil otomatis selama <strong>3 hari (24–26 Desember 2026)</strong> untuk <strong>2 shift setiap hari</strong> agar seluruh data barang titipan akurat.
            </span>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {isCashier ? (
              <Link
                href="/inventaris"
                onClick={handleAcknowledge}
                className="inline-flex items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-2 text-xs font-semibold text-primary hover:bg-primary/15 transition-colors"
              >
                Buka Inventaris &amp; Cek Produk
                <ArrowRight className="size-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/bagi-hasil"
                  onClick={handleAcknowledge}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-2 text-xs font-semibold text-primary hover:bg-primary/15 transition-colors"
                >
                  Buka Preview Bagi Hasil
                  <ArrowRight className="size-3.5" />
                </Link>
                <Link
                  href="/investor"
                  onClick={handleAcknowledge}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
                >
                  Kelola Pemilik Titipan
                  <ArrowRight className="size-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>

        <DialogFooter className="px-5 sm:px-6 py-4 border-t border-border/60 bg-muted/25">
          <Button
            type="button"
            className="w-full sm:w-auto h-10 rounded-xl font-semibold gap-2 px-5"
            onClick={handleAcknowledge}
          >
            <CheckCircle2 className="size-4" />
            Saya Mengerti &amp; Akan Koreksi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
