import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import type { StoreRecommendationItem } from "@/lib/server/store-recommendations";

export type ProfitLossPdfData = {
  generatedAt: string;
  period: {
    label: string;
    start: string;
    end: string;
    reportKind?: "harian" | "mingguan" | "bulanan";
  };
  identity: {
    storeName: string;
    storeTagline: string;
    storeAddress: string;
    city: string;
  };
  financial: {
    revenue: number;
    cogs: number;
    grossProfit: number;
    expenseTotal: number;
    netProfit: number;
    profitDistribution: number;
    transactionCount: number;
    averageTicket: number;
  };
  operationalBreakdown?: {
    cashSales: number;
    nonCashSales: number;
    kasbonSales: number;
    totalRevenue: number;
    cogs: number;
    grossProfit: number;
    operatingExpenses: number;
    profitDistribution: number;
    totalExpenses: number;
    kulakanTotal?: number;
    titipanTotal?: number;
    estimatedTitipanProfit?: number;
    cashMovementTotal?: number;
    netProfit: number;
    isSurplus: boolean;
    pcmPct?: number;
    pcmAmount?: number;
    reservePct?: number;
    reserveAmount?: number;
    executorPct?: number;
    executorAmount?: number;
  };
  physicalBalanceSheet?: {
    modalAwal: number;
    kas: number;
    stokDagangan: number;
    inventarisToko: number;
    showcase: number;
    piutangToko: number;
    totalAset: number;
    hutangToko: number;
    hutangSalesTitipan: number;
    hutangInvestasi: number;
    totalHutang: number;
    biayaAtk: number;
    totalKewajibanDanBiaya: number;
    labaRugiBerjalan: number;
    isSurplus: boolean;
  };
  debtors?: Array<{
    borrowerName: string;
    remainingAmount: number;
    whatsapp?: string | null;
  }>;
  stockCategories?: Array<{
    category: string;
    categoryValue: number;
    productCount: number;
    unitCount: number;
  }>;
  supplierDebts?: Array<{
    name: string;
    partnerType: string;
    liabilityAmount: number;
  }>;
  cashPositions?: {
    cash: number;
    coins: number;
    savings: number;
    total: number;
  };
  savingsSummary?: {
    periodSavings: number;
    monthToDateSavings: number;
    cumulativeSavings: number;
    savingDaysCount: number;
  };
  assetsAndCapital?: {
    inventoryCapital: number;
    activeReceivables: number;
    investorMoneyCapital: number;
    consignmentCapital: number;
    dailyConsignmentLiability: number;
    totalAssets: number;
    totalActiveProducts: number;
    totalStockUnits: number;
  };
  salesChannels?: Array<{
    method: string;
    count: number;
    total: number;
  }>;
  expenseItems?: Array<{
    id: string;
    title: string;
    category: string;
    expenseType?: string;
    amount: number;
    createdAt: string;
  }>;
  expenseCategories: Array<{
    category: string;
    expenseType?: string;
    amount: number;
    percentage?: string;
  }>;
  topProducts: Array<{
    productId: string;
    name: string;
    sold: number;
    revenue: number;
  }>;
  bottomProducts: Array<{
    productId: string;
    name: string;
    sold: number;
    revenue: number;
  }>;
  ownerNotes: string[];
  recommendations?: StoreRecommendationItem[];
  payouts: Array<{
    investorName: string;
    amount: number;
    note: string;
  }>;
  restockPlans: Array<{
    productName: string;
    note: string;
    estimatedPrice: number;
  }>;
  lowStockProducts: Array<{
    name: string;
    stock: number;
    minimumStock: number;
    category: string;
  }>;
  employeeSalaries: Array<{
    name: string;
    role: string;
    monthlySalary: number;
  }>;
  dailyReports: Array<{ reportDate: string; revenue: number; expenseTotal: number; netProfit: number }>;
};

