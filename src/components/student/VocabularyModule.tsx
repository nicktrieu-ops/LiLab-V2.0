import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, RotateCcw, Shuffle, Volume2 } from 'lucide-react';
import { biText } from '../../i18n';
import { speakEnglish, VOCAB_DECKS, type LearnLevel, type VocabDeck } from '../../data/learningContent';
import type { LangCode } from '../../types';

interface VocabularyModuleProps {
  lang: LangCode;
  /** Used to keep each child's progress separate on a shared device. */
  learnerKey: string;
}

type Mode = 'cards' | 'match';
const LEVELS: LearnLevel[] = ['Pre-A1', 'A1', 'A2'];

function useKnownWords(learnerKey: string) {
  const storageKey = `lilab_vocab_known_${learnerKey}`;
  const [known, setKnown] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(storageKey) || '[]'));
    } catch {
      return new Set();
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify([...known]));
    } catch {
      // storage unavailable: progress is kept for this visit only
    }
  }, [known, storageKey]);
  const mark = (id: string, on: boolean) =>
    setKnown((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  return { known, mark };
}

const shuffle = <T,>(arr: T[]) => [...arr].sort(() => Math.random() - 0.5);

/** Flashcards (see, hear, say) and a tap-to-match game for each themed word deck. */
export const VocabularyModule: React.FC<VocabularyModuleProps> = ({ lang, learnerKey }) => {
  const [level, setLevel] = useState<LearnLevel>('Pre-A1');
  const [deck, setDeck] = useState<VocabDeck | null>(null);
  const [mode, setMode] = useState<Mode>('cards');
  const { known, mark } = useKnownWords(learnerKey);

  const decks = VOCAB_DECKS.filter((d) => d.level === level);

  if (!deck) {
    return (
      <div className="space-y-5">
        <header className="bg-white border border-ink/10 rounded-2xl p-5 space-y-3">
          <h2 className="text-xl font-extrabold text-ink">{biText(lang, 'Word Garden', 'Vườn Từ Vựng')} 🌱</h2>
          <p className="text-sm text-ink/70">
            {biText(
              lang,
              'Look at the picture, listen to the word, say it out loud, then play the matching game.',
              'Nhìn hình, nghe từ, đọc to theo, rồi chơi trò ghép từ.'
            )}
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
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {decks.map((d) => {
            const done = d.words.filter((w) => known.has(`${d.id}:${w.en}`)).length;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setDeck(d);
                  setMode('cards');
                }}
                className="text-left p-4 rounded-2xl bg-white border border-ink/10 hover:border-lantern hover:shadow-sm transition-all cursor-pointer space-y-2"
              >
                <div className="text-4xl" aria-hidden="true">{d.emoji}</div>
                <div className="font-bold text-ink">{biText(lang, d.titleEn, d.titleVi)}</div>
                <div className="h-2 rounded-full bg-ink/8 overflow-hidden" aria-hidden="true">
                  <div className="h-full bg-lagoon" style={{ width: `${(done / d.words.length) * 100}%` }} />
                </div>
                <div className="text-[11px] text-ink/60">
                  {done}/{d.words.length} {biText(lang, 'words learned', 'từ đã thuộc')}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => setDeck(null)} className="px-3 py-1.5 rounded-lg text-sm font-semibold text-ink/75 hover:bg-ink/5 inline-flex items-center gap-1 cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> {biText(lang, 'All decks', 'Tất cả chủ đề')}
        </button>
        <div className="inline-flex bg-white border border-ink/10 rounded-xl p-1">
          {(['cards', 'match'] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${mode === m ? 'bg-ink text-white' : 'text-ink/70'}`}
            >
              {m === 'cards' ? biText(lang, 'Flashcards', 'Thẻ từ') : biText(lang, 'Match game', 'Trò ghép từ')}
            </button>
          ))}
        </div>
      </div>
      <h2 className="text-lg font-extrabold text-ink">
        {deck.emoji} {biText(lang, deck.titleEn, deck.titleVi)} <span className="text-xs font-semibold text-ink/50">· {deck.level}</span>
      </h2>
      {mode === 'cards' ? <Flashcards lang={lang} deck={deck} known={known} mark={mark} /> : <MatchGame lang={lang} deck={deck} onWin={(ids) => ids.forEach((id) => mark(id, true))} />}
    </div>
  );
};

const Flashcards: React.FC<{ lang: LangCode; deck: VocabDeck; known: Set<string>; mark: (id: string, on: boolean) => void }> = ({ lang, deck, known, mark }) => {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const w = deck.words[i];
  const id = `${deck.id}:${w.en}`;
  const go = (d: number) => {
    setFlipped(false);
    setI((p) => (p + d + deck.words.length) % deck.words.length);
  };
  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-label={biText(lang, 'Turn the card', 'Lật thẻ')}
        className="w-full max-w-md mx-auto block aspect-[4/3] rounded-3xl border-2 border-ink/10 bg-white shadow-sm hover:shadow-md transition-all cursor-pointer p-6"
      >
        {!flipped ? (
          <div className="h-full flex flex-col items-center justify-center gap-3">
            <div className="text-7xl" aria-hidden="true">{w.emoji}</div>
            <div className="text-3xl font-extrabold text-ink">{w.en}</div>
            <div className="text-[11px] text-ink/50">{biText(lang, 'Tap to see the meaning', 'Chạm để xem nghĩa')}</div>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-center">
            <div className="text-2xl font-bold text-lantern">{w.vi}</div>
            <div className="text-base text-ink/80 italic">“{w.example}”</div>
          </div>
        )}
      </button>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" onClick={() => go(-1)} aria-label={biText(lang, 'Previous word', 'Từ trước')} className="p-2.5 rounded-full border border-ink/15 bg-white cursor-pointer">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => speakEnglish(w.en)} className="px-4 py-2.5 rounded-full bg-lagoon text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer">
          <Volume2 className="w-4 h-4" /> {biText(lang, 'Listen', 'Nghe')}
        </button>
        <button type="button" onClick={() => speakEnglish(w.example, 0.8)} className="px-4 py-2.5 rounded-full border border-lagoon text-lagoon text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer">
          <Volume2 className="w-4 h-4" /> {biText(lang, 'Sentence', 'Câu ví dụ')}
        </button>
        <button
          type="button"
          aria-pressed={known.has(id)}
          onClick={() => mark(id, !known.has(id))}
          className={`px-4 py-2.5 rounded-full text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer border ${known.has(id) ? 'bg-sun border-sun text-ink' : 'bg-white border-ink/15 text-ink/75'}`}
        >
          <Check className="w-4 h-4" /> {known.has(id) ? biText(lang, 'I know it!', 'Đã thuộc!') : biText(lang, 'I know this word', 'Em đã thuộc')}
        </button>
        <button type="button" onClick={() => go(1)} aria-label={biText(lang, 'Next word', 'Từ tiếp theo')} className="p-2.5 rounded-full border border-ink/15 bg-white cursor-pointer">
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
      <p className="text-center text-xs text-ink/55">
        {i + 1} / {deck.words.length} · {biText(lang, 'Say the word out loud three times!', 'Đọc to từ này 3 lần nhé!')}
      </p>
    </div>
  );
};

const MatchGame: React.FC<{ lang: LangCode; deck: VocabDeck; onWin: (ids: string[]) => void }> = ({ lang, deck, onWin }) => {
  const [round, setRound] = useState(0);
  const words = useMemo(() => shuffle(deck.words).slice(0, 6), [deck, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const right = useMemo(() => shuffle(words), [words]);
  const [pick, setPick] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const won = matched.length === words.length;

  useEffect(() => {
    setMatched([]);
    setPick(null);
    setTries(0);
  }, [words]);

  useEffect(() => {
    if (won) onWin(words.map((w) => `${deck.id}:${w.en}`));
  }, [won]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (en: string) => {
    if (!pick || matched.includes(en)) return;
    setTries((t) => t + 1);
    if (pick === en) {
      setMatched((m) => [...m, en]);
      speakEnglish(en);
      setPick(null);
    } else {
      setWrong(en);
      setTimeout(() => setWrong(null), 600);
    }
  };

  if (won) {
    return (
      <div className="text-center py-8 space-y-3 bg-white rounded-2xl border border-ink/10">
        <div className="text-5xl" aria-hidden="true">🌟</div>
        <div className="text-lg font-extrabold text-ink">{biText(lang, 'Brilliant! All matched.', 'Tuyệt vời! Em đã ghép đúng hết.')}</div>
        <div className="text-sm text-ink/60">
          {tries} {biText(lang, 'taps', 'lần chạm')}
        </div>
        <button type="button" onClick={() => setRound((r) => r + 1)} className="px-4 py-2 rounded-full bg-lantern text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer">
          <Shuffle className="w-4 h-4" /> {biText(lang, 'Play again', 'Chơi lại')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink/70">{biText(lang, 'Tap a picture, then tap its English word.', 'Chạm vào một hình, rồi chạm vào từ tiếng Anh đúng.')}</p>
      <div className="grid grid-cols-2 gap-3 max-w-xl">
        <div className="space-y-2">
          {words.map((w) => (
            <button
              key={w.en}
              type="button"
              disabled={matched.includes(w.en)}
              aria-pressed={pick === w.en}
              onClick={() => setPick(w.en)}
              className={`w-full h-14 rounded-xl border-2 text-3xl cursor-pointer transition-all ${
                matched.includes(w.en) ? 'opacity-30 border-lagoon' : pick === w.en ? 'border-lantern bg-lantern/10 scale-[1.02]' : 'border-ink/10 bg-white'
              }`}
              aria-label={w.vi}
            >
              {w.emoji}
            </button>
          ))}
        </div>
        <div className="space-y-2">
          {right.map((w) => (
            <button
              key={w.en}
              type="button"
              disabled={matched.includes(w.en)}
              onClick={() => choose(w.en)}
              className={`w-full h-14 rounded-xl border-2 text-base font-bold cursor-pointer transition-all ${
                matched.includes(w.en) ? 'opacity-30 border-lagoon bg-lagoon/10' : wrong === w.en ? 'border-[#DC2626] bg-[#FDECEC] animate-pulse' : 'border-ink/10 bg-white text-ink'
              }`}
            >
              {w.en}
            </button>
          ))}
        </div>
      </div>
      <button type="button" onClick={() => setRound((r) => r + 1)} className="text-xs font-semibold text-ink/60 inline-flex items-center gap-1 cursor-pointer">
        <RotateCcw className="w-3.5 h-3.5" /> {biText(lang, 'New words', 'Từ mới')}
      </button>
    </div>
  );
};
