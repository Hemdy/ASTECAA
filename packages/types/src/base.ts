export type UserRole = 'alumni' | 'admin' | 'super_admin';

export interface MemberProfile {
  id: string;
  full_name: string;
  graduation_set: string;
  email: string;
  phone: string | null;
  department?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
}

export interface AdminProfile {
  id: string;
  full_name: string;
  role: UserRole;
  roles?: string[];
  permissions?: string[];
  is_active: boolean;
  email?: string | null;
  phone?: string | null;
  avatar_url?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AdminUserItem {
  id: string;
  name: string;
  email: string;
  avatar: string;
  role: string;
  status: 'active' | 'suspended' | 'pending';
  joined: string;
  lastActive: string;
  events: number;
  posts: number;
}

export interface RolePermissionItem {
  id?: string;
  code?: string;
  role: string;
  description?: string;
  systemManaged?: boolean;
  users: boolean;
  events: boolean;
  gallery: boolean;
  stories: boolean;
  comments: boolean;
  announcements: boolean;
  settings: boolean;
}

export type AdminActivityCategory =
  | 'registration'
  | 'community'
  | 'user'
  | 'event'
  | 'story'
  | 'announcement'
  | 'contact'
  | 'gallery';

export interface AdminActivityItem {
  id: string;
  user: string;
  action: string;
  target: string;
  time: string;
  icon: string;
  category?: AdminActivityCategory;
  detail?: string;
  timestamp?: number;
  createdAt?: string;
  link?: string;
}

export interface DashboardStatsItem {
  totalUsers: number;
  upcomingEvents: number;
  pendingApprovals: number;
  activeElections: number;
  totalVotes: number;
  engagementRate?: number;
  engagedUsersCount?: number;
  inactiveUsersCount?: number;
  growthData: Array<{ label: string; value: number }>;
  engagementData?: Array<{ label: string; value: number }>;
  trafficData?: Array<{ label: string; value: number }>;
  recentActivity?: AdminActivityItem[];
  pendingApprovalsList?: Array<{
    id: string;
    author: string;
    avatar: string;
    page: string;
    message: string;
    date: string;
  }>;
  recentUsers: AdminUserItem[];
  upcomingEventsList: Array<{
    id: string;
    title: string;
    date: string;
    venue: string;
    category: string;
    status: string;
    registered: number;
    capacity: number;
    featured: boolean;
    poster: string;
  }>;
}

export interface InvitationItem {
  id: string;
  email: string;
  roleCode?: string;
  role?: string;
  token: string;
  status: string;
  expiresAt: string;
  createdAt?: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
}

export interface AuthSessionResponse {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    roleCode?: string;
    permissions?: string[];
    status?: string;
  } | null;
}

export interface PendingInvite {
  id: string;
  email: string;
  roleCode?: string;
  role?: string;
  token: string;
  status: string;
  expiresAt: string;
  createdAt?: string;
}

