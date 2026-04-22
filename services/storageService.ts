import {
  Book,
  Student,
  Loan,
  Announcement,
  Message,
  Post,
  Notification,
  VirtualBook,
  Report,
  AIAnalysisResult,
  ModerationSettings,
} from '../types';
import { getApiUrl } from './apiBaseUrl';

type MongoAction = 'find' | 'insertOne' | 'updateOne' | 'deleteOne';

const API_ENDPOINT = getApiUrl('/api/turso');
const DEMO_MODE_KEY = 'emaihl_demo_mode';
const LOCAL_DB_KEY = 'emaihl_local_demo_db';

const defaultModerationSettings: ModerationSettings = {
  id: 'moderation_settings',
  autoModerationEnabled: true,
  analyzePosts: true,
  analyzeVirtualBooks: true,
  analyzeDMReports: true,
  threshold: 'medium',
  autoAction: 'flag',
  adminNotifications: true,
  virtualBookMode: 'sexual_only',
};

const normalizeModerationSettings = (
  settings?: Partial<ModerationSettings> | null
): ModerationSettings => ({
  ...defaultModerationSettings,
  ...(settings || {}),
  id: 'moderation_settings',
});

const normalizeStudent = (student: Student): Student => ({
  ...student,
  role: student.role || 'student',
  teacherId: student.teacherId || undefined,
  temporaryPassword: student.temporaryPassword || undefined,
  password: student.password || student.studentNumber,
  isFirstLogin: student.isFirstLogin ?? true,
  kvkkAccepted: student.kvkkAccepted ?? false,
  avatar: student.avatar || (student.role === 'teacher' ? '🧑‍🏫' : '👨‍🎓'),
  theme: (student.theme as 'light' | 'dark') || 'light',
  isBanned: student.isBanned ?? false,
  banReason: student.banReason || '',
  biometricEnabled: student.biometricEnabled ?? false,
  fingerprintEnabled: student.fingerprintEnabled ?? false,
  faceIdEnabled: student.faceIdEnabled ?? false,
  biometricLabel: student.biometricLabel || 'Bu cihaz',
  webAuthnCredentialId: student.webAuthnCredentialId || '',
  webAuthnPublicKey: student.webAuthnPublicKey || '',
  webAuthnCounter: student.webAuthnCounter ?? 0,
  webAuthnTransports: student.webAuthnTransports || [],
  webAuthnDeviceType: student.webAuthnDeviceType || undefined,
  biometricCredentials: student.biometricCredentials || [],
  followingIds: student.followingIds || [],
  followerIds: student.followerIds || [],
  savedPostIds: student.savedPostIds || [],
  settings: student.settings || {},
});

type LocalDatabase = Record<string, any[]>;

const isBrowser = () => typeof window !== 'undefined';

const isDemoModeEnabled = () => {
  if (!isBrowser()) return false;
  return window.localStorage.getItem(DEMO_MODE_KEY) === 'true';
};

