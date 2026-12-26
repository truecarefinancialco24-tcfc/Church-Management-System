import type { CustomModulesConfig } from "@/lib/custom-modules";
import type { ReactionType } from "@/lib/post-utils";

export type AppScreen =
  | "home"
  | "wall"
  | "members"
  | "groups"
  | "events"
  | "attendance"
  | "finances"
  | "reports"
  | "more"
  | "announcements"
  | "prayers"
  | "devotionals"
  | "qrid"
  | "billing"
  | "security"
  | "sermons"
  | "bookings"
  | "requests"
  | "roster"
  | "certificates"
  | "messages"
  | "video";

export interface ChurchInfo {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  vision: string | null;
  mission: string | null;
  churchGoal: string | null;
  coreValues: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  primaryColor: string;
  accentColor: string;
  address: string | null;
  city: string | null;
  serviceSchedule: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  isVerified: boolean;
  planTier: string;
  billingCycle: string;
  planExpiresAt: string | null;
  accountStatus: string;
  statusReason: string | null;
  hasFinancePassword?: boolean;
  customModules: CustomModulesConfig;
}

export interface PlatformPaymentSettings {
  platformName: string;
  gcashName: string;
  gcashNumber: string;
  mayaName: string;
  mayaNumber: string;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  paymentInstructions: string;
  basicFreeMonths: number;
  advanceMonthlyPrice: number;
  proMonthlyPrice: number;
  yearlyDiscountPercent: number;
}

export interface SubscriptionRecordItem {
  id: string;
  planTier: string;
  billingCycle: string;
  amount: number;
  discountPercent: number;
  status: string;
  paymentMethod: string;
  referenceNo: string | null;
  proofUrl: string | null;
  reviewNote: string | null;
  createdAt: string;
  expiresAt: string | null;
}

export interface MemberItem {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  role: string;
  ministryTitle: string | null;
  memberStatus: string;
  ageGroup: string;
  familyName: string | null;
  birthday: string | null;
  address: string | null;
  ministryTeam: string | null;
  discipleshipStage: number;
  discipleshipHealth: string;
  discipleshipNotes: string | null;
  followUpStatus: string;
  lastFollowedUpAt: string | null;
  followedUpByName: string | null;
  followUpNotes: string | null;
  canTrackAttendance: boolean;
  invitedByMembershipId: string | null;
  qrToken: string;
  joinedAt: string;
  lifeGroups: Array<{ id: string; name: string; color: string; category: string }>;
  recentAttendance: Array<{ serviceDate: string; serviceType: string; status: string }>;
}

export interface LifeGroupItem {
  id: string;
  name: string;
  category: string;
  color: string;
  leaderName: string | null;
  schedule: string | null;
  description: string | null;
  memberIds: string[];
  memberNames: string[];
}

export interface AttendanceItem {
  membershipId: string;
  serviceDate: string;
  serviceType: string;
  status: string;
}

export interface EventItem {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  category: string;
  eventKind: string;
  goalTarget: string | null;
  progressPercent: number;
  posterUrl: string | null;
  startAt: string;
  registeredCount: number;
  isRegistered: boolean;
}

export interface GivingChannelItem {
  id: string;
  provider: string;
  label: string;
  accountName: string;
  accountNumber: string;
  instructions: string | null;
  qrImageUrl: string | null;
}

export interface GivingFundItem {
  id: string;
  name: string;
  description: string | null;
  goalAmount: number | null;
  raisedAmount: number;
}

export interface DonationItem {
  id: string;
  donorName: string;
  amount: number;
  currency: string;
  referenceNo: string | null;
  proofUrl: string | null;
  notes: string | null;
  status: string;
  receiptNo: string | null;
  createdAt: string;
  fundId: string;
  fundName: string;
  channelLabel: string;
  membershipId: string | null;
}

export interface ExpenseItem {
  id: string;
  title: string;
  category: string;
  amount: number;
  expenseDate: string;
  notes: string | null;
  recordedByName: string | null;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  content: string;
  category: string;
  isPinned: boolean;
  authorName: string;
  createdAt: string;
}

export interface PrayerItem {
  id: string;
  title: string | null;
  content: string;
  visibility: string;
  isAnonymous: boolean;
  prayedCount: number;
  createdAt: string;
  authorName: string;
  hasPrayed: boolean;
}

export interface DevotionalItem {
  id: string;
  title: string;
  scripture: string;
  content: string;
  publishedDate: string;
  authorName: string;
}

export interface ChurchSermonItem {
  id: string;
  title: string;
  speaker: string;
  series: string | null;
  videoUrl: string | null;
  notes: string | null;
  isLive: boolean;
  preachedAt: string;
  createdAt: string;
}

export interface PastoralBookingItem {
  id: string;
  requesterName: string;
  contactInfo: string | null;
  bookingType: string;
  preferredDate: string;
  notes: string | null;
  status: string;
  createdAt: string;
}

export interface FeatureRequestItem {
  id: string;
  submittedByName: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  budgetNote: string | null;
  status: string;
  adminReply: string | null;
  createdAt: string;
}

export interface ServiceRosterItem {
  id: string;
  serviceDate: string;
  serviceTitle: string;
  preacher: string | null;
  worshipLeader: string | null;
  musicians: string | null;
  ushers: string | null;
  mediaSound: string | null;
  kidsMinistry: string | null;
  intercessors: string | null;
  notes: string | null;
  createdAt: string;
}

export interface ChurchPostCommentItem {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  parentCommentId: string | null;
  content: string;
  reactions: Record<string, ReactionType>;
  createdAt: string;
}

export interface ChurchPostItem {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  authorTitle: string | null;
  postType: string;
  content: string;
  imageUrl: string | null;
  imageUrls: string[];
  videoUrl: string | null;
  status: string;
  flagReason: string | null;
  isPinned: boolean;
  createdAt: string;
  likeCount: number;
  hasLiked: boolean;
  myReaction: ReactionType | null;
  reactions: Record<ReactionType, number>;
  comments: ChurchPostCommentItem[];
}

export interface MemberWarningItem {
  id: string;
  membershipId: string;
  issuedByName: string;
  source: string;
  category: string;
  reason: string;
  acknowledgedAt: string | null;
  createdAt: string;
}

export interface ChatRoomItem {
  id: string;
  kind: string;
  name: string | null;
  createdById: string;
  updatedAt: string;
  members: Array<{
    userId: string;
    fullName: string;
    avatarUrl: string | null;
  }>;
  lastMessage: {
    id: string;
    senderId: string;
    senderName: string;
    content: string;
    createdAt: string;
  } | null;
}

export interface ChatMessageItem {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl: string | null;
  content: string;
  imageUrl?: string | null;
  replyToId?: string | null;
  replyToSnippet?: string | null;
  reactions?: Record<string, string>;
  isDeleted?: boolean;
  createdAt: string;
}

export interface VideoMeetingItem {
  id: string;
  title: string;
  category: string;
  roomCode: string;
  hostName: string;
  scheduledFor: string | null;
  defaultEngine: string;
  customLink: string | null;
  isActive: boolean;
  createdById: string;
  createdAt: string;
}

export interface Permissions {
  isOwner: boolean;
  canAccessAdmin: boolean;
  canManageChurch: boolean;
  canManageFinance: boolean;
  canTrackAttendance: boolean;
  canPostAnnouncement: boolean;
  canViewPrivatePrayers: boolean;
}
