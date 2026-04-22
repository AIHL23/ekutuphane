export interface BookChapter {
  id: string;
  title: string;
  content: string;
  pageNumber: number;
  createdAt: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  isbn: string;
  category: string;
  addedDate: string;
  publisher: string;
  pageCount: number;
  status: 'Available' | 'Loaned';
  reservedBy?: string;
  reservationDate?: string;
  coverImage?: string;
  coverEmoji?: string;
  chapters?: BookChapter[];
  description?: string;
}

export interface StudentBiometricCredential {
  id: string;
  mode: 'fingerprint' | 'face' | 'platform';
  label: string;
  credentialId: string;
  publicKey?: string;
  counter?: number;
  transports?: string[];
  deviceType?: 'fingerprint' | 'face' | 'platform';
  createdAt: string;
  lastUsedAt?: string;
}

export interface StudentAppearanceSettings {
  theme?: 'light' | 'dark';
  accentColor?: 'blue' | 'purple' | 'pink' | 'emerald';
  roundedStyle?: 'soft' | 'rounded' | 'sharp';
  showAnimations?: boolean;
  highContrast?: boolean;
}

export interface StudentAccountSettings {
  emailVisibility?: 'private' | 'followers' | 'school' | 'public';
  studentNumberVisibility?: 'private' | 'followers' | 'school' | 'public';
  showReadingStats?: boolean;
  showSavedPostsOnProfile?: boolean;
  allowProfileSuggestions?: boolean;
}

export interface StudentPrivacySettings {
  profileVisibility?: 'private' | 'followers' | 'school' | 'public';
  showActivityStatus?: boolean;
  showFollowers?: boolean;
  showFollowing?: boolean;
  allowTagging?: boolean;
  allowMentions?: boolean;
  allowPostComments?: boolean;
  allowBookComments?: boolean;
}

export interface StudentNotificationSettings {
  likes?: boolean;
  comments?: boolean;
  follows?: boolean;
  messages?: boolean;
  announcements?: boolean;
  moderation?: boolean;
  soundEffects?: boolean;
  pushEnabled?: boolean;
  pushPermission?: NotificationPermission | 'unsupported';
  pushEndpoint?: string;
  pushDeviceLabel?: string;
  lastPushSubscribedAt?: string;
  lastPushUnsubscribedAt?: string;
}

export interface StudentMessagingSettings {
  allowDMsFrom?: 'followers' | 'school' | 'everyone';
  showMessagePreview?: boolean;
  showReadReceipts?: boolean;
  allowReplies?: boolean;
  allowMessageReactions?: boolean;
  showActiveInInbox?: boolean;
  saveConversationHistory?: boolean;
}

export interface StudentReadingSettings {
  compactMode?: boolean;
  largerText?: boolean;
  dyslexiaFriendly?: boolean;
  reduceMotion?: boolean;
  autoOpenComments?: boolean;
  rememberLastRead?: boolean;
  showReadingStreak?: boolean;
}

export interface StudentWriterSettings {
  writerMode?: boolean;
  autoSaveDrafts?: boolean;
  allowBookComments?: boolean;
  showDraftHints?: boolean;
  publishToFeedOnRelease?: boolean;
  defaultBookVisibility?: 'followers' | 'school' | 'public';
}

export interface StudentSafetySettings {
  filterSensitiveContent?: boolean;
  hideReportedContentPreview?: boolean;
  restrictUnknownInteractions?: boolean;
  loginAlerts?: boolean;
  reviewTaggedContent?: boolean;
  cameraPermission?: PermissionState | 'unsupported' | 'unknown';
  microphonePermission?: PermissionState | 'unsupported' | 'unknown';
  lastMediaPermissionCheckedAt?: string;
}

export interface StudentSupportSettings {
  helpTips?: boolean;
  statusUpdates?: boolean;
  betaFeatures?: boolean;
}

export interface StudentSettings {
  appearance?: StudentAppearanceSettings;
  account?: StudentAccountSettings;
  privacy?: StudentPrivacySettings;
  notifications?: StudentNotificationSettings;
  messaging?: StudentMessagingSettings;
  reading?: StudentReadingSettings;
  writer?: StudentWriterSettings;
  safety?: StudentSafetySettings;
  support?: StudentSupportSettings;
}

export interface Student {
  id: string;
  name: string;
  studentNumber: string;
  grade: string;
  email: string;
  phone: string;
  password?: string;
  isFirstLogin?: boolean;
  kvkkAccepted?: boolean;
  avatar?: string;
  theme?: 'light' | 'dark';
  isBanned?: boolean;
  banReason?: string;
  followingIds?: string[];
  followerIds?: string[];
  savedPostIds?: string[];
  role?: 'student' | 'teacher';
  teacherId?: string;
  temporaryPassword?: string;
  biometricEnabled?: boolean;
  fingerprintEnabled?: boolean;
  faceIdEnabled?: boolean;
  biometricLabel?: string;
  webAuthnCredentialId?: string;
  webAuthnPublicKey?: string;
  webAuthnCounter?: number;
  webAuthnTransports?: string[];
  webAuthnDeviceType?: 'fingerprint' | 'face' | 'platform';
  biometricCredentials?: StudentBiometricCredential[];
  settings?: StudentSettings;
}

