import React, { useState } from 'react';
import { ArrowRight, BookOpen, GraduationCap, HeartHandshake, Languages, Menu, MessageCircle, MessageSquare, Phone, Sparkles, X } from 'lucide-react';
import { biText } from '../../i18n';
import type { LangCode } from '../../types';
import { LILAB_CONTACT } from '../AcademyContactSection';
import { LangSwitch } from '../ui/Primitives';

/*
 * Public landing page building blocks (V2.1).
 * Structure follows the big Vietnamese academy sites parents already know: a utility bar,
 * a full menu with one bold call to action, a course finder that overlaps the hero,
 * picture-led program cards and a dark multi-column footer. Colours and type are LiLab's own.
 */

export type ProgramInterest = 'all' | 'english' | 'music' | 'culture' | 'stage';

interface LandingProgram {
  id: string;
  interest: Exclude<ProgramInterest, 'all'>;
  image: string;
  tint: string;
  titleEn: string;
  titleVi: string;
  detailEn: string;
  detailVi: string;
  price: string;
  highlight?: { en: string; vi: string };
}

/** Mirrors the courses in BigSkillsPromoModal so the landing page and the offer never disagree. */
const PROGRAMS: LandingProgram[] = [
  {
    id: 'intro',
    interest: 'english',
    image: '/assets/media/char_05.webp',
    tint: 'bg-[#F6E3E6]',
    titleEn: 'Introduction',
    titleVi: 'Lớp nhập môn',
    detailEn: '4 themed sessions × 1 hour, plus 2 etiquette sessions',
    detailVi: '4 buổi chuyên đề × 1 giờ, tặng 2 buổi lễ giáo',
    price: '900.000 ₫',
  },
  {
    id: 'foundation',
    interest: 'english',
    image: '/assets/media/char_07.webp',
    tint: 'bg-[#FFE6D3]',
    titleEn: 'Foundation, levels 1–3',
    titleVi: 'Foundation, cấp độ 1–3',
    detailEn: '8 sessions × 1.5 hours per level, foreign teachers',
    detailVi: '8 buổi × 1,5 giờ mỗi cấp độ, giáo viên nước ngoài',
    price: '2.000.000 ₫',
    highlight: { en: 'Full 3 levels 5.400.000 ₫', vi: 'Trọn 3 cấp 5.400.000 ₫' },
  },
  {
    id: 'music',
    interest: 'music',
    image: '/assets/media/folklore_2_6.webp',
    tint: 'bg-[#FFF3C4]',
    titleEn: 'Music & Poetry Studio',
    titleVi: 'Âm nhạc & Thơ ca',
    detailEn: 'Ages 6–12 · 8 sessions × 1.5 hours · mini recital',
    detailVi: '6–12 tuổi · 8 buổi × 1,5 giờ · biểu diễn cuối khoá',
    price: '2.400.000 ₫',
  },
  {
    id: 'culture',
    interest: 'culture',
    image: '/assets/media/folklore_2_14.webp',
    tint: 'bg-mist',
    titleEn: 'Cultural Exploration Lab',
    titleVi: 'Khám phá văn hoá thế giới',
    detailEn: '8 world cultures · craft materials included',
    detailVi: '8 nền văn hoá · bao gồm học liệu thủ công',
    price: '2.600.000 ₫',
  },
  {
    id: 'stage',
    interest: 'stage',
    image: '/assets/media/char_09.webp',
    tint: 'bg-[#E3F1EF]',
    titleEn: 'Junior MC & Stage Skills',
    titleVi: 'Kỹ năng MC nhí song ngữ',
    detailEn: '10 sessions × 1.5 hours · max 8 students · filmed gala',
    detailVi: '10 buổi × 1,5 giờ · tối đa 8 bé · quay video gala',
    price: '3.200.000 ₫',
  },
];