const createDemoDatabase = (): LocalDatabase => {
  const now = new Date().toISOString();

  const books: Book[] = [
    {
      id: 'book-1',
      title: 'Kürk Mantolu Madonna',
      author: 'Sabahattin Ali',
      isbn: '9789753638029',
      category: 'Roman',
      addedDate: '2026-04-01',
      publisher: 'YKY',
      pageCount: 160,
      status: 'Loaned',
      coverEmoji: '📕',
      description: 'Türk edebiyatının en sevilen klasiklerinden biri.',
      chapters: [
        {
          id: 'book-1-ch-1',
          title: 'İlk Bölüm',
          content:
            'Bu demo bölümüdür. Yerel test modunda kitap okuma ekranının çalıştığını doğrulamak için eklenmiştir.',
          pageNumber: 1,
          createdAt: now,
        },
      ],
    },
    {
      id: 'book-2',
      title: 'Sefiller',
      author: 'Victor Hugo',
      isbn: '9786053320012',
      category: 'Klasik',
      addedDate: '2026-04-05',
      publisher: 'İş Bankası Kültür Yayınları',
      pageCount: 328,
      status: 'Available',
      coverEmoji: '📘',
      description: 'Adalet, vicdan ve toplum üzerine güçlü bir roman.',
      chapters: [
        {
          id: 'book-2-ch-1',
          title: 'Başlangıç',
          content:
            'Bu demo kitap içeriğidir. Uygulamadaki yerel okuma deneyimi için örnek veri sağlar.',
          pageNumber: 1,
          createdAt: now,
        },
      ],
    },
  ];

  const students: Student[] = [
    normalizeStudent({
      id: 'student-1',
      name: 'Ahmet Yılmaz',
      studentNumber: '0001',
      grade: '10-A',
      email: 'ahmet@example.com',
      phone: '05000000001',
      password: '0001',
      isFirstLogin: false,
      kvkkAccepted: true,
      avatar: '👨‍🎓',
      theme: 'light',
      followingIds: ['student-2'],
      followerIds: ['student-2'],
      savedPostIds: ['post-1'],
      role: 'student',
      settings: {},
    }),
    normalizeStudent({
      id: 'student-2',
      name: 'Elif Kaya',
      studentNumber: '0002',
      grade: '11-B',
      email: 'elif@example.com',
      phone: '05000000002',
      password: '0002',
      isFirstLogin: false,
      kvkkAccepted: true,
      avatar: '👩‍🎓',
      theme: 'dark',
      followingIds: ['student-1'],
      followerIds: ['student-1'],
      savedPostIds: [],
      role: 'student',
      settings: {},
    }),
  ];

  const loans: Loan[] = [
    {
      id: 'loan-1',
      bookId: 'book-1',
      studentId: 'student-1',
      loanDate: now,
      dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      status: 'Active',
    },
  ];

  const announcement: Announcement = {
    id: 'announcement',
    title: 'Demo Modu Aktif ✨',
    text: 'Şu anda yerel test modundasınız. Yaptığınız işlemler sadece bu tarayıcıda saklanır.',
  };

  const posts: Post[] = [
    {
      id: 'post-1',
      authorId: 'student-2',
      content: 'Demo modunda ilk paylaşım hazır. Yerelde her şey test edilebilir.',
      timestamp: now,
      likes: ['student-1'],
      comments: [
        {
          id: 'comment-1',
          authorId: 'student-1',
          text: 'Harika görünüyor!',
          timestamp: now,
          isAIApproved: true,
        },
      ],
      isAIApproved: true,
      taggedBookId: 'book-2',
    },
  ];

  const notifications: Notification[] = [
    {
      id: 'notification-1',
      userId: 'student-1',
      senderId: 'student-2',
      type: 'follow',
      text: 'Seni takip etmeye başladı.',
      isRead: false,
      timestamp: now,
    },
  ];

  const virtualBooks: VirtualBook[] = [
    {
      id: 'virtual-book-1',
      authorId: 'student-2',
      title: 'Gece Kütüphanesi',
      description: 'Demo modunda sanal kitap ekranını test etmek için örnek kitap.',
      genre: 'Fantastik',
      tags: ['demo', 'gece'],
      coverEmoji: '🌙',
      chapters: [
        {
          id: 'virtual-book-1-ch-1',
          title: 'Giriş',
          content:
            'Bu içerik, sanal kitap ekranının yerel testte boş kalmaması için oluşturuldu.',
          pageNumber: 1,
          wordCount: 15,
          readTime: '1 dk',
          createdAt: now,
          isDraft: false,
          views: 3,
          comments: [],
        },
      ],
      isPublished: true,
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
      readCount: 5,
      likes: ['student-1'],
      comments: [],
      views: 8,
      playlists: [],
      achievements: [],
      status: 'published',
    },
  ];

  const messages: Message[] = [
    {
      id: 'message-1',
      senderId: 'student-2',
      receiverId: 'student-1',
      text: 'Demo moduna hoş geldin 👋',
      timestamp: now,
    },
    {
      id: 'message-2',
      senderId: 'system',
      receiverId: 'student-1',
      text: 'Yerel test başarıyla başlatıldı.',
      timestamp: now,
    },
  ];

  const reports: Report[] = [];

  const settings = [
    {
      ...defaultModerationSettings,
    },
    {
      id: 'admin_auth',
      password: '9595',
    },
  ];

  return {
    books,
    students,
    loans,
    announcements: [announcement],
    posts,
    notifications,
    virtualbooks: virtualBooks,
    messages,
    reports,
    settings,
  };
};

