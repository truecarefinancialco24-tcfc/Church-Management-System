-- Seed Platform Settings (App Owner Subscription Receiving Accounts)
INSERT OR IGNORE INTO "PlatformSettings" (
  "id", "platformName", "gcashName", "gcashNumber", "mayaName", "mayaNumber",
  "bankName", "bankAccountName", "bankAccountNumber", "paymentInstructions", "updatedAt"
) VALUES (
  'default', 'ChurchOne', 'CHURCHONE PLATFORM PH', '0917-000-8899',
  'CHURCHONE PLATFORM PH', '0918-000-8899', 'BPI', 'ChurchOne Technologies Inc.',
  '2041-8890-12',
  'Send the exact subscription amount to our official ChurchOne account below, then submit your reference number and receipt screenshot. Upgrades are activated once verified by the Platform Admin.',
  CURRENT_TIMESTAMP
);

-- Seed Users (all demo passwords = password123)
INSERT OR IGNORE INTO "User" ("id", "email", "passwordHash", "fullName", "phone", "isPlatformAdmin", "createdAt", "updatedAt") VALUES
  ('usr_admin', 'admin@churchone.app', '$2b$10$MFNPNIRd6s8G31SbBSa6PuEHWqKTkLi3bfHMMEzWguHT2FgNoXyk6', 'ChurchOne Platform Admin', NULL, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('usr_cris', 'pastor.cris@newbornchurch.org', '$2b$10$MFNPNIRd6s8G31SbBSa6PuEHWqKTkLi3bfHMMEzWguHT2FgNoXyk6', 'Ptr. Cris Gonzales', '0917-100-0001', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('usr_maria', 'maria@newbornchurch.org', '$2b$10$MFNPNIRd6s8G31SbBSa6PuEHWqKTkLi3bfHMMEzWguHT2FgNoXyk6', 'Maria Santos', '0917-123-4567', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('usr_juan_nbc', 'juan@newbornchurch.org', '$2b$10$MFNPNIRd6s8G31SbBSa6PuEHWqKTkLi3bfHMMEzWguHT2FgNoXyk6', 'Juan Dela Cruz', '0918-234-5678', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('usr_ana', 'ana@newbornchurch.org', '$2b$10$MFNPNIRd6s8G31SbBSa6PuEHWqKTkLi3bfHMMEzWguHT2FgNoXyk6', 'Ana Garcia', '0919-345-6789', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('usr_pedro', 'pedro@newbornchurch.org', '$2b$10$MFNPNIRd6s8G31SbBSa6PuEHWqKTkLi3bfHMMEzWguHT2FgNoXyk6', 'Pedro Reyes', '0920-456-7890', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('usr_christine', 'christine@newbornchurch.org', '$2b$10$MFNPNIRd6s8G31SbBSa6PuEHWqKTkLi3bfHMMEzWguHT2FgNoXyk6', 'Christine Tan', '0921-567-8901', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('usr_mark', 'mark@newbornchurch.org', '$2b$10$MFNPNIRd6s8G31SbBSa6PuEHWqKTkLi3bfHMMEzWguHT2FgNoXyk6', 'Mark Lim', '0922-678-9012', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('usr_rogelio', 'rogelio@newbornchurch.org', '$2b$10$MFNPNIRd6s8G31SbBSa6PuEHWqKTkLi3bfHMMEzWguHT2FgNoXyk6', 'Rogelio Bautista', '0923-789-0123', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('usr_chloe', 'chloe@newbornchurch.org', '$2b$10$MFNPNIRd6s8G31SbBSa6PuEHWqKTkLi3bfHMMEzWguHT2FgNoXyk6', 'Chloe Mendoza', '0924-890-1234', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('usr_ptr_cebu', 'pastor@gracecebu.org', '$2b$10$MFNPNIRd6s8G31SbBSa6PuEHWqKTkLi3bfHMMEzWguHT2FgNoXyk6', 'Ptr. Juan Dela Cruz (Cebu)', '0917-888-2026', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- Seed 2 Multi-Tenant Churches
INSERT OR IGNORE INTO "Church" (
  "id", "name", "slug", "tagline", "description", "primaryColor", "accentColor",
  "address", "city", "serviceSchedule", "contactEmail", "contactPhone",
  "isVerified", "planTier", "billingCycle", "planExpiresAt", "createdAt", "updatedAt"
) VALUES
  (
    'chr_nbc', 'New Born Church', 'new-born-church',
    'Together for a Greater Harvest',
    'Different People. One Mission. Reach • Develop • Deploy. A vibrant Christ-centered church family in Tangub City.',
    '#e5b454', '#10b981',
    'National Highway, Tangub City, Misamis Occidental', 'Tangub City',
    'Sundays 9:00 AM & 5:00 PM | Youth Night Fri 6:00 PM',
    'hello@newbornchurch.org', '0917-555-0198',
    1, 'PRO', 'YEARLY', datetime('now', '+365 days'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  ),
  (
    'chr_grace', 'Grace Fellowship Cebu', 'grace-cebu',
    'Loving God, Loving People, Serving Cebu',
    'A welcoming Christ-centered family church in Cebu City gathering every Sunday for worship and discipleship.',
    '#3b82f6', '#e5b454',
    '123 Mango Avenue, Cebu City', 'Cebu City',
    'Sundays 9:00 AM (Bisaya) & 11:00 AM (English)',
    'hello@gracecebu.org', '(032) 255-0192',
    0, 'BASIC', 'MONTHLY', datetime('now', '+180 days'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  );

-- Seed Church Memberships
INSERT OR IGNORE INTO "ChurchMembership" (
  "id", "churchId", "userId", "role", "memberStatus", "ageGroup",
  "familyName", "birthday", "address", "ministryTeam", "discipleshipStage", "qrToken", "joinedAt"
) VALUES
  ('mem_cris', 'chr_nbc', 'usr_cris', 'OWNER', 'LEADER', 'ADULT', 'Gonzales Family', '1985-06-12', 'Tangub City', 'Pastoral Team', 5, 'NBC-CRIS0001', CURRENT_TIMESTAMP),
  ('mem_maria', 'chr_nbc', 'usr_maria', 'TREASURER', 'LEADER', 'ADULT', 'Santos Family', '1992-03-15', 'Tangub City', 'Worship Team', 4, 'NBC-MARIA002', CURRENT_TIMESTAMP),
  ('mem_juan', 'chr_nbc', 'usr_juan_nbc', 'LEADER', 'LEADER', 'ADULT', 'Dela Cruz Family', '1990-08-22', 'Tangub City', 'Media & Tech', 5, 'NBC-JUAN0003', CURRENT_TIMESTAMP),
  ('mem_ana', 'chr_nbc', 'usr_ana', 'MEMBER', 'NEW_BELIEVER', 'YOUTH', 'Garcia Family', '2003-11-04', 'Tangub City', 'Ushers & Welcome', 2, 'NBC-ANA00004', CURRENT_TIMESTAMP),
  ('mem_pedro', 'chr_nbc', 'usr_pedro', 'MEMBER', 'ACTIVE', 'ADULT', 'Reyes Family', '1988-02-19', 'Tangub City', 'Mens Ministry', 3, 'NBC-PEDRO005', CURRENT_TIMESTAMP),
  ('mem_christine', 'chr_nbc', 'usr_christine', 'LEADER', 'LEADER', 'ADULT', 'Tan Family', '1994-09-10', 'Tangub City', 'Kids Ministry', 4, 'NBC-CHRIS006', CURRENT_TIMESTAMP),
  ('mem_mark', 'chr_nbc', 'usr_mark', 'LEADER', 'ACTIVE', 'YOUTH', 'Lim Family', '2001-04-27', 'Tangub City', 'Youth Ministry', 4, 'NBC-MARK0007', CURRENT_TIMESTAMP),
  ('mem_rogelio', 'chr_nbc', 'usr_rogelio', 'MEMBER', 'IN_DISCIPLESHIP', 'ADULT', 'Bautista Family', '1989-12-03', 'Tangub City', 'Hospitality', 3, 'NBC-ROGEL008', CURRENT_TIMESTAMP),
  ('mem_chloe', 'chr_nbc', 'usr_chloe', 'MEMBER', 'NEW_BELIEVER', 'KIDS', 'Mendoza Family', '2015-05-14', 'Tangub City', 'Kids Choir', 1, 'NBC-CHLOE009', CURRENT_TIMESTAMP),
  ('mem_cebu_ptr', 'chr_grace', 'usr_ptr_cebu', 'OWNER', 'LEADER', 'ADULT', 'Dela Cruz Family', '1986-04-10', 'Cebu City', 'Pastoral Team', 5, 'GRC-JUAN0001', CURRENT_TIMESTAMP);

-- Seed Life Groups
INSERT OR IGNORE INTO "LifeGroup" ("id", "churchId", "name", "category", "color", "leaderName", "schedule", "description", "createdAt") VALUES
  ('lg_1', 'chr_nbc', 'Life Group 1', 'LIFE_GROUP', '#e5b454', 'Maria Santos', 'Wednesdays 7:00 PM', 'Adults & young professionals growing in the Word.', CURRENT_TIMESTAMP),
  ('lg_2', 'chr_nbc', 'Life Group 2', 'LIFE_GROUP', '#10b981', 'Ana Garcia', 'Thursdays 6:30 PM', 'New believers & fellowship circle.', CURRENT_TIMESTAMP),
  ('lg_3', 'chr_nbc', 'Life Group 3', 'LIFE_GROUP', '#3b82f6', 'Juan Dela Cruz', 'Fridays 7:00 PM', 'Couples & families Bible study.', CURRENT_TIMESTAMP),
  ('lg_4', 'chr_nbc', 'Life Group 4', 'LIFE_GROUP', '#8b5cf6', 'Rogelio Bautista', 'Saturdays 5:00 PM', 'Marketplace & outreach cell group.', CURRENT_TIMESTAMP),
  ('lg_youth', 'chr_nbc', 'Youth Group', 'YOUTH', '#f43f5e', 'Mark Lim', 'Fridays 6:00 PM', 'High school & college students ignited for Christ.', CURRENT_TIMESTAMP),
  ('lg_kids', 'chr_nbc', 'Kids Ministry', 'KIDS', '#f97316', 'Christine Tan', 'Sundays 9:00 AM', 'Fun Bible stories, worship, and crafts for kids.', CURRENT_TIMESTAMP),
  ('lg_grc_1', 'chr_grace', 'Cebu Cell Group 1', 'LIFE_GROUP', '#3b82f6', 'Ptr. Juan Dela Cruz (Cebu)', 'Wednesdays 7:00 PM', 'Midweek fellowship in Cebu City.', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO "LifeGroupMember" ("id", "lifeGroupId", "membershipId", "joinedAt") VALUES
  ('lgm_1', 'lg_1', 'mem_maria', CURRENT_TIMESTAMP),
  ('lgm_2', 'lg_1', 'mem_cris', CURRENT_TIMESTAMP),
  ('lgm_3', 'lg_1', 'mem_pedro', CURRENT_TIMESTAMP),
  ('lgm_4', 'lg_2', 'mem_ana', CURRENT_TIMESTAMP),
  ('lgm_5', 'lg_3', 'mem_juan', CURRENT_TIMESTAMP),
  ('lgm_6', 'lg_4', 'mem_rogelio', CURRENT_TIMESTAMP),
  ('lgm_7', 'lg_youth', 'mem_mark', CURRENT_TIMESTAMP),
  ('lgm_8', 'lg_kids', 'mem_christine', CURRENT_TIMESTAMP),
  ('lgm_9', 'lg_kids', 'mem_chloe', CURRENT_TIMESTAMP);

-- Seed Attendance Records (5-week trend)
INSERT OR IGNORE INTO "AttendanceRecord" ("id", "churchId", "membershipId", "serviceDate", "serviceType", "status", "createdAt") VALUES
  ('att_w1_1', 'chr_nbc', 'mem_cris', date('now', '-28 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w1_2', 'chr_nbc', 'mem_maria', date('now', '-28 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w1_3', 'chr_nbc', 'mem_juan', date('now', '-28 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w1_4', 'chr_nbc', 'mem_pedro', date('now', '-28 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w2_1', 'chr_nbc', 'mem_cris', date('now', '-21 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w2_2', 'chr_nbc', 'mem_maria', date('now', '-21 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w2_3', 'chr_nbc', 'mem_juan', date('now', '-21 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w2_4', 'chr_nbc', 'mem_pedro', date('now', '-21 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w2_5', 'chr_nbc', 'mem_christine', date('now', '-21 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w3_1', 'chr_nbc', 'mem_cris', date('now', '-14 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w3_2', 'chr_nbc', 'mem_maria', date('now', '-14 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w3_3', 'chr_nbc', 'mem_juan', date('now', '-14 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w3_4', 'chr_nbc', 'mem_pedro', date('now', '-14 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w3_5', 'chr_nbc', 'mem_christine', date('now', '-14 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w3_6', 'chr_nbc', 'mem_mark', date('now', '-14 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w4_1', 'chr_nbc', 'mem_cris', date('now', '-7 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w4_2', 'chr_nbc', 'mem_maria', date('now', '-7 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w4_3', 'chr_nbc', 'mem_juan', date('now', '-7 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w4_4', 'chr_nbc', 'mem_pedro', date('now', '-7 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w4_5', 'chr_nbc', 'mem_christine', date('now', '-7 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w4_6', 'chr_nbc', 'mem_mark', date('now', '-7 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w4_7', 'chr_nbc', 'mem_ana', date('now', '-7 days'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w5_1', 'chr_nbc', 'mem_cris', date('now'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w5_2', 'chr_nbc', 'mem_maria', date('now'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w5_3', 'chr_nbc', 'mem_juan', date('now'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w5_4', 'chr_nbc', 'mem_pedro', date('now'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w5_5', 'chr_nbc', 'mem_christine', date('now'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w5_6', 'chr_nbc', 'mem_mark', date('now'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w5_7', 'chr_nbc', 'mem_ana', date('now'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP),
  ('att_w5_8', 'chr_nbc', 'mem_chloe', date('now'), 'SUNDAY', 'PRESENT', CURRENT_TIMESTAMP);

-- Seed Direct-to-Church Giving Channels & Funds
INSERT OR IGNORE INTO "GivingChannel" ("id", "churchId", "provider", "label", "accountName", "accountNumber", "instructions", "isActive", "createdAt", "updatedAt") VALUES
  ('ch_nbc_gcash', 'chr_nbc', 'GCASH', 'New Born Church Official GCash', 'NEW BORN CHURCH TANGUB INC.', '0917-555-8899', '100% direct to New Born Church official treasury GCash.', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ch_nbc_bdo', 'chr_nbc', 'BANK', 'BDO Church Treasury Account', 'New Born Church Tangub City', '0048-2019-7731', 'Direct InstaPay/PESONet transfer to church treasury.', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ch_grc_gcash', 'chr_grace', 'GCASH', 'Grace Cebu Official GCash', 'GRACE FELLOWSHIP CEBU INC.', '0917-888-2026', '100% direct to Grace Fellowship Cebu treasury.', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO "GivingFund" ("id", "churchId", "name", "description", "goalAmount", "isActive", "createdAt") VALUES
  ('fnd_tithe', 'chr_nbc', 'Tithes', 'Faithful 10% tithes supporting church ministry.', NULL, 1, CURRENT_TIMESTAMP),
  ('fnd_off', 'chr_nbc', 'Offerings', 'Sunday worship and thanksgiving offerings.', NULL, 1, CURRENT_TIMESTAMP),
  ('fnd_love', 'chr_nbc', 'Love Gifts', 'Benevolence, pastoral care, and special love gifts.', NULL, 1, CURRENT_TIMESTAMP),
  ('fnd_miss', 'chr_nbc', 'Missions', 'Outreach, church planting, and community missions.', 100000, 1, CURRENT_TIMESTAMP),
  ('fnd_other', 'chr_nbc', 'Others', 'Building maintenance and special ministry needs.', NULL, 1, CURRENT_TIMESTAMP),
  ('fnd_grc_1', 'chr_grace', 'Tithes', 'Faithful tithes supporting Grace Fellowship Cebu.', NULL, 1, CURRENT_TIMESTAMP),
  ('fnd_grc_2', 'chr_grace', 'Offerings', 'Sunday offerings.', NULL, 1, CURRENT_TIMESTAMP);

-- Seed Donations & Expenses
INSERT OR IGNORE INTO "Donation" ("id", "churchId", "membershipId", "fundId", "channelId", "donorName", "amount", "currency", "referenceNo", "status", "receiptNo", "verifiedById", "verifiedAt", "createdAt") VALUES
  ('don_1', 'chr_nbc', 'mem_maria', 'fnd_tithe', 'ch_nbc_gcash', 'Maria Santos', 28500, 'PHP', 'GC-202601-101', 'VERIFIED', 'NBC-2026-0001', 'usr_maria', datetime('now', '-24 days'), datetime('now', '-24 days')),
  ('don_2', 'chr_nbc', 'mem_juan', 'fnd_tithe', 'ch_nbc_gcash', 'Juan Dela Cruz', 50000, 'PHP', 'GC-202601-102', 'VERIFIED', 'NBC-2026-0002', 'usr_maria', datetime('now', '-17 days'), datetime('now', '-17 days')),
  ('don_3', 'chr_nbc', 'mem_pedro', 'fnd_off', 'ch_nbc_gcash', 'Pedro Reyes', 32400, 'PHP', 'GC-202601-103', 'VERIFIED', 'NBC-2026-0003', 'usr_maria', datetime('now', '-10 days'), datetime('now', '-10 days')),
  ('don_4', 'chr_nbc', 'mem_christine', 'fnd_love', 'ch_nbc_gcash', 'Christine Tan', 8700, 'PHP', 'GC-202601-104', 'VERIFIED', 'NBC-2026-0004', 'usr_maria', datetime('now', '-5 days'), datetime('now', '-5 days')),
  ('don_5', 'chr_nbc', 'mem_mark', 'fnd_miss', 'ch_nbc_gcash', 'Mark Lim', 4000, 'PHP', 'GC-202601-105', 'VERIFIED', 'NBC-2026-0005', 'usr_maria', datetime('now', '-2 days'), datetime('now', '-2 days')),
  ('don_6', 'chr_nbc', 'mem_rogelio', 'fnd_other', 'ch_nbc_gcash', 'Rogelio Bautista', 2000, 'PHP', 'GC-202601-106', 'VERIFIED', 'NBC-2026-0006', 'usr_maria', datetime('now', '-1 days'), datetime('now', '-1 days')),
  ('don_7', 'chr_nbc', 'mem_ana', 'fnd_tithe', 'ch_nbc_gcash', 'Ana Garcia', 1500, 'PHP', 'GC-202601-999', 'PENDING', NULL, NULL, NULL, CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO "Expense" ("id", "churchId", "title", "category", "amount", "expenseDate", "notes", "recordedById", "createdAt") VALUES
  ('exp_1', 'chr_nbc', 'Sanctuary Electricity & Water Utilities', 'UTILITIES', 12400, datetime('now', '-12 days'), 'Monthly worship center utility bills', 'usr_maria', CURRENT_TIMESTAMP),
  ('exp_2', 'chr_nbc', 'Youth Night Sound & Fellowship Materials', 'EVENTS', 8500, datetime('now', '-6 days'), 'Refreshments and worship setup', 'usr_maria', CURRENT_TIMESTAMP),
  ('exp_3', 'chr_nbc', 'Local Missions Outreach Support', 'MISSIONS', 11500, datetime('now', '-3 days'), 'Barangay feeding & discipleship booklets', 'usr_maria', CURRENT_TIMESTAMP);

-- Seed Events, Announcements, Prayers & Devotionals
INSERT OR IGNORE INTO "ChurchEvent" ("id", "churchId", "title", "description", "location", "category", "startAt", "createdAt") VALUES
  ('ev_1', 'chr_nbc', 'Vision: Activated', 'Annual Vision Casting & Worship Gathering uniting every Life Group for a greater harvest!', 'New Born Church Main Sanctuary', 'CONFERENCE', datetime('now', '+3 days'), CURRENT_TIMESTAMP),
  ('ev_2', 'chr_nbc', 'Youth Night', 'High-energy worship, Word, and games for all youth and campus students.', 'NBC Main Hall', 'YOUTH', datetime('now', '+6 days'), CURRENT_TIMESTAMP),
  ('ev_3', 'chr_nbc', 'Encounter Weekend Retreat', 'A life-transforming two-day encounter with God.', 'Tangub Retreat Center', 'DISCIPLESHIP', datetime('now', '-10 days'), CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO "Announcement" ("id", "churchId", "authorId", "title", "content", "category", "isPinned", "createdAt", "updatedAt") VALUES
  ('ann_1', 'chr_nbc', 'usr_cris', 'Welcome to New Born Church Management App!', 'Together for a Greater Harvest! Stay connected with your Life Group, register for Vision: Activated, track your Discipleship Journey, and give directly to our official church treasury.', 'GENERAL', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ann_2', 'chr_nbc', 'usr_cris', 'Life Group Leaders Huddle — Saturday 4PM', 'All Life Group leaders and co-leaders will meet in the main hall for prayer and discipleship alignment.', 'LEADERSHIP', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO "PrayerRequest" ("id", "churchId", "authorId", "title", "content", "visibility", "isAnonymous", "isAnswered", "prayedCount", "createdAt", "updatedAt") VALUES
  ('pr_1', 'chr_nbc', 'usr_maria', 'Greater Harvest for Tangub City', 'Praying for open hearts and revival in every barangay as our Life Groups reach out this month.', 'PUBLIC', 0, 0, 18, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('pr_2', 'chr_nbc', 'usr_ana', 'Pastoral Prayer for Family Breakthrough', 'Pastor Cris, please pray for peace and healing in our household. Keeping this confidential for the pastoral team.', 'PASTORS_ONLY', 0, 0, 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO "Devotional" ("id", "churchId", "authorId", "title", "scripture", "content", "publishedDate", "createdAt") VALUES
  ('dev_1', 'chr_nbc', 'usr_cris', 'Together for a Greater Harvest', 'Matthew 9:37-38', 'Then he said to his disciples, The harvest is plentiful but the workers are few. Ask the Lord of the harvest, therefore, to send out workers into his harvest field. Today, pray for one person in your workplace or neighborhood you can invite to your Life Group.', date('now'), CURRENT_TIMESTAMP),
  ('dev_2', 'chr_nbc', 'usr_cris', 'Rooted & Built Up in Christ', 'Colossians 2:6-7', 'So then, just as you received Christ Jesus as Lord, continue to live your lives in him, rooted and built up in him, strengthened in the faith as you were taught, and overflowing with thankfulness.', date('now', '-1 days'), CURRENT_TIMESTAMP);

-- Seed Subscriptions (Affordable Ministry Pricing: Pro Yearly ₱4,192 / Advance Yearly ₱1,672 -30%)
INSERT OR IGNORE INTO "SubscriptionRecord" (
  "id", "churchId", "planTier", "billingCycle", "amount", "discountPercent",
  "status", "paymentMethod", "referenceNo", "submittedByName", "startsAt", "expiresAt", "createdAt"
) VALUES
  ('sub_nbc_pro', 'chr_nbc', 'PRO', 'YEARLY', 4192, 30, 'ACTIVE', 'GCASH', 'SUB-NBC-2026-YR', 'Ptr. Cris Gonzales', CURRENT_TIMESTAMP, datetime('now', '+365 days'), CURRENT_TIMESTAMP),
  ('sub_grc_pending', 'chr_grace', 'ADVANCE', 'YEARLY', 1672, 30, 'PENDING', 'GCASH', 'GC-SUB-20268841', 'Ptr. Juan Dela Cruz (Cebu)', CURRENT_TIMESTAMP, NULL, CURRENT_TIMESTAMP);
