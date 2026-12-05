import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { biText } from '../../i18n';
import type { LangCode } from '../../types';

/*
 * Real classroom footage for the public landing page.
 * HeroReel: three short muted loops of LiLab lessons, the proof no template can claim.
 * They pause off screen and when the tab is hidden, never autoplay under reduced motion,
 * and carry one pause control for the whole strip (WCAG 2.2.2).
 * ClassroomFilms: the two longer films, click to play with native controls, nothing preloaded.
 */

const VIDEO_BASE = '/assets/media/video';

const REEL = [
  { id: 'flash_1', en: 'Making with our hands', vi: 'Tự tay sáng tạo' },
  { id: 'flash_2', en: 'Performing together', vi: 'Cùng thầy cô biểu diễn' },
  { id: 'flash_3', en: 'Confident to speak up', vi: 'Tự tin giơ tay phát biểu' },
] as const;

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export const HeroReel: React.FC<{ lang: LangCode }> = ({ lang }) => {
  const stripRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const [playing, setPlaying] = useState(false);
  const wantPlay = useRef(true);

  useEffect(() => {
    wantPlay.current = !prefersReducedMotion();
    const strip = stripRef.current;
    if (!strip) return;
    let visible = false;

    const sync = () => {
      const shouldPlay = wantPlay.current && visible && !document.hidden;
      videoRefs.current.forEach((v) => {
        if (!v) return;
        if (shouldPlay) v.play().catch(() => undefined);
        else v.pause();
      });
      setPlaying(shouldPlay);
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        sync();
      },
      { threshold: 0.25 }
    );
    io.observe(strip);
    document.addEventListener('visibilitychange', sync);
    (strip as HTMLDivElement & { __sync?: () => void }).__sync = sync;
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  const toggle = () => {
    wantPlay.current = !playing;
    (stripRef.current as (HTMLDivElement & { __sync?: () => void }) | null)?.__sync?.();
  };

  return (
    <div className="relative">
      <div ref={stripRef} className="grid grid-cols-3 gap-2.5 sm:gap-4 max-w-[30rem] items-start">
        {REEL.map((clip, i) => (
          <figure
            key={clip.id}
            className={`relative rounded-2xl overflow-hidden bg-ink-soft ring-1 ring-white/15 shadow-[0_18px_36px_-16px_rgba(5,8,30,0.7)] ${
              i === 1 ? 'sm:-translate-y-5' : ''
            }`}
          >
            <video
              ref={(el) => {
                videoRefs.current[i] = el;
              }}
              className="block w-full aspect-[9/16] object-cover"
              src={`${VIDEO_BASE}/${clip.id}.mp4`}
              poster={`${VIDEO_BASE}/${clip.id}.webp`}
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden="true"
              tabIndex={-1}
            />
            <figcaption className="absolute inset-x-0 bottom-0 px-2 pb-2 sm:px-2.5 sm:pb-2.5 pt-10 bg-gradient-to-t from-ink/90 via-ink/40 to-transparent text-xs sm:text-[13px] font-semibold leading-snug text-white [text-wrap:balance]">
              {biText(lang, clip.en, clip.vi)}
            </figcaption>
          </figure>
        ))}
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? biText(lang, 'Pause classroom videos', 'Tạm dừng video lớp học') : biText(lang, 'Play classroom videos', 'Phát video lớp học')}
        className="mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
      >
        {playing ? <Pause className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
        {playing ? biText(lang, 'Pause videos', 'Tạm dừng video') : biText(lang, 'Play videos', 'Phát video')}
      </button>
    </div>
  );
};

const Film: React.FC<{ src: string; poster: string; title: string; description: string; className?: string }> = ({
  src,
  poster,
  title,
  description,
  className = '',
}) => {
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const start = () => {
    setStarted(true);
    ref.current?.play().catch(() => undefined);
  };
  return (
    <figure className={`space-y-3 ${className}`}>
      <div className="relative rounded-[20px] overflow-hidden bg-ink shadow-[0_20px_44px_-24px_rgba(26,36,98,0.55)]">
        <video
          ref={ref}
          className="block w-full aspect-video object-cover"
          src={src}
          poster={poster}
          controls={started}
          playsInline
          preload="none"
          title={title}
        />
        {!started && (
          <button
            type="button"
            onClick={start}
            aria-label={title}
            className="group absolute inset-0 flex items-center justify-center bg-ink/10 hover:bg-ink/25 transition-colors cursor-pointer"
          >
            <span className="flex items-center justify-center w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full bg-lantern text-white shadow-[0_8px_20px_-6px_rgba(10,14,40,0.45)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105">
              <Play className="w-7 h-7 translate-x-0.5" fill="currentColor" aria-hidden="true" />
            </span>
          </button>
        )}
      </div>
      <figcaption className="space-y-1 px-1">
        <h3 className="text-lg font-bold text-ink leading-snug">{title}</h3>
        <p className="text-[15px] text-muted leading-relaxed max-w-[60ch]">{description}</p>
      </figcaption>
    </figure>
  );
};

export const ClassroomFilms: React.FC<{ lang: LangCode; heading: React.ReactNode }> = ({ lang, heading }) => (
  <section id="video" className="py-14 sm:py-20 scroll-mt-24">
    {heading}
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
      <Film
        className="lg:col-span-7"
        src={`${VIDEO_BASE}/de_men.mp4`}
        poster={`${VIDEO_BASE}/de_men.webp`}
        title={biText(lang, 'Creative Thinking: Dế Mèn’s Adventures', 'Khoá Tư duy sáng tạo: Dế Mèn phiêu lưu ký')}
        description={biText(
          lang,
          'Eight sessions of close reading, thinking from many sides and making something of their own, built on a classic of Vietnamese literature.',
          'Hành trình 8 buổi đọc sâu, nhìn từ nhiều phía và tự tay sáng tạo, từ một tác phẩm kinh điển của văn học Việt Nam.'
        )}
      />
      <div className="lg:col-span-5 space-y-8">
        <Film
          src={`${VIDEO_BASE}/lion_mouse.mp4`}
          poster={`${VIDEO_BASE}/lion_mouse.webp`}
          title={biText(lang, 'The Lion and the Mouse', 'Sư tử và chuột nhắt')}
          description={biText(
            lang,
            'A LiLab animated story about bravery and friendship, told in simple English.',
            'Truyện hoạt hình LiLab về lòng dũng cảm và tình bạn, kể bằng tiếng Anh đơn giản.'
          )}
        />
        <blockquote className="border-t-2 border-sun pt-5 px-1 space-y-1.5">
          <p className="text-xl font-bold text-ink leading-snug">
            {biText(lang, '“Kind hands help. Kind words heal.”', '“Đôi tay tử tế giúp đỡ. Lời nói tử tế chữa lành.”')}
          </p>
          <footer className="text-sm text-muted">{biText(lang, 'Be Whole, week 1: Kindness', 'Be Whole, tuần 1: Lòng tốt')}</footer>
        </blockquote>
      </div>
    </div>
  </section>
);
