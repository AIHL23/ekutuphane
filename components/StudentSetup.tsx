
import React, { useState } from 'react';
import { Student } from '../types';

interface StudentSetupProps {
  student: Student;
  onComplete: (updatedStudent: Student) => void;
}

const StudentSetup: React.FC<StudentSetupProps> = ({ student, onComplete }) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [kvkkAccepted, setKvkkAccepted] = useState(false);
  const [error, setError] = useState('');
  const isTeacher = (student.role || 'student') === 'teacher';

  // Admin tarafından telefon numarası girildi mi?
  const hasPhoneFromAdmin = student.phone && student.phone.trim().length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 4) {
      setError('Şifre en az 4 karakter olmalıdır.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Şifreler eşleşmiyor.');
      return;
    }
    if (!kvkkAccepted) {
      setError('KVKK metnini onaylamanız gerekmektedir.');
      return;
    }

    onComplete({
      ...student,
      password: password.trim(),
      isFirstLogin: false,
      kvkkAccepted: true,
      followingIds: student.followingIds || [],
      followerIds: student.followerIds || [],
      savedPostIds: student.savedPostIds || [],
      theme: student.theme || 'light',
      avatar: student.avatar || (isTeacher ? '🧑‍🏫' : '👨‍🎓')
    });
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-lg rounded-[40px] p-10 shadow-2xl animate-scale-up">
        <div className="text-center mb-8">
          <div className="w-20 h-20 bg-emerald-50 text-emerald-600 rounded-3xl flex items-center justify-center text-3xl mx-auto mb-4">
            {isTeacher ? '🧑‍🏫' : '🔐'}
          </div>
          <h2 className="text-2xl font-black text-slate-800">{isTeacher ? 'Öğretmen Hesabı Kurulumu' : 'Hesap Kurulumu'}</h2>
          <p className="text-slate-400 text-sm mt-2 font-medium">
            {isTeacher
              ? 'Geçici şifrenizle giriş yaptınız. Lütfen öğretmen hesabınız için yeni bir şifre belirleyin.'
              : 'Güvenliğiniz için lütfen yeni bir şifre belirleyin.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {hasPhoneFromAdmin && (
            <div className="bg-emerald-50 text-emerald-600 p-4 rounded-2xl text-sm font-bold text-center space-y-1">
              <div>✓ Telefon numaranız: {student.phone}</div>
              {isTeacher && (
                <div className="text-xs uppercase tracking-widest">Öğretmen giriş numaranız: {student.teacherId || student.studentNumber}</div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Yeni Şifre</label>
              <input 
                type="password" required
                className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-5 py-3 focus:bg-white focus:border-emerald-500 outline-none transition-all font-bold"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Şifre Tekrar</label>
              <input 
                type="password" required
                className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-5 py-3 focus:bg-white focus:border-emerald-500 outline-none transition-all font-bold"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          </div>

          <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100 max-h-48 overflow-y-auto">
            <h4 className="text-xs font-black text-slate-800 uppercase tracking-widest mb-3">KVKK Aydınlatma Metni</h4>
            <p className="text-[11px] text-slate-500 leading-relaxed font-medium">
              Kütüphane otomasyon sistemimiz kapsamında kişisel verileriniz (ad, soyad, okul no, iletişim bilgileri ve kitap hareketleriniz) 6698 sayılı KVKK uyarınca işlenmektedir. Bu veriler sadece kütüphane hizmetlerinin takibi ve iyileştirilmesi amacıyla kullanılacak olup, üçüncü şahıslarla paylaşılmayacaktır. Şifrenizi kimseyle paylaşmamanız güvenliğiniz için önemlidir.
            </p>
          </div>

          <label className="flex items-center gap-3 cursor-pointer group">
            <input 
              type="checkbox" 
              className="w-5 h-5 rounded-lg border-2 border-slate-200 text-emerald-600 focus:ring-emerald-500 transition-all cursor-pointer"
              checked={kvkkAccepted}
              onChange={(e) => setKvkkAccepted(e.target.checked)}
            />
            <span className="text-xs font-bold text-slate-600 group-hover:text-emerald-600 transition-colors">KVKK metnini okudum ve onaylıyorum.</span>
          </label>

          {error && (
            <div className="bg-rose-50 text-rose-600 text-[10px] font-black py-4 px-6 rounded-2xl text-center border border-rose-100 uppercase tracking-widest">
              ⚠️ {error}
            </div>
          )}

          <button 
            type="submit"
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-5 rounded-3xl shadow-xl shadow-emerald-100 transition-all active:scale-95 uppercase tracking-widest text-xs"
          >
            {isTeacher ? 'Öğretmen Hesabını Aktifleştir' : 'Hesabımı Aktifleştir'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default StudentSetup;
