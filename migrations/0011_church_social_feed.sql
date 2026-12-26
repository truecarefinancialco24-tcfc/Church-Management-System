-- Facebook-style Church Community Feed with Moderation (Posts, Likes, Comments)
CREATE TABLE IF NOT EXISTS "ChurchPost" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "churchId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "postType" TEXT NOT NULL DEFAULT 'GENERAL',
    "content" TEXT NOT NULL,
    "imageUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "flagReason" TEXT,
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChurchPost_churchId_fkey" FOREIGN KEY ("churchId") REFERENCES "Church" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ChurchPost_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "ChurchPost_churchId_status_createdAt_idx" ON "ChurchPost"("churchId", "status", "createdAt");

CREATE TABLE IF NOT EXISTS "ChurchPostLike" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "postId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChurchPostLike_postId_fkey" FOREIGN KEY ("postId") REFERENCES "ChurchPost" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ChurchPostLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ChurchPostLike_postId_userId_key" ON "ChurchPostLike"("postId", "userId");
CREATE INDEX IF NOT EXISTS "ChurchPostLike_postId_idx" ON "ChurchPostLike"("postId");

CREATE TABLE IF NOT EXISTS "ChurchPostComment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "postId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChurchPostComment_postId_fkey" FOREIGN KEY ("postId") REFERENCES "ChurchPost" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ChurchPostComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "ChurchPostComment_postId_createdAt_idx" ON "ChurchPostComment"("postId", "createdAt");
