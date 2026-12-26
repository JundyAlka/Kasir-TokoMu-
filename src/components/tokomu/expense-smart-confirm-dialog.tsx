"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Coins,
  Handshake,
  Landmark,
  Loader2,
  Minus,
  PackagePlus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Users,
  Wrench,
  X,
} from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ExpensePartnerOption = {
  id: string;
  name: string;
  partnerType: string;
};

export type ExpenseProductOption = {
  id: string;
  name: string;
  buyPrice: number;
  sellPrice?: number;
  stock?: number;
  category?: string;
};

export type UnsettledIntakeOption = {
  id: string;
  productName: string | null;
  qtySold: number;
  unitCost: number;
  settledAmount: number;
};

export type ExpenseDraftForConfirm = {
  title: string;
  amount: number;
  category: string;
  supplierOrPartnerName: string;
  notaNumber: string;
  investorId: string;
  settleIntakeIds: string[];
  titipanGrossSales: number;
  titipanStoreProfit: number;
};

export type ConfirmedExpenseResult = {
  title: string;
  amount: number;
  category: string;
  supplierOrPartnerName: string;
  notaNumber: string;
  investorId: string;
  settleIntakeIds: string[];
  titipanGrossSales: number;
  titipanStoreProfit: number;
  selectedProducts: Array<{
    productId: string;
    productName: string;
    quantity: number;
    unitCost: number;
  }>;
  applyStockUpdate: boolean;
};

export type SmartExpenseDetection = {
  matchedKeywordType: "titipan" | "nota" | "bagi_hasil" | "tabungan" | null;
  matchedKeywordLabel: string | null;
  suggestedCategory: string;
  isCategoryMismatch: boolean;
  detectedPartner: ExpensePartnerOption | null;
  extractedNameHint: string;
};

const TITIPAN_REGEX = /\b(titipan|titip|konsinyasi|penitip|setor\s+titipan)\b/i;
const NOTA_REGEX = /\b(nota|kulakan|kulak|sales|agen|supplier|grosir|belanja\s+stok|restok|restock)\b/i;
const BAGI_HASIL_REGEX = /\b(bagi\s*hasil|agi\s*hasil|investasi|ivestasi|investor|pemodal)\b/i;
const TABUNGAN_REGEX = /\b(tabungan|nabung|setor\s*kas|brankas|mutasi)\b/i;

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractNameAfterKeyword(title: string): string {
  const cleaned = title.trim();
  // e.g. "Titipan Bu Dewi: 10 pcs" or "Nota Agen Telur - 2 peti"
  const match =
    /^(?:bayar\s+|setor\s+)?(?:titipan|titip|penitip|nota|kulakan|sales|agen)\s+([^:,\-\d]+?)(?:\s*[:,\-\d]|$)/i.exec(
      cleaned
    );
  if (!match?.[1]) return "";
  const candidate = match[1].trim();
  // Avoid returning generic words as partner name
  if (/^(barang|produk|stok|harian|toko|nota|titipan|warung)$/i.test(candidate)) {
    return "";
  }
  return candidate.length >= 2 ? candidate : "";
}

