"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  BanknoteArrowDown,
  Boxes,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  LayoutGrid,
  Loader2,
  Package,
  Pencil,
  RefreshCw,
  Save,
  Search,
  Store,
  Table as TableIcon,
  Trash2,
  TrendingUp,
  UserPlus,
  WalletCards,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AkadType } from "@/lib/server/profit-sharing";
import { InvestorPayoutDialog } from "@/components/tokomu/investor-payout-dialog";

type PayoutStatus = "draft" | "disetujui" | "dibayar";

export type PayoutRow = {
  id?: string;
  investmentId: string;
  investorId: string;
  investorName?: string;
  akadType: AkadType;
  type?: "uang" | "barang_titip_jual";
  baseAmount: number;
  ratePct: number;
  shareMode?: "percentage" | "per_unit_amount";
  perUnitAmount?: number | null;
  amount: number;
  status?: PayoutStatus;
  paidAt?: string | null;
  note: string;
  periodStart?: string;
  periodEnd?: string;
  quantitySold?: number;
  productId?: string | null;
  productName?: string | null;
  currentStock?: number | null;
  unitCost?: number | null;
  unitPrice?: number | null;
  capitalAmount?: number | null;
  initialStock?: number | null;
  salesRevenue?: number;
  consignorPayout?: number;
  storeProfit?: number;
  isStandardConsignment?: boolean;
};

type PayoutCalculation = {
  periodStart: string;
  periodEnd: string;
  revenue: number;
  cogs: number;
  expenses: number;
  baseProfit: number;
  totalInvestorPayout: number;
  totalConsignorPayout?: number;
  totalConsignmentRevenue?: number;
  totalConsignmentStoreProfit?: number;
  remaining: number;
  pcmShare: number;
  storeShare: number;
  payouts: PayoutRow[];
};

type InvestorOption = {
  id: string;
  name: string;
  partnerType: string;
};

const akadLabels: Record<AkadType, string> = {
  murabahah_bil_wakalah: "Murabahah",
  mudharabah: "Mudharabah",
  musyarakah: "Musyarakah",
  barang_titip_jual: "Barang titip jual",
  sales_titipan: "Sales titipan",
  pinjaman_qardh: "Qardh",
};

function currentMonthValue() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function getRecentMonths(count = 12) {
  const options = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(d);
    options.push({ value, label });
  }
  return options;
}

function parseMonthValue(value: string) {
  const [year, month] = value.split("-").map(Number);
  if (!Number.isInteger(year) || !Number.isInteger(month)) {
    throw new Error("Periode bulan tidak valid.");
  }

  return { year, month };
}

function isConsignmentRow(row: PayoutRow) {
  return (
    row.akadType === "barang_titip_jual" ||
    row.akadType === "sales_titipan" ||
    row.type === "barang_titip_jual"
  );
}

async function requestJson<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok) {
    throw new Error(data?.error ?? "Permintaan gagal.");
  }
  return data as T;
}

