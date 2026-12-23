import { and, desc, eq } from "drizzle-orm";
import { formatInTimeZone } from "date-fns-tz";
import { db, pool } from "@/db/client";
import { notFoundError } from "@/lib/server/route-error";
import {
  investorPayouts,
  investments,
  investors,
  products,
  restockLogs,
  titipanIntakes,
} from "@/db/schema";
import { getJakartaMonthRange, JAKARTA_TIME_ZONE } from "@/lib/server/timezone";
import type { AkadType } from "@/lib/server/profit-sharing";

type InvestmentType = "uang" | "barang_titip_jual";

type InvestorDraft = {
  name?: string;
  whatsapp?: string;
  address?: string;
  notes?: string;
  partnerType?: unknown;
};
type PartnerType = "investor_uang" | "titipan_bagihasil" | "sales_harian";

function parsePartnerType(value: unknown): PartnerType {
  if (value === undefined || value === null || value === "") return "investor_uang";
  if (value === "investor_uang" || value === "titipan_bagihasil" || value === "sales_harian") return value;
  throw new Error("Jenis mitra tidak valid.");
}

type InvestmentDraft = {
  investorId?: string;
  type?: unknown;
  akadType?: unknown;
  amount?: unknown;
  monthlyReturnRatePct?: unknown;
  profitSharePct?: unknown;
  productId?: unknown;
  unitCount?: unknown;
  unitCost?: unknown;
  profitSharePerUnitPct?: unknown;
  profitSharePerUnitAmount?: unknown;
  startDate?: unknown;
  endDate?: unknown;
};

function createId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

function nowIso() {
  return new Date().toISOString();
}

function parseText(value: unknown, field: string, required = false) {
  if (value === undefined || value === null) {
    if (required) throw new Error(`${field} wajib diisi.`);
    return "";
  }

  if (typeof value !== "string") {
    throw new Error(`${field} tidak valid.`);
  }

  const text = value.trim();
  if (required && text.length === 0) {
    throw new Error(`${field} wajib diisi.`);
  }

  return text;
}

function parseOptionalText(value: unknown, field: string) {
  if (value === undefined || value === null) {
    return undefined;
  }

  return parseText(value, field);
}

function parseNumber(value: unknown, field: string) {
  const numberValue = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof numberValue !== "number" || !Number.isFinite(numberValue)) {
    throw new Error(`${field} harus berupa angka.`);
  }

  return Math.round(numberValue);
}

function parsePercentage(value: unknown, field: string) {
  const numberValue = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof numberValue !== "number" || !Number.isFinite(numberValue)) {
    throw new Error(`${field} harus berupa angka.`);
  }

  const percentage = numberValue;
  if (percentage < 0 || percentage > 100) {
    throw new Error(`${field} harus antara 0 sampai 100.`);
  }

  return percentage;
}

function parsePositiveNumber(value: unknown, field: string) {
  const numberValue = parseNumber(value, field);
  if (numberValue <= 0) {
    throw new Error(`${field} harus lebih dari 0.`);
  }

  return numberValue;
}

function parseNonNegativeNumber(value: unknown, field: string) {
  const numberValue = parseNumber(value, field);
  if (numberValue < 0) {
    throw new Error(`${field} tidak boleh negatif.`);
  }

  return numberValue;
}

