import React, { useEffect, useMemo, useState } from 'react';
import { Student, StudentBiometricCredential } from '../types';
import { verifyBiometricCredential } from '../services/webauthnService';

interface LoginProps {
  onLogin: (password: string) => Promise<void>;
  onStudentLogin: (student: Student) => void;
  students: Student[];
}

const Login: React.FC<LoginProps> = ({ onLogin, onStudentLogin, students }) => {
  const [isAdminMode, setIsAdminMode] = useState(false);
  const [password, setPassword] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const [error, setError] = useState('');
  const [biometricLoading, setBiometricLoading] = useState<'fingerprint' | 'face' | null>(null);

  const getMatchingBiometricCredentials = (student: Student, mode: 'fingerprint' | 'face') => {
    const credentials = student.biometricCredentials || [];
    return credentials
      .filter(credential => credential.mode === mode)
      .sort((a, b) => {
        const aTime = new Date(a.lastUsedAt || a.createdAt).getTime();
        const bTime = new Date(b.lastUsedAt || b.createdAt).getTime();
        return bTime - aTime;
      });
  };

  const hasLegacyBiometricCredential = (student: Student, mode: 'fingerprint' | 'face') => {
    if (!student.webAuthnCredentialId) return false;
    return mode === 'fingerprint' ? !!student.fingerprintEnabled : !!student.faceIdEnabled;
  };

  const hasBiometricCredentialForMode = (student: Student, mode: 'fingerprint' | 'face') => {
    return getMatchingBiometricCredentials(student, mode).length > 0 || hasLegacyBiometricCredential(student, mode);
  };

  const getCredentialCandidates = (student: Student, mode: 'fingerprint' | 'face') => {
    const matchingCredentials = getMatchingBiometricCredentials(student, mode);
    const otherCredentials = (student.biometricCredentials || [])
      .filter(credential => credential.mode !== mode)
      .sort((a, b) => {
        const aTime = new Date(a.lastUsedAt || a.createdAt).getTime();
        const bTime = new Date(b.lastUsedAt || b.createdAt).getTime();
        return bTime - aTime;
      });

    const candidates: StudentBiometricCredential[] = [];
    const seenCredentialIds = new Set<string>();

    [...matchingCredentials, ...otherCredentials].forEach(credential => {
      if (!credential.credentialId || seenCredentialIds.has(credential.credentialId)) return;
      seenCredentialIds.add(credential.credentialId);
      candidates.push(credential);
    });

    if (student.webAuthnCredentialId && !seenCredentialIds.has(student.webAuthnCredentialId)) {
      candidates.push({
        id: `legacy-${student.id}-${mode}`,
        mode,
        label: student.biometricLabel || 'Bu cihaz',
        credentialId: student.webAuthnCredentialId,
        publicKey: student.webAuthnPublicKey,
        counter: student.webAuthnCounter,
        transports: student.webAuthnTransports,
        deviceType: student.webAuthnDeviceType,
        createdAt: new Date(0).toISOString()
      });
    }

    return candidates;
  };

  const biometricStudents = useMemo(
    () =>
      students.filter(
        student =>
          student.biometricEnabled &&
          !student.isBanned &&
          ((student.fingerprintEnabled && hasBiometricCredentialForMode(student, 'fingerprint')) ||
            (student.faceIdEnabled && hasBiometricCredentialForMode(student, 'face')))
      ),
    [students]
  );

  const resetForm = () => {
    setPassword('');
    setStudentNumber('');
    setError('');
  };

  useEffect(() => {
    const lastBiometricStudentId = localStorage.getItem('emaihl_last_biometric_student_id');
    if (!lastBiometricStudentId) return;
  }, []);

  const resolveBiometricTarget = (mode: 'fingerprint' | 'face') => {
    const trimmedNumber = studentNumber.trim();
    const lastBiometricStudentId = localStorage.getItem('emaihl_last_biometric_student_id');

    const eligibleStudents = biometricStudents.filter(student =>
      mode === 'fingerprint'
        ? student.fingerprintEnabled && hasBiometricCredentialForMode(student, 'fingerprint')
        : student.faceIdEnabled && hasBiometricCredentialForMode(student, 'face')
    );

    if (trimmedNumber) {
      const directMatch = eligibleStudents.find(
        s => String(s.studentNumber).trim() === trimmedNumber || String(s.teacherId || '').trim() === trimmedNumber
      );
      if (directMatch) return directMatch;
    }

    if (lastBiometricStudentId) {
      const lastUsedMatch = eligibleStudents.find(s => s.id === lastBiometricStudentId);
      if (lastUsedMatch) return lastUsedMatch;
    }

    return eligibleStudents[0];
  };

  const handleBiometricLogin = async (mode: 'fingerprint' | 'face') => {
    setError('');
    const matchingStudent = resolveBiometricTarget(mode);

    if (!matchingStudent) {
      setError(
        mode === 'fingerprint'
          ? 'Bu cihazda kullanılabilir parmak izi kaydı olan bir hesap bulunamadı. Aynı cihazda tekrar kayıt gerekebilir.'
          : 'Bu cihazda kullanılabilir yüz tanıma kaydı olan bir hesap bulunamadı. Yüz tanıma her cihazda ayrı kayıt ister.'
      );
      return;
    }

    if (matchingStudent.isBanned) {
      const reasonText = matchingStudent.banReason?.trim()
        ? ` Ban sebebi: ${matchingStudent.banReason.trim()}`
        : ' Ban sebebi için kütüphane yönetimi ile iletişime geçin.';
      setError(`Hesabınız askıya alınmıştır.${reasonText}`);
      return;
    }

    const credentialCandidates = getCredentialCandidates(matchingStudent, mode);

    if (credentialCandidates.length === 0) {
      setError('Bu hesap için bu cihaza ait kayıtlı biyometrik kimlik bilgisi bulunamadı.');
      return;
    }

    setBiometricLoading(mode);

    try {
      let verifiedCredentialId: string | null = null;
      let lastVerificationError: unknown = null;

      for (const credential of credentialCandidates) {
        try {
          const verificationResult = await verifyBiometricCredential(credential.credentialId);
          verifiedCredentialId = verificationResult.credentialId || credential.credentialId;
          lastVerificationError = null;
          break;
        } catch (verificationError) {
          lastVerificationError = verificationError;
        }
      }

      if (!verifiedCredentialId) {
        try {
          const verificationResult = await verifyBiometricCredential();
          verifiedCredentialId = verificationResult.credentialId;
          lastVerificationError = null;
        } catch (verificationError) {
          lastVerificationError = verificationError;
        }
      }

      if (!verifiedCredentialId) {
        throw lastVerificationError || new Error('Biyometrik doğrulama başarısız oldu.');
      }

      const latestMatchingStudent = students.find(student => student.id === matchingStudent.id) || matchingStudent;

      if (latestMatchingStudent.isBanned) {
        const reasonText = latestMatchingStudent.banReason?.trim()
          ? ` Ban sebebi: ${latestMatchingStudent.banReason.trim()}`
          : ' Ban sebebi için kütüphane yönetimi ile iletişime geçin.';
        setError(`Hesabınız askıya alınmıştır.${reasonText}`);
        return;
      }

      localStorage.setItem('emaihl_last_biometric_student_id', latestMatchingStudent.id);
      onStudentLogin(latestMatchingStudent);
    } catch (error) {
      console.error('Biyometrik giriş başarısız:', error);
      setError(
        mode === 'fingerprint'
          ? 'Parmak izi doğrulaması başarısız oldu. WebAuthn kayıtları cihaz ve tarayıcı profiline bağlıdır; farklı cihazda yeniden kayıt gerekebilir.'
          : 'Yüz doğrulaması başarısız oldu. WebAuthn kayıtları cihaz ve tarayıcı profiline bağlıdır; farklı cihazda yeniden kayıt gerekebilir.'
      );
    } finally {
      setBiometricLoading(null);
    }
  };

  const handleStudentLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedNumber = studentNumber.trim();
    const trimmedPassword = password.trim();

    if (!trimmedNumber || !trimmedPassword) {
      setError('Lütfen giriş numaranızı ve şifrenizi girin.');
      return;
    }

    const potentialStudents = students.filter(
      s => String(s.studentNumber).trim() === trimmedNumber || String(s.teacherId || '').trim() === trimmedNumber
    );

    if (potentialStudents.length > 0) {
      const matchingStudent = potentialStudents.find(
        s => String(s.password || '').trim() === trimmedPassword
      );

      if (matchingStudent) {
        if (matchingStudent.isBanned) {
          const reasonText = matchingStudent.banReason?.trim()
            ? ` Ban sebebi: ${matchingStudent.banReason.trim()}`
            : ' Ban sebebi için kütüphane yönetimi ile iletişime geçin.';
          setError(`Hesabınız askıya alınmıştır.${reasonText}`);
          return;
        }

        localStorage.setItem('emaihl_last_biometric_student_id', matchingStudent.id);
        onStudentLogin(matchingStudent);
      } else {
        setError('Hatalı şifre! Lütfen şifrenizi kontrol edin.');
      }
    } else {
      setError('Bu numaraya ait bir hesap bulunamadı.');
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedPassword = password.trim();

    if (!trimmedPassword) {
      setError('Lütfen admin şifresini girin.');
      return;
    }

    try {
      await onLogin(trimmedPassword);
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Hatalı yönetici şifresi!');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-emerald-500/10 rounded-full blur-[100px]"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-500/10 rounded-full blur-[100px]"></div>

      <div className="w-full max-w-md relative z-10">
        {!isAdminMode ? (
          <div className="bg-white rounded-[40px] p-10 shadow-2xl border border-white/20 animate-fade-in">
            <div className="text-center mb-8">
              <div className="inline-flex items-center justify-center w-24 h-24 rounded-[32px] bg-emerald-50 text-5xl shadow-inner ring-4 ring-emerald-100/60 mb-6">
                📚
              </div>
              <h1 className="text-4xl font-black text-slate-900 tracking-tight">E-KÜTÜPHANE</h1>
              <p className="mt-4 text-sm text-slate-500 font-medium">
                Öğrenci ve öğretmen giriş ekranı
              </p>
            </div>

            <form onSubmit={handleStudentLogin} className="space-y-5">
              <div>
                <label className="block text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] mb-3 ml-2">
                  Giriş Numarası
                </label>
                <input
                  type="text"
                  autoComplete="username"
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-[24px] px-6 py-4 text-xl font-bold outline-none focus:bg-white focus:border-emerald-500 transition-all shadow-inner"
                  placeholder="Örn: 1234 veya 0001"
                  value={studentNumber}
                  onChange={(e) => {
                    setStudentNumber(e.target.value);
                    setError('');
                  }}
                />
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] mb-3 ml-2">
                  Şifre
                </label>
                <input
                  type="password"
                  autoComplete="current-password"
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-[24px] px-6 py-4 text-xl font-bold outline-none focus:bg-white focus:border-emerald-500 transition-all shadow-inner"
                  placeholder="Şifrenizi girin"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                />
              </div>

              {error && (
                <div className="bg-rose-50 text-rose-600 text-xs font-bold py-4 px-6 rounded-2xl text-center border border-rose-100 animate-[shake_0.5s_ease-in-out]">
                  ⚠️ {error}
                </div>
              )}

              <button
                type="submit"
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-5 rounded-[24px] shadow-2xl shadow-emerald-600/20 transition-all active:scale-95 uppercase tracking-widest text-xs"
              >
                Giriş Yap
              </button>
            </form>

            <div className="grid grid-cols-2 gap-3 mt-4">
              <button
                type="button"
                onClick={() => handleBiometricLogin('fingerprint')}
                disabled={biometricLoading !== null}
                className="inline-flex items-center justify-center gap-2 px-4 py-4 rounded-[22px] bg-slate-900 text-white text-[11px] font-black uppercase tracking-widest shadow-lg shadow-slate-900/20 disabled:opacity-50"
              >
                <span>👉</span>
                <span>{biometricLoading === 'fingerprint' ? 'Kontrol...' : 'Parmak iziyle gir'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleBiometricLogin('face')}
                disabled={biometricLoading !== null}
                className="inline-flex items-center justify-center gap-2 px-4 py-4 rounded-[22px] bg-blue-600 text-white text-[11px] font-black uppercase tracking-widest shadow-lg shadow-blue-600/20 disabled:opacity-50"
              >
                <span>🙂</span>
                <span>{biometricLoading === 'face' ? 'Kontrol...' : 'Yüzle gir'}</span>
              </button>
            </div>

            {biometricStudents.length > 0 && (
              <p className="mt-4 text-center text-[11px] text-slate-500 font-semibold">
                Hızlı biyometrik giriş hazır. İstersen okul numarası yazarak doğru hesabı seçebilirsin. Not: Yüz/parmak izi kayıtları cihaz ve tarayıcıya özeldir; başka cihazlarda yeniden tanımlama gerekir.
              </p>
            )}

            <div className="pt-6 mt-6 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={() => {
                  setIsAdminMode(true);
                  resetForm();
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-slate-900 text-white text-[11px] font-black uppercase tracking-widest shadow-lg shadow-slate-900/20 hover:bg-black hover:scale-[1.02] transition-all"
              >
                <span>🔐</span>
                <span>Admin hesabına giriş yap</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-[40px] p-10 shadow-2xl border border-white/20 animate-fade-in">
            <div className="text-center mb-8">
              <div className="inline-flex items-center justify-center w-24 h-24 rounded-[32px] bg-slate-900 text-white text-5xl shadow-inner mb-6">
                🔐
              </div>
              <h1 className="text-4xl font-black text-slate-900 tracking-tight leading-tight">
                ADMIN ŞİFRESİNİ GİR
              </h1>
              <p className="mt-4 text-sm text-slate-500 font-medium">
                Yönetim paneline erişmek için admin şifresini doğrulayın
              </p>
            </div>

            <form onSubmit={handleAdminLogin} className="space-y-6">
              <div>
                <label className="block text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] mb-3 ml-2 text-center">
                  Yönetici Şifresi
                </label>
                <input
                  type="password"
                  autoComplete="current-password"
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-[24px] px-8 py-5 text-center text-3xl font-mono tracking-[0.4em] outline-none focus:bg-white focus:border-slate-900 transition-all shadow-inner"
                  placeholder="••••"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                />
              </div>

              {error && (
                <div className="bg-rose-50 text-rose-600 text-xs font-bold py-4 px-6 rounded-2xl text-center border border-rose-100 animate-[shake_0.5s_ease-in-out]">
                  ⚠️ {error}
                </div>
              )}

              <button
                type="submit"
                className="w-full bg-slate-900 hover:bg-black text-white font-black py-5 rounded-[24px] shadow-2xl shadow-slate-900/20 transition-all active:scale-95 uppercase tracking-widest text-xs"
              >
                Admin Paneline Gir
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsAdminMode(false);
                  resetForm();
                }}
                className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black py-4 rounded-[24px] transition-all uppercase tracking-widest text-[10px] shadow-xl shadow-emerald-600/20 hover:scale-[1.02]"
              >
                <span>↩️</span>
                <span>Normal giriş ekranına dön</span>
              </button>
            </form>
          </div>
        )}

        <p className="mt-6 text-center text-[10px] text-white/50 font-bold uppercase tracking-widest">
          © 2024 E-Kütüphane
        </p>
      </div>

      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-5px); }
          75% { transform: translateX(5px); }
        }
      `}</style>
    </div>
  );
};

export default Login;
