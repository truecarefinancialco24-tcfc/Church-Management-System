import crypto from "crypto";
import { prisma } from "./prisma";

export type ChurchRole = "OWNER" | "ADMIN" | "TREASURER" | "LEADER" | "MEMBER";

export const CHURCH_ROLES: ChurchRole[] = [
  "OWNER",
  "ADMIN",
  "TREASURER",
  "LEADER",
  "MEMBER",
];

export function canManageChurch(role?: string | null): boolean {
  return role === "OWNER" || role === "ADMIN";
}

export function canManageFinance(role?: string | null): boolean {
  return role === "OWNER" || role === "TREASURER";
}

export function canViewPrivatePrayers(role?: string | null): boolean {
  return role === "OWNER" || role === "ADMIN" || role === "LEADER";
}

export function canPostAnnouncement(role?: string | null): boolean {
  return role === "OWNER" || role === "ADMIN" || role === "LEADER";
}

export function canManageRoles(role?: string | null): boolean {
  return role === "OWNER" || role === "ADMIN";
}

export function canAccessAdmin(role?: string | null): boolean {
  return (
    role === "OWNER" ||
    role === "ADMIN" ||
    role === "TREASURER" ||
    role === "LEADER"
  );
}

export function slugifyChurchName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export function generateMemberQrToken(slug: string): string {
  const prefix = slug.replace(/[^a-z0-9]/gi, "").slice(0, 5).toUpperCase() || "CH";
  const rand = crypto.randomBytes(5).toString("hex").toUpperCase();
  return `${prefix}-${rand}`;
}

export function generateReceiptNumber(slug: string): string {
  const prefix = slug.replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase() || "CHR";
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(1000, 9999);
  return `${prefix}-${year}-${suffix}`;
}

export async function getChurchBySlug(slug: string) {
  return prisma.church.findUnique({
    where: { slug },
  });
}

export async function getChurchMembership(churchId: string, userId: string) {
  return prisma.churchMembership.findUnique({
    where: {
      churchId_userId: { churchId, userId },
    },
  });
}

export async function logAudit(params: {
  churchId: string;
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string;
  details?: string;
}) {
  return prisma.auditLog.create({
    data: {
      churchId: params.churchId,
      actorId: params.actorId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      details: params.details,
    },
  });
}
