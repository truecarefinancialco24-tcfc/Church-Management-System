-- Migration 0009: Volunteer & Sunday Service Roster table
CREATE TABLE IF NOT EXISTS "ServiceRoster" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "churchId" TEXT NOT NULL,
    "serviceDate" TEXT NOT NULL,
    "serviceTitle" TEXT NOT NULL DEFAULT 'Sunday Worship Service',
    "preacher" TEXT,
    "worshipLeader" TEXT,
    "musicians" TEXT,
    "ushers" TEXT,
    "mediaSound" TEXT,
    "kidsMinistry" TEXT,
    "intercessors" TEXT,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ServiceRoster_churchId_fkey" FOREIGN KEY ("churchId") REFERENCES "Church" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ServiceRoster_churchId_serviceDate_idx"
  ON "ServiceRoster"("churchId", "serviceDate");