const readLocalDatabase = (): LocalDatabase => {
  if (!isBrowser()) {
    return createDemoDatabase();
  }

  const raw = window.localStorage.getItem(LOCAL_DB_KEY);

  if (!raw) {
    return createDemoDatabase();
  }

  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : createDemoDatabase();
  } catch {
    return createDemoDatabase();
  }
};

const writeLocalDatabase = (database: LocalDatabase) => {
  if (!isBrowser()) return;
  window.localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(database));
};

const ensureLocalCollection = (database: LocalDatabase, collection: string) => {
  if (!Array.isArray(database[collection])) {
    database[collection] = [];
  }
  return database[collection];
};

const matchesFilter = (document: Record<string, any>, filter?: Record<string, any>): boolean => {
  if (!filter || Object.keys(filter).length === 0) return true;

  if (Array.isArray(filter.$or)) {
    return filter.$or.some((subFilter: Record<string, any>) => matchesFilter(document, subFilter));
  }

  return Object.entries(filter).every(([key, value]) => {
    if (key === '$or') return true;
    return document?.[key] === value;
  });
};

const applyUpdate = (document: Record<string, any>, update: Record<string, any>) => {
  const nextDocument = { ...document };

  if (update.$set && typeof update.$set === 'object') {
    Object.assign(nextDocument, update.$set);
  }

  if (update.$inc && typeof update.$inc === 'object') {
    Object.entries(update.$inc).forEach(([key, value]) => {
      nextDocument[key] = Number(nextDocument[key] || 0) + Number(value || 0);
    });
  }

  if (update.$addToSet && typeof update.$addToSet === 'object') {
    Object.entries(update.$addToSet).forEach(([key, value]) => {
      const current = Array.isArray(nextDocument[key]) ? nextDocument[key] : [];
      nextDocument[key] = current.includes(value) ? current : [...current, value];
    });
  }

  if (update.$pull && typeof update.$pull === 'object') {
    Object.entries(update.$pull).forEach(([key, value]) => {
      const current = Array.isArray(nextDocument[key]) ? nextDocument[key] : [];
      nextDocument[key] = current.filter((item: unknown) => item !== value);
    });
  }

  return nextDocument;
};

const localMongoRequest = async (
  action: MongoAction,
  collection: string,
  body: Record<string, unknown>
) => {
  const database = readLocalDatabase();
  const documents = ensureLocalCollection(database, collection);

  switch (action) {
    case 'find': {
      const filter = (body.filter as Record<string, any> | undefined) || {};
      return {
        documents: documents.filter((document: Record<string, any>) => matchesFilter(document, filter)),
      };
    }

    case 'insertOne': {
      const document = body.document;
      if (document && typeof document === 'object') {
        documents.push(document);
        writeLocalDatabase(database);
      }
      return { acknowledged: true };
    }

    case 'updateOne': {
      const filter = (body.filter as Record<string, any> | undefined) || {};
      const update = (body.update as Record<string, any> | undefined) || {};
      const index = documents.findIndex((document: Record<string, any>) => matchesFilter(document, filter));

      if (index >= 0) {
        documents[index] = applyUpdate(documents[index], update);
        writeLocalDatabase(database);
      }

      return { acknowledged: true };
    }

    case 'deleteOne': {
      const filter = (body.filter as Record<string, any> | undefined) || {};
      const index = documents.findIndex((document: Record<string, any>) => matchesFilter(document, filter));

      if (index >= 0) {
        documents.splice(index, 1);
        writeLocalDatabase(database);
      }

      return { acknowledged: true };
    }

    default:
      throw new Error(`Desteklenmeyen demo aksiyonu: ${action}`);
  }
};

