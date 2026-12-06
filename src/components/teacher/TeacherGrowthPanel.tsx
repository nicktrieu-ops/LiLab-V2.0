import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../firebase';
import { biText } from '../../i18n';
import { Stars, TEACHER_CRITERIA } from '../admin/TeacherReviewsPanel';
import { CAN_DO, FACE } from '../student/SelfCheckIn';
import type { LangCode, SelfAssessment, TeacherReview, UserProfile } from '../../types';

interface Props {
  lang: LangCode;
  currentUser: UserProfile;
}

const FEELING_EMOJI: Record<string, string> = { great: '🤩', good: '😊', okay: '😐', hard: '😣' };

/** Teacher view: children's weekly "I can..." check-ins and the reviews admins shared with me. */
export const TeacherGrowthPanel: React.FC<Props> = ({ lang, currentUser }) => {
  const email = currentUser.email.toLowerCase();
  const [checkIns, setCheckIns] = useState<SelfAssessment[]>([]);
  const [reviews, setReviews] = useState<TeacherReview[]>([]);

  useEffect(() => {
    const u1 = onSnapshot(
      query(collection(db, 'self_assessments'), where('teacherEmails', 'array-contains', email)),
      (snap) => setCheckIns(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SelfAssessment)),
      () => setCheckIns([])
    );
    const u2 = onSnapshot(
      query(collection(db, 'teacher_reviews'), where('teacherEmail', '==', email), where('sharedWithTeacher', '==', true)),
      (snap) => setReviews(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as TeacherReview)),
      () => setReviews([])
    );
    return () => {
      u1();
      u2();
    };
  }, [email]);

  const latestByStudent = useMemo(() => {
    const m = new Map<string, SelfAssessment>();
    checkIns.forEach((c) => {
      const prev = m.get(c.studentId);
      if (!prev || (c.weekNumber || 0) > (prev.weekNumber || 0)) m.set(c.studentId, c);
    });
    return [...m.values()].sort((a, b) => a.studentName.localeCompare(b.studentName));
  }, [checkIns]);

  const sortedReviews = [...reviews].sort((a, b) => b.reviewDate.localeCompare(a.reviewDate));

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <section className="bg-white border border-ink-soft/12 rounded-xl p-6 space-y-4">
        <div>
          <h3 className="font-display text-lg font-bold text-ink-soft">{biText(lang, 'Children’s self check-ins', 'Học viên tự đánh giá')}</h3>
          <p className="text-xs text-ink/60">{biText(lang, 'What each child says they can do this week (latest check-in).', 'Điều mỗi bé tự nhận làm được trong tuần (lần gần nhất).')}</p>
        </div>
        {latestByStudent.length === 0 ? (
          <p className="text-sm text-ink/60">{biText(lang, 'No check-ins yet. Children fill them in from the Reports tab.', 'Chưa có. Học viên điền ở mục Báo cáo.')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] text-ink/60 border-b border-ink/10">
                  <th className="py-2 pr-2 font-semibold">{biText(lang, 'Child', 'Bé')}</th>
                  {CAN_DO.map((c) => (
                    <th key={c.id} className="py-2 px-1 font-semibold text-center" title={biText(lang, c.en, c.vi)}>
                      {c.emoji}
                    </th>
                  ))}
                  <th className="py-2 px-1 font-semibold text-center">{biText(lang, 'Mood', 'Cảm xúc')}</th>
                </tr>
              </thead>
              <tbody>
                {latestByStudent.map((s) => (
                  <tr key={s.id} className="border-b border-ink/6">
                    <td className="py-2 pr-2">
                      <div className="font-semibold truncate max-w-[10rem]">{s.studentName}</div>
                      <div className="text-[10px] text-ink/50">
                        {biText(lang, 'Week', 'Tuần')} {s.weekNumber}
                        {s.note ? ` · “${s.note}”` : ''}
                      </div>
                    </td>
                    {CAN_DO.map((c) => (
                      <td key={c.id} className="py-2 px-1 text-center text-lg" aria-label={biText(lang, FACE.find((f) => f.n === s.answers?.[c.id])?.en || 'No answer', FACE.find((f) => f.n === s.answers?.[c.id])?.vi || 'Chưa trả lời')}>
                        {FACE.find((f) => f.n === s.answers?.[c.id])?.emoji || '·'}
                      </td>
                    ))}
                    <td className="py-2 px-1 text-center text-lg">{s.feeling ? FEELING_EMOJI[s.feeling] : '·'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-[10px] text-ink/50 mt-2">🌱 {biText(lang, 'not yet', 'chưa được')} · 🙂 {biText(lang, 'a little', 'một chút')} · 😄 {biText(lang, 'yes', 'được rồi')}</p>
          </div>
        )}
      </section>

      <section className="bg-white border border-ink-soft/12 rounded-xl p-6 space-y-4">
        <div>
          <h3 className="font-display text-lg font-bold text-ink-soft">{biText(lang, 'My teaching reviews', 'Đánh giá giảng dạy của tôi')}</h3>
          <p className="text-xs text-ink/60">{biText(lang, 'Reviews the academy shared with you.', 'Các đánh giá học viện đã chia sẻ với bạn.')}</p>
        </div>
        {sortedReviews.length === 0 ? (
          <p className="text-sm text-ink/60">{biText(lang, 'No shared reviews yet.', 'Chưa có đánh giá được chia sẻ.')}</p>
        ) : (
          <ul className="space-y-3">
            {sortedReviews.map((r) => (
              <li key={r.id} className="p-3 rounded-xl bg-paper border border-ink/8 space-y-2">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold">
                    {r.reviewDate}
                    {r.className ? ` · ${r.className}` : ''}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Stars value={r.overall} /> <span className="font-mono-num font-bold">{r.overall.toFixed(1)}</span>
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                  {TEACHER_CRITERIA.filter((c) => r.scores?.[c.id]).map((c) => (
                    <div key={c.id} className="flex items-center justify-between text-xs">
                      <span className="text-ink/70">{biText(lang, c.en, c.vi)}</span>
                      <span className="font-mono-num font-bold">{r.scores[c.id]}/5</span>
                    </div>
                  ))}
                </div>
                {r.strengths && <p className="text-xs text-ink/75">👍 {r.strengths}</p>}
                {r.improvements && <p className="text-xs text-ink/75">🎯 {r.improvements}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