function parseDate(value: unknown, field: string) {
  if (value === undefined || value === null || value === "") {
    return nowIso();
  }

  if (typeof value !== "string") {
    throw new Error(`${field} tidak valid.`);
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${field} tidak valid.`);
  }

  return date.toISOString();
}

function parseNullableDate(value: unknown, field: string) {
  if (value === undefined) {
    return undefined;
  }

  if (value === null || value === "") {
    return null;
  }

  return parseDate(value, field);
}

function parseInvestmentType(value: unknown): InvestmentType {
  if (value !== "uang" && value !== "barang_titip_jual") {
    throw new Error("Tipe investasi harus uang atau barang_titip_jual.");
  }

  return value;
}

function parseAkadType(value: unknown, fallback: AkadType): AkadType {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  if (
    value === "murabahah_bil_wakalah" ||
    value === "mudharabah" ||
    value === "musyarakah" ||
    value === "barang_titip_jual" ||
    value === "sales_titipan" ||
    value === "pinjaman_qardh"
  ) {
    return value;
  }

  throw new Error("Tipe akad tidak valid.");
}

async function findInvestor(workspaceOwnerId: string, id: string) {
  const [investor] = await db
    .select()
    .from(investors)
    .where(and(eq(investors.workspaceOwnerId, workspaceOwnerId), eq(investors.id, id)))
    .limit(1);

  return investor ?? null;
}

async function findInvestment(workspaceOwnerId: string, id: string) {
  const [investment] = await db
    .select()
    .from(investments)
    .where(and(eq(investments.workspaceOwnerId, workspaceOwnerId), eq(investments.id, id)))
    .limit(1);

  return investment ?? null;
}

async function ensureProduct(workspaceOwnerId: string, productId: string) {
  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.userId, workspaceOwnerId), eq(products.id, productId)))
    .limit(1);

  if (!product) {
    throw new Error("Produk titipan tidak ditemukan di workspace ini.");
  }

  return product;
}

async function validateInvestorForInvestment(workspaceOwnerId: string, investorId: string) {
  const investor = await findInvestor(workspaceOwnerId, investorId);
  if (!investor || investor.isActive !== 1) {
    throw new Error("Investor tidak ditemukan atau tidak aktif.");
  }

  return investor;
}

function normalizeCreateInvestmentDraft(draft: InvestmentDraft) {
  const type = parseInvestmentType(draft.type);
  const startDate = parseDate(draft.startDate, "Tanggal mulai");
  const endDate = parseNullableDate(draft.endDate, "Tanggal selesai") ?? null;
  const nominalPerUnit = draft.profitSharePerUnitAmount;
  const hasNominalPerUnit = nominalPerUnit !== undefined && nominalPerUnit !== null && nominalPerUnit !== "";

  if (type === "uang") {
    const akadType = parseAkadType(draft.akadType, "murabahah_bil_wakalah");
    return {
      type,
      akadType,
      amount: parsePositiveNumber(draft.amount, "Nominal modal"),
      monthlyReturnRatePct:
        akadType === "murabahah_bil_wakalah"
          ? parsePercentage(draft.monthlyReturnRatePct ?? draft.profitSharePct ?? 2.5, "Return tetap bulanan")
          : 2.5,
      profitSharePct:
        akadType === "mudharabah" || akadType === "musyarakah"
          ? parsePercentage(draft.profitSharePct, "Persentase bagi hasil")
          : null,
      productId: null,
      unitCount: null,
      unitCost: null,
      profitSharePerUnitPct: null,
      startDate,
      endDate,
    };
  }

  return {
    type,
    akadType: parseAkadType(draft.akadType, "barang_titip_jual"),
    amount: null,
    monthlyReturnRatePct: 2.5,
    profitSharePct: null,
    productId: parseText(draft.productId, "Produk titipan", true),
    unitCount: parsePositiveNumber(draft.unitCount, "Jumlah unit"),
    unitCost: parsePositiveNumber(draft.unitCost, "Modal per unit"),
    profitSharePerUnitPct: hasNominalPerUnit
      ? null
      : parsePercentage(draft.profitSharePerUnitPct ?? 0, "Persentase bagi hasil per unit"),
    profitSharePerUnitAmount: hasNominalPerUnit
      ? parsePositiveNumber(nominalPerUnit, "Nominal bagi hasil per unit")
      : null,
    startDate,
    endDate,
  };
}

function normalizeUpdateInvestmentDraft(
  current: typeof investments.$inferSelect,
  draft: InvestmentDraft
) {
  const type = draft.type === undefined ? (current.type as InvestmentType) : parseInvestmentType(draft.type);
  const startDate = draft.startDate === undefined ? current.startDate : parseDate(draft.startDate, "Tanggal mulai");
  const endDate =
    draft.endDate === undefined
      ? current.endDate
      : parseNullableDate(draft.endDate, "Tanggal selesai") ?? null;
  const nominalPerUnit = draft.profitSharePerUnitAmount;
  const hasNominalPerUnit = nominalPerUnit !== undefined;

  if (type === "uang") {
    const currentAkadType = (current.akadType ?? "murabahah_bil_wakalah") as AkadType;
    const akadType = parseAkadType(draft.akadType, currentAkadType);
    return {
      type,
      akadType,
      amount:
        draft.amount === undefined
          ? current.amount ?? 0
          : parsePositiveNumber(draft.amount, "Nominal modal"),
      monthlyReturnRatePct:
        draft.monthlyReturnRatePct === undefined && draft.profitSharePct === undefined
          ? current.monthlyReturnRatePct ?? 2.5
          : parsePercentage(draft.monthlyReturnRatePct ?? draft.profitSharePct, "Return tetap bulanan"),
      profitSharePct:
        akadType !== "mudharabah" && akadType !== "musyarakah"
          ? null
          : draft.profitSharePct === undefined
          ? current.profitSharePct ?? 0
          : parsePercentage(draft.profitSharePct, "Persentase bagi hasil"),
      productId: null,
      unitCount: null,
      unitCost: null,
      profitSharePerUnitPct: null,
      startDate,
      endDate,
    };
  }

  return {
    type,
    akadType: parseAkadType(draft.akadType, (current.akadType ?? "barang_titip_jual") as AkadType),
    amount: null,
    monthlyReturnRatePct: 2.5,
    profitSharePct: null,
    productId:
      draft.productId === undefined
        ? current.productId ?? ""
        : parseText(draft.productId, "Produk titipan", true),
    unitCount:
      draft.unitCount === undefined
        ? current.unitCount ?? 0
        : parseNonNegativeNumber(draft.unitCount, "Jumlah unit"),
    unitCost:
      draft.unitCost === undefined
        ? current.unitCost ?? 0
        : parsePositiveNumber(draft.unitCost, "Modal per unit"),
    profitSharePerUnitPct:
      hasNominalPerUnit
        ? null
        : draft.profitSharePerUnitPct === undefined
        ? current.profitSharePerUnitPct ?? 0
        : parsePercentage(draft.profitSharePerUnitPct, "Persentase bagi hasil per unit"),
    profitSharePerUnitAmount:
      !hasNominalPerUnit
        ? current.profitSharePerUnitAmount ?? null
        : nominalPerUnit === null || nominalPerUnit === ""
        ? null
        : parsePositiveNumber(nominalPerUnit, "Nominal bagi hasil per unit"),
    startDate,
    endDate,
  };
}

export async function createInvestor(workspaceOwnerId: string, draft: InvestorDraft) {
  const timestamp = nowIso();
  const [investor] = await db
    .insert(investors)
    .values({
      id: createId("inv"),
      workspaceOwnerId,
      name: parseText(draft.name, "Nama investor", true),
      whatsapp: parseText(draft.whatsapp, "WhatsApp"),
      address: parseText(draft.address, "Alamat"),
      notes: parseText(draft.notes, "Catatan"),
      isActive: 1,
      partnerType: parsePartnerType(draft.partnerType),
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .returning();

  return investor;
}

export async function listInvestors(
  workspaceOwnerId: string,
  options: { status?: "active" | "inactive" | "all"; partnerType?: PartnerType } = {}
) {
  const status = options.status ?? "active";
  const statusWhere =
    status === "all" ? "" : status === "inactive" ? "and inv.is_active = 0" : "and inv.is_active = 1";
  const currentYear = Number(formatInTimeZone(new Date(), JAKARTA_TIME_ZONE, "yyyy"));
  const currentMonth = Number(formatInTimeZone(new Date(), JAKARTA_TIME_ZONE, "M"));
  const monthRange = getJakartaMonthRange(currentYear, currentMonth);

  const [result, itemsResult, soldResult] = await Promise.all([
    pool.query<{
      id: string;
      name: string;
      whatsapp: string;
      address: string;
      notes: string;
      partnerType: string;
      isActive: number;
      createdAt: string;
      updatedAt: string;
      investmentCount: number;
      totalModal: number;
      totalModalUang: number;
      totalModalBarang: number;
      payoutCountThisMonth: number;
      payoutAmountThisMonth: number;
    }>(
      `
        select
          inv.id,
          inv.name,
          inv.whatsapp,
          inv.address,
          inv.notes,
          inv.partner_type as "partnerType",
          inv.is_active as "isActive",
          inv.created_at as "createdAt",
          inv.updated_at as "updatedAt",
          coalesce(summary.investment_count, 0)::int as "investmentCount",
          coalesce(summary.total_modal, 0)::int as "totalModal",
          coalesce(summary.total_modal_uang, 0)::int as "totalModalUang",
          coalesce(summary.total_modal_barang, 0)::int as "totalModalBarang",
          coalesce(payouts.payout_count_this_month, 0)::int as "payoutCountThisMonth",
          coalesce(payouts.payout_amount_this_month, 0)::int as "payoutAmountThisMonth"
        from investors inv
        left join (
          select
            i.investor_id,
            count(*)::int as investment_count,
            coalesce(sum(case
              when i.type = 'uang' then i.amount
              when i.type = 'barang_titip_jual' then i.unit_count * i.unit_cost
              else 0
            end), 0)::int as total_modal,
            coalesce(sum(case when i.type = 'uang' then i.amount else 0 end), 0)::int as total_modal_uang,
            coalesce(sum(case
              when i.type = 'barang_titip_jual' then i.unit_count * i.unit_cost
              else 0
            end), 0)::int as total_modal_barang
          from investments i
          where i.workspace_owner_id = $1
            and i.is_active = 1
          group by i.investor_id
        ) summary on summary.investor_id = inv.id
        left join (
          select
            p.investor_id,
            count(*)::int as payout_count_this_month,
            coalesce(sum(p.amount), 0)::int as payout_amount_this_month
          from investor_payouts p
          where p.workspace_owner_id = $1
            and (
              (p.paid_at >= $2::timestamptz and p.paid_at < $3::timestamptz)
              or (p.period_start >= $2::timestamptz and p.period_start < $3::timestamptz)
            )
          group by p.investor_id
        ) payouts on payouts.investor_id = inv.id
        where inv.workspace_owner_id = $1
        ${statusWhere}
        ${options.partnerType ? "and inv.partner_type = $4" : ""}
        order by inv.created_at desc
      `,
      options.partnerType
        ? [workspaceOwnerId, monthRange.start, monthRange.end, options.partnerType]
        : [workspaceOwnerId, monthRange.start, monthRange.end]
    ),
    pool.query<{
      investmentId: string;
      investorId: string;
      productId: string | null;
      productName: string;
      unitCost: number;
      sellPrice: number;
      stock: number;
      unitCount: number;
    }>(
      `
        select
          i.id as "investmentId",
          i.investor_id as "investorId",
          i.product_id as "productId",
          coalesce(p.name, 'Produk Titipan') as "productName",
          coalesce(i.unit_cost, 0)::int as "unitCost",
          coalesce(p.sell_price, i.unit_cost, 0)::int as "sellPrice",
          coalesce(p.stock, 0)::int as "stock",
          coalesce(i.unit_count, 0)::int as "unitCount"
        from investments i
        left join products p on p.id = i.product_id and p.user_id = $1
        where i.workspace_owner_id = $1
          and i.is_active = 1
          and i.type = 'barang_titip_jual'
        order by coalesce(p.name, '') asc
      `,
      [workspaceOwnerId]
    ),
    pool.query<{
      investorId: string;
      totalSold: number;
    }>(
      `
        select
          i.investor_id as "investorId",
          coalesce(sum(ti.quantity), 0)::int as "totalSold"
        from investments i
        join transaction_items ti on ti.product_id = i.product_id
        join transactions t on t.id = ti.transaction_id and t.user_id = $1
        where i.workspace_owner_id = $1
          and i.is_active = 1
          and i.type = 'barang_titip_jual'
          and coalesce(t.occurred_at, t.created_at) >= $2::timestamptz
          and coalesce(t.occurred_at, t.created_at) < $3::timestamptz
        group by i.investor_id
      `,
      [workspaceOwnerId, monthRange.start, monthRange.end]
    ),
  ]);

  const itemsByInvestor = new Map<
    string,
    Array<{
      investmentId: string;
      productId: string | null;
      productName: string;
      unitCost: number;
      sellPrice: number;
      stock: number;
      unitCount: number;
    }>
  >();

  for (const item of itemsResult.rows) {
    const list = itemsByInvestor.get(item.investorId) ?? [];
    list.push({
      investmentId: item.investmentId,
      productId: item.productId,
      productName: item.productName,
      unitCost: item.unitCost,
      sellPrice: item.sellPrice,
      stock: item.stock,
      unitCount: item.unitCount,
    });
    itemsByInvestor.set(item.investorId, list);
  }

  const soldByInvestor = new Map<string, number>();
  for (const row of soldResult.rows) {
    soldByInvestor.set(row.investorId, row.totalSold);
  }

  return result.rows.map((row) => ({
    ...row,
    consignmentItems: itemsByInvestor.get(row.id) ?? [],
    totalSoldThisMonth: soldByInvestor.get(row.id) ?? 0,
  }));
}

export async function getInvestor(workspaceOwnerId: string, id: string) {
  const investor = await findInvestor(workspaceOwnerId, id);
  if (!investor) {
    throw notFoundError();
  }

  const [investmentRows, payoutRows] = await Promise.all([
    db
      .select()
      .from(investments)
      .where(and(eq(investments.workspaceOwnerId, workspaceOwnerId), eq(investments.investorId, id)))
      .orderBy(desc(investments.createdAt)),
    db
      .select()
      .from(investorPayouts)
      .where(and(eq(investorPayouts.workspaceOwnerId, workspaceOwnerId), eq(investorPayouts.investorId, id)))
      .orderBy(desc(investorPayouts.periodEnd)),
  ]);

  return {
    investor,
    investments: investmentRows,
    payouts: payoutRows,
  };
}

export async function updateInvestor(
  workspaceOwnerId: string,
  id: string,
  draft: InvestorDraft
) {
  const existing = await findInvestor(workspaceOwnerId, id);
  if (!existing) {
    throw notFoundError();
  }

  const next = {
    name: parseOptionalText(draft.name, "Nama investor") ?? existing.name,
    whatsapp: parseOptionalText(draft.whatsapp, "WhatsApp") ?? existing.whatsapp,
    address: parseOptionalText(draft.address, "Alamat") ?? existing.address,
    notes: parseOptionalText(draft.notes, "Catatan") ?? existing.notes,
    partnerType: draft.partnerType === undefined ? existing.partnerType : parsePartnerType(draft.partnerType),
    updatedAt: nowIso(),
  };

  if (next.name.length === 0) {
    throw new Error("Nama investor wajib diisi.");
  }

  const [investor] = await db
    .update(investors)
    .set(next)
    .where(and(eq(investors.workspaceOwnerId, workspaceOwnerId), eq(investors.id, id)))
    .returning();

  return investor;
}

export async function createTitipanIntake(workspaceOwnerId: string, draft: {
  investorId: string; productId?: string | null; intakeDate: string; qtyIn: number; unitCost: number; unitPrice: number; shiftSessionId?: string | null;
}) {
  const investor = await findInvestor(workspaceOwnerId, draft.investorId);
  if (!investor || investor.isActive !== 1 || !["titipan_bagihasil", "sales_harian"].includes(investor.partnerType)) throw notFoundError();
  if (!Number.isInteger(draft.qtyIn) || draft.qtyIn <= 0 || !Number.isInteger(draft.unitCost) || draft.unitCost < 0 || !Number.isInteger(draft.unitPrice) || draft.unitPrice < 0 || Number.isNaN(new Date(draft.intakeDate).getTime())) throw new Error("Data barang titipan tidak valid.");
  if (draft.productId) await ensureProduct(workspaceOwnerId, draft.productId);
  const [intake] = await db.insert(titipanIntakes).values({ id: createId("tin"), userId: workspaceOwnerId, investorId: draft.investorId, productId: draft.productId ?? null, intakeDate: draft.intakeDate.slice(0, 10), qtyIn: draft.qtyIn, qtySold: 0, unitCost: draft.unitCost, unitPrice: draft.unitPrice, settledAmount: 0, shiftSessionId: draft.shiftSessionId ?? null, createdAt: nowIso() }).returning();
  return intake;
}

export async function deleteInvestor(workspaceOwnerId: string, id: string) {
  const existing = await findInvestor(workspaceOwnerId, id);
  if (!existing) {
    throw notFoundError();
  }

  const timestamp = nowIso();
  const [investor] = await db
    .update(investors)
    .set({ isActive: 0, updatedAt: timestamp })
    .where(and(eq(investors.workspaceOwnerId, workspaceOwnerId), eq(investors.id, id)))
    .returning();

  await db
    .update(investments)
    .set({ isActive: 0, endDate: timestamp, updatedAt: timestamp })
    .where(and(eq(investments.workspaceOwnerId, workspaceOwnerId), eq(investments.investorId, id)));

  return investor;
}

export async function purgeInactiveInvestor(workspaceOwnerId: string, id: string) {
  const existing = await findInvestor(workspaceOwnerId, id);
  if (!existing) {
    throw notFoundError();
  }

  if (existing.isActive === 1) {
    throw new Error("Investor aktif harus dinonaktifkan sebelum dihapus permanen.");
  }

  await db
    .delete(investorPayouts)
    .where(and(eq(investorPayouts.workspaceOwnerId, workspaceOwnerId), eq(investorPayouts.investorId, id)));

  await db
    .delete(investments)
    .where(and(eq(investments.workspaceOwnerId, workspaceOwnerId), eq(investments.investorId, id)));

  const [investor] = await db
    .delete(investors)
    .where(and(eq(investors.workspaceOwnerId, workspaceOwnerId), eq(investors.id, id), eq(investors.isActive, 0)))
    .returning();

  if (!investor) {
    throw new Error("Investor nonaktif tidak ditemukan.");
  }

  return investor;
}

export async function listInvestments(workspaceOwnerId: string, investorId?: string) {
  const filters = [eq(investments.workspaceOwnerId, workspaceOwnerId)];
  if (investorId) {
    filters.push(eq(investments.investorId, investorId));
  }

  return db
    .select({
      id: investments.id,
      investorId: investments.investorId,
      investorName: investors.name,
      workspaceOwnerId: investments.workspaceOwnerId,
      type: investments.type,
      akadType: investments.akadType,
      amount: investments.amount,
      monthlyReturnRatePct: investments.monthlyReturnRatePct,
      profitSharePct: investments.profitSharePct,
      productId: investments.productId,
      productName: products.name,
      unitCount: investments.unitCount,
      unitCost: investments.unitCost,
      profitSharePerUnitPct: investments.profitSharePerUnitPct,
      profitSharePerUnitAmount: investments.profitSharePerUnitAmount,
      startDate: investments.startDate,
      endDate: investments.endDate,
      isActive: investments.isActive,
      createdAt: investments.createdAt,
      updatedAt: investments.updatedAt,
    })
    .from(investments)
    .leftJoin(investors, eq(investors.id, investments.investorId))
    .leftJoin(products, eq(products.id, investments.productId))
    .where(and(...filters))
    .orderBy(desc(investments.createdAt));
}

export async function createInvestment(
  workspaceOwnerId: string,
  investorId: string,
  draft: InvestmentDraft
) {
  const investor = await validateInvestorForInvestment(workspaceOwnerId, investorId);
  const next = normalizeCreateInvestmentDraft(draft);

  if (next.type === "barang_titip_jual") {
    await ensureProduct(workspaceOwnerId, next.productId);
  }

  const timestamp = nowIso();
  const investmentId = createId("ivt");

  const [investment] = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(investments)
      .values({
      id: investmentId,
        investorId,
        workspaceOwnerId,
        ...next,
        isActive: 1,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning();

    if (next.type === "barang_titip_jual") {
      const [product] = await tx
        .select()
        .from(products)
        .where(and(eq(products.userId, workspaceOwnerId), eq(products.id, next.productId)))
        .limit(1);

      if (!product) {
        throw new Error("Produk titipan tidak ditemukan di workspace ini.");
      }

      await tx
        .update(products)
        .set({
          stock: product.stock + next.unitCount,
          updatedAt: timestamp,
        })
        .where(and(eq(products.userId, workspaceOwnerId), eq(products.id, next.productId)));

      await tx.insert(restockLogs).values({
        id: createId("rsl"),
        workspaceOwnerId,
        productId: next.productId,
        performedByUserId: workspaceOwnerId,
        source: "manual",
        quantity: next.unitCount,
        unitCost: next.unitCost,
        receiptImageUrl: null,
        ocrRaw: null,
        note: `Modal barang investor ${investor.name}`,
        createdAt: timestamp,
      });
    }

    return inserted;
  });

  return investment;
}

export async function updateInvestment(
  workspaceOwnerId: string,
  id: string,
  draft: InvestmentDraft & {
    investorId?: string;
    productName?: string;
    sellPrice?: number;
    currentStock?: number;
  }
) {
  const existing = await findInvestment(workspaceOwnerId, id);
  if (!existing) {
    throw notFoundError();
  }

  const next = normalizeUpdateInvestmentDraft(existing, draft);
  const timestamp = nowIso();

  if (draft.investorId && draft.investorId !== existing.investorId) {
    await validateInvestorForInvestment(workspaceOwnerId, draft.investorId);
  }

  if (next.type === "barang_titip_jual") {
    await ensureProduct(workspaceOwnerId, next.productId);

    const productPatch: Partial<typeof products.$inferInsert> = {};
    if (draft.productName && draft.productName.trim()) {
      productPatch.name = draft.productName.trim();
    }
    if (draft.unitCost !== undefined && next.unitCost > 0) {
      productPatch.buyPrice = next.unitCost;
    }
    if (draft.sellPrice !== undefined && Number.isFinite(draft.sellPrice) && draft.sellPrice >= 0) {
      productPatch.sellPrice = Math.round(draft.sellPrice);
    }
    if (draft.currentStock !== undefined && Number.isFinite(draft.currentStock) && draft.currentStock >= 0) {
      productPatch.stock = Math.round(draft.currentStock);
    }
    if (Object.keys(productPatch).length > 0) {
      productPatch.updatedAt = timestamp;
      await db
        .update(products)
        .set(productPatch)
        .where(and(eq(products.userId, workspaceOwnerId), eq(products.id, next.productId)));
    }
  }

  const [investment] = await db
    .update(investments)
    .set({
      ...next,
      ...(draft.investorId ? { investorId: draft.investorId } : {}),
      updatedAt: timestamp,
    })
    .where(and(eq(investments.workspaceOwnerId, workspaceOwnerId), eq(investments.id, id)))
    .returning();

  return investment;
}

export async function deactivateInvestment(workspaceOwnerId: string, id: string) {
  const existing = await findInvestment(workspaceOwnerId, id);
  if (!existing) {
    throw notFoundError();
  }

  const timestamp = nowIso();
  const [investment] = await db
    .update(investments)
    .set({
      isActive: 0,
      endDate: existing.endDate ?? timestamp,
      updatedAt: timestamp,
    })
    .where(and(eq(investments.workspaceOwnerId, workspaceOwnerId), eq(investments.id, id)))
    .returning();

  return investment;
}

export async function createInvestmentBatch(
  workspaceOwnerId: string,
  investorId: string,
  drafts: InvestmentDraft[]
) {
  const investor = await validateInvestorForInvestment(workspaceOwnerId, investorId);
  if (drafts.length === 0) {
    throw new Error("Daftar investasi tidak boleh kosong.");
  }

  const normalizedList = drafts.map((draft) => normalizeCreateInvestmentDraft(draft));
  const timestamp = nowIso();

  return db.transaction(async (tx) => {
    const results = [];

    for (const next of normalizedList) {
      if (next.type === "barang_titip_jual") {
        const [product] = await tx
          .select()
          .from(products)
          .where(and(eq(products.userId, workspaceOwnerId), eq(products.id, next.productId)))
          .limit(1);

        if (!product) {
          throw new Error(`Produk titipan tidak ditemukan di workspace ini.`);
        }

        await tx
          .update(products)
          .set({
            stock: product.stock + next.unitCount,
            updatedAt: timestamp,
          })
          .where(and(eq(products.userId, workspaceOwnerId), eq(products.id, next.productId)));

        await tx.insert(restockLogs).values({
          id: createId("rsl"),
          workspaceOwnerId,
          productId: next.productId,
          performedByUserId: workspaceOwnerId,
          source: "manual",
          quantity: next.unitCount,
          unitCost: next.unitCost,
          receiptImageUrl: null,
          ocrRaw: null,
          note: `Modal barang massal investor ${investor.name}`,
          createdAt: timestamp,
        });
      }

      const [inserted] = await tx
        .insert(investments)
        .values({
          id: createId("ivt"),
          investorId,
          workspaceOwnerId,
          ...next,
          isActive: 1,
          createdAt: timestamp,
          updatedAt: timestamp,
        })
        .returning();

      results.push(inserted);
    }

    return results;
  });
}
