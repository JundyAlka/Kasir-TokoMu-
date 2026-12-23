import { NextResponse } from "next/server";
import { pool } from "@/db/client";
import { handleRouteError } from "@/lib/server/route-error";
import { listWorkspaceUsers } from "@/lib/server/rbac";
import { requireRoutePolicy } from "@/lib/server/route-policy";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { userId, role, workspaceOwnerId } = await requireRoutePolicy(
      "/api/auth/switchable-users",
      "GET"
    );

    const allUsers = await listWorkspaceUsers(workspaceOwnerId);
    const currentEntry = allUsers.find((u) => u.id === userId);
    let currentUserImage: string | null = currentEntry?.image ?? null;

    if (!currentEntry) {
      const result = await pool.query<{ image: string | null }>(
        `select image from "user" where id = $1 limit 1`,
        [userId]
      );
      currentUserImage = result.rows[0]?.image ?? null;
    }

    const users = allUsers
      .filter((u) => u.id !== userId && u.isActive)
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        image: u.image ?? null,
        role: u.role,
      }));

    return NextResponse.json({ users, currentRole: role, currentUserImage });
  } catch (error) {
    return handleRouteError(error, "Gagal memuat daftar akun.");
  }
}
