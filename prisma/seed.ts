import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const prisma = new PrismaClient();

function makeQrToken(prefix: string) {
  return `${prefix}-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
}

async function main() {
  const passwordHash = await bcrypt.hash("password123", 10);

  // Platform Settings (App Owner's Receiving Accounts for Subscriptions)
  await prisma.platformSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      platformName: "ChurchOne",
      gcashName: "CHURCHONE PLATFORM PH",
      gcashNumber: "0917-000-8899",
      mayaName: "CHURCHONE PLATFORM PH",
      mayaNumber: "0918-000-8899",
      bankName: "BPI",
      bankAccountName: "ChurchOne Technologies Inc.",
      bankAccountNumber: "2041-8890-12",
    },
  });

  // Platform Admin
  await prisma.user.upsert({
    where: { email: "admin@churchone.app" },
    update: {},
    create: {
      email: "admin@churchone.app",
      passwordHash,
      fullName: "ChurchOne Platform Admin",
      isPlatformAdmin: true,
    },
  });

  // =========================================================================
  // CHURCH 1: NEW BORN CHURCH (Tangub City, Misamis Occidental)
  // =========================================================================
  const nbcChurch = await prisma.church.upsert({
    where: { slug: "new-born-church" },
    update: {},
    create: {
      name: "New Born Church",
      slug: "new-born-church",
      tagline: "Together for a Greater Harvest",
      description:
        "Different People. One Mission. Reach • Develop • Deploy. A vibrant Christ-centered church family in Tangub City.",
      primaryColor: "#e5b454",
      accentColor: "#10b981",
      address: "National Highway, Tangub City, Misamis Occidental",
      city: "Tangub City",
      serviceSchedule: "Sundays 9:00 AM & 5:00 PM | Youth Night Fri 6:00 PM",
      contactEmail: "hello@newbornchurch.org",
      contactPhone: "0917-555-0198",
      isVerified: true,
      planTier: "PRO",
      billingCycle: "YEARLY",
      planExpiresAt: new Date(Date.now() + 365 * 86400000),
    },
  });

  const existingNbcSub = await prisma.subscriptionRecord.count({
    where: { churchId: nbcChurch.id },
  });
  if (existingNbcSub === 0) {
    await prisma.subscriptionRecord.create({
      data: {
        churchId: nbcChurch.id,
        planTier: "PRO",
        billingCycle: "YEARLY",
        amount: 4192,
        discountPercent: 30,
        status: "ACTIVE",
        referenceNo: "SUB-NBC-2026-YR",
        expiresAt: new Date(Date.now() + 365 * 86400000),
      },
    });
  }

  const nbcUsersData = [
    {
      email: "pastor.cris@newbornchurch.org",
      fullName: "Ptr. Cris Gonzales",
      phone: "0917-100-0001",
      role: "OWNER",
      memberStatus: "LEADER",
      ageGroup: "ADULT",
      ministryTeam: "Pastoral Team",
      discipleshipStage: 5,
      birthday: "1985-06-12",
      address: "Tangub City",
      familyName: "Gonzales Family",
    },
    {
      email: "maria@newbornchurch.org",
      fullName: "Maria Santos",
      phone: "0917-123-4567",
      role: "TREASURER",
      memberStatus: "LEADER",
      ageGroup: "ADULT",
      ministryTeam: "Worship Team",
      discipleshipStage: 4,
      birthday: "1992-03-15",
      address: "Tangub City",
      familyName: "Santos Family",
    },
    {
      email: "juan@newbornchurch.org",
      fullName: "Juan Dela Cruz",
      phone: "0918-234-5678",
      role: "LEADER",
      memberStatus: "LEADER",
      ageGroup: "ADULT",
      ministryTeam: "Media & Tech",
      discipleshipStage: 5,
      birthday: "1990-08-22",
      address: "Tangub City",
      familyName: "Dela Cruz Family",
    },
    {
      email: "ana@newbornchurch.org",
      fullName: "Ana Garcia",
      phone: "0919-345-6789",
      role: "MEMBER",
      memberStatus: "NEW_BELIEVER",
      ageGroup: "YOUTH",
      ministryTeam: "Ushers & Welcome",
      discipleshipStage: 2,
      birthday: "2003-11-04",
      address: "Tangub City",
      familyName: "Garcia Family",
    },
    {
      email: "pedro@newbornchurch.org",
      fullName: "Pedro Reyes",
      phone: "0920-456-7890",
      role: "MEMBER",
      memberStatus: "ACTIVE",
      ageGroup: "ADULT",
      ministryTeam: "Men's Ministry",
      discipleshipStage: 3,
      birthday: "1988-02-19",
      address: "Tangub City",
      familyName: "Reyes Family",
    },
    {
      email: "christine@newbornchurch.org",
      fullName: "Christine Tan",
      phone: "0921-567-8901",
      role: "LEADER",
      memberStatus: "LEADER",
      ageGroup: "ADULT",
      ministryTeam: "Kids Ministry",
      discipleshipStage: 4,
      birthday: "1994-09-10",
      address: "Tangub City",
      familyName: "Tan Family",
    },
    {
      email: "mark@newbornchurch.org",
      fullName: "Mark Lim",
      phone: "0922-678-9012",
      role: "LEADER",
      memberStatus: "ACTIVE",
      ageGroup: "YOUTH",
      ministryTeam: "Youth Ministry",
      discipleshipStage: 4,
      birthday: "2001-04-27",
      address: "Tangub City",
      familyName: "Lim Family",
    },
    {
      email: "rogelio@newbornchurch.org",
      fullName: "Rogelio Bautista",
      phone: "0923-789-0123",
      role: "MEMBER",
      memberStatus: "IN_DISCIPLESHIP",
      ageGroup: "ADULT",
      ministryTeam: "Hospitality",
      discipleshipStage: 3,
      birthday: "1989-12-03",
      address: "Tangub City",
      familyName: "Bautista Family",
    },
    {
      email: "chloe@newbornchurch.org",
      fullName: "Chloe Mendoza",
      phone: "0924-890-1234",
      role: "MEMBER",
      memberStatus: "NEW_BELIEVER",
      ageGroup: "KIDS",
      ministryTeam: "Kids Choir",
      discipleshipStage: 1,
      birthday: "2015-05-14",
      address: "Tangub City",
      familyName: "Mendoza Family",
    },
  ];

  const nbcMemberships: Record<string, { id: string; userId: string }> = {};

  for (const u of nbcUsersData) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        email: u.email,
        passwordHash,
        fullName: u.fullName,
        phone: u.phone,
      },
    });

    const mem = await prisma.churchMembership.upsert({
      where: { churchId_userId: { churchId: nbcChurch.id, userId: user.id } },
      update: {
        role: u.role,
        memberStatus: u.memberStatus,
        ageGroup: u.ageGroup,
        ministryTeam: u.ministryTeam,
        discipleshipStage: u.discipleshipStage,
        birthday: u.birthday,
        address: u.address,
        familyName: u.familyName,
      },
      create: {
        churchId: nbcChurch.id,
        userId: user.id,
        role: u.role,
        memberStatus: u.memberStatus,
        ageGroup: u.ageGroup,
        ministryTeam: u.ministryTeam,
        discipleshipStage: u.discipleshipStage,
        birthday: u.birthday,
        address: u.address,
        familyName: u.familyName,
        qrToken: makeQrToken("NBC"),
      },
    });

    nbcMemberships[u.email] = { id: mem.id, userId: user.id };
  }

  const pastorCrisId = nbcMemberships["pastor.cris@newbornchurch.org"].userId;
  const mariaUserId = nbcMemberships["maria@newbornchurch.org"].userId;

  // Life Groups for New Born Church
  const existingGroups = await prisma.lifeGroup.count({
    where: { churchId: nbcChurch.id },
  });

  if (existingGroups === 0) {
    const groups = [
      {
        name: "Life Group 1",
        category: "LIFE_GROUP",
        color: "#e5b454",
        leaderName: "Maria Santos",
        schedule: "Wednesdays 7:00 PM",
        description: "Adults & young professionals growing in the Word.",
        memberEmails: [
          "maria@newbornchurch.org",
          "pastor.cris@newbornchurch.org",
          "pedro@newbornchurch.org",
        ],
      },
      {
        name: "Life Group 2",
        category: "LIFE_GROUP",
        color: "#10b981",
        leaderName: "Ana Garcia",
        schedule: "Thursdays 6:30 PM",
        description: "New believers & fellowship circle.",
        memberEmails: ["ana@newbornchurch.org", "rogelio@newbornchurch.org"],
      },
      {
        name: "Life Group 3",
        category: "LIFE_GROUP",
        color: "#3b82f6",
        leaderName: "Juan Dela Cruz",
        schedule: "Fridays 7:00 PM",
        description: "Couples & families Bible study.",
        memberEmails: ["juan@newbornchurch.org", "pedro@newbornchurch.org"],
      },
      {
        name: "Life Group 4",
        category: "LIFE_GROUP",
        color: "#8b5cf6",
        leaderName: "Rogelio Bautista",
        schedule: "Saturdays 5:00 PM",
        description: "Marketplace & outreach cell group.",
        memberEmails: ["rogelio@newbornchurch.org"],
      },
      {
        name: "Youth Group",
        category: "YOUTH",
        color: "#f43f5e",
        leaderName: "Mark Lim",
        schedule: "Fridays 6:00 PM",
        description: "High school & college students ignited for Christ.",
        memberEmails: ["mark@newbornchurch.org", "ana@newbornchurch.org"],
      },
      {
        name: "Kids Ministry",
        category: "KIDS",
        color: "#f97316",
        leaderName: "Christine Tan",
        schedule: "Sundays 9:00 AM",
        description: "Fun Bible stories, worship, and crafts for kids.",
        memberEmails: ["christine@newbornchurch.org", "chloe@newbornchurch.org"],
      },
    ];

    for (const g of groups) {
      const created = await prisma.lifeGroup.create({
        data: {
          churchId: nbcChurch.id,
          name: g.name,
          category: g.category,
          color: g.color,
          leaderName: g.leaderName,
          schedule: g.schedule,
          description: g.description,
        },
      });
      for (const email of g.memberEmails) {
        const mem = nbcMemberships[email];
        if (mem) {
          await prisma.lifeGroupMember.create({
            data: { lifeGroupId: created.id, membershipId: mem.id },
          });
        }
      }
    }
  }

  // Attendance Records across recent Sundays for realistic Analytics Trend
  const existingAttendance = await prisma.attendanceRecord.count({
    where: { churchId: nbcChurch.id },
  });

  if (existingAttendance === 0) {
    const today = new Date();
    const dates = [28, 21, 14, 7, 0].map((daysAgo) => {
      const d = new Date(today.getTime() - daysAgo * 86400000);
      return d.toISOString().slice(0, 10);
    });
    const allMems = Object.values(nbcMemberships);

    for (let wIdx = 0; wIdx < dates.length; wIdx++) {
      const serviceDate = dates[wIdx];
      // Show upward attendance trend across weeks
      const presentCount = Math.min(allMems.length, 5 + wIdx);
      for (let mIdx = 0; mIdx < allMems.length; mIdx++) {
        await prisma.attendanceRecord.create({
          data: {
            churchId: nbcChurch.id,
            membershipId: allMems[mIdx].id,
            serviceDate,
            serviceType: "SUNDAY",
            status: mIdx < presentCount ? "PRESENT" : "ABSENT",
          },
        });
      }
    }
  }

  // Giving Channels, Funds, Donations & Expenses for New Born Church
  const existingNbcChannels = await prisma.givingChannel.count({
    where: { churchId: nbcChurch.id },
  });

  if (existingNbcChannels === 0) {
    const gcash = await prisma.givingChannel.create({
      data: {
        churchId: nbcChurch.id,
        provider: "GCASH",
        label: "New Born Church Official GCash",
        accountName: "NEW BORN CHURCH TANGUB INC.",
        accountNumber: "0917-555-8899",
        instructions:
          "Transfers go 100% directly to New Born Church's official treasury GCash.",
      },
    });

    await prisma.givingChannel.create({
      data: {
        churchId: nbcChurch.id,
        provider: "BANK",
        label: "BDO Church Treasury Account",
        accountName: "New Born Church Tangub City",
        accountNumber: "0048-2019-7731",
        instructions: "Direct InstaPay/PESONet transfer to church treasury.",
      },
    });

    const tithes = await prisma.givingFund.create({
      data: {
        churchId: nbcChurch.id,
        name: "Tithes",
        description: "Faithful 10% tithes supporting church ministry.",
      },
    });
    const offerings = await prisma.givingFund.create({
      data: {
        churchId: nbcChurch.id,
        name: "Offerings",
        description: "Sunday worship and thanksgiving offerings.",
      },
    });
    const loveGifts = await prisma.givingFund.create({
      data: {
        churchId: nbcChurch.id,
        name: "Love Gifts",
        description: "Benevolence, pastoral care, and special love gifts.",
      },
    });
    const missions = await prisma.givingFund.create({
      data: {
        churchId: nbcChurch.id,
        name: "Missions",
        description: "Outreach, church planting, and community missions.",
        goalAmount: 100000,
      },
    });
    const others = await prisma.givingFund.create({
      data: {
        churchId: nbcChurch.id,
        name: "Others",
        description: "Building maintenance and special ministry needs.",
      },
    });

    const now = Date.now();
    await prisma.donation.createMany({
      data: [
        {
          churchId: nbcChurch.id,
          membershipId: nbcMemberships["maria@newbornchurch.org"].id,
          fundId: tithes.id,
          channelId: gcash.id,
          donorName: "Maria Santos",
          amount: 28500,
          referenceNo: "GC-202601-101",
          status: "VERIFIED",
          receiptNo: "NBC-2026-0001",
          verifiedById: mariaUserId,
          verifiedAt: new Date(now - 24 * 86400000),
          createdAt: new Date(now - 24 * 86400000),
        },
        {
          churchId: nbcChurch.id,
          membershipId: nbcMemberships["juan@newbornchurch.org"].id,
          fundId: tithes.id,
          channelId: gcash.id,
          donorName: "Juan Dela Cruz",
          amount: 50000,
          referenceNo: "GC-202601-102",
          status: "VERIFIED",
          receiptNo: "NBC-2026-0002",
          verifiedById: mariaUserId,
          verifiedAt: new Date(now - 17 * 86400000),
          createdAt: new Date(now - 17 * 86400000),
        },
        {
          churchId: nbcChurch.id,
          membershipId: nbcMemberships["pedro@newbornchurch.org"].id,
          fundId: offerings.id,
          channelId: gcash.id,
          donorName: "Pedro Reyes",
          amount: 32400,
          referenceNo: "GC-202601-103",
          status: "VERIFIED",
          receiptNo: "NBC-2026-0003",
          verifiedById: mariaUserId,
          verifiedAt: new Date(now - 10 * 86400000),
          createdAt: new Date(now - 10 * 86400000),
        },
        {
          churchId: nbcChurch.id,
          membershipId: nbcMemberships["christine@newbornchurch.org"].id,
          fundId: loveGifts.id,
          channelId: gcash.id,
          donorName: "Christine Tan",
          amount: 8700,
          referenceNo: "GC-202601-104",
          status: "VERIFIED",
          receiptNo: "NBC-2026-0004",
          verifiedById: mariaUserId,
          verifiedAt: new Date(now - 5 * 86400000),
          createdAt: new Date(now - 5 * 86400000),
        },
        {
          churchId: nbcChurch.id,
          membershipId: nbcMemberships["mark@newbornchurch.org"].id,
          fundId: missions.id,
          channelId: gcash.id,
          donorName: "Mark Lim",
          amount: 4000,
          referenceNo: "GC-202601-105",
          status: "VERIFIED",
          receiptNo: "NBC-2026-0005",
          verifiedById: mariaUserId,
          verifiedAt: new Date(now - 2 * 86400000),
          createdAt: new Date(now - 2 * 86400000),
        },
        {
          churchId: nbcChurch.id,
          membershipId: nbcMemberships["rogelio@newbornchurch.org"].id,
          fundId: others.id,
          channelId: gcash.id,
          donorName: "Rogelio Bautista",
          amount: 2000,
          referenceNo: "GC-202601-106",
          status: "VERIFIED",
          receiptNo: "NBC-2026-0006",
          verifiedById: mariaUserId,
          verifiedAt: new Date(now - 1 * 86400000),
          createdAt: new Date(now - 1 * 86400000),
        },
        {
          churchId: nbcChurch.id,
          membershipId: nbcMemberships["ana@newbornchurch.org"].id,
          fundId: tithes.id,
          channelId: gcash.id,
          donorName: "Ana Garcia",
          amount: 1500,
          referenceNo: "GC-202601-999",
          notes: "December Tithe",
          status: "PENDING",
        },
      ],
    });

    await prisma.expense.createMany({
      data: [
        {
          churchId: nbcChurch.id,
          title: "Sanctuary Electricity & Water Utilities",
          category: "UTILITIES",
          amount: 12400,
          expenseDate: new Date(now - 12 * 86400000),
          notes: "Monthly worship center utility bills",
          recordedById: mariaUserId,
        },
        {
          churchId: nbcChurch.id,
          title: "Youth Night Sound & Fellowship Materials",
          category: "EVENTS",
          amount: 8500,
          expenseDate: new Date(now - 6 * 86400000),
          notes: "Refreshments and worship setup",
          recordedById: mariaUserId,
        },
        {
          churchId: nbcChurch.id,
          title: "Local Missions Outreach Support",
          category: "MISSIONS",
          amount: 11500,
          expenseDate: new Date(now - 3 * 86400000),
          notes: "Barangay feeding & discipleship booklets",
          recordedById: mariaUserId,
        },
      ],
    });
  }

  // Events for New Born Church
  const existingNbcEvents = await prisma.churchEvent.count({
    where: { churchId: nbcChurch.id },
  });
  if (existingNbcEvents === 0) {
    const ev1 = await prisma.churchEvent.create({
      data: {
        churchId: nbcChurch.id,
        title: "Vision: Activated",
        description:
          "Annual Vision Casting & Worship Gathering — uniting every Life Group for a greater harvest!",
        location: "New Born Church Main Sanctuary",
        category: "CONFERENCE",
        startAt: new Date(Date.now() + 3 * 86400000),
      },
    });
    const ev2 = await prisma.churchEvent.create({
      data: {
        churchId: nbcChurch.id,
        title: "Youth Night",
        description:
          "High-energy worship, Word, and games for all youth and campus students.",
        location: "NBC Main Hall",
        category: "YOUTH",
        startAt: new Date(Date.now() + 6 * 86400000),
      },
    });
    await prisma.churchEvent.create({
      data: {
        churchId: nbcChurch.id,
        title: "Encounter Weekend Retreat",
        description: "A life-transforming two-day encounter with God.",
        location: "Tangub Retreat Center",
        category: "DISCIPLESHIP",
        startAt: new Date(Date.now() - 10 * 86400000),
      },
    });

    await prisma.eventRegistration.createMany({
      data: [
        {
          churchId: nbcChurch.id,
          eventId: ev1.id,
          membershipId: nbcMemberships["maria@newbornchurch.org"].id,
        },
        {
          churchId: nbcChurch.id,
          eventId: ev1.id,
          membershipId: nbcMemberships["juan@newbornchurch.org"].id,
        },
        {
          churchId: nbcChurch.id,
          eventId: ev2.id,
          membershipId: nbcMemberships["mark@newbornchurch.org"].id,
        },
      ],
    });
  }

  // Announcements, Prayers & Devotionals for New Born Church
  const existingNbcAnn = await prisma.announcement.count({
    where: { churchId: nbcChurch.id },
  });
  if (existingNbcAnn === 0) {
    await prisma.announcement.createMany({
      data: [
        {
          churchId: nbcChurch.id,
          authorId: pastorCrisId,
          title: "Welcome to New Born Church Management App!",
          content:
            "Together for a Greater Harvest! Stay connected with your Life Group, register for Vision: Activated, track your Discipleship Journey, and give directly to our official church treasury.",
          category: "GENERAL",
          isPinned: true,
        },
        {
          churchId: nbcChurch.id,
          authorId: pastorCrisId,
          title: "Life Group Leaders Huddle — Saturday 4PM",
          content:
            "All Life Group leaders and co-leaders will meet in the main hall for prayer and discipleship alignment.",
          category: "LEADERSHIP",
          isPinned: false,
        },
      ],
    });

    await prisma.prayerRequest.createMany({
      data: [
        {
          churchId: nbcChurch.id,
          authorId: mariaUserId,
          title: "Greater Harvest for Tangub City",
          content:
            "Praying for open hearts and revival in every barangay as our Life Groups reach out this month.",
          visibility: "PUBLIC",
          prayedCount: 18,
        },
        {
          churchId: nbcChurch.id,
          authorId: nbcMemberships["ana@newbornchurch.org"].userId,
          title: "Pastoral Prayer for Family Breakthrough",
          content:
            "Pastor Cris, please pray for peace and healing in our household. Keeping this confidential for the pastoral team.",
          visibility: "PASTORS_ONLY",
          prayedCount: 3,
        },
      ],
    });

    await prisma.devotional.createMany({
      data: [
        {
          churchId: nbcChurch.id,
          authorId: pastorCrisId,
          title: "Together for a Greater Harvest",
          scripture: "Matthew 9:37–38",
          content:
            "Then he said to his disciples, 'The harvest is plentiful but the workers are few. Ask the Lord of the harvest, therefore, to send out workers into his harvest field.' Today, pray for one person in your workplace or neighborhood you can invite to your Life Group.",
          publishedDate: new Date().toISOString().slice(0, 10),
        },
        {
          churchId: nbcChurch.id,
          authorId: pastorCrisId,
          title: "Rooted & Built Up in Christ",
          scripture: "Colossians 2:6–7",
          content:
            "So then, just as you received Christ Jesus as Lord, continue to live your lives in him, rooted and built up in him, strengthened in the faith as you were taught, and overflowing with thankfulness.",
          publishedDate: new Date(Date.now() - 86400000).toISOString().slice(0, 10),
        },
      ],
    });
  }

  // =========================================================================
  // CHURCH 2: GRACE FELLOWSHIP CEBU (Proves true Multi-Tenant Isolation)
  // =========================================================================
  const graceChurch = await prisma.church.upsert({
    where: { slug: "grace-cebu" },
    update: {},
    create: {
      name: "Grace Fellowship Cebu",
      slug: "grace-cebu",
      tagline: "Loving God, Loving People, Serving Cebu",
      description:
        "A welcoming Christ-centered family church in Cebu City gathering every Sunday for worship and discipleship.",
      primaryColor: "#3b82f6",
      accentColor: "#e5b454",
      address: "123 Mango Avenue, Cebu City",
      city: "Cebu City",
      serviceSchedule: "Sundays 9:00 AM (Bisaya) & 11:00 AM (English)",
      contactEmail: "hello@gracecebu.org",
      isVerified: false,
      planTier: "BASIC",
      billingCycle: "MONTHLY",
      planExpiresAt: new Date(Date.now() + 180 * 86400000),
    },
  });

  const pastorGrace = await prisma.user.upsert({
    where: { email: "pastor@gracecebu.org" },
    update: {},
    create: {
      email: "pastor@gracecebu.org",
      passwordHash,
      fullName: "Ptr. Juan Dela Cruz (Cebu)",
      phone: "0917-123-4567",
    },
  });

  await prisma.churchMembership.upsert({
    where: { churchId_userId: { churchId: graceChurch.id, userId: pastorGrace.id } },
    update: {},
    create: {
      churchId: graceChurch.id,
      userId: pastorGrace.id,
      role: "OWNER",
      memberStatus: "LEADER",
      ageGroup: "ADULT",
      ministryTeam: "Pastoral Team",
      discipleshipStage: 5,
      qrToken: makeQrToken("GRC"),
    },
  });

  const existingGraceChannels = await prisma.givingChannel.count({
    where: { churchId: graceChurch.id },
  });
  if (existingGraceChannels === 0) {
    await prisma.givingChannel.create({
      data: {
        churchId: graceChurch.id,
        provider: "GCASH",
        label: "Grace Cebu Official GCash",
        accountName: "GRACE FELLOWSHIP CEBU INC.",
        accountNumber: "0917-888-2026",
        instructions: "Direct to Grace Fellowship Cebu's official GCash account.",
      },
    });
    await prisma.givingFund.create({
      data: {
        churchId: graceChurch.id,
        name: "Tithes & Offerings",
        description: "General church ministry.",
      },
    });
  }

  // Seed one realistic PENDING upgrade request from Grace Fellowship Cebu
  // so Platform Super Admin can test 1-click Approval right away!
  const existingGracePending = await prisma.subscriptionRecord.count({
    where: { churchId: graceChurch.id, status: "PENDING" },
  });
  if (existingGracePending === 0 && graceChurch.planTier === "BASIC") {
    await prisma.subscriptionRecord.create({
      data: {
        churchId: graceChurch.id,
        planTier: "ADVANCE",
        billingCycle: "YEARLY",
        amount: 1672,
        discountPercent: 30,
        status: "PENDING",
        paymentMethod: "GCASH",
        referenceNo: "GC-SUB-20268841",
        submittedByName: "Ptr. Juan Dela Cruz (Cebu)",
      },
    });
  }

  console.log("Seed completed: New Born Church & Grace Fellowship Cebu ready!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
