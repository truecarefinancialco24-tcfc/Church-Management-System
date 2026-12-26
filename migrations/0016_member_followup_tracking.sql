-- Pastoral Follow-Up Tracking for New Members & Discipleship Journey with Christ
ALTER TABLE "ChurchMembership" ADD COLUMN "followUpStatus" TEXT NOT NULL DEFAULT 'PENDING';
ALTER TABLE "ChurchMembership" ADD COLUMN "lastFollowedUpAt" DATETIME;
ALTER TABLE "ChurchMembership" ADD COLUMN "followedUpByName" TEXT;
ALTER TABLE "ChurchMembership" ADD COLUMN "followUpNotes" TEXT;
