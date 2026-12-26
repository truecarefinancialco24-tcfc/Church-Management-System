import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import {
  formatDisplayPhone,
  getSmsStatus,
  normalizePhoneNumber,
  sendTestSms,
} from "@/lib/sms";

const testSmsSchema = z.object({
  phone: z.string().trim().min(7, "Please enter a valid mobile number"),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || !user.isPlatformAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const status = getSmsStatus();
  if (!status.configured) {
    return NextResponse.json(
      {
        error:
          "Android SMS Gateway is not connected yet. Add SMSGATE_USERNAME and SMSGATE_PASSWORD in Cloudflare Workers → Settings → Variables and Secrets first.",
      },
      { status: 400 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const parsed = testSmsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please enter a valid PH mobile number (e.g., 0936-730-1620)." },
      { status: 400 }
    );
  }

  const normalized = normalizePhoneNumber(parsed.data.phone);
  if (!normalized) {
    return NextResponse.json(
      { error: "Invalid mobile number format. Example: 0936-730-1620" },
      { status: 400 }
    );
  }

  const result = await sendTestSms(normalized);
  if (!result.sent) {
    return NextResponse.json(
      { error: result.error || "Failed to send test SMS." },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    provider: result.provider,
    message: `Test SMS queued via ${result.provider} to ${formatDisplayPhone(
      normalized
    )}! Check your phone inbox in a few seconds.`,
  });
}
