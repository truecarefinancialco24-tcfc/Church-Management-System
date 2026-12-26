-- User moderation statuses (ACTIVE | PENDING | RESTRICTED | BLOCKED) & platform approval toggle
ALTER TABLE "User" ADD COLUMN "accountStatus" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "User" ADD COLUMN "statusReason" TEXT;
ALTER TABLE "PlatformSettings" ADD COLUMN "requireUserApproval" BOOLEAN NOT NULL DEFAULT false;