export function PayoutPreviewTable({
  rows,
  mode = "preview",
  onApprove,
  onPaid,
  onEdit,
}: Readonly<{
  rows: PayoutRow[];
  mode?: "preview" | "saved";
  onApprove?: (id: string) => void;
  onPaid?: (id: string) => void;
  onEdit?: (row: PayoutRow) => void;
}>) {
  const showActions = mode === "saved" || Boolean(onEdit);

  return (
    <div className="overflow-x-auto rounded-2xl border border-border/60">
      <Table className="min-w-[1040px]">
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead>Penitip / Investor</TableHead>
            <TableHead>Detail Produk / Modal</TableHead>
            <TableHead>Terjual &amp; Stok</TableHead>
            <TableHead className="text-right">Omzet</TableHead>
            <TableHead className="text-right">Hak Penitip / Payout</TableHead>
            <TableHead className="text-right">Laba Toko</TableHead>
            <TableHead>Catatan</TableHead>
            {showActions ? <TableHead className="text-right">Aksi</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const isTitipJual = isConsignmentRow(row);
            const qtySold = row.quantitySold ?? 0;
            const currStock = row.currentStock ?? 0;
            const totalStock = row.initialStock || qtySold + currStock || 1;
            const soldPct = Math.min(100, Math.round((qtySold / totalStock) * 100));
            const unitCost = row.unitCost ?? 0;
            const sellPrice = row.unitPrice ?? unitCost;
            const revenue = row.salesRevenue ?? (isTitipJual ? qtySold * sellPrice : 0);
            const payoutVal = isTitipJual ? (row.consignorPayout ?? row.amount) : row.amount;
            const storeProfit = row.storeProfit ?? Math.max(0, revenue - payoutVal);

            return (
              <TableRow key={row.id ?? row.investmentId} className="hover:bg-muted/30">
                <TableCell className="font-semibold text-foreground">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span className="size-2 rounded-full bg-primary shrink-0" />
                      <span>{row.investorName ?? row.investorId}</span>
                    </div>
                    <Badge
                      variant="outline"
                      className="w-fit border-border bg-muted/50 text-muted-foreground font-medium text-[10px]"
                    >
                      {akadLabels[row.akadType] ?? row.akadType}
                    </Badge>
                  </div>
                </TableCell>
                <TableCell>
                  {isTitipJual ? (
                    <div>
                      <span className="font-medium text-foreground block">
                        {row.productName || "Produk Titipan"}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        Titip: {unitCost > 0 ? formatCurrency(unitCost) : "-"} • Jual:{" "}
                        {sellPrice > 0 ? formatCurrency(sellPrice) : "-"}
                      </span>
                    </div>
                  ) : (
                    <div>
                      <span className="text-xs text-muted-foreground block">Modal Investasi:</span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatCurrency(row.capitalAmount || row.baseAmount)}
                      </span>
                    </div>
                  )}
                </TableCell>
                <TableCell className="min-w-[175px]">
                  {isTitipJual ? (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="font-semibold text-foreground">{qtySold} pcs terjual</span>
                        <span className="text-muted-foreground text-[11px]">Sisa {currStock}</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden border border-border/40">
                        <div
                          className="h-full rounded-full bg-primary/80"
                          style={{ width: `${Math.max(soldPct, qtySold > 0 ? 6 : 0)}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs font-medium text-foreground">
                      Return {row.ratePct}% / bln
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs font-medium">
                  {isTitipJual ? formatCurrency(revenue) : "-"}
                </TableCell>
                <TableCell className="text-right font-bold text-sm text-foreground tabular-nums">
                  {formatCurrency(payoutVal)}
                </TableCell>
                <TableCell className="text-right tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  {isTitipJual ? `+${formatCurrency(storeProfit)}` : "-"}
                </TableCell>
                <TableCell className="max-w-[220px] whitespace-normal text-xs text-muted-foreground">
                  {row.note}
                </TableCell>
                {showActions ? (
                  <TableCell className="text-right">
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {isTitipJual && onEdit ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-full h-7 px-2.5 text-xs gap-1 cursor-pointer"
                          onClick={() => onEdit(row)}
                        >
                          <Pencil className="size-3" />
                          Edit
                        </Button>
                      ) : null}
                      {mode === "saved" ? (
                        <>
                          <Badge variant={row.status === "dibayar" ? "default" : "secondary"}>
                            {row.status ?? "draft"}
                          </Badge>
                          {row.status === "draft" && row.id ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="rounded-full h-7 text-xs"
                              onClick={() => onApprove?.(row.id!)}
                            >
                              Setujui
                            </Button>
                          ) : null}
                          {row.status === "disetujui" && row.id ? (
                            <Button
                              size="sm"
                              className="rounded-full h-7 text-xs"
                              onClick={() => onPaid?.(row.id!)}
                            >
                              Tandai Dibayar
                            </Button>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })}
          {rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={showActions ? 8 : 7}
                className="h-28 text-center text-muted-foreground"
              >
                Tidak ada data investor untuk filter yang dipilih.
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </div>
  );
}

export function BagiHasilClient() {
  const [period, setPeriod] = useState(currentMonthValue());
  const [calculation, setCalculation] = useState<PayoutCalculation | null>(null);
  const [savedRows, setSavedRows] = useState<PayoutRow[]>([]);
  const [historyRows, setHistoryRows] = useState<PayoutRow[]>([]);
  const [investors, setInvestors] = useState<InvestorOption[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [calculatedAt, setCalculatedAt] = useState<Date | null>(null);
  const [viewSource, setViewSource] = useState<"live" | "draft">("live");
  const [filterTab, setFilterTab] = useState<"all" | "titip_jual" | "titip_modal">("all");
  const [layoutMode, setLayoutMode] = useState<"cards" | "table">("cards");
  const [searchQuery, setSearchQuery] = useState("");
  const [soldOnly, setSoldOnly] = useState(false);
  const [sortBy, setSortBy] = useState<
    "sales_desc" | "items_desc" | "payout_desc" | "name_asc" | "name_desc"
  >("sales_desc");
  const [expandedOwners, setExpandedOwners] = useState<Record<string, boolean>>({});
  const [payoutTarget, setPayoutTarget] = useState<{
    investorId: string;
    investorName: string;
    suggestedAmount: number;
  } | null>(null);

  // Inline owner rename state
  const [renamingOwnerId, setRenamingOwnerId] = useState<string | null>(null);
  const [renamingOwnerName, setRenamingOwnerName] = useState("");
  const [isRenamingOwner, setIsRenamingOwner] = useState(false);

  // Edit consignment item dialog state
  const [editingRow, setEditingRow] = useState<PayoutRow | null>(null);
  const [editInvestorId, setEditInvestorId] = useState("");
  const [newOwnerNameInEdit, setNewOwnerNameInEdit] = useState("");
  const [newOwnerWhatsappInEdit, setNewOwnerWhatsappInEdit] = useState("");
  const [editProductName, setEditProductName] = useState("");
  const [editUnitCost, setEditUnitCost] = useState("");
  const [editSellPrice, setEditSellPrice] = useState("");
  const [editCurrentStock, setEditCurrentStock] = useState("");
  const [editUnitCount, setEditUnitCount] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isDeletingEdit, setIsDeletingEdit] = useState(false);

  // Standalone "Tambah Penitip Baru" dialog state
  const [addOwnerDialogOpen, setAddOwnerDialogOpen] = useState(false);
  const [addOwnerName, setAddOwnerName] = useState("");
  const [addOwnerWhatsapp, setAddOwnerWhatsapp] = useState("");
  const [addOwnerNotes, setAddOwnerNotes] = useState("");
  const [isSavingNewOwner, setIsSavingNewOwner] = useState(false);

  const periodPayload = useMemo(() => parseMonthValue(period), [period]);
  const hasSavedDraft = savedRows.length > 0;
  const selectedMonthLabel = getRecentMonths().find((m) => m.value === period)?.label ?? period;

  // Active rows based on live vs draft selection
  const rawVisibleRows = useMemo(() => {
    if (viewSource === "draft" && hasSavedDraft) {
      return savedRows;
    }
    return calculation ? calculation.payouts : hasSavedDraft ? savedRows : [];
  }, [viewSource, hasSavedDraft, savedRows, calculation]);

  const titipJualAllRows = useMemo(
    () => rawVisibleRows.filter(isConsignmentRow),
    [rawVisibleRows]
  );
  const titipJualCount = titipJualAllRows.length;
  const titipModalCount = rawVisibleRows.length - titipJualCount;

  // Summary metrics across ALL consignment rows for the selected period
  const consignmentSummary = useMemo(() => {
    let totalSold = 0;
    let totalRevenue = 0;
    let totalConsignorPayout = 0;
    let totalStoreProfit = 0;
    for (const r of titipJualAllRows) {
      const qty = r.quantitySold ?? 0;
      const rev = r.salesRevenue ?? qty * (r.unitPrice ?? r.unitCost ?? 0);
      const consignor = r.consignorPayout ?? qty * (r.unitCost ?? 0);
      const store = r.storeProfit ?? Math.max(0, rev - consignor);
      totalSold += qty;
      totalRevenue += rev;
      totalConsignorPayout += consignor;
      totalStoreProfit += store;
    }
    return { totalSold, totalRevenue, totalConsignorPayout, totalStoreProfit };
  }, [titipJualAllRows]);

  // Filtered rows based on tab, search, and soldOnly
  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rawVisibleRows.filter((row) => {
      const isTitip = isConsignmentRow(row);
      if (filterTab === "titip_jual" && !isTitip) return false;
      if (filterTab === "titip_modal" && isTitip) return false;
      if (soldOnly && isTitip && (row.quantitySold ?? 0) <= 0) return false;
      if (q) {
        const hay = `${row.investorName ?? ""} ${row.productName ?? ""} ${row.note ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rawVisibleRows, filterTab, searchQuery, soldOnly]);

  // Split visible rows into money-investor rows vs grouped consignment owner cards
  const visibleMoneyRows = useMemo(
    () => visibleRows.filter((r) => !isConsignmentRow(r)),
    [visibleRows]
  );

  const groupedConsignmentOwners = useMemo(() => {
    const map = new Map<
      string,
      {
        investorId: string;
        investorName: string;
        rows: PayoutRow[];
        totalSold: number;
        totalStock: number;
        totalRevenue: number;
        totalConsignorPayout: number;
        totalStoreProfit: number;
      }
    >();

    for (const row of visibleRows) {
      if (!isConsignmentRow(row)) continue;
      const key = row.investorId;
      let group = map.get(key);
      if (!group) {
        group = {
          investorId: row.investorId,
          investorName: row.investorName ?? row.investorId,
          rows: [],
          totalSold: 0,
          totalStock: 0,
          totalRevenue: 0,
          totalConsignorPayout: 0,
          totalStoreProfit: 0,
        };
        map.set(key, group);
      }
      const qty = row.quantitySold ?? 0;
      const rev = row.salesRevenue ?? qty * (row.unitPrice ?? row.unitCost ?? 0);
      const consignor = row.consignorPayout ?? qty * (row.unitCost ?? 0);
      const store = row.storeProfit ?? Math.max(0, rev - consignor);
      group.rows.push(row);
      group.totalSold += qty;
      group.totalStock += Math.max(0, row.currentStock ?? 0);
      group.totalRevenue += rev;
      group.totalConsignorPayout += consignor;
      group.totalStoreProfit += store;
    }

    const list = Array.from(map.values());
    for (const group of list) {
      group.rows.sort((a, b) => {
        const diff = (b.quantitySold ?? 0) - (a.quantitySold ?? 0);
        if (diff !== 0) return diff;
        return (a.productName ?? "").localeCompare(b.productName ?? "", "id");
      });
    }
    list.sort((a, b) => {
      switch (sortBy) {
        case "sales_desc":
          if (b.totalSold !== a.totalSold) return b.totalSold - a.totalSold;
          if (b.totalConsignorPayout !== a.totalConsignorPayout) {
            return b.totalConsignorPayout - a.totalConsignorPayout;
          }
          return a.investorName.localeCompare(b.investorName, "id");
        case "items_desc":
          if (b.rows.length !== a.rows.length) return b.rows.length - a.rows.length;
          return a.investorName.localeCompare(b.investorName, "id");
        case "payout_desc":
          if (b.totalConsignorPayout !== a.totalConsignorPayout) {
            return b.totalConsignorPayout - a.totalConsignorPayout;
          }
          if (b.totalSold !== a.totalSold) return b.totalSold - a.totalSold;
          return a.investorName.localeCompare(b.investorName, "id");
        case "name_asc":
          return a.investorName.localeCompare(b.investorName, "id");
        case "name_desc":
          return b.investorName.localeCompare(a.investorName, "id");
      }
    });
    return list;
  }, [visibleRows, sortBy]);

  const sortedVisibleRows = useMemo(() => {
    const ownerItemCount = new Map<string, number>();
    for (const r of visibleRows) {
      ownerItemCount.set(r.investorId, (ownerItemCount.get(r.investorId) ?? 0) + 1);
    }
    return [...visibleRows].sort((a, b) => {
      switch (sortBy) {
        case "sales_desc": {
          const diff = (b.quantitySold ?? 0) - (a.quantitySold ?? 0);
          if (diff !== 0) return diff;
          return (a.investorName ?? "").localeCompare(b.investorName ?? "", "id");
        }
        case "items_desc": {
          const diff = (ownerItemCount.get(b.investorId) ?? 0) - (ownerItemCount.get(a.investorId) ?? 0);
          if (diff !== 0) return diff;
          return (a.investorName ?? "").localeCompare(b.investorName ?? "", "id");
        }
        case "payout_desc": {
          const valA = isConsignmentRow(a) ? (a.consignorPayout ?? a.amount) : a.amount;
          const valB = isConsignmentRow(b) ? (b.consignorPayout ?? b.amount) : b.amount;
          if (valB !== valA) return valB - valA;
          return (a.investorName ?? "").localeCompare(b.investorName ?? "", "id");
        }
        case "name_asc": {
          const cmp = (a.investorName ?? "").localeCompare(b.investorName ?? "", "id");
          if (cmp !== 0) return cmp;
          return (a.productName ?? "").localeCompare(b.productName ?? "", "id");
        }
        case "name_desc": {
          const cmp = (b.investorName ?? "").localeCompare(a.investorName ?? "", "id");
          if (cmp !== 0) return cmp;
          return (a.productName ?? "").localeCompare(b.productName ?? "", "id");
        }
      }
    });
  }, [visibleRows, sortBy]);

  const sortLabels: Record<typeof sortBy, string> = {
    sales_desc: "Penjualan Terbanyak",
    items_desc: "Barang Terbanyak",
    payout_desc: "Setor / Payout Tertinggi",
    name_asc: "Nama (A–Z)",
    name_desc: "Nama (Z–A)",
  };

  // Automatic realtime fetch function
  async function fetchAllData(silent = false) {
    if (!silent) setIsLoading(true);
    else setIsRefreshing(true);

    try {
      const [savedData, calcData, historyData, investorData] = await Promise.all([
        requestJson<{ payouts: PayoutRow[] }>(
          `/api/payouts?year=${periodPayload.year}&month=${periodPayload.month}`
        ).catch(() => ({ payouts: [] as PayoutRow[] })),
        requestJson<{ calculation: PayoutCalculation }>("/api/payouts/calculate", {
          method: "POST",
          body: JSON.stringify(periodPayload),
        }).catch(() => null),
        requestJson<{ payouts: PayoutRow[] }>("/api/payouts").catch(() => ({
          payouts: [] as PayoutRow[],
        })),
        requestJson<{ investors: InvestorOption[] }>("/api/investors?status=active").catch(() => ({
          investors: [] as InvestorOption[],
        })),
      ]);

      setSavedRows(savedData.payouts);
      if (calcData) {
        setCalculation(calcData.calculation);
        setCalculatedAt(new Date());
      }
      setHistoryRows(historyData.payouts);
      if (investorData.investors.length > 0) {
        setInvestors(investorData.investors);
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }

  useEffect(() => {
    let mounted = true;

    async function initialFetch() {
      setIsLoading(true);
      try {
        const [savedData, calcData, historyData, investorData] = await Promise.all([
          requestJson<{ payouts: PayoutRow[] }>(
            `/api/payouts?year=${periodPayload.year}&month=${periodPayload.month}`
          ).catch(() => ({ payouts: [] as PayoutRow[] })),
          requestJson<{ calculation: PayoutCalculation }>("/api/payouts/calculate", {
            method: "POST",
            body: JSON.stringify(periodPayload),
          }).catch(() => null),
          requestJson<{ payouts: PayoutRow[] }>("/api/payouts").catch(() => ({
            payouts: [] as PayoutRow[],
          })),
          requestJson<{ investors: InvestorOption[] }>("/api/investors?status=active").catch(() => ({
            investors: [] as InvestorOption[],
          })),
        ]);

        if (!mounted) return;
        setSavedRows(savedData.payouts);
        if (calcData) {
          setCalculation(calcData.calculation);
          setCalculatedAt(new Date());
        }
        setHistoryRows(historyData.payouts);
        if (investorData.investors.length > 0) {
          setInvestors(investorData.investors);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    }

    void initialFetch();

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchAllData(true);
      }
    }, 30000);

    const handleFocus = () => {
      void fetchAllData(true);
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      mounted = false;
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [periodPayload.year, periodPayload.month]);

  async function handleManualRefresh() {
    await fetchAllData(false);
    toast.success("Data berhasil disinkronkan langsung dari transaksi kasir terbaru.");
  }

  async function handleSaveDraft() {
    setIsSaving(true);
    try {
      await requestJson<{ calculation: PayoutCalculation }>("/api/payouts", {
        method: "POST",
        body: JSON.stringify(periodPayload),
      });
      const data = await requestJson<{ payouts: PayoutRow[] }>(
        `/api/payouts?year=${periodPayload.year}&month=${periodPayload.month}`
      );
      setSavedRows(data.payouts);
      setViewSource("draft");
      toast.success(`${data.payouts.length} draft payout berhasil disimpan.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan draft payout.");
    } finally {
      setIsSaving(false);
    }
  }

  async function updateStatus(id: string, status: "disetujui" | "dibayar") {
    try {
      await requestJson(`/api/payouts/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      const [savedData, historyData] = await Promise.all([
        requestJson<{ payouts: PayoutRow[] }>(
          `/api/payouts?year=${periodPayload.year}&month=${periodPayload.month}`
        ),
        requestJson<{ payouts: PayoutRow[] }>("/api/payouts"),
      ]);
      setSavedRows(savedData.payouts);
      setHistoryRows(historyData.payouts);
      toast.success(status === "dibayar" ? "Payout ditandai dibayar." : "Payout disetujui.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memperbarui payout.");
    }
  }

  function openEditDialog(row: PayoutRow) {
    setEditingRow(row);
    setEditInvestorId(row.investorId);
    setNewOwnerNameInEdit("");
    setNewOwnerWhatsappInEdit("");
    setEditProductName(row.productName ?? "");
    setEditUnitCost(String(row.unitCost ?? 0));
    setEditSellPrice(String(row.unitPrice ?? 0));
    setEditCurrentStock(String(row.currentStock ?? 0));
    setEditUnitCount(String(row.initialStock ?? row.currentStock ?? 0));
  }

  async function handleSaveEdit() {
    if (!editingRow) return;
    const cost = Math.round(Number(editUnitCost) || 0);
    const sell = Math.round(Number(editSellPrice) || 0);
    const stock = Math.max(0, Math.round(Number(editCurrentStock) || 0));
    const unitCount = Math.max(0, Math.round(Number(editUnitCount) || 0));
    const cleanName = editProductName.trim();
    const isCreatingNewOwner = editInvestorId === "__new__";

    if (!cleanName) {
      toast.error("Nama produk wajib diisi.");
      return;
    }
    if (cost <= 0) {
      toast.error("Harga titip (modal) harus lebih dari Rp 0.");
      return;
    }
    if (isCreatingNewOwner && !newOwnerNameInEdit.trim()) {
      toast.error("Nama pemilik / penitip baru wajib diisi.");
      return;
    }

    setIsSavingEdit(true);
    try {
      let targetInvestorId = editInvestorId || editingRow.investorId;
      let targetOwnerName =
        investors.find((i) => i.id === targetInvestorId)?.name ??
        editingRow.investorName ??
        "pemilik baru";

      if (isCreatingNewOwner) {
        const created = await requestJson<{ investor: InvestorOption }>("/api/investors", {
          method: "POST",
          body: JSON.stringify({
            name: newOwnerNameInEdit.trim(),
            whatsapp: newOwnerWhatsappInEdit.trim(),
            address: "",
            notes: "",
            partnerType: "titipan_bagihasil",
          }),
        });
        targetInvestorId = created.investor.id;
        targetOwnerName = created.investor.name;
      }

      const isMoved = targetInvestorId !== editingRow.investorId;

      await requestJson(`/api/investments/${editingRow.investmentId}`, {
        method: "PATCH",
        body: JSON.stringify({
          investorId: targetInvestorId,
          productName: cleanName,
          unitCost: cost,
          sellPrice: sell,
          currentStock: stock,
          unitCount,
        }),
      });
      toast.success(
        isMoved
          ? `Produk berhasil dipindahkan ke ${targetOwnerName} & diperbarui.`
          : "Data barang titipan berhasil diperbarui."
      );
      setEditingRow(null);
      setNewOwnerNameInEdit("");
      setNewOwnerWhatsappInEdit("");
      await fetchAllData(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memperbarui barang titipan.");
    } finally {
      setIsSavingEdit(false);
    }
  }

  async function handleCreateStandaloneOwner(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = addOwnerName.trim();
    if (!cleanName) {
      toast.error("Nama penitip wajib diisi.");
      return;
    }
    setIsSavingNewOwner(true);
    try {
      await requestJson<{ investor: InvestorOption }>("/api/investors", {
        method: "POST",
        body: JSON.stringify({
          name: cleanName,
          whatsapp: addOwnerWhatsapp.trim(),
          address: "",
          notes: addOwnerNotes.trim(),
          partnerType: "titipan_bagihasil",
        }),
      });
      toast.success(`Penitip baru "${cleanName}" berhasil ditambahkan.`);
      setAddOwnerDialogOpen(false);
      setAddOwnerName("");
      setAddOwnerWhatsapp("");
      setAddOwnerNotes("");
      await fetchAllData(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menambahkan penitip baru.");
    } finally {
      setIsSavingNewOwner(false);
    }
  }

  async function handleDeleteConsignment() {
    if (!editingRow) return;
    setIsDeletingEdit(true);
    try {
      await requestJson(`/api/investments/${editingRow.investmentId}`, {
        method: "DELETE",
      });
      toast.success(`"${editingRow.productName ?? "Barang"}" dihapus dari daftar titipan.`);
      setEditingRow(null);
      await fetchAllData(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menghapus barang titipan.");
    } finally {
      setIsDeletingEdit(false);
    }
  }

  async function handleSaveOwnerRename(investorId: string) {
    const cleanName = renamingOwnerName.trim();
    if (!cleanName) {
      toast.error("Nama pemilik tidak boleh kosong.");
      return;
    }
    setIsRenamingOwner(true);
    try {
      await requestJson(`/api/investors/${investorId}`, {
        method: "PATCH",
        body: JSON.stringify({ name: cleanName }),
      });
      toast.success(`Nama penitip diperbarui menjadi "${cleanName}".`);
      setRenamingOwnerId(null);
      setRenamingOwnerName("");
      await fetchAllData(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mengubah nama penitip.");
    } finally {
      setIsRenamingOwner(false);
    }
  }

  const editMarginPerUnit =
    (Number(editSellPrice) || 0) - (Number(editUnitCost) || 0);

  const sortedInvestors = useMemo(
    () => [...investors].sort((a, b) => a.name.localeCompare(b.name, "id")),
    [investors]
  );

  const isCreatingNewOwnerInEdit = editInvestorId === "__new__";
  const isMovingProductInEdit = Boolean(
    editingRow &&
      (isCreatingNewOwnerInEdit ||
        (editInvestorId && editInvestorId !== editingRow.investorId))
  );
  const selectedEditOwnerLabel = isCreatingNewOwnerInEdit
    ? "+ Tambah Pemilik / Penitip Baru"
    : investors.find((i) => i.id === editInvestorId)?.name ||
      (editInvestorId === editingRow?.investorId ? editingRow?.investorName : "") ||
      "Pilih pemilik titipan";
  const destinationOwnerName = isCreatingNewOwnerInEdit
    ? newOwnerNameInEdit.trim() || "Penitip Baru"
    : investors.find((i) => i.id === editInvestorId)?.name || "Penitip Tujuan";

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <Card className="rounded-[26px] border border-border/70 bg-card/85 shadow-xs overflow-hidden">
        <CardHeader className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between pb-6">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <CardTitle className="font-heading text-xl md:text-2xl font-bold tracking-tight text-foreground">
                Distribusi Bagi Hasil Periode
              </CardTitle>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                <span className="size-2 rounded-full bg-primary" />
                <span>Realtime</span>
                {calculatedAt ? (
                  <span className="font-normal text-muted-foreground ml-1">
                    • {new Intl.DateTimeFormat("id-ID", { timeStyle: "medium" }).format(calculatedAt)}
                  </span>
                ) : null}
              </div>
            </div>
            <CardDescription className="text-xs md:text-sm text-muted-foreground">
              Perhitungan hak investor &amp; barang titipan otomatis tersinkron dari transaksi kasir TokoMu. Klik Edit untuk mengoreksi pemilik, nama produk, harga titip, atau harga jual.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/60 bg-muted/35 p-1.5">
            <div className="min-w-[165px] flex-1 sm:flex-initial">
              <Select
                value={period}
                onValueChange={(value) => {
                  setPeriod(value || "");
                  setViewSource("live");
                  setCalculation(null);
                  setCalculatedAt(null);
                  setSavedRows([]);
                }}
              >
                <SelectTrigger id="period-month" className="h-9 w-full rounded-xl bg-background border-border/80 text-xs sm:text-sm font-medium px-3.5">
                  <SelectValue>{selectedMonthLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  side="bottom"
                  sideOffset={6}
                  alignItemWithTrigger={false}
                  className="rounded-2xl border border-border/90 bg-popover text-popover-foreground shadow-2xl p-1.5 text-xs sm:text-sm z-[100] backdrop-blur-none"
                >
                  {getRecentMonths().map((m) => (
                    <SelectItem key={m.value} value={m.value} className="rounded-xl py-2 cursor-pointer font-medium">
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              variant="outline"
              className="h-9 rounded-xl border-border/80 bg-background hover:bg-muted font-medium text-xs sm:text-sm px-3.5 gap-1.5 cursor-pointer"
              onClick={() => void handleManualRefresh()}
              disabled={isLoading || isRefreshing}
            >
              <RefreshCw className={`size-3.5 ${isLoading || isRefreshing ? "animate-spin text-primary" : ""}`} />
              <span>Segarkan</span>
            </Button>

            <Button
              variant="outline"
              className="h-9 rounded-xl border-primary/40 bg-primary/8 text-primary hover:bg-primary/15 font-semibold text-xs sm:text-sm px-3.5 gap-1.5 cursor-pointer"
              onClick={() => setAddOwnerDialogOpen(true)}
            >
              <UserPlus className="size-3.5" />
              <span>Penitip Baru</span>
            </Button>

            {calculation && !hasSavedDraft && (
              <Button
                className="h-9 rounded-xl gap-1.5 px-4 bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-xs sm:text-sm shadow-xs cursor-pointer"
                onClick={() => void handleSaveDraft()}
                disabled={isSaving}
              >
                {isSaving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                <span>Simpan Draft</span>
              </Button>
            )}
          </div>
        </CardHeader>
      </Card>

      {/* KPI Summary Cards */}
      {(() => {
        const displayProfit = calculation?.baseProfit;
        const displayTotalPayout = calculation
          ? calculation.totalInvestorPayout
          : hasSavedDraft
          ? savedRows.filter((r) => !isConsignmentRow(r)).reduce((sum, r) => sum + (r.amount || 0), 0)
          : undefined;
        const displayPcm = calculation?.pcmShare;
        const displayStore = calculation?.storeShare;

        return (
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-[24px] border border-border/70 bg-card/90 p-4 xl:p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Laba Bersih Periode</span>
                <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <TrendingUp className="size-4" />
                </div>
              </div>
              <p className={cn(
                "font-heading text-xl xl:text-2xl font-bold tracking-tight mt-2 tabular-nums",
                displayProfit !== undefined && displayProfit >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-foreground"
              )}>
                {displayProfit !== undefined ? formatCurrency(displayProfit) : "-"}
              </p>
            </div>

            <div className="rounded-[24px] border border-border/70 bg-card/90 p-4 xl:p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Bagi Hasil Investor Uang</span>
                <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Coins className="size-4" />
                </div>
              </div>
              <p className="font-heading text-xl xl:text-2xl font-bold tracking-tight mt-2 text-foreground tabular-nums">
                {displayTotalPayout !== undefined ? formatCurrency(displayTotalPayout) : "-"}
              </p>
            </div>

            <div className="rounded-[24px] border border-border/70 bg-card/90 p-4 xl:p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Bagian PCM (30%)</span>
                <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400">
                  <Store className="size-4" />
                </div>
              </div>
              <p className="font-heading text-xl xl:text-2xl font-bold tracking-tight mt-2 text-foreground tabular-nums">
                {displayPcm !== undefined ? formatCurrency(displayPcm) : "-"}
              </p>
            </div>

            <div className="rounded-[24px] border border-border/70 bg-card/90 p-4 xl:p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Bagian Toko (70%)</span>
                <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <Store className="size-4" />
                </div>
              </div>
              <p className="font-heading text-xl xl:text-2xl font-bold tracking-tight mt-2 text-foreground tabular-nums">
                {displayStore !== undefined ? formatCurrency(displayStore) : "-"}
              </p>
            </div>
          </section>
        );
      })()}

      {/* Consignment Summary Strip */}
      {titipJualCount > 0 ? (
        <section className="rounded-[24px] border border-primary/25 bg-primary/6 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Package className="size-4 text-primary" />
              <h3 className="font-heading text-sm sm:text-base font-bold text-foreground">
                Ringkasan Barang Titipan (Konsinyasi) — {selectedMonthLabel}
              </h3>
            </div>
            <Badge variant="outline" className="rounded-full bg-background/80 text-[11px] font-semibold">
              {groupedConsignmentOwners.length} pemilik • {titipJualCount} produk
            </Badge>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-border/70 bg-card/90 p-3.5">
              <p className="text-[11px] font-medium text-muted-foreground">Total Produk Terjual</p>
              <p className="mt-1 font-heading text-lg font-bold text-foreground tabular-nums">
                {consignmentSummary.totalSold.toLocaleString("id-ID")} pcs
              </p>
            </div>
            <div className="rounded-2xl border border-border/70 bg-card/90 p-3.5">
              <p className="text-[11px] font-medium text-muted-foreground">Omzet Barang Titipan</p>
              <p className="mt-1 font-heading text-lg font-bold text-foreground tabular-nums">
                {formatCurrency(consignmentSummary.totalRevenue)}
              </p>
            </div>
            <div className="rounded-2xl border border-border/70 bg-card/90 p-3.5">
              <p className="text-[11px] font-medium text-muted-foreground">Hak / Setor Penitip (Modal)</p>
              <p className="mt-1 font-heading text-lg font-bold text-primary tabular-nums">
                {formatCurrency(consignmentSummary.totalConsignorPayout)}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
              <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">Laba Toko dari Titipan</p>
              <p className="mt-1 font-heading text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                +{formatCurrency(consignmentSummary.totalStoreProfit)}
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Main Section: Switch Tabs & Visualization */}
      <Card className="rounded-[26px] border border-border/70 bg-card/85 shadow-xs overflow-hidden">
        <CardHeader className="flex flex-col gap-3 border-b border-border/40 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
                <WalletCards className="size-4" />
              </div>
              <CardTitle className="font-heading text-base sm:text-lg font-bold text-foreground">
                {viewSource === "draft" && hasSavedDraft
                  ? `Draft Payout Tersimpan (${selectedMonthLabel})`
                  : `Preview Bagi Hasil Realtime (${selectedMonthLabel})`}
              </CardTitle>
            </div>

            {hasSavedDraft && (
              <div className="inline-flex items-center p-1 rounded-full border border-border/60 bg-muted/50 gap-1 text-xs">
                <button
                  type="button"
                  className={cn(
                    "px-3 py-1 rounded-full font-semibold transition-colors cursor-pointer",
                    viewSource === "live"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  onClick={() => setViewSource("live")}
                >
                  Real-time
                </button>
                <button
                  type="button"
                  className={cn(
                    "px-3 py-1 rounded-full font-semibold transition-colors cursor-pointer",
                    viewSource === "draft"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  onClick={() => setViewSource("draft")}
                >
                  Draft ({savedRows.length})
                </button>
              </div>
            )}
          </div>

          {/* Filtering + Search + Sort + Layout in one compact row */}
          <div className="flex items-center justify-between gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-medium transition-colors cursor-pointer",
                  filterTab === "all"
                    ? "border-primary bg-primary text-primary-foreground font-semibold shadow-xs"
                    : "border-border/60 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
                onClick={() => setFilterTab("all")}
              >
                <span>Semua</span>
                <span className={cn(
                  "rounded-full px-1.5 text-[10px] font-bold leading-4",
                  filterTab === "all" ? "bg-white text-primary font-extrabold" : "bg-background text-muted-foreground"
                )}>
                  {rawVisibleRows.length}
                </span>
              </button>

              <button
                type="button"
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-medium transition-colors cursor-pointer",
                  filterTab === "titip_jual"
                    ? "border-primary bg-primary text-primary-foreground font-semibold shadow-xs"
                    : "border-border/60 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
                onClick={() => setFilterTab("titip_jual")}
              >
                <Package className="size-3" />
                <span>Titipan</span>
                <span className={cn(
                  "rounded-full px-1.5 text-[10px] font-bold leading-4",
                  filterTab === "titip_jual" ? "bg-white text-primary font-extrabold" : "bg-background text-muted-foreground"
                )}>
                  {titipJualCount}
                </span>
              </button>

              <button
                type="button"
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-medium transition-colors cursor-pointer",
                  filterTab === "titip_modal"
                    ? "border-primary bg-primary text-primary-foreground font-semibold shadow-xs"
                    : "border-border/60 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
                onClick={() => setFilterTab("titip_modal")}
              >
                <Coins className="size-3" />
                <span>Modal</span>
                <span className={cn(
                  "rounded-full px-1.5 text-[10px] font-bold leading-4",
                  filterTab === "titip_modal" ? "bg-white text-primary font-extrabold" : "bg-background text-muted-foreground"
                )}>
                  {titipModalCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSoldOnly((v) => !v)}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-semibold transition-colors cursor-pointer",
                  soldOnly
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-border/60 bg-background/70 text-muted-foreground hover:text-foreground"
                )}
              >
                <Check className="size-3" />
                <span>Terjual</span>
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <div className="relative w-[150px] xl:w-[190px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari penitip / produk..."
                  className="h-8 rounded-full pl-8 pr-6 text-xs bg-background/80"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label="Hapus pencarian"
                  >
                    <X className="size-3" />
                  </button>
                ) : null}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <Select
                  value={sortBy}
                  onValueChange={(val) =>
                    setSortBy((val as typeof sortBy) || "sales_desc")
                  }
                >
                  <SelectTrigger className="h-8 w-[150px] xl:w-[168px] rounded-full bg-background/80 text-[11px] font-medium px-2.5 gap-1">
                    <ArrowUpDown className="size-3 shrink-0 text-muted-foreground" />
                    <SelectValue>{sortLabels[sortBy]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent className="rounded-xl z-[100]">
                    {(Object.keys(sortLabels) as Array<keyof typeof sortLabels>).map((key) => (
                      <SelectItem key={key} value={key} className="text-xs">
                        {sortLabels[key]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="inline-flex h-8 shrink-0 items-center rounded-full border border-border/60 bg-muted/50 p-0.5 gap-0.5">
                <button
                  type="button"
                  className={cn(
                    "flex h-7 items-center gap-1 whitespace-nowrap px-2.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer",
                    layoutMode === "cards"
                      ? "bg-card text-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  onClick={() => setLayoutMode("cards")}
                >
                  <LayoutGrid className="size-3" />
                  <span>Per Pemilik</span>
                </button>
                <button
                  type="button"
                  className={cn(
                    "flex h-7 items-center gap-1 whitespace-nowrap px-2.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer",
                    layoutMode === "table"
                      ? "bg-card text-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  onClick={() => setLayoutMode("table")}
                >
                  <TableIcon className="size-3" />
                  <span>Tabel</span>
                </button>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-5 space-y-5">
          {isLoading && !calculation && visibleRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
              <Loader2 className="size-8 animate-spin text-primary" />
              <p className="text-sm">Menghitung pembagian bagi hasil realtime...</p>
            </div>
          ) : visibleRows.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-border/70 bg-card/50 p-12 text-center text-muted-foreground">
              <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Boxes className="size-6" />
              </div>
              <p className="font-heading font-semibold text-foreground text-sm sm:text-base">
                Tidak ada data untuk filter ini
              </p>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                Coba ubah kata kunci pencarian, nonaktifkan filter &ldquo;Hanya yang Terjual&rdquo;, atau pilih periode bulan lainnya.
              </p>
            </div>
          ) : layoutMode === "table" ? (
            <PayoutPreviewTable
              rows={sortedVisibleRows}
              mode={viewSource === "draft" ? "saved" : "preview"}
              onApprove={(id) => void updateStatus(id, "disetujui")}
              onPaid={(id) => void updateStatus(id, "dibayar")}
              onEdit={viewSource === "live" ? openEditDialog : undefined}
            />
          ) : (
            <div className="space-y-4">
              {/* Money Investor Cards */}
              {visibleMoneyRows.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {visibleMoneyRows.map((row) => (
                    <div
                      key={row.id ?? row.investmentId}
                      className="flex flex-col justify-between rounded-[22px] border border-border/70 bg-card/90 p-5 shadow-xs space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="size-2 rounded-full bg-foreground/40" />
                            <h4 className="font-bold text-base text-foreground">
                              {row.investorName ?? row.investorId}
                            </h4>
                          </div>
                          <Badge
                            variant="outline"
                            className="border-border bg-muted/50 text-muted-foreground text-[11px] font-medium"
                          >
                            {akadLabels[row.akadType] ?? row.akadType}
                          </Badge>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] font-medium text-muted-foreground">Hak Payout</p>
                          <p className="text-xl font-bold text-foreground tracking-tight tabular-nums">
                            {formatCurrency(row.amount)}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-xl border border-border/50 bg-muted/30 p-2.5">
                          <p className="text-muted-foreground text-[11px]">Nominal Modal</p>
                          <p className="font-bold text-foreground text-sm mt-0.5 tabular-nums">
                            {formatCurrency(row.capitalAmount || row.baseAmount)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-border/50 bg-muted/30 p-2.5">
                          <p className="text-muted-foreground text-[11px]">Skema Akad</p>
                          <p className="font-semibold text-foreground mt-0.5">
                            {akadLabels[row.akadType] ?? row.akadType} ({row.ratePct}%)
                          </p>
                        </div>
                      </div>

                      <div className="border-t border-border/40 pt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-muted-foreground">
                        <p className="italic leading-relaxed">{row.note}</p>
                        {viewSource === "draft" && row.id ? (
                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                            <Badge variant={row.status === "dibayar" ? "default" : "secondary"}>
                              {row.status ?? "draft"}
                            </Badge>
                            {row.status === "draft" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="rounded-full h-7 text-xs"
                                onClick={() => void updateStatus(row.id!, "disetujui")}
                              >
                                Setujui
                              </Button>
                            ) : null}
                            {row.status === "disetujui" ? (
                              <Button
                                size="sm"
                                className="rounded-full h-7 text-xs"
                                onClick={() => void updateStatus(row.id!, "dibayar")}
                              >
                                Tandai Dibayar
                              </Button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {/* Grouped Consignment Owner Cards */}
              {groupedConsignmentOwners.length > 0 ? (
                <div className="space-y-3">
                  {groupedConsignmentOwners.map((group, groupIndex) => {
                    const isExpanded =
                      expandedOwners[group.investorId] !== undefined
                        ? expandedOwners[group.investorId]
                        : searchQuery.trim().length > 0
                          ? true
                          : groupIndex === 0;
                    const isRenaming = renamingOwnerId === group.investorId;

                    return (
                      <div
                        key={group.investorId}
                        className="rounded-[22px] border border-border/80 bg-card/90 shadow-xs overflow-hidden"
                      >
                        {/* Owner Header */}
                        <div
                          onClick={(e) => {
                            if (isRenaming) return;
                            const target = e.target as HTMLElement;
                            if (target.closest("button") || target.closest("input")) return;
                            setExpandedOwners((prev) => ({
                              ...prev,
                              [group.investorId]: !isExpanded,
                            }));
                          }}
                          className={cn(
                            "flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 p-4 bg-muted/25",
                            !isRenaming && "cursor-pointer hover:bg-muted/40 transition-colors"
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                              <Package className="size-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              {isRenaming ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Input
                                    value={renamingOwnerName}
                                    onChange={(e) => setRenamingOwnerName(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        void handleSaveOwnerRename(group.investorId);
                                      } else if (e.key === "Escape") {
                                        setRenamingOwnerId(null);
                                      }
                                    }}
                                    className="h-8 w-48 rounded-lg text-sm font-semibold"
                                    autoFocus
                                  />
                                  <Button
                                    size="sm"
                                    className="h-8 rounded-lg px-2.5 text-xs"
                                    disabled={isRenamingOwner}
                                    onClick={() => void handleSaveOwnerRename(group.investorId)}
                                  >
                                    {isRenamingOwner ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-8 rounded-lg px-2 text-xs"
                                    onClick={() => setRenamingOwnerId(null)}
                                  >
                                    Batal
                                  </Button>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="font-heading text-base font-bold text-foreground truncate">
                                    {group.investorName}
                                  </h4>
                                  <Badge variant="outline" className="rounded-full text-[11px] bg-background">
                                    {group.rows.length} produk
                                  </Badge>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRenamingOwnerId(group.investorId);
                                      setRenamingOwnerName(group.investorName);
                                    }}
                                    title="Edit nama pemilik titipan"
                                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-background hover:text-primary transition-colors cursor-pointer"
                                  >
                                    <Pencil className="size-3" />
                                    Ubah Nama
                                  </button>
                                </div>
                              )}
                              <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                                Sisa stok aktif: <strong className="text-foreground">{group.totalStock} pcs</strong> • Omzet: {formatCurrency(group.totalRevenue)}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                            <span className="rounded-full border border-border/70 bg-background px-2.5 py-1 text-xs font-semibold tabular-nums">
                              Terjual {group.totalSold} pcs
                            </span>
                            <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary tabular-nums">
                              Setor: {formatCurrency(group.totalConsignorPayout)}
                            </span>
                            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              Laba Toko: +{formatCurrency(group.totalStoreProfit)}
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              className="h-8 rounded-full bg-orange-500 px-3 text-xs font-semibold text-white hover:bg-orange-600 gap-1 cursor-pointer shadow-xs"
                              onClick={() =>
                                setPayoutTarget({
                                  investorId: group.investorId,
                                  investorName: group.investorName,
                                  suggestedAmount: group.totalConsignorPayout,
                                })
                              }
                            >
                              <BanknoteArrowDown className="size-3.5" />
                              <span>Catat Payout</span>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 rounded-full px-2.5 text-xs gap-1 cursor-pointer"
                              onClick={() =>
                                setExpandedOwners((prev) => ({
                                  ...prev,
                                  [group.investorId]: !isExpanded,
                                }))
                              }
                            >
                              {isExpanded ? (
                                <>
                                  <ChevronUp className="size-3.5" />
                                  Tutup
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="size-3.5" />
                                  Rincian
                                </>
                              )}
                            </Button>
                          </div>
                        </div>

                        {/* Owner Products List */}
                        {isExpanded ? (
                          <div className="divide-y divide-border/50 border-t border-border/60">
                            {group.rows.map((row) => {
                              const qty = row.quantitySold ?? 0;
                              const unitCost = row.unitCost ?? 0;
                              const sellPrice = row.unitPrice ?? unitCost;
                              const unitMargin = sellPrice - unitCost;
                              const consignor = row.consignorPayout ?? qty * unitCost;
                              const rev = row.salesRevenue ?? qty * sellPrice;
                              const store = row.storeProfit ?? Math.max(0, rev - consignor);

                              return (
                                <div
                                  key={row.id ?? row.investmentId}
                                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-2.5 hover:bg-muted/25 transition-colors"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className="text-sm font-semibold text-foreground truncate">
                                        {row.productName || "Produk Titipan"}
                                      </p>
                                      {qty > 0 ? (
                                        <Badge className="rounded-full bg-primary/12 text-primary border border-primary/25 text-[10px] font-bold hover:bg-primary/15">
                                          Terjual {qty} pcs
                                        </Badge>
                                      ) : null}
                                    </div>
                                    <p className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                                      Titip {formatCurrency(unitCost)} • Jual {formatCurrency(sellPrice)}{" "}
                                      <span className={unitMargin >= 0 ? "text-emerald-700 dark:text-emerald-400 font-semibold" : "text-destructive font-semibold"}>
                                        ({unitMargin >= 0 ? "+" : ""}{formatCurrency(unitMargin)}/pcs)
                                      </span>{" "}
                                      • Sisa {row.currentStock ?? 0} pcs
                                    </p>
                                  </div>

                                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                                    <div className="text-left sm:text-right tabular-nums">
                                      <p className="text-xs font-bold text-foreground">
                                        Setor: {formatCurrency(consignor)}
                                      </p>
                                      <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                        Laba Toko: +{formatCurrency(store)}
                                      </p>
                                    </div>
                                    {viewSource === "live" ? (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-8 rounded-full px-2.5 text-xs gap-1 cursor-pointer"
                                        onClick={() => openEditDialog(row)}
                                      >
                                        <Pencil className="size-3" />
                                        Edit
                                      </Button>
                                    ) : null}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>

      {/* History Section */}
      {historyRows.length > 0 && (
        <div className="space-y-4 pt-2">
          <div className="flex items-center gap-2">
            <h3 className="font-heading text-lg font-bold">Riwayat Payout Sebelumnya</h3>
          </div>
          {Object.entries(
            historyRows.reduce((acc, row) => {
              const monthKey = row.periodStart
                ? new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(
                    new Date(row.periodStart)
                  )
                : "Periode Tidak Diketahui";
              if (!acc[monthKey]) acc[monthKey] = [];
              acc[monthKey].push(row);
              return acc;
            }, {} as Record<string, PayoutRow[]>)
          )
            .filter(([monthKey]) => monthKey !== selectedMonthLabel || !hasSavedDraft)
            .map(([monthKey, groupRows]) => (
              <Card key={monthKey} className="rounded-2xl border-border/60 bg-card">
                <CardHeader className="py-4">
                  <CardTitle className="text-base font-semibold">{monthKey}</CardTitle>
                </CardHeader>
                <CardContent>
                  <PayoutPreviewTable
                    rows={groupRows}
                    mode="saved"
                    onApprove={(id) => void updateStatus(id, "disetujui")}
                    onPaid={(id) => void updateStatus(id, "dibayar")}
                  />
                </CardContent>
              </Card>
            ))}
        </div>
      )}

      {/* Edit Consignment Item Dialog */}
      <Dialog
        open={Boolean(editingRow)}
        onOpenChange={(open) => {
          if (!open) {
            setEditingRow(null);
            setNewOwnerNameInEdit("");
            setNewOwnerWhatsappInEdit("");
          }
        }}
      >
        <DialogContent className="sm:max-w-lg rounded-2xl border border-border bg-card p-5 shadow-2xl">
          <DialogHeader className="text-left">
            <DialogTitle className="font-heading text-xl font-bold">
              Edit Barang Titipan
            </DialogTitle>
            <DialogDescription className="text-xs">
              Perubahan langsung tersinkron ke data produk kasir, inventaris, dan perhitungan bagi hasil.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-2">
            {editingRow ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/35 px-3 py-2 text-xs">
                <span className="text-muted-foreground">Pemilik saat ini:</span>
                <span className="font-bold text-foreground truncate">
                  {editingRow.investorName ?? editingRow.investorId}
                </span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="edit-owner" className="text-xs font-semibold">
                  Pindahkan / Ubah Pemilik Penitip
                </Label>
                <button
                  type="button"
                  onClick={() => {
                    if (isCreatingNewOwnerInEdit) {
                      setEditInvestorId(editingRow?.investorId ?? "");
                      setNewOwnerNameInEdit("");
                      setNewOwnerWhatsappInEdit("");
                    } else {
                      setEditInvestorId("__new__");
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/35 bg-primary/8 px-2.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/15 transition-colors cursor-pointer"
                >
                  <UserPlus className="size-3" />
                  <span>{isCreatingNewOwnerInEdit ? "Pilih yang Ada" : "+ Penitip Baru"}</span>
                </button>
              </div>
              <Select
                value={editInvestorId}
                onValueChange={(val) => {
                  const next = val || "";
                  setEditInvestorId(next);
                  if (next !== "__new__") {
                    setNewOwnerNameInEdit("");
                    setNewOwnerWhatsappInEdit("");
                  }
                }}
              >
                <SelectTrigger id="edit-owner" className="h-10 w-full rounded-xl bg-background">
                  <SelectValue>{selectedEditOwnerLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent className="max-h-64 rounded-xl z-[120]">
                  <SelectItem
                    value="__new__"
                    className="font-semibold text-primary border-b border-border/50 mb-1"
                  >
                    + Tambah Pemilik / Penitip Baru
                  </SelectItem>
                  {sortedInvestors.map((inv) => (
                    <SelectItem key={inv.id} value={inv.id}>
                      {inv.id === editingRow?.investorId ? `${inv.name} (Saat ini)` : inv.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {isCreatingNewOwnerInEdit ? (
                <div className="space-y-2.5 rounded-xl border border-primary/30 bg-primary/6 p-3 mt-2">
                  <p className="text-[11px] font-semibold text-primary">
                    Buat Penitip Baru &amp; Pindahkan Produk Ini
                  </p>
                  <div className="space-y-1">
                    <Label htmlFor="new-owner-name-edit" className="text-[11px] font-medium">
                      Nama Pemilik / Penitip Baru *
                    </Label>
                    <Input
                      id="new-owner-name-edit"
                      value={newOwnerNameInEdit}
                      onChange={(e) => setNewOwnerNameInEdit(e.target.value)}
                      placeholder="Contoh: Ibu Ani / Snack Berkah"
                      className="h-9 rounded-lg bg-background text-sm"
                      autoFocus
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="new-owner-wa-edit" className="text-[11px] font-medium text-muted-foreground">
                      No. WhatsApp (Opsional)
                    </Label>
                    <Input
                      id="new-owner-wa-edit"
                      value={newOwnerWhatsappInEdit}
                      onChange={(e) => setNewOwnerWhatsappInEdit(e.target.value)}
                      placeholder="08xxxxxxxxxx"
                      className="h-9 rounded-lg bg-background text-sm"
                    />
                  </div>
                </div>
              ) : null}

              {isMovingProductInEdit && editingRow ? (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  Produk akan dipindahkan:{" "}
                  <strong>{editingRow.investorName ?? editingRow.investorId}</strong> →{" "}
                  <strong>{destinationOwnerName}</strong>
                </div>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-product-name" className="text-xs font-semibold">
                Nama Produk
              </Label>
              <Input
                id="edit-product-name"
                value={editProductName}
                onChange={(e) => setEditProductName(e.target.value)}
                className="h-10 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-unit-cost" className="text-xs font-semibold">
                  Harga Titip / Modal (Rp)
                </Label>
                <Input
                  id="edit-unit-cost"
                  type="number"
                  min={0}
                  value={editUnitCost}
                  onChange={(e) => setEditUnitCost(e.target.value)}
                  className="h-10 rounded-xl font-semibold tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-sell-price" className="text-xs font-semibold">
                  Harga Jual Toko (Rp)
                </Label>
                <Input
                  id="edit-sell-price"
                  type="number"
                  min={0}
                  value={editSellPrice}
                  onChange={(e) => setEditSellPrice(e.target.value)}
                  className="h-10 rounded-xl font-semibold tabular-nums"
                />
              </div>
            </div>

            <div
              className={cn(
                "rounded-xl border px-3 py-2 text-xs font-semibold flex items-center justify-between",
                editMarginPerUnit >= 0
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              )}
            >
              <span>Margin Laba Toko per pcs:</span>
              <span className="tabular-nums">
                {editMarginPerUnit >= 0 ? "+" : ""}
                {formatCurrency(editMarginPerUnit)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-current-stock" className="text-xs font-semibold">
                  Stok Saat Ini (pcs)
                </Label>
                <Input
                  id="edit-current-stock"
                  type="number"
                  min={0}
                  value={editCurrentStock}
                  onChange={(e) => setEditCurrentStock(e.target.value)}
                  className="h-10 rounded-xl tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-unit-count" className="text-xs font-semibold">
                  Jumlah Awal Titip (pcs)
                </Label>
                <Input
                  id="edit-unit-count"
                  type="number"
                  min={0}
                  value={editUnitCount}
                  onChange={(e) => setEditUnitCount(e.target.value)}
                  className="h-10 rounded-xl tabular-nums"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-border/60">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive gap-1.5"
              disabled={isDeletingEdit || isSavingEdit}
              onClick={() => void handleDeleteConsignment()}
            >
              {isDeletingEdit ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
              Hapus dari Titipan
            </Button>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="rounded-xl h-9 text-xs sm:text-sm"
                onClick={() => {
                  setEditingRow(null);
                  setNewOwnerNameInEdit("");
                  setNewOwnerWhatsappInEdit("");
                }}
              >
                Batal
              </Button>
              <Button
                type="button"
                className="rounded-xl h-9 text-xs sm:text-sm font-semibold gap-1.5"
                disabled={isSavingEdit || isDeletingEdit}
                onClick={() => void handleSaveEdit()}
              >
                {isSavingEdit ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                {isMovingProductInEdit ? "Pindahkan & Simpan" : "Simpan Perubahan"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Standalone Tambah Penitip Baru Dialog */}
      <Dialog
        open={addOwnerDialogOpen}
        onOpenChange={(open) => {
          setAddOwnerDialogOpen(open);
          if (!open && !isSavingNewOwner) {
            setAddOwnerName("");
            setAddOwnerWhatsapp("");
            setAddOwnerNotes("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl">
          <DialogHeader className="text-left">
            <DialogTitle className="font-heading text-xl font-bold flex items-center gap-2">
              <UserPlus className="size-5 text-primary" />
              <span>Tambah Penitip Baru</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Daftarkan pemilik barang titipan baru agar langsung bisa dipilih saat mengelompokkan atau memindahkan produk.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleCreateStandaloneOwner(e)} className="space-y-3.5 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="standalone-owner-name" className="text-xs font-semibold">
                Nama Pemilik / Penitip *
              </Label>
              <Input
                id="standalone-owner-name"
                value={addOwnerName}
                onChange={(e) => setAddOwnerName(e.target.value)}
                placeholder="Contoh: Ibu Ani / Snack Berkah"
                className="h-10 rounded-xl"
                required
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="standalone-owner-wa" className="text-xs font-semibold">
                No. WhatsApp (Opsional)
              </Label>
              <Input
                id="standalone-owner-wa"
                value={addOwnerWhatsapp}
                onChange={(e) => setAddOwnerWhatsapp(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="h-10 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="standalone-owner-notes" className="text-xs font-semibold">
                Catatan (Opsional)
              </Label>
              <Input
                id="standalone-owner-notes"
                value={addOwnerNotes}
                onChange={(e) => setAddOwnerNotes(e.target.value)}
                placeholder="Contoh: Setoran setiap hari Minggu"
                className="h-10 rounded-xl"
              />
            </div>

            <DialogFooter className="pt-3 border-t border-border/60 gap-2">
              <Button
                type="button"
                variant="outline"
                className="rounded-xl h-9 text-xs sm:text-sm"
                onClick={() => setAddOwnerDialogOpen(false)}
                disabled={isSavingNewOwner}
              >
                Batal
              </Button>
              <Button
                type="submit"
                className="rounded-xl h-9 text-xs sm:text-sm font-semibold gap-1.5"
                disabled={isSavingNewOwner}
              >
                {isSavingNewOwner ? <Loader2 className="size-3.5 animate-spin" /> : <UserPlus className="size-3.5" />}
                <span>{isSavingNewOwner ? "Menyimpan..." : "Simpan Penitip"}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <InvestorPayoutDialog
        open={Boolean(payoutTarget)}
        onOpenChange={(open) => {
          if (!open) setPayoutTarget(null);
        }}
        investorId={payoutTarget?.investorId ?? ""}
        investorName={payoutTarget?.investorName ?? ""}
        suggestedAmount={payoutTarget?.suggestedAmount ?? 0}
        onRecorded={() => void fetchAllData(true)}
      />
    </div>
  );
}
