
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Book, Student, Loan, Announcement, Message, Post, Notification, Comment, BookChapter, ReportReason, ModerationSettings, VirtualBook, VirtualBookChapter } from '../types';
import { storageService } from '../services/storageService';
import { moderateText } from '../services/geminiService';
import {
  getCameraPermissionState,
  getCurrentPushSubscriptionEndpoint,
  getMicrophonePermissionState,
  getNotificationPermissionState,
  isPushSupported,
  requestCameraPermission,
  requestMicrophonePermission,
  sendPushNotification,
  subscribeUserToPush,
  unsubscribeUserFromPush
} from '../services/pushNotificationService';
import { isWebAuthnSupported, registerBiometricCredential } from '../services/webauthnService';

interface StudentDashboardProps {
  student: Student;
  books: Book[];
  loans: Loan[];
  allStudents: Student[];
  posts: Post[];
  notifications: Notification[];
  announcement: Announcement;
  onLogout: () => void;
  onUpdateProfile: (updatedStudent: Student) => Promise<void>;
  onCreatePost: (content: string, taggedBookId?: string, virtualBookId?: string, chapterId?: string) => Promise<void>;
  onUpdatePost: (post: Post, newComment?: Comment) => Promise<void>;
  onSendMessage: (msg: Message) => Promise<void>;
  onUpdateMessage: (msg: Message) => Promise<void>;
  onSendNotification: (notify: Notification) => Promise<void>;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onToggleFollow: (targetId: string, isFollowing: boolean) => Promise<void>;
  getMessages: () => Promise<Message[]>;
  getNotifications: () => Promise<Notification[]>;
  refreshPosts: () => Promise<void>;
  onUpdateBook: (book: Book) => Promise<void>;
  virtualBooks: VirtualBook[];
  onSaveVirtualBook: (book: VirtualBook) => Promise<void>;
  onDeleteVirtualBook: (bookId: string) => Promise<void>;
  moderationSettings?: Partial<ModerationSettings>;
  onReportContent?: (payload: {
    targetType:
      | 'post'
      | 'post_comment'
      | 'virtual_book'
      | 'virtual_book_chapter'
      | 'virtual_book_comment'
      | 'virtual_book_chapter_comment'
      | 'student_account'
      | 'dm_message'
      | 'dm_conversation';
    targetId: string;
    reason: ReportReason;
    description?: string;
    reportedUserId?: string;
    snapshot?: any;
  }) => Promise<void>;
}

const virtualBookGenres = ['Macera', 'Bilim Kurgu', 'Fantastik', 'Roman', 'Tarih', 'Kişisel Gelişim', 'Şiir', 'Diğer'];
const ADMIN_CHAT_ID = 'system';

