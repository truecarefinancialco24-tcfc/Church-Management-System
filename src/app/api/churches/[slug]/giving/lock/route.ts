import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth";
import {
  canManageFinance,
  getChurchBySlug,
  getChurchMembership,
  logAudit,
} from "@/lib/tenant";

export const dynamic = "force-dynamic";

const lockSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UNLOCK"),
    password: z.string().min(1, "Enter Finance Vault password"),
  }),
  z.object({
    action: z.literal("SET_PASSWORD"),
    password: z
      .string()
      .min(4, "Finance password must be at least 4 characters")
      .max(64),
    currentPassword: z.string().optional(),
  }),
  z.object({
    action: z.literal("REMOVE_PASSWORD"),
    currentPassword: z.string().min(1, "Enter current Finance password"),
  }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const church = await getChurchBySlug(slug);
    if (!church) {
      return NextResponse.json({ error: "Church not found." }, { status: 404 });
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const membership = await getChurchMembership(church.id, user.id);
    if (!canManageFinance(membership?.role)) {
      return NextResponse.json(
        { error: "Only the Senior Pastor or Finance Team can access Finances." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = lockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request." },
        { status: 400 }
      );
    }

    if (parsed.data.action === "UNLOCK") {
      if (!church.financePasswordHash) {
        return NextResponse.json({ ok: true, unlocked: true });
      }
      const valid = await verifyPassword(
        parsed.data.password,
        church.financePasswordHash
      );
      if (!valid) {
        return NextResponse.json(
          { error: "Incorrect Finance Vault password." },
          { status: 401 }
        );
      }
      return NextResponse.json({ ok: true, unlocked: true });
    }

    // Setting or removing the Finance Password is STRICTLY Senior Pastor (OWNER) only!
    if (membership?.role !== "OWNER") {
      return NextResponse.json(
        {
          error:
            "Only the Senior Pastor (Church Owner) can set or change the Finance Vault password.",
        },
        { status: 403 }
      );
    }

    if (parsed.data.action === "SET_PASSWORD") {
      if (church.financePasswordHash) {
        if (!parsed.data.currentPassword) {
          return NextResponse.json(
            { error: "Please enter the current Finance Vault password first." },
            { status: 400 }
          );
        }
        const okCurrent = await verifyPassword(
          parsed.data.currentPassword,
          church.financePasswordHash
        );
        if (!okCurrent) {
          return NextResponse.json(
            { error: "Current Finance Vault password is incorrect." },
            { status: 401 }
          );
        }
      }

      const nextHash = await hashPassword(parsed.data.password);
      await prisma.church.update({
        where: { id: church.id },
        data: { financePasswordHash: nextHash },
      });

      await logAudit({
        churchId: church.id,
        actorId: user.id,
        action: "FINANCE_PASSWORD_SET",
        entityType: "Church",
        entityId: church.id,
        details: "Senior Pastor updated the Finance Vault password",
      });

      return NextResponse.json({
        ok: true,
        hasFinancePassword: true,
        message: "Finance Vault password saved! Finances are now password-protected.",
      });
    }

    // REMOVE_PASSWORD
    if (church.financePasswordHash) {
      const okCurrent = await verifyPassword(
        parsed.data.currentPassword,
        church.financePasswordHash
      );
      if (!okCurrent) {
        return NextResponse.json(
          { error: "Current Finance Vault password is incorrect." },
          { status: 401 }
        );
      }
    }

    await prisma.church.update({
      where: { id: church.id },
      data: { financePasswordHash: null },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "FINANCE_PASSWORD_REMOVED",
      entityType: "Church",
      entityId: church.id,
      details: "Senior Pastor removed the Finance Vault password",
    });

    return NextResponse.json({
      ok: true,
      hasFinancePassword: false,
      message: "Finance Vault password removed.",
    });
  } catch (error) {
    console.error("Finance lock error:", error);
    return NextResponse.json(
      { error: "Failed to update Finance Vault lock." },
      { status: 500 }
    );
  }
}