const styles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingBottom: 36,
    paddingHorizontal: 32,
    fontSize: 8,
    fontFamily: "Helvetica",
    color: "#1e293b",
    lineHeight: 1.35,
  },
  header: {
    borderBottomWidth: 1.5,
    borderBottomColor: "#0f172a",
    paddingBottom: 10,
    marginBottom: 14,
  },
  eyebrowRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  eyebrow: {
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    textTransform: "uppercase",
    color: "#059669",
    letterSpacing: 0.5,
  },
  printDate: {
    fontSize: 7,
    color: "#64748b",
  },
  title: {
    fontSize: 13,
    fontFamily: "Helvetica-Bold",
    textTransform: "uppercase",
    color: "#0f172a",
    letterSpacing: 0.3,
    lineHeight: 1.25,
    marginBottom: 3.5,
  },
  storeName: {
    fontSize: 10,
    fontFamily: "Helvetica-Bold",
    color: "#334155",
    lineHeight: 1.25,
    marginBottom: 3.5,
  },
  subtitle: {
    fontSize: 8,
    color: "#475569",
    lineHeight: 1.3,
    marginBottom: 2.5,
  },
  subtitleMeta: {
    fontSize: 7.5,
    color: "#64748b",
    lineHeight: 1.3,
  },
  section: {
    marginBottom: 10,
  },
  sectionTitle: {
    marginBottom: 4,
    fontSize: 9,
    fontFamily: "Helvetica-Bold",
    textTransform: "uppercase",
    color: "#0f172a",
    borderLeftWidth: 3,
    borderLeftColor: "#059669",
    paddingLeft: 4,
  },
  summaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 5,
  },
  summaryCard: {
    width: "32.3%",
    padding: 6,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#f8fafc",
    borderRadius: 3,
  },
  summaryCardSavings: {
    width: "32.3%",
    padding: 6,
    borderWidth: 1,
    borderColor: "#93c5fd",
    backgroundColor: "#eff6ff",
    borderRadius: 3,
  },
  summaryLabel: {
    fontSize: 6.8,
    color: "#64748b",
    textTransform: "uppercase",
    fontFamily: "Helvetica-Bold",
  },
  summaryValue: {
    marginTop: 1.5,
    fontSize: 10.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },
  summaryValueHighlight: {
    marginTop: 1.5,
    fontSize: 10.5,
    fontFamily: "Helvetica-Bold",
    color: "#059669",
  },
  summaryValueBlue: {
    marginTop: 1.5,
    fontSize: 10.5,
    fontFamily: "Helvetica-Bold",
    color: "#1d4ed8",
  },
  summarySubtext: {
    marginTop: 1,
    fontSize: 6.5,
    color: "#64748b",
  },
  table: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 3,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    borderBottomWidth: 1,
    borderBottomColor: "#cbd5e1",
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  tableRowAlt: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
  },
  tableRowHighlight: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#cbd5e1",
    backgroundColor: "#f0fdf4",
  },
  cell: {
    padding: 3.8,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
    fontSize: 7.5,
  },
  lastCell: {
    borderRightWidth: 0,
  },
  headCell: {
    fontFamily: "Helvetica-Bold",
    color: "#334155",
    fontSize: 7.5,
    textTransform: "uppercase",
  },
  boldCell: {
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },
  right: {
    textAlign: "right",
  },
  center: {
    textAlign: "center",
  },
  calloutBox: {
    padding: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    marginBottom: 8,
  },
  calloutSurplus: {
    borderColor: "#059669",
    backgroundColor: "#f0fdf4",
  },
  calloutDeficit: {
    borderColor: "#e11d48",
    backgroundColor: "#fff1f2",
  },
  calloutTitle: {
    fontSize: 8.5,
    fontFamily: "Helvetica-Bold",
    textTransform: "uppercase",
    marginBottom: 2,
  },
  calloutAmount: {
    fontSize: 13,
    fontFamily: "Helvetica-Bold",
    marginBottom: 2,
  },
  calloutFormula: {
    fontSize: 7,
    color: "#475569",
  },
  twoColContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
  },
  colHalf: {
    width: "49%",
  },
  noteBox: {
    padding: 5,
    marginBottom: 3,
    borderWidth: 1,
    borderColor: "#fed7aa",
    backgroundColor: "#fffbeb",
    borderRadius: 3,
    fontSize: 7.5,
    color: "#92400e",
  },
  signatureSection: {
    marginTop: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  signatureBox: {
    width: "42%",
    alignItems: "center",
  },
  signatureRole: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: "#334155",
    marginBottom: 36,
  },
  signatureLine: {
    width: "100%",
    borderBottomWidth: 1,
    borderBottomColor: "#64748b",
    marginBottom: 2.5,
  },
  signatureName: {
    fontSize: 7.5,
    color: "#64748b",
  },
  footer: {
    position: "absolute",
    left: 32,
    right: 32,
    bottom: 14,
    color: "#94a3b8",
    fontSize: 6.5,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    paddingTop: 4,
    flexDirection: "row",
    justifyContent: "space-between",
  },
});

