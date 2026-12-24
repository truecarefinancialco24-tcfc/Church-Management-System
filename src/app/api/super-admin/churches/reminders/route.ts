import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { maybeSendChurchRenewalReminder } from "@/lib/subscription-alerts";

const reminderSchema = z.object({
  churchId: z.string().min(1).optional(),
  force: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.isPlatformAdmin) {
      return NextResponse.json(
        { error: "Platform Super Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = reminderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    // Single church manual reminder
    if (parsed.data.churchId) {
      const outcome = await maybeSendChurchRenewalReminder(
        parsed.data.churchId,
        { force: parsed.data.force ?? true }
      );
      if (!outcome.sent) {
        return NextResponse.json(
          { error: outcome.reason || "Could not send reminder email.", outcome },
          { status: 400 }
        );
      }
      return NextResponse.json({
        ok: true,
        sentCount: 1,
        outcome,
        message: `Renewal reminder email sent to ${outcome.churchName} (Stage: ${outcome.stage}).`,
      });
    }

    // Batch scan all churches with an expiry date
    const churches = await prisma.church.findMany({
      where: { planExpiresAt: { not: null } },
      select: { id: true },
    });

    const results = [];
    for (const ch of churches) {
      const outcome = await maybeSendChurchRenewalReminder(ch.id, {
        force: Boolean(parsed.data.force),
      });
      results.push(outcome);
    }

    const sentCount = results.filter((r) => r.sent).length;
    return NextResponse.json({
      ok: true,
      checkedCount: churches.length,
      sentCount,
      results,
      message:
        sentCount > 0
          ? `Sent ${sentCount} renewal reminder email${sentCount === 1 ? "" : "s"} out of ${churches.length} church${churches.length === 1 ? "" : "es"} checked.`
          : `Checked ${churches.length} church${churches.length === 1 ? "" : "es"} — no new renewal reminders due right now.`,
    });
  } catch (error) {
    console.error("Super admin renewal reminders error:", error);
    return NextResponse.json(
      { error: "Failed to process renewal reminders." },
      { status: 500 }
    );
  }
}
