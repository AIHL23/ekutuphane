
import React, { useState, useRef } from 'react';
import { Book } from '../types';
import { extractBookDetailsFromImage } from '../services/geminiService';

interface BookListProps {
  books: Book[];
  onAddBook: (book: Book) => Promise<void>;
  onDeleteBook: (id: string) => Promise<void>;
  onUpdateBook: (book: Book) => Promise<void>;
  onBack: () => void;
}

const BookList: React.FC<BookListProps> = ({ books, onAddBook, onDeleteBook, onUpdateBook, onBack }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Available' | 'Loaned'>('All');
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [newBook, setNewBook] = useState<Partial<Book>>({
    title: '', author: '', isbn: '', category: 'Roman', publisher: '', pageCount: 0, coverImage: '', chapters: [], description: ''
  });

  const filteredBooks = books.filter(b => {
    const matchesSearch = b.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         b.author.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'All' || b.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const startCamera = async () => {
    setIsCameraActive(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      alert("Kameraya ulaşılamadı. İzinleri kontrol edin.");
      setIsCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
    }
    setIsCameraActive(false);
  };

  const captureAndScan = async () => {
    if (!videoRef.current || !canvasRef.current) return;
    
    setIsScanning(true);
    const context = canvasRef.current.getContext('2d');
    if (context) {
      // 400 Hatalarını önlemek için MAX_SIZE 800px yapıldı (Daha stabil)
      const MAX_SIZE = 800;
      let width = videoRef.current.videoWidth;
      let height = videoRef.current.videoHeight;
      
      if (width > MAX_SIZE) {
        height = Math.round((height * MAX_SIZE) / width);
        width = MAX_SIZE;
      }

      canvasRef.current.width = width;
      canvasRef.current.height = height;
      context.drawImage(videoRef.current, 0, 0, width, height);
      
      // JPEG kalitesi %75 yapılarak dosya boyutu küçültüldü
      const base64Image = canvasRef.current.toDataURL('image/jpeg', 0.75).split(',')[1];
      
      const details = await extractBookDetailsFromImage(base64Image);
      
      if (details && details.title) {
        if (editingBook) {
          setEditingBook({
            ...editingBook,
            title: details.title || editingBook.title,
            author: details.author || editingBook.author,
            isbn: details.isbn || editingBook.isbn,
            publisher: details.publisher || editingBook.publisher,
            category: details.category || editingBook.category
          });
        } else {
          setNewBook(prev => ({
            ...prev,
            title: details.title || prev.title,
            author: details.author || prev.author,
            isbn: details.isbn || prev.isbn,
            publisher: details.publisher || prev.publisher,
            category: details.category || prev.category
          }));
        }
        stopCamera();
      } else {
        alert("Kitap tespit edilemedi veya bir hata oluştu. Lütfen ışıklı bir ortamda tekrar deneyin.");
      }
    }
    setIsScanning(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const bookData = editingBook || newBook;
    if (!bookData.title) return;
    
    setIsSubmitting(true);
    if (editingBook) {
      await onUpdateBook({
        ...editingBook,
        coverImage: editingBook.coverImage || '',
        coverEmoji: editingBook.coverEmoji || '📖'
      });
    } else {
      await onAddBook({
        id: Date.now().toString(),
        title: newBook.title!,
        author: newBook.author || 'Bilinmiyor',
        isbn: newBook.isbn || 'ISBN-YOK',
        category: newBook.category || 'Roman',
        addedDate: new Date().toISOString().split('T')[0],
        publisher: newBook.publisher || '-',
        pageCount: Number(newBook.pageCount) || 0,
        status: 'Available',
        coverImage: newBook.coverImage || '',
        coverEmoji: newBook.coverEmoji || '📖',
        chapters: [],
        description: ''
      });
    }
    setIsSubmitting(false);
    handleCloseModal();
  };

  const handleEdit = (book: Book) => {
    setEditingBook(book);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    stopCamera();
    setIsModalOpen(false);
    setEditingBook(null);
    setNewBook({ title: '', author: '', isbn: '', category: 'Roman', publisher: '', pageCount: 0, coverImage: '', chapters: [], description: '' });
  };

  // Resim yükleme fonksiyonu
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, isEditing: boolean) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    if (file.size > 2 * 1024 * 1024) {
      alert('Resim boyutu 2MB\'dan küçük olmalıdır!');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (isEditing && editingBook) {
        setEditingBook({ ...editingBook, coverImage: base64 });
      } else {
        setNewBook({ ...newBook, coverImage: base64 });
      }
    };
    reader.readAsDataURL(file);
  };

  // Emoji seçenekleri
  const coverEmojis = ['📖', '📚', '✍️', '🎭', '💫', '🌟', '🚀', '💎', '🔮', '🏰', '🌈', '🔥', '📕', '📗', '📘', '📙'];

  return (
    <div className="space-y-6">
      <canvas ref={canvasRef} className="hidden" />
      
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-900 transition-all">←</button>
          <h2 className="text-2xl font-bold text-slate-800">Kitap Envanteri</h2>
        </div>
        
        <div className="flex flex-col md:flex-row gap-4 w-full md:w-auto">
          {/* Durum Filtreleme Tuşları */}
          <div className="flex bg-white p-1 rounded-2xl border border-slate-100 shadow-sm">
            <button 
              onClick={() => setStatusFilter('All')}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${statusFilter === 'All' ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-400 hover:text-slate-600'}`}
            >
              Tümü
            </button>
            <button 
              onClick={() => setStatusFilter('Available')}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${statusFilter === 'Available' ? 'bg-emerald-600 text-white shadow-lg' : 'text-slate-400 hover:text-emerald-600'}`}
            >
              Rafta
            </button>
            <button 
              onClick={() => setStatusFilter('Loaned')}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${statusFilter === 'Loaned' ? 'bg-amber-500 text-white shadow-lg' : 'text-slate-400 hover:text-amber-600'}`}
            >
              Ödünçte
            </button>
          </div>

          <div className="flex gap-2">
            <input 
              type="text" 
              placeholder="İsim veya yazar ara..."
              className="flex-1 md:w-64 px-4 py-2.5 bg-white border border-slate-200 rounded-2xl outline-none focus:border-emerald-500 shadow-sm transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <button 
              onClick={() => setIsModalOpen(true)}
              className="bg-emerald-600 text-white px-6 py-2.5 rounded-2xl font-black shadow-lg shadow-emerald-100 flex items-center gap-2"
            >
              <span>➕</span>
              <span className="hidden sm:inline">Yeni Kitap</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
        {filteredBooks.length > 0 ? filteredBooks.map((book) => (
          <div key={book.id} className="bg-white p-6 md:p-8 rounded-[32px] md:rounded-[40px] shadow-sm border border-slate-100 hover:shadow-2xl hover:-translate-y-1 md:hover:-translate-y-2 transition-all group relative overflow-hidden">
            <div className="absolute -right-4 -top-4 w-16 h-16 md:w-20 md:h-20 bg-emerald-50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></div>
            
            <div className="flex justify-between items-start mb-4 md:mb-6 relative z-10">
              <div className={`w-14 h-18 md:w-16 md:h-20 rounded-[16px] md:rounded-[20px] flex items-center justify-center text-2xl md:text-3xl shadow-xl transition-transform group-hover:scale-110 overflow-hidden ${
                (book.coverImage || book.coverEmoji) 
                  ? 'bg-transparent' 
                  : (book.status === 'Available' ? 'bg-emerald-50 text-emerald-600 shadow-emerald-100' : 'bg-amber-50 text-amber-600 shadow-amber-100')
              }`}>
                {book.coverImage ? (
                  <img src={book.coverImage} alt={book.title} className="w-full h-full object-cover" />
                ) : (
                  book.coverEmoji || '📖'
                )}
              </div>
              <div className="flex gap-2">
                <button onClick={() => handleEdit(book)} className="text-slate-200 hover:text-emerald-500 transition-colors p-2 text-xl">✏️</button>
                <button onClick={() => onDeleteBook(book.id)} className="text-slate-200 hover:text-rose-500 transition-colors p-2 text-xl">🗑️</button>
              </div>
            </div>
            
            <div className="mb-4 md:mb-6 relative z-10">
              <h4 className="text-lg md:text-xl font-black text-slate-800 leading-tight mb-2 group-hover:text-emerald-600 transition-colors line-clamp-2">{book.title}</h4>
              <p className="text-sm font-bold text-slate-500 mb-3">{book.author}</p>
              <div className="flex flex-wrap gap-2">
                <span className={`text-[9px] md:text-[10px] px-2.5 py-1 rounded-full font-black uppercase tracking-widest border ${
                  book.status === 'Available' ? 'bg-emerald-50 text-emerald-600 border-emerald-100/50' : 'bg-amber-50 text-amber-600 border-amber-100/50'
                }`}>
                  {book.status === 'Available' ? 'Rafta' : 'Ödünçte'}
                </span>
                <span className="text-[9px] md:text-[10px] bg-slate-50 text-slate-500 px-2.5 py-1 rounded-full font-black uppercase tracking-widest border border-slate-100/50 font-mono">
                  ISBN: {book.isbn}
                </span>
              </div>
            </div>
            
            <div className="pt-4 md:pt-6 border-t border-slate-50 relative z-10 flex items-center justify-between">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                {book.category}
              </span>
              <span className="text-[10px] font-bold text-slate-300">
                {book.addedDate}
              </span>
            </div>
          </div>
        )) : (
          <div className="col-span-full py-20 text-center text-slate-300 italic font-medium">Aranan kriterlerde kitap bulunamadı.</div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-end md:items-center justify-center z-50 p-2 md:p-4 overflow-y-auto">
          <div className="bg-white rounded-t-3xl md:rounded-[32px] w-full max-w-2xl shadow-2xl relative max-h-[90vh] overflow-y-auto flex flex-col">
            <button onClick={handleCloseModal} className="absolute top-3 right-3 md:top-6 md:right-6 w-8 h-8 md:w-10 md:h-10 flex items-center justify-center bg-slate-50 rounded-full text-slate-400 hover:text-slate-600 text-lg md:text-xl z-10">✕</button>
            <div className="p-4 md:p-8 pb-0">
            <h3 className="text-lg md:text-2xl font-black text-slate-800 mb-3 md:mb-6 tracking-tight pr-8">
              {editingBook ? 'Kitabı Düzenle' : 'Yeni Kitap Ekle'}
            </h3>

            {/* Kamera kısmı - sadece yeni kitap eklerken göster */}
            {!editingBook && (
              <div className="mb-4 md:mb-6 relative rounded-2xl overflow-hidden bg-slate-900 aspect-video flex items-center justify-center border-4 border-slate-50 shadow-inner">
                {isCameraActive ? (
                  <>
                    <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
                    <div className="absolute bottom-3 md:bottom-6 flex gap-2 md:gap-3">
                      <button onClick={captureAndScan} disabled={isScanning} className="bg-emerald-600 text-white px-4 md:px-8 py-2 md:py-3 rounded-xl md:rounded-2xl font-black text-xs md:text-sm shadow-xl disabled:opacity-50 active:scale-95 transition-all">
                        {isScanning ? 'TANIYOR...' : '📷 OKUT'}
                      </button>
                      <button onClick={stopCamera} className="bg-white/20 hover:bg-white/30 text-white px-3 md:px-6 py-2 md:py-3 rounded-xl md:rounded-2xl font-bold text-xs md:text-sm transition-all">Kapat</button>
                    </div>
                  </>
                ) : (
                  <div className="text-center p-4 md:p-10">
                    <div className="text-3xl md:text-5xl mb-2 md:mb-4">📷</div>
                    <button onClick={startCamera} className="bg-white text-slate-900 px-6 md:px-10 py-2 md:py-4 rounded-xl md:rounded-2xl font-black text-xs md:text-sm shadow-xl hover:bg-slate-50 transition-all">KAMERAYI AÇ</button>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3 md:space-y-5 px-4 md:px-8 pb-4 md:pb-8">
              {/* Kapak Resmi / Emoji Seçimi */}
              <div className="mb-4 md:mb-6">
                <label className="block text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Kapak</label>
                <div className="flex gap-3 items-start">
                  {/* Resim Yükleme */}
                  <div className="relative">
                    <input 
                      type="file" 
                      accept="image/*"
                      ref={fileInputRef}
                      className="hidden"
                      onChange={(e) => handleImageUpload(e, !!editingBook)}
                    />
                    <button 
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className={`w-16 h-20 rounded-xl border-2 border-dashed flex items-center justify-center text-2xl transition-all ${
                        (editingBook?.coverImage || newBook.coverImage) 
                          ? 'border-emerald-500 bg-emerald-50' 
                          : 'border-slate-300 hover:border-emerald-500'
                      }`}
                    >
                      {(editingBook?.coverImage || newBook.coverImage) ? (
                        <img src={editingBook?.coverImage || newBook.coverImage} alt="Kapak" className="w-full h-full object-cover rounded-xl" />
                      ) : (
                        '📷'
                      )}
                    </button>
                  </div>
                  
                  {/* Emoji Seçimi */}
                  <div className="flex gap-1 flex-wrap flex-1 min-w-0">
                    {coverEmojis.map(emoji => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          if (editingBook) {
                            setEditingBook({ ...editingBook, coverImage: '', coverEmoji: emoji });
                          } else {
                            setNewBook({ ...newBook, coverImage: '', coverEmoji: emoji });
                          }
                        }}
                        className={`w-8 h-8 rounded-lg text-lg hover:scale-110 transition-transform ${
                          (editingBook?.coverEmoji || newBook.coverEmoji) === emoji ? 'bg-emerald-500 text-white' : ''
                        }`}
                        title={emoji}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-[8px] text-slate-400 mt-1">Resim yükle veya emoji seç</p>
              </div>

              <div className="space-y-3 md:space-y-4">
                <div>
                  <label className="block text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 md:mb-2">Eser Adı</label>
                  <input 
                    type="text" required placeholder="Kitap İsmi" 
                    className="w-full bg-slate-50 border-2 border-slate-50 rounded-xl md:rounded-2xl px-3 md:px-5 py-2.5 md:py-4 focus:bg-white focus:border-emerald-500 outline-none font-bold text-sm md:text-base transition-all shadow-sm" 
                    value={editingBook ? editingBook.title : newBook.title} 
                    onChange={(e) => editingBook ? setEditingBook({...editingBook, title: e.target.value}) : setNewBook({...newBook, title: e.target.value})} 
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
                  <div>
                    <label className="block text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 md:mb-2">Yazar</label>
                    <input 
                      type="text" placeholder="Yazar Adı" 
                      className="w-full bg-slate-50 border-2 border-slate-50 rounded-xl md:rounded-2xl px-3 md:px-5 py-2.5 md:py-4 focus:bg-white focus:border-emerald-500 outline-none font-bold text-sm md:text-base transition-all shadow-sm" 
                      value={editingBook ? editingBook.author : newBook.author} 
                      onChange={(e) => editingBook ? setEditingBook({...editingBook, author: e.target.value}) : setNewBook({...newBook, author: e.target.value})} 
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 md:mb-2">Tür</label>
                    <select 
                      className="w-full bg-slate-50 border-2 border-slate-50 rounded-xl md:rounded-2xl px-3 md:px-5 py-2.5 md:py-4 focus:bg-white focus:border-emerald-500 outline-none font-bold text-sm md:text-base transition-all shadow-sm"
                      value={editingBook ? editingBook.category : newBook.category}
                      onChange={(e) => editingBook ? setEditingBook({...editingBook, category: e.target.value}) : setNewBook({...newBook, category: e.target.value})}
                    >
                      <option value="Roman">Roman</option>
                      <option value="Tarih">Tarih</option>
                      <option value="Bilim">Bilim</option>
                      <option value="Felsefe">Felsefe</option>
                      <option value="Din">Din</option>
                      <option value="Sanat">Sanat</option>
                      <option value="Edebiyat">Edebiyat</option>
                      <option value="Kişisel Gelişim">Kişisel Gelişim</option>
                      <option value="Diğer">Diğer</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 md:mb-2">ISBN</label>
                  <input 
                    type="text" placeholder="978..." 
                    className="w-full bg-slate-50 border-2 border-slate-50 rounded-xl md:rounded-2xl px-3 md:px-5 py-2.5 md:py-4 focus:bg-white focus:border-emerald-500 outline-none font-mono text-sm md:text-base shadow-sm" 
                    value={editingBook ? editingBook.isbn : newBook.isbn} 
                    onChange={(e) => editingBook ? setEditingBook({...editingBook, isbn: e.target.value}) : setNewBook({...newBook, isbn: e.target.value})} 
                  />
                </div>
              </div>
              <div className="sticky bottom-0 -mx-4 md:-mx-8 mt-2 border-t border-slate-100 bg-white/95 backdrop-blur-sm px-4 md:px-8 py-3 md:py-4">
                <div className="flex gap-2 md:gap-4">
                  <button type="button" onClick={handleCloseModal} className="flex-1 px-3 md:px-6 py-3 md:py-5 bg-slate-100 text-slate-600 rounded-xl md:rounded-2xl font-black uppercase tracking-widest text-[9px] md:text-[10px] hover:bg-slate-200 transition-all">
                    İPTAL
                  </button>
                  <button type="submit" disabled={isSubmitting} className="flex-[2] px-3 md:px-6 py-3 md:py-5 bg-emerald-600 text-white rounded-xl md:rounded-2xl font-black uppercase tracking-widest text-[9px] md:text-[10px] shadow-xl shadow-emerald-100 hover:bg-emerald-700 transition-all active:scale-95 disabled:opacity-50">
                    {editingBook ? 'GÜNCELLE' : 'KAYDET'}
                  </button>
                </div>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      <style>{`@keyframes scan { 0% { top: 0; } 100% { top: 100%; } }`}</style>
    </div>
  );
};

export default BookList;
