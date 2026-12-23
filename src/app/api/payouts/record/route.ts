import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { formatInTimeZone } from "date-fns-tz";
import { z } from "zod";
import { db } from "@/db/client";
import { investments, investorPayouts, investors } from "@/db/schema";
import { logEvent } from "@/lib/server/audit";
import { createShiftExpense } from "@/lib/server/expense-service";
import { handleRouteError, notFoundError } from "@/lib/server/route-error";
import { requireRoutePolicy } from "@/lib/server/route-policy";
import { getJakartaMonthRange, JAKARTA_TIME_ZONE } from "@/lib/server/timezone";

export const runtime = "nodejs";

const RecordPayoutSchema = z.object({
  investorId: z.string().trim().min(1, "ID mitra / penitip wajib diisi."),
  amount: z.coerce.number().int().positive("Nominal pembayaran harus lebih dari Rp 0."),
  note: z.string().trim().max(240).optional(),
  recordAsShiftExpense: z.boolean().default(true),
});

export async function POST(request: NextRequest) {
  try {
    const input = RecordPayoutSchema.parse(await request.json());
    const { userId, workspaceOwnerId, role } = await requireRoutePolicy("/api/payouts/record", "POST");

    const [partner] = await db
      .select()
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

    const cleanNote = input.note?.trim() || `Pembayaran / Payout ${partner.name}`;

    if (input.recordAsShiftExpense) {
      const expenseType = partner.partnerType === "investor_uang" ? "operasional" : "sales_titipan";
      const result = await createShiftExpense(
        workspaceOwnerId,
        {
          title: cleanNote,
          amount: input.amount,
          expenseType,
          investorId: partner.id,
          supplierOrPartnerName: partner.name,
          settleIntakeIds: [],
        },
        userId,
        role !== "kasir"
      );

      await logEvent(
        { workspaceOwnerId, actorUserId: userId },
        {
          eventType: "PAYOUT_RECORDED",
          entityType: "investor",
          entityId: partner.id,
          category: "create",
          payload: {
            mode: "expense_and_payout",
            investorName: partner.name,
            amount: input.amount,
          },
        }
      );

      return NextResponse.json({
        ok: true,
        mode: "expense_and_payout",
        investorName: partner.name,
        amount: input.amount,
        autoPayout: result.autoPayout ?? null,
      });
    }

    const [primaryInvestment] = await db
      .select({ id: investments.id })
      .from(investments)
      .where(
        and(
          eq(investments.workspaceOwnerId, workspaceOwnerId),
          eq(investments.investorId, partner.id),
          eq(investments.isActive, 1)
        )
      )
      .limit(1);

    const timestamp = new Date().toISOString();
    const currentYear = Number(formatInTimeZone(new Date(), JAKARTA_TIME_ZONE, "yyyy"));
    const currentMonth = Number(formatInTimeZone(new Date(), JAKARTA_TIME_ZONE, "M"));
    const monthRange = getJakartaMonthRange(currentYear, currentMonth);
    const payoutId = `pay_${crypto.randomUUID().slice(0, 8)}`;

    await db.insert(investorPayouts).values({
      id: payoutId,
      investmentId: primaryInvestment?.id ?? "direct_payout",
      investorId: partner.id,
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
      note: cleanNote,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await logEvent(
      { workspaceOwnerId, actorUserId: userId },
      {
        eventType: "PAYOUT_RECORDED",
        entityType: "investor",
        entityId: partner.id,
        category: "create",
        payload: {
          mode: "direct_payout",
          investorName: partner.name,
          amount: input.amount,
        },
      }
    );

    return NextResponse.json({
      ok: true,
      mode: "direct_payout",
      investorName: partner.name,
      amount: input.amount,
      payoutId,
    });
  } catch (error) {
    return handleRouteError(error, "Gagal mencatat payout / pembayaran mitra.");
  }
}