function formatCurrency(value: number) {
  if (value < 0) {
    return `- Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.abs(value))}`;
  }
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function formatDate(value: string) {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

function col(width: string | number) {
  return { width };
}

function FinancialRow({
  label,
  value,
  isBold = false,
  isHighlight = false,
}: Readonly<{
  label: string;
  value: number | string;
  isBold?: boolean;
  isHighlight?: boolean;
}>) {
  return (
    <View style={isHighlight ? styles.tableRowHighlight : styles.tableRow}>
      <Text style={[styles.cell, isBold ? styles.boldCell : {}, col("65%")]}>{label}</Text>
      <Text style={[styles.cell, styles.lastCell, styles.right, isBold ? styles.boldCell : {}, col("35%")]}>
        {typeof value === "number" ? formatCurrency(value) : value}
      </Text>
    </View>
  );
}

function formatExpenseTypeLabel(raw?: string) {
  const key = (raw || "operasional").toLowerCase().trim();
  if (key === "sales_toko" || key === "kulakan" || key === "stok") return "Kulakan (Non-Beban)";
  if (key === "sales_titipan" || key === "titipan") return "Titipan (Non-Beban)";
  if (key === "gaji_sosial") return "Gaji & Upah";
  if (key === "setoran_tabungan") return "Mutasi Kas";
  if (key === "bagi_hasil_investor") return "Bagi Hasil";
  return "Beban Ops";
}

function chunkArray<T>(items: T[], firstChunkSize: number, nextChunkSize: number): T[][] {
  if (items.length <= firstChunkSize) return items.length > 0 ? [items] : [];
  const chunks: T[][] = [items.slice(0, firstChunkSize)];
  for (let i = firstChunkSize; i < items.length; i += nextChunkSize) {
    chunks.push(items.slice(i, i + nextChunkSize));
  }
  return chunks;
}

function EmptyRow({ text }: Readonly<{ text: string }>) {
  return (
    <View style={styles.tableRow} wrap={false}>
      <Text style={[styles.cell, styles.lastCell, col("100%"), { color: "#64748b", fontStyle: "italic", textAlign: "center", paddingVertical: 5 }]}>
        {text}
      </Text>
    </View>
  );
}

export function ProfitLossReportDocument({
  data,
}: Readonly<{
  data: ProfitLossPdfData;
}>) {
  const financial = data.financial;
  const debtors = data.debtors ?? [];
  const stockCategories = data.stockCategories ?? [];
  const supplierDebts = data.supplierDebts ?? [];

  const opBreakdown = data.operationalBreakdown ?? {
    cashSales: financial.revenue,
    nonCashSales: 0,
    kasbonSales: 0,
    totalRevenue: financial.revenue,
    cogs: financial.cogs,
    grossProfit: financial.grossProfit,
    operatingExpenses: financial.expenseTotal,
    profitDistribution: financial.profitDistribution,
    totalExpenses: financial.expenseTotal + financial.profitDistribution,
    netProfit: financial.netProfit,
    isSurplus: financial.netProfit >= 0,
    pcmPct: 30,
    pcmAmount: Math.round((Math.max(0, financial.netProfit) * 30) / 100),
    reservePct: 20,
    reserveAmount: Math.round((Math.max(0, financial.netProfit) * 20) / 100),
    executorPct: 50,
    executorAmount: Math.max(
      0,
      Math.max(0, financial.netProfit) -
        Math.round((Math.max(0, financial.netProfit) * 30) / 100) -
        Math.round((Math.max(0, financial.netProfit) * 20) / 100)
    ),
  };

  const grossMargin =
    financial.revenue > 0 ? `${Math.round((financial.grossProfit / financial.revenue) * 1000) / 10}%` : "0%";
  const netMargin =
    financial.revenue > 0 ? `${Math.round((financial.netProfit / financial.revenue) * 1000) / 10}%` : "0%";

  const kindLabel =
    data.period.reportKind === "harian"
      ? "Harian"
      : data.period.reportKind === "mingguan"
        ? "Mingguan"
        : "Bulanan";

  const savings = data.savingsSummary ?? {
    periodSavings: 0,
    monthToDateSavings: 0,
    cumulativeSavings: data.cashPositions?.savings ?? 0,
    savingDaysCount: 0,
  };

  const periodSavingsLabel =
    data.period.reportKind === "harian"
      ? "Tabungan Hari Ini"
      : data.period.reportKind === "mingguan"
        ? "Tabungan Pekan Ini"
        : "Tabungan Bulan Ini";

  const periodSavingsSubtext =
    data.period.reportKind === "bulanan"
      ? `${savings.savingDaysCount} hari menabung di periode ini`
      : `Akumulasi bulan ini: ${formatCurrency(savings.monthToDateSavings)}`;

  // Ringkas data mitra (penitip & investor) per kategori agar nama tidak ditulis semua
  const partnerSummaryRows = (() => {
    const groups = new Map<
      string,
      { label: string; count: number; totalLiability: number }
    >();
    for (const s of supplierDebts) {
      const key =
        s.partnerType === "titipan_bagihasil"
          ? "titipan_bagihasil"
          : s.partnerType === "sales_harian"
            ? "sales_harian"
            : "investor_uang";
      const label =
        key === "titipan_bagihasil"
          ? "Mitra Titipan Bagi Hasil"
          : key === "sales_harian"
            ? "Mitra Sales Harian"
            : "Pemodal / Investor Uang";
      const current = groups.get(key) ?? { label, count: 0, totalLiability: 0 };
      current.count += 1;
      current.totalLiability += s.liabilityAmount || 0;
      groups.set(key, current);
    }
    return Array.from(groups.values());
  })();

  const totalPayoutAmount = (data.payouts ?? []).reduce((sum, p) => sum + (p.amount || 0), 0);
  const debtorChunks = chunkArray(debtors, 16, 24);
  const expenseItemChunks = chunkArray(data.expenseItems ?? [], 16, 24);

  return (
    <Document title={`Laporan Keuangan & Kinerja ${kindLabel} ${data.period.label} - ${data.identity.storeName}`}>
      <Page size="A4" style={styles.page}>
        {/* HEADER */}
        <View style={styles.header}>
          <View style={styles.eyebrowRow}>
            <Text style={styles.eyebrow}>TokoMu • Dokumen Resmi Laporan Keuangan &amp; Laba Rugi Operasional</Text>
            <Text style={styles.printDate}>Dicetak: {formatDate(data.generatedAt)}</Text>
          </View>
          <Text style={styles.title}>Laporan Keuangan &amp; Laba / Rugi {kindLabel}</Text>
          <Text style={styles.storeName}>{data.identity.storeName}</Text>
          <Text style={styles.subtitle}>
            Periode: {data.period.label} ({formatDate(data.period.start)} s.d. {formatDate(data.period.end)})
          </Text>
          <Text style={styles.subtitleMeta}>
            {[data.identity.storeTagline, data.identity.storeAddress, data.identity.city].filter(Boolean).join(" • ")}
          </Text>
        </View>

        {/* 1. RINGKASAN FINANSIAL UTAMA (6 KARTU: 4 KEUANGAN + 2 TABUNGAN) */}
        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>1. Ringkasan Finansial Arus Usaha &amp; Tabungan</Text>
          <View style={styles.summaryGrid}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Total Omzet Penjualan</Text>
              <Text style={styles.summaryValue}>{formatCurrency(financial.revenue)}</Text>
              <Text style={styles.summarySubtext}>{financial.transactionCount} transaksi (Rata-rata: {formatCurrency(financial.averageTicket)})</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Laba Kotor Toko</Text>
              <Text style={styles.summaryValue}>{formatCurrency(financial.grossProfit)}</Text>
              <Text style={styles.summarySubtext}>Margin: {grossMargin} (HPP {formatCurrency(financial.cogs)})</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Beban Operasional Murni</Text>
              <Text style={styles.summaryValue}>{formatCurrency(financial.expenseTotal)}</Text>
              <Text style={styles.summarySubtext}>
                Kulakan: {formatCurrency(opBreakdown.kulakanTotal ?? 0)} • Titipan: {formatCurrency(opBreakdown.titipanTotal ?? 0)}
              </Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Laba Bersih Usaha</Text>
              <Text style={styles.summaryValueHighlight}>{formatCurrency(financial.netProfit)}</Text>
              <Text style={styles.summarySubtext}>Margin Laba Bersih: {netMargin}</Text>
            </View>
            <View style={styles.summaryCardSavings}>
              <Text style={[styles.summaryLabel, { color: "#1e40af" }]}>{periodSavingsLabel}</Text>
              <Text style={styles.summaryValueBlue}>{formatCurrency(savings.periodSavings)}</Text>
              <Text style={styles.summarySubtext}>{periodSavingsSubtext}</Text>
            </View>
            <View style={styles.summaryCardSavings}>
              <Text style={[styles.summaryLabel, { color: "#1e40af" }]}>Total Tabungan Keseluruhan</Text>
              <Text style={styles.summaryValueBlue}>{formatCurrency(savings.cumulativeSavings)}</Text>
              <Text style={styles.summarySubtext}>Akumulasi saldo tabungan toko</Text>
            </View>
          </View>
        </View>

        {/* 2. REKAPITULASI LABA / RUGI & OPERASIONAL PERIODE INI */}
        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>2. Rekapitulasi Laba / Rugi &amp; Operasional Periode Ini</Text>
          
          <View style={styles.twoColContainer}>
            {/* Kolom Kiri: Sisi Pendapatan Usaha */}
            <View style={styles.colHalf}>
              <View style={styles.table}>
                <View style={[styles.tableHeader, { backgroundColor: "#ecfdf5" }]}>
                  <Text style={[styles.cell, styles.headCell, col("65%"), { color: "#065f46" }]}>A. Komponen Pendapatan Usaha</Text>
                  <Text style={[styles.cell, styles.headCell, styles.lastCell, styles.right, col("35%"), { color: "#065f46" }]}>Nominal</Text>
                </View>
                <FinancialRow label="1. Penjualan Tunai (Cash)" value={opBreakdown.cashSales} />
                <FinancialRow label="2. Penjualan Nontunai (QRIS/Transfer)" value={opBreakdown.nonCashSales} />
                <FinancialRow label="3. Penjualan Kasbon (Piutang Baru)" value={opBreakdown.kasbonSales} />
                <View style={[styles.tableRowHighlight, { backgroundColor: "#d1fae5", borderTopWidth: 1.5, borderTopColor: "#059669" }]}>
                  <Text style={[styles.cell, styles.boldCell, col("65%"), { color: "#065f46" }]}>Total Omzet Penjualan</Text>
                  <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("35%"), { color: "#065f46" }]}>
                    {formatCurrency(financial.revenue)}
                  </Text>
                </View>
                <FinancialRow label="4. HPP (Modal Pokok Terjual)" value={financial.cogs} />
                <View style={[styles.tableRowHighlight, { backgroundColor: "#ecfdf5", borderTopWidth: 1, borderTopColor: "#a7f3d0" }]}>
                  <Text style={[styles.cell, styles.boldCell, col("65%"), { color: "#065f46" }]}>Laba Kotor Usaha</Text>
                  <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("35%"), { color: "#065f46" }]}>
                    {formatCurrency(financial.grossProfit)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Kolom Kanan: Sisi Beban & Alokasi Laba Bersih */}
            <View style={styles.colHalf}>
              <View style={styles.table}>
                <View style={[styles.tableHeader, { backgroundColor: "#fff1f2" }]}>
                  <Text style={[styles.cell, styles.headCell, col("65%"), { color: "#9f1239" }]}>B. Beban &amp; Biaya Operasional</Text>
                  <Text style={[styles.cell, styles.headCell, styles.lastCell, styles.right, col("35%"), { color: "#9f1239" }]}>Nominal</Text>
                </View>
                <FinancialRow label="1. Beban Operasional &amp; ATK" value={financial.expenseTotal} />
                <FinancialRow label="2. Bagi Hasil Pemodal / Investor" value={financial.profitDistribution} />
                <View style={[styles.tableRowHighlight, { backgroundColor: "#ffe4e6", borderTopWidth: 1.5, borderTopColor: "#e11d48" }]}>
                  <Text style={[styles.cell, styles.boldCell, col("65%"), { color: "#9f1239" }]}>Total Beban Usaha</Text>
                  <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("35%"), { color: "#9f1239" }]}>
                    {formatCurrency(financial.expenseTotal + financial.profitDistribution)}
                  </Text>
                </View>
                {opBreakdown.isSurplus && opBreakdown.netProfit > 0 ? (
                  <>
                    <FinancialRow label={`• Hak PCM (${opBreakdown.pcmPct ?? 30}%)`} value={opBreakdown.pcmAmount ?? 0} />
                    <FinancialRow label={`• Kas Cadangan Toko (${opBreakdown.reservePct ?? 20}%)`} value={opBreakdown.reserveAmount ?? 0} />
                    <FinancialRow label={`• Toko / Pengelola (${opBreakdown.executorPct ?? 50}%)`} value={opBreakdown.executorAmount ?? 0} />
                  </>
                ) : (
                  <FinancialRow label="• Alokasi Hasil" value="Tidak ada pembagian saat defisit" />
                )}
                <FinancialRow label="Info Kulakan Stok (Non-Beban)" value={opBreakdown.kulakanTotal ?? 0} />
                <FinancialRow label="Info Setor Titipan (Non-Beban)" value={opBreakdown.titipanTotal ?? 0} />
              </View>
            </View>
          </View>

          {/* Callout Hasil Laba / Rugi Bersih Periode Tersebut */}
          <View style={[styles.calloutBox, opBreakdown.isSurplus ? styles.calloutSurplus : styles.calloutDeficit, { marginTop: 6 }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View>
                <Text style={[styles.calloutTitle, { color: opBreakdown.isSurplus ? "#065f46" : "#9f1239" }]}>
                  Hasil Pembukuan: {opBreakdown.isSurplus ? "Surplus Laba Bersih Usaha" : "Defisit Operasional"} Periode {data.period.label}
                </Text>
                <Text style={styles.calloutFormula}>
                  Rumus: Laba Kotor ({formatCurrency(financial.grossProfit)}) - Beban Operasional ({formatCurrency(financial.expenseTotal)}) = Laba Bersih ({formatCurrency(financial.netProfit)})
                </Text>
              </View>
              <Text style={[styles.calloutAmount, { color: opBreakdown.isSurplus ? "#059669" : "#e11d48" }]}>
                {formatCurrency(financial.netProfit)}
              </Text>
            </View>
          </View>
        </View>

        {/* 3. RINCIAN PIUTANG TOKO (Daftar Kasbon Pelanggan - Chunked agar header & judul selalu utuh per halaman) */}
        {debtorChunks.map((chunk, chunkIdx) => {
          const offset = chunkIdx === 0 ? 0 : 16 + (chunkIdx - 1) * 24;
          const isLastChunk = chunkIdx === debtorChunks.length - 1;
          return (
            <View key={`debtors-${chunkIdx}`} style={styles.section} wrap={false}>
              <Text style={styles.sectionTitle}>
                3. Rincian Piutang Toko (Daftar Kasbon Pelanggan Belum Lunas)
                {chunkIdx > 0 ? ` — Lanjutan (${chunkIdx + 1}/${debtorChunks.length})` : ""}
              </Text>
              <View style={styles.table}>
                <View style={styles.tableHeader}>
                  <Text style={[styles.cell, styles.headCell, col("10%"), styles.center]}>No</Text>
                  <Text style={[styles.cell, styles.headCell, col("55%")]}>Nama Pelanggan (Peminjam)</Text>
                  <Text style={[styles.cell, styles.headCell, styles.lastCell, styles.right, col("35%")]}>Sisa Tagihan Piutang</Text>
                </View>
                {chunk.map((d, idx) => (
                  <View key={offset + idx} style={(offset + idx) % 2 === 0 ? styles.tableRow : styles.tableRowAlt} wrap={false}>
                    <Text style={[styles.cell, col("10%"), styles.center]}>{offset + idx + 1}</Text>
                    <Text style={[styles.cell, col("55%")]}>{d.borrowerName}</Text>
                    <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("35%")]}>
                      {formatCurrency(d.remainingAmount)}
                    </Text>
                  </View>
                ))}
                {isLastChunk ? (
                  <View style={styles.tableRowHighlight} wrap={false}>
                    <Text style={[styles.cell, styles.boldCell, col("65%")]}>Total Akumulasi Piutang Toko</Text>
                    <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("35%")]}>
                      {formatCurrency(debtors.reduce((sum, d) => sum + d.remainingAmount, 0))}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}

        {/* 4. RINCIAN CEK STOK BARANG DAGANGAN */}
        {stockCategories.length > 0 ? (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle}>4. Rincian Cek Stok Barang Dagangan (Nilai HPP per Bagian Rak)</Text>
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.cell, styles.headCell, col("10%"), styles.center]}>No</Text>
                <Text style={[styles.cell, styles.headCell, col("45%")]}>Kategori / Bagian Rak</Text>
                <Text style={[styles.cell, styles.headCell, col("20%"), styles.right]}>Jumlah Produk</Text>
                <Text style={[styles.cell, styles.headCell, styles.lastCell, styles.right, col("25%")]}>Nilai Beli (HPP)</Text>
              </View>
              {stockCategories.map((cat, idx) => (
                <View key={idx} style={idx % 2 === 0 ? styles.tableRow : styles.tableRowAlt} wrap={false}>
                  <Text style={[styles.cell, col("10%"), styles.center]}>{idx + 1}</Text>
                  <Text style={[styles.cell, col("45%")]}>{cat.category}</Text>
                  <Text style={[styles.cell, col("20%"), styles.right]}>{cat.productCount} SKU ({cat.unitCount} unit)</Text>
                  <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("25%")]}>
                    {formatCurrency(cat.categoryValue)}
                  </Text>
                </View>
              ))}
              <View style={styles.tableRowHighlight} wrap={false}>
                <Text style={[styles.cell, styles.boldCell, col("75%")]}>Total Nilai Beli Stok Barang (HPP)</Text>
                <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("25%")]}>
                  {formatCurrency(stockCategories.reduce((sum, c) => sum + c.categoryValue, 0))}
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* 5. RINGKASAN KEMITRAAN, TITIPAN & INVESTOR (Dirangkum per kategori agar nama tidak ditulis semua) */}
        {partnerSummaryRows.length > 0 ? (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle}>5. Ringkasan Kemitraan, Titipan Konsinyasi &amp; Modal Investor</Text>
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.cell, styles.headCell, col("10%"), styles.center]}>No</Text>
                <Text style={[styles.cell, styles.headCell, col("45%")]}>Kategori Kemitraan</Text>
                <Text style={[styles.cell, styles.headCell, col("20%"), styles.right]}>Jumlah Mitra</Text>
                <Text style={[styles.cell, styles.headCell, styles.lastCell, styles.right, col("25%")]}>Kewajiban Belum Setor</Text>
              </View>
              {partnerSummaryRows.map((row, idx) => (
                <View key={row.label} style={idx % 2 === 0 ? styles.tableRow : styles.tableRowAlt} wrap={false}>
                  <Text style={[styles.cell, col("10%"), styles.center]}>{idx + 1}</Text>
                  <Text style={[styles.cell, col("45%")]}>{row.label}</Text>
                  <Text style={[styles.cell, col("20%"), styles.right]}>{row.count} mitra aktif</Text>
                  <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("25%")]}>
                    {formatCurrency(row.totalLiability)}
                  </Text>
                </View>
              ))}
              <View style={styles.tableRowHighlight} wrap={false}>
                <Text style={[styles.cell, styles.boldCell, col("55%")]}>Total Keseluruhan Mitra Aktif</Text>
                <Text style={[styles.cell, styles.boldCell, styles.right, col("20%")]}>
                  {partnerSummaryRows.reduce((sum, r) => sum + r.count, 0)} mitra
                </Text>
                <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("25%")]}>
                  {formatCurrency(partnerSummaryRows.reduce((sum, r) => sum + r.totalLiability, 0))}
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* 6. METRIK ARUS TRANSAKSI PENJUALAN */}
        {data.salesChannels && data.salesChannels.length > 0 ? (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle}>6. Distribusi Metode Pembayaran Penjualan</Text>
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.cell, styles.headCell, col("45%")]}>Metode Pembayaran</Text>
                <Text style={[styles.cell, styles.headCell, styles.right, col("25%")]}>Jumlah Transaksi</Text>
                <Text style={[styles.cell, styles.headCell, styles.lastCell, styles.right, col("30%")]}>Total Nominal</Text>
              </View>
              {data.salesChannels.map((item, idx) => (
                <View key={idx} style={idx % 2 === 0 ? styles.tableRow : styles.tableRowAlt} wrap={false}>
                  <Text style={[styles.cell, col("45%")]}>{item.method}</Text>
                  <Text style={[styles.cell, styles.right, col("25%")]}>{item.count} transaksi</Text>
                  <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("30%")]}>{formatCurrency(item.total)}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* 7. DETAIL BEBAN PENGELUARAN & ARUS KAS KELUAR (Chunked agar judul & header tabel selalu utuh di tiap halaman) */}
        {expenseItemChunks.length > 0 ? (
          expenseItemChunks.map((chunk, chunkIdx) => {
            const offset = chunkIdx === 0 ? 0 : 16 + (chunkIdx - 1) * 24;
            const isLastChunk = chunkIdx === expenseItemChunks.length - 1;
            return (
              <View key={`exp-chunk-${chunkIdx}`} style={styles.section} wrap={false}>
                <Text style={styles.sectionTitle}>
                  7. Rincian Detail Pengeluaran &amp; Arus Kas Keluar
                  {chunkIdx > 0 ? ` — Lanjutan (${chunkIdx + 1}/${expenseItemChunks.length})` : ""}
                </Text>
                <View style={styles.table}>
                  <View style={styles.tableHeader}>
                    <Text style={[styles.cell, styles.headCell, col("8%"), styles.center]}>No</Text>
                    <Text style={[styles.cell, styles.headCell, col("16%")]}>Tanggal</Text>
                    <Text style={[styles.cell, styles.headCell, col("38%")]}>Keterangan / Keperluan</Text>
                    <Text style={[styles.cell, styles.headCell, col("22%")]}>Klasifikasi</Text>
                    <Text style={[styles.cell, styles.headCell, styles.lastCell, styles.right, col("16%")]}>Nominal</Text>
                  </View>
                  {chunk.map((item, idx) => (
                    <View key={item.id || offset + idx} style={(offset + idx) % 2 === 0 ? styles.tableRow : styles.tableRowAlt} wrap={false}>
                      <Text style={[styles.cell, col("8%"), styles.center]}>{offset + idx + 1}</Text>
                      <Text style={[styles.cell, col("16%")]}>{formatDate(item.createdAt)}</Text>
                      <Text style={[styles.cell, col("38%")]}>{item.title}</Text>
                      <Text style={[styles.cell, col("22%")]}>{formatExpenseTypeLabel(item.expenseType || item.category)}</Text>
                      <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("16%")]}>
                        {formatCurrency(item.amount)}
                      </Text>
                    </View>
                  ))}
                  {isLastChunk ? (
                    <>
                      <View style={styles.tableRowHighlight} wrap={false}>
                        <Text style={[styles.cell, styles.boldCell, col("84%")]}>Total Beban Operasional (Pengurang Laba Usaha)</Text>
                        <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("16%")]}>
                          {formatCurrency(financial.expenseTotal)}
                        </Text>
                      </View>
                      {(opBreakdown.kulakanTotal ?? 0) > 0 || (opBreakdown.titipanTotal ?? 0) > 0 ? (
                        <View style={styles.tableRow} wrap={false}>
                          <Text style={[styles.cell, col("84%"), { color: "#475569" }]}>
                            Info Non-Beban: Kulakan Stok ({formatCurrency(opBreakdown.kulakanTotal ?? 0)}) + Setor Barang Titipan ({formatCurrency(opBreakdown.titipanTotal ?? 0)})
                          </Text>
                          <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("16%"), { color: "#475569" }]}>
                            {formatCurrency((opBreakdown.kulakanTotal ?? 0) + (opBreakdown.titipanTotal ?? 0))}
                          </Text>
                        </View>
                      ) : null}
                    </>
                  ) : null}
                </View>
              </View>
            );
          })
        ) : (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle}>7. Rincian Detail Pengeluaran &amp; Arus Kas Keluar</Text>
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.cell, styles.headCell, col("8%"), styles.center]}>No</Text>
                <Text style={[styles.cell, styles.headCell, col("16%")]}>Tanggal</Text>
                <Text style={[styles.cell, styles.headCell, col("38%")]}>Keterangan / Keperluan</Text>
                <Text style={[styles.cell, styles.headCell, col("22%")]}>Klasifikasi</Text>
                <Text style={[styles.cell, styles.headCell, styles.lastCell, styles.right, col("16%")]}>Nominal</Text>
              </View>
              {data.expenseCategories.length > 0 ? (
                data.expenseCategories.map((item, idx) => (
                  <View key={item.category} style={idx % 2 === 0 ? styles.tableRow : styles.tableRowAlt} wrap={false}>
                    <Text style={[styles.cell, col("8%"), styles.center]}>{idx + 1}</Text>
                    <Text style={[styles.cell, col("16%")]}>-</Text>
                    <Text style={[styles.cell, col("38%")]}>{item.category}</Text>
                    <Text style={[styles.cell, col("22%")]}>{formatExpenseTypeLabel(item.expenseType || item.category)}</Text>
                    <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("16%")]}>
                      {formatCurrency(item.amount)}
                    </Text>
                  </View>
                ))
              ) : (
                <EmptyRow text="Tidak ada catatan pengeluaran pada periode ini." />
              )}
              <View style={styles.tableRowHighlight} wrap={false}>
                <Text style={[styles.cell, styles.boldCell, col("84%")]}>Total Beban Operasional (Pengurang Laba Usaha)</Text>
                <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("16%")]}>
                  {formatCurrency(financial.expenseTotal)}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* 8. KINERJA PRODUK TERLARIS */}
        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>8. Kinerja Produk Terlaris (Top Selling)</Text>
          <View style={styles.table}>
            <View style={styles.tableHeader}>
              <Text style={[styles.cell, styles.headCell, col("50%")]}>Nama Produk</Text>
              <Text style={[styles.cell, styles.headCell, styles.right, col("20%")]}>Unit Terjual</Text>
              <Text style={[styles.cell, styles.headCell, styles.lastCell, styles.right, col("30%")]}>Total Omzet</Text>
            </View>
            {data.topProducts.length > 0 ? (
              data.topProducts.map((product, idx) => (
                <View key={product.productId} style={idx % 2 === 0 ? styles.tableRow : styles.tableRowAlt} wrap={false}>
                  <Text style={[styles.cell, col("50%")]}>{product.name}</Text>
                  <Text style={[styles.cell, styles.right, col("20%")]}>{product.sold}</Text>
                  <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("30%")]}>
                    {formatCurrency(product.revenue)}
                  </Text>
                </View>
              ))
            ) : (
              <EmptyRow text="Belum ada data penjualan produk pada periode ini." />
            )}
          </View>
        </View>

        {/* 9. RINGKASAN PEMBAGIAN HASIL INVESTOR (Dirangkum agar nama-nama investor tidak ditulis semua) */}
        {data.payouts && data.payouts.length > 0 ? (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle}>9. Ringkasan Pembagian Hasil Pemodal / Investor</Text>
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.cell, styles.headCell, col("45%")]}>Ringkasan Distribusi</Text>
                <Text style={[styles.cell, styles.headCell, styles.right, col("25%")]}>Jumlah Penerima</Text>
                <Text style={[styles.cell, styles.headCell, styles.lastCell, styles.right, col("30%")]}>Total Bagi Hasil</Text>
              </View>
              <View style={styles.tableRowHighlight} wrap={false}>
                <Text style={[styles.cell, styles.boldCell, col("45%")]}>
                  Total Alokasi / Pembagian Hasil Pemodal &amp; Mitra
                </Text>
                <Text style={[styles.cell, styles.right, col("25%")]}>
                  {data.payouts.length} pemodal / mitra
                </Text>
                <Text style={[styles.cell, styles.lastCell, styles.right, styles.boldCell, col("30%")]}>
                  {formatCurrency(totalPayoutAmount)}
                </Text>
              </View>
              <View style={styles.tableRow} wrap={false}>
                <Text style={[styles.cell, styles.lastCell, col("100%"), { color: "#64748b", fontStyle: "italic" }]}>
                  * Rincian individual per nama pemodal dan penitip bersifat internal dan dapat dilihat langsung pada menu Investor &amp; Bagi Hasil di aplikasi TokoMu.
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* 10. CATATAN PENGELOLA */}
        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>10. Catatan &amp; Analisis Pengelola Toko</Text>
          {data.ownerNotes.length > 0 ? (
            data.ownerNotes.map((note, index) => (
              <View key={`${note}-${index}`} style={styles.noteBox} wrap={false}>
                <Text>• {note}</Text>
              </View>
            ))
          ) : (
            <View style={styles.noteBox} wrap={false}>
              <Text>Tidak ada catatan tambahan untuk periode ini.</Text>
            </View>
          )}
        </View>

        {/* 11. EVALUASI MANDIRI & REKOMENDASI STRATEGI PROFIT TOKO */}
        {data.recommendations && data.recommendations.length > 0 ? (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle}>11. Rekomendasi Evaluasi Produk &amp; Peningkatan Omzet Toko</Text>
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.cell, styles.headCell, col("8%"), styles.center]}>No</Text>
                <Text style={[styles.cell, styles.headCell, col("14%"), styles.center]}>Prioritas</Text>
                <Text style={[styles.cell, styles.headCell, col("78%"), styles.lastCell]}>Evaluasi &amp; Tindakan yang Disarankan</Text>
              </View>
              {data.recommendations.map((rec, index) => {
                const priorityLabel =
                  rec.priority === "tinggi" ? "PRIORITAS" : rec.priority === "sedang" ? "TINDAK LANJUT" : "INFO";
                const priorityColor =
                  rec.priority === "tinggi" ? "#b91c1c" : rec.priority === "sedang" ? "#b45309" : "#047857";
                return (
                  <View key={`${rec.category}-${index}`} style={index % 2 === 0 ? styles.tableRow : styles.tableRowAlt} wrap={false}>
                    <Text style={[styles.cell, col("8%"), styles.center]}>{index + 1}</Text>
                    <Text style={[styles.cell, col("14%"), styles.center, styles.boldCell, { color: priorityColor }]}>
                      {priorityLabel}
                    </Text>
                    <View style={[styles.cell, styles.lastCell, col("78%")]}>
                      <Text style={styles.boldCell}>{rec.title}</Text>
                      <Text style={{ color: "#475569", marginTop: 1 }}>{rec.detail}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* LEMBAR PENGESAHAN */}
        <View style={styles.signatureSection} wrap={false}>
          <View style={styles.signatureBox}>
            <Text style={styles.signatureRole}>Dibuat Oleh (Kasir / Petugas):</Text>
            <View style={styles.signatureLine} />
            <Text style={styles.signatureName}>Tanggal: ___________________</Text>
          </View>
          <View style={styles.signatureBox}>
            <Text style={styles.signatureRole}>Disetujui Oleh (Pimpinan / Pengelola):</Text>
            <View style={styles.signatureLine} />
            <Text style={styles.signatureName}>Tanggal: ___________________</Text>
          </View>
        </View>

        {/* FOOTER */}
        <View style={styles.footer} fixed>
          <Text>{data.identity.storeName} • Dokumen Laporan Resmi TokoMu</Text>
          <Text render={({ pageNumber, totalPages }) => `Halaman ${pageNumber} dari ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
