import { and, eq, inArray } from "drizzle-orm";
import { formatInTimeZone } from "date-fns-tz";
import { db } from "@/db/client";
import {
  expenses,
  investments,
  investorPayouts,
  investors,
  products,
  restockLogs,
  titipanIntakes,
} from "@/db/schema";
import { getOpenSession } from "@/lib/server/shift-service";
import { getJakartaMonthRange, JAKARTA_TIME_ZONE } from "@/lib/server/timezone";
import {
  ExpenseCreateSchema,
  ExpenseUpdateSchema,
  type ExpenseCreateInput,
  type ExpenseUpdateInput,
} from "@/lib/server/validation";
import { notFoundError } from "@/lib/server/route-error";

function createId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}
function nowIso() {
  return new Date().toISOString();
}
function formatIdrPlain(amount: number) {
  return `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.round(amount || 0))}`;
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildFormattedExpenseTitle(input: ExpenseCreateInput): string {
  const baseTitle = input.title.trim();
  const partner = input.supplierOrPartnerName?.trim();
  const nota = input.notaNumber?.trim();

  if (input.expenseType === "sales_titipan") {
    const prefix = partner ? `Titipan ${partner}: ` : "";
    const notaPart = nota ? ` [Nota: ${nota}]` : "";
    const gross = input.titipanGrossSales ?? 0;
    const explicitProfit = input.titipanStoreProfit ?? 0;
    const profit =
      explicitProfit > 0
        ? explicitProfit
        : gross > input.amount
          ? gross - input.amount
          : 0;
    if (gross > 0 || profit > 0) {
      const parts = [
        gross > 0 ? `Laku ${formatIdrPlain(gross)}` : "",
        `Setor ${formatIdrPlain(input.amount)}`,
        profit > 0 ? `Untung Toko: ${formatIdrPlain(profit)}` : "",
      ].filter(Boolean);
      return `${prefix}${baseTitle}${notaPart} (${parts.join(" | ")})`;
    }
    return `${prefix}${baseTitle}${notaPart}`;
  }

  if (input.expenseType === "sales_toko") {
    const prefix = partner ? `Nota ${partner}: ` : "";
    const notaPart = nota ? ` [Nota: ${nota}]` : "";
    return `${prefix}${baseTitle}${notaPart}`;
  }

  return nota ? `${baseTitle} [Nota: ${nota}]` : baseTitle;
}

export type AutoPayoutResult = {
  id: string;
  investorId: string;
  investorName: string;
  amount: number;
};

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function detectMatchingPartner(
  tx: DbTransaction,
  workspaceOwnerId: string,
  input: ExpenseCreateInput
): Promise<{ id: string; name: string; partnerType: string } | null> {
  if (input.investorId) {
    const [partner] = await tx
      .select({
        id: investors.id,
        name: investors.name,
        partnerType: investors.partnerType,
      })
      .from(investors)
      .where(
        and(
          eq(investors.id, input.investorId),
          eq(investors.workspaceOwnerId, workspaceOwnerId),
          eq(investors.isActive, 1)
        )
      )
      .limit(1);
    if (!partner) throw notFoundError();
    if (
      input.expenseType === "sales_titipan" &&
      !["titipan_bagihasil", "sales_harian"].includes(partner.partnerType)
    ) {
      throw new Error("Mitra bukan mitra titipan.");
    }
    return partner;
  }

  if (input.expenseType === "setoran_tabungan") {
    return null;
  }

  const partnerNameRaw = (input.supplierOrPartnerName ?? "").trim().toLowerCase();
  const haystack = `${partnerNameRaw} ${input.title.trim().toLowerCase()}`.trim();
  if (!haystack) return null;

  const activePartners = await tx
    .select({
      id: investors.id,
      name: investors.name,
      partnerType: investors.partnerType,
    })
    .from(investors)
    .where(and(eq(investors.workspaceOwnerId, workspaceOwnerId), eq(investors.isActive, 1)));

  // Longest name first so specific owners match before short generic names
  activePartners.sort((a, b) => b.name.trim().length - a.name.trim().length);

  for (const partner of activePartners) {
    const cleanName = partner.name.trim().toLowerCase();
    if (cleanName.length < 3) continue;

    if (
      input.expenseType === "sales_titipan" &&
      partnerNameRaw &&
      (partnerNameRaw === cleanName || partnerNameRaw.includes(cleanName))
    ) {
      return partner;
    }

    const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(cleanName)}($|[^a-z0-9])`, "i");
    if (pattern.test(haystack)) {
      return partner;
    }
  }

  return null;
}

/** Records a cash outflow only inside the active workspace shift. */
export async function createShiftExpense(
  workspaceOwnerId: string,
  draft: ExpenseCreateInput,
  actorUserId: string,
  canManageOtherCashierShift = false
) {
  const input = ExpenseCreateSchema.parse(draft);
  const openShift = await getOpenSession(workspaceOwnerId);
  if (!openShift) throw new Error("Buka shift terlebih dahulu sebelum mencatat pengeluaran.");
  void actorUserId;
  void canManageOtherCashierShift;
  const timestamp = nowIso();
  const isCashMovement = input.expenseType === "setoran_tabungan";
  const finalTitle = buildFormattedExpenseTitle(input);

  return db.transaction(async (tx) => {
    const matchedPartner = await detectMatchingPartner(tx, workspaceOwnerId, input);
    const resolvedInvestorId = matchedPartner?.id ?? input.investorId ?? null;

    if (input.expenseType === "sales_titipan" && resolvedInvestorId && input.settleIntakeIds.length > 0) {
      const intakeRows = await tx
        .select()
        .from(titipanIntakes)
        .where(
          and(
            eq(titipanIntakes.userId, workspaceOwnerId),
            eq(titipanIntakes.investorId, resolvedInvestorId),
            inArray(titipanIntakes.id, input.settleIntakeIds)
          )
        );
      if (intakeRows.length !== input.settleIntakeIds.length) throw notFoundError();
      for (const intake of intakeRows) {
        const due = Math.max(0, intake.qtySold * intake.unitCost - intake.settledAmount);
        await tx
          .update(titipanIntakes)
          .set({ settledAmount: intake.settledAmount + due })
          .where(and(eq(titipanIntakes.id, intake.id), eq(titipanIntakes.userId, workspaceOwnerId)));
      }
    }

    if (input.restock) {
      const [product] = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, input.restock.productId), eq(products.userId, workspaceOwnerId)))
        .limit(1);
      if (!product) throw notFoundError();
      await tx
        .update(products)
        .set({ stock: product.stock + input.restock.quantity, updatedAt: timestamp })
        .where(and(eq(products.id, product.id), eq(products.userId, workspaceOwnerId)));
      await tx.insert(restockLogs).values({
        id: createId("rsl"),
        workspaceOwnerId,
        productId: product.id,
        performedByUserId: actorUserId,
        source: "manual",
        quantity: input.restock.quantity,
        unitCost: input.restock.unitCost ?? product.buyPrice,
        receiptImageUrl: null,
        ocrRaw: null,
        note: `Restok dari kulakan: ${finalTitle}`,
        createdAt: timestamp,
      });
    }

    const [expense] = await tx
      .insert(expenses)
      .values({
        id: createId("exp"),
        userId: workspaceOwnerId,
        title: finalTitle,
        amount: input.amount,
        category: input.expenseType,
        expenseType: input.expenseType,
        investorId: resolvedInvestorId,
        isCashMovement,
        shiftSessionId: openShift.id,
        createdAt: timestamp,
      })
      .returning();
    if (!expense) throw new Error("Gagal mencatat pengeluaran.");

    let autoPayout: AutoPayoutResult | null = null;
    if (matchedPartner) {
      const [primaryInvestment] = await tx
        .select({ id: investments.id })
        .from(investments)
        .where(
          and(
            eq(investments.workspaceOwnerId, workspaceOwnerId),
            eq(investments.investorId, matchedPartner.id),
            eq(investments.isActive, 1)
          )
        )
        .limit(1);

      const currentYear = Number(formatInTimeZone(new Date(), JAKARTA_TIME_ZONE, "yyyy"));
      const currentMonth = Number(formatInTimeZone(new Date(), JAKARTA_TIME_ZONE, "M"));
      const monthRange = getJakartaMonthRange(currentYear, currentMonth);
      const payoutId = createId("pay");

      await tx.insert(investorPayouts).values({
        id: payoutId,
        investmentId: primaryInvestment?.id ?? "direct_payout",
        investorId: matchedPartner.id,
        workspaceOwnerId,
        periodStart: monthRange.start,
        periodEnd: monthRange.end,
        baseProfit: 0,
        sharePct: 0,
        shareMode: "per_unit_amount",
        perUnitAmount: null,
        amount: input.amount,
        status: "dibayar",
        paidAt: timestamp,
        note: `Payout otomatis dari pengeluaran: ${finalTitle}`,
        createdAt: timestamp,
        updatedAt: timestamp,
      });

      autoPayout = {
        id: payoutId,
        investorId: matchedPartner.id,
        investorName: matchedPartner.name,
        amount: input.amount,
      };
    }

    return Object.assign(expense, { autoPayout });
  });
}

export async function updateShiftExpenseClassification(
  workspaceOwnerId: string,
  draft: ExpenseUpdateInput
) {
  const input = ExpenseUpdateSchema.parse(draft);
  const [existing] = await db
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, input.id), eq(expenses.userId, workspaceOwnerId)))
    .limit(1);
  if (!existing) throw notFoundError();

  const nextExpenseType = input.expenseType ?? existing.expenseType;
  const nextIsCashMovement = nextExpenseType === "setoran_tabungan";

  const [updated] = await db
    .update(expenses)
    .set({
      ...(input.expenseType
        ? { expenseType: nextExpenseType, category: nextExpenseType, isCashMovement: nextIsCashMovement }
        : {}),
      ...(input.title ? { title: input.title } : {}),
      ...(input.amount !== undefined ? { amount: input.amount } : {}),
    })
    .where(and(eq(expenses.id, input.id), eq(expenses.userId, workspaceOwnerId)))
    .returning();

  if (!updated) throw new Error("Gagal memperbarui data pengeluaran.");
  return updated;
}

export async function listUnsettledTitipan(workspaceOwnerId: string, investorId?: string) {
  const filters = [eq(titipanIntakes.userId, workspaceOwnerId)];
  if (investorId) filters.push(eq(titipanIntakes.investorId, investorId));
  const rows = await db
    .select({
      id: titipanIntakes.id,
      investorId: titipanIntakes.investorId,
      productId: titipanIntakes.productId,
      qtyIn: titipanIntakes.qtyIn,
      qtySold: titipanIntakes.qtySold,
      unitCost: titipanIntakes.unitCost,
      unitPrice: titipanIntakes.unitPrice,
      settledAmount: titipanIntakes.settledAmount,
      productName: products.name,
    })
    .from(titipanIntakes)
    .leftJoin(products, and(eq(products.id, titipanIntakes.productId), eq(products.userId, workspaceOwnerId)))
    .where(and(...filters));
  return rows.filter((row) => row.qtySold * row.unitCost > row.settledAmount);
}
