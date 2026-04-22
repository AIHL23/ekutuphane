
import React from 'react';
import { View } from '../types';

interface SidebarProps {
  activeView: View;
  onViewChange: (view: View) => void;
  onLogout: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ activeView, onViewChange, onLogout }) => {
  const menuGroups = [
    {
      label: 'Yönetim',
      items: [
        { id: 'dashboard', icon: '📊', label: 'Özet' },
        { id: 'books', icon: '📚', label: 'Kitaplar' },
        { id: 'students', icon: '🎓', label: 'Öğrenciler' },
        { id: 'loans', icon: '🔄', label: 'Ödünç İşlemleri' },
      ]
    },
    {
      label: 'İçerik & Moderasyon',
      items: [
        { id: 'moderation', icon: '🛡️', label: 'Denetim Masası' },
        { id: 'announcements', icon: '📢', label: 'Duyurular' },
      ]
    },
    {
      label: 'Sistem',
      items: [
        { id: 'ai-assistant', icon: '✨', label: 'AI Danışman' },
      ]
    }
  ];

  return (
    <aside className="hidden lg:flex flex-col w-72 bg-white border-r border-slate-100 h-screen sticky top-0 overflow-y-auto custom-scrollbar">
      <div className="p-8">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-2xl bg-slate-900 flex items-center justify-center text-white font-black shadow-lg shadow-slate-200">A</div>
          <div>
            <h1 className="text-sm font-black tracking-tight text-slate-900">EMAİHL ADMIN</h1>
            <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">Kontrol Paneli</p>
          </div>
        </div>

        <nav className="space-y-8">
          {menuGroups.map((group, idx) => (
            <div key={idx}>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-4 ml-4">{group.label}</p>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => onViewChange(item.id as View)}
                    className={`w-full flex items-center gap-4 px-4 py-3.5 rounded-2xl transition-all font-bold text-sm ${
                      activeView === item.id 
                        ? 'bg-slate-900 text-white shadow-xl shadow-slate-200 translate-x-2' 
                        : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="text-xl">{item.icon}</span>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="mt-auto p-8">
        <button 
          onClick={onLogout}
          className="w-full flex items-center gap-4 px-4 py-4 rounded-2xl bg-rose-50 text-rose-600 font-black text-xs uppercase tracking-widest hover:bg-rose-100 transition-all active:scale-95"
        >
          <span>🚪</span> Güvenli Çıkış
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
