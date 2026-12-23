import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { storeProfiles } from "@/db/schema";
import { AppShell } from "@/components/app-shell";
import { getRequestUser } from "@/lib/server/app-service";
import type { Role } from "@/lib/server/rbac";

export const dynamic = "force-dynamic";

const POS_TAGLINE = "Kasir Cepat, Pembukuan Rapi";

async function loadStoreName(workspaceOwnerId: string): Promise<string> {
  try {
    const [profile] = await db
      .select({ storeName: storeProfiles.storeName })
      .from(storeProfiles)
      .where(eq(storeProfiles.userId, workspaceOwnerId))
      .limit(1);
    return profile?.storeName?.trim() || "TokoMu";
  } catch {
    return "TokoMu";
  }
}

export async function generateMetadata(): Promise<Metadata> {
  try {
    const user = await getRequestUser();
    const storeName = await loadStoreName(user.workspaceOwnerId);
    return {
      title: `${storeName} — ${POS_TAGLINE}`,
      description: `${storeName}: ${POS_TAGLINE}.`,
    };
  } catch {
    return {
      title: `TokoMu — ${POS_TAGLINE}`,
      description: `TokoMu: ${POS_TAGLINE}.`,
    };
  }
}

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let role: Role = "pimpinan";
  let storeName = "TokoMu";

  try {
    const user = await getRequestUser();
    role = user.role;
    storeName = await loadStoreName(user.workspaceOwnerId);
  } catch {
    redirect("/auth");
  }

  return (
    <Suspense fallback={null}>
      <AppShell role={role} initialStoreName={storeName}>
        {children}
      </AppShell>
    </Suspense>
  );
}