const INTERESTS: Array<{ id: ProgramInterest; en: string; vi: string }> = [
  { id: 'all', en: 'Every program', vi: 'Tất cả chương trình' },
  { id: 'english', en: 'English foundations', vi: 'Tiếng Anh nền tảng' },
  { id: 'music', en: 'Music & poetry', vi: 'Âm nhạc & thơ ca' },
  { id: 'culture', en: 'World cultures', vi: 'Văn hoá thế giới' },
  { id: 'stage', en: 'Public speaking & MC', vi: 'Thuyết trình & MC' },
];

export const scrollToId = (id: string) => {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
};

// ---------------------------------------------------------------------------

export const SectionHeading: React.FC<{ title: string; lead?: string; tone?: 'light' | 'dark'; id?: string }> = ({
  title,
  lead,
  tone = 'light',
  id,
}) => (
  <div className="text-center max-w-2xl mx-auto space-y-3 mb-8 sm:mb-10">
    <h2
      id={id}
      className={`scroll-mt-28 text-[1.65rem] sm:text-[2.1rem] leading-tight font-extrabold uppercase tracking-[-0.01em] ${
        tone === 'dark' ? 'text-white' : 'text-ink'
      }`}
    >
      {title}
    </h2>
    <span aria-hidden="true" className="block mx-auto w-14 h-1.5 rounded-full bg-sun" />
    {lead && <p className={`text-base leading-relaxed ${tone === 'dark' ? 'text-white/75' : 'text-muted'}`}>{lead}</p>}
  </div>
);

/** Pill call to action with the small dot the whole site uses on primary actions. */
export const CtaPill: React.FC<{
  children: React.ReactNode;
  onClick?: () => void;
  href?: string;
  tone?: 'lantern' | 'ink' | 'white';
  className?: string;
}> = ({ children, onClick, href, tone = 'lantern', className = '' }) => {
  const toneCls =
    tone === 'lantern'
      ? 'bg-lantern hover:bg-lantern-deep text-white'
      : tone === 'ink'
        ? 'bg-ink hover:bg-ink-soft text-white'
        : 'bg-white hover:bg-paper text-ink';
  const dot = tone === 'white' ? 'bg-lotus' : 'bg-sun';
  const cls = `inline-flex items-center gap-2.5 pl-5 pr-4 py-2.5 rounded-full text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${toneCls} ${className}`;
  const inner = (
    <>
      <span>{children}</span>
      <span aria-hidden="true" className={`w-2 h-2 rounded-full ${dot}`} />
    </>
  );
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={cls}>
      {inner}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
};

// ---------------------------------------------------------------------------

export const UtilityBar: React.FC<{ lang: LangCode; onToggleLang: (l: LangCode) => void }> = ({ lang, onToggleLang }) => (
  <div className="bg-ink text-white/80 text-xs">
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-10 flex items-center justify-between gap-4">
      <div className="flex items-center gap-4 min-w-0">
        <a href={`tel:${LILAB_CONTACT.hotlineTel}`} className="inline-flex items-center gap-1.5 hover:text-white font-semibold whitespace-nowrap">
          <Phone className="w-3.5 h-3.5 text-sun" />
          {LILAB_CONTACT.hotlineDisplay}
        </a>
        <a href={LILAB_CONTACT.zaloUrl} target="_blank" rel="noreferrer" className="hidden sm:inline-flex items-center gap-1.5 hover:text-white font-semibold">
          <MessageCircle className="w-3.5 h-3.5 text-sun" />
          Zalo
        </a>
        <span className="hidden md:inline truncate text-white/60">{LILAB_CONTACT.address}</span>
      </div>
      <LangSwitch value={lang} onChange={onToggleLang} tone="dark" />
    </div>
  </div>
);

