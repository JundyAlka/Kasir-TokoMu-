import { pool } from "@/db/client";
import { createScopedQuery } from "@/lib/server/scoped-query";
import { getJakartaDateKey, getJakartaMonthRange } from "@/lib/server/timezone";

export type SavingsSummary = {
  periodSavings: number;
  monthToDateSavings: number;
  cumulativeSavings: number;
  savingDaysCount: number;
};

function scopedWorkspace(workspaceOwnerId: string) {
  return createScopedQuery(workspaceOwnerId).workspaceOwnerId;
}

/**
 * Menghitung ringkasan Tabungan Harian Toko untuk periode [start, end):
 * - periodSavings: total tabungan yang disisihkan pada periode [start, end)
 * - monthToDateSavings: akumulasi tabungan sejak awal bulan periode tersebut s/d end
 * - cumulativeSavings: total akumulasi tabungan keseluruhan sejak awal s/d end
 * - savingDaysCount: jumlah hari unik dengan setoran tabungan > 0 pada periode [start, end)
 *
 * Sumber data:
 * 1. shift_sessions.closing_savings (tutup shift / tutup buku harian / impor Excel)
 * 2. expenses.amount dengan expense_type = 'setoran_tabungan' (jika dicatat via menu Pengeluaran)
 */
export async function getSavingsSummary(
  workspaceOwnerId: string,
  start: string,
  end: string
): Promise<SavingsSummary> {
  const ownerId = scopedWorkspace(workspaceOwnerId);

  // Tentukan awal bulan (timezone Asia/Jakarta) dari tanggal start
  const startDateKey = getJakartaDateKey(new Date(start));
  const [yearStr, monthStr] = startDateKey.split("-");
  const monthRange = getJakartaMonthRange(Number(yearStr), Number(monthStr));
  const monthStart = monthRange.start;

  const [shiftRes, expenseRes] = await Promise.all([
    pool.query<{
      periodSavings: string | null;
      mtdSavings: string | null;
      cumulativeSavings: string | null;
      savingDays: string | null;
    }>(
      `select
         coalesce(sum(case
           when coalesce(closed_at, ended_at, opened_at, started_at) >= $2::timestamptz
            and coalesce(closed_at, ended_at, opened_at, started_at) < $3::timestamptz
           then coalesce(closing_savings, 0)
           else 0
         end), 0)::text as "periodSavings",
         coalesce(sum(case
           when coalesce(closed_at, ended_at, opened_at, started_at) >= $4::timestamptz
            and coalesce(closed_at, ended_at, opened_at, started_at) < $3::timestamptz
           then coalesce(closing_savings, 0)
           else 0
         end), 0)::text as "mtdSavings",
         coalesce(sum(case
           when coalesce(closed_at, ended_at, opened_at, started_at) < $3::timestamptz
           then coalesce(closing_savings, 0)
           else 0
         end), 0)::text as "cumulativeSavings",
         count(distinct case
           when coalesce(closed_at, ended_at, opened_at, started_at) >= $2::timestamptz
            and coalesce(closed_at, ended_at, opened_at, started_at) < $3::timestamptz
            and coalesce(closing_savings, 0) > 0
           then (coalesce(closed_at, ended_at, opened_at, started_at) at time zone 'Asia/Jakarta')::date
           else null
         end)::text as "savingDays"
       from shift_sessions
       where workspace_owner_id = $1
         and coalesce(closing_savings, 0) > 0`,
      [ownerId, start, end, monthStart]
    ),
    pool.query<{
      periodSavings: string | null;
      mtdSavings: string | null;
      cumulativeSavings: string | null;
      savingDays: string | null;
    }>(
      `select
         coalesce(sum(case
           when created_at >= $2::timestamptz and created_at < $3::timestamptz
           then amount
           else 0
         end), 0)::text as "periodSavings",
         coalesce(sum(case
           when created_at >= $4::timestamptz and created_at < $3::timestamptz
           then amount
           else 0
         end), 0)::text as "mtdSavings",
         coalesce(sum(case
           when created_at < $3::timestamptz
           then amount
           else 0
         end), 0)::text as "cumulativeSavings",
         count(distinct case
           when created_at >= $2::timestamptz and created_at < $3::timestamptz and amount > 0
           then (created_at at time zone 'Asia/Jakarta')::date
           else null
         end)::text as "savingDays"
       from expenses
       where user_id = $1
         and expense_type = 'setoran_tabungan'
         and amount > 0`,
      [ownerId, start, end, monthStart]
    ),
  ]);

  const sRow = shiftRes.rows[0];
  const eRow = expenseRes.rows[0];

  const periodSavings = Number(sRow?.periodSavings ?? 0) + Number(eRow?.periodSavings ?? 0);
  const monthToDateSavings = Number(sRow?.mtdSavings ?? 0) + Number(eRow?.mtdSavings ?? 0);
  const cumulativeSavings = Number(sRow?.cumulativeSavings ?? 0) + Number(eRow?.cumulativeSavings ?? 0);
  const savingDaysCount = Math.max(Number(sRow?.savingDays ?? 0), Number(eRow?.savingDays ?? 0));

  return {
    periodSavings,
    monthToDateSavings,
    cumulativeSavings,
    savingDaysCount,
  };
}
