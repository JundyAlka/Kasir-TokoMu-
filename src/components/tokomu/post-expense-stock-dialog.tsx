"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Loader2,
  Minus,
  PackagePlus,
  Plus,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAppState } from "@/components/providers/app-state-provider";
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
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

export type PostExpenseStockContext = {
  title: string;
  category: "sales_toko" | "sales_titipan";
  amount: number;
  supplierOrPartnerName?: string;
};

type PostExpenseStockDialogProps = {
  open: boolean;
  context: PostExpenseStockContext | null;
  onClose: () => void;
  onStockUpdated?: () => void;
};

export function PostExpenseStockDialog({
  open,
  context,
  onClose,
  onStockUpdated,
}: PostExpenseStockDialogProps) {
  const { products, refreshWorkspace } = useAppState();
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "selected">("all");
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [skipReminderOpen, setSkipReminderOpen] = useState(false);

  // Reset state each time dialog opens for a new expense
  useEffect(() => {
    if (open) {
      setSearch("");
      setFilterMode("all");
      setSelectedQty({});
      setSkipReminderOpen(false);
    }
  }, [open, context]);

  const selectedEntries = useMemo(() => {
    return Object.entries(selectedQty).filter(([, qty]) => qty > 0);
  }, [selectedQty]);

  const selectedCount = selectedEntries.length;
  const totalAddedUnits = useMemo(
    () => selectedEntries.reduce((sum, [, qty]) => sum + qty, 0),
    [selectedEntries]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const terms = q ? q.split(/\s+/).filter(Boolean) : [];

    return products
      .filter((product) => {
        if (filterMode === "selected" && !(selectedQty[product.id] > 0)) {
          return false;
        }
        if (terms.length === 0) return true;
        const haystack = `${product.name} ${product.sku ?? ""} ${product.category}`.toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
      .sort((a, b) => {
        // Put selected items first when not filtering
        const aSel = (selectedQty[a.id] ?? 0) > 0 ? 1 : 0;
        const bSel = (selectedQty[b.id] ?? 0) > 0 ? 1 : 0;
        if (aSel !== bSel) return bSel - aSel;
        return a.name.localeCompare(b.name, "id");
      });
  }, [products, search, filterMode, selectedQty]);

  function toggleProduct(productId: string) {
    setSelectedQty((prev) => {
      if (prev[productId] && prev[productId] > 0) {
        const next = { ...prev };
        delete next[productId];
        return next;
      }
      return { ...prev, [productId]: 1 };
    });
  }

  function setProductQty(productId: string, nextQty: number) {
    setSelectedQty((prev) => {
      if (!Number.isFinite(nextQty) || nextQty <= 0) {
        const next = { ...prev };
        delete next[productId];
        return next;
      }
      return { ...prev, [productId]: Math.min(99999, Math.round(nextQty)) };
    });
  }

  function requestClose() {
    if (isSaving) return;
    setSkipReminderOpen(true);
  }

  function confirmSkip() {
    setSkipReminderOpen(false);
    onClose();
    toast.warning("Jangan lupa update stok manual di menu Inventaris.", {
      description:
        "Stok barang masuk belum ditambahkan. Buka menu Inventaris kapan saja untuk memperbarui stok.",
      duration: 6000,
    });
  }

  async function handleSaveStock() {
    if (selectedCount === 0) {
      toast.error("Pilih minimal 1 produk dan tentukan jumlah stok yang masuk.");
      return;
    }

    setIsSaving(true);
    try {
      const productMap = new Map(products.map((p) => [p.id, p]));
      const items = selectedEntries.map(([productId, quantity]) => ({
        productId,
        quantity,
        unitCost: productMap.get(productId)?.buyPrice ?? 0,
      }));

      const response = await fetch("/api/restock/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });

      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        throw new Error(data?.error || "Gagal memperbarui stok produk.");
      }

      await refreshWorkspace().catch(() => undefined);
      toast.success(
        `Stok ${selectedCount} produk (+${totalAddedUnits} pcs) berhasil diperbarui!`,
        {
          description: "Stok di Kasir dan Inventaris sudah langsung terupdate.",
        }
      );
      setSkipReminderOpen(false);
      onStockUpdated?.();
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memperbarui stok.");
    } finally {
      setIsSaving(false);
    }
  }

  const isTitipan = context?.category === "sales_titipan";
  const categoryLabel = isTitipan ? "Barang Titipan" : "Kulakan / Nota";

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            requestClose();
          }
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-xl md:max-w-2xl w-full max-h-[90vh] rounded-2xl border border-border/80 bg-card p-0 gap-0 shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header with explicit X button that triggers reminder */}
          <DialogHeader className="p-4 sm:p-5 pb-3.5 border-b border-border/60 shrink-0 bg-card text-left">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={cn(
                    "flex size-10 items-center justify-center rounded-2xl border shrink-0 mt-0.5",
                    isTitipan
                      ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                      : "bg-primary/12 text-primary border-primary/25"
                  )}
                >
                  <PackagePlus className="size-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <DialogTitle className="font-heading text-lg sm:text-xl font-bold tracking-tight text-foreground">
                      Update Stok Barang Masuk
                    </DialogTitle>
                    <Badge
                      variant="outline"
                      className={cn(
                        "rounded-full text-[11px] font-semibold",
                        isTitipan
                          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "border-primary/35 bg-primary/10 text-primary"
                      )}
                    >
                      {categoryLabel}
                    </Badge>
                  </div>
                  <DialogDescription className="text-xs text-muted-foreground mt-1">
                    Centang produk yang baru masuk dan atur jumlah tambahannya agar stok kasir langsung terupdate.
                  </DialogDescription>
                </div>
              </div>

              <button
                type="button"
                onClick={requestClose}
                aria-label="Tutup update stok"
                title="Tutup (akan muncul pengingat update stok)"
                className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors shrink-0 cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Expense summary context strip */}
            {context ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/45 px-3 py-2 text-xs">
                <div className="min-w-0 flex-1">
                  <span className="text-muted-foreground">Catatan nota: </span>
                  <span className="font-semibold text-foreground">{context.title}</span>
                  {context.supplierOrPartnerName ? (
                    <span className="text-muted-foreground"> ({context.supplierOrPartnerName})</span>
                  ) : null}
                </div>
                <span className="font-bold text-primary tabular-nums shrink-0">
                  {formatCurrency(context.amount)}
                </span>
              </div>
            ) : null}

            {/* Search & filter bar */}
            <div className="mt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama produk, SKU, atau kategori..."
                  className="h-9 rounded-xl pl-9 pr-8 text-sm bg-background"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label="Hapus pencarian"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null}
              </div>

              <div className="inline-flex items-center gap-1 rounded-xl border border-border/70 bg-muted/40 p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setFilterMode("all")}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                    filterMode === "all"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Semua ({products.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode("selected")}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                    filterMode === "selected"
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Dipilih ({selectedCount})
                </button>
              </div>
            </div>
          </DialogHeader>

          {/* Scrollable Product List */}
          <div className="flex-1 min-h-[240px] overflow-y-auto custom-scrollbar px-4 sm:px-5 py-3 space-y-1.5">
            {filteredProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center text-muted-foreground">
                <Search className="size-7 opacity-50 mb-2" />
                <p className="text-sm font-medium text-foreground">Produk tidak ditemukan</p>
                <p className="text-xs mt-0.5">
                  {filterMode === "selected"
                    ? "Belum ada produk yang dicentang. Pilih tab Semua untuk mencari produk."
                    : "Coba kata kunci lain atau pastikan produk sudah terdaftar di Inventaris."}
                </p>
              </div>
            ) : (
              filteredProducts.map((product) => {
                const addedQty = selectedQty[product.id] ?? 0;
                const isSelected = addedQty > 0;
                const nextStock = product.stock + addedQty;

                return (
                  <div
                    key={product.id}
                    onClick={() => toggleProduct(product.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleProduct(product.id);
                      }
                    }}
                    className={cn(
                      "flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 transition-colors cursor-pointer select-none",
                      isSelected
                        ? "border-primary/60 bg-primary/8"
                        : "border-border/70 bg-background/60 hover:bg-muted/45"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className={cn(
                          "flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card"
                        )}
                      >
                        {isSelected ? <Check className="size-3.5 stroke-[3]" /> : null}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-foreground truncate leading-snug">
                          {product.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground mt-0.5">
                          <span>{product.category}</span>
                          <span>•</span>
                          <span className="tabular-nums">
                            Stok: <strong className="text-foreground">{product.stock}</strong>
                            {isSelected ? (
                              <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                                {" "}
                                → {nextStock} pcs
                              </span>
                            ) : (
                              " pcs"
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Inline editable qty controls when selected */}
                    {isSelected ? (
                      <div
                        className="flex items-center gap-1.5 shrink-0 ml-auto"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-[11px] font-medium text-muted-foreground hidden sm:inline">
                          Tambah:
                        </span>
                        <div className="inline-flex items-center gap-1 rounded-xl border border-primary/35 bg-card p-0.5">
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            className="size-7 rounded-lg"
                            onClick={() => setProductQty(product.id, addedQty - 1)}
                            aria-label={`Kurangi jumlah ${product.name}`}
                          >
                            <Minus className="size-3.5" />
                          </Button>
                          <input
                            type="number"
                            min={1}
                            max={99999}
                            value={addedQty}
                            onChange={(e) => {
                              const parsed = parseInt(e.target.value, 10);
                              if (!isNaN(parsed) && parsed > 0) {
                                setProductQty(product.id, parsed);
                              } else if (e.target.value === "") {
                                setSelectedQty((prev) => ({ ...prev, [product.id]: 1 }));
                              }
                            }}
                            onFocus={(e) => e.currentTarget.select()}
                            aria-label={`Jumlah tambah stok ${product.name}`}
                            className="w-12 text-center text-xs sm:text-sm font-bold text-primary bg-transparent outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            className="size-7 rounded-lg"
                            onClick={() => setProductQty(product.id, addedQty + 1)}
                            aria-label={`Tambah jumlah ${product.name}`}
                          >
                            <Plus className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <span className="text-[11px] font-medium text-muted-foreground shrink-0">
                        Tap untuk pilih
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Sticky Bottom Footer */}
          <div className="shrink-0 border-t border-border/60 bg-card px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="text-xs text-muted-foreground">
              {selectedCount > 0 ? (
                <span>
                  <strong className="text-foreground">{selectedCount} produk</strong> dipilih • Total{" "}
                  <strong className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                    +{totalAddedUnits} pcs
                  </strong>
                </span>
              ) : (
                <span>Pilih produk di atas untuk langsung menambah stok.</span>
              )}
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-xl text-xs sm:text-sm"
                onClick={requestClose}
                disabled={isSaving}
              >
                Nanti Saja
              </Button>
              <Button
                type="button"
                className="h-9 rounded-xl text-xs sm:text-sm font-semibold gap-1.5"
                disabled={selectedCount === 0 || isSaving}
                onClick={() => void handleSaveStock()}
              >
                {isSaving ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  <>
                    <Check className="size-4" />
                    Simpan &amp; Update Stok
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reminder Confirmation Dialog when user clicks X / Nanti Saja */}
      <Dialog open={skipReminderOpen} onOpenChange={setSkipReminderOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl border border-amber-500/35 bg-card p-5 shadow-2xl">
          <DialogHeader className="text-left space-y-2">
            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="size-5" />
              </div>
              <div>
                <DialogTitle className="font-heading text-lg font-bold text-foreground">
                  Jangan Lupa Update Stok!
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Pengeluaran {categoryLabel} sudah tersimpan, tapi stok belum diupdate.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="rounded-xl border border-amber-500/25 bg-amber-500/8 p-3.5 text-xs sm:text-sm text-foreground/90 leading-relaxed space-y-1.5">
            <p>
              <strong>Rekomendasi:</strong> Sebaiknya langsung perbarui stok produk sekarang agar jumlah stok di kasir tetap sinkron dengan barang yang baru masuk.
            </p>
            <p className="text-muted-foreground">
              Jika Anda melewati langkah ini, silakan lakukan update stok secara manual di menu{" "}
              <Link
                href="/inventaris"
                onClick={() => {
                  setSkipReminderOpen(false);
                  onClose();
                }}
                className="font-semibold text-primary underline underline-offset-2 inline-flex items-center gap-0.5"
              >
                Inventaris
                <ArrowRight className="size-3" />
              </Link>
              .
            </p>
          </div>

          <DialogFooter className="flex flex-col-reverse sm:flex-row gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              className="rounded-xl flex-1 text-xs sm:text-sm"
              onClick={confirmSkip}
            >
              Lewati (Update di Inventaris)
            </Button>
            <Button
              type="button"
              className="rounded-xl flex-1 text-xs sm:text-sm font-semibold"
              onClick={() => setSkipReminderOpen(false)}
            >
              Update Stok Sekarang
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
