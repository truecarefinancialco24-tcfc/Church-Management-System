-- Discipleship Growth Tracker (GROWING | STAGNANT | STOPPED + pastoral growth notes)
ALTER TABLE "ChurchMembership" ADD COLUMN "discipleshipHealth" TEXT NOT NULL DEFAULT 'GROWING';
ALTER TABLE "ChurchMembership" ADD COLUMN "discipleshipNotes" TEXT;
