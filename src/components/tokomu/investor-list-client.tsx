"use client";

import { useMemo, useState } from "react";
import { ArrowUpDown, Search, X } from "lucide-react";
import { InvestorCard, type InvestorSummary } from "@/components/tokomu/investor-card";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type InvestorSortKey =
  | "name_asc"
  | "name_desc"
  | "items_desc"
  | "sold_desc"
  | "modal_desc"
  | "payout_desc";

const sortLabels: Record<InvestorSortKey, string> = {
  name_asc: "Nama (A–Z)",
  name_desc: "Nama (Z–A)",
  items_desc: "Produk Terbanyak",
  sold_desc: "Produk Terbanyak Terjual",
  modal_desc: "Modal Aktif Tertinggi",
  payout_desc: "Payout Bulan Ini Tertinggi",
};

export function InvestorListClient({
  investors,
}: Readonly<{
  investors: InvestorSummary[];
}>) {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<InvestorSortKey>("name_asc");

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? investors.filter((inv) => {
          if (inv.name.toLowerCase().includes(q)) return true;
          if ((inv.notes ?? "").toLowerCase().includes(q)) return true;
          return (inv.consignmentItems ?? []).some((item) =>
            item.productName.toLowerCase().includes(q)
          );
        })
      : [...investors];

    list.sort((a, b) => {
      switch (sortBy) {
        case "name_asc":
          return a.name.localeCompare(b.name, "id");
        case "name_desc":
          return b.name.localeCompare(a.name, "id");
        case "items_desc": {
          const countA = a.consignmentItems?.length ?? a.investmentCount ?? 0;
          const countB = b.consignmentItems?.length ?? b.investmentCount ?? 0;
          if (countB !== countA) return countB - countA;
          return a.name.localeCompare(b.name, "id");
        }
        case "sold_desc": {
          const soldA = a.totalSoldThisMonth ?? 0;
          const soldB = b.totalSoldThisMonth ?? 0;
          if (soldB !== soldA) return soldB - soldA;
          return a.name.localeCompare(b.name, "id");
        }
        case "modal_desc": {
          if (b.totalModal !== a.totalModal) return b.totalModal - a.totalModal;
          return a.name.localeCompare(b.name, "id");
        }
        case "payout_desc": {
          if (b.payoutAmountThisMonth !== a.payoutAmountThisMonth) {
            return b.payoutAmountThisMonth - a.payoutAmountThisMonth;
          }
          return a.name.localeCompare(b.name, "id");
        }
      }
    });

    return list;
  }, [investors, searchQuery, sortBy]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-2xl border border-border/60 bg-card/75 p-2.5">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama penitip / barang..."
            className="h-9 rounded-xl bg-background pl-8 pr-8 text-xs sm:text-sm"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Hapus pencarian"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground shrink-0">
            <ArrowUpDown className="size-3.5" />
            Urutkan:
          </span>
          <Select value={sortBy} onValueChange={(val) => setSortBy((val as InvestorSortKey) || "name_asc")}>
            <SelectTrigger className="h-9 w-[215px] rounded-xl bg-background text-xs sm:text-sm font-medium">
              <SelectValue>{sortLabels[sortBy]}</SelectValue>
            </SelectTrigger>
            <SelectContent className="rounded-xl z-[100]">
              {(Object.keys(sortLabels) as InvestorSortKey[]).map((key) => (
                <SelectItem key={key} value={key} className="text-xs sm:text-sm">
                  {sortLabels[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {filteredAndSorted.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredAndSorted.map((investor) => (
            <InvestorCard key={investor.id} investor={investor} />
          ))}
        </div>
      ) : (
        <Card className="border-border/60 bg-card/80">
          <CardContent className="flex min-h-40 flex-col items-center justify-center text-center">
            <p className="font-heading text-lg font-semibold">Tidak ada hasil pencarian</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Coba ubah kata kunci pencarian nama penitip atau produk.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
