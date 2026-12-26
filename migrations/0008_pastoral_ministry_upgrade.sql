-- Migration 0008: Vision/Mission/Goals/Core Values, Ministry Titles & Downline Tree, Events Goals & Plans, Live Services
ALTER TABLE "Church" ADD COLUMN "vision" TEXT;
ALTER TABLE "Church" ADD COLUMN "mission" TEXT;
ALTER TABLE "Church" ADD COLUMN "churchGoal" TEXT;
ALTER TABLE "Church" ADD COLUMN "coreValues" TEXT;

ALTER TABLE "ChurchMembership" ADD COLUMN "ministryTitle" TEXT;
ALTER TABLE "ChurchMembership" ADD COLUMN "invitedByMembershipId" TEXT;
CREATE INDEX IF NOT EXISTS "ChurchMembership_churchId_invitedByMembershipId_idx"
  ON "ChurchMembership"("churchId", "invitedByMembershipId");

ALTER TABLE "ChurchEvent" ADD COLUMN "eventKind" TEXT NOT NULL DEFAULT 'EVENT';
ALTER TABLE "ChurchEvent" ADD COLUMN "goalTarget" TEXT;
ALTER TABLE "ChurchEvent" ADD COLUMN "progressPercent" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "ChurchSermon" ADD COLUMN "isLive" INTEGER NOT NULL DEFAULT 0;
