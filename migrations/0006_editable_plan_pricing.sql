-- Migration 0006: Editable subscription plan pricing in PlatformSettings
ALTER TABLE "PlatformSettings" ADD COLUMN "basicFreeMonths" INTEGER NOT NULL DEFAULT 6;
ALTER TABLE "PlatformSettings" ADD COLUMN "advanceMonthlyPrice" INTEGER NOT NULL DEFAULT 199;
ALTER TABLE "PlatformSettings" ADD COLUMN "proMonthlyPrice" INTEGER NOT NULL DEFAULT 499;
ALTER TABLE "PlatformSettings" ADD COLUMN "yearlyDiscountPercent" INTEGER NOT NULL DEFAULT 30;
