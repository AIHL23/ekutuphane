import React, { useEffect, useMemo, useState } from 'react';
import { Post, Student, Notification, VirtualBook, Report, Message, AIAnalysisResult, Comment, ModerationSettings } from '../types';

interface ModerationProps {
  posts: Post[];
  students: Student[];
  virtualBooks: VirtualBook[];
  reports: Report[];
  messages: Message[];
  onUpdatePost: (post: Post) => Promise<void>;
  onDeletePost: (id: string) => Promise<void>;
  onSendNotification: (notify: Notification) => Promise<void>;
  onUpdateReport: (report: Report) => Promise<void>;
  onUpdateVirtualBook: (book: VirtualBook) => Promise<void>;
  onDeleteVirtualBook: (bookId: string) => Promise<void>;
  onAnalyzeReport: (report: Report) => Promise<AIAnalysisResult>;
  moderationSettings: ModerationSettings;
  onSaveModerationSettings: (settings: ModerationSettings) => Promise<void>;
  onSendAdminMessage: (receiverId: string, text: string) => Promise<void>;
  onBack: () => void;
}

const tabs = [
  { id: 'overview', label: 'Genel Bakış', icon: '📊' },
  { id: 'reports', label: 'Şikayetler', icon: '🚨' },
  { id: 'posts', label: 'Gönderiler', icon: '📝' },
  { id: 'virtual-books', label: 'Kitaplar', icon: '📚' },
  { id: 'messages', label: 'DM', icon: '💬' },
  { id: 'ai-center', label: 'AI Analiz', icon: '🤖' },
  { id: 'settings', label: 'Ayarlar', icon: '⚙️' }
] as const;

type ModerationTab = typeof tabs[number]['id'];

const riskColors: Record<string, string> = {
  low: 'bg-emerald-100 text-emerald-700',
  medium: 'bg-amber-100 text-amber-700',
  high: 'bg-orange-100 text-orange-700',
  critical: 'bg-rose-100 text-rose-700'
};

const statusColors: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-700',
  under_review: 'bg-blue-100 text-blue-700',
  resolved: 'bg-emerald-100 text-emerald-700',
  dismissed: 'bg-slate-200 text-slate-700'
};

const reasonLabels: Record<string, string> = {
  spam: 'Spam',
  hakaret: 'Hakaret',
  zorbalik: 'Zorbalık',
  tehdit: 'Tehdit',
  taciz: 'Taciz',
  uygunsuz_dil: 'Uygunsuz Dil',
  dolandiricilik: 'Dolandırıcılık',
  diger: 'Diğer'
};

const targetTypeLabels: Record<string, string> = {
  post: 'Gönderi',
  post_comment: 'Gönderi Yorumu',
  virtual_book: 'Sanal Kitap',
  virtual_book_chapter: 'Kitap Bölümü',
  virtual_book_comment: 'Kitap Yorumu',
  virtual_book_chapter_comment: 'Bölüm Yorumu',
  dm_message: 'DM Mesajı',
  dm_conversation: 'DM Sohbeti'
};

const formatDate = (value?: string) => {
  if (!value) return '—';
  return new Date(value).toLocaleString('tr-TR');
};

