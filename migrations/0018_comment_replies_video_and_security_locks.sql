-- Comment replies & reactions, Wall video posts, Pastor-assigned Attendance Monitors, and Finance Vault Password
ALTER TABLE "Church" ADD COLUMN "financePasswordHash" TEXT;
ALTER TABLE "ChurchMembership" ADD COLUMN "canTrackAttendance" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ChurchPost" ADD COLUMN "videoUrl" TEXT;
ALTER TABLE "ChurchPostComment" ADD COLUMN "parentCommentId" TEXT;
ALTER TABLE "ChurchPostComment" ADD COLUMN "reactions" TEXT NOT NULL DEFAULT '{}';