const StudentDashboard: React.FC<StudentDashboardProps> = ({ 
  student, books, loans, allStudents, posts, notifications, announcement, 
  onLogout, onUpdateProfile, onCreatePost, onUpdatePost, onSendMessage, onUpdateMessage,
  onSendNotification, onMarkNotificationRead, onToggleFollow, getMessages, 
  getNotifications, refreshPosts, onUpdateBook, virtualBooks, onSaveVirtualBook, 
  onDeleteVirtualBook, moderationSettings, onReportContent
}) => {
  const [activeTab, setActiveTab] = useState<'home' | 'search' | 'add' | 'dm' | 'profile' | 'notifications' | 'view-profile' | 'catalog' | 'discover' | 'book-detail' | 'read-chapter' | 'book-edit' | 'virtual-books' | 'create-book' | 'write-chapter'>('home');
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [readingChapter, setReadingChapter] = useState<BookChapter | VirtualBookChapter | null>(null);
  const [bookSearchQuery, setBookSearchQuery] = useState<string>('');
  const [isDarkMode, setIsDarkMode] = useState(student.theme === 'dark');
  const [newPassword, setNewPassword] = useState('');
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [biometricBusy, setBiometricBusy] = useState<'fingerprint' | 'face' | null>(null);
  const [biometricStatus, setBiometricStatus] = useState('');
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const [cameraPermission, setCameraPermission] = useState<PermissionState | 'unsupported' | 'unknown'>('unknown');
  const [microphonePermission, setMicrophonePermission] = useState<PermissionState | 'unsupported' | 'unknown'>('unknown');
  const [pushEndpoint, setPushEndpoint] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatus, setPushStatus] = useState('');
  const [mediaPermissionBusy, setMediaPermissionBusy] = useState<'camera' | 'microphone' | null>(null);
  const [mediaPermissionStatus, setMediaPermissionStatus] = useState('');
  
  // Sosyal Özellikler State
  const [searchTerm, setSearchTerm] = useState('');
  const [dmSearchTerm, setDmSearchTerm] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [postInput, setPostInput] = useState('');
  const [commentInput, setCommentInput] = useState('');
  const [activePostIdForComments, setActivePostIdForComments] = useState<string | null>(null);
  const [isPosting, setIsPosting] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsSection, setSettingsSection] = useState<
    'overview' |
    'appearance' |
    'account' |
    'privacy' |
    'notifications' |
    'messaging' |
    'reading' |
    'writer' |
    'safety' |
    'support'
  >('overview');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [discoverSection, setDiscoverSection] = useState<'all' | 'people' | 'books' | 'virtual-books'>('all');
  const [taggedBookId, setTaggedBookId] = useState<string>('');
  const [bookSearchText, setBookSearchText] = useState<string>('');
  const [showPreviewId, setShowPreviewId] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
  const [showMessageActions, setShowMessageActions] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [selectedConversationStudentId, setSelectedConversationStudentId] = useState<string | null>(null);
  const [showConversationActions, setShowConversationActions] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    targetType:
      | 'post'
      | 'post_comment'
      | 'virtual_book'
      | 'virtual_book_chapter'
      | 'virtual_book_comment'
      | 'virtual_book_chapter_comment'
      | 'student_account'
      | 'dm_message'
      | 'dm_conversation';
    targetId: string;
    reportedUserId?: string;
    title: string;
    previewText?: string;
    snapshot?: any;
  } | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>('spam');
  const [reportDescription, setReportDescription] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [socialListModal, setSocialListModal] = useState<{
    title: string;
    userIds: string[];
    emptyText: string;
  } | null>(null);
  const [virtualBookCommentInput, setVirtualBookCommentInput] = useState('');
  const [virtualChapterCommentInputs, setVirtualChapterCommentInputs] = useState<Record<string, string>>({});
  
  const chatEndRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<number | null>(null);

  const [myVirtualBooks, setMyVirtualBooks] = useState<VirtualBook[]>(virtualBooks);
  const [selectedVirtualBook, setSelectedVirtualBook] = useState<VirtualBook | null>(null);
  const [searchVirtualQuery, setSearchVirtualQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState<string | null>(null);
  const [newBookTitle, setNewBookTitle] = useState('');
  const [newBookDesc, setNewBookDesc] = useState('');
  const [newBookGenre, setNewBookGenre] = useState('');
  const [newBookTags, setNewBookTags] = useState<string[]>([]);
  const [newBookEmoji, setNewBookEmoji] = useState('📖');
  const [newBookCover, setNewBookCover] = useState('');
  const [chapterTitle, setChapterTitle] = useState('');
  const [chapterContent, setChapterContent] = useState('');
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);

  const ownedVirtualBooks = myVirtualBooks.filter(book => book.authorId === student.id);
  const publicVirtualBooks = myVirtualBooks.filter(book => {
    const isOwner = book.authorId === student.id;
    const hasAnyChapter = (book.chapters || []).length > 0;
    const hasPublishedChapter = (book.chapters || []).some(chapter => chapter.isDraft !== true);
    const isPublished = book.isPublished === true || book.status === 'published';
    const hasVisibleContent = isPublished || hasPublishedChapter || hasAnyChapter;

    return isOwner || hasVisibleContent;
  });
  const categories = Array.from(new Set(books.map(b => b.category).filter(Boolean)));
  const trendingVirtualBooks = [...publicVirtualBooks]
    .sort((a, b) => (b.views + b.readCount + b.likes.length) - (a.views + a.readCount + a.likes.length))
    .slice(0, 10);
  const playlists = Array.from(new Set(ownedVirtualBooks.flatMap(b => b.playlists || [])));
  const rawStudentSettings = (student as any).settings || {};

  useEffect(() => {
    setMyVirtualBooks(virtualBooks);
  }, [virtualBooks]);

  useEffect(() => {
    if (!selectedVirtualBook) return;
    const updatedSelectedBook = myVirtualBooks.find(book => book.id === selectedVirtualBook.id);
    if (updatedSelectedBook) {
      setSelectedVirtualBook(updatedSelectedBook);
    }
  }, [myVirtualBooks, selectedVirtualBook]);

  useEffect(() => {
    if (!selectedVirtualBook || activeTab !== 'write-chapter') return;
    const draftRaw = localStorage.getItem(`emaihl_draft_${student.id}_${selectedVirtualBook.id}`);
    if (!draftRaw) return;

    try {
      const draft = JSON.parse(draftRaw);
      setChapterTitle(draft.title || '');
      setChapterContent(draft.content || '');
      setActiveChapterId(draft.chapterId || null);
    } catch (error) {
      console.error('Taslak okunamadı:', error);
    }
  }, [activeTab, selectedVirtualBook, student.id]);

  useEffect(() => {
    if (
      activeTab !== 'write-chapter' ||
      !selectedVirtualBook ||
      (rawStudentSettings.writer?.autoSaveDrafts ?? true) === false
    ) {
      return;
    }

    if (!chapterTitle.trim() && !chapterContent.trim()) return;

    const timeout = window.setTimeout(() => {
      localStorage.setItem(
        `emaihl_draft_${student.id}_${selectedVirtualBook.id}`,
        JSON.stringify({
          bookId: selectedVirtualBook.id,
          chapterId: activeChapterId,
          title: chapterTitle,
          content: chapterContent
        })
      );
    }, 800);

    return () => window.clearTimeout(timeout);
  }, [
    activeTab,
    selectedVirtualBook,
    activeChapterId,
    chapterTitle,
    chapterContent,
    student.id,
    rawStudentSettings.writer?.autoSaveDrafts
  ]);

  useEffect(() => {
    if (activeTab !== 'read-chapter' || !readingChapter || (rawStudentSettings.reading?.rememberLastRead ?? true) === false) {
      return;
    }

    try {
      localStorage.setItem(
        `emaihl_last_read_${student.id}`,
        JSON.stringify({
          chapterId: readingChapter.id,
          chapterTitle: readingChapter.title,
          bookId: selectedBook?.id || selectedVirtualBook?.id || null,
          bookTitle: selectedBook?.title || selectedVirtualBook?.title || '',
          bookType: selectedBook ? 'physical' : 'virtual',
          savedAt: new Date().toISOString()
        })
      );
    } catch (error) {
      console.error('Son okunan bölüm kaydedilemedi:', error);
    }
  }, [
    activeTab,
    readingChapter,
    selectedBook,
    selectedVirtualBook,
    student.id,
    rawStudentSettings.reading?.rememberLastRead
  ]);

  const formatCompactNumber = (value: number) => {
    const safeValue = Number.isFinite(Number(value)) ? Number(value) : 0;
    return safeValue.toLocaleString('tr-TR');
  };

  const mergedStudentSettings = {
    account: {
      emailVisibility: rawStudentSettings.account?.emailVisibility ?? 'private',
      studentNumberVisibility: rawStudentSettings.account?.studentNumberVisibility ?? 'followers',
      showReadingStats: rawStudentSettings.account?.showReadingStats ?? true,
      showSavedPostsOnProfile: rawStudentSettings.account?.showSavedPostsOnProfile ?? false,
      allowProfileSuggestions: rawStudentSettings.account?.allowProfileSuggestions ?? true
    },
    privacy: {
      profileVisibility: rawStudentSettings.privacy?.profileVisibility ?? 'school',
      showActivityStatus: rawStudentSettings.privacy?.showActivityStatus ?? true,
      showFollowers: rawStudentSettings.privacy?.showFollowers ?? true,
      showFollowing: rawStudentSettings.privacy?.showFollowing ?? true,
      allowTagging: rawStudentSettings.privacy?.allowTagging ?? true,
      allowMentions: rawStudentSettings.privacy?.allowMentions ?? true,
      allowPostComments: rawStudentSettings.privacy?.allowPostComments ?? true,
      allowBookComments: rawStudentSettings.privacy?.allowBookComments ?? true
    },
    notifications: {
      likes: rawStudentSettings.notifications?.likes ?? true,
      comments: rawStudentSettings.notifications?.comments ?? true,
      follows: rawStudentSettings.notifications?.follows ?? true,
      messages: rawStudentSettings.notifications?.messages ?? true,
      announcements: rawStudentSettings.notifications?.announcements ?? true,
      moderation: rawStudentSettings.notifications?.moderation ?? true,
      soundEffects: rawStudentSettings.notifications?.soundEffects ?? false
    },
    messaging: {
      allowDMsFrom: rawStudentSettings.messaging?.allowDMsFrom ?? 'followers',
      showMessagePreview: rawStudentSettings.messaging?.showMessagePreview ?? true,
      showReadReceipts: rawStudentSettings.messaging?.showReadReceipts ?? true,
      allowReplies: rawStudentSettings.messaging?.allowReplies ?? true,
      allowMessageReactions: rawStudentSettings.messaging?.allowMessageReactions ?? true,
      showActiveInInbox: rawStudentSettings.messaging?.showActiveInInbox ?? true,
      saveConversationHistory: rawStudentSettings.messaging?.saveConversationHistory ?? true
    },
    reading: {
      compactMode: rawStudentSettings.reading?.compactMode ?? false,
      largerText: rawStudentSettings.reading?.largerText ?? false,
      dyslexiaFriendly: rawStudentSettings.reading?.dyslexiaFriendly ?? false,
      reduceMotion: rawStudentSettings.reading?.reduceMotion ?? false,
      autoOpenComments: rawStudentSettings.reading?.autoOpenComments ?? false,
      rememberLastRead: rawStudentSettings.reading?.rememberLastRead ?? true,
      showReadingStreak: rawStudentSettings.reading?.showReadingStreak ?? true
    },
    writer: {
      writerMode: rawStudentSettings.writer?.writerMode ?? false,
      autoSaveDrafts: rawStudentSettings.writer?.autoSaveDrafts ?? true,
      allowBookComments: rawStudentSettings.writer?.allowBookComments ?? true,
      showDraftHints: rawStudentSettings.writer?.showDraftHints ?? true,
      publishToFeedOnRelease: rawStudentSettings.writer?.publishToFeedOnRelease ?? true,
      defaultBookVisibility: rawStudentSettings.writer?.defaultBookVisibility ?? 'school'
    },
    appearance: {
      theme: rawStudentSettings.appearance?.theme ?? student.theme ?? 'light',
      accentColor: rawStudentSettings.appearance?.accentColor ?? 'blue',
      roundedStyle: rawStudentSettings.appearance?.roundedStyle ?? 'soft',
      showAnimations: rawStudentSettings.appearance?.showAnimations ?? true,
      highContrast: rawStudentSettings.appearance?.highContrast ?? false
    },
    safety: {
      filterSensitiveContent: rawStudentSettings.safety?.filterSensitiveContent ?? true,
      hideReportedContentPreview: rawStudentSettings.safety?.hideReportedContentPreview ?? true,
      restrictUnknownInteractions: rawStudentSettings.safety?.restrictUnknownInteractions ?? false,
      loginAlerts: rawStudentSettings.safety?.loginAlerts ?? true,
      reviewTaggedContent: rawStudentSettings.safety?.reviewTaggedContent ?? false
    },
    support: {
      helpTips: rawStudentSettings.support?.helpTips ?? true,
      statusUpdates: rawStudentSettings.support?.statusUpdates ?? true,
      betaFeatures: rawStudentSettings.support?.betaFeatures ?? false
    }
  };

  const persistStudentSettings = async (nextSettings: typeof mergedStudentSettings) => {
    await onUpdateProfile({
      ...student,
      theme: nextSettings.appearance.theme === 'dark' ? 'dark' : 'light',
      settings: nextSettings as any
    } as Student);
  };

  const updateSettingsGroup = async <K extends keyof typeof mergedStudentSettings>(
    group: K,
    patch: Partial<(typeof mergedStudentSettings)[K]>
  ) => {
    const nextSettings = {
      ...mergedStudentSettings,
      [group]: {
        ...mergedStudentSettings[group],
        ...patch
      }
    };

    if (group === 'appearance' && Object.prototype.hasOwnProperty.call(patch, 'theme')) {
      setIsDarkMode((patch as any).theme === 'dark');
    }

    if (group === 'reading' && Object.prototype.hasOwnProperty.call(patch, 'rememberLastRead') && !(patch as any).rememberLastRead) {
      localStorage.removeItem(`emaihl_last_read_${student.id}`);
    }

    await persistStudentSettings(nextSettings);
  };

  const profileVisibilityLabelMap: Record<string, string> = {
    private: 'Gizli',
    followers: 'Takipçiler',
    school: 'Okul',
    public: 'Herkes'
  };
  const dmPermissionLabelMap: Record<string, string> = {
    followers: 'Takipçiler',
    school: 'Okul',
    everyone: 'Herkes'
  };

  const getProfileVisibilityLabel = (value: string) => profileVisibilityLabelMap[value] || 'Okul';
  const getDmPermissionLabel = (value: string) => dmPermissionLabelMap[value] || 'Takipçiler';

  const settingsCategories = [
    {
      key: 'appearance',
      emoji: '🎨',
      title: 'Görünüm',
      description: 'Tema, hareketler ve arayüz stili',
      badge: isDarkMode ? 'Koyu' : 'Açık'
    },
    {
      key: 'account',
      emoji: '👤',
      title: 'Hesap',
      description: 'Profil, şifre ve hesap görünürlüğü',
      badge: student.grade
    },
    {
      key: 'privacy',
      emoji: '🔒',
      title: 'Gizlilik',
      description: 'Profilünü ve etkinliğini kimler görebilir',
      badge: getProfileVisibilityLabel(mergedStudentSettings.privacy.profileVisibility)
    },
    {
      key: 'notifications',
      emoji: '🔔',
      title: 'Bildirimler',
      description: 'Beğeni, yorum ve sistem uyarıları',
      badge: 'Canlı'
    },
    {
      key: 'messaging',
      emoji: '💬',
      title: 'Mesajlaşma',
      description: 'DM erişimi, önizleme ve sohbet tercihleri',
      badge: getDmPermissionLabel(mergedStudentSettings.messaging.allowDMsFrom)
    },
    {
      key: 'reading',
      emoji: '📚',
      title: 'Okuma',
      description: 'Metin boyutu, odak ve akıcı okuma',
      badge: mergedStudentSettings.reading.largerText ? 'Büyük yazı' : 'Standart'
    },
    {
      key: 'writer',
      emoji: '✍️',
      title: 'Yazar Araçları',
      description: 'Taslak, yayın ve sanal kitap tercihleri',
      badge: ownedVirtualBooks.length > 0 ? `${ownedVirtualBooks.length} kitap` : 'Hazır'
    },
    {
      key: 'safety',
      emoji: '🛡️',
      title: 'Güvenlik',
      description: 'İçerik filtreleri ve hesap koruması',
      badge: 'Koruma'
    },
    {
      key: 'support',
      emoji: '🆘',
      title: 'Destek',
      description: 'Yardım, ipuçları ve uygulama durumu',
      badge: 'Merkez'
    }
  ] as const;

  const activeAccentColor = mergedStudentSettings.appearance.accentColor;
  const highContrastEnabled = mergedStudentSettings.appearance.highContrast;
  const animationsEnabled = mergedStudentSettings.appearance.showAnimations && !mergedStudentSettings.reading.reduceMotion;
  const compactReadingMode = mergedStudentSettings.reading.compactMode;
  const largerReadingText = mergedStudentSettings.reading.largerText;
  const showFollowersPublicly = mergedStudentSettings.privacy.showFollowers;
  const showFollowingPublicly = mergedStudentSettings.privacy.showFollowing;
  const showReadingStatsPublicly = mergedStudentSettings.account.showReadingStats;
  const showSavedPostsOnProfile = mergedStudentSettings.account.showSavedPostsOnProfile;
  const filterSensitiveContent = mergedStudentSettings.safety.filterSensitiveContent;
  const hideSensitivePreview = mergedStudentSettings.safety.hideReportedContentPreview;

  const currentAccentTheme = {
    blue: {
      solid: 'bg-blue-600 text-white',
      soft: isDarkMode ? 'bg-blue-500/15 text-blue-300 border-blue-500/30' : 'bg-blue-50 text-blue-700 border-blue-100',
      text: 'text-blue-500',
      ring: 'ring-blue-500/30',
      button: 'from-blue-600 to-indigo-600'
    },
    purple: {
      solid: 'bg-purple-600 text-white',
      soft: isDarkMode ? 'bg-purple-500/15 text-purple-300 border-purple-500/30' : 'bg-purple-50 text-purple-700 border-purple-100',
      text: 'text-purple-500',
      ring: 'ring-purple-500/30',
      button: 'from-purple-600 to-fuchsia-600'
    },
    pink: {
      solid: 'bg-pink-600 text-white',
      soft: isDarkMode ? 'bg-pink-500/15 text-pink-300 border-pink-500/30' : 'bg-pink-50 text-pink-700 border-pink-100',
      text: 'text-pink-500',
      ring: 'ring-pink-500/30',
      button: 'from-pink-600 to-rose-600'
    },
    emerald: {
      solid: 'bg-emerald-600 text-white',
      soft: isDarkMode ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border-emerald-100',
      text: 'text-emerald-500',
      ring: 'ring-emerald-500/30',
      button: 'from-emerald-600 to-teal-600'
    }
  }[activeAccentColor as 'blue' | 'purple' | 'pink' | 'emerald'] || {
    solid: 'bg-blue-600 text-white',
    soft: isDarkMode ? 'bg-blue-500/15 text-blue-300 border-blue-500/30' : 'bg-blue-50 text-blue-700 border-blue-100',
    text: 'text-blue-500',
    ring: 'ring-blue-500/30',
    button: 'from-blue-600 to-indigo-600'
  };

  const settingsCardClass = `rounded-[28px] border shadow-sm ${highContrastEnabled ? (isDarkMode ? 'border-white/30 bg-slate-950' : 'border-slate-300 bg-white') : (isDarkMode ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-white')}`;
  const settingsSubCardClass = `${highContrastEnabled ? (isDarkMode ? 'bg-slate-900 border-white/20' : 'bg-white border-slate-300') : (isDarkMode ? 'bg-slate-800/90 border-slate-700' : 'bg-slate-50 border-slate-100')}`;
  const settingsMutedTextClass = highContrastEnabled ? (isDarkMode ? 'text-slate-200' : 'text-slate-700') : (isDarkMode ? 'text-slate-400' : 'text-slate-500');
  const screenContainerClass = `min-h-screen ${animationsEnabled ? 'transition-colors duration-300' : ''} ${isDarkMode ? 'bg-slate-950 text-white' : 'bg-white text-slate-900'} ${highContrastEnabled ? (isDarkMode ? 'contrast-125 saturate-90' : 'contrast-125') : ''} ${compactReadingMode ? 'tracking-tight' : ''}`;
  const readingTextClass = `${largerReadingText ? 'text-[17px] leading-9' : 'text-base leading-8'} ${mergedStudentSettings.reading.dyslexiaFriendly ? 'font-mono' : ''}`;
  const contentSpacingClass = compactReadingMode ? 'space-y-2' : 'space-y-6';
  const cardHoverClass = animationsEnabled ? 'transition-all hover:-translate-y-0.5 hover:shadow-lg' : '';
  const sectionFadeClass = animationsEnabled ? 'animate-fade-in' : '';
  const shouldHideSensitiveSnippet = filterSensitiveContent && hideSensitivePreview;
  const canUseMessageReplies = mergedStudentSettings.messaging.allowReplies;
  const canUseMessageReactions = mergedStudentSettings.messaging.allowMessageReactions;
  const canSaveConversationHistory = mergedStudentSettings.messaging.saveConversationHistory;
  const canShareReadReceipts = mergedStudentSettings.messaging.showReadReceipts;
  const canPublishVirtualBookToFeed = mergedStudentSettings.writer.publishToFeedOnRelease;
  const pushSupported = isPushSupported();

  const getPermissionLabel = (value: NotificationPermission | PermissionState | 'unsupported' | 'unknown') => {
    if (value === 'granted') return 'İzin verildi';
    if (value === 'denied') return 'Engellendi';
    if (value === 'prompt') return 'Sorulacak';
    if (value === 'unsupported') return 'Desteklenmiyor';
    return 'Bilinmiyor';
  };

  const canViewProfile = (targetStudent: Student) => {
    if (targetStudent.id === student.id) return true;
    const targetSettings = ((targetStudent as any).settings || {}) as any;
    const profileVisibility = targetSettings.privacy?.profileVisibility ?? 'school';
    const targetFollowerIds = getSafeFollowerIds(targetStudent);

    if (profileVisibility === 'public' || profileVisibility === 'school') return true;
    if (profileVisibility === 'followers') return targetFollowerIds.includes(student.id);
    return false;
  };

  const canMessageStudent = (targetStudent: Student) => {
    if (targetStudent.id === student.id) return false;
    const targetSettings = ((targetStudent as any).settings || {}) as any;
    const allowDMsFrom = targetSettings.messaging?.allowDMsFrom ?? 'followers';
    const targetFollowerIds = getSafeFollowerIds(targetStudent);

    if (allowDMsFrom === 'everyone' || allowDMsFrom === 'school') return true;
    return targetFollowerIds.includes(student.id);
  };

  const getVisibleFollowersForProfile = (targetStudent: Student) => {
    const targetSettings = ((targetStudent as any).settings || {}) as any;
    return (targetSettings.privacy?.showFollowers ?? true) ? getSafeFollowerIds(targetStudent) : [];
  };

  const getVisibleFollowingForProfile = (targetStudent: Student) => {
    const targetSettings = ((targetStudent as any).settings || {}) as any;
    return (targetSettings.privacy?.showFollowing ?? true) ? getSafeFollowingIds(targetStudent) : [];
  };

  const canInteractWithPostComments = (post: Post) => {
    const postAuthor = allStudents.find(s => s.id === post.authorId);
    if (!postAuthor) return true;
    const postAuthorSettings = ((postAuthor as any).settings || {}) as any;
    return postAuthorSettings.privacy?.allowPostComments ?? true;
  };

  const canStartDmWithUser = (targetStudentId: string) => {
    if (targetStudentId === ADMIN_CHAT_ID) return true;
    const targetStudent = allStudents.find(s => s.id === targetStudentId);
    if (!targetStudent) return false;
    return canMessageStudent(targetStudent);
  };

  const shouldDisplayNotification = (notification: Notification) => {
    const receiverId = (notification as any).receiverId;
    if (receiverId && receiverId !== student.id) return false;
    if (notification.type === 'like') return mergedStudentSettings.notifications.likes;
    if (notification.type === 'comment') return mergedStudentSettings.notifications.comments;
    if (notification.type === 'follow') return mergedStudentSettings.notifications.follows;
    if (notification.type === 'message') return mergedStudentSettings.notifications.messages;
    if (
      notification.type === 'report_created' ||
      notification.type === 'report_resolved' ||
      notification.type === 'post_approved'
    ) {
      return mergedStudentSettings.notifications.moderation;
    }
    if (notification.type === 'ai_rejected') return mergedStudentSettings.notifications.moderation;
    return mergedStudentSettings.notifications.announcements;
  };

  const SettingToggleRow = ({
    title,
    description,
    checked,
    onClick,
    accent = 'blue'
  }: {
    title: string;
    description: string;
    checked: boolean;
    onClick: () => void | Promise<void>;
    accent?: 'blue' | 'emerald' | 'pink' | 'amber' | 'purple' | 'red';
  }) => {
    const accentClasses = {
      blue: checked ? 'bg-blue-600' : isDarkMode ? 'bg-slate-700' : 'bg-slate-300',
      emerald: checked ? 'bg-emerald-600' : isDarkMode ? 'bg-slate-700' : 'bg-slate-300',
      pink: checked ? 'bg-pink-600' : isDarkMode ? 'bg-slate-700' : 'bg-slate-300',
      amber: checked ? 'bg-amber-500' : isDarkMode ? 'bg-slate-700' : 'bg-slate-300',
      purple: checked ? 'bg-purple-600' : isDarkMode ? 'bg-slate-700' : 'bg-slate-300',
      red: checked ? 'bg-red-500' : isDarkMode ? 'bg-slate-700' : 'bg-slate-300'
    };

    return (
      <button
        type="button"
        onClick={onClick}
        className={`w-full flex items-center justify-between gap-3 p-4 rounded-2xl border text-left transition-all active:scale-[0.99] ${settingsSubCardClass}`}
      >
        <div className="min-w-0">
          <p className="text-sm font-bold">{title}</p>
          <p className={`text-[11px] mt-1 ${settingsMutedTextClass}`}>{description}</p>
        </div>
        <div className={`w-12 h-7 rounded-full p-1 transition-all ${accentClasses[accent]}`}>
          <div className={`w-5 h-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`}></div>
        </div>
      </button>
    );
  };

  const SettingActionRow = ({
    title,
    description,
    action,
    accent = 'default'
  }: {
    title: string;
    description: string;
    action?: React.ReactNode;
    accent?: 'default' | 'danger';
  }) => (
    <div className={`w-full flex items-center justify-between gap-3 p-4 rounded-2xl border ${settingsSubCardClass}`}>
      <div className="min-w-0">
        <p className={`text-sm font-bold ${accent === 'danger' ? 'text-red-500' : ''}`}>{title}</p>
        <p className={`text-[11px] mt-1 ${settingsMutedTextClass}`}>{description}</p>
      </div>
      {action}
    </div>
  );

  const SettingChipSelector = ({
    value,
    options,
    onChange
  }: {
    value: string;
    options: { label: string; value: string }[];
    onChange: (value: string) => void | Promise<void>;
  }) => (
    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
      {options.map(option => (
        <button
          key={option.value}
          onClick={() => onChange(option.value)}
          className={`px-4 py-2 rounded-full text-xs font-black whitespace-nowrap transition-all ${
            value === option.value
              ? `${currentAccentTheme.solid} shadow-sm`
              : isDarkMode
                ? 'bg-slate-800 text-slate-300'
                : 'bg-slate-100 text-slate-600'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );

  const filteredMyVirtualBooks = ownedVirtualBooks.filter(book => {
    const normalizedSearch = searchVirtualQuery.trim().toLowerCase();
    const matchesGenre = !genreFilter || book.genre === genreFilter;
    const matchesSearch =
      !normalizedSearch ||
      book.title.toLowerCase().includes(normalizedSearch) ||
      (book.description || '').toLowerCase().includes(normalizedSearch) ||
      (book.genre || '').toLowerCase().includes(normalizedSearch) ||
      (book.tags || []).some(tag => tag.toLowerCase().includes(normalizedSearch));

    return matchesGenre && matchesSearch;
  });

  const totalVirtualReads = myVirtualBooks.reduce((sum, book) => sum + (book.views || 0) + (book.readCount || 0), 0);
  const totalVirtualLikes = myVirtualBooks.reduce((sum, book) => sum + (book.likes?.length || 0), 0);
  const totalVirtualChapters = myVirtualBooks.reduce((sum, book) => sum + book.chapters.length, 0);

  const myLoans = loans.filter(l => l.studentId === student.id);
  const activeLoans = myLoans.filter(l => l.status === 'Active');

  const toggleSavePost = async (postId: string) => {
    const isSaved = student.savedPostIds?.includes(postId);
    const updatedSavedIds = isSaved 
      ? student.savedPostIds?.filter(id => id !== postId) || []
      : [...(student.savedPostIds || []), postId];
    
    await onUpdateProfile({ ...student, savedPostIds: updatedSavedIds });
  };

  // Sanal Kitap Fonksiyonları
  const createVirtualBook = async () => {
    if (!newBookTitle.trim() || !newBookDesc.trim() || !newBookGenre.trim() || !newBookCover) {
      alert('Lütfen kapak, kitap adı, açıklama ve tür alanlarını doldurun!');
      return;
    }

    const bookModerationText = [
      newBookTitle.trim(),
      newBookDesc.trim(),
      newBookGenre.trim(),
      ...(newBookTags || []).map(tag => tag.trim()).filter(Boolean)
    ].join('\n');

    const bookModeration = await moderateText(bookModerationText, {
      contentType: 'virtual_book',
      settings: moderationSettings
    });
    if (!bookModeration.isApproved) {
      alert(`⚠️ UYARI: Sanal kitap içeriği AI tarafından reddedildi!\nSebep: ${bookModeration.reason}`);
      return;
    }

    const now = new Date().toISOString();
    const isEditing = Boolean(selectedVirtualBook);

    const bookPayload: VirtualBook = isEditing
      ? {
          ...selectedVirtualBook!,
          title: newBookTitle,
          description: newBookDesc,
          genre: newBookGenre || 'Genel',
          tags: newBookTags,
          coverEmoji: newBookCover ? '' : (newBookEmoji || '📖'),
          coverImage: newBookCover || '',
          updatedAt: now
        }
      : {
          id: Date.now().toString(),
          authorId: student.id,
          title: newBookTitle,
          description: newBookDesc,
          genre: newBookGenre || 'Genel',
          tags: newBookTags,
          coverEmoji: newBookCover ? '' : (newBookEmoji || '📖'),
          coverImage: newBookCover || '',
          chapters: [],
          isPublished: false,
          readCount: 0,
          likes: [],
          views: 0,
          playlists: [],
          achievements: [],
          status: 'draft',
          createdAt: now,
          updatedAt: now
        };

    if (onSaveVirtualBook) {
      await onSaveVirtualBook(bookPayload);
    } else if (isEditing) {
      await storageService.updateVirtualBook(bookPayload);
    } else {
      await storageService.saveVirtualBook(bookPayload);
    }

    setMyVirtualBooks(prev => {
      const exists = prev.some(book => book.id === bookPayload.id);
      return exists
        ? prev.map(book => (book.id === bookPayload.id ? bookPayload : book))
        : [...prev, bookPayload];
    });

    setNewBookTitle('');
    setNewBookDesc('');
    setNewBookGenre('');
    setNewBookTags([]);
    setNewBookEmoji('📖');
    setNewBookCover('');
    setSelectedVirtualBook(bookPayload);
    setActiveTab('virtual-books');
  };

  const publishVirtualBook = async (bookId: string) => {
    const book = myVirtualBooks.find(b => b.id === bookId);
    if (!book) return;

    const publishedChapters = book.chapters.filter(chapter => !chapter.isDraft);
    if (publishedChapters.length === 0) {
      alert('Önce en az bir bölümü yayınlayın.');
      return;
    }

    if (canPublishVirtualBookToFeed) {
      for (const chapter of publishedChapters) {
        const postContent = `📖 *${book.title}*\n${book.description ? book.description + '\n\n' : ''}### ${chapter.title}\n\n${chapter.content}`;
        await onCreatePost(postContent, undefined, bookId, chapter.id);
      }
    }

    const updatedBook = {
      ...book,
      isPublished: true,
      status: 'published' as const,
      publishedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    if (onSaveVirtualBook) {
      await onSaveVirtualBook(updatedBook);
    } else {
      await storageService.updateVirtualBook(updatedBook);
    }
    setMyVirtualBooks(prev => prev.map(b => (b.id === bookId ? updatedBook : b)));
    setSelectedVirtualBook(updatedBook);
    alert('Kitabınız yayınlandı! Yayındaki bölümler keşfette görünür oldu.');
  };

  const resetChapterEditor = () => {
    setActiveChapterId(null);
    setChapterTitle('');
    setChapterContent('');
  };

  const persistChapterBook = async (updatedBook: VirtualBook) => {
    if (onSaveVirtualBook)	{
      await onSaveVirtualBook(updatedBook);
    } else {
      await storageService.updateVirtualBook(updatedBook);
    }
    setMyVirtualBooks(prev => prev.map(b => (b.id === updatedBook.id ? updatedBook : b)));
    setSelectedVirtualBook(updatedBook);
  };

  const addChapter = async (publishNow = false) => {
    if (!selectedVirtualBook || !chapterTitle.trim() || !chapterContent.trim()) {
      alert('Bölüm başlığı ve içeriği boş bırakılamaz.');
      return;
    }

    const chapterModeration = await moderateText(`${chapterTitle.trim()}\n${chapterContent.trim()}`, {
      contentType: 'virtual_book_chapter',
      settings: moderationSettings
    });
    if (!chapterModeration.isApproved) {
      alert(`⚠️ UYARI: Bölüm içeriği AI tarafından reddedildi!\nSebep: ${chapterModeration.reason}`);
      return;
    }

    const now = new Date().toISOString();
    const existingChapter = activeChapterId
      ? selectedVirtualBook.chapters.find(chapter => chapter.id === activeChapterId)
      : null;

    const chapterPayload: VirtualBookChapter = {
      id: existingChapter?.id || Date.now().toString(),
      title: chapterTitle.trim(),
      content: chapterContent.trim(),
      pageNumber: existingChapter?.pageNumber || selectedVirtualBook.chapters.length + 1 || 1,
      wordCount: chapterContent.trim().split(/\s+/).filter(Boolean).length,
      readTime: Math.max(1, Math.ceil(chapterContent.trim().split(/\s+/).filter(Boolean).length / 200)) + ' dk',
      createdAt: existingChapter?.createdAt || now,
      isDraft: !publishNow,
      views: existingChapter?.views || 0,
      comments: existingChapter?.comments || []
    };

    const updatedBook: VirtualBook = {
      ...selectedVirtualBook,
      chapters: existingChapter
        ? selectedVirtualBook.chapters.map(chapter => chapter.id === existingChapter.id ? chapterPayload : chapter)
        : [...selectedVirtualBook.chapters, chapterPayload],
      updatedAt: now
    };

    await persistChapterBook(updatedBook);
    localStorage.removeItem(`emaihl_draft_${student.id}_${selectedVirtualBook.id}`);
    resetChapterEditor();
    alert(publishNow ? 'Bölüm kaydedildi ve yayına hazır hale getirildi.' : 'Bölüm taslak olarak kaydedildi.');
  };

  const deleteVirtualBook = async (bookId: string) => {
    if (!confirm('Bu kitabı silmek istediğinize emin misiniz?')) return;
    if (onDeleteVirtualBook) {
      await onDeleteVirtualBook(bookId);
    } else {
      await storageService.deleteVirtualBook(bookId);
    }
    setMyVirtualBooks(prev => prev.filter(b => b.id !== bookId));
    if (selectedVirtualBook?.id === bookId) {
      setSelectedVirtualBook(null);
    }
  };

  const deleteChapter = async (book: VirtualBook, chapterId: string) => {
    if (book.authorId !== student.id) return;
    if (!confirm('Bu bölümü silmek istediğinize emin misiniz?')) return;

    const updatedBook: VirtualBook = {
      ...book,
      chapters: book.chapters.filter(chapter => chapter.id !== chapterId),
      updatedAt: new Date().toISOString()
    };

    await persistChapterBook(updatedBook);

    if (activeChapterId === chapterId) {
      resetChapterEditor();
    }
  };

  const getMyPublishedBooks = () => ownedVirtualBooks.filter(b => b.isPublished);

  const saveDraft = () => {
    if (!selectedVirtualBook) return;

    localStorage.setItem(
      `emaihl_draft_${student.id}_${selectedVirtualBook.id}`,
      JSON.stringify({
        bookId: selectedVirtualBook.id,
        chapterId: activeChapterId,
        title: chapterTitle,
        content: chapterContent
      })
    );

    alert('Taslak local olarak kaydedildi!');
  };

  const startWritingChapter = (book: VirtualBook, chapter?: VirtualBookChapter) => {
    if (book.authorId !== student.id) return;
    setSelectedVirtualBook(book);
    setActiveChapterId(chapter?.id || 'new');
    setChapterTitle(chapter?.title || '');
    setChapterContent(chapter?.content || '');
    setActiveTab('write-chapter');
  };

  const openVirtualBookDetail = async (book: VirtualBook) => {
    setSelectedBook(null);
    setReadingChapter(null);
    setSelectedVirtualBook(book);
    setVirtualBookCommentInput('');
    setVirtualChapterCommentInputs({});
    resetChapterEditor();

    const shouldCountView =
      book.authorId !== student.id &&
      (book.isPublished === true ||
        book.status === 'published' ||
        (book.chapters || []).some(chapter => chapter.isDraft !== true));

    if (shouldCountView) {
      await storageService.incrementVirtualBookViews(book.id);
      const updatedBook = {
        ...book,
        views: (book.views || 0) + 1
      };
      setMyVirtualBooks(prev => prev.map(item => item.id === book.id ? updatedBook : item));
      setSelectedVirtualBook(updatedBook);
    }

    setActiveTab('write-chapter');
  };

  const addVirtualBookComment = async () => {
    if (!selectedVirtualBook || !virtualBookCommentInput.trim()) return;

    const moderation = await moderateText(virtualBookCommentInput.trim(), {
      contentType: 'virtual_book_comment',
      settings: moderationSettings
    });
    if (!moderation.isApproved) {
      alert(`⚠️ UYARI: Yorumunuz AI tarafından reddedildi!\nSebep: ${moderation.reason}`);
      return;
    }

    const newComment: Comment = {
      id: Date.now().toString(),
      authorId: student.id,
      text: virtualBookCommentInput.trim(),
      timestamp: new Date().toISOString(),
      isAIApproved: true
    };

    const updatedBook: VirtualBook = {
      ...selectedVirtualBook,
      comments: [...(selectedVirtualBook.comments || []), newComment],
      updatedAt: new Date().toISOString()
    };

    if (onSaveVirtualBook) {
      await onSaveVirtualBook(updatedBook);
    } else {
      await storageService.updateVirtualBook(updatedBook);
    }
    setMyVirtualBooks(prev => prev.map(book => book.id === updatedBook.id ? updatedBook : book));
    setSelectedVirtualBook(updatedBook);
    setVirtualBookCommentInput('');
  };

  const addVirtualChapterComment = async (chapterId: string) => {
    if (!selectedVirtualBook) return;

    const commentText = (virtualChapterCommentInputs[chapterId] || '').trim();
    if (!commentText) return;

    const moderation = await moderateText(commentText, {
      contentType: 'virtual_book_comment',
      settings: moderationSettings
    });
    if (!moderation.isApproved) {
      alert(`⚠️ UYARI: Yorumunuz AI tarafından reddedildi!\nSebep: ${moderation.reason}`);
      return;
    }

    const newComment: Comment = {
      id: Date.now().toString(),
      authorId: student.id,
      text: commentText,
      timestamp: new Date().toISOString(),
      isAIApproved: true
    };

    const updatedBook: VirtualBook = {
      ...selectedVirtualBook,
      chapters: selectedVirtualBook.chapters.map(chapter =>
        chapter.id === chapterId
          ? { ...chapter, comments: [...(chapter.comments || []), newComment] }
          : chapter
      ),
      updatedAt: new Date().toISOString()
    };

    if (onSaveVirtualBook) {
      await onSaveVirtualBook(updatedBook);
    } else {
      await storageService.updateVirtualBook(updatedBook);
    }
    setMyVirtualBooks(prev => prev.map(book => book.id === updatedBook.id ? updatedBook : book));
    setSelectedVirtualBook(updatedBook);
    setVirtualChapterCommentInputs(prev => ({ ...prev, [chapterId]: '' }));
  };

  const addComment = async (post: Post) => {
    if (!commentInput.trim()) return;
    const newComment: Comment = {
      id: Date.now().toString(),
      authorId: student.id,
      text: commentInput,
      timestamp: new Date().toISOString()
    };
    const updatedPost = { ...post, comments: [...post.comments, newComment] };
    await onUpdatePost(updatedPost, newComment);
    setCommentInput('');
  };

  const handleCreatePost = async () => {
    if (!postInput.trim() || isPosting) return;
    setIsPosting(true);
    await onCreatePost(postInput, taggedBookId);
    setIsPosting(false);
    setPostInput('');
    setTaggedBookId('');
    setActiveTab('home');
  };

  // Mesajları Polling ile Çek (Anlık gibi gözükmesi için)
  useEffect(() => {
    const fetchMsgs = async () => {
      const msgs = await getMessages();
      setMessages(msgs.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()));
    };
    fetchMsgs();
    const interval = setInterval(fetchMsgs, 3000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, activeChatId]);

  useEffect(() => {
    if (activeTab !== 'dm') return;
    void markAllDirectMessagesAsRead();
  }, [activeTab, messages, notifications, student.id, canShareReadReceipts]);

  useEffect(() => {
    if (activeTab !== 'dm' || !activeChatId || activeChatId === ADMIN_CHAT_ID) return;
    void markConversationAsRead(activeChatId);
  }, [activeTab, activeChatId, messages, notifications, student.id, canShareReadReceipts]);

  // Dark Mode Uygulama
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const refreshDevicePermissions = async () => {
    setNotificationPermission(getNotificationPermissionState());

    const [cameraState, microphoneState, endpoint] = await Promise.all([
      getCameraPermissionState(),
      getMicrophonePermissionState(),
      getCurrentPushSubscriptionEndpoint()
    ]);

    setCameraPermission(cameraState);
    setMicrophonePermission(microphoneState);
    setPushEndpoint(endpoint);
  };

  useEffect(() => {
    void refreshDevicePermissions();

    const handleWindowFocus = () => {
      void refreshDevicePermissions();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshDevicePermissions();
      }
    };

    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [student.id]);

  const enablePushNotifications = async () => {
    if (!pushSupported) {
      const message = 'Bu tarayıcı gerçek push bildirimlerini desteklemiyor.';
      setPushStatus(message);
      alert(message);
      return;
    }

    setPushBusy(true);
    setPushStatus('');

    try {
      const result = await subscribeUserToPush(student.id, `${student.name} cihazı`);

      if (!result.success) {
        const message = result.reason || 'Push bildirimi açılamadı.';
        setPushStatus(message);
        alert(message);
        return;
      }

      setPushStatus('Gerçek push bildirimi bu cihazda aktif edildi.');
    } finally {
      await refreshDevicePermissions();
      setPushBusy(false);
    }
  };

  const disablePushNotifications = async () => {
    setPushBusy(true);
    setPushStatus('');

    try {
      const result = await unsubscribeUserFromPush(student.id);

      if (!result.success) {
        const message = result.reason || 'Push bildirimi kapatılamadı.';
        setPushStatus(message);
        alert(message);
        return;
      }

      setPushStatus('Bu cihazdaki push aboneliği kaldırıldı.');
    } finally {
      await refreshDevicePermissions();
      setPushBusy(false);
    }
  };

  const sendTestPushNotification = async () => {
    if (!pushEndpoint) {
      const message = 'Önce bu cihazda gerçek push bildirimini aç.';
      setPushStatus(message);
      alert(message);
      return;
    }

    setPushBusy(true);
    setPushStatus('');

    try {
      const result = await sendPushNotification({
        userId: student.id,
        title: 'EMAİHL Bildirim Testi',
        body: 'Site açık olmasa da destekleyen cihazlarda bu test bildirimi görünmelidir.',
        url: '/',
        tag: `emaihl-test-${student.id}`,
        requireInteraction: true,
        data: {
          type: 'push_test',
          studentId: student.id
        }
      });

      if (!result.success) {
        const message = result.reason || 'Test bildirimi gönderilemedi.';
        setPushStatus(message);
        alert(message);
        return;
      }

      setPushStatus(
        result.sent && result.sent > 0
          ? `Test bildirimi gönderildi. Teslim edilen cihaz sayısı: ${result.sent}.`
          : (result.reason || 'Bildirim isteği işlendi.')
      );
    } finally {
      setPushBusy(false);
    }
  };

  const handleRequestCameraAccess = async () => {
    setMediaPermissionBusy('camera');
    setMediaPermissionStatus('');

    try {
      const result = await requestCameraPermission();
      await refreshDevicePermissions();
      setMediaPermissionStatus(`Kamera izni durumu: ${getPermissionLabel(result)}.`);
    } finally {
      setMediaPermissionBusy(null);
    }
  };

  const handleRequestMicrophoneAccess = async () => {
    setMediaPermissionBusy('microphone');
    setMediaPermissionStatus('');

    try {
      const result = await requestMicrophonePermission();
      await refreshDevicePermissions();
      setMediaPermissionStatus(`Mikrofon izni durumu: ${getPermissionLabel(result)}.`);
    } finally {
      setMediaPermissionBusy(null);
    }
  };

  const openProfile = (id: string) => {
    if (id === student.id) {
      setActiveTab('profile');
    } else {
      setSelectedProfileId(id);
      setActiveTab('view-profile');
    }
  };

  const jumpToPost = (postId: string) => {
    setActiveTab('home');
    setTimeout(() => {
      const el = document.getElementById(`post-${postId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('ring-2', 'ring-blue-500', 'transition-all');
        setTimeout(() => el.classList.remove('ring-2', 'ring-blue-500'), 2000);
      }
    }, 100);
  };

  const toggleDarkMode = async () => {
    const newMode = !isDarkMode;
    setIsDarkMode(newMode);
    await persistStudentSettings({
      ...mergedStudentSettings,
      appearance: {
        ...mergedStudentSettings.appearance,
        theme: newMode ? 'dark' : 'light'
      }
    });
  };

  const enableBiometric = async (mode: 'fingerprint' | 'face') => {
    const label = window.prompt(
      mode === 'fingerprint'
        ? 'Parmak izi kaydı bu cihaz için oluşturulsun. Cihaz adı girin:'
        : 'Yüz tanıma kaydı bu cihaz için oluşturulsun. Cihaz adı girin:',
      student.biometricLabel || 'Bu cihaz'
    );

    if (label === null) return;

    if (!isWebAuthnSupported()) {
      alert('Bu cihaz veya tarayıcı gerçek biyometrik doğrulamayı desteklemiyor.');
      return;
    }

    setBiometricStatus('');
    setBiometricBusy(mode);

    try {
      const credential = await registerBiometricCredential(
        {
          id: student.id,
          name: student.email || student.studentNumber,
          displayName: student.name
        },
        mode
      );

      const now = new Date().toISOString();
      const nextCredentialEntry = {
        id: `${student.id}-${mode}-${credential.credentialId}`,
        mode,
        label: label.trim() || 'Bu cihaz',
        credentialId: credential.credentialId,
        publicKey: credential.publicKey,
        counter: credential.counter,
        transports: credential.transports,
        deviceType: credential.deviceType,
        createdAt: now,
        lastUsedAt: now
      };

      const existingCredentials = student.biometricCredentials || [];
      const biometricCredentials = [
        ...existingCredentials.filter(item => item.credentialId !== credential.credentialId),
        nextCredentialEntry
      ];

      await onUpdateProfile({
        ...student,
        biometricEnabled: true,
        fingerprintEnabled: mode === 'fingerprint' ? true : (student.fingerprintEnabled ?? false),
        faceIdEnabled: mode === 'face' ? true : (student.faceIdEnabled ?? false),
        biometricLabel: label.trim() || 'Bu cihaz',
        webAuthnCredentialId: credential.credentialId,
        webAuthnPublicKey: credential.publicKey,
        webAuthnCounter: credential.counter,
        webAuthnTransports: credential.transports,
        webAuthnDeviceType: credential.deviceType,
        biometricCredentials
      });

      setBiometricStatus(
        mode === 'fingerprint'
          ? 'Parmak izi bu cihazda başarıyla kaydedildi.'
          : 'Yüz tanıma bu cihazda başarıyla kaydedildi.'
      );
    } catch (error) {
      console.error('Biyometrik kayıt hatası:', error);
      const message = error instanceof Error ? error.message : 'Biyometrik kayıt tamamlanamadı.';
      setBiometricStatus(message);
      alert(message);
    } finally {
      setBiometricBusy(null);
    }
  };

  const disableBiometric = async (mode: 'fingerprint' | 'face') => {
    const nextFingerprint = mode === 'fingerprint' ? false : (student.fingerprintEnabled ?? false);
    const nextFace = mode === 'face' ? false : (student.faceIdEnabled ?? false);
    const keepBiometric = nextFingerprint || nextFace;

    await onUpdateProfile({
      ...student,
      fingerprintEnabled: nextFingerprint,
      faceIdEnabled: nextFace,
      biometricEnabled: keepBiometric,
      webAuthnCredentialId: keepBiometric ? student.webAuthnCredentialId : '',
      webAuthnPublicKey: keepBiometric ? student.webAuthnPublicKey : '',
      webAuthnCounter: keepBiometric ? (student.webAuthnCounter || 0) : 0,
      webAuthnTransports: keepBiometric ? (student.webAuthnTransports || []) : [],
      webAuthnDeviceType: keepBiometric ? student.webAuthnDeviceType : undefined,
      biometricCredentials: keepBiometric
        ? (student.biometricCredentials || []).filter(credential => credential.mode !== mode)
        : []
    });

    setBiometricStatus(mode === 'fingerprint' ? 'Parmak izi kaydı kaldırıldı.' : 'Yüz tanıma kaydı kaldırıldı.');
    alert(mode === 'fingerprint' ? 'Parmak izi girişi kapatıldı.' : 'Yüz tanıma girişi kapatıldı.');
  };

  const getSafeFollowingIds = (targetStudent: Student) => {
    return Array.from(new Set(targetStudent.followingIds || []));
  };

  const getSafeFollowerIds = (targetStudent: Student) => {
    const directFollowers = targetStudent.followerIds || [];
    const inferredFollowers = allStudents
      .filter(s => (s.followingIds || []).includes(targetStudent.id))
      .map(s => s.id);

    return Array.from(new Set([...directFollowers, ...inferredFollowers]));
  };

  const canCommentOnVirtualBook = (book: VirtualBook) => {
    const author = allStudents.find(s => s.id === book.authorId);
    if (!author) return true;
    if (author.id === student.id) return true;

    const authorSettings = (((author as any).settings || {}) as any);
    const commentsAllowedByPrivacy = authorSettings.privacy?.allowBookComments ?? true;
    const commentsAllowedByWriter = authorSettings.writer?.allowBookComments ?? true;

    if (!commentsAllowedByPrivacy || !commentsAllowedByWriter) {
      return false;
    }

    if (authorSettings.safety?.restrictUnknownInteractions) {
      const authorFollowerIds = getSafeFollowerIds(author);
      const viewerFollowingIds = getSafeFollowingIds(student);
      return authorFollowerIds.includes(student.id) || viewerFollowingIds.includes(author.id);
    }

    return true;
  };

  const openSocialList = (title: string, userIds: string[], emptyText: string) => {
    setSocialListModal({
      title,
      userIds: Array.from(new Set(userIds)),
      emptyText
    });
  };

  const toggleFollow = async (targetId: string) => {
    const isFollowing = getSafeFollowingIds(student).includes(targetId);
    await onToggleFollow(targetId, isFollowing);
  };

  const sendMessage = async () => {
    if (!chatInput.trim() || !activeChatId || activeChatId === ADMIN_CHAT_ID) return;
    
    const msg: Message = {
      id: Date.now().toString(),
      senderId: student.id,
      receiverId: activeChatId,
      text: chatInput,
      timestamp: new Date().toISOString(),
      replyToId: replyTo?.id
    };

    setMessages([...messages, msg]);
    setChatInput('');
    setReplyTo(null);
    await onSendMessage(msg);
  };

  const markAllDirectMessagesAsRead = async () => {
    const unreadIncomingMessages = messages.filter(message =>
      message.receiverId === student.id &&
      message.senderId !== ADMIN_CHAT_ID &&
      !message.isDeleted &&
      !message.readAt
    );

    const unreadDmNotifications = notifications.filter(notification =>
      notification.userId === student.id &&
      notification.type === 'message' &&
      !notification.isRead
    );

    if (unreadIncomingMessages.length === 0 && unreadDmNotifications.length === 0) {
      return;
    }

    const now = new Date().toISOString();
    const shouldExposeSeenAt = canShareReadReceipts;
    const unreadMessageIds = new Set(unreadIncomingMessages.map(message => message.id));

    if (unreadIncomingMessages.length > 0) {
      setMessages(prev =>
        prev.map(message =>
          unreadMessageIds.has(message.id)
            ? {
                ...message,
                readAt: message.readAt || now,
                seenAt: shouldExposeSeenAt ? (message.seenAt || now) : undefined
              }
            : message
        )
      );

      await Promise.all(
        unreadIncomingMessages.map(message =>
          onUpdateMessage({
            ...message,
            readAt: message.readAt || now,
            seenAt: shouldExposeSeenAt ? (message.seenAt || now) : undefined
          })
        )
      );
    }

    if (unreadDmNotifications.length > 0) {
      await Promise.all(
        unreadDmNotifications.map(notification => onMarkNotificationRead(notification.id))
      );
    }
  };

  const markConversationAsRead = async (targetStudentId: string) => {
    if (!targetStudentId || targetStudentId === ADMIN_CHAT_ID) return;

    const unreadConversationMessages = messages.filter(message =>
      message.senderId === targetStudentId &&
      message.receiverId === student.id &&
      !message.isDeleted &&
      !message.readAt
    );

    const unreadConversationNotifications = notifications.filter(notification =>
      notification.userId === student.id &&
      notification.type === 'message' &&
      notification.senderId === targetStudentId &&
      !notification.isRead
    );

    if (
      unreadConversationMessages.length === 0 &&
      unreadConversationNotifications.length === 0
    ) {
      return;
    }

    const now = new Date().toISOString();
    const shouldExposeSeenAt = canShareReadReceipts;

    if (unreadConversationMessages.length > 0) {
      const unreadMessageIds = new Set(unreadConversationMessages.map(message => message.id));

      setMessages(prev =>
        prev.map(message =>
          unreadMessageIds.has(message.id)
            ? {
                ...message,
                readAt: message.readAt || now,
                seenAt: shouldExposeSeenAt ? (message.seenAt || now) : undefined
              }
            : message
        )
      );

      await Promise.all(
        unreadConversationMessages.map(message =>
          onUpdateMessage({
            ...message,
            readAt: message.readAt || now,
            seenAt: shouldExposeSeenAt ? (message.seenAt || now) : undefined
          })
        )
      );
    }

    if (unreadConversationNotifications.length > 0) {
      await Promise.all(
        unreadConversationNotifications.map(notification =>
          onMarkNotificationRead(notification.id)
        )
      );
    }
  };

  const deleteMessage = async (msg: Message) => {
    if (msg.senderId !== student.id) return;
    const updated = { ...msg, isDeleted: true, text: 'Bu mesaj silindi' };
    setMessages(messages.map(m => m.id === msg.id ? updated : m));
    await onUpdateMessage(updated);
    setShowMessageActions(false);
    setSelectedMessage(null);
  };

  const toggleMessageReaction = async (msg: Message, emoji: string = '❤️') => {
    const reactions = msg.reactions || [];
    const existingReaction = reactions.find(r => r.userId === student.id);
    const updatedReactions = existingReaction?.emoji === emoji
      ? reactions.filter(r => r.userId !== student.id)
      : [...reactions.filter(r => r.userId !== student.id), { userId: student.id, emoji }];

    const updated = { ...msg, reactions: updatedReactions };
    setMessages(messages.map(m => m.id === msg.id ? updated : m));
    await onUpdateMessage(updated);
    setShowEmojiPicker(false);
    setShowMessageActions(false);
    setSelectedMessage(null);
  };

  const handleReplyToMessage = (msg: Message) => {
    setReplyTo(msg);
    setShowMessageActions(false);
    setShowEmojiPicker(false);
    setSelectedMessage(null);
  };

  const openMessageActions = (msg: Message) => {
    setSelectedMessage(msg);
    setShowMessageActions(true);
    setShowEmojiPicker(false);
  };

  const startLongPress = (msg: Message, onLongPress?: () => void) => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = window.setTimeout(() => {
      if (onLongPress) {
        onLongPress();
      } else {
        openMessageActions(msg);
      }
    }, 450);
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const deleteConversation = async (targetStudentId: string) => {
    const conversationMessages = messages.filter(m =>
      (m.senderId === student.id && m.receiverId === targetStudentId) ||
      (m.senderId === targetStudentId && m.receiverId === student.id)
    );

    const hiddenUserIdsToApply = canSaveConversationHistory
      ? [student.id]
      : [student.id, targetStudentId];

    const updatedMessages = conversationMessages.map(msg => ({
      ...msg,
      hiddenForUserIds: Array.from(new Set([
        ...(msg.hiddenForUserIds || []),
        ...hiddenUserIdsToApply
      ]))
    }));

    setMessages(messages.map(m => {
      const updated = updatedMessages.find(updatedMsg => updatedMsg.id === m.id);
      return updated || m;
    }));

    for (const updatedMessage of updatedMessages) {
      await onUpdateMessage(updatedMessage);
    }

    if (activeChatId === targetStudentId) {
      setActiveChatId(null);
    }

    setShowConversationActions(false);
    setSelectedConversationStudentId(null);
  };

  const openConversationActions = (targetStudentId: string) => {
    setSelectedConversationStudentId(targetStudentId);
    setShowConversationActions(true);
  };

  const closeReportModal = () => {
    setShowReportModal(false);
    setReportTarget(null);
    setReportReason('spam');
    setReportDescription('');
    setIsSubmittingReport(false);
  };

  const buildConversationSnapshot = (targetStudentId: string) => {
    const conversationMessages = messages.filter(m =>
      (m.senderId === student.id && m.receiverId === targetStudentId) ||
      (m.senderId === targetStudentId && m.receiverId === student.id)
    );

    const targetStudent = allStudents.find(s => s.id === targetStudentId);

    return {
      participantIds: [student.id, targetStudentId],
      participantNames: {
        [student.id]: student.name,
        [targetStudentId]: targetStudent?.name || 'Bilinmeyen Kullanıcı'
      },
      messages: conversationMessages.map(msg => ({
        id: msg.id,
        senderId: msg.senderId,
        receiverId: msg.receiverId,
        text: msg.text,
        timestamp: msg.timestamp,
        replyToId: msg.replyToId,
        isDeleted: msg.isDeleted,
        reactions: msg.reactions || [],
        isReported: msg.isReported
      }))
    };
  };

  const openReportModal = (target: {
    targetType:
      | 'post'
      | 'post_comment'
      | 'virtual_book'
      | 'virtual_book_chapter'
      | 'virtual_book_comment'
      | 'virtual_book_chapter_comment'
      | 'student_account'
      | 'dm_message'
      | 'dm_conversation';
    targetId: string;
    reportedUserId?: string;
    title: string;
    previewText?: string;
    snapshot?: any;
  }) => {
    setReportTarget(target);
    setReportReason('spam');
    setReportDescription('');
    setShowReportModal(true);
    setShowConversationActions(false);
    setShowMessageActions(false);
    setShowEmojiPicker(false);
    setSelectedMessage(null);
  };

  const handleOpenMessageReport = (msg: Message) => {
    const otherUserId = msg.senderId === student.id ? msg.receiverId : msg.senderId;
    openReportModal({
      targetType: 'dm_message',
      targetId: msg.id,
      reportedUserId: msg.senderId,
      title: 'Mesajı Şikayet Et',
      previewText: msg.text,
      snapshot: {
        message: {
          id: msg.id,
          senderId: msg.senderId,
          receiverId: msg.receiverId,
          text: msg.text,
          timestamp: msg.timestamp,
          replyToId: msg.replyToId,
          reactions: msg.reactions || [],
          isDeleted: msg.isDeleted
        },
        conversation: buildConversationSnapshot(otherUserId)
      }
    });
  };

  const handleOpenConversationReport = (targetStudentId: string) => {
    const targetStudent = allStudents.find(s => s.id === targetStudentId);
    const conversationSnapshot = buildConversationSnapshot(targetStudentId);

    openReportModal({
      targetType: 'dm_conversation',
      targetId: `conversation-${[student.id, targetStudentId].sort().join('-')}`,
      reportedUserId: targetStudentId,
      title: 'Sohbeti Şikayet Et',
      previewText: `${targetStudent?.name || 'Bu kullanıcı'} ile yapılan konuşma incelenecek.`,
      snapshot: conversationSnapshot
    });
  };

  const handleOpenStudentReport = (targetStudent: Student) => {
    openReportModal({
      targetType: 'student_account',
      targetId: targetStudent.id,
      reportedUserId: targetStudent.id,
      title: 'Hesabı Şikayet Et',
      previewText: `${targetStudent.name} adlı hesabı denetim merkezine bildireceksin.`,
      snapshot: {
        student: {
          id: targetStudent.id,
          name: targetStudent.name,
          studentNumber: targetStudent.studentNumber,
          grade: targetStudent.grade,
          avatar: targetStudent.avatar,
          followerCount: getSafeFollowerIds(targetStudent).length,
          followingCount: getSafeFollowingIds(targetStudent).length
        }
      }
    });
  };

  const handleOpenPostReport = (post: Post) => {
    const author = allStudents.find(s => s.id === post.authorId);
    const taggedBook = books.find(b => b.id === post.taggedBookId);

    openReportModal({
      targetType: 'post',
      targetId: post.id,
      reportedUserId: post.authorId,
      title: 'Gönderiyi Şikayet Et',
      previewText: post.content,
      snapshot: {
        post: {
          id: post.id,
          authorId: post.authorId,
          content: post.content,
          timestamp: post.timestamp,
          likes: post.likes,
          commentCount: post.comments.length,
          taggedBookId: post.taggedBookId
        },
        author: author
          ? {
              id: author.id,
              name: author.name,
              avatar: author.avatar
            }
          : undefined,
        taggedBook: taggedBook
          ? {
              id: taggedBook.id,
              title: taggedBook.title,
              author: taggedBook.author
            }
          : undefined
      }
    });
  };

  const handleOpenPostCommentReport = (post: Post, comment: Comment) => {
    const commentAuthor = allStudents.find(s => s.id === comment.authorId);

    openReportModal({
      targetType: 'post_comment',
      targetId: comment.id,
      reportedUserId: comment.authorId,
      title: 'Yorumu Şikayet Et',
      previewText: comment.text,
      snapshot: {
        post: {
          id: post.id,
          content: post.content,
          timestamp: post.timestamp,
          authorId: post.authorId
        },
        comment,
        commentAuthor: commentAuthor
          ? {
              id: commentAuthor.id,
              name: commentAuthor.name,
              avatar: commentAuthor.avatar
            }
          : undefined
      }
    });
  };

  const handleOpenVirtualBookReport = (book: VirtualBook) => {
    const author = allStudents.find(s => s.id === book.authorId);

    openReportModal({
      targetType: 'virtual_book',
      targetId: book.id,
      reportedUserId: book.authorId,
      title: 'Sanal Kitabı Şikayet Et',
      previewText: `${book.title}${book.description ? ` — ${book.description}` : ''}`,
      snapshot: {
        virtualBook: {
          id: book.id,
          authorId: book.authorId,
          title: book.title,
          description: book.description,
          genre: book.genre,
          tags: book.tags,
          status: book.status,
          chapterCount: book.chapters.length
        },
        author: author
          ? {
              id: author.id,
              name: author.name,
              avatar: author.avatar
            }
          : undefined
      }
    });
  };

  const handleOpenVirtualBookCommentReport = (book: VirtualBook, comment: Comment) => {
    const commentAuthor = allStudents.find(s => s.id === comment.authorId);

    openReportModal({
      targetType: 'virtual_book_comment',
      targetId: comment.id,
      reportedUserId: comment.authorId,
      title: 'Kitap Yorumunu Şikayet Et',
      previewText: comment.text,
      snapshot: {
        virtualBook: {
          id: book.id,
          title: book.title,
          authorId: book.authorId
        },
        comment,
        commentAuthor: commentAuthor
          ? {
              id: commentAuthor.id,
              name: commentAuthor.name,
              avatar: commentAuthor.avatar
            }
          : undefined
      }
    });
  };

  const handleOpenVirtualChapterReport = (book: VirtualBook, chapter: VirtualBookChapter) => {
    openReportModal({
      targetType: 'virtual_book_chapter',
      targetId: chapter.id,
      reportedUserId: book.authorId,
      title: 'Bölümü Şikayet Et',
      previewText: `${chapter.title} — ${chapter.content.slice(0, 180)}${chapter.content.length > 180 ? '…' : ''}`,
      snapshot: {
        virtualBook: {
          id: book.id,
          title: book.title,
          authorId: book.authorId
        },
        chapter: {
          id: chapter.id,
          title: chapter.title,
          content: chapter.content,
          createdAt: chapter.createdAt,
          isDraft: chapter.isDraft
        }
      }
    });
  };

  const handleOpenVirtualChapterCommentReport = (book: VirtualBook, chapter: VirtualBookChapter, comment: Comment) => {
    const commentAuthor = allStudents.find(s => s.id === comment.authorId);

    openReportModal({
      targetType: 'virtual_book_chapter_comment',
      targetId: comment.id,
      reportedUserId: comment.authorId,
      title: 'Bölüm Yorumunu Şikayet Et',
      previewText: comment.text,
      snapshot: {
        virtualBook: {
          id: book.id,
          title: book.title,
          authorId: book.authorId
        },
        chapter: {
          id: chapter.id,
          title: chapter.title
        },
        comment,
        commentAuthor: commentAuthor
          ? {
              id: commentAuthor.id,
              name: commentAuthor.name,
              avatar: commentAuthor.avatar
            }
          : undefined
      }
    });
  };

  const submitReport = async () => {
    if (!reportTarget || !onReportContent || isSubmittingReport) return;

    setIsSubmittingReport(true);

    try {
      await onReportContent({
        targetType: reportTarget.targetType,
        targetId: reportTarget.targetId,
        reason: reportReason,
        description: reportDescription.trim() || undefined,
        reportedUserId: reportTarget.reportedUserId,
        snapshot: reportTarget.snapshot
      });
      alert('Şikayetiniz başarıyla gönderildi.');
      closeReportModal();
    } catch (error) {
      console.error('Şikayet gönderilemedi:', error);
      alert('Şikayet gönderilirken bir hata oluştu.');
      setIsSubmittingReport(false);
    }
  };

  // PDF İndirme Fonksiyonu
  const downloadChapterAsPDF = (chapter: BookChapter, bookTitle: string) => {
    const content = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${chapter.title} - ${bookTitle}</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 40px; max-width: 800px; margin: 0 auto; }
    h1 { color: #1a1a1a; font-size: 24px; }
    h2 { color: #666; font-size: 18px; margin-top: 30px; }
    p { line-height: 1.8; color: #333; text-align: justify; }
    .meta { color: #999; font-size: 12px; margin-top: 40px; border-top: 1px solid #eee; padding-top: 20px; }
  </style>
</head>
<body>
  <h1>${bookTitle}</h1>
  <h2>${chapter.title}</h2>
  <p>${chapter.content.replace(/\n/g, '<br>')}</p>
  <div class="meta">
    <p>Bu kitap EMAİHL Kütüphane uygulamasından indirilmiştir.</p>
    <p>İndirme Tarihi: ${new Date().toLocaleDateString('tr-TR')}</p>
  </div>
</body>
</html>`;

    const blob = new Blob([content], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bookTitle} - ${chapter.title}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    alert('Kitap indirildi! HTML olarak kaydedildi. Yazdırmak için Ctrl+P yapabilirsiniz.');
  };

  const visibleMessages = messages.filter(m => {
    if ((m.hiddenForUserIds || []).includes(student.id)) return false;
    if (m.senderId !== student.id && m.receiverId !== student.id) return false;
    return true;
  });
  const filteredNotifications = notifications.filter(shouldDisplayNotification);
  const unreadDirectMessages = visibleMessages.filter(
    m => m.receiverId === student.id && m.senderId !== ADMIN_CHAT_ID && !m.isDeleted && !m.readAt
  );
  const settingsQuickStats = [
    { label: 'Kaydedilen', value: `${student.savedPostIds?.length || 0}` },
    { label: 'Takip', value: `${getSafeFollowingIds(student).length}` },
    { label: 'DM', value: `${visibleMessages.filter(m => m.senderId === student.id || m.receiverId === student.id).length}` },
    { label: 'Kitap', value: `${ownedVirtualBooks.length}` }
  ];

  const displayedSavedPosts = showSavedPostsOnProfile
    ? posts.filter(p => student.savedPostIds?.includes(p.id))
    : [];
  const profileReadingStatItems = [
    { label: 'Toplam kitap', value: `${myLoans.length}` },
    { label: 'Aktif ödünç', value: `${activeLoans.length}` },
    { label: 'Sanal kitap', value: `${ownedVirtualBooks.length}` },
    { label: 'Toplam beğeni', value: `${formatCompactNumber(totalVirtualLikes)}` }
  ];

  const adminConversationMessages = visibleMessages.filter(
    m =>
      (m.senderId === ADMIN_CHAT_ID && m.receiverId === student.id) ||
      (m.senderId === student.id && m.receiverId === ADMIN_CHAT_ID)
  );

  const activeChatStudent = activeChatId === ADMIN_CHAT_ID
    ? { id: ADMIN_CHAT_ID, name: 'Yönetim', avatar: '🛡️', studentNumber: 'ADMIN' } as Student
    : allStudents.find(s => s.id === activeChatId);

  const chatMessages = visibleMessages.filter(m => 
    (m.senderId === student.id && m.receiverId === activeChatId) ||
    (m.senderId === activeChatId && m.receiverId === student.id)
  );
  const isAdminChat = activeChatId === ADMIN_CHAT_ID;
  const activeChatStudentSettings =
    activeChatStudent && activeChatId !== ADMIN_CHAT_ID
      ? (((activeChatStudent as any).settings || {}) as any)
      : null;
  const activeChatAllowsReadReceipts = isAdminChat
    ? false
    : (activeChatStudentSettings?.messaging?.showReadReceipts ?? true);
  const lastOutgoingMessageId =
    [...chatMessages].reverse().find(message => message.senderId === student.id && !message.isDeleted)?.id || null;

  const searchedStudents = allStudents.filter(s => 
    s.id !== student.id && 
    canViewProfile(s) &&
    (s.studentNumber.includes(searchTerm) || s.name.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const dmSearchResults = allStudents.filter(s =>
    s.id !== student.id &&
    canViewProfile(s) &&
    canMessageStudent(s) &&
    (s.studentNumber.includes(dmSearchTerm) || s.name.toLowerCase().includes(dmSearchTerm.toLowerCase()))
  );

  const isBookCurrentlyAvailable = (bookId: string) => {
    const hasActiveLoan = loans.some(loan => loan.bookId === bookId && loan.status === 'Active');
    return !hasActiveLoan;
  };

  const discoverPeople = allStudents.filter(s =>
    s.id !== student.id &&
    mergedStudentSettings.account.allowProfileSuggestions &&
    (s.studentNumber.includes(bookSearchQuery) || s.name.toLowerCase().includes(bookSearchQuery.toLowerCase()))
  );
  const discoverBooks = books.filter(b => {
    const matchesSearch = !bookSearchQuery || b.title.toLowerCase().includes(bookSearchQuery.toLowerCase()) || b.author.toLowerCase().includes(bookSearchQuery.toLowerCase());
    const matchesCategory = !categoryFilter || b.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });
  const discoverVirtualBooks = publicVirtualBooks.filter(book => {
    const query = bookSearchQuery.toLowerCase();
    const author = allStudents.find(s => s.id === book.authorId);

    return (
      !bookSearchQuery ||
      book.title.toLowerCase().includes(query) ||
      (book.description || '').toLowerCase().includes(query) ||
      (book.genre || '').toLowerCase().includes(query) ||
      (book.tags || []).some(tag => tag.toLowerCase().includes(query)) ||
      (author?.name || '').toLowerCase().includes(query)
    );
  });
  const filteredDiscoverPeople = discoverPeople.filter(canViewProfile);
  const filteredDiscoverBooks = discoverBooks;
  const filteredDiscoverVirtualBooks = discoverVirtualBooks.filter(book => {
    if (book.authorId === student.id) return true;
    const author = allStudents.find(s => s.id === book.authorId);
    return author ? canViewProfile(author) : true;
  });
  const showPeopleSection = discoverSection === 'all' || discoverSection === 'people';
  const showBooksSection = discoverSection === 'all' || discoverSection === 'books';
  const showVirtualBooksSection = discoverSection === 'all' || discoverSection === 'virtual-books';

  const avatarCategories = [
    {
      title: 'Öğrenciler',
      emojis: ['👨‍🎓', '👩‍🎓', '🧑‍🎓', '👦', '👧', '🧒', '👨', '👩', '🧑', '👱', '👩‍🦱', '👨‍🦱']
    },
    {
      title: 'Kitap & Okul',
      emojis: ['📚', '📖', '📘', '📗', '📙', '📝', '✏️', '📐', '🎒', '🏫', '🧪', '🎓']
    },
    {
      title: 'Spor',
      emojis: ['⚽', '🏀', '🏐', '🎾', '🏓', '🥊', '🏸', '🥋', '🏃', '🚴', '🏊', '⛹️']
    },
    {
      title: 'Müzik & Sanat',
      emojis: ['🎸', '🎹', '🎤', '🎧', '🎻', '🥁', '🎨', '🖌️', '🎬', '📷', '🎭', '🩰']
    },
    {
      title: 'Hayvanlar',
      emojis: ['🦁', '🦊', '🦉', '🐼', '🐯', '🐨', '🐸', '🐶', '🐱', '🦄', '🐰', '🐻']
    },
    {
      title: 'Doğa & Fantastik',
      emojis: ['🌟', '🔥', '❄️', '🌙', '☀️', '⚡', '🌈', '🌸', '🍀', '🪐', '🐉', '🧚']
    },
    {
      title: 'Teknoloji & Gelecek',
      emojis: ['🚀', '🤖', '💻', '🖥️', '⌨️', '🕹️', '📱', '🔋', '🛸', '🛰️', '⚙️', '🧠']
    }
  ];
  const messageReactionEmojis = ['❤️', '😂', '👍', '😮', '😢', '🔥'];
  const reportReasonOptions: { value: ReportReason; label: string }[] = [
    { value: 'spam', label: 'Spam' },
    { value: 'hakaret', label: 'Hakaret' },
    { value: 'zorbalik', label: 'Zorbalık' },
    { value: 'tehdit', label: 'Tehdit' },
    { value: 'taciz', label: 'Taciz' },
    { value: 'uygunsuz_dil', label: 'Uygunsuz Dil' },
    { value: 'dolandiricilik', label: 'Dolandırıcılık' },
    { value: 'diger', label: 'Diğer' }
  ];

  return (
    <div className={screenContainerClass}>
      
      {/* ÜST BAR */}
      <header className={`fixed top-0 left-0 right-0 z-50 h-16 flex items-center justify-between px-4 border-b ${isDarkMode ? 'bg-slate-950/80 border-slate-800' : 'bg-white/80 border-slate-100'} backdrop-blur-md`}>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white font-black">E</div>
          <h1 className="text-xl font-black tracking-tight">Kütüphane</h1>
        </div>
        <div className="flex items-center gap-4">
          <button onClick={() => setActiveTab('notifications')} className="text-2xl relative">
            ❤️
            {filteredNotifications.some(n => !n.isRead) && (
              <span className="absolute top-0 right-0 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white dark:border-slate-950"></span>
            )}
          </button>
          <button onClick={() => setActiveTab('dm')} className="text-2xl relative">
            💬
            {unreadDirectMessages.length > 0 && (
              <span className="absolute top-0 right-0 w-4 h-4 bg-red-500 rounded-full text-[10px] flex items-center justify-center border-2 border-white dark:border-slate-950">!</span>
            )}
          </button>
        </div>
      </header>

      {/* ALT NAVİGASYON */}
      <nav className={`fixed bottom-0 left-0 right-0 z-50 h-16 border-t ${isDarkMode ? 'bg-slate-950/80 border-slate-800' : 'bg-white/80 border-slate-100'} backdrop-blur-md flex items-center justify-around px-2`}>
        <button onClick={() => setActiveTab('home')} className={`text-2xl p-2 rounded-xl ${activeTab === 'home' ? 'bg-slate-100 dark:bg-slate-900' : ''}`}>🏠</button>
        <button onClick={() => setActiveTab('discover')} className={`text-2xl p-2 rounded-xl ${activeTab === 'discover' ? 'bg-slate-100 dark:bg-slate-900' : ''}`}>🔍</button>
        <button 
          onClick={() => setActiveTab('add')} 
          className="w-12 h-12 bg-gradient-to-tr from-yellow-400 via-red-500 to-purple-600 rounded-2xl flex items-center justify-center text-white text-2xl shadow-lg -translate-y-2 border-4 border-white dark:border-slate-950"
        >
          +
        </button>
        <button
          onClick={() => setActiveTab('dm')}
          className={`text-2xl p-2 rounded-xl relative ${activeTab === 'dm' ? 'bg-slate-100 dark:bg-slate-900' : ''}`}
          aria-label="Mesajlar"
        >
          💬
          {unreadDirectMessages.length > 0 && (
            <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border border-white dark:border-slate-950"></span>
          )}
        </button>
        <button onClick={() => setActiveTab('profile')} className={`text-2xl p-2 rounded-xl ${activeTab === 'profile' ? 'bg-slate-100 dark:bg-slate-900' : ''}`}>
          <div className="w-6 h-6 rounded-full border border-slate-400 flex items-center justify-center text-[10px]">
            {(allStudents.find(s => s.id === student.id)?.avatar) || '👤'}
          </div>
        </button>
      </nav>

      {/* ANA İÇERİK */}
      <main className="pt-20 pb-24 px-2 max-w-md mx-auto overflow-x-hidden">
        
        {activeTab === 'home' && (
          <div className={`space-y-3 ${sectionFadeClass}`}>
            {/* STORIES - KATEGORİLER */}
            <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide">
              <button 
                onClick={() => setActiveTab('catalog')}
                className="flex flex-col items-center gap-1 shrink-0"
              >
                <div className={`w-16 h-16 rounded-full p-0.5 bg-gradient-to-tr from-yellow-400 via-red-500 to-purple-600`}>
                  <div className={`w-full h-full rounded-full border-2 ${isDarkMode ? 'border-slate-950 bg-slate-900' : 'border-white bg-slate-50'} flex items-center justify-center text-2xl`}>
                    🏠
                  </div>
                </div>
                <span className={`text-[10px] font-bold truncate w-16 text-center text-blue-500`}>Tümü</span>
              </button>
              {categories.map((cat: string, i: number) => (
                <button 
                  key={i} 
                  onClick={() => setCategoryFilter(cat === categoryFilter ? null : cat)}
                  className="flex flex-col items-center gap-1 shrink-0"
                >
                  <div className={`w-16 h-16 rounded-full p-0.5 ${categoryFilter === cat ? 'bg-gradient-to-tr from-yellow-400 via-red-500 to-purple-600' : 'bg-slate-200'}`}>
                    <div className={`w-full h-full rounded-full border-2 ${isDarkMode ? 'border-slate-950 bg-slate-900' : 'border-white bg-slate-50'} flex items-center justify-center text-xl font-bold`}>
                      {cat.substring(0, 2).toUpperCase()}
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold truncate w-16 text-center ${categoryFilter === cat ? 'text-blue-500' : ''}`}>{cat}</span>
                </button>
              ))}
            </div>

            {/* DUYURU (ADMIN SÖZÜ) */}
            {announcement.text && !categoryFilter && (
              <div className={`rounded-3xl p-6 bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-xl relative overflow-hidden`}>
                <div className="absolute top-0 right-0 p-4 opacity-10 text-6xl italic font-serif">"</div>
                <h3 className="text-lg font-black mb-1">{announcement.title || 'Günün Sözü'}</h3>
                <p className="text-sm font-medium leading-relaxed italic">"{announcement.text}"</p>
              </div>
            )}

            {/* ÖNE ÇIKAN KİTAPLAR - Rastgele Kitap Önerileri */}
            {!categoryFilter && books.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-widest opacity-40">📚 Keşfet</h3>
                  <button onClick={() => setActiveTab('discover')} className="text-[10px] font-bold text-emerald-500">Tümünü Gör →</button>
                </div>
                <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide">
                  {books.slice(0, 6).map(book => (
                    <div 
                      key={book.id}
                      onClick={() => { setSelectedBook(book); setActiveTab('book-detail'); }}
                      className={`shrink-0 w-28 p-3 rounded-2xl border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'} text-center cursor-pointer hover:shadow-lg transition-all`}
                    >
                      <div className={`w-full h-24 rounded-xl flex items-center justify-center text-3xl mb-2 overflow-hidden ${book.coverImage || book.coverEmoji ? '' : 'bg-blue-50 dark:bg-blue-900/20'}`}>
                        {book.coverImage ? (
                          <img src={book.coverImage} alt={book.title} className="w-full h-full object-cover" />
                        ) : (
                          book.coverEmoji || '📖'
                        )}
                      </div>
                      <p className="text-[9px] font-bold truncate">{book.title}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* FEED (POSTLAR VE KİTAPLAR) */}
            <div className={contentSpacingClass}>
              {categoryFilter && (
                <div className="space-y-4">
                  <h3 className="text-xs font-black uppercase tracking-widest opacity-40">{categoryFilter} Kategorisindeki Kitaplar</h3>
                  <div className="grid grid-cols-2 gap-4">
                    {books.filter(b => b.category === categoryFilter).map(book => (
                      <div key={book.id} className={`p-4 rounded-2xl border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'} text-center`}>
                        <div className="text-4xl mb-2">📘</div>
                        <p className="text-[10px] font-bold truncate">{book.title}</p>
                        <p className="text-[8px] opacity-50">{book.author}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {posts
                .filter(p => {
                  const isApproved = p.isAIApproved !== false;
                  if (!categoryFilter) return isApproved;
                  const taggedBook = books.find(b => b.id === p.taggedBookId);
                  return isApproved && taggedBook?.category === categoryFilter;
                })
                .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                .map(post => {
                const author = allStudents.find(s => s.id === post.authorId);
                const isLiked = post.likes.includes(student.id);
                const taggedBook = books.find(b => b.id === post.taggedBookId);
                
                return (
                  <div key={post.id} id={`post-${post.id}`} className={`rounded-3xl border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'} overflow-hidden shadow-sm transition-all`}>
                    <div className="p-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <button onClick={() => author && openProfile(author.id)} className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xl hover:scale-110 transition-transform cursor-pointer">{author?.avatar || '👤'}</button>
                        <div>
                          <button onClick={() => author && openProfile(author.id)} className="font-bold text-sm hover:text-blue-500 transition-colors">{author?.name || 'Bilinmeyen Kullanıcı'}</button>
                          <p className="text-[10px] opacity-50">{new Date(post.timestamp).toLocaleDateString('tr-TR')}</p>
                        </div>
                      </div>
                    </div>
                    
                    <div className="px-4 pb-4">
                      <p className="text-sm leading-relaxed">{post.content}</p>
                      {taggedBook && (
                        <div className={`mt-3 p-3 rounded-2xl flex items-center gap-3 border ${isDarkMode ? 'bg-blue-500/10 border-blue-500/20' : 'bg-blue-50 border-blue-100'}`}>
                          <div className="text-2xl">📘</div>
                          <div className="flex-1 overflow-hidden">
                            <p className="text-[10px] font-black uppercase tracking-widest text-blue-500">Bahsedilen Kitap</p>
                            <p className="text-xs font-bold truncate">{taggedBook.title}</p>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className={`px-4 py-3 border-t ${isDarkMode ? 'border-slate-800' : 'border-slate-100'} flex items-center gap-4 flex-wrap`}>
                      <button 
                        onClick={async () => {
                          const newLikes = isLiked 
                            ? post.likes.filter(id => id !== student.id)
                            : [...post.likes, student.id];
                          await onUpdatePost({ ...post, likes: newLikes });
                        }}
                        className={`flex items-center gap-1.5 text-sm font-bold ${isLiked ? 'text-red-500' : 'opacity-60'}`}
                      >
                        {isLiked ? '❤️' : '🤍'} {post.likes.length}
                      </button>
                      {canInteractWithPostComments(post) && (
                        <button 
                          onClick={() => setActivePostIdForComments(activePostIdForComments === post.id ? null : post.id)}
                          className={`flex items-center gap-1.5 text-sm font-bold ${activePostIdForComments === post.id ? 'text-blue-500' : 'opacity-60'}`}
                        >
                          💬 {post.comments.length}
                        </button>
                      )}
                      {onReportContent && (
                        <button
                          onClick={() => handleOpenPostReport(post)}
                          className="flex items-center gap-1.5 text-sm font-bold text-amber-500"
                        >
                          🚨 Şikayet
                        </button>
                      )}
                      <button 
                        onClick={() => toggleSavePost(post.id)}
                        className={`flex items-center gap-1.5 text-sm font-bold ${student.savedPostIds?.includes(post.id) ? 'text-yellow-500' : 'opacity-60'} ml-auto`}
                      >
                        {student.savedPostIds?.includes(post.id) ? '🔖' : '📑'}
                      </button>
                    </div>

                    {activePostIdForComments === post.id && canInteractWithPostComments(post) && (
                      <div className={`px-4 pb-4 space-y-3 ${sectionFadeClass} border-t ${isDarkMode ? 'border-slate-800' : 'border-slate-100'} pt-3`}>
                        {post.comments.filter(c => c.isAIApproved !== false).map(c => {
                          const cAuthor = allStudents.find(s => s.id === c.authorId);
                          return (
                            <div key={c.id} className="flex gap-2">
                              <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-[10px] shrink-0">{cAuthor?.avatar || '👤'}</div>
                              <div className="flex-1 bg-slate-50 dark:bg-slate-900 p-2 rounded-xl">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-[10px] font-bold">{cAuthor?.name}</p>
                                    <p className="text-[11px] leading-tight">{c.text}</p>
                                  </div>
                                  {onReportContent && (
                                    <button
                                      onClick={() => handleOpenPostCommentReport(post, c)}
                                      className="shrink-0 text-[10px] font-black text-amber-500"
                                    >
                                      🚨
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        <div className="flex gap-2 pt-2">
                          <input 
                            type="text"
                            placeholder="Yorum yap..."
                            className={`flex-1 p-2 rounded-xl text-[11px] outline-none ${isDarkMode ? 'bg-slate-800' : 'bg-slate-50'}`}
                            value={commentInput}
                            onChange={(e) => setCommentInput(e.target.value)}
                            onKeyPress={(e) => e.key === 'Enter' && addComment(post)}
                          />
                          <button onClick={() => addComment(post)} className="text-xl">🚀</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* KİTAP OKUMA AKTİVİTELERİ */}
              {allStudents.filter(s => student.followingIds?.includes(s.id)).map(friend => {
                const friendLoans = loans.filter(l => l.studentId === friend.id && l.status === 'Active');
                return friendLoans.map(loan => {
                  const book = books.find(b => b.id === loan.bookId);
                  return (
                    <div key={loan.id} className={`rounded-3xl border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'} overflow-hidden shadow-sm`}>
                      <div className="p-4 flex items-center gap-3">
                        <button onClick={() => openProfile(friend.id)} className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xl hover:scale-110 transition-transform cursor-pointer">{friend.avatar || '👤'}</button>
                        <button onClick={() => openProfile(friend.id)} className="text-sm font-bold hover:text-blue-500 transition-colors">{friend.name} bir kitap okuyor</button>
                      </div>
                      <div className="aspect-square bg-gradient-to-br from-blue-500/10 to-indigo-500/10 flex items-center justify-center text-8xl">📘</div>
                      <div className="p-4">
                        <p className="text-sm"><span className="font-bold">{friend.name}</span> şu an <span className="text-blue-500 font-black">{book?.title}</span> kitabını keşfediyor.</p>
                      </div>
                    </div>
                  );
                });
              })}
            </div>
          </div>
        )}

        {activeTab === 'catalog' && (
          <div className={`space-y-8 ${sectionFadeClass}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-black">Kitap Kataloğu</h2>
              <button onClick={() => setActiveTab('home')} className="text-sm font-bold opacity-50">← Geri</button>
            </div>

            {/* Kategori Seçimi */}
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
              <button 
                onClick={() => setCategoryFilter(null)}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${!categoryFilter ? 'bg-blue-600 text-white shadow-lg' : 'bg-slate-100 dark:bg-slate-900 text-slate-500'}`}
              >
                Hepsi
              </button>
              {categories.map((cat: string) => (
                <button 
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${categoryFilter === cat ? `${currentAccentTheme.solid} shadow-lg` : 'bg-slate-100 dark:bg-slate-900 text-slate-500'}`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4">
              {books.filter(b => !categoryFilter || b.category === categoryFilter).map(book => {
                const isReservedByMe = book.reservedBy === student.id;
                const isReservedByOther = Boolean(book.reservedBy && book.reservedBy !== student.id);
                const reserveDate = book.reservationDate ? new Date(book.reservationDate) : null;
                const isExpired = Boolean(reserveDate && (new Date().getTime() - reserveDate.getTime() > 2 * 24 * 60 * 60 * 1000));
                const isAvailable = isBookCurrentlyAvailable(book.id);

                return (
                  <div key={book.id} className={`p-6 rounded-[32px] border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'} shadow-sm flex items-center gap-6 group hover:shadow-xl transition-all`}>
                    <div className="w-16 h-20 rounded-2xl bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center text-3xl shrink-0 group-hover:scale-110 transition-transform">📘</div>
                    <div className="flex-1 overflow-hidden">
                      <h4 className="font-black text-slate-800 dark:text-white truncate">{book.title}</h4>
                      <p className="text-xs font-bold text-slate-400 mb-2">{book.author}</p>
                      <div className="flex items-center gap-2">
                        <span className={`text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${isAvailable ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'}`}>
                          {isAvailable ? 'Rafta' : 'Ödünçte'}
                        </span>
                        {book.reservedBy && !isExpired && (
                          <span className="text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-500">AYIRTILDI</span>
                        )}
                      </div>
                    </div>
                    <button 
                      disabled={!isAvailable || (isReservedByOther && !isExpired)}
                      onClick={async () => {
                        if (isReservedByMe) {
                          await onUpdateBook({ ...book, reservedBy: undefined, reservationDate: undefined });
                          alert('Rezervasyon iptal edildi.');
                        } else {
                          await onUpdateBook({ 
                            ...book, 
                            reservedBy: student.id, 
                            reservationDate: new Date().toISOString() 
                          });
                          alert('Kitap 2 günlüğüne adınıza ayırtıldı! Kütüphaneden almayı unutmayın.');
                        }
                      }}
                      className={`px-4 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all ${
                        isReservedByMe 
                          ? 'bg-rose-500 text-white' 
                          : (!isAvailable || (isReservedByOther && !isExpired))
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                            : 'bg-slate-900 dark:bg-white dark:text-slate-900 text-white'
                      }`}
                    >
                      {isReservedByMe ? 'İptal Et' : 'Ayırt (2 Gün)'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'search' && (
          <div className={`space-y-6 ${sectionFadeClass}`}>
            <h2 className="text-2xl font-black">Keşfet</h2>
            <div className={`flex items-center gap-3 p-4 rounded-2xl ${isDarkMode ? 'bg-slate-900 border border-slate-800' : 'bg-slate-50 border border-slate-100'}`}>
              <span className="text-xl">🔍</span>
              <input 
                type="text" 
                placeholder="Öğrenci No veya İsim..."
                className="bg-transparent outline-none flex-1 text-sm"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="space-y-4">
              {searchedStudents.map(s => (
                <div key={s.id} className={`flex items-center justify-between p-4 rounded-2xl ${isDarkMode ? 'bg-slate-900/50' : 'bg-slate-50'}`}>
                  <div className="flex items-center gap-4">
                    <button onClick={() => openProfile(s.id)} className="w-12 h-12 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-2xl hover:scale-110 transition-transform cursor-pointer">{s.avatar || '👤'}</button>
                    <div>
                      <button onClick={() => openProfile(s.id)} className="font-bold text-sm hover:text-blue-500 transition-colors">{s.name}</button>
                      <p className="text-[10px] opacity-50">{s.studentNumber}</p>
                    </div>
                  </div>
                  <button 
                    onClick={() => toggleFollow(s.id)}
                    className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                      student.followingIds?.includes(s.id) 
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-500' 
                        : 'bg-blue-600 text-white shadow-lg shadow-blue-500/20'
                    }`}
                  >
                    {student.followingIds?.includes(s.id) ? 'Takiptesin' : 'Takip Et'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'add' && (
          <div className={`space-y-6 ${sectionFadeClass}`}>
            <h2 className="text-2xl font-black">Yeni Paylaşım</h2>
            <div className={`p-6 rounded-[32px] border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'} shadow-sm`}>
              <textarea 
                placeholder="Neler düşünüyorsun?"
                className="w-full h-40 bg-transparent outline-none resize-none text-sm leading-relaxed"
                value={postInput}
                onChange={(e) => setPostInput(e.target.value)}
              />
              
              <div className="mt-4 pt-4 border-t dark:border-slate-800 space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest opacity-40">Kitap Ara (Opsiyonel)</label>
                <div className="relative">
                  <input 
                    type="text"
                    placeholder="Kitap adı yazın..."
                    className={`w-full p-4 rounded-2xl text-xs font-bold outline-none border ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-100'}`}
                    value={bookSearchText}
                    onChange={(e) => setBookSearchText(e.target.value)}
                  />
                  {bookSearchText && (
                    <div className={`absolute top-full left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-2xl border z-10 ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-100 shadow-lg'}`}>
                      {books.filter(b => b.title.toLowerCase().includes(bookSearchText.toLowerCase())).map(b => (
                        <button
                          key={b.id}
                          onClick={() => { setTaggedBookId(b.id); setBookSearchText(''); }}
                          className={`w-full text-left p-3 text-xs hover:bg-slate-100 dark:hover:bg-slate-700 ${isDarkMode ? 'text-white' : 'text-slate-800'}`}
                        >
                          <span className="font-bold">{b.title}</span>
                          <span className="opacity-50 ml-2">- {b.author}</span>
                        </button>
                      ))}
                      {books.filter(b => b.title.toLowerCase().includes(bookSearchText.toLowerCase())).length === 0 && (
                        <p className="p-3 text-xs opacity-50">Kitap bulunamadı</p>
                      )}
                    </div>
                  )}
                </div>
                {taggedBookId && books.find(b => b.id === taggedBookId) && (
                  <div className="flex items-center gap-2 p-2 bg-blue-500/10 rounded-xl">
                    <span className="text-lg">📘</span>
                    <span className="text-xs font-bold text-blue-500">{books.find(b => b.id === taggedBookId)?.title}</span>
                    <button onClick={() => setTaggedBookId('')} className="ml-auto text-xs opacity-50">✕</button>
                  </div>
                )}
              </div>

              <div className="flex justify-center pt-6 mt-4 border-t dark:border-slate-800">
                <button 
                  onClick={handleCreatePost}
                  disabled={!postInput.trim() || isPosting}
                  className="px-12 py-3 bg-blue-600 text-white rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-lg shadow-blue-500/20 disabled:opacity-50"
                >
                  {isPosting ? 'Bekleyin AI Onaylıyor...' : 'Paylaş'}
                </button>
              </div>
            </div>
            <div className={`p-4 rounded-2xl ${isDarkMode ? 'bg-blue-500/10 text-blue-400' : 'bg-blue-50 text-blue-600'} text-[10px] font-bold`}>
              💡 Not: Tüm paylaşımlar EMAİHL topluluk kurallarına göre AI tarafından denetlenmektedir.
            </div>
          </div>
        )}

        {activeTab === 'dm' && !activeChatId && (
          <div className={`space-y-5 ${sectionFadeClass}`}>
            <div className={`rounded-[28px] p-5 border shadow-sm ${isDarkMode ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-white'}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-black uppercase tracking-[0.2em] opacity-40">Mesaj Kutusu</p>
                  <h2 className="text-2xl font-black mt-1">DM</h2>
                  <p className="text-xs opacity-60 mt-1">Takip ettiklerin ve konuştuğun kişiler burada görünüyor.</p>
                </div>
                <div className={`px-3 py-2 rounded-2xl text-xs font-black ${isDarkMode ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-700'}`}>
                  {(allStudents.filter(s => {
                    const hasExchangedMessages = visibleMessages.some(m => 
                      (m.senderId === student.id && m.receiverId === s.id) || 
                      (m.senderId === s.id && m.receiverId === student.id)
                    );
                    return s.id !== student.id && (hasExchangedMessages || student.followingIds?.includes(s.id));
                  }).length + (adminConversationMessages.length > 0 ? 1 : 0))} sohbet
                </div>
              </div>
            </div>

            <div className={`sticky top-20 z-10 rounded-2xl border px-4 py-3 backdrop-blur-md space-y-3 ${isDarkMode ? 'bg-slate-950/85 border-slate-800' : 'bg-white/85 border-slate-100 shadow-sm'}`}>
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center text-lg ${isDarkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>💬</div>
                <div className="min-w-0">
                  <p className="text-sm font-black">Sohbetlerin</p>
                  <p className="text-[11px] opacity-50 truncate">Yeni mesajlar burada öne çıkarılır.</p>
                </div>
              </div>
              <div className={`rounded-2xl border px-3 py-3 ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-100'}`}>
                <div className="flex items-center gap-2">
                  <span className="text-sm">🔎</span>
                  <input
                    type="text"
                    placeholder="Sohbet ara: isim veya okul no"
                    className="w-full bg-transparent outline-none text-xs"
                    value={dmSearchTerm}
                    onChange={(e) => setDmSearchTerm(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {[
                ...(adminConversationMessages.length > 0 &&
                (!dmSearchTerm.trim() || 'yönetim admin sistem'.includes(dmSearchTerm.trim().toLowerCase()))
                  ? [{
                      id: ADMIN_CHAT_ID,
                      name: 'Yönetim',
                      avatar: '🛡️',
                      studentNumber: 'ADMIN'
                    } as Student]
                  : []),
                ...(dmSearchTerm.trim() ? dmSearchResults : allStudents.filter(s => {
                  const hasExchangedMessages = visibleMessages.some(m => 
                    (m.senderId === student.id && m.receiverId === s.id) || 
                    (m.senderId === s.id && m.receiverId === student.id)
                  );
                  return s.id !== student.id && (hasExchangedMessages || student.followingIds?.includes(s.id));
                }))
              ].map(s => {
                const lastMsg = [...visibleMessages].reverse().find(m => 
                  (m.senderId === student.id && m.receiverId === s.id) || 
                  (m.senderId === s.id && m.receiverId === student.id)
                );
                const unreadCount = visibleMessages.filter(
                  m => m.senderId === s.id && m.receiverId === student.id && !m.isDeleted && !m.readAt
                ).length;
                return (
                  <button 
                    key={s.id}
                    onClick={() => {
                      if (s.id !== ADMIN_CHAT_ID && !canStartDmWithUser(s.id)) return;
                      setActiveChatId(s.id);
                      void markConversationAsRead(s.id);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      openConversationActions(s.id);
                    }}
                    onMouseDown={() => startLongPress({ id: `conversation-${s.id}`, senderId: student.id, receiverId: s.id, text: '', timestamp: new Date().toISOString() } as Message, () => openConversationActions(s.id))}
                    onMouseUp={() => {
                      clearLongPress();
                    }}
                    onMouseLeave={() => {
                      clearLongPress();
                    }}
                    onTouchStart={() => startLongPress({ id: `conversation-${s.id}`, senderId: student.id, receiverId: s.id, text: '', timestamp: new Date().toISOString() } as Message, () => openConversationActions(s.id))}
                    onTouchEnd={() => {
                      clearLongPress();
                    }}
                    className={`w-full flex items-center gap-4 p-4 rounded-[24px] border text-left transition-all hover:-translate-y-0.5 hover:shadow-lg ${isDarkMode ? 'border-slate-800 bg-slate-900/60 hover:bg-slate-900' : 'border-slate-100 bg-white hover:bg-slate-50'}`}
                  >
                    <div 
                      onClick={(e) => { e.stopPropagation(); openProfile(s.id); }}
                      className="relative w-14 h-14 rounded-full bg-gradient-to-br from-sky-400 via-indigo-500 to-purple-600 p-[2px] shrink-0 cursor-pointer"
                    >
                      <div className={`w-full h-full rounded-full flex items-center justify-center text-3xl ${isDarkMode ? 'bg-slate-950' : 'bg-white'}`}>
                        {s.avatar || '👤'}
                      </div>
                      {unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1 rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center border-2 border-white dark:border-slate-950">
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 overflow-hidden">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-black truncate">{s.name}</p>
                        {lastMsg && (
                          <span className="text-[10px] opacity-40 shrink-0">
                            {new Date(lastMsg.timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                      </div>
                      <p className={`text-xs truncate mt-1 ${unreadCount > 0 ? 'font-bold text-emerald-500' : 'opacity-50'}`}>
                        {lastMsg
                          ? (lastMsg.isDeleted
                              ? 'Mesaj silindi'
                              : (mergedStudentSettings.messaging.showMessagePreview ? lastMsg.text : 'Yeni mesaj'))
                          : 'Sohbeti başlatmak için dokun...'}
                      </p>
                    </div>
                    <div className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-sm ${isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-500'}`}>
                      ›
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'notifications' && (
          <div className={`space-y-6 ${sectionFadeClass}`}>
            <h2 className="text-2xl font-black">Bildirimler</h2>
            <div className="space-y-3">
              {filteredNotifications.length === 0 ? (
                <div className="text-center py-12 opacity-40">
                  <div className="text-6xl mb-4">📭</div>
                  <p className="font-bold">Henüz bildirim yok</p>
                </div>
              ) : (
                filteredNotifications.map(n => {
                  const sender = allStudents.find(s => s.id === n.senderId);
                  return (
                    <div 
                      key={n.id} 
                      onClick={() => {
                        onMarkNotificationRead(n.id);
                        if (sender) openProfile(sender.id);
                      }}
                      className={`flex items-center gap-4 p-4 rounded-2xl border cursor-pointer transition-all active:scale-95 ${
                        n.isRead 
                          ? 'bg-transparent border-transparent opacity-60' 
                          : 'bg-blue-600/5 border-blue-600/10'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-2xl shrink-0">
                        {n.type === 'ai_rejected' ? '🤖' : (sender?.avatar || '👤')}
                      </div>
                      <div className="flex-1">
                        <p className="text-sm">
                          <span className="font-bold">{n.type === 'ai_rejected' ? 'AI Denetleyici' : (sender?.name || 'Birisi')}</span> {n.text}
                        </p>
                        <p className="text-[10px] opacity-40 mt-1">{new Date(n.timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</p>
                      </div>
                      {!n.isRead && <div className="w-2 h-2 bg-blue-600 rounded-full"></div>}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {activeTab === 'view-profile' && selectedProfileId && (
          <div className={`${sectionFadeClass} space-y-8`}>
            {(() => {
              const target = allStudents.find(s => s.id === selectedProfileId);
              if (!target) return <p>Kullanıcı bulunamadı.</p>;
              
              const targetLoans = loans.filter(l => l.studentId === target.id);
              const isFollowing = student.followingIds?.includes(target.id);
              
              return (
                <>
                  <button onClick={() => setActiveTab('home')} className="text-sm font-bold opacity-60 flex items-center gap-2 mb-4">
                    <span>←</span> Geri Dön
                  </button>

                  <div className="flex items-center gap-8">
                    <div className="w-24 h-24 rounded-full border-2 border-slate-200 dark:border-slate-800 flex items-center justify-center text-4xl bg-slate-50 dark:bg-slate-900">
                      {target.avatar || '👨‍🎓'}
                    </div>
                    <div className="flex-1">
                      <h2 className="text-xl font-black">{target.name}</h2>
                      <p className="text-xs opacity-50 mb-3">{target.studentNumber} • {target.grade}</p>
                      <div className="flex gap-4">
                        {(target as any).settings?.account?.showReadingStats !== false && (
                          <div className="text-center">
                            <p className="font-black">{targetLoans.length}</p>
                            <p className="text-[10px] opacity-40 uppercase font-bold tracking-tighter">Kitap</p>
                          </div>
                        )}
                        {(((target as any).settings?.privacy?.showFollowers) ?? true) && (
                          <button
                            onClick={() => openSocialList(`${target.name} • Takipçiler`, getSafeFollowerIds(target), 'Henüz takipçisi yok')}
                            className="text-center"
                          >
                            <p className="font-black">{getSafeFollowerIds(target).length}</p>
                            <p className="text-[10px] opacity-40 uppercase font-bold tracking-tighter">Takipçi</p>
                          </button>
                        )}
                        {(((target as any).settings?.privacy?.showFollowing) ?? true) && (
                          <button
                            onClick={() => openSocialList(`${target.name} • Takip`, getSafeFollowingIds(target), 'Henüz kimseyi takip etmiyor')}
                            className="text-center"
                          >
                            <p className="font-black">{getSafeFollowingIds(target).length}</p>
                            <p className="text-[10px] opacity-40 uppercase font-bold tracking-tighter">Takip</p>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <button 
                      onClick={() => toggleFollow(target.id)}
                      className={`flex-1 py-4 rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all active:scale-95 shadow-lg ${
                        isFollowing 
                          ? 'bg-slate-100 dark:bg-slate-900 text-slate-500 shadow-none' 
                          : 'bg-blue-600 text-white shadow-blue-500/20'
                      }`}
                    >
                      {isFollowing ? 'Takiptesin' : 'Takip Et'}
                    </button>
                    {canMessageStudent(target) && (
                      <button 
                        onClick={() => {
                          setActiveChatId(target.id);
                          setActiveTab('dm');
                          void markConversationAsRead(target.id);
                        }}
                        className={`flex-1 py-4 rounded-2xl font-black uppercase tracking-widest text-[10px] bg-slate-100 dark:bg-slate-900 transition-all active:scale-95 flex items-center justify-center gap-2`}
                      >
                        <span>💬</span> Mesaj At
                      </button>
                    )}
                  </div>

                  {((target as any).settings?.account?.showReadingStats ?? true) && (
                    <div className="space-y-4">
                      <h3 className="text-xs font-black uppercase tracking-widest opacity-40">Okuma Geçmişi</h3>
                      <div className="grid grid-cols-2 gap-4">
                        {targetLoans.length === 0 ? (
                          <p className="col-span-2 text-center py-8 opacity-40 text-xs">Henüz kitap okumamış</p>
                        ) : (
                          targetLoans.sort((a, b) => new Date(b.loanDate).getTime() - new Date(a.loanDate).getTime()).map(loan => {
                            const book = books.find(b => b.id === loan.bookId);
                            return (
                              <div key={loan.id} className={`p-4 rounded-2xl border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'} text-center relative overflow-hidden group`}>
                                {loan.status === 'Returned' && (
                                  <div className="absolute top-0 right-0 bg-slate-500 text-white text-[8px] px-2 py-0.5 rounded-bl-lg font-bold opacity-50">İADE EDİLDİ</div>
                                )}
                                <div className="text-4xl mb-2 group-hover:scale-110 transition-transform">📘</div>
                                <p className="text-[10px] font-bold truncate">{book?.title}</p>
                                <p className={`text-[8px] mt-1 ${loan.status === 'Active' ? 'text-emerald-500 font-bold' : 'opacity-40'}`}>
                                  {loan.status === 'Active' ? 'Şu an okuyor' : `İade: ${new Date(loan.returnDate || '').toLocaleDateString('tr-TR')}`}
                                </p>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {activeTab === 'profile' && (
          <div className={`${sectionFadeClass} space-y-8`}>
            {!showSettings ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-2xl font-black">Profil</h2>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setActiveTab('virtual-books')}
                      className={`px-3 h-10 rounded-xl flex items-center justify-center text-xs font-bold transition-all ${isDarkMode ? 'bg-slate-900 border border-slate-800' : 'bg-slate-50 border border-slate-100'}`}
                    >
                      📚 Sanal Kitaplarım
                    </button>
                    <button 
                      onClick={() => {
                        setShowSettings(true);
                        setSettingsSection('overview');
                      }}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl transition-all ${isDarkMode ? 'bg-slate-900 border border-slate-800' : 'bg-slate-50 border border-slate-100'}`}
                    >
                      ⚙️
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-8">
                  <div className="relative group cursor-pointer" onClick={() => setShowAvatarPicker(true)}>
                    <div className="w-24 h-24 rounded-full border-2 border-slate-200 dark:border-slate-800 flex items-center justify-center text-4xl bg-slate-50 dark:bg-slate-900 group-hover:scale-105 transition-transform">
                      {(allStudents.find(s => s.id === student.id)?.avatar) || '👨‍🎓'}
                    </div>
                    <div className="absolute bottom-0 right-0 bg-blue-500 text-white rounded-full w-7 h-7 flex items-center justify-center text-xs border-4 border-white dark:border-slate-950">+</div>
                  </div>
                  <div className="flex-1">
                    <h2 className="text-xl font-black">{student.name}</h2>
                    <p className="text-xs opacity-50 mb-3">{student.studentNumber} • {student.grade}</p>
                    <div className="flex gap-4">
                      <div className="text-center">
                        <p className="font-black">{myLoans.length}</p>
                        <p className="text-[10px] opacity-40 uppercase font-bold tracking-tighter">Kitap</p>
                      </div>
                      <button
                        onClick={() => openSocialList('Takipçilerin', getSafeFollowerIds(student), 'Henüz takipçin yok')}
                        className="text-center"
                      >
                        <p className="font-black">{getSafeFollowerIds(student).length}</p>
                        <p className="text-[10px] opacity-40 uppercase font-bold tracking-tighter">Takipçi</p>
                      </button>
                      <button
                        onClick={() => openSocialList('Takip Ettiklerin', getSafeFollowingIds(student), 'Henüz kimseyi takip etmiyorsun')}
                        className="text-center"
                      >
                        <p className="font-black">{getSafeFollowingIds(student).length}</p>
                        <p className="text-[10px] opacity-40 uppercase font-bold tracking-tighter">Takip</p>
                      </button>
                    </div>
                  </div>
                </div>

                {showReadingStatsPublicly && (
                  <div className="space-y-4">
                    <h3 className="text-xs font-black uppercase tracking-widest opacity-40">Okuma Geçmişim</h3>
                    <div className="grid grid-cols-2 gap-4">
                      {myLoans.sort((a, b) => new Date(b.loanDate).getTime() - new Date(a.loanDate).getTime()).map(loan => {
                        const book = books.find(b => b.id === loan.bookId);
                        return (
                          <div key={loan.id} className={`p-4 rounded-2xl border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'} text-center relative overflow-hidden group`}>
                            {loan.status === 'Returned' && (
                              <div className="absolute top-0 right-0 bg-slate-500 text-white text-[8px] px-2 py-0.5 rounded-bl-lg font-bold opacity-50 uppercase">İade</div>
                            )}
                            <div className="text-4xl mb-2 group-hover:scale-110 transition-transform">📘</div>
                            <p className="text-[10px] font-bold truncate">{book?.title}</p>
                            <p className={`text-[8px] mt-1 ${loan.status === 'Active' ? 'text-emerald-500 font-bold' : 'opacity-40'}`}>
                              {loan.status === 'Active' ? 'Şu an okuyor' : `İade: ${new Date(loan.returnDate || '').toLocaleDateString('tr-TR')}`}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {showSavedPostsOnProfile && (
                  <div className="space-y-4 pb-12">
                    <h3 className="text-xs font-black uppercase tracking-widest opacity-40">Kaydedilen Gönderiler</h3>
                    <div className="space-y-4">
                      {displayedSavedPosts.length === 0 ? (
                        <p className="text-center py-8 opacity-40 text-xs">Henüz bir gönderi kaydetmedin</p>
                      ) : (
                        displayedSavedPosts.map(post => {
                          const author = allStudents.find(s => s.id === post.authorId);
                          return (
                            <div key={post.id} className={`p-4 rounded-2xl border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'} flex items-center gap-4`}>
                              <div onClick={() => jumpToPost(post.id)} className="flex flex-1 items-center gap-4 cursor-pointer">
                                <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xl shrink-0">{author?.avatar || '👤'}</div>
                                <div className="flex-1 overflow-hidden">
                                  <p className="text-[10px] font-bold">{author?.name}</p>
                                  <p className="text-[11px] opacity-60 truncate">{post.content}</p>
                                </div>
                              </div>
                              <button onClick={() => toggleSavePost(post.id)} className="text-yellow-500 text-xl">🔖</button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className={`space-y-6 ${sectionFadeClass}`}>
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => {
                      if (settingsSection === 'overview') {
                        setShowSettings(false);
                      } else {
                        setSettingsSection('overview');
                      }
                    }}
                    className="text-xl"
                  >
                    ←
                  </button>
                  <div>
                    <h2 className="text-2xl font-black">Ayarlar</h2>
                    <p className="text-xs opacity-50">
                      {settingsSection === 'overview' ? 'Hesabını ve deneyimini yönet' : 'Kategori detaylarını düzenle'}
                    </p>
                  </div>
                </div>

                {settingsSection === 'overview' && (
                  <div className="space-y-5">
                    <div className={`p-5 ${settingsCardClass}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-black uppercase tracking-[0.22em] opacity-45">Ayar Merkezi</p>
                          <h3 className="text-xl font-black mt-1">Profil ve deneyim kontrolü</h3>
                          <p className={`text-xs mt-2 ${settingsMutedTextClass}`}>Instagram benzeri hızlı kartlarla tüm önemli tercihlerini düzenle.</p>
                        </div>
                        <div className="text-3xl">⚙️</div>
                      </div>

                      <div className="grid grid-cols-4 gap-2 mt-5">
                        {settingsQuickStats.map(stat => (
                          <div key={stat.label} className={`rounded-2xl p-3 text-center border ${settingsSubCardClass}`}>
                            <p className="text-sm font-black">{stat.value}</p>
                            <p className={`text-[10px] mt-1 ${settingsMutedTextClass}`}>{stat.label}</p>
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-3 mt-4">
                        <button
                          onClick={toggleDarkMode}
                          className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-700 text-white flex items-center gap-3 transition-all active:scale-95"
                        >
                          <span className="text-xl">{isDarkMode ? '🌙' : '☀️'}</span>
                          <div className="text-left">
                            <p className="text-xs font-bold">{isDarkMode ? 'Koyu Mod' : 'Açık Mod'}</p>
                            <p className="text-[10px] text-white/70">Tek dokunuş</p>
                          </div>
                        </button>
                        <button
                          onClick={onLogout}
                          className={`p-4 rounded-2xl border ${isDarkMode ? 'bg-red-500/10 border-red-500/20' : 'bg-red-50 border-red-100'} flex items-center gap-3 text-red-500 transition-all active:scale-95`}
                        >
                          <span className="text-xl">🚪</span>
                          <div className="text-left">
                            <p className="text-xs font-bold">Çıkış Yap</p>
                            <p className="text-[10px] opacity-60">Oturumu kapat</p>
                          </div>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3">
                      {settingsCategories.map(category => (
                        <button
                          key={category.key}
                          onClick={() => setSettingsSection(category.key)}
                          className={`w-full p-4 rounded-[24px] border text-left transition-all active:scale-[0.99] ${settingsCardClass}`}
                        >
                          <div className="flex items-center gap-4">
                            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl ${isDarkMode ? 'bg-slate-800' : 'bg-slate-50'}`}>
                              {category.emoji}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-black">{category.title}</p>
                                <span className={`px-2 py-1 rounded-full text-[10px] font-black ${isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
                                  {category.badge}
                                </span>
                              </div>
                              <p className={`text-[11px] mt-1 ${settingsMutedTextClass}`}>{category.description}</p>
                            </div>
                            <span className="text-lg opacity-40">›</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {settingsSection === 'appearance' && (
                  <div className="space-y-4">
                    <div className={`p-5 ${settingsCardClass}`}>
                      <p className="text-[11px] font-black uppercase tracking-[0.2em] opacity-45">Görünüm</p>
                      <h3 className="text-lg font-black mt-1">Tema ve arayüz</h3>
                      <p className={`text-xs mt-2 ${settingsMutedTextClass}`}>Kütüphane, DM ve okuma alanlarının nasıl görüneceğini ayarla.</p>
                    </div>

                    <div className={`p-4 space-y-4 ${settingsCardClass}`}>
                      <div>
                        <p className="text-sm font-bold mb-3">Tema modu</p>
                        <SettingChipSelector
                          value={mergedStudentSettings.appearance.theme}
                          options={[
                            { label: 'Açık', value: 'light' },
                            { label: 'Koyu', value: 'dark' }
                          ]}
                          onChange={(value) => updateSettingsGroup('appearance', { theme: value as 'light' | 'dark' })}
                        />
                      </div>

                      <div>
                        <p className="text-sm font-bold mb-3">Vurgu rengi</p>
                        <SettingChipSelector
                          value={mergedStudentSettings.appearance.accentColor}
                          options={[
                            { label: 'Mavi', value: 'blue' },
                            { label: 'Mor', value: 'purple' },
                            { label: 'Pembe', value: 'pink' },
                            { label: 'Zümrüt', value: 'emerald' }
                          ]}
                          onChange={(value) => updateSettingsGroup('appearance', { accentColor: value })}
                        />
                      </div>

                      <SettingToggleRow
                        title="Animasyonları göster"
                        description="Geçişler ve küçük hareket efektleri aktif kalsın."
                        checked={mergedStudentSettings.appearance.showAnimations && !mergedStudentSettings.reading.reduceMotion}
                        onClick={() => updateSettingsGroup('appearance', { showAnimations: !mergedStudentSettings.appearance.showAnimations })}
                        accent="purple"
                      />
                      <SettingToggleRow
                        title="Yüksek kontrast"
                        description="Kart ve yazıları daha güçlü kontrastla göster."
                        checked={mergedStudentSettings.appearance.highContrast}
                        onClick={() => updateSettingsGroup('appearance', { highContrast: !mergedStudentSettings.appearance.highContrast })}
                        accent="amber"
                      />
                    </div>
                  </div>
                )}

                {settingsSection === 'account' && (
                  <div className="space-y-4">
                    <div className={`p-4 space-y-4 ${settingsCardClass}`}>
                      <div>
                        <p className="text-sm font-bold mb-2">Şifre değiştir</p>
                        <div className="flex gap-2">
                          <input 
                            type="password" 
                            placeholder="Yeni Şifre"
                            className={`flex-1 p-3 rounded-xl text-xs outline-none ${isDarkMode ? 'bg-slate-800' : 'bg-slate-50'}`}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                          />
                          <button 
                            onClick={async () => {
                              if (newPassword.length < 4) return;
                              await onUpdateProfile({ ...student, password: newPassword });
                              setNewPassword('');
                              alert('Şifre güncellendi!');
                            }}
                            className="px-4 bg-blue-600 text-white rounded-xl text-xs font-bold"
                          >
                            Güncelle
                          </button>
                        </div>
                      </div>

                      <SettingToggleRow
                        title="Okuma istatistiklerini göster"
                        description="Profilinde kitap ve ilerleme sayıları görünsün."
                        checked={mergedStudentSettings.account.showReadingStats}
                        onClick={() => updateSettingsGroup('account', { showReadingStats: !mergedStudentSettings.account.showReadingStats })}
                        accent="emerald"
                      />
                      <SettingToggleRow
                        title="Kaydedilenleri profilde göster"
                        description="Kaydedilen gönderi alanın daha görünür olsun."
                        checked={mergedStudentSettings.account.showSavedPostsOnProfile}
                        onClick={() => updateSettingsGroup('account', { showSavedPostsOnProfile: !mergedStudentSettings.account.showSavedPostsOnProfile })}
                        accent="amber"
                      />
                      <SettingToggleRow
                        title="Hesap önerilerinde görün"
                        description="Keşfet bölümünde profilin daha sık önerilsin."
                        checked={mergedStudentSettings.account.allowProfileSuggestions}
                        onClick={() => updateSettingsGroup('account', { allowProfileSuggestions: !mergedStudentSettings.account.allowProfileSuggestions })}
                        accent="blue"
                      />
                    </div>
                  </div>
                )}

                {settingsSection === 'privacy' && (
                  <div className="space-y-4">
                    <div className={`p-4 space-y-4 ${settingsCardClass}`}>
                      <div>
                        <p className="text-sm font-bold mb-2">Profil görünürlüğü</p>
                        <SettingChipSelector
                          value={mergedStudentSettings.privacy.profileVisibility}
                          options={[
                            { label: 'Sadece okul', value: 'school' },
                            { label: 'Takipçiler', value: 'followers' },
                            { label: 'Herkes', value: 'public' }
                          ]}
                          onChange={(value) => updateSettingsGroup('privacy', { profileVisibility: value })}
                        />
                      </div>

                      <SettingToggleRow
                        title="Aktiflik durumunu göster"
                        description="DM ve profilde ne zaman aktif olduğunu göster."
                        checked={mergedStudentSettings.privacy.showActivityStatus}
                        onClick={() => updateSettingsGroup('privacy', { showActivityStatus: !mergedStudentSettings.privacy.showActivityStatus })}
                        accent="emerald"
                      />
                      <SettingToggleRow
                        title="Takipçi listesini göster"
                        description="Takipçi sayın ve listen daha görünür olsun."
                        checked={mergedStudentSettings.privacy.showFollowers}
                        onClick={() => updateSettingsGroup('privacy', { showFollowers: !mergedStudentSettings.privacy.showFollowers })}
                        accent="purple"
                      />
                      <SettingToggleRow
                        title="Takip listesini göster"
                        description="Takip ettiğin kişiler diğerlerine açık olsun."
                        checked={mergedStudentSettings.privacy.showFollowing}
                        onClick={() => updateSettingsGroup('privacy', { showFollowing: !mergedStudentSettings.privacy.showFollowing })}
                        accent="purple"
                      />
                      <SettingToggleRow
                        title="Gönderi yorumlarına izin ver"
                        description="Paylaşımlarına yorum yapılabilsin."
                        checked={mergedStudentSettings.privacy.allowPostComments}
                        onClick={() => updateSettingsGroup('privacy', { allowPostComments: !mergedStudentSettings.privacy.allowPostComments })}
                        accent="blue"
                      />
                      <SettingToggleRow
                        title="Etiketlenmeye izin ver"
                        description="Arkadaşların seni içeriklerde etiketleyebilsin."
                        checked={mergedStudentSettings.privacy.allowTagging}
                        onClick={() => updateSettingsGroup('privacy', { allowTagging: !mergedStudentSettings.privacy.allowTagging })}
                        accent="amber"
                      />
                    </div>
                  </div>
                )}

                {settingsSection === 'notifications' && (
                  <div className="space-y-4">
                    <div className={`p-4 space-y-3 ${settingsCardClass}`}>
                      <div className={`p-4 rounded-3xl border ${settingsSubCardClass}`}>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-black">Gerçek push bildirimi</p>
                            <p className={`text-[11px] mt-1 ${settingsMutedTextClass}`}>
                              Site kapalı olsa bile destekleyen cihazlarda telefon ve tarayıcı bildirimi düşer.
                            </p>
                          </div>
                          <span className={`px-2 py-1 rounded-full text-[10px] font-black ${
                            pushEndpoint
                              ? 'bg-emerald-500 text-white'
                              : isDarkMode
                                ? 'bg-slate-700 text-slate-200'
                                : 'bg-slate-200 text-slate-700'
                          }`}>
                            {pushEndpoint ? 'Aktif' : getPermissionLabel(notificationPermission)}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2 mt-4">
                          <button
                            onClick={() => pushEndpoint ? disablePushNotifications() : enablePushNotifications()}
                            disabled={pushBusy || !pushSupported}
                            className={`px-4 py-3 rounded-2xl text-xs font-black disabled:opacity-50 ${
                              pushEndpoint ? 'bg-red-500 text-white' : 'bg-emerald-600 text-white'
                            }`}
                          >
                            {pushBusy
                              ? 'İşleniyor...'
                              : pushEndpoint
                                ? 'Push Bildirimini Kapat'
                                : 'Push Bildirimini Aç'}
                          </button>
                          <button
                            onClick={sendTestPushNotification}
                            disabled={pushBusy || !pushEndpoint}
                            className="px-4 py-3 rounded-2xl text-xs font-black bg-blue-600 text-white disabled:opacity-50"
                          >
                            Telefona Test Bildirimi Gönder
                          </button>
                        </div>

                        <p className={`text-[11px] mt-3 ${settingsMutedTextClass}`}>
                          {pushSupported
                            ? (pushEndpoint
                              ? 'Bu cihaz için kayıtlı push aboneliği bulundu.'
                              : 'Bu cihaz henüz push için kayıtlı değil.')
                            : 'Bu tarayıcı veya cihaz push altyapısını desteklemiyor.'}
                        </p>

                        {pushStatus && (
                          <p className="text-[11px] mt-2 text-blue-500 font-semibold">{pushStatus}</p>
                        )}
                      </div>

                      <SettingToggleRow
                        title="Beğeni bildirimleri"
                        description="Gönderi ve kitap beğenileri için anlık uyarı al."
                        checked={mergedStudentSettings.notifications.likes}
                        onClick={() => updateSettingsGroup('notifications', { likes: !mergedStudentSettings.notifications.likes })}
                        accent="pink"
                      />
                      <SettingToggleRow
                        title="Yorum bildirimleri"
                        description="Gönderi ve bölüm yorumlarını kaçırma."
                        checked={mergedStudentSettings.notifications.comments}
                        onClick={() => updateSettingsGroup('notifications', { comments: !mergedStudentSettings.notifications.comments })}
                        accent="blue"
                      />
                      <SettingToggleRow
                        title="Takip bildirimleri"
                        description="Yeni takipçi kazandığında haber ver."
                        checked={mergedStudentSettings.notifications.follows}
                        onClick={() => updateSettingsGroup('notifications', { follows: !mergedStudentSettings.notifications.follows })}
                        accent="emerald"
                      />
                      <SettingToggleRow
                        title="Mesaj bildirimleri"
                        description="Yeni DM geldiğinde üst çubukta ve bildirimlerde göster."
                        checked={mergedStudentSettings.notifications.messages}
                        onClick={() => updateSettingsGroup('notifications', { messages: !mergedStudentSettings.notifications.messages })}
                        accent="purple"
                      />
                      <SettingToggleRow
                        title="Duyuru bildirimleri"
                        description="Okul duyuruları ve genel sistem haberlerini göster."
                        checked={mergedStudentSettings.notifications.announcements}
                        onClick={() => updateSettingsGroup('notifications', {
                          announcements: !mergedStudentSettings.notifications.announcements
                        })}
                        accent="amber"
                      />
                      <SettingToggleRow
                        title="Moderasyon bildirimleri"
                        description="Şikayet ve denetim kararları için bildirim göster."
                        checked={mergedStudentSettings.notifications.moderation}
                        onClick={() => updateSettingsGroup('notifications', {
                          moderation: !mergedStudentSettings.notifications.moderation
                        })}
                        accent="red"
                      />
                    </div>
                  </div>
                )}

                {settingsSection === 'messaging' && (
                  <div className="space-y-4">
                    <div className={`p-4 space-y-4 ${settingsCardClass}`}>
                      <div>
                        <p className="text-sm font-bold mb-2">Kimler DM atabilir?</p>
                        <SettingChipSelector
                          value={mergedStudentSettings.messaging.allowDMsFrom}
                          options={[
                            { label: 'Takipçiler', value: 'followers' },
                            { label: 'Okul', value: 'school' },
                            { label: 'Herkes', value: 'everyone' }
                          ]}
                          onChange={(value) => updateSettingsGroup('messaging', { allowDMsFrom: value })}
                        />
                      </div>

                      <SettingToggleRow
                        title="Mesaj önizlemesini göster"
                        description="DM listesinde son mesaj içeriğini görünür tut."
                        checked={mergedStudentSettings.messaging.showMessagePreview}
                        onClick={() => updateSettingsGroup('messaging', { showMessagePreview: !mergedStudentSettings.messaging.showMessagePreview })}
                        accent="blue"
                      />
                      <SettingToggleRow
                        title="Görüldü bilgisini paylaş"
                        description="Karşı taraf mesajını açtığını gördü etiketiyle anlayabilsin."
                        checked={mergedStudentSettings.messaging.showReadReceipts}
                        onClick={() => updateSettingsGroup('messaging', { showReadReceipts: !mergedStudentSettings.messaging.showReadReceipts })}
                        accent="emerald"
                      />
                      <SettingToggleRow
                        title="Hızlı cevaplara izin ver"
                        description="Sohbet içinde cevaplama alanı öne çıksın."
                        checked={mergedStudentSettings.messaging.allowReplies}
                        onClick={() => updateSettingsGroup('messaging', { allowReplies: !mergedStudentSettings.messaging.allowReplies })}
                        accent="emerald"
                      />
                      <SettingToggleRow
                        title="Mesaj reaksiyonları"
                        description="Çift tık ve emoji tepkileri kullanılabilsin."
                        checked={mergedStudentSettings.messaging.allowMessageReactions}
                        onClick={() => updateSettingsGroup('messaging', { allowMessageReactions: !mergedStudentSettings.messaging.allowMessageReactions })}
                        accent="pink"
                      />
                      <SettingToggleRow
                        title="Sohbet geçmişini sakla"
                        description="DM geçmişini profil deneyiminde koru."
                        checked={mergedStudentSettings.messaging.saveConversationHistory}
                        onClick={() => updateSettingsGroup('messaging', { saveConversationHistory: !mergedStudentSettings.messaging.saveConversationHistory })}
                        accent="purple"
                      />
                    </div>
                  </div>
                )}

                {settingsSection === 'reading' && (
                  <div className="space-y-4">
                    <div className={`p-4 space-y-3 ${settingsCardClass}`}>
                      <SettingToggleRow
                        title="Büyük yazı modu"
                        description="Bölüm ve içeriklerde daha rahat okunur yazılar kullan."
                        checked={mergedStudentSettings.reading.largerText}
                        onClick={() => updateSettingsGroup('reading', { largerText: !mergedStudentSettings.reading.largerText })}
                        accent="emerald"
                      />
                      <SettingToggleRow
                        title="Hareketi azalt"
                        description="Geçişleri daha sade yap ve dikkat dağıtmayı azalt."
                        checked={mergedStudentSettings.reading.reduceMotion}
                        onClick={() => updateSettingsGroup('reading', { reduceMotion: !mergedStudentSettings.reading.reduceMotion })}
                        accent="amber"
                      />
                      <SettingToggleRow
                        title="Odaklı okuma"
                        description="Daha sade kartlar ve kompakt akış kullan."
                        checked={mergedStudentSettings.reading.compactMode}
                        onClick={() => updateSettingsGroup('reading', { compactMode: !mergedStudentSettings.reading.compactMode })}
                        accent="blue"
                      />
                      <SettingToggleRow
                        title="Son okuduğumu hatırla"
                        description="Kitap ve bölüm ekranlarına daha hızlı geri dön."
                        checked={mergedStudentSettings.reading.rememberLastRead}
                        onClick={() => updateSettingsGroup('reading', { rememberLastRead: !mergedStudentSettings.reading.rememberLastRead })}
                        accent="purple"
                      />
                      <SettingToggleRow
                        title="Okuma serisini göster"
                        description="Profilinde motivasyon amaçlı okuma serisi alanı aktif olsun."
                        checked={mergedStudentSettings.reading.showReadingStreak}
                        onClick={() => updateSettingsGroup('reading', { showReadingStreak: !mergedStudentSettings.reading.showReadingStreak })}
                        accent="pink"
                      />
                    </div>
                  </div>
                )}

                {settingsSection === 'writer' && (
                  <div className="space-y-4">
                    <div className={`p-4 ${settingsCardClass}`}>
                      <div className="grid grid-cols-3 gap-2 mb-4">
                        <div className={`rounded-2xl p-3 text-center border ${settingsSubCardClass}`}>
                          <p className="text-sm font-black">{ownedVirtualBooks.length}</p>
                          <p className={`text-[10px] ${settingsMutedTextClass}`}>Kitap</p>
                        </div>
                        <div className={`rounded-2xl p-3 text-center border ${settingsSubCardClass}`}>
                          <p className="text-sm font-black">{totalVirtualChapters}</p>
                          <p className={`text-[10px] ${settingsMutedTextClass}`}>Bölüm</p>
                        </div>
                        <div className={`rounded-2xl p-3 text-center border ${settingsSubCardClass}`}>
                          <p className="text-sm font-black">{formatCompactNumber(totalVirtualReads)}</p>
                          <p className={`text-[10px] ${settingsMutedTextClass}`}>Okuma</p>
                        </div>
                      </div>

                      <div className="space-y-3">
                        <SettingToggleRow
                          title="Yazar modu"
                          description="Sanal kitap üretim araçlarını profil deneyiminde daha görünür yap."
                          checked={mergedStudentSettings.writer.writerMode}
                          onClick={() => updateSettingsGroup('writer', { writerMode: !mergedStudentSettings.writer.writerMode })}
                          accent="purple"
                        />
                        <SettingToggleRow
                          title="Taslakları otomatik koru"
                          description="Bölüm yazarken taslak mantığını önceliklendir."
                          checked={mergedStudentSettings.writer.autoSaveDrafts}
                          onClick={() => updateSettingsGroup('writer', { autoSaveDrafts: !mergedStudentSettings.writer.autoSaveDrafts })}
                          accent="emerald"
                        />
                        <SettingToggleRow
                          title="Yayınlayınca akışta paylaş"
                          description="Kitap yayına alındığında bölümleri otomatik olarak ana akışta gönderi yap."
                          checked={mergedStudentSettings.writer.publishToFeedOnRelease}
                          onClick={() => updateSettingsGroup('writer', { publishToFeedOnRelease: !mergedStudentSettings.writer.publishToFeedOnRelease })}
                          accent="pink"
                        />
                      </div>

                      <div className={`mt-4 p-4 rounded-2xl border ${settingsSubCardClass}`}>
                        <p className="text-xs font-bold mb-2">Varsayılan kitap görünürlüğü</p>
                        <SettingChipSelector
                          value={mergedStudentSettings.writer.defaultBookVisibility}
                          options={[
                            { label: 'Okul', value: 'school' },
                            { label: 'Takipçiler', value: 'followers' },
                            { label: 'Herkes', value: 'public' }
                          ]}
                          onChange={(value) => updateSettingsGroup('writer', { defaultBookVisibility: value })}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {settingsSection === 'safety' && (
                  <div className="space-y-4">
                    <div className={`p-4 space-y-3 ${settingsCardClass}`}>
                      <div className="space-y-3">
                        <div className="p-4 rounded-2xl border border-purple-500/20 bg-purple-500/10">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-black">Kamera izni</p>
                              <p className="text-[11px] opacity-70 mt-1">QR, görsel paylaşım ve kamera tabanlı özellikler için hazır tut.</p>
                            </div>
                            <span className={`px-2 py-1 rounded-full text-[10px] font-black ${
                              cameraPermission === 'granted'
                                ? 'bg-emerald-500 text-white'
                                : cameraPermission === 'denied'
                                  ? 'bg-red-500 text-white'
                                  : 'bg-white/70 text-slate-600'
                            }`}>
                              {getPermissionLabel(cameraPermission)}
                            </span>
                          </div>
                          <button
                            onClick={handleRequestCameraAccess}
                            disabled={mediaPermissionBusy !== null}
                            className="mt-3 px-4 py-3 bg-purple-600 text-white rounded-xl text-xs font-black disabled:opacity-50"
                          >
                            {mediaPermissionBusy === 'camera' ? 'İsteniyor...' : 'Kamera İzni İste'}
                          </button>
                        </div>

                        <div className="p-4 rounded-2xl border border-cyan-500/20 bg-cyan-500/10">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-black">Mikrofon izni</p>
                              <p className="text-[11px] opacity-70 mt-1">Sesli komut, konuşma ve medya özellikleri için erişim durumu.</p>
                            </div>
                            <span className={`px-2 py-1 rounded-full text-[10px] font-black ${
                              microphonePermission === 'granted'
                                ? 'bg-emerald-500 text-white'
                                : microphonePermission === 'denied'
                                  ? 'bg-red-500 text-white'
                                  : 'bg-white/70 text-slate-600'
                            }`}>
                              {getPermissionLabel(microphonePermission)}
                            </span>
                          </div>
                          <button
                            onClick={handleRequestMicrophoneAccess}
                            disabled={mediaPermissionBusy !== null}
                            className="mt-3 px-4 py-3 bg-cyan-600 text-white rounded-xl text-xs font-black disabled:opacity-50"
                          >
                            {mediaPermissionBusy === 'microphone' ? 'İsteniyor...' : 'Mikrofon İzni İste'}
                          </button>
                        </div>
                        <div className="p-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/10">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-black">Parmak izi ile giriş</p>
                              <p className="text-[11px] opacity-70 mt-1">Bu cihaz için biyometrik hızlı giriş ayarı.</p>
                            </div>
                            <span className={`px-2 py-1 rounded-full text-[10px] font-black ${
                              student.fingerprintEnabled ? 'bg-emerald-500 text-white' : 'bg-white/70 text-slate-600'
                            }`}>
                              {student.fingerprintEnabled ? 'Açık' : 'Kapalı'}
                            </span>
                          </div>
                          <button
                            onClick={() => student.fingerprintEnabled ? disableBiometric('fingerprint') : enableBiometric('fingerprint')}
                            disabled={biometricBusy !== null}
                            className="mt-3 px-4 py-3 bg-emerald-600 text-white rounded-xl text-xs font-black disabled:opacity-50"
                          >
                            {biometricBusy === 'fingerprint'
                              ? 'Aktifleştiriliyor...'
                              : student.fingerprintEnabled
                                ? 'Parmak İzini Kapat'
                                : 'Parmak İzi Tanımla'}
                          </button>
                        </div>

                        <div className="p-4 rounded-2xl border border-blue-500/20 bg-blue-500/10">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-black">Yüz tanıma ile giriş</p>
                              <p className="text-[11px] opacity-70 mt-1">Destekleyen cihazlarda yüz tanıma kullan.</p>
                            </div>
                            <span className={`px-2 py-1 rounded-full text-[10px] font-black ${
                              student.faceIdEnabled ? 'bg-blue-600 text-white' : 'bg-white/70 text-slate-600'
                            }`}>
                              {student.faceIdEnabled ? 'Açık' : 'Kapalı'}
                            </span>
                          </div>
                          <button
                            onClick={() => student.faceIdEnabled ? disableBiometric('face') : enableBiometric('face')}
                            disabled={biometricBusy !== null}
                            className="mt-3 px-4 py-3 bg-blue-600 text-white rounded-xl text-xs font-black disabled:opacity-50"
                          >
                            {biometricBusy === 'face'
                              ? 'Aktifleştiriliyor...'
                              : student.faceIdEnabled
                                ? 'Yüz Tanımayı Kapat'
                                : 'Yüz Tanımla'}
                          </button>
                        </div>
                      </div>

                      <SettingToggleRow
                        title="Hassas içeriği filtrele"
                        description="Riskli ve rahatsız edici içerikler daha güvenli gösterilsin."
                        checked={mergedStudentSettings.safety.filterSensitiveContent}
                        onClick={() => updateSettingsGroup('safety', { filterSensitiveContent: !mergedStudentSettings.safety.filterSensitiveContent })}
                        accent="amber"
                      />

                      {(student.fingerprintEnabled || student.faceIdEnabled || biometricStatus || mediaPermissionStatus) && (
                        <div className={`p-4 rounded-2xl border ${settingsSubCardClass}`}>
                          {(student.fingerprintEnabled || student.faceIdEnabled) && (
                            <p className="text-[11px] opacity-60">
                              Tanımlı cihaz: {student.biometricLabel || 'Bu cihaz'}
                            </p>
                          )}
                          {student.webAuthnCredentialId && (
                            <p className="text-[11px] text-emerald-500 font-semibold mt-1">
                              Gerçek cihaz biyometrisi kaydedildi.
                            </p>
                          )}
                          {biometricStatus && (
                            <p className="text-[11px] text-blue-500 font-semibold mt-1">{biometricStatus}</p>
                          )}
                          {mediaPermissionStatus && (
                            <p className="text-[11px] text-cyan-500 font-semibold mt-1">{mediaPermissionStatus}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {settingsSection === 'support' && (
                  <div className="space-y-4">
                    <div className={`p-4 space-y-3 ${settingsCardClass}`}>

                      <SettingActionRow
                        title="Destek merkezi"
                        description="Sorun yaşarsan okul yönetimi veya rehberlik ile iletişime geç."
                        action={<span className="text-lg opacity-40">📩</span>}
                      />
                      <SettingActionRow
                        title="Topluluk kuralları"
                        description="Şikayetler, yorumlar ve paylaşımlar için güvenlik rehberini hatırla."
                        action={<span className="text-lg opacity-40">📘</span>}
                      />
                      <SettingActionRow
                        title="Oturumu kapat"
                        description="Bu cihazdaki hesabından güvenli şekilde çıkış yap."
                        accent="danger"
                        action={
                          <button
                            onClick={onLogout}
                            className="px-4 py-2 rounded-xl bg-red-500 text-white text-xs font-black"
                          >
                            Çıkış
                          </button>
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'dm' && activeChatId && (
          <div className={`fixed inset-0 z-[60] flex flex-col ${sectionFadeClass} ${isDarkMode ? 'bg-slate-950' : 'bg-slate-50'}`}>
            {/* CHAT HEADER */}
            <div className={`shrink-0 px-4 pt-4 pb-3 border-b backdrop-blur-md ${isDarkMode ? 'bg-slate-950/90 border-slate-800' : 'bg-white/90 border-slate-200 shadow-sm'}`}>
              <div className="max-w-4xl mx-auto flex items-center gap-3">
                <button
                  onClick={() => {
                    if (activeChatId) {
                      void markConversationAsRead(activeChatId);
                    }
                    setActiveChatId(null);
                  }}
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center text-xl ${isDarkMode ? 'bg-slate-900 border border-slate-800' : 'bg-white border border-slate-200 shadow-sm'}`}
                >
                  ←
                </button>
                <button onClick={() => activeChatId && openProfile(activeChatId)} className="relative w-12 h-12 rounded-full bg-gradient-to-br from-sky-400 via-indigo-500 to-purple-600 p-[2px] shrink-0 hover:scale-105 transition-transform cursor-pointer">
                  <div className={`w-full h-full rounded-full flex items-center justify-center text-xl ${isDarkMode ? 'bg-slate-950' : 'bg-white'}`}>{activeChatStudent?.avatar || '👤'}</div>
                </button>
                <div className="min-w-0 flex-1">
                  <button onClick={() => activeChatId && openProfile(activeChatId)} className="font-black truncate hover:text-blue-500 transition-colors text-left">{activeChatStudent?.name}</button>
                  <p className="text-[11px] opacity-50 truncate">Çift tıkla beğen • basılı tut menüyü aç</p>
                </div>
                <div className={`hidden sm:flex items-center gap-2 px-3 py-2 rounded-2xl text-xs font-bold ${isDarkMode ? 'bg-slate-900 text-slate-300' : 'bg-white text-slate-600 border border-slate-200'}`}>
                  <span>💬</span>
                  <span>{chatMessages.length} mesaj</span>
                </div>
              </div>
            </div>

            {/* MESSAGES AREA */}
            <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4">
              <div className="max-w-4xl mx-auto space-y-4">
                {chatMessages.map(m => {
                  const groupedReactions = (m.reactions || []).reduce((acc, reaction) => {
                    acc[reaction.emoji] = (acc[reaction.emoji] || 0) + 1;
                    return acc;
                  }, {} as Record<string, number>);
                  const hasAnyReaction = Object.keys(groupedReactions).length > 0;

                  return (
                    <div key={m.id} className={`flex flex-col ${m.senderId === student.id ? 'items-end' : 'items-start'}`}>
                      {m.replyToId && (
                        <div className={`text-[10px] mb-1 px-3 py-1.5 rounded-xl max-w-[85%] ${isDarkMode ? 'bg-slate-900 text-slate-400 border-l-2 border-blue-500' : 'bg-slate-100 text-slate-500 border-l-2 border-blue-500'}`}>
                          Yanıtlandı: {messages.find(x => x.id === m.replyToId)?.text}
                        </div>
                      )}
                      <div className="relative">
                        <div 
                          onDoubleClick={() => toggleMessageReaction(m, '❤️')}
                          onMouseDown={() => startLongPress(m)}
                          onMouseUp={clearLongPress}
                          onMouseLeave={clearLongPress}
                          onTouchStart={() => startLongPress(m)}
                          onTouchEnd={clearLongPress}
                          className={`max-w-[85%] sm:max-w-[70%] min-w-[96px] px-4 py-3 rounded-[22px] text-sm shadow-sm border cursor-pointer select-none break-words whitespace-pre-wrap ${
                            m.senderId === student.id 
                              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-br-md border-blue-500' 
                              : isDarkMode
                                ? 'bg-slate-900 text-slate-100 rounded-bl-md border-slate-800'
                                : 'bg-white text-slate-800 rounded-bl-md border-slate-200'
                          } ${m.isDeleted ? 'italic opacity-50' : ''}`}
                        >
                          <p className="leading-relaxed break-words">{m.text}</p>
                          <div className={`mt-2 text-[10px] ${m.senderId === student.id ? 'text-blue-100' : 'opacity-45'}`}>
                            {new Date(m.timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                            {m.senderId === student.id && m.id === lastOutgoingMessageId && (
                              <span className="ml-2">
                                {activeChatAllowsReadReceipts && m.seenAt ? '• Görüldü' : '• İletildi'}
                              </span>
                            )}
                          </div>
                        </div>
                        {hasAnyReaction && (
                          <div className={`mt-1 flex flex-wrap gap-1 ${m.senderId === student.id ? 'justify-end' : 'justify-start'}`}>
                            {Object.entries(groupedReactions).map(([emoji, count]) => (
                              <button
                                key={emoji}
                                onClick={() => toggleMessageReaction(m, emoji)}
                                className={`px-2 py-1 rounded-full text-[11px] border shadow-sm ${
                                  isDarkMode ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-700'
                                }`}
                              >
                                {emoji} {count}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={chatEndRef} />
              </div>
            </div>

            {/* CHAT INPUT */}
            <div className={`shrink-0 border-t px-3 sm:px-6 py-3 ${isDarkMode ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'}`}>
              <div className="max-w-4xl mx-auto">
                {replyTo && (
                  <div className={`mb-2 p-3 rounded-2xl text-[11px] flex justify-between items-center gap-3 ${isDarkMode ? 'bg-slate-900 border border-slate-800' : 'bg-slate-50 border border-slate-200'}`}>
                    <span className="truncate">Yanıtlanıyor: {replyTo.text}</span>
                    <button onClick={() => setReplyTo(null)} className="text-sm font-black opacity-60">✕</button>
                  </div>
                )}
                <div className="flex items-end gap-2 sm:gap-3">
                  <div className={`flex-1 rounded-[24px] border px-4 py-3 ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'} ${isAdminChat ? 'opacity-70' : ''}`}>
                    <input 
                      type="text" 
                      placeholder={isAdminChat ? "Yönetici sohbetine mesaj gönderemezsin" : "Mesaj yaz..."}
                      className="w-full bg-transparent outline-none text-sm"
                      value={chatInput}
                      onChange={(e) => {
                        if (!isAdminChat) setChatInput(e.target.value);
                      }}
                      onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                      disabled={isAdminChat}
                    />
                  </div>
                  <button 
                    onClick={sendMessage}
                    disabled={isAdminChat}
                    className="w-12 h-12 sm:w-14 sm:h-14 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-2xl flex items-center justify-center text-xl shadow-lg hover:scale-105 transition-transform disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    🚀
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {showConversationActions && selectedConversationStudentId && (
        <div className="fixed inset-0 z-[121] bg-black/40 flex items-end sm:items-center justify-center p-4" onClick={() => { setShowConversationActions(false); setSelectedConversationStudentId(null); }}>
          <div
            className={`w-full max-w-sm rounded-[28px] p-4 shadow-2xl animate-slide-up ${isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}`}
            onClick={e => e.stopPropagation()}
          >
            <div className="space-y-2">
              {onReportContent && (
                <button
                  onClick={() => selectedConversationStudentId && handleOpenConversationReport(selectedConversationStudentId)}
                  className={`w-full text-left px-4 py-3 rounded-2xl font-bold text-sm ${isDarkMode ? 'bg-amber-500/20 text-amber-200' : 'bg-amber-50 text-amber-700'}`}
                >
                  🚨 Sohbeti Şikayet Et
                </button>
              )}
              <button
                onClick={() => selectedConversationStudentId && deleteConversation(selectedConversationStudentId)}
                className={`w-full text-left px-4 py-3 rounded-2xl font-bold text-sm ${isDarkMode ? 'bg-red-500/20 text-red-300' : 'bg-red-50 text-red-600'}`}
              >
                🗑️ DM sil
              </button>
            </div>
          </div>
        </div>
      )}

      {showMessageActions && selectedMessage && (
        <div className="fixed inset-0 z-[120] bg-black/40 flex items-end sm:items-center justify-center p-4" onClick={() => { setShowMessageActions(false); setShowEmojiPicker(false); setSelectedMessage(null); }}>
          <div
            className={`w-full max-w-sm rounded-[28px] p-4 shadow-2xl animate-slide-up ${isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}`}
            onClick={e => e.stopPropagation()}
          >
            <div className="space-y-2">
              {canUseMessageReactions && (
                <button
                  onClick={() => setShowEmojiPicker(prev => !prev)}
                  className={`w-full text-left px-4 py-3 rounded-2xl font-bold text-sm ${isDarkMode ? 'bg-slate-800' : 'bg-slate-50'}`}
                >
                  😀 Emoji bırak
                </button>
              )}
              {canUseMessageReplies && (
                <button
                  onClick={() => handleReplyToMessage(selectedMessage)}
                  className={`w-full text-left px-4 py-3 rounded-2xl font-bold text-sm ${isDarkMode ? 'bg-slate-800' : 'bg-slate-50'}`}
                >
                  ↩️ Cevapla
                </button>
              )}
              {onReportContent && (
                <button
                  onClick={() => handleOpenMessageReport(selectedMessage)}
                  className={`w-full text-left px-4 py-3 rounded-2xl font-bold text-sm ${isDarkMode ? 'bg-amber-500/20 text-amber-200' : 'bg-amber-50 text-amber-700'}`}
                >
                  🚨 Şikayet Et
                </button>
              )}
              {selectedMessage.senderId === student.id && (
                <button
                  onClick={() => deleteMessage(selectedMessage)}
                  className={`w-full text-left px-4 py-3 rounded-2xl font-bold text-sm ${isDarkMode ? 'bg-red-500/20 text-red-300' : 'bg-red-50 text-red-600'}`}
                >
                  🗑️ Sil
                </button>
              )}
            </div>

            {showEmojiPicker && canUseMessageReactions && (
              <div className={`mt-3 p-3 rounded-2xl ${isDarkMode ? 'bg-slate-800' : 'bg-slate-50'}`}>
                <div className="flex flex-wrap gap-2">
                  {messageReactionEmojis.map(emoji => (
                    <button
                      key={emoji}
                      onClick={() => toggleMessageReaction(selectedMessage, emoji)}
                      className="w-11 h-11 rounded-2xl bg-white/70 dark:bg-slate-900 text-xl shadow-sm"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {showReportModal && reportTarget && (
        <div className="fixed inset-0 z-[122] bg-black/50 flex items-end sm:items-center justify-center p-4" onClick={closeReportModal}>
          <div
            className={`w-full max-w-md rounded-[28px] p-5 shadow-2xl animate-slide-up ${isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}`}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] opacity-45">Güvenlik</p>
                <h3 className="text-lg font-black mt-1">{reportTarget.title}</h3>
              </div>
              <button onClick={closeReportModal} className="text-sm font-black opacity-50">✕</button>
            </div>

            {reportTarget.previewText && (
              <div className={`mb-4 p-3 rounded-2xl text-sm border ${isDarkMode ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                {reportTarget.previewText}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-black uppercase tracking-widest opacity-60 block mb-2">Sebep</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value as ReportReason)}
                  className={`w-full p-3 rounded-2xl text-sm outline-none border ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                >
                  {reportReasonOptions.map(option => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-black uppercase tracking-widest opacity-60 block mb-2">Açıklama (opsiyonel)</label>
                <textarea
                  value={reportDescription}
                  onChange={(e) => setReportDescription(e.target.value)}
                  placeholder="Kısa bir açıklama ekleyebilirsin..."
                  className={`w-full min-h-[110px] p-3 rounded-2xl text-sm outline-none resize-none border ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={closeReportModal}
                  className={`flex-1 py-3 rounded-2xl text-sm font-black ${isDarkMode ? 'bg-slate-800 text-slate-100' : 'bg-slate-100 text-slate-700'}`}
                >
                  Vazgeç
                </button>
                <button
                  onClick={submitReport}
                  disabled={isSubmittingReport}
                  className="flex-1 py-3 rounded-2xl text-sm font-black bg-amber-500 text-white disabled:opacity-60"
                >
                  {isSubmittingReport ? 'Gönderiliyor...' : 'Şikayet Gönder'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SANAL KİTAPLAR LİSTESİ */}
      {activeTab === 'virtual-books' && (
        <div className={`fixed inset-0 z-[60] overflow-y-auto overscroll-y-contain ${isDarkMode ? 'bg-slate-950' : 'bg-[#f6f1f8]'}`}>
          <div className="pt-[max(5rem,env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))] max-w-lg mx-auto px-4 space-y-5">
            <div className={`sticky top-[max(0.75rem,env(safe-area-inset-top))] z-10 -mx-1 px-1 py-1 rounded-[28px] backdrop-blur-md ${isDarkMode ? 'bg-slate-950/85' : 'bg-[#f6f1f8]/90'}`}>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setActiveTab('profile')}
                  className={`shrink-0 w-11 h-11 rounded-2xl flex items-center justify-center text-lg ${isDarkMode ? 'bg-slate-900 border border-slate-800' : 'bg-white border border-slate-200 shadow-sm'}`}
                >
                  ←
                </button>
                <button
                  onClick={() => setActiveTab('create-book')}
                  className="min-w-0 flex-1 rounded-2xl bg-gradient-to-r from-orange-500 via-pink-500 to-fuchsia-600 text-white py-3.5 px-4 font-black text-sm tracking-wide shadow-lg leading-tight text-center whitespace-normal break-words"
                >
                  Kitap Oluştur
                </button>
              </div>
            </div>

            <div className="px-1">
              <h3 className="text-xl font-black">Kütüphanen</h3>
              <p className="text-xs opacity-55">{filteredMyVirtualBooks.length} hikâye gösteriliyor</p>
            </div>

            {filteredMyVirtualBooks.map(book => (
              <button
                key={book.id}
                onClick={() => openVirtualBookDetail(book)}
                className={`w-full text-left rounded-[28px] border p-4 shadow-sm transition-all ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}
              >
                <div className="flex gap-4">
                  <div className="w-24 h-32 rounded-[22px] overflow-hidden shrink-0 bg-gradient-to-br from-orange-400 via-pink-500 to-fuchsia-500 flex items-center justify-center text-4xl text-white">
                    {book.coverImage ? (
                      <img src={book.coverImage} alt={book.title} className="w-full h-full object-cover" />
                    ) : (
                      book.coverEmoji || '📖'
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-lg font-black truncate">{book.title}</p>
                        <p className="text-xs opacity-55 mt-1 line-clamp-2">{book.description || 'Açıklama yok'}</p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-black whitespace-nowrap ${book.status === 'published' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'}`}>
                        {book.status === 'published' ? 'Yayında' : 'Taslak'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 mt-3">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
                        {book.genre || 'Genel'}
                      </span>
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
                        {book.chapters.length} bölüm
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedVirtualBook(book);
                          setNewBookTitle(book.title || '');
                          setNewBookDesc(book.description || '');
                          setNewBookGenre(book.genre || '');
                          setNewBookTags(book.tags || []);
                          setNewBookEmoji(book.coverEmoji || '📖');
                          setNewBookCover(book.coverImage || '');
                          setActiveTab('create-book');
                        }}
                        className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 text-[11px] font-black"
                      >
                        Düzenle
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openVirtualBookDetail(book);
                        }}
                        className="px-3 py-2 rounded-xl bg-pink-500 text-white text-[11px] font-black"
                      >
                        Aç
                      </button>
                      <button
                        onClick={async (e) => {
                          e.stopPropagation();
                          await deleteVirtualBook(book.id);
                        }}
                        className="px-3 py-2 rounded-xl bg-red-500 text-white text-[11px] font-black"
                      >
                        Sil
                      </button>
                      <span className="ml-auto text-[10px] opacity-45">
                        {new Date(book.updatedAt || book.createdAt).toLocaleDateString('tr-TR')}
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            ))}

            {filteredMyVirtualBooks.length === 0 && (
              <div className={`rounded-[30px] border px-6 py-12 text-center shadow-sm ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <div className="w-24 h-24 mx-auto rounded-[28px] bg-gradient-to-br from-orange-400 via-pink-500 to-fuchsia-500 flex items-center justify-center text-5xl text-white shadow-lg">
                  📚
                </div>
                <p className="mt-5 text-xl font-black">Henüz kitabınız yok</p>
                <p className="mt-2 text-sm opacity-60">Kitap oluşturun ve ilk bölümünüzü yazmaya başlayın.</p>
                <button
                  onClick={() => setActiveTab('create-book')}
                  className="mt-5 px-6 py-3 rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-black text-xs uppercase tracking-[0.22em]"
                >
                  İlk kitabını oluştur
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PREVIEW MODAL */}
      {showPreviewId && selectedVirtualBook && (
        <div className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4" onClick={() => setShowPreviewId(null)}>
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full max-h-[80vh] overflow-y-auto p-6 shadow-2xl animate-scale-up" onClick={e => e.stopPropagation()}>
            <h3 className="font-black text-xl mb-4">{selectedVirtualBook.title}</h3>
            <p className="text-sm leading-relaxed whitespace-pre-line mb-6 opacity-90">{selectedVirtualBook.chapters[0]?.content?.substring(0,500)}...</p>
            <div className="flex gap-2">
              <button className="flex-1 bg-emerald-500 text-white py-3 rounded-xl font-black text-xs uppercase">Okumaya Başla</button>
              <button className="flex-1 bg-slate-200 dark:bg-slate-800 py-3 rounded-xl font-bold text-xs" onClick={() => setShowPreviewId(null)}>Kapat</button>
            </div>
          </div>
        </div>
      )}

      {/* SHARE MODAL */}
      {showShareModal && selectedVirtualBook && (
        <div className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4" onClick={() => setShowShareModal(false)}>
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm p-6 shadow-2xl animate-scale-up" onClick={e => e.stopPropagation()}>
            <h3 className="font-black text-lg mb-4 text-center">📤 {selectedVirtualBook.title} Paylaş</h3>
            <div className="space-y-3 mb-6">
              <button className="w-full bg-blue-500 text-white py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg">
                💬 Post Olarak Paylaş
              </button>
              <button className="w-full bg-emerald-500 text-white py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg">
                👥 Arkadaşa Öner
              </button>
              <button className="w-full bg-purple-500 text-white py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg">
                📱 Hikaye Paylaş
              </button>
            </div>
            <button className="w-full py-3 rounded-xl font-bold text-xs opacity-75 border border-slate-200 dark:border-slate-800" onClick={() => setShowShareModal(false)}>
              İptal
            </button>
          </div>
        </div>
      )}

      {/* SANAL KİTAP OLUŞTUR */}
{activeTab === 'create-book' && (
        <div className="fixed inset-0 z-[60] bg-white dark:bg-slate-950 overflow-y-auto overscroll-y-contain">
          <div className="pt-[max(5rem,env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))] max-w-lg mx-auto px-4 space-y-6">
            <div className={`sticky top-[max(0.75rem,env(safe-area-inset-top))] z-10 flex items-center justify-between gap-3 rounded-[28px] px-4 py-3 backdrop-blur-md ${isDarkMode ? 'bg-slate-950/85 border border-slate-800' : 'bg-white/90 border border-slate-200 shadow-sm'}`}>
              <h2 className="text-lg sm:text-2xl font-black leading-tight min-w-0">
                {selectedVirtualBook ? '✏️ Romanı Düzenle' : '📖 Yeni Roman Oluştur'}
              </h2>
              <button onClick={() => setActiveTab('virtual-books')} className="shrink-0 text-sm font-bold opacity-60">← Geri</button>
            </div>
            <div className={`p-6 rounded-[32px] border shadow-xl space-y-5 ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'}`}>
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest opacity-75 block mb-2">Kapak Fotoğrafı</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = (event) => {
                        setNewBookCover(event.target?.result as string);
                      };
                      reader.readAsDataURL(file);
                    }
                  }}
                  className="w-full p-3 rounded-2xl text-xs border-2 border-dashed border-purple-300 dark:border-purple-700 bg-transparent file:bg-gradient-to-r file:from-purple-500 file:to-pink-500 file:text-white file:border-0 file:rounded-xl file:px-4 file:py-2 file:font-bold"
                />
                {newBookCover && (
                  <div className="mt-4 w-32 h-44 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-sm">
                    <img src={newBookCover} alt="Kapak önizleme" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest opacity-75 block mb-2">Kitap Adı *</label>
                <input
                  type="text"
                  placeholder="Kitabın adını yaz..."
                  className={`w-full p-4 rounded-2xl text-sm font-bold border-2 outline-none transition-all ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                  value={newBookTitle}
                  onChange={(e) => setNewBookTitle(e.target.value)}
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest opacity-75 block mb-2">Açıklama</label>
                <textarea
                  placeholder="Kitabın açıklamasını yaz..."
                  className={`w-full h-28 p-4 rounded-2xl text-sm font-bold border-2 outline-none resize-none ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                  value={newBookDesc}
                  onChange={(e) => setNewBookDesc(e.target.value)}
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest opacity-75 block mb-2">Tür *</label>
                <select
                  className={`w-full p-4 rounded-2xl text-sm font-bold border-2 outline-none ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                  value={newBookGenre}
                  onChange={(e) => setNewBookGenre(e.target.value)}
                >
                  <option value="">Tür seçin</option>
                  {virtualBookGenres.map((genre) => (
                    <option key={genre} value={genre}>
                      {genre}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={createVirtualBook}
                disabled={!newBookTitle.trim() || !newBookDesc.trim() || !newBookGenre.trim() || !newBookCover}
                className="w-full py-4 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-3xl font-black uppercase tracking-wider text-sm shadow-2xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {selectedVirtualBook ? 'Değişiklikleri Kaydet' : 'Kaydet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SANAL KİTAP DETAY / BÖLÜM YAZ */}
      {activeTab === 'write-chapter' && selectedVirtualBook && (
        <div className="fixed inset-0 z-[60] bg-white dark:bg-slate-950 overflow-y-auto">
          <div className="pt-20 pb-24 max-w-3xl mx-auto px-4 space-y-6">
            <div className="flex items-center justify-between gap-3">
              <button
                onClick={() => setActiveTab(selectedVirtualBook.authorId === student.id ? 'virtual-books' : 'discover')}
                className="text-sm font-bold opacity-50"
              >
                ← Geri
              </button>
              <h2 className="text-xl font-black truncate">
                {activeChapterId ? 'Bölüm Yaz' : selectedVirtualBook.title}
              </h2>
            </div>

            {!activeChapterId && (
              <div className={`p-5 rounded-[32px] border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'}`}>
                <div className="flex flex-col md:flex-row gap-5">
                  <div className={`w-full md:w-52 h-72 rounded-[28px] overflow-hidden shrink-0 ${selectedVirtualBook.coverImage ? '' : 'bg-gradient-to-br from-orange-400 via-pink-500 to-fuchsia-500 flex items-center justify-center text-7xl text-white'}`}>
                    {selectedVirtualBook.coverImage ? (
                      <img src={selectedVirtualBook.coverImage} alt={selectedVirtualBook.title} className="w-full h-full object-cover" />
                    ) : (
                      selectedVirtualBook.coverEmoji || '📖'
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <span className={`px-3 py-1 rounded-full text-[11px] font-black ${selectedVirtualBook.status === 'published' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'}`}>
                      {selectedVirtualBook.status === 'published' ? 'Yayında' : 'Taslak'}
                    </span>
                    {selectedVirtualBook.genre && (
                      <span className={`px-3 py-1 rounded-full text-[11px] font-bold ${isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
                        {selectedVirtualBook.genre}
                      </span>
                    )}
                    {onReportContent && selectedVirtualBook.authorId !== student.id && (
                      <button
                        onClick={() => handleOpenVirtualBookReport(selectedVirtualBook)}
                        className="px-3 py-1 rounded-full text-[11px] font-black bg-amber-500/15 text-amber-500"
                      >
                        🚨 Şikayet Et
                      </button>
                    )}
                  </div>
                  <h3 className="text-2xl font-black">{selectedVirtualBook.title}</h3>
                  <p className="text-sm opacity-70 mt-3 whitespace-pre-line">
                    {selectedVirtualBook.description || 'Bu kitap için henüz açıklama eklenmemiş.'}
                  </p>
                  <div className="flex flex-wrap gap-2 mt-4">
                    {(selectedVirtualBook.tags || []).map(tag => (
                      <span key={tag} className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-pink-500/10 text-pink-500">
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-3 mt-5">
                    <div className={`rounded-2xl p-3 text-center ${isDarkMode ? 'bg-slate-800' : 'bg-slate-50'}`}>
                      <p className="text-lg font-black">{selectedVirtualBook.chapters.length}</p>
                      <p className="text-[10px] opacity-50">Bölüm</p>
                    </div>
                    <div className={`rounded-2xl p-3 text-center ${isDarkMode ? 'bg-slate-800' : 'bg-slate-50'}`}>
                      <p className="text-lg font-black">{formatCompactNumber(selectedVirtualBook.views || 0)}</p>
                      <p className="text-[10px] opacity-50">Görüntülenme</p>
                    </div>
                    <div className={`rounded-2xl p-3 text-center ${isDarkMode ? 'bg-slate-800' : 'bg-slate-50'}`}>
                      <p className="text-lg font-black">{(selectedVirtualBook.comments || []).length}</p>
                      <p className="text-[10px] opacity-50">Yorum</p>
                    </div>
                  </div>

                  <button
                    onClick={async () => {
                      const hasLiked = selectedVirtualBook.likes.includes(student.id);
                      const updatedBook: VirtualBook = {
                        ...selectedVirtualBook,
                        likes: hasLiked
                          ? selectedVirtualBook.likes.filter(id => id !== student.id)
                          : [...selectedVirtualBook.likes, student.id],
                        updatedAt: new Date().toISOString()
                      };

                      if (onSaveVirtualBook) {
                        await onSaveVirtualBook(updatedBook);
                      } else {
                        await storageService.updateVirtualBook(updatedBook);
                      }

                      setMyVirtualBooks(prev => prev.map(book => book.id === updatedBook.id ? updatedBook : book));
                      setSelectedVirtualBook(updatedBook);
                    }}
                    className={`mt-4 w-full rounded-2xl px-4 py-3 text-sm font-black transition-all ${
                      selectedVirtualBook.likes.includes(student.id)
                        ? 'bg-pink-500 text-white'
                        : isDarkMode
                          ? 'bg-slate-800 text-slate-100'
                          : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {selectedVirtualBook.likes.includes(student.id) ? '❤️ Beğenildi' : '🤍 Beğen'}
                    <span className="ml-2 text-xs font-bold opacity-80">
                      ({formatCompactNumber(selectedVirtualBook.likes.length)})
                    </span>
                  </button>
                  </div>
                </div>
              </div>
            )}

            {!activeChapterId && (
              <div className={`p-5 rounded-[28px] border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'}`}>
                <div className="flex items-center justify-between gap-3 mb-4">
                  <h3 className="text-lg font-black">Kitap Yorumları</h3>
                  <span className="text-xs opacity-50">{(selectedVirtualBook.comments || []).length} yorum</span>
                </div>

                <div className="flex gap-2 mb-4">
                  <input
                    type="text"
                    placeholder="Bu kitap hakkında yorum yaz..."
                    className={`flex-1 p-3 rounded-2xl text-sm outline-none border ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                    value={virtualBookCommentInput}
                    onChange={(e) => setVirtualBookCommentInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && addVirtualBookComment()}
                  />
                      {canCommentOnVirtualBook(selectedVirtualBook) && (
                        <button
                          onClick={addVirtualBookComment}
                          className="px-4 py-3 rounded-2xl bg-purple-600 text-white text-xs font-black"
                        >
                          Yorum Yap
                        </button>
                      )}
                </div>

                <div className="space-y-3">
                  {!canCommentOnVirtualBook(selectedVirtualBook) && (
                    <p className="text-sm opacity-50">Bu kitabın yazarı yorumları kapattı.</p>
                  )}
                  {(selectedVirtualBook.comments || []).length === 0 ? (
                    <p className="text-sm opacity-50">Henüz yorum yapılmamış.</p>
                  ) : (
                    (selectedVirtualBook.comments || []).map(comment => {
                      const commentAuthor = allStudents.find(s => s.id === comment.authorId);
                      return (
                        <div key={comment.id} className={`p-3 rounded-2xl ${isDarkMode ? 'bg-slate-800' : 'bg-slate-50'}`}>
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 mb-1">
                                <span className="text-lg">{commentAuthor?.avatar || '👤'}</span>
                                <p className="text-sm font-bold">{commentAuthor?.name || 'Kullanıcı'}</p>
                                <span className="text-[10px] opacity-40">{new Date(comment.timestamp).toLocaleDateString('tr-TR')}</span>
                              </div>
                              <p className="text-sm opacity-85">{comment.text}</p>
                            </div>
                            {onReportContent && (
                              <button
                                onClick={() => handleOpenVirtualBookCommentReport(selectedVirtualBook, comment)}
                                className="shrink-0 text-[10px] font-black text-amber-500"
                              >
                                🚨
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {!activeChapterId && selectedVirtualBook.authorId === student.id && (
              <div className={`p-5 rounded-[28px] border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-black">Yazar Paneli</h3>
                    <p className="text-xs opacity-50">Yeni bölümü ayrı yazma ekranında oluştur.</p>
                  </div>
                  <button
                    onClick={() => startWritingChapter(selectedVirtualBook)}
                    className="px-4 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 text-white text-xs font-black uppercase tracking-widest"
                  >
                    + Yeni Bölüm
                  </button>
                </div>
              </div>
            )}

            {activeChapterId && selectedVirtualBook.authorId === student.id ? (
              <div className={`p-5 rounded-[28px] border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'}`}>
                <div className="space-y-3">
                  <p className="text-[11px] font-bold opacity-60">
                    {activeChapterId === 'new' ? 'Yeni bölüm oluşturuyorsun' : 'Bölüm düzenleniyor'}
                  </p>
                  <input
                    type="text"
                    value={chapterTitle}
                    onChange={(e) => setChapterTitle(e.target.value)}
                    placeholder="Bölüm başlığı"
                    className={`w-full p-4 rounded-2xl text-sm font-bold outline-none border ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                  />
                  <textarea
                    value={chapterContent}
                    onChange={(e) => setChapterContent(e.target.value)}
                    placeholder="Bölüm içeriğini yaz..."
                    className={`w-full min-h-[320px] p-4 rounded-2xl text-sm outline-none resize-y border ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => addChapter(false)}
                      className="px-4 py-3 rounded-2xl bg-amber-500 text-white text-xs font-black uppercase tracking-widest"
                    >
                      Taslağa Kaydet
                    </button>
                    <button
                      onClick={() => addChapter(true)}
                      className="px-4 py-3 rounded-2xl bg-emerald-500 text-white text-xs font-black uppercase tracking-widest"
                    >
                      Onaya Gönder
                    </button>
                    <button
                      onClick={saveDraft}
                      className={`px-4 py-3 rounded-2xl text-xs font-black uppercase tracking-widest ${isDarkMode ? 'bg-slate-800 text-slate-100' : 'bg-slate-100 text-slate-700'}`}
                    >
                      Cihaza Kaydet
                    </button>
                    <button
                      onClick={() => {
                        resetChapterEditor();
                        setActiveTab('write-chapter');
                      }}
                      className={`px-4 py-3 rounded-2xl text-xs font-black uppercase tracking-widest ${isDarkMode ? 'bg-slate-800 text-slate-100' : 'bg-slate-100 text-slate-700'}`}
                    >
                      İptal
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-lg font-black">Bölümler</h3>
                  <span className="text-xs opacity-50">{selectedVirtualBook.chapters.length} bölüm</span>
                </div>

                <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
                {(selectedVirtualBook.authorId === student.id
                  ? selectedVirtualBook.chapters
                  : selectedVirtualBook.chapters.filter(chapter => chapter.isDraft !== true)
                ).map((chapter, i) => (
                  <div
                    key={chapter.id}
                    className={`shrink-0 w-[320px] rounded-[28px] border p-4 ${isDarkMode ? 'border-slate-800 bg-slate-900/40' : 'border-slate-100 bg-white'}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-widest opacity-40">Bölüm {i + 1}</p>
                        <h4 className="text-lg font-black mt-1">{chapter.title}</h4>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${chapter.isDraft ? 'bg-amber-500/15 text-amber-500' : 'bg-emerald-500/15 text-emerald-500'}`}>
                          {chapter.isDraft ? 'Taslak' : 'Yayında'}
                        </span>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
                          {(chapter.comments || []).length} yorum
                        </span>
                        {onReportContent && selectedVirtualBook.authorId !== student.id && (
                          <button
                            onClick={() => handleOpenVirtualChapterReport(selectedVirtualBook, chapter)}
                            className="px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-500"
                          >
                            🚨 Şikayet
                          </button>
                        )}
                      </div>
                    </div>

                    {selectedVirtualBook.authorId === student.id ? (
                      <p className="text-sm opacity-75 mt-3 whitespace-pre-line line-clamp-6">
                        {chapter.content}
                      </p>
                    ) : (
                      <p className="text-sm opacity-60 mt-3">
                        Okumak için aşağıdaki butona dokunun.
                      </p>
                    )}

                    <div className="mt-4 space-y-3">
                      {selectedVirtualBook.authorId === student.id ? (
                        <div className="flex gap-2">
                          <button
                            onClick={() => startWritingChapter(selectedVirtualBook, chapter)}
                            className="px-3 py-2 rounded-xl bg-blue-500 text-white text-[11px] font-black"
                          >
                            Düzenle
                          </button>
                          <button
                            onClick={() => deleteChapter(selectedVirtualBook, chapter.id)}
                            className="px-3 py-2 rounded-xl bg-red-500 text-white text-[11px] font-black"
                          >
                            Sil
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setSelectedBook(null);
                            setSelectedVirtualBook(selectedVirtualBook);
                            setReadingChapter(chapter);
                            setActiveTab('read-chapter');
                          }}
                          className="px-4 py-3 rounded-2xl bg-emerald-500 text-white text-xs font-black uppercase tracking-widest"
                        >
                          Oku
                        </button>
                      )}
                      {canCommentOnVirtualBook(selectedVirtualBook) ? (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Bu bölüme yorum yaz..."
                            className={`flex-1 p-3 rounded-2xl text-sm outline-none border ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                            value={virtualChapterCommentInputs[chapter.id] || ''}
                            onChange={(e) => setVirtualChapterCommentInputs(prev => ({ ...prev, [chapter.id]: e.target.value }))}
                            onKeyPress={(e) => e.key === 'Enter' && addVirtualChapterComment(chapter.id)}
                          />
                          <button
                            onClick={() => addVirtualChapterComment(chapter.id)}
                            className="px-3 py-3 rounded-2xl bg-pink-500 text-white text-xs font-black"
                          >
                            Yorum Yap
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs opacity-45">Bölüm yorumları kapalı.</p>
                      )}

                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {(chapter.comments || []).length === 0 ? (
                          <p className="text-xs opacity-45">Henüz bölüm yorumu yok.</p>
                        ) : (
                          (chapter.comments || []).map(comment => {
                            const commentAuthor = allStudents.find(s => s.id === comment.authorId);
                            return (
                              <div key={comment.id} className={`p-3 rounded-2xl ${isDarkMode ? 'bg-slate-800' : 'bg-slate-50'}`}>
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 mb-1">
                                      <span>{commentAuthor?.avatar || '👤'}</span>
                                      <p className="text-xs font-bold">{commentAuthor?.name || 'Kullanıcı'}</p>
                                    </div>
                                    <p className="text-xs opacity-80">{comment.text}</p>
                                  </div>
                                  {onReportContent && (
                                    <button
                                      onClick={() => handleOpenVirtualChapterCommentReport(selectedVirtualBook, chapter, comment)}
                                      className="shrink-0 text-[10px] font-black text-amber-500"
                                    >
                                      🚨
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                </div>
              </div>
            )}

          </div>
        </div>
      )}

      {/* AVATAR PICKER */}
      {showAvatarPicker && (
        <div className="fixed inset-0 z-[100] bg-black/60 flex items-center justify-center p-4" onClick={() => setShowAvatarPicker(false)}>
          <div className={`w-full max-w-md max-h-[85vh] overflow-y-auto rounded-[32px] p-5 animate-slide-up ${isDarkMode ? 'bg-slate-900' : 'bg-white'}`} onClick={e => e.stopPropagation()}>
            <h3 className="text-xl font-black mb-2 text-center">Avatar Seç</h3>
            <p className="text-xs opacity-60 text-center mb-5">Kataloglara ayrılmış avatarlardan birini seç.</p>

            <div className="space-y-5">
              {avatarCategories.map(category => (
                <div key={category.title} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-black">{category.title}</h4>
                    <span className={`text-[10px] px-2 py-1 rounded-full ${isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-500'}`}>
                      {category.emojis.length} avatar
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-3">
                    {category.emojis.map(av => (
                      <button
                        key={`${category.title}-${av}`}
                        onClick={async () => {
                          await onUpdateProfile({ ...student, avatar: av });
                          setShowAvatarPicker(false);
                        }}
                        className="w-full aspect-square rounded-2xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-3xl hover:scale-110 transition-transform active:scale-95"
                      >
                        {av}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {socialListModal && (
        <div className="fixed inset-0 z-[110] bg-black/50 flex items-end sm:items-center justify-center p-4" onClick={() => setSocialListModal(null)}>
          <div
            className={`w-full max-w-md max-h-[80vh] overflow-y-auto rounded-[28px] p-5 shadow-2xl animate-slide-up ${isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}`}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-black">{socialListModal.title}</h3>
              <button onClick={() => setSocialListModal(null)} className="text-sm font-black opacity-50">✕</button>
            </div>

            <div className="space-y-3">
              {socialListModal.userIds.length === 0 ? (
                <div className="text-center py-8 opacity-50 text-sm">{socialListModal.emptyText}</div>
              ) : (
                socialListModal.userIds
                  .map(id => allStudents.find(s => s.id === id))
                  .filter((s): s is Student => Boolean(s))
                  .map(s => {
                    const isFollowing = getSafeFollowingIds(student).includes(s.id);
                    return (
                      <div
                        key={s.id}
                        className={`flex items-center justify-between gap-3 p-3 rounded-2xl ${isDarkMode ? 'bg-slate-800' : 'bg-slate-50'}`}
                      >
                        <button
                          onClick={() => {
                            setSocialListModal(null);
                            openProfile(s.id);
                          }}
                          className="flex items-center gap-3 flex-1 text-left"
                        >
                          <div className="w-12 h-12 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-2xl shrink-0">
                            {s.avatar || '👤'}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold truncate">{s.name}</p>
                            <p className="text-[11px] opacity-50 truncate">{s.studentNumber}</p>
                          </div>
                        </button>
                        {s.id !== student.id && (
                          <button
                            onClick={() => toggleFollow(s.id)}
                            className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                              isFollowing
                                ? 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                : 'bg-blue-600 text-white'
                            }`}
                          >
                            {isFollowing ? 'Takiptesin' : 'Takip Et'}
                          </button>
                        )}
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      )}

      {/* KEŞFET SEKMESİ - IG STİLİ */}
      {activeTab === 'discover' && (
        <div className={`space-y-4 ${sectionFadeClass}`}>
          <div className={`sticky top-20 z-10 rounded-[24px] border px-4 py-4 backdrop-blur-md ${isDarkMode ? 'bg-slate-950/90 border-slate-800' : 'bg-white/90 border-slate-100 shadow-sm'}`}>
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <h2 className="text-xl font-black">Keşfet</h2>
                <p className="text-sm opacity-55">İnsanlar, kitaplar ve içerikler</p>
              </div>
              <button
                onClick={() => setActiveTab('home')}
                className={`px-3 py-2 rounded-xl text-sm font-bold ${isDarkMode ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-700'}`}
              >
                Geri
              </button>
            </div>

            <div className={`rounded-2xl px-4 py-3 ${isDarkMode ? 'bg-slate-900 border border-slate-800' : 'bg-slate-100 border border-slate-200'}`}>
              <div className="flex items-center gap-3">
                <span className="text-lg opacity-60">🔍</span>
                <input
                  type="text"
                  placeholder="Ara..."
                  className="bg-transparent outline-none flex-1 text-base"
                  value={bookSearchQuery}
                  onChange={(e) => setBookSearchQuery(e.target.value)}
                />
                {bookSearchQuery && (
                  <button
                    onClick={() => setBookSearchQuery('')}
                    className="text-sm font-bold opacity-50"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            <div className="flex gap-2 overflow-x-auto pt-3 scrollbar-hide">
              <button
                onClick={() => setDiscoverSection('all')}
                className={`px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap transition-all ${discoverSection === 'all' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}
              >
                Tümü
              </button>
              <button
                onClick={() => setDiscoverSection('virtual-books')}
                className={`px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap transition-all ${discoverSection === 'virtual-books' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}
              >
                Sanal Kitaplar
              </button>
              <button
                onClick={() => setDiscoverSection('people')}
                className={`px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap transition-all ${discoverSection === 'people' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}
              >
                Kişiler
              </button>
              <button
                onClick={() => setDiscoverSection('books')}
                className={`px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap transition-all ${discoverSection === 'books' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}
              >
                Kitaplar
              </button>
            </div>

            {showBooksSection && (
              <div className="flex gap-2 overflow-x-auto pt-3 scrollbar-hide">
                <button
                  onClick={() => setCategoryFilter(null)}
                  className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${!categoryFilter ? currentAccentTheme.solid : isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}
                >
                  Tüm Kategoriler
                </button>
                {categories.map((cat: string) => (
                  <button
                    key={cat}
                    onClick={() => setCategoryFilter(cat === categoryFilter ? null : cat)}
                    className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${categoryFilter === cat ? currentAccentTheme.solid : isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {showPeopleSection && discoverPeople.length > 0 && (
            <div className="space-y-3">
              <div className="px-1 flex items-center justify-between">
                <h3 className="text-sm font-black">Kişiler</h3>
                <span className="text-xs opacity-50">
                  {discoverPeople.length} kişi
                </span>
              </div>

              <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
                {discoverPeople.slice(0, 8).map(s => {
                  const isFollowing = getSafeFollowingIds(student).includes(s.id);
                  return (
                    <div
                      key={s.id}
                      className={`shrink-0 w-40 rounded-[24px] p-4 border ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-100 shadow-sm'}`}
                    >
                      <button
                        onClick={() => {
                          setSelectedProfileId(s.id);
                          setActiveTab('view-profile');
                        }}
                        className="w-full flex flex-col items-center text-center"
                      >
                        <div className="w-16 h-16 rounded-full bg-gradient-to-br from-pink-500 via-red-500 to-yellow-500 p-[2px] mb-3">
                          <div className={`w-full h-full rounded-full flex items-center justify-center text-2xl ${isDarkMode ? 'bg-slate-950' : 'bg-white'}`}>
                            {s.avatar || '👤'}
                          </div>
                        </div>
                        <p className="font-bold text-sm truncate w-full">{s.name}</p>
                        <p className="text-xs opacity-50 truncate w-full mt-1">{s.studentNumber}</p>
                      </button>
                      <button
                        onClick={() => toggleFollow(s.id)}
                        className={`w-full mt-3 py-2.5 rounded-xl text-sm font-bold transition-all ${isFollowing ? (isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700') : 'bg-blue-500 text-white'}`}
                      >
                        {isFollowing ? 'Takiptesin' : 'Takip Et'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {showBooksSection && (
            <div className="space-y-3">
            <div className="px-1 flex items-center justify-between">
              <h3 className="text-sm font-black">Kitaplar</h3>
              <span className="text-xs opacity-50">
                {discoverBooks.length} kitap
              </span>
            </div>

            <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
              {discoverBooks.slice(0, 12).map(book => (
                <div
                  key={book.id}
                  onClick={() => { setSelectedBook(book); setActiveTab('book-detail'); }}
                  className={`shrink-0 w-40 rounded-[24px] overflow-hidden border cursor-pointer transition-all ${isDarkMode ? 'border-slate-800 bg-slate-900' : 'border-slate-100 bg-white shadow-sm'}`}
                >
                  <div className={`w-full h-52 flex items-center justify-center text-4xl overflow-hidden ${book.coverImage || book.coverEmoji ? '' : 'bg-blue-50 dark:bg-blue-900/20'}`}>
                    {book.coverImage ? (
                      <img src={book.coverImage} alt={book.title} className="w-full h-full object-cover" />
                    ) : (
                      book.coverEmoji || '📖'
                    )}
                  </div>
                  <div className="p-3">
                    <p className="font-bold text-sm leading-tight line-clamp-2">{book.title}</p>
                    <p className="text-sm opacity-55 mt-1 truncate">{book.author}</p>
                    <div className="flex items-center gap-2 mt-3 flex-wrap">
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${isBookCurrentlyAvailable(book.id) ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'}`}>
                        {isBookCurrentlyAvailable(book.id) ? 'Rafta' : 'Ödünçte'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            </div>
          )}

          {showVirtualBooksSection && discoverVirtualBooks.length > 0 && (
            <div className="space-y-3">
              <div className="px-1 flex items-center justify-between">
                <h3 className="text-sm font-black">Sanal Kitaplar</h3>
                <button
                  onClick={() => setActiveTab('virtual-books')}
                  className="text-sm font-bold text-purple-500"
                >
                  Tümü
                </button>
              </div>

              <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
                {discoverVirtualBooks.slice(0, 8).map(book => {
                  const author = allStudents.find(s => s.id === book.authorId);
                  const visibleChapterCount = book.authorId === student.id
                    ? book.chapters.length
                    : book.chapters.filter(chapter => chapter.isDraft !== true).length || book.chapters.length;

                  return (
                    <div
                      key={book.id}
                      onClick={() => openVirtualBookDetail(book)}
                      className={`shrink-0 w-40 rounded-[24px] p-4 border ${isDarkMode ? 'border-purple-900 bg-purple-950/30' : 'border-purple-100 bg-purple-50'}`}
                    >
                      <div className="w-full h-40 rounded-2xl flex items-center justify-center text-4xl mb-3 overflow-hidden bg-transparent">
                        {book.coverImage ? (
                          <img src={book.coverImage} alt={book.title} className="w-full h-full object-cover" />
                        ) : (
                          book.coverEmoji || '📝'
                        )}
                      </div>
                      <p className="font-bold text-sm line-clamp-2">{book.title}</p>
                      <p className="text-[11px] opacity-60 mt-1 truncate">Yazar: {author?.name || 'Bilinmeyen'}</p>
                      <p className="text-xs opacity-50 mt-1">{visibleChapterCount} bölüm</p>
                      <button className="mt-3 w-full py-2 rounded-xl bg-purple-500 text-white text-sm font-bold">
                        Aç
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {discoverPeople.length === 0 &&
            discoverBooks.length === 0 &&
            discoverVirtualBooks.length === 0 && (
              <div className={`text-center py-12 rounded-[24px] border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'}`}>
                <div className="text-5xl mb-3">🔎</div>
                <p className="font-black text-base">Sonuç bulunamadı</p>
                <p className="text-sm opacity-50 mt-2">Daha kısa veya farklı bir arama deneyin.</p>
              </div>
            )}
        </div>
      )}

      {/* KİTAP DETAY SAYFASI */}
      {activeTab === 'book-detail' && selectedBook && (
        <div className="fixed inset-0 z-[60] bg-white dark:bg-slate-950 overflow-y-auto">
          <div className="pt-20 pb-24 max-w-lg mx-auto px-4 space-y-6">
            <div className="flex items-center gap-4">
              <button onClick={() => setActiveTab('discover')} className="text-xl">←</button>
              <h2 className="text-xl font-black truncate flex-1">Kitap Detay</h2>
            </div>

            {/* Kapak */}
            <div className={`p-8 rounded-[32px] border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'} text-center`}>
              <div className={`w-40 h-56 mx-auto rounded-2xl flex items-center justify-center text-7xl mb-4 overflow-hidden shadow-xl ${selectedBook.coverImage || selectedBook.coverEmoji ? '' : 'bg-blue-50 dark:bg-blue-900/20'}`}>
                {selectedBook.coverImage ? (
                  <img src={selectedBook.coverImage} alt={selectedBook.title} className="w-full h-full object-cover" />
                ) : (
                  selectedBook.coverEmoji || '📖'
                )}
              </div>
              <h3 className="text-xl font-black">{selectedBook.title}</h3>
              <p className="text-sm font-bold text-slate-500 mb-2">{selectedBook.author}</p>
              <div className="flex gap-2 justify-center flex-wrap">
                <span className={`text-[8px] font-black uppercase tracking-widest px-3 py-1 rounded-full ${isBookCurrentlyAvailable(selectedBook.id) ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'}`}>
                  {isBookCurrentlyAvailable(selectedBook.id) ? 'Rafta' : 'Ödünçte'}
                </span>
                <span className="text-[8px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                  {selectedBook.category}
                </span>
              </div>
            </div>

            {/* Kitap Bilgileri */}
            <div className={`p-6 rounded-[32px] border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'}`}>
              <h4 className="text-xs font-black uppercase tracking-widest opacity-40 mb-4">Kitap Bilgileri</h4>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="opacity-50">Yazar</span>
                  <span className="font-bold">{selectedBook.author}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-50">ISBN</span>
                  <span className="font-mono text-xs">{selectedBook.isbn}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-50">Yayınevi</span>
                  <span className="font-bold">{selectedBook.publisher}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-50">Sayfa</span>
                  <span className="font-bold">{selectedBook.pageCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-50">Eklenme</span>
                  <span className="font-bold">{selectedBook.addedDate}</span>
                </div>
              </div>
              
              {/* Kütüphaneye Gelme Uyarısı */}
              {isBookCurrentlyAvailable(selectedBook.id) && (
                <div className="mt-4 p-4 bg-blue-500/10 rounded-xl border border-blue-500/20">
                  <p className="text-sm font-bold text-blue-600">📍 Almak için kütüphaneye gelin!</p>
                  <p className="text-[10px] opacity-60 mt-1">Kitabı alabilmek için okul kütüphaneye uğramanız gerekmektedir.</p>
                </div>
              )}
            </div>

            {/* Bölümler */}
            {selectedBook.chapters && selectedBook.chapters.length > 0 && (
              <div className={`p-6 rounded-[32px] border ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-white'}`}>
                <h4 className="text-xs font-black uppercase tracking-widest opacity-40 mb-4">Bölümler ({selectedBook.chapters.length})</h4>
                <div className="space-y-2">
                  {selectedBook.chapters.map((chapter, i) => (
                    <div 
                      key={chapter.id} 
                      className={`p-4 rounded-xl border ${isDarkMode ? 'border-slate-700 bg-slate-800/50' : 'border-slate-100 bg-slate-50'} flex items-center justify-between`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center text-xs font-bold">{i + 1}</span>
                        <div>
                          <p className="text-sm font-bold">{chapter.title}</p>
                          <p className="text-[10px] opacity-50">Sayfa {chapter.pageNumber}</p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button 
                          onClick={() => {
                            setSelectedVirtualBook(null);
                            setReadingChapter(chapter);
                            setActiveTab('read-chapter');
                          }}
                          className="px-3 py-2 bg-emerald-500 text-white rounded-lg text-[10px] font-bold"
                        >
                          Oku
                        </button>
                        <button 
                          onClick={() => downloadChapterAsPDF(chapter, selectedBook.title)}
                          className="px-3 py-2 bg-blue-500 text-white rounded-lg text-[10px] font-bold"
                        >
                          İndir
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        </div>
      )}

      {/* KİTAP OKUMA SAYFASI */}
      {activeTab === 'read-chapter' && readingChapter && (selectedBook || selectedVirtualBook) && (
        <div className="fixed inset-0 z-[70] bg-white dark:bg-slate-950 overflow-y-auto">
          <div className="pt-20 pb-24 max-w-2xl mx-auto px-6 space-y-6">
            <div className="flex items-center justify-between">
              <button
                onClick={() => setActiveTab(selectedBook ? 'book-detail' : 'write-chapter')}
                className="text-xl"
              >
                ←
              </button>
              <h2 className="text-lg font-black truncate flex-1 text-center">
                {selectedBook?.title || selectedVirtualBook?.title}
              </h2>
              {selectedBook ? (
                <button 
                  onClick={() => downloadChapterAsPDF(readingChapter as BookChapter, selectedBook.title)}
                  className="px-4 py-2 bg-blue-500 text-white rounded-xl text-xs font-bold"
                >
                  📥 İndir
                </button>
              ) : (
                <div className="w-16" />
              )}
            </div>

            {/* Bölüm Başlığı */}
            <div className="text-center pb-6 border-b dark:border-slate-800">
              <h3 className="text-2xl font-black mb-2">{readingChapter.title}</h3>
              <p className="text-sm opacity-50">
                {'pageNumber' in readingChapter ? `Sayfa ${readingChapter.pageNumber}` : 'Sanal kitap bölümü'}
              </p>
            </div>

            {/* Bölüm İçeriği */}
            <div className={`prose dark:prose-invert max-w-none ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>
              <p className={`${readingTextClass} whitespace-pre-wrap text-justify`}>{readingChapter.content}</p>
            </div>

            {/* İndirme Butonu */}
            {selectedBook && (
              <div className="fixed bottom-24 left-0 right-0 px-4">
              <button 
                onClick={() => setCategoryFilter(null)}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${!categoryFilter ? `${currentAccentTheme.solid} shadow-lg` : 'bg-slate-100 dark:bg-slate-900 text-slate-500'}`}
              >
                  <span>📥</span> Bu Bölümü İndir
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <style>{`
        @keyframes slide-up { from { transform: translateY(20%); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .animate-slide-up { animation: slide-up 0.3s cubic-bezier(0.16, 1, 0.3, 1); }
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
        .overflow-y-auto, .overflow-x-auto { -webkit-overflow-scrolling: touch; }
        .animate-fade-in { animation: fadeIn 0.4s ease-out; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
    </div>
  );
};

export default StudentDashboard;
