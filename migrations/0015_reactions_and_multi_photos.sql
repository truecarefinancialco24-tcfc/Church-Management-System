-- Multi-photo posts + Facebook-style reactions (LIKE, HEART, HUG, PRAYER, FUNNY)
ALTER TABLE "ChurchPost" ADD COLUMN "imageUrls" TEXT;
ALTER TABLE "ChurchPostLike" ADD COLUMN "reaction" TEXT NOT NULL DEFAULT 'LIKE';
