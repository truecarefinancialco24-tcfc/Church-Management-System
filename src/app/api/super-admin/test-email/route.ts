import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getMailerStatus, sendTestEmail } from "@/lib/mailer";

const testEmailSchema = z.object({
  toEmail: z.string().trim().email().optional(),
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
    const parsed = testEmailSchema.safeParse(body);
    const targetEmail =
      (parsed.success && parsed.data.toEmail) || user.email;

    const status = getMailerStatus();
    if (!status.configured) {
      return NextResponse.json(
        {
          error:
            "BREVO_API_KEY is not set yet. Add it in Cloudflare Dashboard → Workers → church-one → Settings → Variables and Secrets.",
          status,
        },
        { status: 400 }
      );
    }

    const result = await sendTestEmail(targetEmail);
    if (!result.sent) {
      return NextResponse.json(
        {
          error: result.error || "Brevo rejected the test email.",
          status,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      toEmail: targetEmail,
      messageId: result.messageId,
      message: `Test email sent to ${targetEmail}! Check your Inbox (or Spam folder).`,
    });
  } catch (error) {
    console.error("Super admin test email error:", error);
    return NextResponse.json(
      { error: "Failed to send test email." },
      { status: 500 }
    );
  }
}
