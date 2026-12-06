import React, { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { biText } from '../../i18n';
import type { LangCode, SelfAssessment, StudentProfile, UserProfile } from '../../types';

export const CAN_DO: Array<{ id: string; en: string; vi: string; emoji: string }> = [
  { id: 'words', en: 'I can say new words from class.', vi: 'Em nói được từ mới đã học.', emoji: '🗣️' },
  { id: 'listen', en: 'I can understand my teacher.', vi: 'Em hiểu cô/thầy nói.', emoji: '👂' },
  { id: 'read', en: 'I can read a short story.', vi: 'Em đọc được truyện ngắn.', emoji: '📖' },
  { id: 'speak', en: 'I can speak in front of the class.', vi: 'Em nói được trước lớp.', emoji: '🎤' },
  { id: 'friends', en: 'I can work well with my friends.', vi: 'Em làm việc nhóm vui vẻ với bạn.', emoji: '🤝' },
  { id: 'feelings', en: 'I can name my feelings.', vi: 'Em gọi tên được cảm xúc của mình.', emoji: '💛' },
];

export const FACE: Array<{ n: number; emoji: string; en: string; vi: string }> = [
  { n: 1, emoji: '🌱', en: 'Not yet', vi: 'Chưa được' },
  { n: 2, emoji: '🙂', en: 'A little', vi: 'Một chút' },
  { n: 3, emoji: '😄', en: 'Yes!', vi: 'Được rồi!' },
];

const FEELINGS: Array<{ id: NonNullable<SelfAssessment['feeling']>; emoji: string; en: string; vi: string }> = [
  { id: 'great', emoji: '🤩', en: 'Great', vi: 'Tuyệt vời' },
  { id: 'good', emoji: '😊', en: 'Good', vi: 'Vui' },
  { id: 'okay', emoji: '😐', en: 'Okay', vi: 'Bình thường' },
  { id: 'hard', emoji: '😣', en: 'Hard', vi: 'Hơi khó' },
];

const isoWeek = (d = new Date()) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y.getTime()) / 86400000 + 1) / 7);
};

interface SelfCheckInProps {
  lang: LangCode;
  currentUser: UserProfile;
  student: StudentProfile | null;
}

/** The child's own weekly "I can..." check-in. Teachers and family see the answers. */
export const SelfCheckIn: React.FC<SelfCheckInProps> = ({ lang, currentUser, student }) => {
  const week = isoWeek();
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [feeling, setFeeling] = useState<SelfAssessment['feeling']>();
  const [note, setNote] = useState('');
  const [history, setHistory] = useState<SelfAssessment[]>([]);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!student) return;
    return onSnapshot(
      query(collection(db, 'self_assessments'), where('ownerUid', '==', currentUser.uid)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SelfAssessment).filter((r) => r.studentId === student.id);
        rows.sort((a, b) => (b.weekNumber || 0) - (a.weekNumber || 0));
        setHistory(rows);
        const mine = rows.find((r) => r.weekNumber === week);
        if (mine) {
          setAnswers(mine.answers || {});
          setFeeling(mine.feeling);
          setNote(mine.note || '');
        }
      },
      () => setHistory([])
    );
  }, [currentUser.uid, student?.id, week]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!student) return null;

  const save = async () => {
    setBusy(true);
    try {
      const id = `sa_${student.id}_${new Date().getFullYear()}w${week}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      const existing = history.find((r) => r.id === id);
      const payload: Record<string, unknown> = {
        studentId: student.id,
        studentName: student.fullName,
        ownerUid: currentUser.uid,
        weekNumber: week,
        answers,
        teacherEmails: (student.assignedTeacherEmails || []).slice(0, 10),
        branchId: student.branchId || 'hq',
        createdAt: existing?.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (student.parentEmail) payload.parentEmail = student.parentEmail;
      if (student.studentEmail) payload.studentEmail = student.studentEmail;
      if (feeling) payload.feeling = feeling;
      if (note.trim()) payload.note = note.trim().slice(0, 500);
      await setDoc(doc(db, 'self_assessments', id), payload);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'self_assessments');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-4" aria-labelledby="self-checkin-title">
      <div>
        <h3 id="self-checkin-title" className="text-lg font-extrabold text-ink">
          {biText(lang, 'My week: what I can do', 'Tuần này em làm được gì?')} ✨
        </h3>
        <p className="text-xs text-ink/60">
          {biText(lang, `Week ${week}. Tap a face for each sentence. Your teacher will see it.`, `Tuần ${week}. Chạm vào gương mặt cho mỗi câu. Cô/thầy sẽ xem nhé.`)}
        </p>
      </div>
      <ul className="space-y-2">
        {CAN_DO.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-paper">
            <span className="text-sm font-semibold text-ink">
              <span aria-hidden="true">{c.emoji}</span> {biText(lang, c.en, c.vi)}
            </span>
            <span className="flex gap-1.5" role="radiogroup" aria-label={biText(lang, c.en, c.vi)}>
              {FACE.map((f) => (
                <button
                  key={f.n}
                  type="button"
                  role="radio"
                  aria-checked={answers[c.id] === f.n}
                  aria-label={biText(lang, f.en, f.vi)}
                  title={biText(lang, f.en, f.vi)}
                  onClick={() => setAnswers((a) => ({ ...a, [c.id]: f.n }))}
                  className={`w-10 h-10 rounded-full text-xl cursor-pointer border-2 transition-transform ${answers[c.id] === f.n ? 'border-lantern bg-lantern/10 scale-110' : 'border-transparent bg-white'}`}
                >
                  {f.emoji}
                </button>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <div className="space-y-2">
        <div className="text-sm font-semibold text-ink">{biText(lang, 'How did class feel this week?', 'Tuần này em thấy lớp học thế nào?')}</div>
        <div className="flex flex-wrap gap-2">
          {FEELINGS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={feeling === f.id}
              onClick={() => setFeeling(f.id)}
              className={`px-3 py-2 rounded-xl border-2 text-sm font-semibold cursor-pointer ${feeling === f.id ? 'border-lantern bg-lantern/10' : 'border-ink/10 bg-white'}`}
            >
              <span aria-hidden="true">{f.emoji}</span> {biText(lang, f.en, f.vi)}
            </button>
          ))}
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder={biText(lang, 'Something I want to tell my teacher (optional)', 'Điều em muốn nói với cô/thầy (không bắt buộc)')} className="w-full px-3 py-2 rounded-lg border border-ink/15 text-sm" />
      </div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => void save()} disabled={busy || Object.keys(answers).length === 0} className="px-5 py-2.5 rounded-full bg-lantern text-white font-bold cursor-pointer disabled:opacity-40">
          {busy ? biText(lang, 'Saving…', 'Đang lưu…') : biText(lang, 'Send to my teacher', 'Gửi cô/thầy')}
        </button>
        {saved && <span role="status" className="text-sm font-semibold text-lagoon">{biText(lang, 'Saved! Well done.', 'Đã lưu! Giỏi lắm.')}</span>}
      </div>
      {history.length > 1 && (
        <p className="text-[11px] text-ink/50">
          {biText(lang, 'Earlier check-ins', 'Các lần trước')}: {history.filter((h) => h.weekNumber !== week).slice(0, 6).map((h) => `${biText(lang, 'W', 'T')}${h.weekNumber}`).join(' · ')}
        </p>
      )}
    </section>
  );
};
