import React, { useId, useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { biText } from '../i18n';
import type { LangCode } from '../types';

/*
 * "What English opens up for your child": an age slider that lays the child's own milestones
 * against Vietnam's national English timeline, plus four sourced figures.
 * Every number here comes from a named public source (see SOURCES); update them together
 * when EF publishes a new EPI (each November) or the policy changes.
 * Figures checked on 2026-12-06.
 */

const SOURCES = {
  decision2371: {
    label: 'Decision 2371/QĐ-TTg (27 Oct 2025), reported by Báo Chính phủ',
    url: 'https://en.baochinhphu.vn/english-to-become-compulsory-language-from-grade-1-nationwide-by-2030-111251031143422078.htm',
  },
  efEpi2026: {
    label: 'EF English Proficiency Index 2026, Vietnam fact sheet',
    url: 'https://www.ef.com/assetscdn/WIBIwq6RdJvcD9bc8RMd/cefcom-epi-site/fact-sheets/2026/ef-epi-fact-sheet-vietnam-english.pdf',
  },
  speakers: {
    label: 'Ethnologue 2025, via Statista',
    url: 'https://www.statista.com/statistics/266808/the-most-spoken-languages-worldwide/',
  },
  web: {
    label: 'W3Techs, content languages (2026)',
    url: 'https://w3techs.com/technologies/cross/content_language/ranking',
  },
  itviec: {
    label: 'ITviec IT recruitment report, Q3 2025',
    url: 'https://itviec.com/blog/vietnam-it-job-market-q3-2025-shifting-skill-requirements/',
  },
} as const;

type SourceKey = keyof typeof SOURCES;

const FACTS: Array<{ value: string; en: string; vi: string; source: SourceKey }> = [
  {
    value: '1,5 tỷ',
    en: 'people speak English worldwide, about one in five people on Earth. Three in four of them learned it as a second language, like your child.',
    vi: 'người trên thế giới nói tiếng Anh, khoảng 1/5 dân số. Ba phần tư trong số họ học tiếng Anh như ngôn ngữ thứ hai, giống con bạn.',
    source: 'speakers',
  },
  {
    value: '49%',
    en: 'of websites are written in English. More than eight times the next language, so most of what your child will look up and learn online is in English.',
    vi: 'trang web được viết bằng tiếng Anh, gấp hơn tám lần ngôn ngữ đứng thứ hai. Phần lớn những gì con tra cứu và học trên mạng sẽ là tiếng Anh.',
    source: 'web',
  },
  {
    value: '440',
    en: 'is Vietnam’s listening score on the EF EPI, the weakest of the four skills (reading scores 532). Listening and speaking come from practice, which is why our classes are spoken and hands-on.',
    vi: 'là điểm nghe của Việt Nam trên EF EPI, thấp nhất trong bốn kỹ năng (đọc đạt 532). Nghe và nói đến từ luyện tập, vì vậy lớp học ở LiLab luôn nói nhiều và học qua trải nghiệm.',
    source: 'efEpi2026',
  },
  {
    value: '+53%',
    en: 'more IT job postings in Vietnam asked for English in Q3 2025 than a year earlier. The fastest-growing careers expect it from day one.',
    vi: 'tin tuyển dụng ngành IT tại Việt Nam yêu cầu tiếng Anh trong quý 3/2025 so với cùng kỳ năm trước. Những ngành phát triển nhanh nhất cần tiếng Anh ngay từ ngày đầu.',
    source: 'itviec',
  },
];

type Milestone = { year: number; en: string; vi: string; kind: 'child' | 'nation' };

const NATION: Milestone[] = [
  { year: 2030, en: 'English becomes compulsory from Grade 1 in every school', vi: 'Tiếng Anh bắt buộc từ lớp 1 ở mọi trường', kind: 'nation' },
  { year: 2035, en: 'Teachers start teaching other subjects in English', vi: 'Giáo viên bắt đầu dạy các môn khác bằng tiếng Anh', kind: 'nation' },
  { year: 2045, en: 'English is a second language across Vietnam’s schools', vi: 'Tiếng Anh trở thành ngôn ngữ thứ hai trong trường học', kind: 'nation' },
];

export const EnglishFuture: React.FC<{
  lang: LangCode;
  /** Child's age when known (parent dashboard); visitors pick it with the slider. */
  initialAge?: number;
  childName?: string;
  variant?: 'landing' | 'card';
}> = ({ lang, initialAge, childName, variant = 'landing' }) => {
  const now = new Date().getFullYear();
  const [age, setAge] = useState(() => Math.min(14, Math.max(4, Math.round(initialAge || 7))));
  const sliderId = useId();
  const who = childName || biText(lang, 'your child', 'con');

  const timeline = useMemo(() => {
    const at = (a: number) => now + (a - age);
    const child: Milestone[] = [
      { year: at(11), en: `${childName || 'Your child'} starts secondary school`, vi: `${childName || 'Con'} vào cấp 2`, kind: 'child' as const },
      { year: at(15), en: 'Enters high school', vi: 'Vào cấp 3', kind: 'child' as const },
      { year: at(18), en: 'Graduates and chooses a university', vi: 'Tốt nghiệp và chọn đại học', kind: 'child' as const },
      { year: at(22), en: 'Applies for a first job', vi: 'Nộp đơn công việc đầu tiên', kind: 'child' as const },
    ].filter((m) => m.year >= now);
    return [...child, ...NATION.filter((m) => m.year >= now)].sort((a, b) => a.year - b.year || (a.kind === 'nation' ? -1 : 1));
  }, [age, now, childName]);

  const graduation = now + (18 - age);
  const span = { from: now, to: Math.max(2045, now + (22 - age)) };
  const pos = (y: number) => `${((y - span.from) / (span.to - span.from)) * 100}%`;

  const compact = variant === 'card';

  return (
    <div className={compact ? 'space-y-5' : 'space-y-8'}>
      <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-12'} gap-6 lg:gap-10 items-start`}>
        <div className={`${compact ? 'max-w-2xl' : 'lg:col-span-5'} space-y-4`}>
          <p className={`${compact ? 'text-base' : 'text-lg'} text-ink leading-relaxed max-w-[52ch]`}>
            {biText(
              lang,
              `Move the slider to ${who === 'your child' ? 'your child’s' : `${who}’s`} age and see where English sits in the years ahead.`,
              `Kéo thanh trượt đến tuổi của ${who} để xem tiếng Anh xuất hiện thế nào trong những năm tới.`
            )}
          </p>
          <div className="bg-white border border-ink/10 rounded-2xl p-5 space-y-4">
            <label htmlFor={sliderId} className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-bold text-ink">{biText(lang, 'Age today', 'Tuổi hiện tại')}</span>
              <span className="text-3xl font-extrabold text-ink tabular-nums">
                {age}
                <span className="text-base font-bold text-muted ml-1">{biText(lang, 'years', 'tuổi')}</span>
              </span>
            </label>
            <input
              id={sliderId}
              type="range"
              min={4}
              max={14}
              step={1}
              value={age}
              onChange={(e) => setAge(Number(e.target.value))}
              className="w-full accent-lantern cursor-pointer"
              aria-valuetext={biText(lang, `${age} years old`, `${age} tuổi`)}
            />
            <p className="text-[15px] text-ink leading-relaxed">
              {biText(
                lang,
                `${childName || 'Your child'} finishes high school in ${graduation}. `,
                `${childName || 'Con'} tốt nghiệp cấp 3 vào năm ${graduation}. `
              )}
              <span className="font-bold">
                {graduation >= 2035
                  ? biText(lang, 'By then, schools will already be teaching other subjects in English.', 'Khi đó, trường học đã dạy các môn khác bằng tiếng Anh.')
                  : graduation >= 2030
                    ? biText(lang, 'By then, every class below will have had English from Grade 1.', 'Khi đó, mọi lớp sau con đều học tiếng Anh từ lớp 1.')
                    : biText(lang, 'Classmates a few years younger will have had English from Grade 1.', 'Các em nhỏ hơn vài tuổi sẽ học tiếng Anh từ lớp 1.')}
              </span>
            </p>
          </div>
          <p className="text-xs text-muted">
            {biText(lang, 'National milestones: ', 'Mốc quốc gia: ')}
            <a href={SOURCES.decision2371.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
              {SOURCES.decision2371.label}
            </a>
          </p>
        </div>

        <div className={`${compact ? '' : 'lg:col-span-7'}`}>
          {/* Timeline: a horizontal rail on wide screens, a vertical list everywhere for reading order */}
          <div className="hidden md:block relative h-[132px] mb-3 mx-3" aria-hidden="true">
            <div className="absolute left-0 right-0 top-[56px] h-1.5 rounded-full bg-chalk" />
            <div className="absolute left-0 top-[56px] h-1.5 rounded-full bg-lantern" style={{ width: pos(graduation) }} />
            {timeline.map((m, i) =>
              m.kind === 'child' ? (
                <div key={`r-${m.year}-${i}`} className="absolute -translate-x-1/2 flex flex-col items-center top-[22px]" style={{ left: pos(m.year) }}>
                  <span className="text-[11px] font-bold text-lantern-deep tabular-nums leading-none">{m.year}</span>
                  <span className="block w-3.5 h-3.5 mt-[17px] rounded-full bg-lantern ring-4 ring-paper" />
                </div>
              ) : (
                <div key={`r-${m.year}-${i}`} className="absolute -translate-x-1/2 flex flex-col items-center top-[62px]" style={{ left: pos(m.year) }}>
                  <span className="block w-px h-4 bg-ink/40" />
                  <span className="block w-3 h-3 rotate-45 bg-ink" />
                  <span className="text-[11px] font-bold text-ink tabular-nums mt-1.5 leading-none">{m.year}</span>
                </div>
              )
            )}
          </div>
          <ol className="space-y-2.5">
            {timeline.map((m, i) => (
              <li key={`l-${m.kind}-${m.year}-${i}`} className="flex items-start gap-3">
                <span className={`mt-1.5 w-2.5 h-2.5 shrink-0 ${m.kind === 'child' ? 'rounded-full bg-lantern' : 'rotate-45 scale-90 bg-ink'}`} aria-hidden="true" />
                <span className="text-sm font-bold text-ink tabular-nums w-11 shrink-0">{m.year}</span>
                <span className={`text-[15px] leading-snug ${m.kind === 'child' ? 'text-ink' : 'text-muted'}`}>
                  {biText(lang, m.en, m.vi)}
                  {m.kind === 'nation' && <span className="sr-only">{biText(lang, ' (national plan)', ' (kế hoạch quốc gia)')}</span>}
                </span>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-4 mt-4 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-lantern" aria-hidden="true" />
              {biText(lang, `${childName || 'Your child'}`, `${childName || 'Con'}`)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rotate-45 scale-90 bg-ink" aria-hidden="true" />
              {biText(lang, 'Vietnam’s English plan', 'Kế hoạch tiếng Anh quốc gia')}
            </span>
          </div>
        </div>
      </div>

      <dl className={`grid grid-cols-1 sm:grid-cols-2 ${compact ? '' : 'xl:grid-cols-4'} gap-x-8 gap-y-7`}>
        {FACTS.map((f) => (
          <div key={f.source} className="border-t-2 border-ink pt-4 space-y-2">
            <dt className={`${compact ? 'text-3xl' : 'text-4xl'} font-extrabold text-ink tracking-tight tabular-nums`}>
              {lang === 'en' ? f.value.replace('1,5 tỷ', '1.5 bn') : f.value}
            </dt>
            <dd className="space-y-2">
              <p className="text-[15px] text-ink leading-relaxed">{biText(lang, f.en, f.vi)}</p>
              <a
                href={SOURCES[f.source].url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-muted underline underline-offset-2 hover:text-ink"
              >
                {SOURCES[f.source].label}
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