export interface CmsGalleryItem {
  id: string;
  title: string;
  caption?: string | null;
  description?: string | null;
  url: string;
  thumb?: string | null;
  image?: string | null;
  album: string;
  year: number;
  type?: 'photo' | 'video';
  mediaType?: 'photo' | 'video';
  format?: 'photo' | 'video';
  featured: boolean;
  size?: string | null;
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CmsTimelineMilestone {
  id: string;
  year: number;
  title: string;
  subtitle?: string | null;
  story: string;
  description?: string | null;
  quote?: string | null;
  quoteAuthor?: string | null;
  imageUrl?: string | null;
  image?: string | null;
  url?: string | null;
  hasVideo?: boolean;
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CommunityReply {
  id: string;
  messageId: string;
  userId?: string | null;
  author: string;
  email: string;
  avatar?: string | null;
  graduationYear?: string | null;
  message: string;
  createdAt: string;
}

export interface CmsCommunityMessage {
  id: string;
  userId?: string | null;
  author: string;
  email: string;
  phone?: string | null;
  graduationYear?: string | null;
  location?: string | null;
  avatar?: string | null;
  message: string;
  page?: string;
  targetId?: string | null;
  status: 'approved' | 'pending' | 'reported' | 'spam';
  likes: number;
  reports?: number;
  pinned: boolean;
  replies?: CommunityReply[];
  reactions?: Record<string, number>;
  userReactions?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CmsStory {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  category: string;
  cover?: string | null;
  author: string;
  authorAvatar?: string | null;
  status: 'published' | 'draft' | 'archived';
  views: number;
  comments?: number;
  commentsCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CmsAnnouncement {
  id: string;
  title: string;
  body: string;
  date: string;
  status: 'published' | 'scheduled' | 'draft';
  pinned: boolean;
  channel: 'email' | 'push' | 'site';
  createdAt?: string;
  updatedAt?: string;
}

export interface CmsHomepageSettings {
  hero?: {
    headline?: string;
    subheadline?: string;
    tagline?: string;
    primaryBtn?: string;
    secondaryBtn?: string;
    bgImage?: string;
    slides?: CmsHomepageHeroSlide[];
  };
  featured?: {
    eventId?: string;
    stories?: string[];
  };
  sections?: Array<{
    id: string;
    name: string;
    description: string;
    enabled: boolean;
  }>;
  leadership?: CmsHomepageLeader[];
  footer?: {
    mission?: string;
    copyright?: string;
    instagram?: string;
    facebook?: string;
    twitter?: string;
  };
  heroHeadline?: string;
  heroSubheadline?: string;
  heroTagline?: string;
  heroPrimaryBtn?: string;
  heroSecondaryBtn?: string;
  stats?: Array<{ label: string; value: string | number }>;
  featuredEventId?: string;
}

export interface CmsHomepageHeroSlide {
  id: string;
  headline: string;
  subheadline: string;
  tagline: string;
  bgImage: string;
}

export interface CmsHomepageLeader {
  id: string;
  name: string;
  role: string;
  photo: string;
  years: string;
  bio: string;
}

export const DEFAULT_HOMEPAGE_LEADERS: CmsHomepageLeader[] = [
  {
    id: 'o1',
    name: 'Chinedu Okafor',
    role: 'National President',
    photo: '/images/avatar-chinedu.jpg',
    years: '8 years',
    bio: 'Chinedu is a dedicated ASTECAA leader who coordinates alumni activities and works to strengthen the association’s relationship with the school and its members.',
  },
  {
    id: 'o2',
    name: 'Lilian Ogechi Thomas',
    role: 'National Secretary-General',
    photo: '/images/avatar-imelda.jpg',
    years: '6 years',
    bio: 'Lilian has served in alumni leadership and brings strong administrative and organizational experience to ASTECAA, helping coordinate communications, records, and association programmes.',
  },
  {
    id: 'o3',
    name: 'Leesi Stephanie Elekwa',
    role: 'National Vice President',
    photo: '/images/avatar-grace.jpg',
    years: '7 years',
    bio: 'Leesi is passionate about alumni engagement and community building. She supports the executive council in coordinating members, programmes, and initiatives across the association.',
  },
  {
    id: 'o4',
    name: 'Emeka Nwosu',
    role: 'National Treasurer',
    photo: '/images/avatar-emmanuel.jpg',
    years: '5 years',
    bio: 'Emeka oversees financial planning and accountability for the association, supporting ASTECAA programmes and ensuring responsible management of alumni resources.',
  },
];

export const DEFAULT_HOMEPAGE_HERO_SLIDES: CmsHomepageHeroSlide[] = [
  {
    id: 'welcome',
    tagline: 'ASTECAA · Alumni Association',
    headline: 'Reconnect. Celebrate. Give Back.',
    subheadline:
      'The official digital home of ASTECAA alumni — connecting former students, celebrating our shared journey, and building a stronger future together.',
    bgImage: '/images/background.avif',
  },
  {
    id: 'community',
    tagline: 'A Community Across Generations',
    headline: 'Where Every Story Belongs.',
    subheadline:
      'From shared school memories to lifelong friendships, ASTECAA brings alumni together across places and generations.',
    bgImage: '/images/reunion.jpg',
  },
  {
    id: 'future',
    tagline: 'Our Future Together',
    headline: 'Giving Back. Growing Forward.',
    subheadline:
      'Join fellow alumni in creating opportunities, supporting ASTEC, and shaping the next chapter of our shared legacy.',
    bgImage: '/images/lantern-procession.jpg',
  },
];

export interface CmsMediaItem {
  id: string;
  name: string;
  url: string;
  type: string;
  size?: string | null;
  folder: string;
  storageKey?: string | null;
  tags?: string[];
  createdAt?: string;
  date?: string;
}

export interface ContactReply {
  id: string;
  sender: string;
  message: string;
  sentAt: string;
}

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'read' | 'replied' | 'closed';
  replies: ContactReply[];
  createdAt: string;
  updatedAt: string;
}

export interface CmsMediaFolder {
  id: string;
  name: string;
  createdAt: string;
}

export interface AdminNotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link?: string | null;
  read: boolean;
  time?: string;
  createdAt: string;
}

export interface AdminSidebarCounts {
  users: number;
  events: number;
  pendingComments: number;
  newContacts: number;
}

export type AdminSearchCategory =
  | 'events'
  | 'stories'
  | 'users'
  | 'announcements'
  | 'gallery'
  | 'comments'
  | 'contact'
  | 'media'
  | 'elections'
  | 'pages';

export interface AdminSearchResultItem {
  id: string;
  category: AdminSearchCategory;
  title: string;
  subtitle?: string;
  status?: string;
  icon: string;
  route: string;
  queryParams?: Record<string, string>;
}

export interface AdminSearchGroup {
  category: AdminSearchCategory;
  label: string;
  icon: string;
  items: AdminSearchResultItem[];
}

export interface AdminGlobalSearchResponse {
  query: string;
  total: number;
  groups: AdminSearchGroup[];
}


