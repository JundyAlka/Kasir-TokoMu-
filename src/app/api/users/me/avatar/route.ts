import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/db/client";
import { isValidAvatarValue } from "@/lib/avatars";
import { handleRouteError } from "@/lib/server/route-error";
import { requireRoutePolicy } from "@/lib/server/route-policy";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { userId } = await requireRoutePolicy("/api/users/me/avatar", "GET");
    const result = await pool.query<{ image: string | null }>(
      `select image from "user" where id = $1 limit 1`,
      [userId]
    );
    return NextResponse.json({ image: result.rows[0]?.image ?? null });
  } catch (error) {
    return handleRouteError(error, "Gagal memuat avatar profil.");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { userId } = await requireRoutePolicy("/api/users/me/avatar", "PATCH");
    const body = (await request.json().catch(() => null)) as { image?: unknown } | null;

    if (!body || !isValidAvatarValue(body.image)) {
      return NextResponse.json(
        { error: "Format avatar tidak valid atau ukuran gambar terlalu besar." },
        { status: 400 }
      );
    }

    const normalized = body.image === "" ? null : body.image;
    await pool.query(
      `update "user" set image = $1, "updatedAt" = now() where id = $2`,
      [normalized, userId]
    );

    return NextResponse.json({ ok: true, image: normalized });
  } catch (error) {
    return handleRouteError(error, "Gagal menyimpan avatar profil.");
  }
}
