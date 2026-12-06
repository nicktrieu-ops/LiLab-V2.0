import React, { useEffect, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { biText } from '../i18n';
import type { LangCode, NotificationPrefs } from '../types';

const DEFAULTS: Required<NotificationPrefs> = { classReminders: true, homeworkReminders: true, promotions: true, channelZalo: true, channelEmail: true };

/** Settings card: which reminders a family receives and on which channels. */
export const NotificationPrefsCard: React.FC<{ lang: LangCode; uid: string }> = ({ lang, uid }) => {
  const [prefs, setPrefs] = useState<Required<NotificationPrefs>>(DEFAULTS);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  useEffect(() => {
    getDoc(doc(db, 'notification_prefs', uid))
      .then((snap) => snap.exists() && setPrefs({ ...DEFAULTS, ...(snap.data() as NotificationPrefs) }))
      .catch(() => undefined);
  }, [uid]);

  const toggle = async (k: keyof NotificationPrefs) => {
    const next = { ...prefs, [k]: !prefs[k] };
    setPrefs(next);
    setStatus('saving');
    try {
      await setDoc(doc(db, 'notification_prefs', uid), { ...next, updatedAt: serverTimestamp() });
      setStatus('saved');
      setTimeout(() => setStatus('idle'), 1500);
    } catch {
      setStatus('error');
    }
  };

  const Row: React.FC<{ k: keyof NotificationPrefs; en: string; vi: string }> = ({ k, en, vi }) => (
    <label className="flex items-center justify-between gap-3 py-1.5 text-sm text-ink cursor-pointer">
      <span>{biText(lang, en, vi)}</span>
      <input type="checkbox" role="switch" checked={prefs[k]} onChange={() => void toggle(k)} className="w-5 h-5 accent-[var(--color-lantern)] cursor-pointer" />
    </label>
  );

  return (
    <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-ink">{biText(lang, 'Reminders & messages', 'Nhắc nhở & tin nhắn')}</h3>
        <span role="status" className="text-[11px] text-ink/55">
          {status === 'saving' ? biText(lang, 'Saving…', 'Đang lưu…') : status === 'saved' ? biText(lang, 'Saved', 'Đã lưu') : status === 'error' ? biText(lang, 'Could not save', 'Chưa lưu được') : ''}
        </span>
      </div>
      <Row k="classReminders" en="Remind me the evening before a class" vi="Nhắc tôi tối hôm trước buổi học" />
      <Row k="homeworkReminders" en="Remind me when homework is due" vi="Nhắc tôi khi bài tập sắp đến hạn" />
      <Row k="promotions" en="News and special offers" vi="Tin tức và ưu đãi" />
      <div className="pt-2 mt-1 border-t border-ink/8 text-xs font-semibold text-ink/60">{biText(lang, 'Also send to', 'Gửi thêm qua')}</div>
      <Row k="channelZalo" en="Zalo" vi="Zalo" />
      <Row k="channelEmail" en="Email" vi="Email" />
    </section>
  );
};