export function detectExpenseHints(
  draft: ExpenseDraftForConfirm,
  partners: ExpensePartnerOption[],
  isCashier: boolean
): SmartExpenseDetection {
  const combined = `${draft.supplierOrPartnerName} ${draft.title}`.trim();

  // 1. Detect partner from registered list
  let detectedPartner: ExpensePartnerOption | null = null;
  if (draft.investorId) {
    detectedPartner = partners.find((p) => p.id === draft.investorId) ?? null;
  }

  if (!detectedPartner && combined) {
    const sorted = [...partners].sort(
      (a, b) => b.name.trim().length - a.name.trim().length
    );
    const partnerRawLower = draft.supplierOrPartnerName.trim().toLowerCase();
    for (const p of sorted) {
      const cleanName = p.name.trim().toLowerCase();
      if (cleanName.length < 3) continue;
      if (partnerRawLower && (partnerRawLower === cleanName || partnerRawLower.includes(cleanName))) {
        detectedPartner = p;
        break;
      }
      const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(cleanName)}($|[^a-z0-9])`, "i");
      if (pattern.test(combined)) {
        detectedPartner = p;
        break;
      }
    }
  }

  // 2. Keyword detection
  let matchedKeywordType: SmartExpenseDetection["matchedKeywordType"] = null;
  let matchedKeywordLabel: string | null = null;

  const titipanMatch = TITIPAN_REGEX.exec(combined);
  const notaMatch = NOTA_REGEX.exec(combined);
  const bagiHasilMatch = BAGI_HASIL_REGEX.exec(combined);
  const tabunganMatch = TABUNGAN_REGEX.exec(combined);

  if (titipanMatch) {
    matchedKeywordType = "titipan";
    matchedKeywordLabel = titipanMatch[0];
  } else if (notaMatch) {
    matchedKeywordType = "nota";
    matchedKeywordLabel = notaMatch[0];
  } else if (bagiHasilMatch && !isCashier) {
    matchedKeywordType = "bagi_hasil";
    matchedKeywordLabel = bagiHasilMatch[0];
  } else if (tabunganMatch) {
    matchedKeywordType = "tabungan";
    matchedKeywordLabel = tabunganMatch[0];
  }

  // 3. Determine suggested category
  let suggestedCategory = draft.category;
  if (matchedKeywordType === "titipan") {
    suggestedCategory = "sales_titipan";
  } else if (matchedKeywordType === "nota") {
    suggestedCategory = "sales_toko";
  } else if (matchedKeywordType === "bagi_hasil" && !isCashier) {
    suggestedCategory = "bagi_hasil_investor";
  } else if (matchedKeywordType === "tabungan") {
    suggestedCategory = "setoran_tabungan";
  } else if (
    detectedPartner &&
    draft.category === "operasional" &&
    (detectedPartner.partnerType === "titipan_bagihasil" ||
      detectedPartner.partnerType === "sales_harian")
  ) {
    suggestedCategory = "sales_titipan";
  }

  const isCategoryMismatch = suggestedCategory !== draft.category;
  const extractedNameHint =
    draft.supplierOrPartnerName.trim() ||
    detectedPartner?.name ||
    extractNameAfterKeyword(draft.title);

  return {
    matchedKeywordType,
    matchedKeywordLabel,
    suggestedCategory,
    isCategoryMismatch,
    detectedPartner,
    extractedNameHint,
  };
}

const CATEGORY_OPTIONS = [
  {
    value: "sales_titipan",
    label: "Barang Titipan",
    badge: "Non-Beban",
    icon: Handshake,
    impact: "Titipan Konsinyasi (Non-Beban)",
  },
  {
    value: "sales_toko",
    label: "Nota / Kulakan",
    badge: "Non-Beban",
    icon: ShoppingBag,
    impact: "Modal Stok (Non-Beban)",
  },
  {
    value: "operasional",
    label: "Operasional",
    badge: "Beban Laba",
    icon: Wrench,
    impact: "Mengurangi Laba",
  },
  {
    value: "gaji_sosial",
    label: "Gaji / Upah",
    badge: "Beban Laba",
    icon: Users,
    impact: "Mengurangi Laba",
  },
  {
    value: "setoran_tabungan",
    label: "Setor Tabungan",
    badge: "Mutasi Kas",
    icon: Landmark,
    impact: "Mutasi Kas (Non-Beban)",
  },
  {
    value: "bagi_hasil_investor",
    label: "Bagi Hasil",
    badge: "Distribusi",
    icon: Coins,
    impact: "Distribusi Laba",
    adminOnly: true,
  },
];

type ExpenseSmartConfirmDialogProps = {
  open: boolean;
  draft: ExpenseDraftForConfirm | null;
  partners: ExpensePartnerOption[];
  products: ExpenseProductOption[];
  isCashier: boolean;
  isSubmitting: boolean;
  onCancel: () => void;
  onConfirm: (result: ConfirmedExpenseResult) => void;
};

export function ExpenseSmartConfirmDialog({
  open,
  draft,
  partners,
  products,
  isCashier,
  isSubmitting,
  onCancel,
  onConfirm,
}: ExpenseSmartConfirmDialogProps) {
  const detection = useMemo(() => {
    if (!draft) return null;
    return detectExpenseHints(draft, partners, isCashier);
  }, [draft, partners, isCashier]);

  const [category, setCategory] = useState("operasional");
  const [supplierOrPartnerName, setSupplierOrPartnerName] = useState("");
  const [notaNumber, setNotaNumber] = useState("");
  const [investorId, setInvestorId] = useState("");
  const [intakes, setIntakes] = useState<UnsettledIntakeOption[]>([]);
  const [settleIntakeIds, setSettleIntakeIds] = useState<string[]>([]);
  const [titipanGrossSales, setTitipanGrossSales] = useState("");
  const [titipanStoreProfit, setTitipanStoreProfit] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>({});
  const [applyStockUpdate, setApplyStockUpdate] = useState(false);

  // Sync state whenever dialog opens with a new draft
  useEffect(() => {
    if (!open || !draft || !detection) return;
    setCategory(detection.suggestedCategory);
    setSupplierOrPartnerName(detection.extractedNameHint || draft.supplierOrPartnerName || "");
    setNotaNumber(draft.notaNumber || "");
    setInvestorId(detection.detectedPartner?.id || draft.investorId || "");
    setSettleIntakeIds(draft.settleIntakeIds || []);
    setTitipanGrossSales(draft.titipanGrossSales > 0 ? String(draft.titipanGrossSales) : "");
    setTitipanStoreProfit(draft.titipanStoreProfit > 0 ? String(draft.titipanStoreProfit) : "");
    setProductSearch("");
    setSelectedQty({});
    setApplyStockUpdate(detection.suggestedCategory === "sales_toko");
  }, [open, draft, detection]);

  // Fetch unsettled titipan intakes when category is sales_titipan and investorId is chosen
  useEffect(() => {
    if (!open || category !== "sales_titipan" || !investorId) {
      setIntakes([]);
      return;
    }
    let active = true;
    void fetch(`/api/titipan-intakes?investorId=${encodeURIComponent(investorId)}`).then(
      async (res) => {
        if (active && res.ok) {
          const data = await res.json();
          setIntakes(data.intakes ?? []);
        }
      }
    );
    return () => {
      active = false;
    };
  }, [open, category, investorId]);

  const titipanPartners = useMemo(
    () =>
      partners.filter(
        (p) => p.partnerType === "titipan_bagihasil" || p.partnerType === "sales_harian"
      ),
    [partners]
  );

  const selectedPartnerObj = useMemo(
    () => partners.find((p) => p.id === investorId) ?? null,
    [partners, investorId]
  );

  const selectedProductRows = useMemo(() => {
    const productMap = new Map(products.map((p) => [p.id, p]));
    return Object.entries(selectedQty)
      .filter(([, qty]) => qty > 0)
      .map(([productId, quantity]) => {
        const p = productMap.get(productId);
        return {
          productId,
          productName: p?.name ?? "Produk",
          quantity,
          unitCost: p?.buyPrice ?? 0,
        };
      });
  }, [selectedQty, products]);

  const selectedProductsTotalCost = useMemo(
    () => selectedProductRows.reduce((sum, item) => sum + item.quantity * item.unitCost, 0),
    [selectedProductRows]
  );

  const selectedTotalUnits = useMemo(
    () => selectedProductRows.reduce((sum, item) => sum + item.quantity, 0),
    [selectedProductRows]
  );

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const terms = q ? q.split(/\s+/).filter(Boolean) : [];
    const list = products.filter((p) => {
      if (terms.length === 0) return true;
      const hay = `${p.name} ${p.category ?? ""}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    return list
      .sort((a, b) => {
        const aSel = (selectedQty[a.id] ?? 0) > 0 ? 1 : 0;
        const bSel = (selectedQty[b.id] ?? 0) > 0 ? 1 : 0;
        if (aSel !== bSel) return bSel - aSel;
        return a.name.localeCompare(b.name, "id");
      })
      .slice(0, 30);
  }, [products, productSearch, selectedQty]);

  if (!draft || !detection) return null;

  const isTitipan = category === "sales_titipan";
  const isNota = category === "sales_toko";
  const needsPartnerName = isTitipan && !investorId && !supplierOrPartnerName.trim();
  const needsNotaInfo = isNota && !supplierOrPartnerName.trim() && !notaNumber.trim();
  const hasPartnerIdentity = Boolean(investorId || supplierOrPartnerName.trim());

  const computedTitipanProfit = (() => {
    const manual = Number(titipanStoreProfit || 0);
    if (manual > 0) return manual;
    const gross = Number(titipanGrossSales || 0);
    if (gross > 0 && gross > draft.amount) return gross - draft.amount;
    return 0;
  })();

  const activeCategoryMeta =
    CATEGORY_OPTIONS.find((c) => c.value === category) ?? CATEGORY_OPTIONS[2];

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

  function updateProductQty(productId: string, nextQty: number) {
    setSelectedQty((prev) => {
      if (!Number.isFinite(nextQty) || nextQty <= 0) {
        const next = { ...prev };
        delete next[productId];
        return next;
      }
      return { ...prev, [productId]: Math.min(9999, Math.round(nextQty)) };
    });
  }

  function handleConfirmClick() {
    let enrichedTitle = draft!.title.trim();
    if (selectedProductRows.length > 0) {
      const productSummary = selectedProductRows
        .map((p) => `${p.productName} (${p.quantity}x)`)
        .join(", ");
      if (!enrichedTitle.toLowerCase().includes(selectedProductRows[0].productName.toLowerCase())) {
        enrichedTitle = `${enrichedTitle} — [${productSummary}]`;
      }
    }

    onConfirm({
      title: enrichedTitle,
      amount: draft!.amount,
      category,
      supplierOrPartnerName: supplierOrPartnerName.trim(),
      notaNumber: notaNumber.trim(),
      investorId,
      settleIntakeIds,
      titipanGrossSales: Number(titipanGrossSales || 0),
      titipanStoreProfit: computedTitipanProfit,
      selectedProducts: selectedProductRows,
      applyStockUpdate: applyStockUpdate && selectedProductRows.length > 0,
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !isSubmitting && onCancel()}>
      <DialogContent className="sm:max-w-xl md:max-w-2xl w-full max-h-[92vh] rounded-2xl border border-border/80 bg-card p-0 gap-0 shadow-2xl flex flex-col overflow-hidden">
        <DialogHeader className="p-4 sm:p-5 pb-3.5 border-b border-border/60 shrink-0 bg-card text-left">
          <div className="flex items-start gap-3">
            <div className="flex size-10 items-center justify-center rounded-2xl bg-primary/12 text-primary border border-primary/25 shrink-0 mt-0.5">
              <Sparkles className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="font-heading text-lg sm:text-xl font-bold tracking-tight text-foreground">
                  Konfirmasi Detail Pengeluaran
                </DialogTitle>
                {(detection.isCategoryMismatch || detection.detectedPartner || detection.matchedKeywordType) && (
                  <Badge className="rounded-full bg-primary/15 text-primary border border-primary/30 text-[10px] font-bold">
                    Deteksi Pintar
                  </Badge>
                )}
              </div>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Periksa kembali jenis pengeluaran, nama penitip/nota, dan rincian produk sebelum disimpan ke kas shift.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="overflow-y-auto px-4 sm:px-5 py-4 space-y-4 flex-1 min-h-0">
          {/* Smart Detection Alert Banner */}
          {detection.isCategoryMismatch && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-950 dark:text-amber-200">
              <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold">
                  Terdeteksi kata kunci &ldquo;{detection.matchedKeywordLabel ?? detection.detectedPartner?.name}&rdquo;
                </p>
                <p className="leading-relaxed opacity-90">
                  Sistem menyarankan kategori <strong>{activeCategoryMeta.label}</strong> agar tidak salah masuk sebagai beban rugi toko. Anda bisa mengubahnya di bawah ini jika perlu.
                </p>
              </div>
            </div>
          )}

          {/* Step 1: Pilih / Verifikasi Jenis Pengeluaran */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-foreground">
              1. Ini pengeluaran untuk apa?
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CATEGORY_OPTIONS.filter((c) => !c.adminOnly || !isCashier).map((opt) => {
                const Icon = opt.icon;
                const active = category === opt.value;
                const isSuggested =
                  detection.isCategoryMismatch && detection.suggestedCategory === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setCategory(opt.value);
                      if (opt.value === "sales_toko") setApplyStockUpdate(true);
                    }}
                    className={cn(
                      "flex items-center gap-2 p-2.5 rounded-xl border text-left transition-all cursor-pointer",
                      active
                        ? "border-primary bg-primary/10 ring-2 ring-primary/20 shadow-2xs"
                        : "border-border/70 bg-background/70 hover:bg-muted/50"
                    )}
                  >
                    <Icon
                      className={cn(
                        "size-4 shrink-0",
                        active ? "text-primary" : "text-muted-foreground"
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-foreground truncate">{opt.label}</p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {isSuggested ? "Disarankan" : opt.badge}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Identitas Penitip (Titipan) atau Sales & Nota (Kulakan) */}
          {isTitipan && (
            <div
              className={cn(
                "space-y-3 rounded-xl border p-3.5",
                needsPartnerName
                  ? "border-amber-500/45 bg-amber-500/8"
                  : "border-emerald-500/35 bg-emerald-500/8"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {selectedPartnerObj ? (
                    <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Handshake className="size-4 text-amber-600 shrink-0" />
                  )}
                  <p className="text-xs font-bold text-foreground">
                    {selectedPartnerObj
                      ? `Penitip Terdeteksi: ${selectedPartnerObj.name}`
                      : supplierOrPartnerName.trim()
                        ? `Nama Penitip: ${supplierOrPartnerName.trim()}`
                        : "2. Nama Penitip Belum Terdeteksi — Silakan Pilih / Masukkan"}
                  </p>
                </div>
                {selectedPartnerObj && (
                  <Badge className="rounded-full bg-emerald-600 text-white text-[10px] font-semibold">
                    Payout Otomatis
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {titipanPartners.length > 0 && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-muted-foreground">
                      Pilih Mitra Penitip Terdaftar
                    </label>
                    <Select
                      value={investorId || "__none__"}
                      onValueChange={(val) => {
                        const nextId = val === "__none__" || !val ? "" : val;
                        setInvestorId(nextId);
                        const found = titipanPartners.find((p) => p.id === nextId);
                        if (found) setSupplierOrPartnerName(found.name);
                      }}
                    >
                      <SelectTrigger className="h-9.5 rounded-xl bg-background border-border/80 text-xs font-medium">
                        <SelectValue placeholder="Pilih nama penitip..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl max-h-56">
                        <SelectItem value="__none__">— Ketik manual / belum terdaftar —</SelectItem>
                        {titipanPartners.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-muted-foreground">
                    Atau Ketik Nama Penitip
                  </label>
                  <Input
                    value={supplierOrPartnerName}
                    onChange={(e) => {
                      setSupplierOrPartnerName(e.target.value);
                      const exact = titipanPartners.find(
                        (p) => p.name.trim().toLowerCase() === e.target.value.trim().toLowerCase()
                      );
                      setInvestorId(exact?.id ?? "");
                    }}
                    placeholder="Contoh: Bu Dewi, Mba Lilik, Roti Larissa"
                    className="h-9.5 rounded-xl bg-background border-border/80 text-xs font-medium"
                  />
                </div>
              </div>

              {/* Unsettled Intakes for registered partner */}
              {investorId && intakes.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-border/50">
                  <p className="text-[11px] font-bold text-foreground">
                    Daftar Setoran Titipan Belum Lunas ({selectedPartnerObj?.name}):
                  </p>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                    {intakes.map((intake) => {
                      const due = intake.settledAmount || intake.qtySold * intake.unitCost;
                      return (
                        <label
                          key={intake.id}
                          className="flex items-center gap-2 text-xs bg-background/90 p-2 rounded-lg border border-border/60 cursor-pointer hover:bg-accent/40"
                        >
                          <input
                            type="checkbox"
                            checked={settleIntakeIds.includes(intake.id)}
                            onChange={(e) =>
                              setSettleIntakeIds((cur) =>
                                e.target.checked
                                  ? [...cur, intake.id]
                                  : cur.filter((id) => id !== intake.id)
                              )
                            }
                            className="rounded border-border size-3.5 accent-primary"
                          />
                          <span className="flex-1 truncate font-medium">
                            {intake.productName ?? "Barang titipan"}{" "}
                            <span className="text-muted-foreground">({intake.qtySold} laku)</span>
                          </span>
                          <span className="font-bold tabular-nums text-primary shrink-0">
                            {formatCurrency(due)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Kalkulator Untung Titipan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-border/50">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Total Laku Penjualan Titipan (Rp, Opsional)
                  </label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    value={
                      titipanGrossSales
                        ? new Intl.NumberFormat("id-ID").format(Number(titipanGrossSales))
                        : ""
                    }
                    onChange={(e) => setTitipanGrossSales(e.target.value.replace(/\D/g, ""))}
                    placeholder="Misal: 100.000"
                    className="h-9 rounded-xl bg-background border-border/80 text-xs font-semibold tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Untung Toko dari Titipan (Rp, Opsional)
                  </label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    value={
                      titipanStoreProfit
                        ? new Intl.NumberFormat("id-ID").format(Number(titipanStoreProfit))
                        : ""
                    }
                    onChange={(e) => setTitipanStoreProfit(e.target.value.replace(/\D/g, ""))}
                    placeholder={
                      computedTitipanProfit > 0
                        ? new Intl.NumberFormat("id-ID").format(computedTitipanProfit)
                        : "Otomatis: Laku - Setor"
                    }
                    className="h-9 rounded-xl bg-background border-border/80 text-xs font-semibold tabular-nums"
                  />
                </div>
              </div>
            </div>
          )}

          {isNota && (
            <div
              className={cn(
                "space-y-2.5 rounded-xl border p-3.5",
                needsNotaInfo
                  ? "border-amber-500/45 bg-amber-500/8"
                  : "border-border/70 bg-muted/25"
              )}
            >
              <div className="flex items-center gap-2">
                <ShoppingBag className="size-4 text-primary shrink-0" />
                <p className="text-xs font-bold text-foreground">
                  {needsNotaInfo
                    ? "2. Nama Sales / Supplier & No. Nota Belum Terdeteksi — Silakan Lengkapi"
                    : "2. Identitas Nota / Supplier"}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-muted-foreground">
                    Nama Sales / Agen / Toko Grosir
                  </label>
                  <Input
                    value={supplierOrPartnerName}
                    onChange={(e) => setSupplierOrPartnerName(e.target.value)}
                    placeholder="Contoh: Agen Telur, Sales Yakult, Bu Dewi"
                    className="h-9.5 rounded-xl bg-background border-border/80 text-xs font-medium"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-muted-foreground">
                    Nomor Nota / Referensi (Opsional)
                  </label>
                  <Input
                    value={notaNumber}
                    onChange={(e) => setNotaNumber(e.target.value)}
                    placeholder="Contoh: Nota #104 / Bon Harian"
                    className="h-9.5 rounded-xl bg-background border-border/80 text-xs font-medium"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Input Produk-Produk (untuk Titipan & Nota agar payout & stok jelas) */}
          {(isTitipan || isNota) && (
            <div className="space-y-2.5 rounded-xl border border-border/75 bg-muted/20 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PackagePlus className="size-4 text-primary shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-foreground">
                      {isTitipan
                        ? "3. Masukkan Produk Titipan yang Dibayar (Agar Payout Jelas)"
                        : "3. Pilih Produk pada Nota Ini (Opsional — Langsung Update Stok)"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {isTitipan
                        ? hasPartnerIdentity
                          ? "Centang produk yang disetorkan agar rincian payout tercatat rapi."
                          : "Isi nama penitip di atas, lalu pilih produk yang dibayarkan di sini."
                        : "Pilih produk yang dibeli agar stok kasir otomatis bertambah saat disimpan."}
                    </p>
                  </div>
                </div>
                {selectedProductRows.length > 0 && (
                  <Badge className="rounded-full bg-primary text-primary-foreground text-[11px] font-bold">
                    {selectedProductRows.length} produk ({selectedTotalUnits} pcs)
                  </Badge>
                )}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                <Input
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Cari nama produk..."
                  className="h-9 rounded-xl pl-8.5 pr-8 text-xs bg-background"
                />
                {productSearch && (
                  <button
                    type="button"
                    onClick={() => setProductSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                {filteredProducts.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-4">
                    Produk tidak ditemukan.
                  </p>
                ) : (
                  filteredProducts.map((product) => {
                    const qty = selectedQty[product.id] ?? 0;
                    const isSelected = qty > 0;
                    return (
                      <div
                        key={product.id}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-colors",
                          isSelected
                            ? "border-primary/50 bg-primary/8"
                            : "border-border/60 bg-background/80 hover:bg-muted/40"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => toggleProduct(product.id)}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span
                            className={cn(
                              "flex size-4.5 items-center justify-center rounded-md border shrink-0 transition-colors",
                              isSelected
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-background"
                            )}
                          >
                            {isSelected && <Check className="size-3" />}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground truncate">
                              {product.name}
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              Modal: {formatCurrency(product.buyPrice)}
                              {typeof product.stock === "number" ? ` • Stok: ${product.stock}` : ""}
                            </p>
                          </div>
                        </button>

                        {isSelected ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => updateProductQty(product.id, qty - 1)}
                              className="flex size-6.5 items-center justify-center rounded-lg border border-border bg-background hover:bg-muted cursor-pointer"
                            >
                              <Minus className="size-3" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              value={qty}
                              onChange={(e) =>
                                updateProductQty(product.id, Number(e.target.value))
                              }
                              className="w-11 h-6.5 rounded-lg border border-border bg-background text-center text-xs font-bold tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => updateProductQty(product.id, qty + 1)}
                              className="flex size-6.5 items-center justify-center rounded-lg border border-border bg-background hover:bg-muted cursor-pointer"
                            >
                              <Plus className="size-3" />
                            </button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleProduct(product.id)}
                            className="h-7 px-2 text-[11px] font-semibold text-primary hover:bg-primary/10 cursor-pointer shrink-0"
                          >
                            + Pilih
                          </Button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {selectedProductRows.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-border/50">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      Estimasi Nilai Produk Terpilih ({selectedTotalUnits} pcs):
                    </span>
                    <span className="font-bold tabular-nums text-foreground">
                      {formatCurrency(selectedProductsTotalCost)}
                    </span>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyStockUpdate}
                      onChange={(e) => setApplyStockUpdate(e.target.checked)}
                      className="rounded border-border size-3.5 accent-primary"
                    />
                    <span>
                      Sekalian tambahkan stok produk terpilih (+{selectedTotalUnits} pcs) ke inventaris
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Ringkasan Final Sebelum Simpan */}
          <div className="rounded-xl border border-border/80 bg-muted/35 p-3.5 space-y-1.5 text-xs">
            <p className="font-bold text-foreground text-xs uppercase tracking-wide">
              Ringkasan Sebelum Simpan
            </p>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Jenis Pengeluaran</span>
              <span className="font-bold text-foreground">
                {activeCategoryMeta.label}{" "}
                <span className="font-normal text-muted-foreground">
                  ({activeCategoryMeta.impact})
                </span>
              </span>
            </div>
            {(supplierOrPartnerName.trim() || notaNumber.trim()) && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  {isTitipan ? "Penitip" : "Supplier / Nota"}
                </span>
                <span className="font-semibold text-foreground text-right">
                  {[supplierOrPartnerName.trim(), notaNumber.trim() ? `Nota: ${notaNumber.trim()}` : ""]
                    .filter(Boolean)
                    .join(" • ")}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Keterangan</span>
              <span className="font-medium text-foreground text-right truncate max-w-[65%]">
                {draft.title}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/60">
              <span className="font-semibold text-foreground">Total Kas Keluar</span>
              <span className="text-base font-extrabold text-primary tabular-nums">
                {formatCurrency(draft.amount)}
              </span>
            </div>
          </div>
        </div>

        <DialogFooter className="p-4 border-t border-border/60 bg-muted/20 shrink-0 flex flex-col-reverse sm:flex-row items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isSubmitting}
            className="h-10.5 rounded-xl px-4 font-medium w-full sm:w-auto cursor-pointer"
          >
            Kembali Edit
          </Button>
          <Button
            type="button"
            onClick={handleConfirmClick}
            disabled={isSubmitting}
            className="h-10.5 rounded-xl px-6 font-bold shadow-md w-full sm:flex-1 bg-primary text-primary-foreground hover:bg-primary/95 cursor-pointer"
          >
            {isSubmitting ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="size-4 animate-spin" />
                Menyimpan...
              </span>
            ) : (
              <span className="flex items-center justify-center gap-2">
                <Check className="size-4" />
                Konfirmasi &amp; Simpan Pengeluaran
              </span>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
