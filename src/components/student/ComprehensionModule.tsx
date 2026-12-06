import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Star, Volume2, XCircle } from 'lucide-react';
import { biText } from '../../i18n';
import { speakEnglish, STORIES, type LearnLevel, type Story } from '../../data/learningContent';
import type { LangCode } from '../../types';

interface ComprehensionModuleProps {
  lang: LangCode;
  learnerKey: string;
}

const LEVELS: LearnLevel[] = ['Pre-A1', 'A1', 'A2'];

/** Short levelled stories: read or listen, check new words, then answer questions. */
export const ComprehensionModule: React.FC<ComprehensionModuleProps> = ({ lang, learnerKey }) => {
  const storageKey = `lilab_story_stars_${learnerKey}`;
  const [level, setLevel] = useState<LearnLevel>('Pre-A1');
  const [story, setStory] = useState<Story | null>(null);
  const [stars, setStars] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || '{}');
    } catch {
      return {};
    }
  });
  const saveStars = (id: string, n: number) => {
    const next = { ...stars, [id]: Math.max(stars[id] || 0, n) };
    setStars(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // storage unavailable
    }
  };

  if (story) return <StoryReader lang={lang} story={story} best={stars[story.id] || 0} onBack={() => setStory(null)} onDone={(n) => saveStars(story.id, n)} />;

  return (
    <div className="space-y-5">
      <header className="bg-white border border-ink/10 rounded-2xl p-5 space-y-3">
        <h2 className="text-xl font-extrabold text-ink">{biText(lang, 'Story Time', 'Giờ Đọc Truyện')} 📖</h2>
        <p className="text-sm text-ink/70">
          {biText(lang, 'Read or listen to a short story, then answer the questions. Earn up to 3 stars!', 'Đọc hoặc nghe một câu chuyện ngắn, rồi trả lời câu hỏi. Nhận tới 3 ngôi sao!')}
        </p>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={biText(lang, 'Level', 'Trình độ')}>
          {LEVELS.map((l) => (
            <button
              key={l}
              type="button"
              role="tab"
              aria-selected={level === l}
              onClick={() => setLevel(l)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${level === l ? 'bg-ink text-white border-ink' : 'bg-white border-ink/15 text-ink/75'}`}
            >
              {l}
            </button>
          ))}
        </div>
      </header>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {STORIES.filter((s) => s.level === level).map((s) => (
          <button key={s.id} type="button" onClick={() => setStory(s)} className="text-left p-4 rounded-2xl bg-white border border-ink/10 hover:border-lantern hover:shadow-sm cursor-pointer flex items-center gap-4">
            <span className="text-5xl" aria-hidden="true">{s.emoji}</span>
            <span className="space-y-1">
              <span className="block font-bold text-ink">{s.titleEn}</span>
              <span className="block text-xs text-ink/60">{s.titleVi}</span>
              <span className="flex gap-0.5" aria-label={`${stars[s.id] || 0} / 3`}>
                {[1, 2, 3].map((n) => (
                  <Star key={n} className={`w-4 h-4 ${n <= (stars[s.id] || 0) ? 'fill-sun text-sun' : 'text-ink/20'}`} />
                ))}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};

const StoryReader: React.FC<{ lang: LangCode; story: Story; best: number; onBack: () => void; onDone: (stars: number) => void }> = ({ lang, story, best, onBack, onDone }) => {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [checked, setChecked] = useState(false);
  const correct = story.questions.filter((q, i) => answers[i] === q.answer).length;
  const starsFor = (c: number) => (c === story.questions.length ? 3 : c >= Math.ceil(story.questions.length / 2) ? 2 : c > 0 ? 1 : 0);

  const check = () => {
    setChecked(true);
    onDone(starsFor(correct));
  };

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="px-3 py-1.5 rounded-lg text-sm font-semibold text-ink/75 hover:bg-ink/5 inline-flex items-center gap-1 cursor-pointer">
        <ArrowLeft className="w-4 h-4" /> {biText(lang, 'All stories', 'Tất cả truyện')}
      </button>
      <article className="bg-white border border-ink/10 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold text-ink">
            {story.emoji} {story.titleEn}
          </h2>
          <button type="button" onClick={() => speakEnglish(story.text.join(' '), 0.8)} className="px-3.5 py-2 rounded-full bg-lagoon text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <Volume2 className="w-4 h-4" /> {biText(lang, 'Listen to the story', 'Nghe kể chuyện')}
          </button>
        </div>
        <div className="space-y-2.5 text-lg leading-relaxed text-ink">
          {story.text.map((p, i) => (
            <p key={i}>
              {p}{' '}
              <button type="button" onClick={() => speakEnglish(p, 0.8)} aria-label={biText(lang, 'Listen to this part', 'Nghe đoạn này')} className="align-middle p-1 rounded-full text-lagoon hover:bg-lagoon/10 cursor-pointer">
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </p>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 pt-2 border-t border-ink/8">
          <span className="text-xs font-bold text-ink/60 uppercase tracking-wide">{biText(lang, 'New words', 'Từ mới')}</span>
          {story.glossary.map(([en, vi]) => (
            <button key={en} type="button" onClick={() => speakEnglish(en)} className="px-2.5 py-1 rounded-full bg-paper border border-ink/10 text-xs cursor-pointer">
              <b>{en}</b> · {vi}
            </button>
          ))}
        </div>
      </article>

      <section className="bg-white border border-ink/10 rounded-2xl p-5 sm:p-6 space-y-4" aria-label={biText(lang, 'Questions', 'Câu hỏi')}>
        <h3 className="font-extrabold text-ink">{biText(lang, 'Answer the questions', 'Trả lời câu hỏi')}</h3>
        {story.questions.map((q, i) => (
          <fieldset key={i} className="space-y-2">
            <legend className="text-sm font-semibold text-ink">
              {i + 1}. {q.qEn} <span className="text-ink/50 font-normal">({q.qVi})</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {q.options.map((o, j) => {
                const chosen = answers[i] === j;
                const isRight = checked && j === q.answer;
                const isWrong = checked && chosen && j !== q.answer;
                return (
                  <button
                    key={j}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    disabled={checked}
                    onClick={() => setAnswers((a) => ({ ...a, [i]: j }))}
                    className={`px-3.5 py-2 rounded-xl border-2 text-sm font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
                      isRight ? 'border-lagoon bg-lagoon/10 text-ink' : isWrong ? 'border-[#DC2626] bg-[#FDECEC]' : chosen ? 'border-lantern bg-lantern/10' : 'border-ink/10 bg-white'
                    }`}
                  >
                    {isRight && <CheckCircle2 className="w-4 h-4 text-lagoon" />}
                    {isWrong && <XCircle className="w-4 h-4 text-[#DC2626]" />}
                    {o}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
        {!checked ? (
          <button
            type="button"
            onClick={check}
            disabled={Object.keys(answers).length < story.questions.length}
            className="px-5 py-2.5 rounded-full bg-lantern text-white font-bold cursor-pointer disabled:opacity-40"
          >
            {biText(lang, 'Check my answers', 'Kiểm tra đáp án')}
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-paper">
            <span className="flex gap-0.5">
              {[1, 2, 3].map((n) => (
                <Star key={n} className={`w-6 h-6 ${n <= starsFor(correct) ? 'fill-sun text-sun' : 'text-ink/20'}`} />
              ))}
            </span>
            <span className="text-sm font-semibold text-ink">
              {correct}/{story.questions.length} {biText(lang, 'correct', 'câu đúng')}
              {best > starsFor(correct) && ` · ${biText(lang, 'Your best', 'Kỷ lục')}: ${best}★`}
            </span>
            <button
              type="button"
              onClick={() => {
                setAnswers({});
                setChecked(false);
              }}
              className="px-3.5 py-1.5 rounded-full border border-ink/15 text-sm font-semibold cursor-pointer"
            >
              {biText(lang, 'Try again', 'Làm lại')}
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
