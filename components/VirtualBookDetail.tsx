import React, { useState } from 'react';
import { VirtualBook, VirtualBookChapter } from '../types';
import { storageService } from '../services/storageService';

interface Props {
  book: VirtualBook;
  onClose: () => void;
  onUpdateBook: (book: VirtualBook) => void;
}

const VirtualBookDetail: React.FC<Props> = ({ book, onClose, onUpdateBook }) => {
  const [editing, setEditing] = useState(false);
  const [localBook, setLocalBook] = useState(book);
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [newChapterContent, setNewChapterContent] = useState('');
  const [selectedChapter, setSelectedChapter] = useState<VirtualBookChapter | null>(null);

  const addChapter = async () => {
    if (!newChapterTitle.trim()) return;
    const newChapter: VirtualBookChapter = {
      id: Date.now().toString(),
      title: newChapterTitle,
      content: newChapterContent,
      pageNumber: localBook.chapters.length + 1,
      wordCount: newChapterContent.split(' ').length,
      readTime: Math.ceil(newChapterContent.split(' ').length / 200) + 'dk',
      createdAt: new Date().toISOString(),
      isDraft: false,
      views: 0
    };
    const updatedBook = { ...localBook, chapters: [...localBook.chapters, newChapter] };
    setLocalBook(updatedBook);
    await storageService.updateVirtualBook(updatedBook);
    onUpdateBook(updatedBook);
    setNewChapterTitle('');
    setNewChapterContent('');
  };

  const updateBookInfo = async () => {
    await storageService.updateVirtualBook(localBook);
    onUpdateBook(localBook);
    setEditing(false);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl animate-scale-up">
        {/* Header */}
        <div className="sticky top-0 bg-white dark:bg-slate-900 z-10 border-b dark:border-slate-800 p-6 rounded-t-3xl">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-2xl font-black">{localBook.title}</h2>
            <div className="flex gap-2">
              <button
                onClick={editing ? updateBookInfo : () => setEditing(true)}
                className="px-4 py-2 bg-blue-500 text-white rounded-2xl text-sm font-bold"
              >
                {editing ? 'Kaydet' : 'Düzenle'}
              </button>
              <button onClick={onClose} className="px-4 py-2 bg-slate-200 dark:bg-slate-800 rounded-2xl text-sm font-bold">Kapat</button>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Cover & Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-1">
              <div className={`w-full h-64 rounded-3xl overflow-hidden shadow-xl ${localBook.coverImage ? '' : 'bg-gradient-to-br from-purple-400 to-pink-400 flex items-center justify-center text-7xl font-black'}`}>
                {localBook.coverImage ? (
                  <img src={localBook.coverImage} className="w-full h-full object-cover" />
                ) : (
                  localBook.coverEmoji
                )}
              </div>
              {editing && (
                <input 
                  type="file" 
                  accept="image/*" 
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = (ev) => setLocalBook({...localBook, coverImage: ev.target?.result as string});
                      reader.readAsDataURL(file);
                    }
                  }}
                  className="mt-3 w-full p-3 border-2 border-dashed rounded-2xl text-xs file:bg-blue-500 file:text-white file:rounded-xl file:w-full file:py-2 file:font-bold hover:file:shadow-lg"
                />
              )}
            </div>

            {/* Info */}
            <div className="md:col-span-2 space-y-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wide opacity-75 block mb-2">Roman İsmi</label>
                {editing ? (
                  <input 
                    value={localBook.title}
                    onChange={(e) => setLocalBook({...localBook, title: e.target.value})}
                    className="w-full p-3 border rounded-xl text-lg font-black focus:border-blue-500 outline-none"
                  />
                ) : (
                  <h1 className="text-2xl font-black">{localBook.title}</h1>
                )}
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-wide opacity-75 block mb-2">Açıklama</label>
                {editing ? (
                  <textarea 
                    value={localBook.description || ''}
                    onChange={(e) => setLocalBook({...localBook, description: e.target.value})}
                    className="w-full h-24 p-3 border rounded-xl focus:border-blue-500 outline-none resize-none"
                  />
                ) : (
                  <p className="text-sm opacity-90 leading-relaxed">{localBook.description}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wide opacity-75 block mb-1">Tür</label>
                  {editing ? (
                    <select 
                      value={localBook.genre || ''}
                      onChange={(e) => setLocalBook({...localBook, genre: e.target.value})}
                      className="w-full p-3 border rounded-xl text-sm font-bold focus:border-blue-500"
                    >
                      <option value="">Tür Seç</option>
                      <option value="aşk">Aşk</option>
                      <option value="fantastik">Fantastik</option>
                      <option value="bilim-kurgu">Bilim Kurgu</option>
                    </select>
                  ) : (
                    <span className="px-3 py-1 bg-gradient-to-r from-blue-100 to-indigo-100 text-blue-700 text-sm font-bold rounded-xl">
                      {localBook.genre || 'Belirtilmemiş'}
                    </span>
                  )}
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wide opacity-75 block mb-1">Durum</label>
                  <span className={`px-3 py-1 rounded-xl text-sm font-bold text-white text-xs uppercase tracking-wider ${
                    localBook.status === 'published' ? 'bg-emerald-500' : 'bg-blue-500'
                  }`}>
                    {localBook.status}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 p-6 bg-slate-50 dark:bg-slate-800 rounded-3xl">
            <div className="text-center">
              <div className="text-2xl font-black text-slate-700 dark:text-slate-300">{localBook.views}</div>
              <div className="text-xs uppercase tracking-wide opacity-75">Görüntülenme</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-black text-red-500">{localBook.likes.length}</div>
              <div className="text-xs uppercase tracking-wide opacity-75">Beğeni</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-black text-emerald-500">{localBook.readCount}</div>
              <div className="text-xs uppercase tracking-wide opacity-75">Okunma</div>
            </div>
          </div>

          {/* Chapters List */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-black">Bölümler ({localBook.chapters.length})</h3>
              {editing && (
                <div className="flex gap-3 p-3 bg-slate-100 dark:bg-slate-800 rounded-2xl">
                  <input 
                    placeholder="Bölüm başlığı..."
                    className="flex-1 px-3 py-2 rounded-xl text-sm border bg-white dark:bg-slate-900 focus:border-blue-500 outline-none"
                    value={newChapterTitle}
                    onChange={(e) => setNewChapterTitle(e.target.value)}
                  />
                  <input 
                    placeholder="İlk cümle..."
                    className="w-32 px-3 py-2 rounded-xl text-sm border bg-white dark:bg-slate-900 focus:border-blue-500 outline-none"
                    value={newChapterContent}
                    onChange={(e) => setNewChapterContent(e.target.value)}
                  />
                  <button 
                    onClick={addChapter} 
                    disabled={!newChapterTitle.trim()}
                    className="px-4 py-2 bg-emerald-500 text-white rounded-xl font-bold text-sm disabled:opacity-50 whitespace-nowrap"
                  >
                    ➕ Ekle
                  </button>
                </div>
              )}
            </div>
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {localBook.chapters.map((chapter, i) => (
                <div key={chapter.id} className="group flex items-center gap-4 p-4 rounded-2xl border hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-all" onClick={() => setSelectedChapter(chapter)}>
                  <div className="w-10 h-10 bg-gradient-to-r from-emerald-400 to-teal-500 rounded-2xl flex items-center justify-center text-lg font-black text-white shrink-0">
                    {i+1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-bold text-sm line-clamp-1">{chapter.title}</h4>
                    <p className="text-xs opacity-75 line-clamp-1">{chapter.content.substring(0,100)}...</p>
                    <div className="flex items-center gap-4 text-[10px] opacity-60 mt-1">
                      <span>{chapter.wordCount} kelime</span>
                      <span>{chapter.readTime}</span>
                    </div>
                  </div>
                  <div className="opacity-0 group-hover:opacity-100 transition-all">
                    <span className="text-emerald-500 text-sm font-bold">Okuyun</span>
                  </div>
                </div>
              ))}
              {editing && (
                <div className="p-4 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl text-center hover:border-blue-400 transition-all">
                  <button className="text-sm font-bold text-slate-500 dark:text-slate-400 hover:text-blue-500">
                    ➕ {localBook.chapters.length + 1}. Bölümü Ekle
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        {selectedChapter && (
          <div className="border-t dark:border-slate-800 p-6 bg-slate-50 dark:bg-slate-950/40">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-black">{selectedChapter.title}</h3>
              <button
                onClick={() => setSelectedChapter(null)}
                className="px-3 py-1 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold"
              >
                Kapat
              </button>
            </div>
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{selectedChapter.content}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default VirtualBookDetail;