export const SiteNav: React.FC<{
  lang: LangCode;
  logoOk: boolean;
  onLogoError: () => void;
  onOpenAi: (tab: 'chat' | 'translate') => void;
  onOpenWeek01: () => void;
  onOpenPromo: () => void;
}> = ({ lang, logoOk, onLogoError, onOpenAi, onOpenWeek01, onOpenPromo }) => {
  const [open, setOpen] = useState(false);
  const links: Array<{ label: string; onClick: () => void }> = [
    { label: biText(lang, 'Programs', 'Chương trình học'), onClick: () => scrollToId('chuong-trinh') },
    { label: biText(lang, 'Why LiLab', 'Vì sao chọn LiLab'), onClick: () => scrollToId('vi-sao') },
    { label: biText(lang, '5-year roadmap', 'Lộ trình 5 năm'), onClick: () => scrollToId('lo-trinh') },
    { label: biText(lang, 'Read Week 01', 'Đọc thử Tuần 01'), onClick: onOpenWeek01 },
    { label: biText(lang, 'Contact', 'Liên hệ'), onClick: () => scrollToId('lien-he') },
  ];
  const tools: Array<{ label: string; icon: React.ReactNode; onClick: () => void }> = [
    { label: biText(lang, 'Ask LiLab AI', 'Hỏi trợ lý AI'), icon: <MessageSquare className="w-4 h-4" />, onClick: () => onOpenAi('chat') },
    { label: biText(lang, 'Translator', 'Dịch Anh ↔ Việt'), icon: <Languages className="w-4 h-4" />, onClick: () => onOpenAi('translate') },
  ];

  return (
    <header className="bg-white/95 backdrop-blur border-b border-ink/10 sticky top-0 z-30">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-[68px] flex items-center gap-6">
        {logoOk ? (
          <img
            src="/assets/lilab_logo.png"
            alt="LiLab Creative Talent Academy"
            referrerPolicy="no-referrer"
            onError={onLogoError}
            className="h-10 w-auto object-contain shrink-0"
          />
        ) : (
          <span className="text-xl font-extrabold text-ink shrink-0">LiLab</span>
        )}

        <nav aria-label={biText(lang, 'Main', 'Điều hướng chính')} className="hidden lg:flex items-center gap-1 flex-1">
          {links.map((l) => (
            <button
              key={l.label}
              type="button"
              onClick={l.onClick}
              className="px-3 py-2 rounded-lg text-[13.5px] font-semibold text-ink/80 hover:text-ink hover:bg-chalk transition-colors cursor-pointer whitespace-nowrap"
            >
              {l.label}
            </button>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollToId('dang-nhap')}
            className="hidden sm:inline-flex px-4 py-2.5 rounded-full border border-ink/20 text-sm font-bold text-ink hover:bg-chalk transition-colors cursor-pointer"
          >
            {biText(lang, 'Sign in', 'Đăng nhập')}
          </button>
          <CtaPill onClick={onOpenPromo} className="hidden sm:inline-flex">
            {biText(lang, 'Book a trial', 'Đăng ký học thử')}
          </CtaPill>
          <button
            type="button"
            aria-expanded={open}
            aria-label={open ? biText(lang, 'Close menu', 'Đóng menu') : biText(lang, 'Open menu', 'Mở menu')}
            onClick={() => setOpen((v) => !v)}
            className="lg:hidden p-2.5 rounded-lg hover:bg-chalk cursor-pointer"
          >
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="lg:hidden border-t border-ink/10 bg-white">
          <div className="max-w-[1280px] mx-auto px-4 py-3 grid gap-1">
            {[...links, ...tools].map((l) => (
              <button
                key={l.label}
                type="button"
                onClick={() => {
                  setOpen(false);
                  l.onClick();
                }}
                className="text-left px-3 py-3 rounded-lg text-sm font-semibold text-ink hover:bg-chalk cursor-pointer"
              >
                {l.label}
              </button>
            ))}
            <div className="flex gap-2 pt-2">
              <CtaPill onClick={() => { setOpen(false); onOpenPromo(); }}>{biText(lang, 'Book a trial', 'Đăng ký học thử')}</CtaPill>
              <button
                type="button"
                onClick={() => { setOpen(false); scrollToId('dang-nhap'); }}
                className="px-4 py-2.5 rounded-full border border-ink/20 text-sm font-bold text-ink cursor-pointer"
              >
                {biText(lang, 'Sign in', 'Đăng nhập')}
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

// ---------------------------------------------------------------------------

/** Navy bar that overlaps the bottom of the hero, like a course search. */
export const CourseFinder: React.FC<{
  lang: LangCode;
  interest: ProgramInterest;
  onInterest: (i: ProgramInterest) => void;
}> = ({ lang, interest, onInterest }) => (
  <section aria-label={biText(lang, 'Find a program', 'Tìm khoá học')} className="relative z-10 -mt-10 sm:-mt-12 px-2 sm:px-8">
    <div className="bg-ink-soft text-white rounded-[22px] shadow-[0_24px_50px_-24px_rgba(10,14,40,0.6)] p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
      <p className="md:col-span-4 text-[17px] font-bold leading-snug text-sun">
        {biText(lang, 'Find the right program for your child', 'Tìm khoá học phù hợp cho bé')}
      </p>
      <div className="md:col-span-5 relative">
        <label htmlFor="finder-interest" className="sr-only">
          {biText(lang, 'Your child loves', 'Bé yêu thích')}
        </label>
        <GraduationCap className="w-4 h-4 text-ink absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <select
          id="finder-interest"
          value={interest}
          onChange={(e) => onInterest(e.target.value as ProgramInterest)}
          className="w-full appearance-none bg-white text-ink rounded-full pl-11 pr-10 py-3 text-sm font-semibold cursor-pointer"
        >
          {INTERESTS.map((i) => (
            <option key={i.id} value={i.id}>
              {biText(lang, i.en, i.vi)}
            </option>
          ))}
        </select>
        <ArrowRight className="w-4 h-4 text-ink absolute right-4 top-1/2 -translate-y-1/2 rotate-90 pointer-events-none" />
      </div>
      <div className="md:col-span-3">
        <button
          type="button"
          onClick={() => scrollToId('chuong-trinh')}
          className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-full border-2 border-white/80 hover:bg-white hover:text-ink text-sm font-bold transition-colors cursor-pointer"
        >
          {biText(lang, 'See programs', 'Xem khoá học')}
          <span aria-hidden="true" className="w-2 h-2 rounded-full bg-sun" />
        </button>
      </div>
    </div>
  </section>
);

export const ProgramCards: React.FC<{
  lang: LangCode;
  interest: ProgramInterest;
  onInterest: (i: ProgramInterest) => void;
  onOpenPromo: () => void;
}> = ({ lang, interest, onInterest, onOpenPromo }) => {
  const shown = PROGRAMS.filter((p) => interest === 'all' || p.interest === interest);
  return (
    <section className="py-14 sm:py-20" aria-labelledby="chuong-trinh">
      <SectionHeading
        id="chuong-trinh"
        title={biText(lang, 'Programs', 'Chương trình học')}
        lead={biText(
          lang,
          'Small classes with international teachers. Every program follows the Be Whole values curriculum and reports progress on the Cambridge CEFR scale.',
          'Lớp nhỏ cùng giáo viên nước ngoài. Mọi chương trình theo giáo trình giá trị Be Whole và báo cáo tiến bộ theo thang Cambridge CEFR.'
        )}
      />
      <div role="tablist" aria-label={biText(lang, 'Filter programs', 'Lọc chương trình')} className="flex flex-wrap justify-center gap-2 mb-8">
        {INTERESTS.map((i) => (
          <button
            key={i.id}
            type="button"
            role="tab"
            aria-selected={interest === i.id}
            onClick={() => onInterest(i.id)}
            className={`px-4 py-2 rounded-full text-[13px] font-bold transition-colors cursor-pointer ${
              interest === i.id ? 'bg-ink text-white' : 'bg-white text-ink border border-ink/15 hover:border-ink/40'
            }`}
          >
            {biText(lang, i.en, i.vi)}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {shown.map((p) => (
          <article key={p.id} className="group bg-white rounded-[22px] overflow-hidden border border-ink/10 flex flex-col">
            <div className={`${p.tint} relative aspect-[16/10] overflow-hidden`}>
              <img
                src={p.image}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 w-full h-full object-contain p-4 mix-blend-multiply transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none"
              />
              {p.highlight && (
                <span className="absolute top-3 left-3 bg-lotus text-white text-[11px] font-bold px-2.5 py-1 rounded-full">
                  {biText(lang, p.highlight.en, p.highlight.vi)}
                </span>
              )}
            </div>
            <div className="bg-mist px-5 py-4 flex-1 flex flex-col gap-3">
              <div className="space-y-1">
                <h3 className="text-lg font-extrabold text-ink leading-snug">{biText(lang, p.titleEn, p.titleVi)}</h3>
                <p className="text-sm text-muted leading-relaxed">{biText(lang, p.detailEn, p.detailVi)}</p>
              </div>
              <div className="mt-auto flex items-center justify-between gap-3">
                <span className="text-base font-extrabold text-ink tabular-nums">{p.price}</span>
                <button
                  type="button"
                  onClick={onOpenPromo}
                  className="inline-flex items-center gap-2 pl-3 pr-4 py-2 rounded-full bg-ink text-white text-xs font-bold hover:bg-ink-soft transition-colors cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  {biText(lang, 'Details', 'Khám phá')}
                </button>
              </div>
            </div>
          </article>
        ))}
        {/* Trial card fills the grid with the one action every visitor can take */}
        <article className="rounded-[22px] bg-lantern text-white p-6 flex flex-col justify-between gap-6 min-h-[260px]">
          <div className="space-y-2">
            <h3 className="text-2xl font-extrabold leading-tight">
              {biText(lang, 'Not sure where to start?', 'Chưa biết bắt đầu từ đâu?')}
            </h3>
            <p className="text-sm text-white/85 leading-relaxed">
              {biText(
                lang,
                'Message us on Zalo. We’ll suggest a level after a free trial class with a LiLab teacher.',
                'Nhắn LiLab qua Zalo. Giáo viên sẽ gợi ý cấp độ phù hợp sau một buổi học thử miễn phí.'
              )}
            </p>
          </div>
          <CtaPill tone="white" href={LILAB_CONTACT.zaloUrl}>
            {biText(lang, `Zalo ${LILAB_CONTACT.hotlineDisplay}`, `Zalo ${LILAB_CONTACT.hotlineDisplay}`)}
          </CtaPill>
        </article>
      </div>
    </section>
  );
};

const PILLARS = [
  {
    icon: GraduationCap,
    en: ['Cambridge-aligned English', 'Every student is placed and reported on the CEFR scale, from Pre-A1 Starters upward.'],
    vi: ['Tiếng Anh chuẩn Cambridge', 'Học viên được xếp lớp và báo cáo theo thang CEFR, từ Pre-A1 Starters trở lên.'],
  },
  {
    icon: HeartHandshake,
    en: ['Be Whole values', 'A 13-week curriculum that teaches kindness, sharing and courage alongside the language.'],
    vi: ['Giá trị Be Whole', 'Giáo trình 13 tuần dạy lòng tốt, biết chia sẻ và sự tự tin song song với ngôn ngữ.'],
  },
  {
    icon: Sparkles,
    en: ['Small classes', 'Groups of at most 10 children with international teachers and a co-facilitator.'],
    vi: ['Lớp học nhỏ', 'Tối đa 10 bé mỗi lớp, cùng giáo viên nước ngoài và trợ giảng đồng hành.'],
  },
  {
    icon: BookOpen,
    en: ['Families in the loop', 'Schedules, class notes, reports and tuition in one portal, in English and Vietnamese.'],
    vi: ['Phụ huynh luôn nắm bắt', 'Lịch học, ghi chú lớp, báo cáo và học phí trong một cổng, song ngữ Việt – Anh.'],
  },
];

export const WhyLiLab: React.FC<{ lang: LangCode }> = ({ lang }) => (
  <section className="bg-ink rounded-[28px] text-white scroll-mt-28 px-6 sm:px-10 py-14 sm:py-16 relative overflow-hidden" aria-labelledby="vi-sao">
    <span aria-hidden="true" className="absolute -right-24 -top-28 w-72 h-72 rounded-full bg-sun" />
    <span aria-hidden="true" className="absolute right-36 -top-8 w-20 h-20 rounded-full bg-lotus hidden md:block" />
    <div className="relative">
      <SectionHeading
        id="vi-sao"
        tone="dark"
        title={biText(lang, 'Why families choose LiLab', 'Vì sao phụ huynh chọn LiLab')}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {PILLARS.map((p) => (
          <div key={p.en[0]} className="bg-ink-soft border border-white/10 rounded-[20px] p-5 space-y-3">
            <span className="w-11 h-11 rounded-2xl bg-sun text-ink flex items-center justify-center">
              <p.icon className="w-5 h-5" />
            </span>
            <h3 className="text-[17px] font-extrabold leading-snug">{biText(lang, p.en[0], p.vi[0])}</h3>
            <p className="text-sm text-white/75 leading-relaxed">{biText(lang, p.en[1], p.vi[1])}</p>
          </div>
        ))}
      </div>
    </div>
  </section>
);

export const SiteFooter: React.FC<{ lang: LangCode; onOpenPromo: () => void }> = ({ lang, onOpenPromo }) => (
  <footer className="bg-ink text-white/75 mt-auto">
    <div className="max-w-[1280px] mx-auto px-5 sm:px-6 pt-12 pb-8 grid grid-cols-1 md:grid-cols-12 gap-8">
      <div className="md:col-span-5 space-y-4">
        <span className="inline-flex bg-white rounded-xl px-3 py-2">
          <img src="/assets/lilab_logo.png" alt="LiLab Creative Talent Academy" className="h-8 w-auto object-contain" />
        </span>
        <p className="text-sm leading-relaxed max-w-sm">
          {biText(
            lang,
            'LiLab Creative Talent Academy: English, character values and creative skills for children in Ho Chi Minh City.',
            'Học viện Tài năng Sáng tạo LiLab: tiếng Anh, giá trị sống và kỹ năng sáng tạo cho trẻ em tại TP.HCM.'
          )}
        </p>
        <CtaPill onClick={onOpenPromo}>{biText(lang, 'Book a trial', 'Đăng ký học thử')}</CtaPill>
      </div>
      <div className="md:col-span-3 space-y-3 text-sm">
        <h3 className="text-white font-bold">{biText(lang, 'Explore', 'Khám phá')}</h3>
        <ul className="space-y-2">
          {[
            [biText(lang, 'Programs', 'Chương trình học'), 'chuong-trinh'],
            [biText(lang, 'Why LiLab', 'Vì sao chọn LiLab'), 'vi-sao'],
            [biText(lang, '5-year roadmap', 'Lộ trình 5 năm'), 'lo-trinh'],
            [biText(lang, 'Sign in', 'Đăng nhập'), 'dang-nhap'],
          ].map(([label, id]) => (
            <li key={id}>
              <button type="button" onClick={() => scrollToId(id)} className="hover:text-white cursor-pointer">
                {label}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="md:col-span-4 space-y-3 text-sm">
        <h3 className="text-white font-bold">{biText(lang, 'Visit or message us', 'Ghé thăm hoặc nhắn tin')}</h3>
        <p className="leading-relaxed">{LILAB_CONTACT.address}</p>
        <p>
          <a href={`tel:${LILAB_CONTACT.hotlineTel}`} className="text-white font-bold hover:text-sun">
            {LILAB_CONTACT.hotlineDisplay}
          </a>{' '}
          ·{' '}
          <a href={LILAB_CONTACT.zaloUrl} target="_blank" rel="noreferrer" className="hover:text-white underline underline-offset-2">
            Zalo
          </a>
        </p>
      </div>
    </div>
    <div className="border-t border-white/10">
      <p className="max-w-[1280px] mx-auto px-5 sm:px-6 py-4 text-xs text-white/50">© 2026 LiLab Creative Talent Academy</p>
    </div>
  </footer>
);