const Moderation: React.FC<ModerationProps> = ({
  posts,
  students,
  virtualBooks,
  reports,
  messages,
  onUpdatePost,
  onDeletePost,
  onSendNotification,
  onUpdateReport,
  onUpdateVirtualBook,
  onDeleteVirtualBook,
  onAnalyzeReport,
  moderationSettings,
  onSaveModerationSettings,
  onSendAdminMessage,
  onBack
}) => {
  const [activeTab, setActiveTab] = useState<ModerationTab>('overview');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(reports[0]?.id || null);
  const [isAnalyzing, setIsAnalyzing] = useState<string | null>(null);
  const [reportStatusFilter, setReportStatusFilter] = useState<'all' | Report['status']>('all');
  const [reportTypeFilter, setReportTypeFilter] = useState<'all' | Report['targetType']>('all');
  const [reportRiskFilter, setReportRiskFilter] = useState<'all' | AIAnalysisResult['riskLevel']>('all');
  const [reportSearch, setReportSearch] = useState('');
  const [expandedBookSections, setExpandedBookSections] = useState<Record<string, { comments: boolean; chapters: boolean }>>({});
  const [localModerationSettings, setLocalModerationSettings] = useState<ModerationSettings>(moderationSettings);
  const [adminDmSearch, setAdminDmSearch] = useState('');
  const [selectedAdminDmStudentId, setSelectedAdminDmStudentId] = useState<string>('');
  const [adminDmText, setAdminDmText] = useState('');
  const [isSendingAdminDm, setIsSendingAdminDm] = useState(false);
  const [isSavingModerationSettings, setIsSavingModerationSettings] = useState(false);
  const [moderationSettingsStatus, setModerationSettingsStatus] = useState('');

  useEffect(() => {
    setLocalModerationSettings(moderationSettings);
  }, [moderationSettings]);

  const updateModerationSetting = async <K extends keyof ModerationSettings>(
    key: K,
    value: ModerationSettings[K]
  ) => {
    const nextSettings: ModerationSettings = {
      ...localModerationSettings,
      [key]: value
    };

    setLocalModerationSettings(nextSettings);
    setIsSavingModerationSettings(true);
    setModerationSettingsStatus('');

    try {
      await onSaveModerationSettings(nextSettings);
      setModerationSettingsStatus('Moderasyon ayarları kaydedildi.');
    } catch (error) {
      console.error('Moderasyon ayarları kaydedilemedi:', error);
      setLocalModerationSettings(moderationSettings);
      setModerationSettingsStatus('Ayarlar kaydedilemedi. Önceki değer geri yüklendi.');
    } finally {
      setIsSavingModerationSettings(false);
    }
  };

  const rejectedPosts = useMemo(() => posts.filter(p => p.isAIApproved === false), [posts]);
  const approvedPosts = useMemo(() => posts.filter(p => p.isAIApproved === true), [posts]);
  const pendingReports = useMemo(() => reports.filter(r => r.status === 'pending'), [reports]);
  const highRiskReports = useMemo(
    () => reports.filter(r => ['high', 'critical'].includes(r.aiAnalysis?.riskLevel || '')),
    [reports]
  );
  const reportedMessages = useMemo(() => messages.filter(message => message.isReported), [messages]);
  const publishedVirtualBooks = useMemo(
    () => virtualBooks.filter(book => book.status === 'published' || book.isPublished),
    [virtualBooks]
  );
  const pendingVirtualBooks = useMemo(
    () => virtualBooks.filter(book => book.status !== 'published' || !book.isPublished),
    [virtualBooks]
  );
  const now = Date.now();
  const recentReports = useMemo(
    () => reports.filter(report => now - new Date(report.createdAt).getTime() <= 24 * 60 * 60 * 1000),
    [reports, now]
  );
  const recentPosts = useMemo(
    () => posts.filter(post => now - new Date(post.timestamp).getTime() <= 24 * 60 * 60 * 1000),
    [posts, now]
  );
  const recentMessages = useMemo(
    () => messages.filter(message => now - new Date(message.timestamp).getTime() <= 24 * 60 * 60 * 1000),
    [messages, now]
  );
  const suspiciousBooks = useMemo(
    () =>
      virtualBooks.filter(
        book =>
          reports.some(
            report =>
              report.targetId === book.id ||
              report.targetSnapshot?.metadata?.bookId === book.id ||
              report.targetSnapshot?.metadata?.virtualBookId === book.id
          ) ||
          ['high', 'critical'].includes(
            reports.find(report => report.targetId === book.id)?.aiAnalysis?.riskLevel || ''
          )
      ),
    [virtualBooks, reports]
  );
  const pendingVirtualBookChapters = useMemo(
    () =>
      virtualBooks.flatMap(book =>
        book.chapters
          .filter(chapter => chapter.isDraft)
          .map(chapter => ({
            book,
            chapter
          }))
      ),
    [virtualBooks]
  );
  const pendingBookComments = useMemo(
    () =>
      virtualBooks.flatMap(book =>
        (book.comments || [])
          .filter(comment => comment.isAIApproved !== true)
          .map(comment => ({
            book,
            comment
          }))
      ),
    [virtualBooks]
  );
  const pendingChapterComments = useMemo(
    () =>
      virtualBooks.flatMap(book =>
        book.chapters.flatMap(chapter =>
          (chapter.comments || [])
            .filter(comment => comment.isAIApproved !== true)
            .map(comment => ({
              book,
              chapter,
              comment
            }))
        )
      ),
    [virtualBooks]
  );
  const adminDmSearchResults = useMemo(() => {
    const normalizedSearch = adminDmSearch.trim().toLowerCase();
    return students.filter(student => {
      if (!normalizedSearch) return true;
      return (
        student.name.toLowerCase().includes(normalizedSearch) ||
        student.studentNumber.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [adminDmSearch, students]);

  const filteredReports = useMemo(() => {
    const normalizedSearch = reportSearch.trim().toLowerCase();

    return reports.filter(report => {
      const matchesStatus = reportStatusFilter === 'all' || report.status === reportStatusFilter;
      const matchesType = reportTypeFilter === 'all' || report.targetType === reportTypeFilter;
      const matchesRisk =
        reportRiskFilter === 'all' || report.aiAnalysis?.riskLevel === reportRiskFilter;

      const searchableText = [
        report.description,
        report.targetSnapshot?.text,
        report.targetSnapshot?.content,
        report.reason,
        targetTypeLabels[report.targetType],
        students.find(student => student.id === report.reporterId)?.name,
        students.find(student => student.id === report.reportedUserId)?.name
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const matchesSearch = !normalizedSearch || searchableText.includes(normalizedSearch);

      return matchesStatus && matchesType && matchesRisk && matchesSearch;
    });
  }, [reportRiskFilter, reportSearch, reportStatusFilter, reportTypeFilter, reports, students]);

  const selectedReport =
    filteredReports.find(report => report.id === selectedReportId) ||
    reports.find(report => report.id === selectedReportId) ||
    filteredReports[0] ||
    reports[0] ||
    null;

  const getStudent = (id?: string) => students.find(student => student.id === id);

  const handleApprovePost = async (post: Post) => {
    await onUpdatePost({ ...post, isAIApproved: true });

    const notify: Notification = {
      id: Date.now().toString(),
      userId: post.authorId,
      senderId: 'system',
      type: 'post_approved',
      text: 'Gönderiniz admin tarafından incelendi ve onaylandı.',
      isRead: false,
      timestamp: new Date().toISOString()
    };
    await onSendNotification(notify);
  };

  const handleDeletePost = async (post: Post) => {
    await onDeletePost(post.id);

    const notify: Notification = {
      id: Date.now().toString(),
      userId: post.authorId,
      senderId: 'system',
      type: 'ai_rejected',
      text: 'Gönderiniz topluluk kurallarına aykırı bulunduğu için kaldırıldı.',
      isRead: false,
      timestamp: new Date().toISOString()
    };
    await onSendNotification(notify);
  };

  const updateReportStatus = async (
    report: Report,
    status: Report['status'],
    resolutionAction?: Report['resolutionAction']
  ) => {
    const updatedReport: Report = {
      ...report,
      status,
      resolutionAction,
      updatedAt: new Date().toISOString(),
      resolvedBy: status === 'resolved' || status === 'dismissed' ? 'admin' : report.resolvedBy
    };

    await onUpdateReport(updatedReport);

    const notify: Notification | null = report.reporterId
      ? {
          id: `${Date.now()}-${report.id}`,
          userId: report.reporterId,
          senderId: 'system',
          type: 'report_resolved',
          text:
            status === 'resolved'
              ? 'Gönderdiğiniz şikayet incelendi ve işleme alındı.'
              : status === 'dismissed'
                ? 'Gönderdiğiniz şikayet incelendi ve ek işlem gerekmediğine karar verildi.'
                : 'Gönderdiğiniz şikayet inceleme kuyruğuna alındı.',
          isRead: false,
          timestamp: new Date().toISOString()
        }
      : null;

    if (notify) {
      await onSendNotification(notify);
    }
  };

  const handleAnalyzeReport = async (report: Report) => {
    setIsAnalyzing(report.id);
    try {
      const analysis = await onAnalyzeReport(report);
      const updatedReport: Report = {
        ...report,
        aiAnalysis: analysis,
        updatedAt: new Date().toISOString(),
        status: report.status === 'pending' ? 'under_review' : report.status
      };
      await onUpdateReport(updatedReport);
    } finally {
      setIsAnalyzing(null);
    }
  };

  const runBulkAnalysis = async (targets: Report[]) => {
    for (const report of targets) {
      await handleAnalyzeReport(report);
    }
  };

  const toggleBookSection = (bookId: string, section: 'comments' | 'chapters') => {
    setExpandedBookSections(prev => ({
      ...prev,
      [bookId]: {
        comments: section === 'comments' ? !prev[bookId]?.comments : !!prev[bookId]?.comments,
        chapters: section === 'chapters' ? !prev[bookId]?.chapters : !!prev[bookId]?.chapters
      }
    }));
  };

  const handleApproveVirtualBook = async (book: VirtualBook) => {
    const updatedBook: VirtualBook = {
      ...book,
      isPublished: true,
      status: 'published',
      publishedAt: book.publishedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    await onUpdateVirtualBook(updatedBook);

    await onSendNotification({
      id: `${Date.now()}-${book.id}-book-approved`,
      userId: book.authorId,
      senderId: 'system',
      type: 'post_approved',
      text: 'Sanal kitabınız admin tarafından manuel olarak onaylandı ve yayına alındı.',
      isRead: false,
      timestamp: new Date().toISOString()
    });
  };

  const handleRejectVirtualBook = async (book: VirtualBook) => {
    const updatedBook: VirtualBook = {
      ...book,
      isPublished: false,
      status: 'draft',
      updatedAt: new Date().toISOString()
    };
    await onUpdateVirtualBook(updatedBook);

    await onSendNotification({
      id: `${Date.now()}-${book.id}-book-rejected`,
      userId: book.authorId,
      senderId: 'system',
      type: 'ai_rejected',
      text: 'Sanal kitabınız admin tarafından manuel incelemeye alındı ve yayından çıkarıldı.',
      isRead: false,
      timestamp: new Date().toISOString()
    });
  };

  const handleApproveBookComment = async (book: VirtualBook, commentId: string) => {
    const updatedBook: VirtualBook = {
      ...book,
      comments: (book.comments || []).map(comment =>
        comment.id === commentId ? { ...comment, isAIApproved: true } : comment
      ),
      updatedAt: new Date().toISOString()
    };
    await onUpdateVirtualBook(updatedBook);
  };

  const handleDeleteBookComment = async (book: VirtualBook, commentId: string) => {
    const updatedBook: VirtualBook = {
      ...book,
      comments: (book.comments || []).filter(comment => comment.id !== commentId),
      updatedAt: new Date().toISOString()
    };
    await onUpdateVirtualBook(updatedBook);
  };

  const handleApproveChapterComment = async (book: VirtualBook, chapterId: string, commentId: string) => {
    const updatedBook: VirtualBook = {
      ...book,
      chapters: book.chapters.map(chapter =>
        chapter.id === chapterId
          ? {
              ...chapter,
              comments: (chapter.comments || []).map(comment =>
                comment.id === commentId ? { ...comment, isAIApproved: true } : comment
              )
            }
          : chapter
      ),
      updatedAt: new Date().toISOString()
    };
    await onUpdateVirtualBook(updatedBook);
  };

  const handleDeleteChapterComment = async (book: VirtualBook, chapterId: string, commentId: string) => {
    const updatedBook: VirtualBook = {
      ...book,
      chapters: book.chapters.map(chapter =>
        chapter.id === chapterId
          ? {
              ...chapter,
              comments: (chapter.comments || []).filter(comment => comment.id !== commentId)
            }
          : chapter
      ),
      updatedAt: new Date().toISOString()
    };
    await onUpdateVirtualBook(updatedBook);
  };

  const handleApproveChapter = async (book: VirtualBook, chapterId: string) => {
    const updatedBook: VirtualBook = {
      ...book,
      chapters: book.chapters.map(chapter =>
        chapter.id === chapterId
          ? {
              ...chapter,
              isDraft: false
            }
          : chapter
      ),
      isPublished: true,
      status: 'published',
      publishedAt: book.publishedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    await onUpdateVirtualBook(updatedBook);
  };

  const handleRejectChapter = async (book: VirtualBook, chapterId: string) => {
    const updatedBook: VirtualBook = {
      ...book,
      chapters: book.chapters.map(chapter =>
        chapter.id === chapterId
          ? {
              ...chapter,
              isDraft: true
            }
          : chapter
      ),
      updatedAt: new Date().toISOString()
    };
    await onUpdateVirtualBook(updatedBook);
  };

  const handleDeleteChapter = async (book: VirtualBook, chapterId: string) => {
    const updatedBook: VirtualBook = {
      ...book,
      chapters: book.chapters.filter(chapter => chapter.id !== chapterId),
      updatedAt: new Date().toISOString()
    };
    await onUpdateVirtualBook(updatedBook);
  };

  const handleSendAdminDm = async () => {
    if (!selectedAdminDmStudentId || !adminDmText.trim() || isSendingAdminDm) return;
    setIsSendingAdminDm(true);
    try {
      await onSendAdminMessage(selectedAdminDmStudentId, adminDmText.trim());
      setAdminDmText('');
      alert('Yönetici mesajı öğrenciye gönderildi.');
    } finally {
      setIsSendingAdminDm(false);
    }
  };

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.25em] text-emerald-600">Yönetim</p>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">Denetim Merkezi</h2>
          <p className="text-slate-500 font-bold text-sm">
            İçerik, şikayetler, DM güvenliği, kitaplar ve AI moderasyon operasyonları
          </p>
        </div>
        <button
          onClick={onBack}
          className="px-6 py-3 bg-slate-100 text-slate-600 rounded-2xl font-black uppercase tracking-widest text-[10px]"
        >
          Geri Dön
        </button>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="rounded-[28px] bg-white border border-slate-100 p-5 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Toplam Şikayet</p>
          <p className="text-3xl font-black text-slate-900 mt-2">{reports.length}</p>
          <p className="text-xs text-slate-500 mt-2">{pendingReports.length} bekleyen kayıt</p>
        </div>
        <div className="rounded-[28px] bg-white border border-slate-100 p-5 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Riskli İçerik</p>
          <p className="text-3xl font-black text-rose-600 mt-2">{highRiskReports.length}</p>
          <p className="text-xs text-slate-500 mt-2">AI yüksek/kritik işaretli</p>
        </div>
        <div className="rounded-[28px] bg-white border border-slate-100 p-5 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">AI Reddetti</p>
          <p className="text-3xl font-black text-amber-600 mt-2">{rejectedPosts.length}</p>
          <p className="text-xs text-slate-500 mt-2">Gönderi inceleme havuzu</p>
        </div>
        <div className="rounded-[28px] bg-white border border-slate-100 p-5 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">DM Uyarısı</p>
          <p className="text-3xl font-black text-blue-600 mt-2">{reportedMessages.length}</p>
          <p className="text-xs text-slate-500 mt-2">Raporlu mesaj / konuşma</p>
        </div>
        <div className="rounded-[28px] bg-white border border-slate-100 p-5 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">24 Saat Aktivite</p>
          <p className="text-3xl font-black text-purple-600 mt-2">
            {recentReports.length + recentPosts.length + recentMessages.length}
          </p>
          <p className="text-xs text-slate-500 mt-2">Gönderi, DM ve şikayet hareketi</p>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`shrink-0 px-4 py-3 rounded-2xl text-sm font-black transition-all ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white shadow-lg'
                : 'bg-white text-slate-600 border border-slate-100'
            }`}
          >
            <span className="mr-2">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 space-y-6">
            <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h3 className="text-lg font-black text-slate-900">Öncelikli Şikayetler</h3>
                  <p className="text-sm text-slate-500">Risk seviyesi yüksek ya da beklemede olan kayıtlar</p>
                </div>
              </div>
              <div className="space-y-4">
                {reports.slice(0, 6).map(report => {
                  const reporter = getStudent(report.reporterId);
                  return (
                    <div key={report.id} className="rounded-[24px] border border-slate-100 bg-slate-50 p-4">
                      <div className="flex flex-wrap items-center gap-2 mb-3">
                        <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${statusColors[report.status] || 'bg-slate-100 text-slate-700'}`}>
                          {report.status}
                        </span>
                        <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-slate-900 text-white">
                          {targetTypeLabels[report.targetType] || report.targetType}
                        </span>
                        {report.aiAnalysis && (
                          <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${riskColors[report.aiAnalysis.riskLevel] || 'bg-slate-100 text-slate-700'}`}>
                            {report.aiAnalysis.riskLevel}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-slate-900">
                        {report.description || report.targetSnapshot?.text || 'Açıklama yok'}
                      </p>
                      <p className="text-xs text-slate-500 mt-2">
                        Bildiren: {reporter?.name || report.reporterId} • {formatDate(report.createdAt)}
                      </p>
                    </div>
                  );
                })}
                {reports.length === 0 && (
                  <div className="p-10 text-center rounded-[28px] border-2 border-dashed border-slate-200 text-slate-400 font-bold text-sm">
                    Henüz şikayet kaydı yok.
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h3 className="text-lg font-black text-slate-900">Hızlı Aksiyonlar</h3>
                  <p className="text-sm text-slate-500">Tek dokunuşla toplu moderasyon adımları</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button
                  onClick={() => runBulkAnalysis(reports.filter(report => report.targetType === 'dm_message' || report.targetType === 'dm_conversation'))}
                  className="rounded-[24px] bg-blue-50 border border-blue-100 p-5 text-left"
                >
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-500">DM Güvenliği</p>
                  <p className="text-lg font-black text-blue-800 mt-2">Son DM şikayetlerini analiz et</p>
                  <p className="text-xs text-blue-600 mt-2">Hakaret, tehdit, zorbalık, taciz, spam ve uygunsuz dil taraması</p>
                </button>
                <button
                  onClick={() => runBulkAnalysis(reports.filter(report => report.targetType.includes('virtual_book')))}
                  className="rounded-[24px] bg-purple-50 border border-purple-100 p-5 text-left"
                >
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-purple-500">Kitap Tarama</p>
                  <p className="text-lg font-black text-purple-800 mt-2">Şüpheli sanal kitapları tara</p>
                  <p className="text-xs text-purple-600 mt-2">Kitap açıklamaları, bölümler ve yorumları AI ile önceliklendir</p>
                </button>
                <button
                  onClick={() => runBulkAnalysis(reports.filter(report => report.targetType === 'post' || report.targetType === 'post_comment'))}
                  className="rounded-[24px] bg-amber-50 border border-amber-100 p-5 text-left"
                >
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-500">Gönderi Taraması</p>
                  <p className="text-lg font-black text-amber-800 mt-2">Bugünkü gönderi şikayetlerini tara</p>
                  <p className="text-xs text-amber-600 mt-2">İnceleme sırasını risk odaklı yeniden düzenle</p>
                </button>
                <button
                  onClick={() => setActiveTab('reports')}
                  className="rounded-[24px] bg-rose-50 border border-rose-100 p-5 text-left"
                >
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-rose-500">Önceliklendirme</p>
                  <p className="text-lg font-black text-rose-800 mt-2">En riskli içerikleri aç</p>
                  <p className="text-xs text-rose-600 mt-2">Kritik ve yüksek riskli dosyaları inceleme paneline getir</p>
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
              <h3 className="text-lg font-black text-slate-900 mb-5">AI Özetleri</h3>
              <div className="space-y-4">
                <div className="rounded-[24px] bg-rose-50 border border-rose-100 p-4">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-rose-500">Kritik Alan</p>
                  <p className="text-2xl font-black text-rose-700 mt-2">{highRiskReports.length}</p>
                  <p className="text-xs text-rose-600 mt-2">Acil manuel inceleme önerilen kayıt sayısı</p>
                </div>
                <div className="rounded-[24px] bg-blue-50 border border-blue-100 p-4">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-500">DM İzleme</p>
                  <p className="text-2xl font-black text-blue-700 mt-2">{reportedMessages.length}</p>
                  <p className="text-xs text-blue-600 mt-2">Şikayet/işaret almış mesaj</p>
                </div>
                <div className="rounded-[24px] bg-emerald-50 border border-emerald-100 p-4">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-500">Onaylı Gönderi</p>
                  <p className="text-2xl font-black text-emerald-700 mt-2">{approvedPosts.length}</p>
                  <p className="text-xs text-emerald-600 mt-2">Toplulukta görünür aktif içerik</p>
                </div>
              </div>
            </div>

            <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
              <h3 className="text-lg font-black text-slate-900 mb-4">Son 24 Saat</h3>
              <div className="space-y-3">
                <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-600">Yeni şikayet</span>
                  <span className="text-xl font-black text-slate-900">{recentReports.length}</span>
                </div>
                <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-600">Yeni gönderi</span>
                  <span className="text-xl font-black text-slate-900">{recentPosts.length}</span>
                </div>
                <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-600">DM hareketi</span>
                  <span className="text-xl font-black text-slate-900">{recentMessages.length}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="grid grid-cols-1 xl:grid-cols-[420px_minmax(0,1fr)] gap-6">
          <div className="rounded-[32px] bg-white border border-slate-100 p-5 shadow-sm max-h-[820px] overflow-y-auto">
            <div className="space-y-4 mb-5">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-black text-slate-900">Şikayet Kuyruğu</h3>
                <span className="text-xs font-bold text-slate-400">{filteredReports.length} kayıt</span>
              </div>

              <input
                value={reportSearch}
                onChange={event => setReportSearch(event.target.value)}
                placeholder="Şikayet, kullanıcı veya içerik ara..."
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none"
              />

              <div className="grid grid-cols-1 gap-3">
                <select
                  value={reportTypeFilter}
                  onChange={event => setReportTypeFilter(event.target.value as typeof reportTypeFilter)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none"
                >
                  <option value="all">Tüm içerik türleri</option>
                  {Object.entries(targetTypeLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>

                <select
                  value={reportStatusFilter}
                  onChange={event => setReportStatusFilter(event.target.value as typeof reportStatusFilter)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none"
                >
                  <option value="all">Tüm durumlar</option>
                  <option value="pending">Bekliyor</option>
                  <option value="under_review">İnceleniyor</option>
                  <option value="resolved">Çözüldü</option>
                  <option value="dismissed">Reddedildi</option>
                </select>

                <select
                  value={reportRiskFilter}
                  onChange={event => setReportRiskFilter(event.target.value as typeof reportRiskFilter)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none"
                >
                  <option value="all">Tüm AI risk seviyeleri</option>
                  <option value="low">Düşük</option>
                  <option value="medium">Orta</option>
                  <option value="high">Yüksek</option>
                  <option value="critical">Kritik</option>
                </select>
              </div>
            </div>

            <div className="space-y-3">
              {filteredReports.map(report => (
                <button
                  key={report.id}
                  onClick={() => setSelectedReportId(report.id)}
                  className={`w-full text-left rounded-[24px] border p-4 transition-all ${
                    selectedReportId === report.id
                      ? 'border-slate-900 bg-slate-900 text-white shadow-lg'
                      : 'border-slate-100 bg-slate-50 text-slate-900'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                      selectedReportId === report.id
                        ? 'bg-white/20 text-white'
                        : statusColors[report.status] || 'bg-slate-100 text-slate-700'
                    }`}>
                      {report.status}
                    </span>
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                      selectedReportId === report.id ? 'bg-white/20 text-white' : 'bg-slate-900 text-white'
                    }`}>
                      {targetTypeLabels[report.targetType] || report.targetType}
                    </span>
                  </div>
                  <p className="text-sm font-bold line-clamp-2">
                    {report.description || report.targetSnapshot?.text || 'Önizleme yok'}
                  </p>
                  <p className={`text-[11px] mt-2 ${selectedReportId === report.id ? 'text-white/70' : 'text-slate-500'}`}>
                    {reasonLabels[report.reason] || report.reason} • {formatDate(report.createdAt)}
                  </p>
                </button>
              ))}
              {filteredReports.length === 0 && (
                <div className="p-10 text-center rounded-[24px] border-2 border-dashed border-slate-200 text-slate-400 font-bold text-sm">
                  Filtrelerle eşleşen şikayet bulunamadı.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
            {!selectedReport ? (
              <div className="h-full min-h-[360px] flex items-center justify-center text-slate-400 font-bold">
                İncelemek için bir şikayet seçin.
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${statusColors[selectedReport.status] || 'bg-slate-100 text-slate-700'}`}>
                        {selectedReport.status}
                      </span>
                      <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-slate-900 text-white">
                        {targetTypeLabels[selectedReport.targetType] || selectedReport.targetType}
                      </span>
                      <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-slate-100 text-slate-700">
                        {reasonLabels[selectedReport.reason] || selectedReport.reason}
                      </span>
                      {selectedReport.aiAnalysis && (
                        <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${riskColors[selectedReport.aiAnalysis.riskLevel] || 'bg-slate-100 text-slate-700'}`}>
                          {selectedReport.aiAnalysis.riskLevel}
                        </span>
                      )}
                    </div>
                    <h3 className="text-2xl font-black text-slate-900">Şikayet Detayı</h3>
                    <p className="text-sm text-slate-500 mt-2">
                      Bildiren: {getStudent(selectedReport.reporterId)?.name || selectedReport.reporterId} • {formatDate(selectedReport.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleAnalyzeReport(selectedReport)}
                      disabled={isAnalyzing === selectedReport.id}
                      className="px-4 py-3 rounded-2xl bg-violet-600 text-white text-xs font-black uppercase tracking-widest disabled:opacity-60"
                    >
                      {isAnalyzing === selectedReport.id ? 'Analiz Ediliyor...' : "AI'ye Analiz Ettir"}
                    </button>
                    <button
                      onClick={() => updateReportStatus(selectedReport, 'under_review')}
                      className="px-4 py-3 rounded-2xl bg-blue-100 text-blue-700 text-xs font-black uppercase tracking-widest"
                    >
                      İncelemeye Al
                    </button>
                    <button
                      onClick={() => updateReportStatus(selectedReport, 'resolved', 'approved')}
                      className="px-4 py-3 rounded-2xl bg-emerald-100 text-emerald-700 text-xs font-black uppercase tracking-widest"
                    >
                      Çözüldü
                    </button>
                    <button
                      onClick={() => updateReportStatus(selectedReport, 'dismissed', 'dismissed')}
                      className="px-4 py-3 rounded-2xl bg-slate-100 text-slate-700 text-xs font-black uppercase tracking-widest"
                    >
                      Reddet
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                  <div className="rounded-[28px] bg-slate-50 border border-slate-100 p-5">
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Açıklama</p>
                    <p className="text-sm text-slate-700 mt-3 leading-relaxed">
                      {selectedReport.description || 'Kullanıcı ek açıklama bırakmadı.'}
                    </p>
                  </div>
                  <div className="rounded-[28px] bg-slate-50 border border-slate-100 p-5">
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Hedef Bilgisi</p>
                    <div className="space-y-2 mt-3 text-sm text-slate-700">
                      <p><span className="font-black">Hedef ID:</span> {selectedReport.targetId}</p>
                      <p><span className="font-black">Hedef Tür:</span> {targetTypeLabels[selectedReport.targetType] || selectedReport.targetType}</p>
                      <p><span className="font-black">Şikayet Edilen:</span> {getStudent(selectedReport.reportedUserId)?.name || selectedReport.reportedUserId || '—'}</p>
                      <p><span className="font-black">Güncelleme:</span> {formatDate(selectedReport.updatedAt)}</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-[28px] bg-slate-50 border border-slate-100 p-5">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">İçerik Önizlemesi</p>
                  <div className="mt-4 space-y-3">
                    {selectedReport.targetSnapshot?.text && (
                      <div className="rounded-2xl bg-white border border-slate-200 p-4 text-sm text-slate-700">
                        {selectedReport.targetSnapshot.text}
                      </div>
                    )}
                    {selectedReport.targetSnapshot?.content && selectedReport.targetSnapshot.content !== selectedReport.targetSnapshot.text && (
                      <div className="rounded-2xl bg-white border border-slate-200 p-4 text-sm text-slate-700 whitespace-pre-wrap">
                        {selectedReport.targetSnapshot.content}
                      </div>
                    )}
                    {Array.isArray(selectedReport.targetSnapshot?.conversation) && (
                      <div className="space-y-2">
                        {selectedReport.targetSnapshot?.conversation?.slice(0, 8).map((message, index) => (
                          <div key={`${message.id}-${index}`} className="rounded-2xl bg-white border border-slate-200 p-4 text-sm text-slate-700">
                            <p className="font-black text-xs text-slate-500 mb-2">
                              {getStudent(message.senderId)?.name || message.senderId} → {getStudent(message.receiverId)?.name || message.receiverId}
                            </p>
                            <p>{message.text}</p>
                          </div>
                        ))}
                      </div>
                    )}
                    {!selectedReport.targetSnapshot?.text &&
                      !selectedReport.targetSnapshot?.content &&
                      !Array.isArray(selectedReport.targetSnapshot?.conversation) && (
                        <p className="text-sm text-slate-400">Kayıtlı önizleme bulunmuyor.</p>
                      )}
                  </div>
                </div>

                <div className="rounded-[28px] bg-slate-900 text-white p-5">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/50">AI Merkezi</p>
                  {selectedReport.aiAnalysis ? (
                    <div className="mt-4 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-3 py-1 rounded-full bg-white/10 text-[10px] font-black uppercase">
                          Risk: {selectedReport.aiAnalysis.riskLevel}
                        </span>
                        <span className="px-3 py-1 rounded-full bg-white/10 text-[10px] font-black uppercase">
                          Öneri: {selectedReport.aiAnalysis.suggestedAction}
                        </span>
                        <span className="px-3 py-1 rounded-full bg-white/10 text-[10px] font-black uppercase">
                          Güven: %{Math.round((selectedReport.aiAnalysis.confidence || 0) * 100)}
                        </span>
                      </div>
                      <p className="text-sm font-bold">{selectedReport.aiAnalysis.summary}</p>
                      <p className="text-sm text-white/75 leading-relaxed">{selectedReport.aiAnalysis.reasoning}</p>
                      <div className="flex flex-wrap gap-2">
                        {selectedReport.aiAnalysis.categories.map(category => (
                          <span key={category} className="px-3 py-1 rounded-full bg-white/10 text-[10px] font-black uppercase">
                            {category}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-white/65 mt-3">Henüz AI analizi yapılmadı. “AI'ye Analiz Ettir” ile değerlendirme başlatın.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'posts' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
            <h3 className="text-lg font-black text-rose-600 mb-5">AI Reddedilen / Riskli Gönderiler</h3>
            <div className="space-y-4">
              {rejectedPosts.map(post => {
                const author = getStudent(post.authorId);
                const relatedReports = reports.filter(report => report.targetId === post.id || report.targetSnapshot?.metadata?.postId === post.id);

                return (
                  <div key={post.id} className="rounded-[28px] border border-rose-100 bg-rose-50 p-5">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-xl shadow-sm">{author?.avatar || '👤'}</div>
                      <div>
                        <p className="font-black text-slate-900">{author?.name || 'Bilinmeyen Kullanıcı'}</p>
                        <p className="text-[11px] text-slate-500">{formatDate(post.timestamp)}</p>
                      </div>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">{post.content}</p>
                    {relatedReports.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-4">
                        {relatedReports.map(report => (
                          <span key={report.id} className="px-3 py-1 rounded-full bg-white border border-rose-200 text-[10px] font-black uppercase text-rose-700">
                            {reasonLabels[report.reason] || report.reason}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2 mt-4">
                      <button
                        onClick={() => handleApprovePost(post)}
                        className="flex-1 bg-emerald-500 text-white py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest"
                      >
                        Onayla
                      </button>
                      <button
                        onClick={() => handleDeletePost(post)}
                        className="flex-1 bg-rose-100 text-rose-600 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest"
                      >
                        Kaldır
                      </button>
                    </div>
                  </div>
                );
              })}
              {rejectedPosts.length === 0 && (
                <div className="p-10 text-center rounded-[28px] border-2 border-dashed border-slate-200 text-slate-400 font-bold text-sm">
                  İncelenecek riskli gönderi yok.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
            <h3 className="text-lg font-black text-slate-900 mb-5">Tüm Gönderiler</h3>
            <div className="space-y-4 max-h-[720px] overflow-y-auto pr-2">
              {posts.map(post => {
                const author = getStudent(post.authorId);
                const relatedReports = reports.filter(report => report.targetId === post.id || report.targetSnapshot?.metadata?.postId === post.id);

                return (
                  <div key={post.id} className="rounded-[28px] border border-slate-100 bg-slate-50 p-5">
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${post.isAIApproved ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                        {post.isAIApproved ? 'onaylı' : 'inceleme'}
                      </span>
                      <span className="text-xs text-slate-500">{author?.name || 'Bilinmeyen Kullanıcı'}</span>
                      {relatedReports.length > 0 && (
                        <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-rose-100 text-rose-700">
                          {relatedReports.length} şikayet
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-700 line-clamp-4">{post.content}</p>
                    <p className="text-xs text-slate-500 mt-3">{post.comments.length} yorum</p>
                    <div className="flex gap-2 mt-4">
                      {post.isAIApproved !== true && (
                        <button
                          onClick={() => handleApprovePost(post)}
                          className="flex-1 bg-emerald-100 text-emerald-700 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest"
                        >
                          Onayla
                        </button>
                      )}
                      <button
                        onClick={() => handleDeletePost(post)}
                        className="flex-1 bg-rose-100 text-rose-600 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest"
                      >
                        Kaldır
                      </button>
                    </div>
                  </div>
                );
              })}
              {posts.length === 0 && (
                <div className="p-10 text-center rounded-[28px] border-2 border-dashed border-slate-200 text-slate-400 font-bold text-sm">
                  Henüz gönderi yok.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'virtual-books' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Fiziksel Kitaplar</p>
              <p className="text-3xl font-black text-slate-900 mt-2">—</p>
              <p className="text-xs text-slate-500 mt-2">Bu modülde fiziksel kitap moderasyonu henüz içerik raporu üretmiyor</p>
            </div>
            <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Sanal Kitaplar</p>
              <p className="text-3xl font-black text-purple-600 mt-2">{virtualBooks.length}</p>
              <p className="text-xs text-slate-500 mt-2">{publishedVirtualBooks.length} yayında kitap</p>
            </div>
            <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Şüpheli İçerik</p>
              <p className="text-3xl font-black text-rose-600 mt-2">{suspiciousBooks.length}</p>
              <p className="text-xs text-slate-500 mt-2">Şikayet veya yüksek riskle eşleşen kitap</p>
            </div>
          </div>

          <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-black text-slate-900">Admin Onay Kataloğu</h3>
                <p className="text-sm text-slate-500">Onay bekleyen içerikler ayrı kataloglarda listelenir</p>
              </div>
              <span className="px-4 py-2 rounded-2xl bg-amber-100 text-amber-700 text-xs font-black uppercase tracking-widest">
                {pendingVirtualBooks.length + pendingVirtualBookChapters.length + pendingBookComments.length + pendingChapterComments.length} bekleyen
              </span>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              <div className="rounded-[24px] border border-amber-100 bg-amber-50 p-5">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-sm font-black text-amber-900">Onay Bekleyen Kitaplar</h4>
                  <span className="text-xs font-black text-amber-700">{pendingVirtualBooks.length}</span>
                </div>
                <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                  {pendingVirtualBooks.map(book => (
                    <div key={book.id} className="rounded-2xl bg-white border border-amber-100 p-4">
                      <p className="text-sm font-black text-slate-900">{book.title}</p>
                      <p className="text-xs text-slate-500 mt-1">{getStudent(book.authorId)?.name || 'Bilinmeyen Kullanıcı'}</p>
                      <p className="text-xs text-slate-600 mt-2 line-clamp-2">{book.description || 'Açıklama yok.'}</p>
                      <div className="flex gap-2 mt-3">
                        <button
                          type="button"
                          onClick={() => handleApproveVirtualBook(book)}
                          className="flex-1 px-3 py-2 rounded-xl bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase tracking-widest"
                        >
                          Onayla
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteVirtualBook(book.id)}
                          className="flex-1 px-3 py-2 rounded-xl bg-rose-100 text-rose-700 text-[10px] font-black uppercase tracking-widest"
                        >
                          Sil
                        </button>
                      </div>
                    </div>
                  ))}
                  {pendingVirtualBooks.length === 0 && (
                    <div className="rounded-2xl border-2 border-dashed border-amber-200 p-6 text-center text-sm font-bold text-amber-700/70">
                      Onay bekleyen kitap yok.
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-[24px] border border-blue-100 bg-blue-50 p-5">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-sm font-black text-blue-900">Onay Bekleyen Bölümler</h4>
                  <span className="text-xs font-black text-blue-700">{pendingVirtualBookChapters.length}</span>
                </div>
                <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                  {pendingVirtualBookChapters.map(({ book, chapter }) => (
                    <div key={`${book.id}-${chapter.id}`} className="rounded-2xl bg-white border border-blue-100 p-4">
                      <p className="text-sm font-black text-slate-900">{chapter.title}</p>
                      <p className="text-xs text-slate-500 mt-1">{book.title}</p>
                      <p className="text-xs text-slate-600 mt-2 line-clamp-3">{chapter.content}</p>
                      <div className="flex gap-2 mt-3">
                        <button
                          type="button"
                          onClick={() => handleApproveChapter(book, chapter.id)}
                          className="flex-1 px-3 py-2 rounded-xl bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase tracking-widest"
                        >
                          Onayla
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteChapter(book, chapter.id)}
                          className="flex-1 px-3 py-2 rounded-xl bg-rose-100 text-rose-700 text-[10px] font-black uppercase tracking-widest"
                        >
                          Sil
                        </button>
                      </div>
                    </div>
                  ))}
                  {pendingVirtualBookChapters.length === 0 && (
                    <div className="rounded-2xl border-2 border-dashed border-blue-200 p-6 text-center text-sm font-bold text-blue-700/70">
                      Onay bekleyen bölüm yok.
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-[24px] border border-emerald-100 bg-emerald-50 p-5">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-sm font-black text-emerald-900">Onay Bekleyen Kitap Yorumları</h4>
                  <span className="text-xs font-black text-emerald-700">{pendingBookComments.length}</span>
                </div>
                <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                  {pendingBookComments.map(({ book, comment }) => (
                    <div key={`${book.id}-${comment.id}`} className="rounded-2xl bg-white border border-emerald-100 p-4">
                      <p className="text-xs font-black text-slate-500">{book.title}</p>
                      <p className="text-sm text-slate-800 mt-2 whitespace-pre-wrap">{comment.text}</p>
                      <div className="flex gap-2 mt-3">
                        <button
                          type="button"
                          onClick={() => handleApproveBookComment(book, comment.id)}
                          className="flex-1 px-3 py-2 rounded-xl bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase tracking-widest"
                        >
                          Onayla
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBookComment(book, comment.id)}
                          className="flex-1 px-3 py-2 rounded-xl bg-rose-100 text-rose-700 text-[10px] font-black uppercase tracking-widest"
                        >
                          Sil
                        </button>
                      </div>
                    </div>
                  ))}
                  {pendingBookComments.length === 0 && (
                    <div className="rounded-2xl border-2 border-dashed border-emerald-200 p-6 text-center text-sm font-bold text-emerald-700/70">
                      Onay bekleyen kitap yorumu yok.
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-[24px] border border-violet-100 bg-violet-50 p-5">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-sm font-black text-violet-900">Onay Bekleyen Bölüm Yorumları</h4>
                  <span className="text-xs font-black text-violet-700">{pendingChapterComments.length}</span>
                </div>
                <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                  {pendingChapterComments.map(({ book, chapter, comment }) => (
                    <div key={`${book.id}-${chapter.id}-${comment.id}`} className="rounded-2xl bg-white border border-violet-100 p-4">
                      <p className="text-xs font-black text-slate-500">{book.title} / {chapter.title}</p>
                      <p className="text-sm text-slate-800 mt-2 whitespace-pre-wrap">{comment.text}</p>
                      <div className="flex gap-2 mt-3">
                        <button
                          type="button"
                          onClick={() => handleApproveChapterComment(book, chapter.id, comment.id)}
                          className="flex-1 px-3 py-2 rounded-xl bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase tracking-widest"
                        >
                          Onayla
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteChapterComment(book, chapter.id, comment.id)}
                          className="flex-1 px-3 py-2 rounded-xl bg-rose-100 text-rose-700 text-[10px] font-black uppercase tracking-widest"
                        >
                          Sil
                        </button>
                      </div>
                    </div>
                  ))}
                  {pendingChapterComments.length === 0 && (
                    <div className="rounded-2xl border-2 border-dashed border-violet-200 p-6 text-center text-sm font-bold text-violet-700/70">
                      Onay bekleyen bölüm yorumu yok.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-black text-slate-900">Sanal Kitap Moderasyonu</h3>
                <p className="text-sm text-slate-500">Kitap adı, açıklama, tür, etiket, bölüm ve yorum takibi</p>
              </div>
              <span className="px-4 py-2 rounded-2xl bg-purple-100 text-purple-700 text-xs font-black uppercase tracking-widest">
                {virtualBooks.length} kitap
              </span>
            </div>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {virtualBooks.map(book => {
                const author = getStudent(book.authorId);
                const bookReports = reports.filter(
                  report =>
                    report.targetId === book.id ||
                    report.targetSnapshot?.metadata?.bookId === book.id ||
                    report.targetSnapshot?.metadata?.virtualBookId === book.id
                );
                const chapterCommentsCount = book.chapters.reduce((sum, chapter) => sum + (chapter.comments?.length || 0), 0);
                const bookCommentsExpanded = !!expandedBookSections[book.id]?.comments;
                const bookChaptersExpanded = !!expandedBookSections[book.id]?.chapters;

                return (
                  <div key={book.id} className="rounded-[28px] border border-slate-100 bg-slate-50 p-5">
                    <div className="flex gap-4">
                      <div className="w-20 h-28 rounded-[20px] overflow-hidden bg-gradient-to-br from-purple-500 to-pink-500 text-white flex items-center justify-center text-3xl shrink-0">
                        {book.coverImage ? (
                          <img src={book.coverImage} alt={book.title} className="w-full h-full object-cover" />
                        ) : (
                          book.coverEmoji || '📖'
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${book.status === 'published' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                            {book.status}
                          </span>
                          <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-slate-900 text-white">
                            {(book.genre || 'genel').toLowerCase()}
                          </span>
                          {bookReports.length > 0 && (
                            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-rose-100 text-rose-700">
                              {bookReports.length} şikayet
                            </span>
                          )}
                        </div>
                        <h4 className="text-lg font-black text-slate-900 mt-3 line-clamp-2">{book.title}</h4>
                        <p className="text-sm text-slate-500 mt-1">Yazar: {author?.name || 'Bilinmeyen Kullanıcı'}</p>
                        <p className="text-sm text-slate-600 mt-3 line-clamp-3">{book.description || 'Açıklama bulunmuyor.'}</p>
                        {(book.tags || []).length > 0 && (
                          <div className="flex flex-wrap gap-2 mt-3">
                            {book.tags?.slice(0, 5).map(tag => (
                              <span key={tag} className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[10px] font-black uppercase text-slate-600">
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2 mt-4">
                          <button
                            type="button"
                            onClick={() => handleApproveVirtualBook(book)}
                            className="px-3 py-2 rounded-xl bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase tracking-widest"
                          >
                            Manuel Onay
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteVirtualBook(book.id)}
                            className="px-3 py-2 rounded-xl bg-rose-100 text-rose-700 text-[10px] font-black uppercase tracking-widest"
                          >
                            Sil
                          </button>
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-5 gap-3 mt-5">
                      <button
                        type="button"
                        onClick={() => toggleBookSection(book.id, 'chapters')}
                        className="rounded-2xl bg-white border border-slate-200 p-3 text-center transition hover:border-purple-300 hover:bg-purple-50"
                      >
                        <p className="text-lg font-black text-slate-900">{book.chapters.length}</p>
                        <p className="text-[10px] text-slate-400 font-black uppercase">Bölüm</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleBookSection(book.id, 'comments')}
                        className="rounded-2xl bg-white border border-slate-200 p-3 text-center transition hover:border-purple-300 hover:bg-purple-50"
                      >
                        <p className="text-lg font-black text-slate-900">{book.comments?.length || 0}</p>
                        <p className="text-[10px] text-slate-400 font-black uppercase">Yorum</p>
                      </button>
                      <div className="rounded-2xl bg-white border border-slate-200 p-3 text-center">
                        <p className="text-lg font-black text-slate-900">{chapterCommentsCount}</p>
                        <p className="text-[10px] text-slate-400 font-black uppercase">Bölüm Y.</p>
                      </div>
                      <div className="rounded-2xl bg-white border border-slate-200 p-3 text-center">
                        <p className="text-lg font-black text-slate-900">{book.views || 0}</p>
                        <p className="text-[10px] text-slate-400 font-black uppercase">Görüntüleme</p>
                      </div>
                      <div className="rounded-2xl bg-white border border-slate-200 p-3 text-center">
                        <p className="text-lg font-black text-slate-900">{book.likes.length}</p>
                        <p className="text-[10px] text-slate-400 font-black uppercase">Beğeni</p>
                      </div>
                    </div>

                    {(bookCommentsExpanded || bookChaptersExpanded) && (
                      <div className="mt-5 space-y-4">
                        {bookCommentsExpanded && (
                          <div className="rounded-[24px] border border-slate-200 bg-white p-4">
                            <div className="flex items-center justify-between mb-3">
                              <h5 className="text-sm font-black text-slate-900">Kitap Yorumları</h5>
                              <span className="text-xs text-slate-400 font-bold">{book.comments?.length || 0} yorum</span>
                            </div>
                            <div className="space-y-3">
                              {(book.comments || []).map((comment: Comment) => {
                                const commentAuthor = getStudent(comment.authorId);
                                return (
                                  <div key={comment.id} className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                                    <div className="flex items-start justify-between gap-3">
                                      <div>
                                        <p className="text-sm font-black text-slate-900">{commentAuthor?.name || comment.authorId}</p>
                                        <p className="text-xs text-slate-500 mt-1">{formatDate(comment.timestamp)}</p>
                                      </div>
                                      <div className="flex flex-wrap gap-2">
                                        {comment.isAIApproved !== true && (
                                          <button
                                            type="button"
                                            onClick={() => handleApproveBookComment(book, comment.id)}
                                            className="px-3 py-2 rounded-xl bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase tracking-widest"
                                          >
                                            Onayla
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteBookComment(book, comment.id)}
                                          className="px-3 py-2 rounded-xl bg-rose-100 text-rose-700 text-[10px] font-black uppercase tracking-widest"
                                        >
                                          Sil
                                        </button>
                                      </div>
                                    </div>
                                    <p className="text-sm text-slate-700 mt-3 whitespace-pre-wrap">{comment.text}</p>
                                  </div>
                                );
                              })}
                              {(book.comments || []).length === 0 && (
                                <div className="rounded-2xl border-2 border-dashed border-slate-200 p-6 text-center text-sm font-bold text-slate-400">
                                  Bu kitapta yorum yok.
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {bookChaptersExpanded && (
                          <div className="rounded-[24px] border border-slate-200 bg-white p-4">
                            <div className="flex items-center justify-between mb-3">
                              <h5 className="text-sm font-black text-slate-900">Bölümler ve Bölüm Yorumları</h5>
                              <span className="text-xs text-slate-400 font-bold">{book.chapters.length} bölüm</span>
                            </div>
                            <div className="space-y-4">
                              {book.chapters.map(chapter => (
                                <div key={chapter.id} className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                                  <div className="flex items-start justify-between gap-3">
                                    <div>
                                      <p className="text-sm font-black text-slate-900">{chapter.title}</p>
                                      <p className="text-xs text-slate-500 mt-1">
                                        {formatDate(chapter.createdAt)} • {(chapter.comments || []).length} yorum
                                      </p>
                                    </div>
                                    <div className="flex flex-wrap gap-2 justify-end">
                                      {chapter.isDraft && (
                                        <button
                                          type="button"
                                          onClick={() => handleApproveChapter(book, chapter.id)}
                                          className="px-3 py-2 rounded-xl bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase tracking-widest"
                                        >
                                          Onayla
                                        </button>
                                      )}
                                      {!chapter.isDraft && (
                                        <button
                                          type="button"
                                          onClick={() => handleRejectChapter(book, chapter.id)}
                                          className="px-3 py-2 rounded-xl bg-amber-100 text-amber-700 text-[10px] font-black uppercase tracking-widest"
                                        >
                                          Taslağa Al
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteChapter(book, chapter.id)}
                                        className="px-3 py-2 rounded-xl bg-rose-100 text-rose-700 text-[10px] font-black uppercase tracking-widest"
                                      >
                                        Bölümü Sil
                                      </button>
                                    </div>
                                  </div>
                                  <p className="text-sm text-slate-700 mt-3 whitespace-pre-wrap line-clamp-4">{chapter.content}</p>

                                  <div className="mt-4 space-y-3">
                                    {(chapter.comments || []).map((comment: Comment) => {
                                      const commentAuthor = getStudent(comment.authorId);
                                      return (
                                        <div key={comment.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                                          <div className="flex items-start justify-between gap-3">
                                            <div>
                                              <p className="text-sm font-black text-slate-900">{commentAuthor?.name || comment.authorId}</p>
                                              <p className="text-xs text-slate-500 mt-1">{formatDate(comment.timestamp)}</p>
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                              {comment.isAIApproved !== true && (
                                                <button
                                                  type="button"
                                                  onClick={() => handleApproveChapterComment(book, chapter.id, comment.id)}
                                                  className="px-3 py-2 rounded-xl bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase tracking-widest"
                                                >
                                                  Onayla
                                                </button>
                                              )}
                                              <button
                                                type="button"
                                                onClick={() => handleDeleteChapterComment(book, chapter.id, comment.id)}
                                                className="px-3 py-2 rounded-xl bg-rose-100 text-rose-700 text-[10px] font-black uppercase tracking-widest"
                                              >
                                                Yorumu Sil
                                              </button>
                                            </div>
                                          </div>
                                          <p className="text-sm text-slate-700 mt-3 whitespace-pre-wrap">{comment.text}</p>
                                        </div>
                                      );
                                    })}
                                    {(chapter.comments || []).length === 0 && (
                                      <div className="rounded-2xl border-2 border-dashed border-slate-200 p-4 text-center text-xs font-bold text-slate-400">
                                        Bu bölümde yorum yok.
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))}
                              {book.chapters.length === 0 && (
                                <div className="rounded-2xl border-2 border-dashed border-slate-200 p-6 text-center text-sm font-bold text-slate-400">
                                  Bu kitapta bölüm yok.
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {virtualBooks.length === 0 && (
                <div className="xl:col-span-2 p-10 text-center rounded-[28px] border-2 border-dashed border-slate-200 text-slate-400 font-bold text-sm">
                  Henüz sanal kitap kaydı yok.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'messages' && (
        <div className="space-y-6">
          <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
            <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-5">
              <div>
                <h3 className="text-lg font-black text-slate-900">Yönetici Olarak DM Gönder</h3>
                <p className="text-sm text-slate-500 mt-1">Öğrenci ara, seç ve yönetici hesabı adına doğrudan mesaj gönder.</p>
              </div>
              <span className="px-4 py-2 rounded-2xl bg-emerald-100 text-emerald-700 text-xs font-black uppercase tracking-widest">
                Yönetici DM
              </span>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-[320px_minmax(0,1fr)] gap-4 mt-6">
              <div className="space-y-4">
                <input
                  value={adminDmSearch}
                  onChange={event => setAdminDmSearch(event.target.value)}
                  placeholder="Öğrenci adı veya numarası ara..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none"
                />

                <div className="max-h-[320px] overflow-y-auto space-y-2 pr-1">
                  {adminDmSearchResults.map(student => (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => setSelectedAdminDmStudentId(student.id)}
                      className={`w-full text-left rounded-[22px] border p-4 transition-all ${
                        selectedAdminDmStudentId === student.id
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-100 bg-slate-50 text-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-11 h-11 rounded-full flex items-center justify-center text-xl ${
                          selectedAdminDmStudentId === student.id ? 'bg-white/15' : 'bg-white border border-slate-200'
                        }`}>
                          {student.avatar || '👤'}
                        </div>
                        <div className="min-w-0">
                          <p className="font-black truncate">{student.name}</p>
                          <p className={`text-xs truncate ${selectedAdminDmStudentId === student.id ? 'text-white/70' : 'text-slate-500'}`}>
                            {student.studentNumber}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))}
                  {adminDmSearchResults.length === 0 && (
                    <div className="rounded-[22px] border-2 border-dashed border-slate-200 p-6 text-center text-sm font-bold text-slate-400">
                      Aramaya uygun öğrenci bulunamadı.
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-[28px] border border-slate-100 bg-slate-50 p-5 space-y-4">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Seçilen Alıcı</p>
                  <p className="text-lg font-black text-slate-900 mt-2">
                    {getStudent(selectedAdminDmStudentId)?.name || 'Öğrenci seçilmedi'}
                  </p>
                  <p className="text-sm text-slate-500 mt-1">
                    {getStudent(selectedAdminDmStudentId)?.studentNumber || 'Soldaki listeden bir öğrenci seçin'}
                  </p>
                </div>

                <textarea
                  value={adminDmText}
                  onChange={event => setAdminDmText(event.target.value)}
                  placeholder="Yönetici mesajını yaz..."
                  className="w-full min-h-[180px] rounded-[24px] border border-slate-200 bg-white px-4 py-4 text-sm outline-none resize-none"
                />

                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-slate-500">
                    Bu mesaj öğrencinin DM kutusunda görünecek.
                  </p>
                  <button
                    type="button"
                    onClick={handleSendAdminDm}
                    disabled={!selectedAdminDmStudentId || !adminDmText.trim() || isSendingAdminDm}
                    className="px-5 py-3 rounded-2xl bg-emerald-600 text-white text-xs font-black uppercase tracking-widest disabled:opacity-50"
                  >
                    {isSendingAdminDm ? 'Gönderiliyor...' : 'DM Gönder'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-black text-slate-900">Raporlanan Mesajlar</h3>
                <p className="text-sm text-slate-500">DM akışından işaretlenmiş mesajlar ve konuşma kayıtları</p>
              </div>
              <span className="px-4 py-2 rounded-2xl bg-blue-100 text-blue-700 text-xs font-black uppercase tracking-widest">
                {reportedMessages.length} kayıt
              </span>
            </div>
            <div className="space-y-4">
              {reportedMessages.map(message => {
                const sender = getStudent(message.senderId);
                const receiver = getStudent(message.receiverId);
                return (
                  <div key={message.id} className="rounded-[28px] border border-blue-100 bg-blue-50 p-5">
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <span className="px-3 py-1 rounded-full bg-blue-600 text-white text-[10px] font-black uppercase">raporlu mesaj</span>
                      <span className="text-xs text-slate-500">
                        {sender?.name || message.senderId} → {receiver?.name || message.receiverId}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">{message.text}</p>
                    <div className="flex flex-wrap gap-2 mt-4">
                      {(message.reportIds || []).map(reportId => (
                        <span key={reportId} className="px-3 py-1 rounded-full bg-white border border-blue-200 text-[10px] font-black uppercase text-blue-700">
                          Şikayet #{reportId}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
              {reportedMessages.length === 0 && (
                <div className="p-10 text-center rounded-[28px] border-2 border-dashed border-slate-200 text-slate-400 font-bold text-sm">
                  Raporlanmış DM mesajı bulunmuyor.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
            <h3 className="text-lg font-black text-slate-900 mb-5">DM Şikayet Özeti</h3>
            <div className="space-y-4">
              {reports
                .filter(report => report.targetType === 'dm_message' || report.targetType === 'dm_conversation')
                .map(report => (
                  <div key={report.id} className="rounded-[24px] border border-slate-100 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${statusColors[report.status] || 'bg-slate-100 text-slate-700'}`}>
                        {report.status}
                      </span>
                      <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-slate-900 text-white">
                        {targetTypeLabels[report.targetType]}
                      </span>
                      {report.aiAnalysis && (
                        <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${riskColors[report.aiAnalysis.riskLevel] || 'bg-slate-100 text-slate-700'}`}>
                          {report.aiAnalysis.riskLevel}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-slate-900">{report.aiAnalysis?.summary || report.description || 'DM kaydı incelemeye alındı.'}</p>
                    <p className="text-xs text-slate-500 mt-2">
                      Şikayet eden: {getStudent(report.reporterId)?.name || report.reporterId}
                    </p>
                    {report.aiAnalysis?.suggestedAction && (
                      <p className="text-xs text-slate-500 mt-1">
                        Önerilen işlem: <span className="font-black">{report.aiAnalysis.suggestedAction}</span>
                      </p>
                    )}
                  </div>
                ))}
              {reports.filter(report => report.targetType === 'dm_message' || report.targetType === 'dm_conversation').length === 0 && (
                <div className="p-10 text-center rounded-[28px] border-2 border-dashed border-slate-200 text-slate-400 font-bold text-sm">
                  Henüz DM şikayeti yok.
                </div>
              )}
            </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'ai-center' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="rounded-[32px] bg-slate-900 text-white p-6 shadow-sm">
            <h3 className="text-lg font-black">AI Karar Merkezi</h3>
            <p className="text-sm text-white/65 mt-2">Son analizler ve önerilen aksiyonlar</p>
            <div className="space-y-4 mt-6">
              {reports.filter(report => report.aiAnalysis).map(report => (
                <div key={report.id} className="rounded-[24px] bg-white/5 border border-white/10 p-4">
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <span className="px-3 py-1 rounded-full bg-white/10 text-[10px] font-black uppercase">
                      {report.aiAnalysis?.riskLevel}
                    </span>
                    <span className="px-3 py-1 rounded-full bg-white/10 text-[10px] font-black uppercase">
                      {report.aiAnalysis?.suggestedAction}
                    </span>
                  </div>
                  <p className="text-sm font-bold">{report.aiAnalysis?.summary}</p>
                  <p className="text-xs text-white/60 mt-2">{formatDate(report.aiAnalysis?.analyzedAt)}</p>
                </div>
              ))}
              {reports.filter(report => report.aiAnalysis).length === 0 && (
                <div className="p-8 text-center rounded-[24px] border border-white/10 text-white/45 font-bold text-sm">
                  Analiz edilmiş şikayet yok.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm">
            <h3 className="text-lg font-black text-slate-900">Önerilen Aksiyonlar</h3>
            <p className="text-sm text-slate-500 mt-2">AI önerisine göre hızlı yönetici özeti</p>
            <div className="space-y-4 mt-6">
              {reports
                .filter(report => report.aiAnalysis)
                .slice(0, 8)
                .map(report => (
                  <div key={report.id} className="rounded-[24px] border border-slate-100 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${riskColors[report.aiAnalysis?.riskLevel || 'medium'] || 'bg-slate-100 text-slate-700'}`}>
                        {report.aiAnalysis?.riskLevel}
                      </span>
                      <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-slate-900 text-white">
                        {report.aiAnalysis?.suggestedAction}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">{report.aiAnalysis?.summary}</p>
                    <p className="text-xs text-slate-500 mt-2">{report.aiAnalysis?.reasoning}</p>
                  </div>
                ))}
              {reports.filter(report => report.aiAnalysis).length === 0 && (
                <div className="p-10 text-center rounded-[28px] border-2 border-dashed border-slate-200 text-slate-400 font-bold text-sm">
                  AI merkezinde gösterilecek veri yok.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm space-y-5">
            <div>
              <h3 className="text-lg font-black text-slate-900">Moderasyon Ayarları</h3>
              <p className="text-sm text-slate-500 mt-1">AI denetim davranışını yönetin</p>
            </div>

            <div className="space-y-4">
              {[
                {
                  key: 'autoModerationEnabled',
                  label: 'Otomatik denetim açık',
                  description: 'Yeni içerikler otomatik güvenlik kontrolünden geçsin'
                },
                {
                  key: 'analyzePosts',
                  label: 'Gönderiler AI ile analiz edilsin',
                  description: 'Gönderi ve gönderi yorumlarında risk taraması çalışsın'
                },
                {
                  key: 'analyzeVirtualBooks',
                  label: 'Sanal kitaplar AI ile analiz edilsin',
                  description: 'Kitap açıklaması, bölüm ve yorum taraması aktif olsun'
                },
                {
                  key: 'analyzeDMReports',
                  label: 'DM şikayetleri AI ile analiz edilsin',
                  description: 'DM mesajları ve konuşmalar analiz kuyruğuna alınsın'
                },
                {
                  key: 'adminNotifications',
                  label: 'Admin bildirimleri açık',
                  description: 'Yeni riskli olaylarda yönetici uyarısı üret'
                }
              ].map(item => (
                <label key={item.key} className="flex items-start justify-between gap-4 rounded-[24px] border border-slate-100 bg-slate-50 p-4 cursor-pointer">
                  <div>
                    <p className="text-sm font-black text-slate-900">{item.label}</p>
                    <p className="text-xs text-slate-500 mt-1">{item.description}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(localModerationSettings[item.key as keyof ModerationSettings])}
                    onChange={event =>
                      updateModerationSetting(
                        item.key as keyof ModerationSettings,
                        event.target.checked as ModerationSettings[keyof ModerationSettings]
                      )
                    }
                    disabled={isSavingModerationSettings}
                    className="mt-1 h-5 w-5 accent-blue-600 cursor-pointer disabled:opacity-50"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="rounded-[32px] bg-white border border-slate-100 p-6 shadow-sm space-y-5">
            <div>
              <h3 className="text-lg font-black text-slate-900">Eşik ve Aksiyon Politikası</h3>
              <p className="text-sm text-slate-500 mt-1">İşaretleme ve otomatik işlem davranışı</p>
            </div>

            <div className="rounded-[24px] border border-slate-100 bg-slate-50 p-4">
              {moderationSettingsStatus && (
                <div className={`mb-4 rounded-2xl px-4 py-3 text-xs font-bold ${moderationSettingsStatus.includes('kaydedildi') ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                  {moderationSettingsStatus}
                </div>
              )}
              <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">AI Eşik Seviyesi</label>
              <select
                value={localModerationSettings.threshold}
                onChange={event => updateModerationSetting('threshold', event.target.value as ModerationSettings['threshold'])}
                disabled={isSavingModerationSettings}
                className="mt-3 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none disabled:opacity-60"
              >
                <option value="low">Düşük</option>
                <option value="medium">Orta</option>
                <option value="high">Yüksek</option>
                <option value="critical">Kritik</option>
              </select>
            </div>

            <div className="rounded-[24px] border border-slate-100 bg-slate-50 p-4">
              <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Otomatik İşlem</label>
              <select
                value={localModerationSettings.autoAction}
                onChange={event => updateModerationSetting('autoAction', event.target.value as ModerationSettings['autoAction'])}
                disabled={isSavingModerationSettings}
                className="mt-3 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none disabled:opacity-60"
              >
                <option value="flag">Sadece işaretle</option>
                <option value="reject">Otomatik reddet</option>
              </select>
            </div>

            <div className="rounded-[24px] bg-slate-900 text-white p-5">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/50">Aktif Politika Özeti</p>
              <div className="mt-4 mb-4 rounded-[20px] bg-amber-400/10 border border-amber-400/20 p-4">
                <p className="text-xs font-black text-amber-300">AI çalışmasa bile admin manuel karar verebilir.</p>
                <p className="text-xs text-white/75 mt-2">
                  Moderasyon panelindeki Gönderiler, Şikayetler ve Sanal Kitaplar sekmelerinden içerikleri manuel olarak onaylayabilir, taslağa alabilir veya silebilirsiniz.
                </p>
              </div>
              <div className="rounded-[24px] border border-slate-100 bg-slate-50 p-4 mb-4 text-slate-900">
                <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Sanal Kitap Politikası</label>
                <select
                  value={localModerationSettings.virtualBookMode}
                  onChange={event => updateModerationSetting('virtualBookMode', event.target.value as ModerationSettings['virtualBookMode'])}
                  disabled={isSavingModerationSettings}
                  className="mt-3 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none disabled:opacity-60"
                >
                  <option value="sexual_only">Sadece ağır cinsellikte engelle</option>
                  <option value="strict">Sıkı moderasyon</option>
                </select>
                <p className="mt-3 text-xs text-slate-500">
                  Sanal kitap bölümlerinde ağır cinsellik dışındaki yaratıcı kurgu içeriklerinin kabul edilmesini sağlar.
                </p>
              </div>

              <ul className="mt-4 space-y-2 text-sm text-white/80">
                <li>• Otomatik denetim: {localModerationSettings.autoModerationEnabled ? 'Açık' : 'Kapalı'}</li>
                <li>• Şüpheli içerik eşiği: {localModerationSettings.threshold}</li>
                <li>• Otomatik aksiyon: {localModerationSettings.autoAction === 'reject' ? 'Otomatik reddet' : 'Sadece işaretle'}</li>
                <li>• DM AI analizi: {localModerationSettings.analyzeDMReports ? 'Aktif' : 'Pasif'}</li>
                <li>• Admin bildirimleri: {localModerationSettings.adminNotifications ? 'Aktif' : 'Pasif'}</li>
                <li>• Sanal kitap politikası: {localModerationSettings.virtualBookMode === 'sexual_only' ? 'Ağır cinsellik odaklı filtre' : 'Sıkı filtre'}</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Moderation;
