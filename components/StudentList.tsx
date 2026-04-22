import React, { useMemo, useState } from 'react';
import { Student } from '../types';

interface StudentListProps {
  students: Student[];
  onAddStudent: (student: Student) => void;
  onDeleteStudent: (id: string) => void;
  onUpdateStudent: (student: Student) => Promise<void>;
  onBack: () => void;
}

type AccountType = 'student' | 'teacher';

interface CreateFormState {
  accountType: AccountType;
  name: string;
  studentNumber: string;
  grade: string;
  phone: string;
  password: string;
}

interface EditFormState {
  name: string;
  studentNumber: string;
  grade: string;
  phone: string;
  password: string;
}

interface BanModalState {
  student: Student;
  reason: string;
}

const EMPTY_CREATE_FORM: CreateFormState = {
  accountType: 'student',
  name: '',
  studentNumber: '',
  grade: '',
  phone: '',
  password: ''
};

const EMPTY_EDIT_FORM: EditFormState = {
  name: '',
  studentNumber: '',
  grade: '',
  phone: '',
  password: ''
};

const StudentList: React.FC<StudentListProps> = ({ students, onAddStudent, onDeleteStudent, onUpdateStudent, onBack }) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newAccount, setNewAccount] = useState<CreateFormState>(EMPTY_CREATE_FORM);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editForm, setEditForm] = useState<EditFormState>(EMPTY_EDIT_FORM);
  const [banModal, setBanModal] = useState<BanModalState | null>(null);

  const teacherCount = useMemo(
    () => students.filter(student => (student.role || 'student') === 'teacher').length,
    [students]
  );

  const nextTeacherNumber = useMemo(
    () => String(teacherCount + 1).padStart(4, '0'),
    [teacherCount]
  );

  const openAddForm = () => {
    setNewAccount({
      ...EMPTY_CREATE_FORM,
      accountType: 'student'
    });
    setShowAddForm(true);
  };

  const closeAddForm = () => {
    setShowAddForm(false);
    setNewAccount(EMPTY_CREATE_FORM);
  };

  const handleEditClick = (student: Student) => {
    setEditingStudent(student);
    setEditForm({
      name: student.name,
      studentNumber: student.studentNumber,
      grade: student.grade,
      phone: student.phone || '',
      password: ''
    });
  };

  const handleSaveEdit = async () => {
    if (!editingStudent) return;

    const role = editingStudent.role || 'student';

    if (!editForm.name.trim() || !editForm.studentNumber.trim() || (role === 'student' && !editForm.grade.trim())) {
      alert(role === 'teacher' ? 'Lütfen ad soyad ve öğretmen numarasını doldurunuz!' : 'Lütfen ad, numara ve sınıfı doldurunuz!');
      return;
    }

    const updatedStudent: Student = {
      ...editingStudent,
      name: editForm.name.trim(),
      studentNumber: editForm.studentNumber.trim(),
      grade: role === 'teacher' ? (editForm.grade.trim() || 'Öğretmen') : editForm.grade.trim(),
      phone: editForm.phone.trim(),
      password: editForm.password.trim() || editingStudent.password,
      temporaryPassword: editForm.password.trim() || editingStudent.temporaryPassword,
      role,
      avatar: role === 'teacher' ? '🧑‍🏫' : '👨‍🎓'
    };

    await onUpdateStudent(updatedStudent);
    setEditingStudent(null);
    setEditForm(EMPTY_EDIT_FORM);
    alert(role === 'teacher' ? 'Öğretmen bilgileri güncellendi!' : 'Öğrenci bilgileri güncellendi!');
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();

    if (newAccount.accountType === 'student') {
      if (!newAccount.name.trim() || !newAccount.studentNumber.trim() || !newAccount.grade.trim()) {
        alert('Lütfen en az ad, numara ve sınıfı giriniz!');
        return;
      }

      const studentNumberExists = students.some(
        student => String(student.studentNumber).trim() === newAccount.studentNumber.trim()
      );

      if (studentNumberExists) {
        alert('Bu okul numarası zaten kayıtlı!');
        return;
      }

      const id = Date.now().toString();

      onAddStudent({
        id,
        name: newAccount.name.trim(),
        studentNumber: newAccount.studentNumber.trim(),
        grade: newAccount.grade.trim(),
        phone: newAccount.phone.trim(),
        email: '',
        password: newAccount.password.trim() || newAccount.studentNumber.trim(),
        isFirstLogin: true,
        kvkkAccepted: false,
        avatar: '👨‍🎓',
        theme: 'light',
        isBanned: false,
        banReason: '',
        followingIds: [],
        followerIds: [],
        savedPostIds: [],
        role: 'student'
      });

      closeAddForm();
      return;
    }

    if (!newAccount.name.trim() || !newAccount.phone.trim() || !newAccount.password.trim()) {
      alert('Lütfen öğretmen için ad soyad, telefon numarası ve geçici şifre giriniz!');
      return;
    }

    const generatedTeacherNumber = nextTeacherNumber;
    const temporaryPassword = newAccount.password.trim();

    onAddStudent({
      id: Date.now().toString(),
      name: newAccount.name.trim(),
      studentNumber: generatedTeacherNumber,
      teacherId: generatedTeacherNumber,
      grade: 'Öğretmen',
      phone: newAccount.phone.trim(),
      email: '',
      password: temporaryPassword,
      temporaryPassword,
      isFirstLogin: true,
      kvkkAccepted: false,
      avatar: '🧑‍🏫',
      theme: 'light',
      isBanned: false,
      banReason: '',
      followingIds: [],
      followerIds: [],
      savedPostIds: [],
      role: 'teacher'
    });

    alert(`Öğretmen kaydı oluşturuldu.\nGiriş numarası: ${generatedTeacherNumber}\nGeçici şifre: ${temporaryPassword}`);
    closeAddForm();
  };

  const handleBanToggle = async (student: Student) => {
    const title = (student.role || 'student') === 'teacher' ? 'öğretmenin' : 'öğrencinin';

    if (student.isBanned) {
      if (confirm(`${student.name} isimli ${title} hesabının erişimini tekrar açmak istediğinize emin misiniz?`)) {
        await onUpdateStudent({ ...student, isBanned: false, banReason: '' });
      }
      return;
    }

    setBanModal({
      student,
      reason: student.banReason || ''
    });
  };

  const handleConfirmBan = async () => {
    if (!banModal) return;

    const trimmedReason = banModal.reason.trim();
    if (!trimmedReason) {
      alert('Lütfen ban sebebini yazın.');
      return;
    }

    await onUpdateStudent({
      ...banModal.student,
      isBanned: true,
      banReason: trimmedReason
    });

    setBanModal(null);
  };

  const getAccountBadge = (student: Student) => {
    const role = student.role || 'student';
    if (role === 'teacher') {
      return {
        label: 'ÖĞRETMEN',
        classes: 'bg-blue-50 text-blue-600 border-blue-100'
      };
    }
    return {
      label: 'ÖĞRENCİ',
      classes: 'bg-emerald-50 text-emerald-600 border-emerald-100'
    };
  };

  const getTemporaryPasswordLabel = (student: Student) => {
    if (student.temporaryPassword) return 'Ayarlandı';
    if ((student.role || 'student') === 'teacher') return 'Ayarlanmadı';
    return student.studentNumber;
  };

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">Öğrenci ve Öğretmen Yönetimi</h2>
          <p className="text-slate-500 font-bold text-sm">Üye Kontrolü, Hesap Açılışı ve Güvenlik Masası</p>
        </div>
        <div className="flex gap-3">
          <button onClick={() => (showAddForm ? closeAddForm() : openAddForm())} className="px-6 py-3 bg-slate-900 text-white rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-xl shadow-slate-200">
            {showAddForm ? 'Kapat' : '+ Yeni Kayıt'}
          </button>
          <button onClick={onBack} className="px-6 py-3 bg-slate-100 text-slate-600 rounded-2xl font-black uppercase tracking-widest text-[10px]">Geri Dön</button>
        </div>
      </div>

      {showAddForm && (
        <form onSubmit={handleAdd} className="bg-white border-4 border-slate-50 p-10 rounded-[48px] shadow-2xl animate-scale-up space-y-5">
          <div className="bg-slate-50 rounded-3xl p-2 grid grid-cols-2 gap-2 border border-slate-100">
            <button
              type="button"
              onClick={() => setNewAccount(prev => ({ ...prev, accountType: 'student' }))}
              className={`py-4 rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all ${
                newAccount.accountType === 'student' ? 'bg-emerald-600 text-white shadow-lg' : 'text-slate-500'
              }`}
            >
              Öğrenci Kaydı
            </button>
            <button
              type="button"
              onClick={() => setNewAccount(prev => ({ ...prev, accountType: 'teacher', grade: 'Öğretmen', studentNumber: nextTeacherNumber }))}
              className={`py-4 rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all ${
                newAccount.accountType === 'teacher' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500'
              }`}
            >
              Öğretmen Kaydı
            </button>
          </div>

          {newAccount.accountType === 'student' ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="Ad Soyad"
                  required
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 focus:bg-white focus:border-slate-900 outline-none transition-all font-bold"
                  value={newAccount.name}
                  onChange={(e) => setNewAccount({ ...newAccount, name: e.target.value })}
                />
                <input
                  type="text"
                  placeholder="Okul Numarası"
                  required
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 focus:bg-white focus:border-slate-900 outline-none transition-all font-bold"
                  value={newAccount.studentNumber}
                  onChange={(e) => setNewAccount({ ...newAccount, studentNumber: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="Sınıf (örn: 9-A, 10-A)"
                  required
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 focus:bg-white focus:border-slate-900 outline-none transition-all font-bold"
                  value={newAccount.grade}
                  onChange={(e) => setNewAccount({ ...newAccount, grade: e.target.value })}
                />
                <input
                  type="tel"
                  placeholder="Telefon Numarası"
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 focus:bg-white focus:border-slate-900 outline-none transition-all font-bold"
                  value={newAccount.phone}
                  onChange={(e) => setNewAccount({ ...newAccount, phone: e.target.value })}
                />
              </div>
              <div>
                <input
                  type="text"
                  placeholder="Geçici Şifre (boş bırakılırsa numara varsayılan)"
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 focus:bg-white focus:border-slate-900 outline-none transition-all font-bold"
                  value={newAccount.password}
                  onChange={(e) => setNewAccount({ ...newAccount, password: e.target.value })}
                />
              </div>
              <button type="submit" className="w-full bg-slate-900 text-white font-black py-5 rounded-3xl shadow-xl hover:bg-black transition-all uppercase tracking-widest text-xs">
                Öğrenciyi Kaydet
              </button>
            </>
          ) : (
            <>
              <div className="bg-blue-50 border border-blue-100 rounded-3xl p-5">
                <p className="text-[11px] font-black uppercase tracking-widest text-blue-600 mb-2">Otomatik Öğretmen Bilgisi</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm font-bold text-slate-700">
                  <div className="bg-white rounded-2xl px-4 py-3 border border-blue-100">Öğretmen No: <span className="text-blue-600">{nextTeacherNumber}</span></div>
                  <div className="bg-white rounded-2xl px-4 py-3 border border-blue-100">Şifre: <span className="text-blue-600">Yönetici belirleyecek</span></div>
                </div>
                <p className="text-xs text-slate-500 font-medium mt-3">
                  Öğretmen bu otomatik numara ve sizin belirlediğiniz geçici şifre ile giriş yapacak. İlk girişte isterse kendi şifresini değiştirebilir.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="İsim Soyisim"
                  required
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 focus:bg-white focus:border-blue-600 outline-none transition-all font-bold"
                  value={newAccount.name}
                  onChange={(e) => setNewAccount({ ...newAccount, name: e.target.value })}
                />
                <input
                  type="tel"
                  placeholder="Telefon Numarası"
                  required
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 focus:bg-white focus:border-blue-600 outline-none transition-all font-bold"
                  value={newAccount.phone}
                  onChange={(e) => setNewAccount({ ...newAccount, phone: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  type="text"
                  value={nextTeacherNumber}
                  readOnly
                  className="w-full bg-slate-100 border-2 border-blue-100 rounded-2xl px-6 py-4 outline-none font-black text-blue-600"
                  placeholder="Site Özel Numaralandırma"
                />
                <input
                  type="text"
                  placeholder="Geçici Şifreyi Siz Belirleyin"
                  required
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 focus:bg-white focus:border-blue-600 outline-none transition-all font-bold"
                  value={newAccount.password}
                  onChange={(e) => setNewAccount({ ...newAccount, password: e.target.value })}
                />
              </div>

              <button type="submit" className="w-full bg-blue-600 text-white font-black py-5 rounded-3xl shadow-xl hover:bg-blue-700 transition-all uppercase tracking-widest text-xs">
                Öğretmeni Kaydet
              </button>
            </>
          )}
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {students.map(s => {
          const badge = getAccountBadge(s);
          const role = s.role || 'student';

          return (
            <div key={s.id} className={`group relative bg-white border border-slate-100 p-8 rounded-[40px] shadow-sm hover:shadow-2xl hover:scale-[1.02] transition-all duration-500 overflow-hidden ${s.isBanned ? 'bg-rose-50 border-rose-100' : ''}`}>
              {s.isBanned && (
                <div className="absolute top-0 right-0 bg-rose-500 text-white text-[8px] px-3 py-1 rounded-bl-xl font-black uppercase tracking-widest">HESAP BANLANDI</div>
              )}

              <div className="flex items-center justify-between gap-3 mb-4">
                <span className={`inline-flex items-center px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-widest ${badge.classes}`}>
                  {badge.label}
                </span>
                {role === 'teacher' && s.teacherId && (
                  <span className="text-[10px] font-black text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-100">
                    No: {s.teacherId}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-6 mb-4">
                <div className="w-20 h-20 rounded-3xl bg-slate-50 flex items-center justify-center text-4xl group-hover:scale-110 transition-transform duration-500">
                  {s.avatar || (role === 'teacher' ? '🧑‍🏫' : '👨‍🎓')}
                </div>
                <div>
                  <h3 className="text-xl font-black text-slate-900 tracking-tight group-hover:text-slate-900 transition-colors">{s.name}</h3>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                    {s.studentNumber} • {role === 'teacher' ? 'Öğretmen Hesabı' : s.grade}
                  </p>
                  {s.phone && <p className="text-xs font-bold text-emerald-500 mt-1">📱 {s.phone}</p>}
                </div>
              </div>

              {s.isBanned && s.banReason && (
                <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-100/70 px-4 py-3">
                  <p className="text-[10px] font-black uppercase tracking-widest text-rose-700">Ban Sebebi</p>
                  <p className="mt-2 text-xs font-bold text-rose-900 whitespace-pre-wrap">{s.banReason}</p>
                </div>
              )}

              <div className="space-y-2 mb-4">
                <div className="text-xs text-slate-400">
                  <span className="font-bold">Giriş Numarası:</span> {role === 'teacher' ? (s.teacherId || s.studentNumber) : s.studentNumber}
                </div>
                <div className="text-xs text-slate-400">
                  <span className="font-bold">Geçici Şifre:</span> {getTemporaryPasswordLabel(s)}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => handleEditClick(s)}
                  className="py-3 rounded-xl font-black text-[9px] uppercase tracking-widest transition-all active:scale-95 flex items-center justify-center gap-1 bg-blue-50 text-blue-500 hover:bg-blue-100"
                >
                  ✏️ Düzenle
                </button>
                <button
                  onClick={() => handleBanToggle(s)}
                  className={`py-3 rounded-xl font-black text-[9px] uppercase tracking-widest transition-all active:scale-95 flex items-center justify-center gap-1 ${
                    s.isBanned
                      ? 'bg-emerald-500 text-white shadow-lg'
                      : 'bg-rose-100 text-rose-600 hover:bg-rose-200'
                  }`}
                >
                  {s.isBanned ? '🔓 Aç' : '🚫 Ban'}
                </button>
                <button
                  onClick={() => confirm(`Bu ${role === 'teacher' ? 'öğretmeni' : 'öğrenciyi'} sistemden tamamen silmek istediğinize emin misiniz?`) && onDeleteStudent(s.id)}
                  className="py-3 rounded-xl font-black text-[9px] uppercase tracking-widest transition-all active:scale-95 flex items-center justify-center gap-1 bg-slate-100 text-slate-400 hover:bg-rose-500 hover:text-white"
                >
                  🗑️ Sil
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {banModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setBanModal(null)}>
          <div className="bg-white w-full max-w-lg rounded-[40px] p-8 animate-scale-up" onClick={e => e.stopPropagation()}>
            <h3 className="text-2xl font-black mb-2 text-center text-rose-700">Hesabı Banla</h3>
            <p className="text-center text-slate-400 text-xs font-bold uppercase tracking-widest mb-6">
              {banModal.student.name} için ban sebebi yazın
            </p>

            <div className="space-y-4">
              <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4">
                <p className="text-xs font-bold text-rose-800">
                  Bu kullanıcı sistemden çıkartılacak ve tekrar giriş yaptığında ban sebebini görecek.
                </p>
              </div>

              <textarea
                placeholder="Ban sebebini yazın..."
                className="w-full min-h-[140px] bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 focus:bg-white focus:border-rose-500 outline-none transition-all font-bold resize-none"
                value={banModal.reason}
                onChange={(e) => setBanModal(prev => (prev ? { ...prev, reason: e.target.value } : prev))}
              />
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setBanModal(null)}
                className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-2xl font-black uppercase tracking-widest text-xs"
              >
                İptal
              </button>
              <button
                onClick={handleConfirmBan}
                className="flex-1 py-4 bg-rose-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs shadow-lg shadow-rose-500/20"
              >
                Banla
              </button>
            </div>
          </div>
        </div>
      )}

      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setEditingStudent(null)}>
          <div className="bg-white w-full max-w-lg rounded-[40px] p-8 animate-scale-up" onClick={e => e.stopPropagation()}>
            <h3 className="text-2xl font-black mb-2 text-center">{(editingStudent.role || 'student') === 'teacher' ? 'Öğretmen Düzenle' : 'Öğrenci Düzenle'}</h3>
            <p className="text-center text-slate-400 text-xs font-bold uppercase tracking-widest mb-6">
              {(editingStudent.role || 'student') === 'teacher'
                ? `Giriş No: ${editingStudent.teacherId || editingStudent.studentNumber}`
                : 'Hesap bilgilerini güncelle'}
            </p>

            <div className="space-y-4">
              <input
                type="text"
                placeholder="Ad Soyad"
                className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 focus:bg-white focus:border-blue-500 outline-none transition-all font-bold"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              />
              <input
                type="text"
                placeholder={(editingStudent.role || 'student') === 'teacher' ? 'Öğretmen Numarası' : 'Okul Numarası'}
                className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 focus:bg-white focus:border-blue-500 outline-none transition-all font-bold"
                value={editForm.studentNumber}
                onChange={(e) => setEditForm({ ...editForm, studentNumber: e.target.value })}
              />
              {(editingStudent.role || 'student') === 'student' ? (
                <input
                  type="text"
                  placeholder="Sınıf"
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 focus:bg-white focus:border-blue-500 outline-none transition-all font-bold"
                  value={editForm.grade}
                  onChange={(e) => setEditForm({ ...editForm, grade: e.target.value })}
                />
              ) : (
                <input
                  type="text"
                  value="Öğretmen"
                  readOnly
                  className="w-full bg-slate-100 border-2 border-slate-100 rounded-2xl px-6 py-4 outline-none font-black text-slate-500"
                />
              )}
              <input
                type="tel"
                placeholder="Telefon Numarası"
                className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 focus:bg-white focus:border-blue-500 outline-none transition-all font-bold"
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
              />
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Yeni Geçici / Kalıcı Şifre (boş bırakılırsa değişmez)</label>
                <input
                  type="text"
                  placeholder="Yeni şifre belirle..."
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 focus:bg-white focus:border-blue-500 outline-none transition-all font-bold"
                  value={editForm.password}
                  onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                />
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => {
                  setEditingStudent(null);
                  setEditForm(EMPTY_EDIT_FORM);
                }}
                className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-2xl font-black uppercase tracking-widest text-xs"
              >
                İptal
              </button>
              <button
                onClick={handleSaveEdit}
                className="flex-1 py-4 bg-blue-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs shadow-lg shadow-blue-500/20"
              >
                Kaydet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentList;