const mongoRequest = async (
  action: MongoAction,
  collection: string,
  body: Record<string, unknown>
) => {
  if (isDemoModeEnabled()) {
    return localMongoRequest(action, collection, body);
  }

  const response = await fetch(API_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, collection, body }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      typeof data?.message === 'string'
        ? data.message
        : `API isteği başarısız oldu (${response.status})`
    );
  }

  return data;
};

export const storageService = {
  enableDemoMode: async (): Promise<void> => {
    if (!isBrowser()) return;

    window.localStorage.setItem(DEMO_MODE_KEY, 'true');

    const currentDatabase = readLocalDatabase();
    const hasStudents = Array.isArray(currentDatabase.students) && currentDatabase.students.length > 0;
    const hasBooks = Array.isArray(currentDatabase.books) && currentDatabase.books.length > 0;

    if (!hasStudents || !hasBooks) {
      writeLocalDatabase(createDemoDatabase());
      return;
    }

    writeLocalDatabase(currentDatabase);
  },

  disableDemoMode: (): void => {
    if (!isBrowser()) return;
    window.localStorage.removeItem(DEMO_MODE_KEY);
  },

  isDemoMode: (): boolean => isDemoModeEnabled(),

  getBooks: async (): Promise<Book[]> => {
    const res = await mongoRequest('find', 'books', {});
    return res.documents || [];
  },

  saveBook: async (book: Book): Promise<void> => {
    await mongoRequest('insertOne', 'books', { document: book });
  },

  updateBook: async (book: Book): Promise<void> => {
    await mongoRequest('updateOne', 'books', {
      filter: { id: book.id },
      update: {
        $set: {
          title: book.title,
          author: book.author,
          isbn: book.isbn,
          category: book.category,
          publisher: book.publisher,
          pageCount: book.pageCount,
          status: book.status,
          reservedBy: book.reservedBy,
          reservationDate: book.reservationDate,
          coverImage: book.coverImage || '',
          coverEmoji: book.coverEmoji || '📖',
          chapters: book.chapters || [],
          description: book.description || '',
        },
      },
    });
  },

  deleteBook: async (id: string): Promise<void> => {
    await mongoRequest('deleteOne', 'books', { filter: { id } });
  },

  getStudents: async (): Promise<Student[]> => {
    const res = await mongoRequest('find', 'students', {});
    return (res.documents || []).map((student: Student) => normalizeStudent(student));
  },

  saveStudent: async (student: Student): Promise<void> => {
    await mongoRequest('insertOne', 'students', { document: normalizeStudent(student) });
  },

  updateStudent: async (student: Student): Promise<void> => {
    const normalizedStudent = normalizeStudent(student);
    await mongoRequest('updateOne', 'students', {
      filter: { id: normalizedStudent.id },
      update: {
        $set: {
          password: normalizedStudent.password,
          isFirstLogin: normalizedStudent.isFirstLogin,
          kvkkAccepted: normalizedStudent.kvkkAccepted,
          email: normalizedStudent.email,
          phone: normalizedStudent.phone,
          name: normalizedStudent.name,
          grade: normalizedStudent.grade,
          studentNumber: normalizedStudent.studentNumber,
          avatar: normalizedStudent.avatar,
          theme: normalizedStudent.theme,
          isBanned: normalizedStudent.isBanned,
          banReason: normalizedStudent.banReason,
          biometricEnabled: normalizedStudent.biometricEnabled,
          fingerprintEnabled: normalizedStudent.fingerprintEnabled,
          faceIdEnabled: normalizedStudent.faceIdEnabled,
          biometricLabel: normalizedStudent.biometricLabel,
          webAuthnCredentialId: normalizedStudent.webAuthnCredentialId,
          webAuthnPublicKey: normalizedStudent.webAuthnPublicKey,
          webAuthnCounter: normalizedStudent.webAuthnCounter,
          webAuthnTransports: normalizedStudent.webAuthnTransports,
          webAuthnDeviceType: normalizedStudent.webAuthnDeviceType,
          biometricCredentials: normalizedStudent.biometricCredentials || [],
          followingIds: normalizedStudent.followingIds,
          followerIds: normalizedStudent.followerIds,
          savedPostIds: normalizedStudent.savedPostIds,
          role: normalizedStudent.role,
          teacherId: normalizedStudent.teacherId,
          temporaryPassword: normalizedStudent.temporaryPassword,
          settings: normalizedStudent.settings || {},
        },
      },
    });
  },

  deleteStudent: async (id: string): Promise<void> => {
    await mongoRequest('deleteOne', 'students', { filter: { id } });
  },

  getPosts: async (): Promise<Post[]> => {
    const res = await mongoRequest('find', 'posts', {});
    return res.documents || [];
  },

  savePost: async (post: Post): Promise<void> => {
    await mongoRequest('insertOne', 'posts', { document: post });
  },

  deletePost: async (id: string): Promise<void> => {
    await mongoRequest('deleteOne', 'posts', { filter: { id } });
  },

  updatePost: async (post: Post): Promise<void> => {
    await mongoRequest('updateOne', 'posts', {
      filter: { id: post.id },
      update: {
        $set: {
          likes: post.likes,
          comments: post.comments,
          isAIApproved: post.isAIApproved,
        },
      },
    });
  },

  getNotifications: async (userId: string): Promise<Notification[]> => {
    const res = await mongoRequest('find', 'notifications', { filter: { userId } });
    return res.documents || [];
  },

  saveNotification: async (notification: Notification): Promise<void> => {
    await mongoRequest('insertOne', 'notifications', { document: notification });
  },

  markNotificationRead: async (id: string): Promise<void> => {
    await mongoRequest('updateOne', 'notifications', {
      filter: { id },
      update: { $set: { isRead: true } },
    });
  },

  toggleFollow: async (
    followerId: string,
    targetId: string,
    isFollowing: boolean
  ): Promise<void> => {
    await mongoRequest('updateOne', 'students', {
      filter: { id: followerId },
      update: isFollowing
        ? { $pull: { followingIds: targetId } }
        : { $addToSet: { followingIds: targetId } },
    });

    await mongoRequest('updateOne', 'students', {
      filter: { id: targetId },
      update: isFollowing
        ? { $pull: { followerIds: followerId } }
        : { $addToSet: { followerIds: followerId } },
    });
  },

  getMessages: async (studentId: string): Promise<Message[]> => {
    const res = await mongoRequest('find', 'messages', {
      filter: {
        $or: [{ senderId: studentId }, { receiverId: studentId }],
      },
    });
    return res.documents || [];
  },

  getAllMessages: async (): Promise<Message[]> => {
    const res = await mongoRequest('find', 'messages', {});
    return res.documents || [];
  },

  saveMessage: async (message: Message): Promise<void> => {
    await mongoRequest('insertOne', 'messages', { document: message });
  },

  updateMessage: async (message: Message): Promise<void> => {
    await mongoRequest('updateOne', 'messages', {
      filter: { id: message.id },
      update: {
        $set: {
          text: message.text,
          isDeleted: message.isDeleted,
          replyToId: message.replyToId,
          readAt: message.readAt,
          seenAt: message.seenAt,
          reactions: message.reactions || [],
          hiddenForUserIds: message.hiddenForUserIds || [],
          isReported: message.isReported,
          reportedByIds: message.reportedByIds || [],
          reportIds: message.reportIds || [],
        },
      },
    });
  },

  getReports: async (): Promise<Report[]> => {
    const res = await mongoRequest('find', 'reports', {});
    return res.documents || [];
  },

  saveReport: async (report: Report): Promise<void> => {
    await mongoRequest('insertOne', 'reports', { document: report });
  },

  updateReport: async (report: Report): Promise<void> => {
    await mongoRequest('updateOne', 'reports', {
      filter: { id: report.id },
      update: {
        $set: {
          targetType: report.targetType,
          targetId: report.targetId,
          reporterId: report.reporterId,
          reportedUserId: report.reportedUserId,
          reason: report.reason,
          description: report.description,
          status: report.status,
          createdAt: report.createdAt,
          updatedAt: report.updatedAt,
          aiAnalysis: report.aiAnalysis as AIAnalysisResult | undefined,
          targetSnapshot: report.targetSnapshot,
          moderatorNotes: report.moderatorNotes,
          resolvedBy: report.resolvedBy,
          resolutionAction: report.resolutionAction,
        },
      },
    });
  },

  markMessageReported: async (
    messageId: string,
    reportId: string,
    reporterId: string
  ): Promise<void> => {
    await mongoRequest('updateOne', 'messages', {
      filter: { id: messageId },
      update: {
        $set: {
          isReported: true,
        },
        $addToSet: {
          reportIds: reportId,
          reportedByIds: reporterId,
        },
      },
    });
  },

  getLoans: async (): Promise<Loan[]> => {
    const res = await mongoRequest('find', 'loans', {});
    return res.documents || [];
  },

  saveLoan: async (loan: Loan): Promise<void> => {
    await mongoRequest('insertOne', 'loans', { document: loan });
  },

  updateLoan: async (loan: Loan): Promise<void> => {
    await mongoRequest('updateOne', 'loans', {
      filter: { id: loan.id },
      update: {
        $set: {
          status: loan.status,
          returnDate: loan.returnDate,
        },
      },
    });
  },

  getAnnouncement: async (): Promise<Announcement | null> => {
    const res = await mongoRequest('find', 'announcements', {
      filter: { id: 'announcement' },
    });
    return res.documents && res.documents.length > 0 ? res.documents[0] : null;
  },

  saveAnnouncement: async (announcement: Announcement): Promise<void> => {
    const existing = await storageService.getAnnouncement();

    if (existing) {
      await mongoRequest('updateOne', 'announcements', {
        filter: { id: 'announcement' },
        update: { $set: { text: announcement.text, title: announcement.title } },
      });
      return;
    }

    await mongoRequest('insertOne', 'announcements', { document: announcement });
  },

  getModerationSettings: async (): Promise<ModerationSettings> => {
    const res = await mongoRequest('find', 'settings', {
      filter: { id: 'moderation_settings' },
    });
    const existing = res.documents && res.documents.length > 0 ? res.documents[0] : null;
    return normalizeModerationSettings(existing);
  },

  saveModerationSettings: async (settings: ModerationSettings): Promise<void> => {
    const normalizedSettings = normalizeModerationSettings(settings);
    const existingSettings = await mongoRequest('find', 'settings', {
      filter: { id: 'moderation_settings' },
    });
    const existing =
      existingSettings.documents && existingSettings.documents.length > 0
        ? existingSettings.documents[0]
        : null;

    if (existing?.id === 'moderation_settings') {
      await mongoRequest('updateOne', 'settings', {
        filter: { id: 'moderation_settings' },
        update: { $set: normalizedSettings },
      });
      return;
    }

    await mongoRequest('insertOne', 'settings', { document: normalizedSettings });
  },

  getVirtualBooks: async (authorId?: string): Promise<VirtualBook[]> => {
    const filter = authorId ? { authorId } : {};
    const res = await mongoRequest('find', 'virtualbooks', { filter });
    const books = res.documents || [];

    return books.map((b: VirtualBook) => {
      const chapters = Array.isArray(b.chapters) ? b.chapters : [];
      const comments = Array.isArray(b.comments) ? b.comments : [];
      const tags = Array.isArray(b.tags) ? b.tags : [];
      const likes = Array.isArray(b.likes) ? b.likes : [];
      const playlists = Array.isArray(b.playlists) ? b.playlists : [];
      const achievements = Array.isArray(b.achievements) ? b.achievements : [];
      const isPublished = Boolean(b.isPublished || b.status === 'published');
      const hasChapters = chapters.length > 0;

      return {
        ...b,
        chapters,
        comments,
        tags,
        likes,
        playlists,
        achievements,
        readCount:
          hasChapters && isPublished && Number.isFinite(Number(b.readCount))
            ? Number(b.readCount)
            : 0,
        views:
          hasChapters && isPublished && Number.isFinite(Number(b.views))
            ? Number(b.views)
            : 0,
        isPublished,
        status: b.status || (b.isPublished ? 'published' : 'draft'),
      };
    });
  },

  saveVirtualBook: async (book: VirtualBook): Promise<void> => {
    await mongoRequest('insertOne', 'virtualbooks', { document: book });
  },

  updateVirtualBook: async (book: VirtualBook): Promise<void> => {
    await mongoRequest('updateOne', 'virtualbooks', {
      filter: { id: book.id },
      update: {
        $set: {
          title: book.title,
          description: book.description,
          genre: book.genre,
          tags: book.tags,
          coverImage: book.coverImage,
          coverEmoji: book.coverEmoji,
          chapters: book.chapters,
          status: book.status,
          readCount: book.readCount,
          views: book.views,
          likes: book.likes,
          comments: book.comments || [],
          playlists: book.playlists,
          achievements: book.achievements,
          isPublished: book.isPublished,
          publishedAt: book.publishedAt,
          updatedAt: book.updatedAt,
        },
      },
    });
  },

  deleteVirtualBook: async (id: string): Promise<void> => {
    await mongoRequest('deleteOne', 'virtualbooks', { filter: { id } });
  },

  incrementVirtualBookViews: async (id: string): Promise<void> => {
    await mongoRequest('updateOne', 'virtualbooks', {
      filter: { id },
      update: { $inc: { views: 1 } },
    });
  },

  getAdminPassword: async (): Promise<string> => {
    const res = await mongoRequest('find', 'settings', {
      filter: { id: 'admin_auth' },
    });
    const existing = res.documents && res.documents.length > 0 ? res.documents[0] : null;

    if (existing?.password) {
      return String(existing.password);
    }

    const defaultPassword = '9595';
    await mongoRequest('insertOne', 'settings', {
      document: {
        id: 'admin_auth',
        password: defaultPassword,
      },
    });
    return defaultPassword;
  },

  verifyAdminPassword: async (password: string): Promise<boolean> => {
    const currentPassword = await storageService.getAdminPassword();
    return currentPassword.trim() === password.trim();
  },

  updateAdminPassword: async (newPassword: string): Promise<void> => {
    const normalizedPassword = newPassword.trim();

    if (normalizedPassword.length < 4) {
      throw new Error('Admin şifresi en az 4 karakter olmalıdır.');
    }

    const res = await mongoRequest('find', 'settings', {
      filter: { id: 'admin_auth' },
    });
    const existing = res.documents && res.documents.length > 0 ? res.documents[0] : null;

    if (existing?.id === 'admin_auth') {
      await mongoRequest('updateOne', 'settings', {
        filter: { id: 'admin_auth' },
        update: {
          $set: {
            password: normalizedPassword,
          },
        },
      });
      return;
    }

    await mongoRequest('insertOne', 'settings', {
      document: {
        id: 'admin_auth',
        password: normalizedPassword,
      },
    });
  },

  init: async (): Promise<void> => {
    await Promise.all([
      mongoRequest('find', 'settings', { filter: { id: 'moderation_settings' } }),
      storageService.getAdminPassword(),
    ]);
    console.log(
      isDemoModeEnabled()
        ? 'EMAİHL veri servisi demo/local modda hazır.'
        : 'EMAİHL veri servisi Turso API üzerinden hazır.'
    );
  },
};