export interface Post {
  id: string;
  authorId: string;
  content: string;
  timestamp: string;
  likes: string[];
  comments: Comment[];
  isAIApproved: boolean;
  taggedBookId?: string;
  virtualBookId?: string;
  chapterId?: string;
}

export interface Comment {
  id: string;
  authorId: string;
  text: string;
  timestamp: string;
  isAIApproved?: boolean;
}

export type NotificationType =
  | 'follow'
  | 'message'
  | 'like'
  | 'comment'
  | 'ai_rejected'
  | 'report_created'
  | 'report_resolved'
  | 'post_approved';

export interface Notification {
  id: string;
  userId: string;
  senderId: string;
  type: NotificationType;
  postId?: string;
  text: string;
  isRead: boolean;
  timestamp: string;
}

export interface MessageReaction {
  userId: string;
  emoji: string;
}

export interface Message {
  id: string;
  senderId: string;
  receiverId: string;
  text: string;
  timestamp: string;
  replyToId?: string;
  isDeleted?: boolean;
  readAt?: string;
  seenAt?: string;
  hiddenForUserIds?: string[];
  reactions?: MessageReaction[];
  isReported?: boolean;
  reportedByIds?: string[];
  reportIds?: string[];
}

export interface Loan {
  id: string;
  bookId: string;
  studentId: string;
  loanDate: string;
  dueDate: string;
  returnDate?: string;
  status: 'Active' | 'Returned' | 'Overdue';
}

export interface VirtualBookChapter {
  id: string;
  title: string;
  content: string;
  pageNumber?: number;
  wordCount: number;
  readTime?: string;
  createdAt: string;
  isDraft: boolean;
  views?: number;
  comments?: Comment[];
}

export interface VirtualBook {
  id: string;
  authorId: string;
  title: string;
  description?: string;
  genre?: string;
  tags?: string[];
  coverEmoji?: string;
  coverImage?: string;
  chapters: VirtualBookChapter[];
  isPublished: boolean;
  isDraft?: boolean;
  createdAt: string;
  updatedAt?: string;
  publishedAt?: string;
  readCount: number;
  likes: string[];
  comments?: Comment[];
  views: number;
  playlists?: string[];
  achievements?: string[];
  status: 'draft' | 'published' | 'hiatus' | 'completed';
}

export type ReportTargetType =
  | 'post'
  | 'post_comment'
  | 'virtual_book'
  | 'virtual_book_chapter'
  | 'virtual_book_comment'
  | 'virtual_book_chapter_comment'
  | 'student_account'
  | 'dm_message'
  | 'dm_conversation';

export type ReportStatus = 'pending' | 'under_review' | 'resolved' | 'dismissed';

export type ReportReason =
  | 'spam'
  | 'hakaret'
  | 'zorbalik'
  | 'tehdit'
  | 'taciz'
  | 'uygunsuz_dil'
  | 'dolandiricilik'
  | 'diger';

export interface AIAnalysisResult {
  summary: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  categories: string[];
  suggestedAction: 'allow' | 'review' | 'hide' | 'delete' | 'warn';
  confidence: number;
  reasoning: string;
  analyzedAt: string;
}

export interface ModerationSettings {
  id: 'moderation_settings';
  autoModerationEnabled: boolean;
  analyzePosts: boolean;
  analyzeVirtualBooks: boolean;
  analyzeDMReports: boolean;
  threshold: 'low' | 'medium' | 'high' | 'critical';
  autoAction: 'flag' | 'reject';
  adminNotifications: boolean;
  virtualBookMode: 'strict' | 'sexual_only';
}
export interface Report {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reporterId: string;
  reportedUserId?: string;
  reason: ReportReason;
  description?: string;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
  aiAnalysis?: AIAnalysisResult;
  targetSnapshot?: {
    text?: string;
    title?: string;
    content?: string;
    authorId?: string;
    messageIds?: string[];
    conversation?: Message[];
    metadata?: Record<string, any>;
  };
  moderatorNotes?: string;
  resolvedBy?: string;
  resolutionAction?: 'approved' | 'dismissed' | 'warned' | 'hidden' | 'deleted';
}

export interface Announcement {
  id: 'announcement';
  text: string;
  title: string;
}

export type View =
  | 'dashboard'
  | 'books'
  | 'students'
  | 'loans'
  | 'ai-assistant'
  | 'student-dashboard'
  | 'announcements'
  | 'moderation';
