import React, { useState } from 'react';
import { MessageCircle, Phone, X } from 'lucide-react';
import { biText } from '../i18n';
import { LILAB_CONTACT } from './AcademyContactSection';
import type { LangCode } from '../types';

/** Hotline and Zalo chat for the dark portal header. */
/** compact: show only the phone icon until very wide screens, so portal tabs have room. */
export const HeaderHotline: React.FC<{ lang: LangCode; compact?: boolean }> = ({ lang, compact = false }) => (
  <div className="hidden md:flex items-center gap-1.5">
    <a
      href={`tel:${LILAB_CONTACT.hotlineTel}`}
      className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
      aria-label={biText(lang, `Call LiLab hotline ${LILAB_CONTACT.hotlineDisplay}`, `Gọi hotline LiLab ${LILAB_CONTACT.hotlineDisplay}`)}
    >
      <Phone className="w-3.5 h-3.5 text-sun" />
      <span className={`font-mono-num ${compact ? 'hidden 2xl:inline' : ''}`}>{LILAB_CONTACT.hotlineDisplay}</span>
    </a>
    <a
      href={LILAB_CONTACT.zaloUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="px-2.5 py-2 rounded-lg bg-[#0068FF] hover:bg-[#1a7aff] text-white text-xs font-bold inline-flex items-center gap-1"
      aria-label={biText(lang, 'Chat with LiLab on Zalo', 'Nhắn LiLab qua Zalo')}
    >
      <MessageCircle className="w-3.5 h-3.5" />
      Zalo
    </a>
  </div>
);

/** Floating call / Zalo button, shown on phones where the header has no room. */
export const FloatingContact: React.FC<{ lang: LangCode }> = ({ lang }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="md:hidden fixed right-4 bottom-4 z-[60] flex flex-col items-end gap-2 no-print">
      {open && (
        <>
          <a
            href={`tel:${LILAB_CONTACT.hotlineTel}`}
            className="px-4 py-2.5 rounded-full bg-lantern text-white text-sm font-bold shadow-lg inline-flex items-center gap-2"
          >
            <Phone className="w-4 h-4" />
            {biText(lang, 'Call', 'Gọi')} {LILAB_CONTACT.hotlineDisplay}
          </a>
          <a
            href={LILAB_CONTACT.zaloUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-full bg-[#0068FF] text-white text-sm font-bold shadow-lg inline-flex items-center gap-2"
          >
            <MessageCircle className="w-4 h-4" />
            {biText(lang, 'Chat on Zalo', 'Nhắn Zalo')}
          </a>
        </>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? biText(lang, 'Close contact options', 'Đóng liên hệ') : biText(lang, 'Contact LiLab', 'Liên hệ LiLab')}
        className="w-14 h-14 rounded-full bg-lantern text-white shadow-xl flex items-center justify-center cursor-pointer"
      >
        {open ? <X className="w-6 h-6" /> : <Phone className="w-6 h-6" />}
      </button>
    </div>
  );
};
