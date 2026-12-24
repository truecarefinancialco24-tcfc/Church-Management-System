-- Migration 0005: Subscription renewal reminder tracking columns on Church
ALTER TABLE "Church" ADD COLUMN "lastReminderStage" TEXT;
ALTER TABLE "Church" ADD COLUMN "lastReminderSentAt" DATETIME;
