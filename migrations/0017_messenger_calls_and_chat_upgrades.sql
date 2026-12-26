-- Messenger-style ChatMessage upgrades (delete/unsend, reactions, replies, photos) + Real-time Ringing CallSignal
ALTER TABLE "ChatMessage" ADD COLUMN "imageUrl" TEXT;
ALTER TABLE "ChatMessage" ADD COLUMN "replyToId" TEXT;
ALTER TABLE "ChatMessage" ADD COLUMN "replyToSnippet" TEXT;
ALTER TABLE "ChatMessage" ADD COLUMN "reactions" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "ChatMessage" ADD COLUMN "isDeleted" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "CallSignal" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "churchId" TEXT NOT NULL,
  "chatRoomId" TEXT,
  "callerId" TEXT NOT NULL,
  "callerName" TEXT NOT NULL,
  "callerAvatarUrl" TEXT,
  "calleeId" TEXT,
  "roomTitle" TEXT NOT NULL,
  "videoRoomCode" TEXT NOT NULL,
  "callType" TEXT NOT NULL DEFAULT 'VIDEO',
  "status" TEXT NOT NULL DEFAULT 'RINGING',
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CallSignal_churchId_fkey" FOREIGN KEY ("churchId") REFERENCES "Church" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "CallSignal_churchId_status_createdAt_idx" ON "CallSignal"("churchId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "CallSignal_calleeId_status_createdAt_idx" ON "CallSignal"("calleeId", "status", "createdAt");
