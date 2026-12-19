import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const churchCount = await prisma.church.count();
    return NextResponse.json({
      ok: true,
      app: "ChurchOne",
      database: "connected",
      churches: churchCount,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Health check error:", error);
    return NextResponse.json(
      { ok: false, app: "ChurchOne", database: "error" },
      { status: 500 }
    );
  }
}
