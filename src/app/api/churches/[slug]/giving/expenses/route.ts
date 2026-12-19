import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canManageFinance,
  getChurchBySlug,
  getChurchMembership,
  logAudit,
} from "@/lib/tenant";

const expenseSchema = z.object({
  title: z.string().trim().min(2, "Expense title is required").max(140),
  category: z
    .enum(["UTILITIES", "MINISTRY", "MISSIONS", "FACILITY", "EVENTS", "OTHERS"])
    .default("MINISTRY"),
  amount: z.number().positive("Amount must be greater than zero"),
  expenseDate: z.string().optional(),
  notes: z.string().trim().max(400).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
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
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const expenses = await prisma.expense.findMany({
    where: { churchId: church.id },
    include: { recordedBy: { select: { id: true, fullName: true } } },
    orderBy: { expenseDate: "desc" },
  });

  return NextResponse.json({ expenses });
}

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
        { error: "Only the Senior Pastor / Owner or Treasurer can record expenses." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = expenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid expense" },
        { status: 400 }
      );
    }

    const expense = await prisma.expense.create({
      data: {
        churchId: church.id,
        title: parsed.data.title,
        category: parsed.data.category,
        amount: parsed.data.amount,
        expenseDate: parsed.data.expenseDate ? new Date(parsed.data.expenseDate) : new Date(),
        notes: parsed.data.notes || null,
        recordedById: user.id,
      },
      include: { recordedBy: { select: { id: true, fullName: true } } },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "EXPENSE_RECORDED",
      entityType: "Expense",
      entityId: expense.id,
      details: `Recorded expense PHP ${expense.amount} — ${expense.title} (${expense.category})`,
    });

    return NextResponse.json({ expense }, { status: 201 });
  } catch (error) {
    console.error("Create expense error:", error);
    return NextResponse.json({ error: "Failed to record expense." }, { status: 500 });
  }
}
