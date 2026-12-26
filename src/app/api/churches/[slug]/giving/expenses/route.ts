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

const editExpenseSchema = z.object({
  expenseId: z.string().min(1),
  title: z.string().trim().min(2).max(140).optional(),
  category: z
    .enum(["UTILITIES", "MINISTRY", "MISSIONS", "FACILITY", "EVENTS", "OTHERS"])
    .optional(),
  amount: z.number().positive("Amount must be greater than zero").optional(),
  expenseDate: z.string().optional(),
  notes: z.string().trim().max(400).nullable().optional(),
});

function parseDateOnly(raw?: string): Date {
  if (!raw) return new Date();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return new Date(`${raw}T12:00:00Z`);
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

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
        expenseDate: parseDateOnly(parsed.data.expenseDate),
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

export async function PATCH(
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
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const membership = await getChurchMembership(church.id, user.id);
    if (!canManageFinance(membership?.role)) {
      return NextResponse.json(
        { error: "Only the Senior Pastor or Finance Team can edit expenses." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = editExpenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid expense update" },
        { status: 400 }
      );
    }

    const existing = await prisma.expense.findFirst({
      where: { id: parsed.data.expenseId, churchId: church.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Expense not found." }, { status: 404 });
    }

    const updated = await prisma.expense.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
        ...(parsed.data.category !== undefined
          ? { category: parsed.data.category }
          : {}),
        ...(parsed.data.amount !== undefined
          ? { amount: parsed.data.amount }
          : {}),
        ...(parsed.data.expenseDate
          ? { expenseDate: parseDateOnly(parsed.data.expenseDate) }
          : {}),
        ...(parsed.data.notes !== undefined
          ? { notes: parsed.data.notes || null }
          : {}),
      },
      include: { recordedBy: { select: { id: true, fullName: true } } },
    });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "EXPENSE_EDITED",
      entityType: "Expense",
      entityId: updated.id,
      details: `Edited expense PHP ${updated.amount} — ${updated.title} (${updated.expenseDate.toISOString().slice(0, 10)})`,
    });

    return NextResponse.json({ expense: updated });
  } catch (error) {
    console.error("Edit expense error:", error);
    return NextResponse.json(
      { error: "Failed to update expense." },
      { status: 500 }
    );
  }
}

export async function DELETE(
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
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const membership = await getChurchMembership(church.id, user.id);
    if (!canManageFinance(membership?.role)) {
      return NextResponse.json(
        { error: "Only the Senior Pastor or Finance Team can delete expenses." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const expenseId = searchParams.get("expenseId");
    if (!expenseId) {
      return NextResponse.json({ error: "Missing expenseId" }, { status: 400 });
    }

    const existing = await prisma.expense.findFirst({
      where: { id: expenseId, churchId: church.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Expense not found." }, { status: 404 });
    }

    await prisma.expense.delete({ where: { id: existing.id } });

    await logAudit({
      churchId: church.id,
      actorId: user.id,
      action: "EXPENSE_DELETED",
      entityType: "Expense",
      entityId: existing.id,
      details: `Deleted expense PHP ${existing.amount} — ${existing.title}`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete expense error:", error);
    return NextResponse.json(
      { error: "Failed to delete expense." },
      { status: 500 }
    );
  }
}
