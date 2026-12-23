"use client";

import { useEffect, useState } from "react";
import { BanknoteArrowDown, Check, Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/lib/format";

type InvestorPayoutDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  investorId: string;
  investorName: string;
  suggestedAmount?: number;
  onRecorded?: () => void;
};

export function InvestorPayoutDialog({
  open,
  onOpenChange,
  investorId,
  investorName,
  suggestedAmount = 0,
  onRecorded,
}: InvestorPayoutDialogProps) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [recordAsShiftExpense, setRecordAsShiftExpense] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setAmount(suggestedAmount > 0 ? String(Math.round(suggestedAmount)) : "");
      setNote(`Setor / Payout ${investorName}`);
      setRecordAsShiftExpense(true);
    }
  }, [open, investorName, suggestedAmount]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const numericAmount = Math.round(Number(amount.replace(/\D/g, "")) || 0);
    if (numericAmount <= 0) {
      toast.error("Nominal pembayaran / payout harus lebih dari Rp 0.");
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch("/api/payouts/record", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          investorId,
          amount: numericAmount,
          note: note.trim() || `Pembayaran / Payout ${investorName}`,
          recordAsShiftExpense,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        mode?: string;
      } | null;

      if (!res.ok) {
        throw new Error(data?.error || "Gagal mencatat pembayaran / payout.");
      }

      toast.success(
        recordAsShiftExpense
          ? `Payout ${formatCurrency(numericAmount)} untuk ${investorName} berhasil dicatat & memotong kas shift.`
          : `Payout ${formatCurrency(numericAmount)} untuk ${investorName} berhasil dicatat.`
      );
      if (recordAsShiftExpense) {
        window.dispatchEvent(new CustomEvent("cashier-shift-updated"));
      }
      onOpenChange(false);
      onRecorded?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mencatat payout.");
    } finally {
      setIsSaving(false);
    }
  }

  const parsedAmount = Math.round(Number(amount.replace(/\D/g, "")) || 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl border border-orange-500/30 bg-card p-5 shadow-2xl">
        <DialogHeader className="text-left">
          <DialogTitle className="font-heading text-xl font-bold flex items-center gap-2">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-400">
              <BanknoteArrowDown className="size-5" />
            </span>
            <span>Catat Payout / Pembayaran</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Catat setoran atau pembayaran ke <strong className="text-foreground">{investorName}</strong>. Angka <em>Payout bulan ini</em> akan langsung terupdate otomatis.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 py-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="payout-amount" className="text-xs font-semibold">
                Nominal Pembayaran / Payout (Rp) *
              </Label>
              {suggestedAmount > 0 ? (
                <button
                  type="button"
                  onClick={() => setAmount(String(Math.round(suggestedAmount)))}
                  className="text-[11px] font-semibold text-orange-600 hover:underline dark:text-orange-400 cursor-pointer"
                >
                  Pakai {formatCurrency(suggestedAmount)}
                </button>
              ) : null}
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                Rp
              </span>
              <Input
                id="payout-amount"
                type="text"
                inputMode="numeric"
                value={parsedAmount > 0 ? new Intl.NumberFormat("id-ID").format(parsedAmount) : ""}
                onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
                placeholder="0"
                className="h-11 rounded-xl pl-10 text-base font-bold tabular-nums"
                autoFocus
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="payout-note" className="text-xs font-semibold">
              Catatan / Keterangan (Opsional)
            </Label>
            <Input
              id="payout-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: Setor penjualan minggu ini"
              className="h-10 rounded-xl text-sm"
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-muted/35 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={recordAsShiftExpense}
              onChange={(e) => setRecordAsShiftExpense(e.target.checked)}
              className="mt-0.5 size-4 rounded accent-orange-500"
            />
            <div className="space-y-0.5 text-xs">
              <p className="font-semibold text-foreground flex items-center gap-1.5">
                <Wallet className="size-3.5 text-orange-500" />
                Catat juga sebagai Pengeluaran Kas Laci Shift
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Jika shift belum dibuka atau pembayaran dilakukan via transfer di luar kas laci, matikan centang ini.
              </p>
            </div>
          </label>

          <DialogFooter className="pt-3 border-t border-border/60 gap-2">
            <Button
              type="button"
              variant="outline"
              className="rounded-xl h-9 text-xs sm:text-sm"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              Batal
            </Button>
            <Button
              type="submit"
              className="rounded-xl h-9 bg-orange-500 text-white hover:bg-orange-600 text-xs sm:text-sm font-semibold gap-1.5 cursor-pointer"
              disabled={isSaving}
            >
              {isSaving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
              <span>{isSaving ? "Menyimpan..." : "Simpan Payout"}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
