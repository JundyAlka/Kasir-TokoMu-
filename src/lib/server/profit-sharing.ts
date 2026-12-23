import { and, eq } from "drizzle-orm";
import { db, pool } from "@/db/client";
import { notFoundError } from "@/lib/server/route-error";
import { expenses, investorPayouts } from "@/db/schema";
import { getJakartaMonthRange } from "@/lib/server/timezone";
import { getOpenSession } from "@/lib/server/shift-service";

export type AkadType =
  | "murabahah_bil_wakalah"
  | "mudharabah"
  | "musyarakah"
  | "barang_titip_jual"
  | "sales_titipan"
  | "pinjaman_qardh";

export type PeriodProfit = {
  revenue: number;
  cogs: number;
  grossProfit: number;
  expenses: number;
  expenseTotal: number;
  baseProfit: number;
  netProfit: number;
  transactionCount: number;
  averageTicket: number;
  profitDistribution: number;
  kulakanTotal?: number;
  titipanTotal?: number;
};

export type PayoutPreview = {
  investmentId: string;
  investorId: string;
  investorName: string;
  akadType: AkadType;
  type: LegacyInvestmentType;
  baseAmount: number;
  baseProfit: number;
  ratePct: number;
  sharePct: number;
  shareMode: "percentage" | "per_unit_amount";
  perUnitAmount?: number;
  amount: number;
  note: string;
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

export type PayoutCalculation = PeriodProfit & {
  periodStart: string;
  periodEnd: string;
  totalInvestorPayout: number;
  totalConsignorPayout: number;
  totalConsignmentRevenue: number;
  totalConsignmentStoreProfit: number;
  remaining: number;
  distributableNetProfit: number;
  pcmShare: number;
  reserveShare: number;
  storeShare: number;
  profitSharePcmPct: number;
  profitShareReservePct: number;
  payouts: PayoutPreview[];
};

type LegacyInvestmentType = "uang" | "barang_titip_jual";

type InvestmentRow = {
  id: string;
  investorId: string;
  investorName: string;
  type: LegacyInvestmentType;
  akadType: AkadType | null;
  amount: number | null;
  monthlyReturnRatePct: number | null;
  profitSharePct: number | null;
  productId: string | null;
  productName: string | null;
  currentStock: number | null;
  sellPrice: number | null;
  unitCount: number | null;
  unitCost: number | null;
  profitSharePerUnitPct: number | null;
  profitSharePerUnitAmount: number | null;
  startDate: string;
  endDate: string | null;
};

function createId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

function nowIso() {
  return new Date().toISOString();
}

function roundCurrency(value: number) {
  return Math.round(value);
}

function laterIso(left: string, right: string) {
  return new Date(left) >= new Date(right) ? left : right;
}

function earlierIso(left: string, right: string) {
  return new Date(left) <= new Date(right) ? left : right;
}

function resolveAkadType(investment: InvestmentRow): AkadType {
  if (investment.type === "barang_titip_jual") {
    if (investment.akadType === "sales_titipan") {
      return "sales_titipan";
    }
    return "barang_titip_jual";
  }

  if (investment.akadType) {
    return investment.akadType;
  }

  return "murabahah_bil_wakalah";
}

function parsePeriod(
  yearOrStart: number | string,
  monthOrEnd: number | string
): { start: string; end: string } {
  if (typeof yearOrStart === "number" && typeof monthOrEnd === "number") {
    return getJakartaMonthRange(yearOrStart, monthOrEnd);
  }

  if (typeof yearOrStart === "string" && typeof monthOrEnd === "string") {
    return { start: yearOrStart, end: monthOrEnd };
  }

  throw new Error("Periode payout tidak valid.");
}

export async function calculatePeriodProfit(
  workspaceOwnerId: string,
  start: string,
  end: string
): Promise<PeriodProfit> {
  const result = await pool.query<{
    revenue: number;
    cogs: number;
    expenses: number;
    kulakanTotal: number;
    titipanTotal: number;
    transactionCount: number;
    profitDistribution: number;
    totalSalary: number;
  }>(
    `
      with tx as (
        select
          coalesce(sum(total), 0)::int as revenue,
          count(*)::int as transaction_count
        from transactions
        where user_id = $1
          and coalesce(occurred_at, created_at) >= $2::timestamptz
          and coalesce(occurred_at, created_at) < $3::timestamptz
      ),
      item_cost as (
        select coalesce(sum(ti.quantity * ti.cost_price), 0)::int as cogs
        from transaction_items ti
        join transactions t on t.id = ti.transaction_id
        where t.user_id = $1
          and coalesce(t.occurred_at, t.created_at) >= $2::timestamptz
          and coalesce(t.occurred_at, t.created_at) < $3::timestamptz
      ),
      exp as (
        select
          coalesce(sum(case when is_cash_movement = false and expense_type in ('operasional', 'gaji_sosial') then amount else 0 end), 0)::int as expenses,
          coalesce(sum(case when expense_type = 'sales_toko' then amount else 0 end), 0)::int as "kulakanTotal",
          coalesce(sum(case when expense_type = 'sales_titipan' then amount else 0 end), 0)::int as "titipanTotal",
          coalesce(sum(case when expense_type = 'bagi_hasil_investor' then amount else 0 end), 0)::int as "profitDistribution"
        from expenses
        where user_id = $1
          and created_at >= $2::timestamptz
          and created_at < $3::timestamptz
      ),
      salaries as (
        select coalesce(sum(monthly_salary), 0)::int as total_salary
        from user_roles
        where workspace_owner_id = $1
          and is_active = 1
      )
      select
        tx.revenue,
        item_cost.cogs,
        exp.expenses,
        exp."kulakanTotal",
        exp."titipanTotal",
        exp."profitDistribution",
        salaries.total_salary as "totalSalary",
        tx.transaction_count as "transactionCount"
      from tx, item_cost, exp, salaries
    `,
    [workspaceOwnerId, start, end]
  );

  const row = result.rows[0] ?? {
    revenue: 0,
    cogs: 0,
    expenses: 0,
    kulakanTotal: 0,
    titipanTotal: 0,
    profitDistribution: 0,
    totalSalary: 0,
    transactionCount: 0,
  };
  const grossProfit = row.revenue - row.cogs;
  // Beban total adalah beban operasional & upah murni ditambah gaji tetap karyawan;
  // kulakan stok (sales_toko) dan setor barang titipan (sales_titipan) dipisahkan sebagai arus kas non-beban.
  const expenseTotal = row.expenses + Number(row.totalSalary || 0);
  const baseProfit = grossProfit - expenseTotal;

  return {
    revenue: row.revenue,
    cogs: row.cogs,
    grossProfit,
    expenses: row.expenses,
    expenseTotal,
    baseProfit,
    netProfit: baseProfit,
    transactionCount: row.transactionCount,
    averageTicket: row.transactionCount > 0 ? row.revenue / row.transactionCount : 0,
    profitDistribution: row.profitDistribution,
    kulakanTotal: row.kulakanTotal,
    titipanTotal: row.titipanTotal,
  };
}

async function calculateConsignmentBaseAmount(
  workspaceOwnerId: string,
  investment: InvestmentRow,
  periodStart: string,
  periodEnd: string
): Promise<{ baseAmount: number; salesRevenue: number; quantitySold: number }> {
  if (!investment.productId || !investment.unitCost) {
    return Promise.resolve({ baseAmount: 0, salesRevenue: 0, quantitySold: 0 });
  }

  const activeStart = laterIso(periodStart, investment.startDate);
  const activeEnd = investment.endDate ? earlierIso(periodEnd, investment.endDate) : periodEnd;

  if (new Date(activeStart) >= new Date(activeEnd)) {
    return Promise.resolve({ baseAmount: 0, salesRevenue: 0, quantitySold: 0 });
  }

  const result = await pool.query<{ baseAmount: number; salesRevenue: number; quantitySold: number }>(
    `
      select 
        coalesce(sum(ti.quantity * (ti.unit_price - $4::int)), 0)::int as "baseAmount",
        coalesce(sum(ti.quantity * ti.unit_price), 0)::int as "salesRevenue",
        coalesce(sum(ti.quantity), 0)::int as "quantitySold"
      from transaction_items ti
      join transactions t on t.id = ti.transaction_id
      where t.user_id = $1
        and ti.product_id = $2
        and coalesce(t.occurred_at, t.created_at) >= $3::timestamptz
        and coalesce(t.occurred_at, t.created_at) < $5::timestamptz
    `,
    [workspaceOwnerId, investment.productId, activeStart, investment.unitCost, activeEnd]
  );

  return {
    baseAmount: Math.max(result.rows[0]?.baseAmount ?? 0, 0),
    salesRevenue: Math.max(result.rows[0]?.salesRevenue ?? 0, 0),
    quantitySold: Math.max(result.rows[0]?.quantitySold ?? 0, 0),
  };
}

function calculatePayoutForInvestment(
  investment: InvestmentRow,
  akadType: AkadType,
  periodBaseProfit: number,
  consignmentBaseAmount: number,
  quantitySold?: number,
  salesRevenue?: number
): PayoutPreview {
  const legacyType: LegacyInvestmentType =
    akadType === "barang_titip_jual" || akadType === "sales_titipan"
      ? "barang_titip_jual"
      : "uang";

  if (akadType === "murabahah_bil_wakalah") {
    const baseAmount = investment.amount ?? 0;
    const ratePct = investment.monthlyReturnRatePct ?? 2.5;

    return {
      investmentId: investment.id,
      investorId: investment.investorId,
      investorName: investment.investorName,
      akadType,
      type: legacyType,
      baseAmount,
      baseProfit: baseAmount,
      ratePct,
      sharePct: ratePct,
      shareMode: "percentage",
      amount: roundCurrency(baseAmount * (ratePct / 100)),
      note: `Murabahah fixed-rate ${ratePct}% per bulan dari modal.`,
      capitalAmount: baseAmount,
    };
  }

  if (akadType === "mudharabah" || akadType === "musyarakah") {
    const baseAmount = Math.max(periodBaseProfit, 0);
    const ratePct = investment.profitSharePct ?? 0;

    return {
      investmentId: investment.id,
      investorId: investment.investorId,
      investorName: investment.investorName,
      akadType,
      type: legacyType,
      baseAmount,
      baseProfit: baseAmount,
      ratePct,
      sharePct: ratePct,
      shareMode: "percentage",
      amount: roundCurrency(baseAmount * (ratePct / 100)),
      note: `${akadType === "mudharabah" ? "Mudharabah" : "Musyarakah"} ${ratePct}% dari laba bersih periode.`,
      capitalAmount: investment.amount ?? 0,
    };
  }

  if (akadType === "barang_titip_jual" || akadType === "sales_titipan") {
    const soldCount = quantitySold ?? 0;
    const unitCost = investment.unitCost ?? 0;
    const sellPrice = investment.sellPrice ?? unitCost;
    const actualRevenue = salesRevenue && salesRevenue > 0 ? salesRevenue : soldCount * sellPrice;
    const consignorSettlement = soldCount * unitCost;
    const storeMarginProfit = Math.max(0, actualRevenue - consignorSettlement);

    const nominalPerUnit = investment.profitSharePerUnitAmount;
    const isNominal = nominalPerUnit !== null && nominalPerUnit !== undefined && nominalPerUnit > 0;
    const customPct = investment.profitSharePerUnitPct ?? investment.profitSharePct ?? 0;
    const isStandardConsignment = !isNominal && customPct <= 0;

    const ratePct = isNominal
      ? soldCount > 0 && consignmentBaseAmount > 0
        ? (nominalPerUnit / (consignmentBaseAmount / soldCount)) * 100
        : 0
      : customPct;
    const percentagePerUnit = soldCount > 0
      ? roundCurrency((consignmentBaseAmount / soldCount) * (ratePct / 100))
      : 0;
    const perUnit = isStandardConsignment
      ? unitCost
      : isNominal
      ? Math.max(0, Math.round(nominalPerUnit))
      : percentagePerUnit;
    const amount = isStandardConsignment
      ? consignorSettlement
      : soldCount > 0
      ? perUnit * soldCount
      : roundCurrency(consignmentBaseAmount * (ratePct / 100));

    const unitMargin = Math.max(0, sellPrice - unitCost);
    const note = isStandardConsignment
      ? soldCount > 0
        ? `Terjual ${soldCount} pcs • Hak Penitip Rp ${consignorSettlement.toLocaleString("id-ID")} (@Rp ${unitCost.toLocaleString("id-ID")}) • Laba Toko +Rp ${storeMarginProfit.toLocaleString("id-ID")}.`
        : `Titipan ${investment.productName ?? "produk"} (Modal Rp ${unitCost.toLocaleString("id-ID")} • Jual Rp ${sellPrice.toLocaleString("id-ID")} • Margin Toko +Rp ${unitMargin.toLocaleString("id-ID")}/pcs).`
      : soldCount > 0
      ? `Titipan ${investment.productName ?? "produk"} terjual ${soldCount} pcs (Bagi hasil Rp ${perUnit.toLocaleString("id-ID")}/pcs).`
      : `Titipan ${investment.productName ?? "produk"} menggunakan bagi hasil ${isNominal ? `Rp ${perUnit.toLocaleString("id-ID")}/pcs` : `${ratePct}% margin`}.`;

    const currStock = investment.currentStock ?? 0;
    const initialTotal = Math.max(soldCount + currStock, investment.unitCount ?? 0);

    return {
      investmentId: investment.id,
      investorId: investment.investorId,
      investorName: investment.investorName,
      akadType,
      type: legacyType,
      baseAmount: actualRevenue,
      baseProfit: storeMarginProfit,
      ratePct,
      sharePct: ratePct,
      shareMode: isStandardConsignment || isNominal ? "per_unit_amount" : "percentage",
      perUnitAmount: perUnit,
      amount,
      note,
      quantitySold: soldCount,
      productId: investment.productId,
      productName: investment.productName,
      currentStock: currStock,
      unitCost,
      unitPrice: sellPrice,
      initialStock: initialTotal,
      salesRevenue: actualRevenue,
      consignorPayout: consignorSettlement,
      storeProfit: storeMarginProfit,
      isStandardConsignment,
    };
  }

  return {
    investmentId: investment.id,
    investorId: investment.investorId,
    investorName: investment.investorName,
    akadType,
    type: legacyType,
    baseAmount: investment.amount ?? 0,
    baseProfit: investment.amount ?? 0,
    ratePct: 0,
    sharePct: 0,
    shareMode: "percentage",
    amount: 0,
    note: "Pinjaman qardh tidak menghasilkan payout bagi hasil.",
    capitalAmount: investment.amount ?? 0,
  };
}

/**
 * Manual checks:
 * - Murabahah modal Rp2.000.000 @2,5% menghasilkan payout Rp50.000, independen dari laba periode.
 * - Barang titip: 10 unit terjual, margin Rp10.000/unit, share 15% menghasilkan payout Rp15.000.
 */
export async function calculatePayouts(
  workspaceOwnerId: string,
  yearOrStart: number | string,
  monthOrEnd: number | string
): Promise<PayoutCalculation> {
  const { start: periodStart, end: periodEnd } = parsePeriod(yearOrStart, monthOrEnd);
  const [profit, investmentResult] = await Promise.all([
    calculatePeriodProfit(workspaceOwnerId, periodStart, periodEnd),
    pool.query<InvestmentRow>(
      `
        select
          i.id,
          i.investor_id as "investorId",
          inv.name as "investorName",
          i.type,
          i.akad_type as "akadType",
          i.amount,
          i.monthly_return_rate_pct as "monthlyReturnRatePct",
          i.profit_share_pct as "profitSharePct",
          i.product_id as "productId",
          p.name as "productName",
          coalesce(p.stock, 0)::int as "currentStock",
          p.sell_price as "sellPrice",
          i.unit_count as "unitCount",
          coalesce(i.unit_cost, p.buy_price, 0)::int as "unitCost",
          i.profit_share_per_unit_pct as "profitSharePerUnitPct",
          i.profit_share_per_unit_amount as "profitSharePerUnitAmount",
          i.start_date as "startDate",
          i.end_date as "endDate"
        from investments i
        join investors inv
          on inv.id = i.investor_id
          and inv.workspace_owner_id = i.workspace_owner_id
        left join products p on p.id = i.product_id and p.user_id = i.workspace_owner_id
        where i.workspace_owner_id = $1
          and i.is_active = 1
          and inv.is_active = 1
          and i.start_date < $3::timestamptz
          and (i.end_date is null or i.end_date >= $2::timestamptz)
        order by inv.name asc, i.created_at asc
      `,
      [workspaceOwnerId, periodStart, periodEnd]
    ),
  ]);

  const payouts: PayoutPreview[] = [];

  for (const investment of investmentResult.rows) {
    const akadType = resolveAkadType(investment);
    const consignment =
      akadType === "barang_titip_jual" || akadType === "sales_titipan"
        ? await calculateConsignmentBaseAmount(workspaceOwnerId, investment, periodStart, periodEnd)
        : { baseAmount: 0, salesRevenue: 0, quantitySold: 0 };

    payouts.push(
      calculatePayoutForInvestment(
        investment,
        akadType,
        profit.baseProfit,
        consignment.baseAmount,
        consignment.quantitySold,
        consignment.salesRevenue
      )
    );
  }

  // Standard consignment settlement (unitCost * qtySold) is already deducted in COGS,
  // so only deduct money-investor and custom-margin-share payouts from store net profit.
  const totalInvestorPayout = payouts.reduce(
    (sum, payout) => sum + (payout.isStandardConsignment ? 0 : payout.amount),
    0
  );
  const totalConsignorPayout = payouts.reduce(
    (sum, payout) => sum + (payout.consignorPayout ?? 0),
    0
  );
  const totalConsignmentRevenue = payouts.reduce(
    (sum, payout) => sum + (payout.salesRevenue ?? 0),
    0
  );
  const totalConsignmentStoreProfit = payouts.reduce(
    (sum, payout) => sum + (payout.storeProfit ?? 0),
    0
  );
  const remaining = profit.baseProfit - totalInvestorPayout;
  const positiveRemaining = Math.max(remaining, 0);

  // Read profit sharing percentages from store profile
  const profileResult = await pool.query<{ pcmPct: number; reservePct: number }>(
    `SELECT
       coalesce(profit_share_pcm_pct, 30) as "pcmPct",
       coalesce(profit_share_reserve_pct, 0) as "reservePct"
     FROM store_profiles
     WHERE user_id = $1
     LIMIT 1`,
    [workspaceOwnerId]
  );
  const pcmPct = profileResult.rows[0]?.pcmPct ?? 30;
  const reservePct = profileResult.rows[0]?.reservePct ?? 0;

  const pcmShare = roundCurrency(positiveRemaining * (pcmPct / 100));
  const reserveShare = roundCurrency(positiveRemaining * (reservePct / 100));
  const storeShare = positiveRemaining - pcmShare - reserveShare;

  return {
    ...profit,
    periodStart,
    periodEnd,
    totalInvestorPayout,
    totalConsignorPayout,
    totalConsignmentRevenue,
    totalConsignmentStoreProfit,
    remaining,
    distributableNetProfit: Math.max(profit.baseProfit, 0),
    pcmShare,
    reserveShare,
    storeShare,
    profitSharePcmPct: pcmPct,
    profitShareReservePct: reservePct,
    payouts,
  };
}

export async function saveDraftPayouts(
  workspaceOwnerId: string,
  yearOrStart: number | string,
  monthOrEnd: number | string
) {
  const { start: periodStart, end: periodEnd } = parsePeriod(yearOrStart, monthOrEnd);
  const existing = await db
    .select({ id: investorPayouts.id })
    .from(investorPayouts)
    .where(
      and(
        eq(investorPayouts.workspaceOwnerId, workspaceOwnerId),
        eq(investorPayouts.periodStart, periodStart),
        eq(investorPayouts.periodEnd, periodEnd)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    throw new Error("PAYOUTS_ALREADY_EXIST");
  }

  const calculation = await calculatePayouts(workspaceOwnerId, periodStart, periodEnd);
  const timestamp = nowIso();

  if (calculation.payouts.length > 0) {
    await db.insert(investorPayouts).values(
      calculation.payouts.map((payout) => ({
        id: createId("pay"),
        investmentId: payout.investmentId,
        investorId: payout.investorId,
        workspaceOwnerId,
        periodStart,
        periodEnd,
        baseProfit: payout.baseAmount,
        sharePct: payout.ratePct,
        shareMode: payout.shareMode,
        perUnitAmount: payout.perUnitAmount ?? null,
        amount: payout.amount,
        status: "draft",
        paidAt: null,
        note: payout.note,
        createdAt: timestamp,
        updatedAt: timestamp,
      }))
    );
  }

  return calculation;
}

export async function updatePayoutStatus(
  workspaceOwnerId: string,
  payoutId: string,
  status: "disetujui" | "dibayar",
  paidAt?: string | null
) {
  const nextPaidAt =
    status === "dibayar" ? new Date(paidAt ?? Date.now()).toISOString() : null;

  const [existing] = await db
    .select()
    .from(investorPayouts)
    .where(and(eq(investorPayouts.workspaceOwnerId, workspaceOwnerId), eq(investorPayouts.id, payoutId)))
    .limit(1);
  if (!existing) throw notFoundError();

  if (status === "dibayar" && existing.status !== "dibayar") {
    const openShift = await getOpenSession(workspaceOwnerId);
    if (!openShift) throw new Error("Buka shift terlebih dahulu sebelum mencatat pembayaran bagi hasil.");

    return db.transaction(async (tx) => {
      const [payout] = await tx
        .update(investorPayouts)
        .set({ status, paidAt: nextPaidAt, updatedAt: nowIso() })
        .where(and(eq(investorPayouts.workspaceOwnerId, workspaceOwnerId), eq(investorPayouts.id, payoutId)))
        .returning();
      if (!payout) throw notFoundError();
      await tx.insert(expenses).values({
        id: `exp_${crypto.randomUUID().slice(0, 8)}`,
        userId: workspaceOwnerId,
        title: "Distribusi bagi hasil investor",
        amount: payout.amount,
        category: "bagi_hasil_investor",
        expenseType: "bagi_hasil_investor",
        investorId: payout.investorId,
        isCashMovement: true,
        shiftSessionId: openShift.id,
        createdAt: nextPaidAt ?? nowIso(),
      });
      return payout;
    });
  }

  const [payout] = await db
    .update(investorPayouts)
    .set({
      status,
      paidAt: nextPaidAt,
      updatedAt: nowIso(),
    })
    .where(
      and(
        eq(investorPayouts.workspaceOwnerId, workspaceOwnerId),
        eq(investorPayouts.id, payoutId)
      )
    )
    .returning();

  if (!payout) {
    throw notFoundError();
  }

  return payout;
}
