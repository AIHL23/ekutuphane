
import React, { useState } from 'react';
import { Announcement } from '../types';

interface AnnouncementEditorProps {
  announcement: Announcement;
  onUpdate: (a: Announcement) => Promise<void>;
  onBack: () => void;
}

const AnnouncementEditor: React.FC<AnnouncementEditorProps> = ({ announcement, onUpdate, onBack }) => {
  const [title, setTitle] = useState(announcement.title);
  const [text, setText] = useState(announcement.text);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    await onUpdate({ id: 'announcement', title, text });
    setIsSaving(false);
    alert("Duyuru başarıyla güncellendi!");
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center gap-4">
        <button 
          onClick={onBack}
          className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-900 transition-all shadow-sm"
        >
          ←
        </button>
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Duyuru / Söz Yönetimi</h2>
          <p className="text-slate-400 text-sm font-medium">Tüm öğrencilerde görünecek olan duyuruyu buradan güncelleyin.</p>
        </div>
      </div>

      <div className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm ring-2 ring-emerald-500/10">
        <div className="space-y-6">
          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Duyuru Başlığı</label>
            <input 
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-5 py-3 focus:bg-white focus:border-emerald-500 outline-none transition-all font-bold shadow-sm"
              placeholder="Günün Sözü, Önemli Duyuru vb."
            />
          </div>
          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Duyuru Metni</label>
            <textarea 
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-5 py-4 focus:bg-white focus:border-emerald-500 outline-none transition-all font-medium shadow-sm h-48"
              placeholder="Öğrencilere iletmek istediğiniz mesajı buraya yazın..."
            />
          </div>
          <button 
            onClick={handleSave}
            disabled={isSaving}
            className="w-full py-5 bg-emerald-600 text-white rounded-[24px] font-black uppercase tracking-widest text-xs shadow-xl shadow-emerald-100 hover:bg-emerald-700 transition-all active:scale-[0.98] disabled:opacity-50"
          >
            {isSaving ? 'GÜNCELLENİYOR...' : 'SİSTEM GENELİNDE YAYINLA'}
          </button>
        </div>
      </div>

      <div className="bg-slate-50 p-8 rounded-[40px] border border-slate-100">
        <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Önizleme</h4>
        <div className="bg-emerald-500 text-white p-8 rounded-3xl shadow-lg relative overflow-hidden">
          <h3 className="text-xl font-black mb-2">{title || 'Başlık Yok'}</h3>
          <p className="text-sm italic opacity-90 leading-relaxed">"{text || 'Metin girilmedi.'}"</p>
          <div className="absolute top-0 right-0 p-4 opacity-10 text-6xl">📢</div>
        </div>
      </div>
    </div>
  );
};

export default AnnouncementEditor;
