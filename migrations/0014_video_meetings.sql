-- Online Video Calls & Meetings (Life Groups, Leaders Meetings, Prayer Nights)
CREATE TABLE IF NOT EXISTS "VideoMeeting" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "churchId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'LIFE_GROUP',
    "roomCode" TEXT NOT NULL,
    "hostName" TEXT NOT NULL,
    "scheduledFor" TEXT,
    "defaultEngine" TEXT NOT NULL DEFAULT 'SFU',
    "customLink" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VideoMeeting_churchId_fkey" FOREIGN KEY ("churchId") REFERENCES "Church" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "VideoMeeting_roomCode_key" ON "VideoMeeting"("roomCode");
CREATE INDEX IF NOT EXISTS "VideoMeeting_churchId_isActive_createdAt_idx" ON "VideoMeeting"("churchId", "isActive", "createdAt");
