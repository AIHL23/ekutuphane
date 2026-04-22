import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Book, Student, Loan, Announcement, Post, Notification, VirtualBook, Message, Report, ModerationSettings } from './types';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import BookList from './components/BookList';
import StudentList from './components/StudentList';
import LoanList from './components/LoanList';
import AIAssistant from './components/AIAssistant';
import Login from './components/Login';
import StudentDashboard from './components/StudentDashboard';
import StudentSetup from './components/StudentSetup';
import AnnouncementEditor from './components/AnnouncementEditor';
import Moderation from './components/Moderation';
import { storageService } from './services/storageService';
import { analyzeModerationContent, moderateText } from './services/geminiService';
import {
  getNotificationPermissionState,
  isPushSupported,
  sendPushNotification,
  subscribeUserToPush,
} from './services/pushNotificationService';

const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | 'student'>(() => {
    // localStorage'dan giriş durumunu al
    const savedAuth = localStorage.getItem('emaihl_is_authenticated');
    return savedAuth === 'true' ? true : (savedAuth === 'student' ? 'student' : false);
  });
  const [activeStudent, setActiveStudent] = useState<Student | null>(() => {
    // localStorage'dan öğrenci bilgisini al
    const saved = localStorage.getItem('emaihl_active_student');
    return saved ? JSON.parse(saved) : null;
  });
  const [activeView, setActiveView] = useState<View>('dashboard');
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState<string | null>(null);
  
  const [books, setBooks] = useState<Book[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [virtualBooks, setVirtualBooks] = useState<VirtualBook[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [moderationSettings, setModerationSettings] = useState<ModerationSettings>({
    id: 'moderation_settings',
    autoModerationEnabled: true,
    analyzePosts: true,
    analyzeVirtualBooks: true,
    analyzeDMReports: true,
    threshold: 'medium',
    autoAction: 'flag',
    adminNotifications: true,
    virtualBookMode: 'sexual_only'
  });
  const [announcement, setAnnouncement] = useState<Announcement>({
    id: 'announcement',
    title: 'Yeni Kitaplar Geldi! ✨',
    text: 'Kütüphanemize bu hafta 50 yeni eser eklendi. Roman, Bilim ve Sanat kategorilerindeki yeni kitapları incelemek için kütüphaneye uğramayı unutma!'
  });
  const pushAutoInitRef = useRef<string | null>(null);
  const pushPromptShownRef = useRef<string | null>(null);

  const isLocal = useCallback(() => {
    const h = window.location.hostname;
    return h === 'localhost' || h === '127.0.0.1' || h.startsWith('192.168.') || h.startsWith('10.') || h.startsWith('172.');
  }, []);

  const loadAllData = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setErrorState(null);
    try {
      await storageService.init();
      
      const results = await Promise.allSettled([
        storageService.getBooks(),
        storageService.getStudents(),
        storageService.getLoans(),
        storageService.getAnnouncement(),
        storageService.getPosts(),
        storageService.getVirtualBooks(),
        storageService.getAllMessages(),
        storageService.getReports(),
        storageService.getModerationSettings()
      ]);

      if (signal?.aborted) return;

      const b = results[0].status === 'fulfilled' ? results[0].value : [];
      const s = results[1].status === 'fulfilled' ? results[1].value : [];
      const l = results[2].status === 'fulfilled' ? results[2].value : [];
      const a = results[3].status === 'fulfilled' ? results[3].value : null;
      const p = results[4].status === 'fulfilled' ? results[4].value : [];
      const vb = results[5].status === 'fulfilled' ? results[5].value : [];
      const m = results[6].status === 'fulfilled' ? results[6].value : [];
      const r = results[7].status === 'fulfilled' ? results[7].value : [];
      const savedModerationSettings = results[8].status === 'fulfilled' ? results[8].value : null;

      setBooks(b || []);
      
      // Öğrencileri yüklerken mükerrer kayıtları temizle (Giriş hatasını önlemek için)
      const uniqueStudents: Student[] = [];
      const studentNumbers = new Set<string>();
      (s || []).forEach(student => {
        const num = String(student.studentNumber).trim();
        if (!studentNumbers.has(num)) {
          studentNumbers.add(num);
          uniqueStudents.push(student);
        }
      });
      setStudents(uniqueStudents);

      setLoans(l || []);
      setPosts(p || []);
      setVirtualBooks(vb || []);
      setMessages(m || []);
      setReports(r || []);
      if (savedModerationSettings) {
        setModerationSettings(savedModerationSettings);
      }
      if (a) setAnnouncement(a);

      if (activeStudent) {
        const n = await storageService.getNotifications(activeStudent.id);
        if (!signal?.aborted) {
          setNotifications(n || []);
        }
      }
    } catch (error) {
      if (signal?.aborted) return;
      console.error("Bağlantı Hatası Detayı:", error);
      // Yerel test ortamında fetch hatası genellikle Data API eksikliğidir
      if (isLocal()) {
        setErrorState("WRONG_URL_FORMAT");
      } else {
        setErrorState(error instanceof Error ? error.message : "Bilinmeyen bir hata oluştu");
      }
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, [activeStudent, isLocal]);

  const deliverStoredNotification = useCallback(
    async (
      notification: Notification,
      options?: {
        title?: string;
        url?: string;
        tag?: string;
        data?: Record<string, any>;
      }
    ) => {
      await storageService.saveNotification(notification);

      if (isAuthenticated === 'student' && activeStudent?.id === notification.userId) {
        setNotifications(prev => [notification, ...prev]);
      }

      if (!notification.userId || notification.userId === 'system') {
        return;
      }

      const sender = students.find(student => student.id === notification.senderId);
      const senderName = notification.senderId === 'system'
        ? 'EMAİHL'
        : (sender?.name || 'EMAİHL');

      const inferredTitle =
        options?.title ||
        (
          notification.type === 'message'
            ? `${senderName} yeni mesaj gönderdi`
            : notification.type === 'follow'
              ? `${senderName} seni takip etti`
              : notification.type === 'comment'
                ? `${senderName} yorum yaptı`
                : notification.type === 'like'
                  ? `${senderName} gönderini beğendi`
                  : notification.type === 'report_created'
                    ? 'Şikayet kaydın alındı'
                    : notification.type === 'report_resolved'
                      ? 'Şikayet sonucu hazır'
                      : notification.type === 'post_approved'
                        ? 'Gönderin onaylandı'
                        : notification.type === 'ai_rejected'
                          ? 'AI denetim bildirimi'
                          : 'EMAİHL Bildirimi'
        );

      try {
        await sendPushNotification({
          userId: notification.userId,
          title: inferredTitle,
          body: notification.text,
          url: options?.url || '/',
          tag: options?.tag || `emaihl-${notification.type}-${notification.userId}`,
          data: {
            notificationId: notification.id,
            type: notification.type,
            senderId: notification.senderId,
            postId: notification.postId,
            ...options?.data
          }
        });
      } catch (error) {
        console.error('Push bildirimi gönderilemedi:', error);
      }
    },
    [activeStudent?.id, isAuthenticated, students]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadAllData(controller.signal);
    return () => controller.abort();
  }, [loadAllData]);

  useEffect(() => {
    if (isAuthenticated !== 'student' || !activeStudent) return;

    let cancelled = false;

    const refreshStudentSessionData = async () => {
      try {
        const [
          latestBooks,
          latestStudents,
          latestLoans,
          latestAnnouncement,
          latestPosts,
          latestVirtualBooks,
          latestMessages,
          latestNotifications,
        ] = await Promise.all([
          storageService.getBooks(),
          storageService.getStudents(),
          storageService.getLoans(),
          storageService.getAnnouncement(),
          storageService.getPosts(),
          storageService.getVirtualBooks(),
          storageService.getMessages(activeStudent.id),
          storageService.getNotifications(activeStudent.id),
        ]);

        if (cancelled) return;

        setBooks(latestBooks || []);
        setLoans(latestLoans || []);
        setPosts(latestPosts || []);
        setVirtualBooks(latestVirtualBooks || []);
        setMessages(latestMessages || []);
        setNotifications(latestNotifications || []);

        if (latestAnnouncement) {
          setAnnouncement(latestAnnouncement);
        }

        const uniqueStudents: Student[] = [];
        const studentNumbers = new Set<string>();
        (latestStudents || []).forEach(student => {
          const num = String(student.studentNumber).trim();
          if (!studentNumbers.has(num)) {
            studentNumbers.add(num);
            uniqueStudents.push(student);
          }
        });
        setStudents(uniqueStudents);

        const latestStudent = uniqueStudents.find(student => student.id === activeStudent.id);
        if (!latestStudent) {
          handleLogout();
          return;
        }

        if (latestStudent.isBanned) {
          const reasonText = latestStudent.banReason?.trim()
            ? `\nBan sebebi: ${latestStudent.banReason.trim()}`
            : '';
          alert(`Hesabınız yönetim tarafından askıya alındı.${reasonText}`);
          handleLogout();
          return;
        }

        setActiveStudent(prev => (prev && prev.id === latestStudent.id)
          ? {
              ...prev,
              ...latestStudent,
              followingIds: latestStudent.followingIds || [],
              followerIds: latestStudent.followerIds || [],
              savedPostIds: latestStudent.savedPostIds || [],
              theme: latestStudent.theme || 'light',
              avatar: latestStudent.avatar || '👨‍🎓'
            }
          : prev
        );
      } catch (error) {
        if (!cancelled) {
          console.error('Öğrenci oturumu yenilenemedi:', error);
        }
      }
    };

    refreshStudentSessionData();
    const interval = window.setInterval(refreshStudentSessionData, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [isAuthenticated, activeStudent]);

  const handleStudentLogin = (student: Student) => {
    // Her zaman state'teki en güncel öğrenci verisini al
    const freshStudent = students.find(s => s.id === student.id) || student;
    const initializedStudent = {
      ...freshStudent,
      followingIds: freshStudent.followingIds || [],
      followerIds: freshStudent.followerIds || [],
      savedPostIds: freshStudent.savedPostIds || [],
      theme: freshStudent.theme || 'light',
      avatar: freshStudent.avatar || '👨‍🎓'
    };
    setActiveStudent(initializedStudent);
    setIsAuthenticated('student');
  };

  const handleStudentSetupComplete = async (updatedStudent: Student) => {
    try {
      await storageService.updateStudent(updatedStudent);
      setStudents(prev => prev.map(s => s.id === updatedStudent.id ? updatedStudent : s));
      setActiveStudent(updatedStudent);
    } catch (e: any) {
      alert(`Kayıt sırasında bir hata oluştu: ${e.message}`);
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setActiveStudent(null);
    setActiveView('dashboard');
    localStorage.removeItem('emaihl_is_authenticated');
    localStorage.removeItem('emaihl_active_student');
  };

  const handleStartDemoMode = async () => {
    try {
      setErrorState(null);
      await storageService.enableDemoMode();
      await loadAllData();
    } catch (error) {
      console.error('Demo modu başlatılamadı:', error);
      setErrorState(error instanceof Error ? error.message : 'Demo modu başlatılamadı');
    }
  };

  // Giriş yapıldığında localStorage'a kaydet
  useEffect(() => {
    if (isAuthenticated) {
      localStorage.setItem('emaihl_is_authenticated', String(isAuthenticated));
    }
  }, [isAuthenticated]);

  // Aktif öğrenciyi localStorage'a kaydet
  useEffect(() => {
    if (activeStudent) {
      localStorage.setItem('emaihl_active_student', JSON.stringify(activeStudent));
    }
  }, [activeStudent]);

  useEffect(() => {
    if (isAuthenticated !== 'student' || !activeStudent || !isPushSupported()) {
      return;
    }

    let disposed = false;

    const syncExistingPushSubscription = async () => {
      if (getNotificationPermissionState() !== 'granted') {
        return;
      }

      try {
        const result = await subscribeUserToPush(activeStudent.id, `${activeStudent.name} cihazı`);

        if (disposed) {
          return;
        }

        if (result.success) {
          pushAutoInitRef.current = activeStudent.id;
        } else {
          pushAutoInitRef.current = null;
          console.warn('Push aboneliği otomatik yenilenemedi:', result.reason);
        }
      } catch (error) {
        if (!disposed) {
          pushAutoInitRef.current = null;
        }
        console.error('Push aboneliği sessizce yenilenemedi:', error);
      }
    };

    if (pushAutoInitRef.current !== activeStudent.id) {
      void syncExistingPushSubscription();
    }

    return () => {
      disposed = true;
    };
  }, [activeStudent, isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated !== 'student' || !activeStudent || !isPushSupported()) {
      return;
    }

    const promptKey = `emaihl_push_prompt_seen_${activeStudent.id}`;

    if (pushPromptShownRef.current === activeStudent.id) {
      return;
    }

    if (localStorage.getItem(promptKey) === '1') {
      pushPromptShownRef.current = activeStudent.id;
      return;
    }

    const permission = getNotificationPermissionState();

    if (permission === 'granted' || permission === 'denied') {
      localStorage.setItem(promptKey, '1');
      pushPromptShownRef.current = activeStudent.id;
      return;
    }

    let disposed = false;

    const timer = window.setTimeout(async () => {
      if (disposed) {
        return;
      }

      pushPromptShownRef.current = activeStudent.id;
      localStorage.setItem(promptKey, '1');

      const shouldEnablePush = window.confirm(
        'EMAİHL sana telefonunda gerçek bildirim gönderebilsin mi? Onay verirsen yeni mesajlar, yorumlar ve duyurular site kapalıyken de cihazına düşer.'
      );

      if (!shouldEnablePush) {
        return;
      }

      const result = await subscribeUserToPush(activeStudent.id, `${activeStudent.name} cihazı`);

      if (result.success) {
        pushAutoInitRef.current = activeStudent.id;
        return;
      }

      if (result.reason) {
        alert(result.reason);
      }
    }, 1200);

    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [activeStudent, isAuthenticated]);

  // Yapılandırma Hatası Görünümü
  if (errorState) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6 text-center">
        <div className="max-w-xl bg-white rounded-[48px] p-12 shadow-2xl">
          <div className="w-24 h-24 bg-rose-50 text-rose-500 rounded-[32px] flex items-center justify-center text-5xl mx-auto mb-8">🌩️</div>
          <h2 className="text-3xl font-black text-slate-800 mb-6">Bulut Bağlantısı Kurulamadı</h2>
          
          <div className="text-left bg-slate-50 p-8 rounded-3xl mb-8 space-y-4 border border-slate-100">
            {errorState === "WRONG_URL_FORMAT" ? (
              <p className="text-slate-600 text-sm leading-relaxed">
                <span className="font-black text-rose-600">YEREL TEST NOTU:</span> Şu an bir yerel ağ (localhost veya IP) üzerinden bağlandığınız için doğrudan bulut bağlantısı kurulamamış olabilir. <br/><br/>
                Aşağıdaki <strong>"Demo Moduyla Başlat"</strong> butonuna basarak uygulamayı test edebilirsiniz (verileriniz tarayıcınıza kaydedilir).
              </p>
            ) : (
              <p className="text-slate-600 text-sm leading-relaxed">
                {errorState}
              </p>
            )}
          </div>
          
          <div className="flex flex-col gap-3">
            <button 
              onClick={handleStartDemoMode} 
              className="w-full bg-emerald-600 text-white font-black py-5 rounded-2xl uppercase tracking-widest text-xs hover:bg-emerald-700 transition-all shadow-xl shadow-emerald-100"
            >
              Demo Moduyla Başlat (Yerel Test)
            </button>
            <button onClick={() => window.location.reload()} className="w-full bg-slate-100 text-slate-500 font-black py-4 rounded-2xl uppercase tracking-widest text-[10px] hover:bg-slate-200 transition-all">Sistemi Yeniden Bağla</button>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Login
        onLogin={async (password) => {
          const isValid = await storageService.verifyAdminPassword(password);
          if (!isValid) {
            throw new Error('Hatalı yönetici şifresi!');
          }
          setIsAuthenticated(true);
        }}
        onStudentLogin={handleStudentLogin}
        students={students}
      />
    );
  }

  if (isAuthenticated === 'student' && activeStudent) {
    if (activeStudent.isFirstLogin) {
      return <StudentSetup student={activeStudent} onComplete={handleStudentSetupComplete} />;
    }
    return (
      <StudentDashboard 
        student={activeStudent} 
        books={books} 
        loans={loans} 
        allStudents={students}
        posts={posts}
        notifications={notifications}
        announcement={announcement} 
        onLogout={handleLogout} 
        onUpdateProfile={async (updated) => {
          try {
            await storageService.updateStudent(updated);
            setStudents(prev => prev.map(s => s.id === updated.id ? updated : s));
            setActiveStudent(prev => (prev && prev.id === updated.id) ? updated : prev);
          } catch (e: any) {
            alert(`Profil güncellenirken bir hata oluştu: ${e.message}`);
          }
        }}
        onCreatePost={async (content, taggedBookId, virtualBookId, chapterId) => {
          console.log("Post paylaşılıyor, moderasyon bekleniyor...");
          const moderation = await moderateText(content, {
            contentType: 'post',
            settings: moderationSettings
          });
          console.log("Moderasyon sonucu:", moderation);
          
          const newPost: Post = {
            id: Date.now().toString(),
            authorId: activeStudent.id,
            content,
            timestamp: new Date().toISOString(),
            likes: [],
            comments: [],
            isAIApproved: moderation.isApproved,
            taggedBookId,
            virtualBookId,
            chapterId
          };

          if (!moderation.isApproved) {
            alert(`⚠️ UYARI: Gönderiniz AI tarafından reddedildi!\nSebep: ${moderation.reason}`);
            // Kullanıcıya bildirim gönder
            const notifyUser: Notification = {
              id: Date.now().toString(),
              userId: activeStudent.id,
              senderId: 'system',
              type: 'ai_rejected',
              text: `Gönderiniz AI tarafından reddedildi: ${moderation.reason}`,
              isRead: false,
              timestamp: new Date().toISOString()
            };
            
            // Admin'e bildirim gönder
            const notifyAdmin: Notification = {
              id: (Date.now() + 1).toString(),
              userId: 'system', // Yönetim paneli bildirimleri için
              senderId: activeStudent.id,
              type: 'ai_rejected',
              text: `UYARI: "${content}" içeriği reddedildi. Sebep: ${moderation.reason}`,
              isRead: false,
              timestamp: new Date().toISOString()
            };

            await Promise.all([
              deliverStoredNotification(notifyUser, {
                title: 'AI gönderini reddetti',
                tag: `ai-rejected-${activeStudent.id}`,
                data: {
                  reason: moderation.reason,
                  contentType: 'post'
                }
              }),
              deliverStoredNotification(notifyAdmin, {
                title: 'Moderasyon uyarısı',
                tag: `admin-ai-rejected-${activeStudent.id}`,
                data: {
                  reason: moderation.reason,
                  contentType: 'post'
                }
              })
            ]);

            return;
          }

          await storageService.savePost(newPost);
          setPosts(prev => [newPost, ...prev]);

          // Başarılı paylaşım bildirimi
          const notifySuccess: Notification = {
            id: Date.now().toString(),
            userId: activeStudent.id,
            senderId: 'system',
            type: 'post_approved',
            text: `Gönderiniz AI tarafından incelendi ve onaylandı. Artık herkes görebilir!`,
            isRead: false,
            timestamp: new Date().toISOString()
          };
          await deliverStoredNotification(notifySuccess, {
            title: 'Gönderin başarıyla paylaşıldı',
            tag: `post-approved-${activeStudent.id}`,
            data: {
              contentType: 'post',
              postId: newPost.id
            }
          });
        }}
        onUpdatePost={async (updatedPost, newComment) => {
          // Eğer yeni yorum varsa AI moderasyonu yap
          if (newComment) {
            const moderation = await moderateText(newComment.text, {
              contentType: 'post_comment',
              settings: moderationSettings
            });
            
            if (!moderation.isApproved) {
              alert(`⚠️ UYARI: Yorumunuz AI tarafından reddedildi!\nSebep: ${moderation.reason}`);
              
              // Admin'e bildirim gönder
              const notifyAdmin: Notification = {
                id: Date.now().toString(),
                userId: 'system',
                senderId: newComment.authorId,
                type: 'ai_rejected',
                text: `Yorum reddedildi: "${newComment.text.substring(0, 30)}..." - Sebep: ${moderation.reason}`,
                isRead: false,
                timestamp: new Date().toISOString()
              };
              await storageService.saveNotification(notifyAdmin);
              return; // Yorum eklenmez
            }
          }
          
          const oldPost = posts.find(p => p.id === updatedPost.id);
          await storageService.updatePost(updatedPost);
          setPosts(prev => prev.map(p => p.id === updatedPost.id ? updatedPost : p));

          // Beğeni Bildirimi
          if (oldPost && updatedPost.likes.length > oldPost.likes.length) {
            const newLikeId = updatedPost.likes.find(id => !oldPost.likes.includes(id));
            if (newLikeId && updatedPost.authorId !== newLikeId) {
              const notify: Notification = {
                id: Date.now().toString(),
                userId: updatedPost.authorId,
                senderId: newLikeId,
                type: 'like',
                text: 'Gönderini beğendi.',
                isRead: false,
                timestamp: new Date().toISOString(),
                postId: updatedPost.id
              };
              await deliverStoredNotification(notify, {
                title: 'Yeni beğeni',
                tag: `like-${updatedPost.id}-${newLikeId}`,
                data: {
                  postId: updatedPost.id,
                  actorId: newLikeId
                }
              });
            }
          }

          // Yorum Bildirimi
          if (oldPost && updatedPost.comments.length > oldPost.comments.length) {
            const newestComment = updatedPost.comments[updatedPost.comments.length - 1];
            if (newestComment && updatedPost.authorId !== newestComment.authorId) {
              const notify: Notification = {
                id: Date.now().toString(),
                userId: updatedPost.authorId,
                senderId: newestComment.authorId,
                type: 'comment',
                text: `Gönderine yorum yaptı: "${newestComment.text.substring(0, 20)}${newestComment.text.length > 20 ? '...' : ''}"`,
                isRead: false,
                timestamp: new Date().toISOString(),
                postId: updatedPost.id
              };
              await deliverStoredNotification(notify, {
                title: 'Yeni yorum',
                tag: `comment-${updatedPost.id}-${newestComment.id}`,
                data: {
                  postId: updatedPost.id,
                  commentId: newestComment.id
                }
              });
            }
          }
        }}
        onSendMessage={async (msg) => {
          await storageService.saveMessage(msg);
          setMessages(prev => [...prev, msg]);
          // Bildirim gönder
          const notify: Notification = {
            id: Date.now().toString(),
            userId: msg.receiverId,
            senderId: msg.senderId,
            type: 'message',
            text: 'Sana yeni bir mesaj gönderdi.',
            isRead: false,
            timestamp: new Date().toISOString()
          };
          await deliverStoredNotification(notify, {
            tag: `message-${msg.receiverId}-${msg.id}`,
            data: {
              messageId: msg.id,
              conversationWith: msg.senderId
            }
          });
        }}
        onUpdateMessage={async (msg) => {
          await storageService.updateMessage(msg);
          setMessages(prev => prev.map(existing => existing.id === msg.id ? msg : existing));
        }}
        onSendNotification={async (notify) => {
          await deliverStoredNotification(notify, {
            data: {
              source: 'student-dashboard'
            }
          });
        }}
        onMarkNotificationRead={async (id) => {
          await storageService.markNotificationRead(id);
          setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
        }}
        onToggleFollow={async (targetId, isFollowing) => {
          if (!activeStudent) return;
          await storageService.toggleFollow(activeStudent.id, targetId, isFollowing);
          
          if (!isFollowing) {
            const notify: Notification = {
              id: Date.now().toString(),
              userId: targetId,
              senderId: activeStudent.id,
              type: 'follow',
              text: 'Seni takip etmeye başladı.',
              isRead: false,
              timestamp: new Date().toISOString()
            };
            await deliverStoredNotification(notify, {
              title: 'Yeni takipçi',
              tag: `follow-${targetId}-${activeStudent.id}`,
              data: {
                followerId: activeStudent.id
              }
            });
          }

          setStudents(prev => prev.map(s => {
            if (s.id === activeStudent.id) {
              const following = s.followingIds || [];
              return { 
                ...s, 
                followingIds: isFollowing ? following.filter(id => id !== targetId) : [...following, targetId] 
              };
            }
            if (s.id === targetId) {
              const followers = s.followerIds || [];
              return { 
                ...s, 
                followerIds: isFollowing ? followers.filter(id => id !== activeStudent.id) : [...followers, activeStudent.id] 
              };
            }
            return s;
          }));

          setActiveStudent(prev => {
            if (!prev) return null;
            const following = prev.followingIds || [];
            return {
              ...prev,
              followingIds: isFollowing ? following.filter(id => id !== targetId) : [...following, targetId]
            };
          });
        }}
        getMessages={async () => {
          const latestMessages = await storageService.getMessages(activeStudent.id);
          setMessages(latestMessages || []);
          return latestMessages;
        }}
        getNotifications={async () => {
          return await storageService.getNotifications(activeStudent.id);
        }}
        refreshPosts={async () => {
          const p = await storageService.getPosts();
          setPosts(p || []);
        }}
        onUpdateBook={async (book) => {
          await storageService.updateBook(book);
          setBooks(prev => prev.map(b => b.id === book.id ? book : b));
        }}
        virtualBooks={virtualBooks}
        onSaveVirtualBook={async (book) => {
          const exists = virtualBooks.some(existingBook => existingBook.id === book.id);
          if (exists) {
            await storageService.updateVirtualBook(book);
            setVirtualBooks(prev => prev.map(existingBook => existingBook.id === book.id ? book : existingBook));
          } else {
            await storageService.saveVirtualBook(book);
            setVirtualBooks(prev => [...prev, book]);
          }
        }}
        onDeleteVirtualBook={async (bookId) => {
          await storageService.deleteVirtualBook(bookId);
          setVirtualBooks(prev => prev.filter(book => book.id !== bookId));
        }}
        onReportContent={async ({ targetType, targetId, reason, description, reportedUserId, snapshot }) => {
          const now = new Date().toISOString();
          const reportId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          const report: Report = {
            id: reportId,
            targetType,
            targetId,
            reporterId: activeStudent.id,
            reportedUserId,
            reason,
            description,
            status: 'pending',
            createdAt: now,
            updatedAt: now,
            targetSnapshot: {
              text: snapshot?.message?.text || snapshot?.messages?.[0]?.text || undefined,
              content: snapshot?.message?.text || undefined,
              authorId: reportedUserId,
              messageIds: snapshot?.message?.id ? [snapshot.message.id] : snapshot?.messages?.map((message: Message) => message.id) || [],
              conversation: snapshot?.conversation?.messages || snapshot?.messages || undefined,
              metadata: snapshot
            }
          };

          await storageService.saveReport(report);

          if (targetType === 'dm_message' && targetId) {
            await storageService.markMessageReported(targetId, reportId, activeStudent.id);
            setMessages(prev =>
              prev.map(message =>
                message.id === targetId
                  ? {
                      ...message,
                      isReported: true,
                      reportIds: Array.from(new Set([...(message.reportIds || []), reportId])),
                      reportedByIds: Array.from(new Set([...(message.reportedByIds || []), activeStudent.id]))
                    }
                  : message
              )
            );
          }

          setReports(prev => [report, ...prev]);

          const notifyReporter: Notification = {
            id: `${Date.now()}-report-created`,
            userId: activeStudent.id,
            senderId: 'system',
            type: 'report_created',
            text: 'Şikayet kaydınız denetim merkezine iletildi.',
            isRead: false,
            timestamp: now
          };

          await deliverStoredNotification(notifyReporter, {
            title: 'Şikayetin alındı',
            tag: `report-created-${reportId}`,
            data: {
              reportId,
              targetType,
              targetId
            }
          });
        }}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center space-y-6">
          <div className="w-16 h-16 border-4 border-emerald-500/10 border-t-emerald-500 rounded-full animate-spin mx-auto"></div>
          <p className="text-emerald-500 font-black tracking-widest uppercase text-xs animate-pulse">Bulut Verileri Alınıyor...</p>
        </div>
      </div>
    );
  }

  const goBack = () => setActiveView('dashboard');

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar 
        activeView={activeView} 
        onViewChange={setActiveView} 
        onLogout={handleLogout} 
      />
      <main className="flex-1 p-4 md:p-8 overflow-y-auto">
        <div className="max-w-7xl mx-auto pb-32 md:pb-24">
          <header className="mb-8 md:mb-12 flex items-center justify-between">
            <div onClick={goBack} className="cursor-pointer group">
              <div className="flex items-center gap-2 mb-1 md:mb-2">
                <span className="px-2 py-0.5 md:px-3 md:py-1 bg-emerald-100 text-emerald-700 text-[8px] md:text-[10px] font-black rounded-full uppercase tracking-[0.2em] shadow-sm">Atlas Bulut Aktif</span>
                <span className="w-1.5 h-1.5 md:w-2 md:h-2 bg-emerald-500 rounded-full animate-ping"></span>
              </div>
              <h1 className="text-2xl md:text-4xl font-black text-slate-900 tracking-tight group-hover:text-emerald-600 transition-colors leading-tight">EMAİHL<br className="md:hidden"/> Kütüphane</h1>
            </div>
            <div className="w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-white shadow-md border border-slate-100 flex items-center justify-center text-xl md:text-2xl shadow-emerald-50">☁️</div>
          </header>

          <div className="animate-fade-in">
            {activeView === 'dashboard' && (
              <Dashboard 
                books={books} 
                students={students} 
                loans={loans} 
                announcement={announcement}
                onUpdateAnnouncement={async (a) => {
                  await storageService.saveAnnouncement(a);
                  setAnnouncement(a);
                }}
                onNavigate={setActiveView}
                onUpdateAdminPassword={async (newPassword) => {
                  await storageService.updateAdminPassword(newPassword);
                }}
              />
            )}
            {activeView === 'books' && (
              <BookList 
                books={books} 
                onAddBook={async (b) => { await storageService.saveBook(b); setBooks(prev => [...prev, b]); }} 
                onDeleteBook={async (id) => { await storageService.deleteBook(id); setBooks(prev => prev.filter(b => b.id !== id)); }} 
                onUpdateBook={async (b) => { await storageService.updateBook(b); setBooks(prev => prev.map(old => old.id === b.id ? b : old)); }}
                onBack={goBack} 
              />
            )}
            {activeView === 'students' && (
              <StudentList 
                students={students} 
                onAddStudent={async (s) => { await storageService.saveStudent(s); setStudents(prev => [...prev, s]); }} 
                onDeleteStudent={async (id) => { await storageService.deleteStudent(id); setStudents(prev => prev.filter(s => s.id !== id)); }} 
                onUpdateStudent={async (s) => { await storageService.updateStudent(s); setStudents(prev => prev.map(old => old.id === s.id ? s : old)); }}
                onBack={goBack} 
              />
            )}
            {activeView === 'moderation' && (
              <Moderation 
                posts={posts}
                students={students}
                virtualBooks={virtualBooks}
                reports={reports}
                messages={messages}
                moderationSettings={moderationSettings}
                onUpdatePost={async (p) => { await storageService.updatePost(p); setPosts(prev => prev.map(old => old.id === p.id ? p : old)); }}
                onDeletePost={async (id) => { await storageService.deletePost(id); setPosts(prev => prev.filter(p => p.id !== id)); }}
                onSendNotification={async (n) => {
                  await deliverStoredNotification(n, {
                    data: {
                      source: 'moderation-panel'
                    }
                  });
                }}
                onUpdateReport={async (report) => {
                  await storageService.updateReport(report);
                  setReports(prev => prev.map(old => old.id === report.id ? report : old));
                }}
                onUpdateVirtualBook={async (book) => {
                  await storageService.updateVirtualBook(book);
                  setVirtualBooks(prev => prev.map(old => old.id === book.id ? book : old));
                }}
                onDeleteVirtualBook={async (bookId) => {
                  await storageService.deleteVirtualBook(bookId);
                  setVirtualBooks(prev => prev.filter(book => book.id !== bookId));
                }}
                onAnalyzeReport={async (report) => {
                  const targetText =
                    report.targetSnapshot?.content ||
                    report.targetSnapshot?.text ||
                    report.targetSnapshot?.conversation?.map(message => `${message.senderId}: ${message.text}`).join('\n') ||
                    report.description ||
                    'İçerik metni bulunamadı.';

                  return await analyzeModerationContent({
                    contentType: report.targetType,
                    text: targetText,
                    context: JSON.stringify({
                      reason: report.reason,
                      reporterId: report.reporterId,
                      reportedUserId: report.reportedUserId,
                      snapshot: report.targetSnapshot?.metadata || report.targetSnapshot || {}
                    }),
                    settings: moderationSettings
                  });
                }}
                onSaveModerationSettings={async (settings) => {
                  await storageService.saveModerationSettings(settings);
                  setModerationSettings(settings);
                }}
                onSendAdminMessage={async (receiverId, text) => {
                  const now = new Date().toISOString();
                  const adminMessage: Message = {
                    id: Date.now().toString(),
                    senderId: 'system',
                    receiverId,
                    text,
                    timestamp: now
                  };

                  await storageService.saveMessage(adminMessage);
                  setMessages(prev => [...prev, adminMessage]);

                  const notify: Notification = {
                    id: `${Date.now()}-admin-dm`,
                    userId: receiverId,
                    senderId: 'system',
                    type: 'message',
                    text: 'Yönetici size yeni bir mesaj gönderdi.',
                    isRead: false,
                    timestamp: now
                  };
                  await deliverStoredNotification(notify, {
                    tag: `admin-message-${receiverId}-${adminMessage.id}`,
                    data: {
                      messageId: adminMessage.id,
                      conversationWith: 'system'
                    }
                  });
                }}
                onBack={goBack}
              />
            )}
            {activeView === 'loans' && (
              <LoanList 
                loans={loans} 
                books={books} 
                students={students} 
                onReturnBook={async (id) => { 
                  const l = loans.find(x => x.id === id); 
                  if(l) { 
                    const u: Loan = {...l, status: 'Returned', returnDate: new Date().toISOString()}; 
                    await storageService.updateLoan(u); 
                    setLoans(prev => prev.map(x => x.id === id ? u : x)); 
                    setBooks(prev => prev.map(b => b.id === l.bookId ? {...b, status: 'Available'} : b)); 
                  } 
                }} 
                onAddLoan={async (l) => { 
                  await storageService.saveLoan(l); 
                  setLoans(prev => [...prev, l]); 
                  setBooks(prev => prev.map(b => b.id === l.bookId ? {...b, status: 'Loaned'} : b)); 
                }} 
                onBack={goBack} 
              />
            )}
            {activeView === 'ai-assistant' && <AIAssistant books={books} students={students} loans={loans} onBack={goBack} />}
            {activeView === 'announcements' && (
              <AnnouncementEditor 
                announcement={announcement} 
                onUpdate={async (a) => {
                  await storageService.saveAnnouncement(a);
                  setAnnouncement(a);
                }} 
                onBack={goBack} 
              />
            )}
          </div>
        </div>
      </main>

{/* Mobil Alt Navigasyon - Kaydırılabilir */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-white/10 p-2 flex items-center justify-start gap-1 overflow-x-auto scrollbar-hide z-50 pb-safe">
        {[
          { id: 'dashboard', icon: '🏠', label: 'Ana' },
          { id: 'books', icon: '📚', label: 'Kitap' },
          { id: 'students', icon: '🎓', label: 'Öğrenci' },
          { id: 'loans', icon: '🔄', label: 'İşlem' },
          { id: 'moderation', icon: '🛡️', label: 'Denetim' },
          { id: 'announcements', icon: '📢', label: 'Duyuru' },
          { id: 'ai-assistant', icon: '✨', label: 'AI' }
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveView(item.id as View)}
            className={`flex flex-col items-center gap-0.5 p-2 px-3 rounded-xl transition-all shrink-0 min-w-[60px] ${
              activeView === item.id 
                ? 'bg-emerald-500 text-white shadow-lg' 
                : 'text-slate-400'
            }`}
          >
            <span className="text-lg">{item.icon}</span>
            <span className="text-[7px] font-black uppercase tracking-tighter">{item.label}</span>
          </button>
        ))}
        <button
          onClick={handleLogout}
          className="flex flex-col items-center gap-0.5 p-2 px-3 rounded-xl transition-all shrink-0 min-w-[60px] text-red-400"
        >
          <span className="text-lg">🚪</span>
          <span className="text-[7px] font-black uppercase tracking-tighter">Çıkış</span>
        </button>
      </nav>
    </div>
  );
};

export default App;
