"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BadgeDollarSign,
  BanknoteArrowDown,
  Check,
  ChevronDown,
  ChevronUp,
  Package,
  WalletCards,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { InvestorDeactivateButton, InvestorDeleteButton } from "@/components/tokomu/investor-actions";
import { InvestorPayoutDialog } from "@/components/tokomu/investor-payout-dialog";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

export type InvestorConsignmentItem = {
  investmentId: string;
  productId: string | null;
  productName: string;
  unitCost: number;
  sellPrice: number;
  stock: number;
  unitCount: number;
};

export type InvestorSummary = {
  id: string;
  name: string;
  whatsapp: string;
  address: string;
  notes: string;
  partnerType: string;
  isActive: number;
  investmentCount: number;
  totalModal: number;
  totalModalUang: number;
  totalModalBarang: number;
  payoutCountThisMonth: number;
  payoutAmountThisMonth: number;
  totalSoldThisMonth?: number;
  consignmentItems?: InvestorConsignmentItem[];
};

export function InvestorCard({
  investor,
  onDeleted,
  onSelectedChange,
  selectable = false,
  selected = false,
}: Readonly<{
  investor: InvestorSummary;
  onDeleted?: (investorId: string) => void;
  onSelectedChange?: (investorId: string, selected: boolean) => void;
  selectable?: boolean;
  selected?: boolean;
}>) {
  const router = useRouter();
  const [showItems, setShowItems] = useState(false);
  const [payoutDialogOpen, setPayoutDialogOpen] = useState(false);
  const items = investor.consignmentItems ?? [];
  const hasConsignmentSection =
    investor.partnerType === "titipan_bagihasil" ||
    investor.partnerType === "sales_harian" ||
    items.length > 0;
  const soldThisMonth = investor.totalSoldThisMonth ?? 0;

  return (
    <>
      <Card
        className={cn(
          "border-border/60 bg-card/80 transition-colors",
          selected && "border-primary/70 bg-primary/5 ring-1 ring-primary/45"
        )}
      >
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 gap-3">
              {selectable ? (
                <label className="mt-0.5 grid size-8 shrink-0 cursor-pointer place-items-center rounded-xl border border-border/70 bg-background/60 text-transparent transition-colors hover:border-primary/60 has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground">
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={selected}
                    onChange={(event) => onSelectedChange?.(investor.id, event.target.checked)}
                    aria-label={`Pilih ${investor.name}`}
                  />
                  <Check className="size-4" />
                </label>
              ) : null}
              <div className="min-w-0">
                <CardTitle className="truncate font-heading text-xl">{investor.name}</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">{investor.whatsapp || "WA belum diisi"}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 justify-end">
              <Badge variant="outline" className="text-xs font-normal border-primary/30 text-foreground bg-primary/5">
                {investor.partnerType === "titipan_bagihasil"
                  ? "Titipan Bagi Hasil"
                  : investor.partnerType === "sales_harian"
                    ? "Sales Harian"
                    : "Investor Uang"}
              </Badge>
              <Badge variant={investor.isActive === 1 ? "default" : "secondary"}>
                {investor.isActive === 1 ? "Aktif" : "Nonaktif"}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-border/70 bg-background/55 p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <WalletCards className="size-3.5" />
                Total modal aktif
              </div>
              <p className="mt-2 font-heading text-2xl font-semibold">
                {formatCurrency(investor.totalModal)}
              </p>
            </div>
            <div className="rounded-2xl border border-border/70 bg-background/55 p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <BadgeDollarSign className="size-3.5" />
                Payout bulan ini
              </div>
              <p className="mt-2 font-heading text-2xl font-semibold">
                {formatCurrency(investor.payoutAmountThisMonth)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{investor.payoutCountThisMonth} payout</p>
            </div>
          </div>
          <div className="text-sm text-muted-foreground">
            <div className="flex flex-wrap items-center gap-2">
              <p>{investor.investmentCount} investasi aktif</p>
              {soldThisMonth > 0 ? (
                <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Terjual bulan ini: {soldThisMonth} pcs
                </span>
              ) : null}
            </div>
            <p className="mt-1 line-clamp-2">{investor.notes || investor.address || "Belum ada catatan."}</p>
          </div>

          {/* Inline Scrollable Consignment Items */}
          {hasConsignmentSection && showItems ? (
            <div className="overflow-hidden rounded-2xl border border-border/70 bg-background/75">
              <div className="sticky top-0 flex items-center justify-between border-b border-border/60 bg-muted/50 px-3.5 py-2 text-xs font-semibold text-foreground">
                <span className="flex items-center gap-1.5">
                  <Package className="size-3.5 text-primary" />
                  Daftar Barang Titipan
                </span>
                <span className="rounded-full bg-background px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
                  {items.length} produk
                </span>
              </div>
              {items.length > 0 ? (
                <div className="max-h-56 divide-y divide-border/50 overflow-y-auto">
                  {items.map((item) => {
                    const margin = item.sellPrice - item.unitCost;
                    return (
                      <div
                        key={item.investmentId}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-muted/30 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-foreground">
                            {item.productName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                            Titip {formatCurrency(item.unitCost)} • Jual {formatCurrency(item.sellPrice)}{" "}
                            <span
                              className={cn(
                                "font-semibold",
                                margin >= 0
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : "text-destructive"
                              )}
                            >
                              ({margin >= 0 ? "+" : ""}{formatCurrency(margin)}/pcs)
                            </span>
                          </p>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                            item.stock <= 0
                              ? "bg-destructive/15 text-destructive"
                              : item.stock <= 5
                                ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                : "bg-muted text-foreground"
                          )}
                        >
                          Stok {item.stock}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="px-3.5 py-4 text-center text-xs text-muted-foreground">
                  Belum ada barang titipan terdaftar untuk mitra ini.
                </p>
              )}
            </div>
          ) : null}
        </CardContent>
        <CardFooter className="flex flex-wrap justify-end gap-2">
          {investor.isActive === 1 ? (
            <InvestorDeactivateButton investorId={investor.id} investorName={investor.name} />
          ) : (
            <InvestorDeleteButton investorId={investor.id} investorName={investor.name} onDeleted={onDeleted} />
          )}
          {investor.isActive === 1 ? (
            <Button
              type="button"
              className="rounded-full bg-orange-500 text-white hover:bg-orange-600 gap-1.5 cursor-pointer shadow-xs"
              onClick={() => setPayoutDialogOpen(true)}
            >
              <BanknoteArrowDown className="size-4" />
              <span>Catat Payout</span>
            </Button>
          ) : null}
          {hasConsignmentSection ? (
            <Button
              type="button"
              variant={showItems ? "secondary" : "outline"}
              className="rounded-full gap-1.5 cursor-pointer"
              onClick={() => setShowItems((prev) => !prev)}
            >
              <Package className="size-4" />
              <span>{showItems ? "Tutup Barang" : "Lihat Barang"}</span>
              <span className="rounded-full bg-background/80 px-1.5 py-0.5 text-[10px] font-bold leading-none text-foreground">
                {items.length}
              </span>
              {showItems ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            </Button>
          ) : null}
          <Button
            render={<Link href={`/investor/${investor.id}`} />}
            nativeButton={false}
            variant="outline"
            className="rounded-full"
          >
            Lihat detail
            <ArrowRight className="size-4" />
          </Button>
        </CardFooter>
      </Card>

      <InvestorPayoutDialog
        open={payoutDialogOpen}
        onOpenChange={setPayoutDialogOpen}
        investorId={investor.id}
        investorName={investor.name}
        onRecorded={() => router.refresh()}
      />
    </>
  );
}
