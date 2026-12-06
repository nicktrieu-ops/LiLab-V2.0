import React, { useEffect, useRef, useState } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { Bell, X } from 'lucide-react';
import { db } from '../firebase';
import { biText } from '../i18n';
import type { AppNotification, LangCode } from '../types';

const KIND_EMOJI: Record<AppNotification['kind'], string> = { class: '📅', homework: '📚', promo: '🎁', payment: '💳', system: 'ℹ️' };

/** Bell in the portal header: reminders and announcements sent by the daily job. */
export const NotificationBell: React.FC<{ lang: LangCode; uid: string }> = ({ lang, uid }) => {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(50)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AppNotification);
        rows.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        setItems(rows);
      },
      () => setItems([])
    );
  }, [uid]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => wrapRef.current && !wrapRef.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const unread = items.filter((n) => !n.readAt).length;

  const markAllRead = () => {
    const now = new Date().toISOString();
    items.filter((n) => !n.readAt).forEach((n) => void updateDoc(doc(db, 'notifications', n.id), { readAt: now }).catch(() => undefined));
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open && unread) setTimeout(markAllRead, 1500);
        }}
        aria-expanded={open}
        aria-label={biText(lang, `Notifications${unread ? `, ${unread} new` : ''}`, `Thông báo${unread ? `, ${unread} mới` : ''}`)}
        className="relative p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-sun text-ink text-[10px] font-extrabold flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] max-h-[70vh] overflow-y-auto bg-white text-ink rounded-xl shadow-2xl border border-ink/10 z-[70]">
          <div className="sticky top-0 bg-white px-4 py-3 border-b border-ink/8 flex items-center justify-between">
            <span className="font-bold text-sm">{biText(lang, 'Notifications', 'Thông báo')}</span>
            <button type="button" onClick={() => setOpen(false)} aria-label={biText(lang, 'Close', 'Đóng')} className="p-1 rounded-md hover:bg-ink/5 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink/55">{biText(lang, 'Nothing yet. Class and homework reminders will appear here.', 'Chưa có thông báo. Nhắc lịch học và bài tập sẽ hiện ở đây.')}</p>
          ) : (
            <ul className="divide-y divide-ink/6">
              {items.map((n) => (
                <li key={n.id} className={`px-4 py-3 flex gap-3 ${n.readAt ? '' : 'bg-sun/10'}`}>
                  <span className="text-lg" aria-hidden="true">{KIND_EMOJI[n.kind] || '•'}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold">{biText(lang, n.titleEn || n.titleVi, n.titleVi)}</div>
                    <p className="text-xs text-ink/70 whitespace-pre-line">{biText(lang, n.bodyEn || n.bodyVi, n.bodyVi)}</p>
                    <div className="flex items-center gap-3 mt-1 text-[10px] text-ink/45">
                      {n.createdAt && <span>{new Date(n.createdAt).toLocaleString('vi-VN')}</span>}
                      {n.link && /^https:\/\//.test(n.link) && (
                        <a href={n.link} target="_blank" rel="noopener noreferrer" className="font-semibold text-lantern underline">
                          {biText(lang, 'Open', 'Mở')}
                        </a>
                      )}
                    </div>
                  </div>
                  <button type="button" onClick={() => void deleteDoc(doc(db, 'notifications', n.id)).catch(() => undefined)} aria-label={biText(lang, 'Dismiss', 'Xoá')} className="self-start p-1 rounded-md text-ink/35 hover:text-ink hover:bg-ink/5 cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
