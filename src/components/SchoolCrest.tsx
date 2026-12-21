import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
import type { Book, Language } from '../types/library';

export function SchoolCrest({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M32 4L56 14V31C56 45.2 45.8 55.9 32 60C18.2 55.9 8 45.2 8 31V14L32 4Z"
        fill="#163A5F"
        stroke="#F4C542"
        strokeWidth="2.5"
      />
      <path
        d="M32 9.5L51 17.5V30.8C51 42.1 42.8 50.8 32 54.4C21.2 50.8 13 42.1 13 30.8V17.5L32 9.5Z"
        fill="#0F2B47"
        stroke="#F4C542"
        strokeWidth="0.9"
        strokeOpacity="0.6"
      />
      {/* Open Book */}
      <path
        d="M19 30.5C23.5 28.5 28.2 29.2 32 32.5C35.8 29.2 40.5 28.5 45 30.5V43C40.5 41 35.8 41.7 32 44.5C28.2 41.7 23.5 41 19 43V30.5Z"
        fill="#FFFFFF"
      />
      <path d="M32 32.5V44.5" stroke="#163A5F" strokeWidth="1.5" />
      {/* Gold Lotus Spire / Flame */}
      <path
        d="M32 15C30 18.8 29.2 21.6 32 25C34.8 21.6 34 18.8 32 15Z"
        fill="#F4C542"
      />
      <path
        d="M27.2 19.5C25.5 22 25.5 24.5 29.2 25.5C28 23.2 27.7 21.5 27.2 19.5Z"
        fill="#F4C542"
        fillOpacity="0.85"
      />
      <path
        d="M36.8 19.5C38.5 22 38.5 24.5 34.8 25.5C36 23.2 36.3 21.5 36.8 19.5Z"
        fill="#F4C542"
        fillOpacity="0.85"
      />
    </svg>
  );
}

const COVER_PALETTES: Record<string, { bg: string; accent: string; ink: string }> = {
  math: { bg: '#EAF3FA', accent: '#2563EB', ink: '#163A5F' },
  physics: { bg: '#163A5F', accent: '#F4C542', ink: '#FFFFFF' },
  chemistry: { bg: '#1B4965', accent: '#62B6CB', ink: '#FFFFFF' },
  biology: { bg: '#E8F5EF', accent: '#22A06B', ink: '#144D36' },
  khmer: { bg: '#163A5F', accent: '#F4C542', ink: '#FFFFFF' },
  english: { bg: '#EEF2FF', accent: '#2563EB', ink: '#163A5F' },
  history: { bg: '#4A3728', accent: '#F4C542', ink: '#FFF8EB' },
  geography: { bg: '#E6F2F2', accent: '#1D6B6B', ink: '#123D3D' },
  it: { bg: '#EAF3FA', accent: '#2563EB', ink: '#163A5F' },
  general: { bg: '#F4F6F9', accent: '#163A5F', ink: '#163A5F' },
};

export function BookCover({
  book,
  lang,
  className = 'w-12 h-16',
  compact = false,
}: {
  book: Partial<Book>;
  lang: Language;
  className?: string;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const theme = COVER_PALETTES[(book.coverTheme || 'general').toLowerCase()] || COVER_PALETTES.general;
  const displayTitle = (lang === 'km' && book.titleKm) ? book.titleKm : (book.title || 'Book');

  if (book.coverImage && !failed) {
    return (
      <div className={`${className} overflow-hidden rounded-md bg-slate-100 shrink-0`}>
        <img
          src={book.coverImage}
          alt={displayTitle}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${className} rounded-md shrink-0 flex flex-col justify-between p-2 select-none relative overflow-hidden border border-black/5`}
      style={{ backgroundColor: theme.bg, color: theme.ink }}
      aria-label={displayTitle}
    >
      <div
        className="w-full h-1 rounded-sm opacity-90"
        style={{ backgroundColor: theme.accent }}
      />
      {compact ? (
        <div className="flex-1 flex items-center justify-center">
          <BookOpen className="w-5 h-5 opacity-80" style={{ color: theme.accent }} />
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-end gap-1 pt-2">
          <p className="text-[11px] font-semibold leading-tight line-clamp-3">{displayTitle}</p>
          {book.bookCode && (
            <span className="text-[9px] tabular-nums opacity-70">{book.bookCode}</span>
          )}
        </div>
      )}
    </div>
  );
}
