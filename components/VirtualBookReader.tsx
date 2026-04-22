import React, { useState } from 'react';
import { VirtualBook, VirtualBookChapter } from '../types';

interface Props {
  book: VirtualBook;
  onClose: () => void;
}

const VirtualBookReader: React.FC<Props> = ({ book, onClose }) => {
  const [currentChapterIndex, setCurrentChapterIndex] = useState(0);

  const currentChapter = book.chapters[currentChapterIndex];

  if (!currentChapter) {
    return (
      <div className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-4">
        <div className="bg-white dark:bg-slate-950 rounded-3xl p-8 text-center max-w-md w-full">
          <h3 className="text-2xl font-black mb-4">{book.title}</h3>
          <p className="opacity-75 mb-8">Henüz bölüm yok. Yazar bölüm eklesin!</p>
          <button onClick={onClose} className="px-6 py-3 bg-slate-200 dark:bg-slate-800 rounded-2xl font-bold text-sm">
            Geri Dön
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[70] bg-black/90">
      {/* Header */}
      <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between">
        <button onClick={onClose} className="p-2 rounded-full bg-black/30 backdrop-blur-sm text-white">
          ← Geri
        </button>
        <h2 className="font-black text-xl text-white drop-shadow-lg">
          {book.title}
        </h2>
        <div className="w-10" />
      </div>

      {/* Progress */}
      <div className="absolute top-20 left-4 right-4 z-20">
        <div className="flex items-center gap-2 bg-black/30 backdrop-blur-sm px-4 py-2 rounded-full text-white">
          <div className="text-sm font-bold">{currentChapterIndex + 1} / {book.chapters.length}</div>
          <div className="flex-1 h-2 bg-black/50 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-purple-400 to-pink-400" style={{ width: `${((currentChapterIndex + 1) / book.chapters.length) * 100}%` }} />
          </div>
        </div>
      </div>

      {/* Chapter List Sidebar */}
      <div className="absolute left-0 top-0 bottom-0 w-64 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl shadow-2xl p-4 overflow-y-auto z-10">
        <h3 className="font-black text-lg mb-4 text-slate-800 dark:text-slate-200 pb-4 border-b border-slate-200 dark:border-slate-700">İçindekiler</h3>
        <div className="space-y-3">
          {book.chapters.map((chapter, i) => (
            <button
              key={chapter.id}
              onClick={() => setCurrentChapterIndex(i)}
              className={`w-full text-left p-3 rounded-2xl transition-all text-sm font-medium ${
                i === currentChapterIndex 
                  ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-lg font-black' 
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <div className="flex items-center gap-3 mb-1">
                <span className="w-8 h-8 bg-slate-200 dark:bg-slate-800 rounded-xl flex items-center justify-center text-xs font-bold text-slate-600 dark:text-slate-400">
                  {i+1}
                </span>
                <span className="font-bold line-clamp-1">{chapter.title}</span>
              </div>
              <p className="text-xs opacity-75 line-clamp-1">{chapter.wordCount} kelime • {chapter.readTime}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Content Area */}
      <div className="ml-64 p-8 prose dark:prose-invert max-w-none mx-auto max-h-screen overflow-y-auto">
        <article className="prose-headings:font-black prose-headings:text-slate-900 dark:prose-headings:text-slate-100">
          <h1 className="text-3xl font-black mb-8 drop-shadow-lg">{currentChapter.title}</h1>
          <div className="prose prose-lg max-w-none">
            <p className="whitespace-pre-wrap leading-relaxed text-justify text-lg">{currentChapter.content}</p>
          </div>
        </article>
      </div>
    </div>
  );
};

export default VirtualBookReader;