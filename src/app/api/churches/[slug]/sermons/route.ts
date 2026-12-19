import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  canPostAnnouncement,
  getChurchBySlug,
  getChurchMembership,
} from "@/lib/tenant";
import { parseCustomModules } from "@/lib/custom-modules";

const sermonSchema = z.object({
  title: z.string().trim().min(3, "Sermon title is required").max(160),
  speaker: z.string().trim().min(2, "Speaker name is required").max(100),
  series: z.string().trim().max(100).optional(),
  videoUrl: z.string().trim().max(400).optional(),
  notes: z.string().trim().max(4000).optional(),
  preachedAt: z.string().trim().min(4).max(30),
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

  const modules = parseCustomModules(church.customModules);
  if (!modules.sermonsHub) {
    return NextResponse.json(
      { error: "Sermons & Livestream Hub add-on is not enabled for this church." },
      { status: 403 }
    );
  }

  const sermons = await prisma.churchSermon.findMany({
    where: { churchId: church.id },
    orderBy: { preachedAt: "desc" },
  });

  return NextResponse.json({ sermons });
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

    const modules = parseCustomModules(church.customModules);
    if (!modules.sermonsHub) {
      return NextResponse.json(
        { error: "Sermons & Livestream Hub add-on is not enabled for this church." },
        { status: 403 }
      );
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const membership = await getChurchMembership(church.id, user.id);
    if (!canPostAnnouncement(membership?.role)) {
      return NextResponse.json(
        { error: "Only Pastors, Admins, and Leaders can add sermons." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = sermonSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid sermon details" },
        { status: 400 }
      );
    }

    const sermon = await prisma.churchSermon.create({
      data: {
        churchId: church.id,
        title: parsed.data.title,
        speaker: parsed.data.speaker,
        series: parsed.data.series || null,
        videoUrl: parsed.data.videoUrl || null,
        notes: parsed.data.notes || null,
        preachedAt: parsed.data.preachedAt,
      },
    });

    return NextResponse.json({ sermon }, { status: 201 });
  } catch (error) {
    console.error("Create sermon error:", error);
    return NextResponse.json({ error: "Failed to publish sermon." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const church = await getChurchBySlug(slug);
  if (!church) {
    return NextResponse.json({ error: "Church not found." }, { status: 404 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getChurchMembership(church.id, user.id);
  if (!canPostAnnouncement(membership?.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  await prisma.churchSermon.deleteMany({
    where: { id, churchId: church.id },
  });

  return NextResponse.json({ ok: true });
}
