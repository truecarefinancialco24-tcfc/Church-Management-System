-- Migration 0007: Church account lifecycle status (ACTIVE | FROZEN | ARCHIVED)
ALTER TABLE "Church" ADD COLUMN "accountStatus" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Church" ADD COLUMN "statusReason" TEXT;
