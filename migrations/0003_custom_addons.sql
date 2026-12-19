-- Add per-church custom add-on feature flags + FeatureRequest, ChurchSermon, PastoralBooking
ALTER TABLE "Church" ADD COLUMN "customModules" TEXT NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS "FeatureRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "churchId" TEXT NOT NULL,
    "submittedByName" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'CUSTOM_FEATURE',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "budgetNote" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "adminReply" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeatureRequest_churchId_fkey" FOREIGN KEY ("churchId") REFERENCES "Church" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "FeatureRequest_churchId_createdAt_idx" ON "FeatureRequest"("churchId", "createdAt");
CREATE INDEX IF NOT EXISTS "FeatureRequest_status_createdAt_idx" ON "FeatureRequest"("status", "createdAt");

CREATE TABLE IF NOT EXISTS "ChurchSermon" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "churchId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "speaker" TEXT NOT NULL,
    "series" TEXT,
    "videoUrl" TEXT,
    "notes" TEXT,
    "preachedAt" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChurchSermon_churchId_fkey" FOREIGN KEY ("churchId") REFERENCES "Church" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "ChurchSermon_churchId_preachedAt_idx" ON "ChurchSermon"("churchId", "preachedAt");

CREATE TABLE IF NOT EXISTS "PastoralBooking" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "churchId" TEXT NOT NULL,
    "requesterName" TEXT NOT NULL,
    "contactInfo" TEXT,
    "bookingType" TEXT NOT NULL DEFAULT 'COUNSELING',
    "preferredDate" TEXT NOT NULL,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PastoralBooking_churchId_fkey" FOREIGN KEY ("churchId") REFERENCES "Church" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "PastoralBooking_churchId_status_createdAt_idx" ON "PastoralBooking"("churchId", "status", "createdAt");
