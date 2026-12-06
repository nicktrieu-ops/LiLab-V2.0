import React, { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { ClipboardCheck, Eye, EyeOff, Star, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { biText } from '../../i18n';
import { branchOf, filterByBranch, getActiveWriteBranch } from '../../services/branches';
import { PanelCard, SectionHeader } from '../ui/Primitives';
import type { AcademyClass, LangCode, TeacherProfile, TeacherReview, UserProfile } from '../../types';

export const TEACHER_CRITERIA: Array<{ id: string; en: string; vi: string }> = [
  { id: 'planning', en: 'Lesson planning', vi: 'Chuẩn bị bài giảng' },
  { id: 'engagement', en: 'Energy and engagement', vi: 'Năng lượng & thu hút' },
  { id: 'vak', en: 'Visual, audio and hands-on variety', vi: 'Đa dạng nhìn - nghe - vận động' },
  { id: 'wellbeing', en: 'Care for each child', vi: 'Quan tâm từng bé' },
  { id: 'language', en: 'English modelling', vi: 'Làm mẫu tiếng Anh' },
  { id: 'communication', en: 'Parent communication', vi: 'Trao đổi với phụ huynh' },
  { id: 'punctuality', en: 'Punctuality and reports', vi: 'Đúng giờ & báo cáo' },
];

const REVIEW_TYPES: Array<{ id: NonNullable<TeacherReview['reviewType']>; en: string; vi: string }> = [
  { id: 'observation', en: 'Class observation', vi: 'Dự giờ' },
  { id: 'monthly', en: 'Monthly review', vi: 'Đánh giá tháng' },
  { id: 'term', en: 'End of term', vi: 'Cuối khoá' },
  { id: 'parent_feedback', en: 'Parent feedback', vi: 'Phản hồi phụ huynh' },
];

interface TeacherReviewsPanelProps {
  lang: LangCode;
  currentUser: UserProfile;
  teachers: TeacherProfile[];
  classes: AcademyClass[];
  scopedBranch: string | null;
  branchFilter: string;
  onFlash: (msg: string) => void;
}

const today = () => new Date().toISOString().slice(0, 10);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export const Stars: React.FC<{ value: number; size?: string }> = ({ value, size = 'w-3.5 h-3.5' }) => (
  <span className="inline-flex" aria-label={`${value.toFixed(1)} / 5`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star key={n} className={`${size} ${n <= Math.round(value) ? 'fill-sun text-sun' : 'text-ink/20'}`} />
    ))}
  </span>
);

/** Admin "Teacher assessment" tab: rate teachers on LiLab's teaching standards and keep a history. */
export const TeacherReviewsPanel: React.FC<TeacherReviewsPanelProps> = ({ lang, currentUser, teachers, classes, scopedBranch, branchFilter, onFlash }) => {
  const [reviews, setReviews] = useState<TeacherReview[]>([]);
  const [teacherId, setTeacherId] = useState('');
  const [form, setForm] = useState({
    reviewDate: today(),
    reviewType: 'observation' as NonNullable<TeacherReview['reviewType']>,
    classId: '',
    scores: Object.fromEntries(TEACHER_CRITERIA.map((c) => [c.id, 4])) as Record<string, number>,
    strengths: '',
    improvements: '',
    sharedWithTeacher: true,
  });
  const [busy, setBusy] = useState(false);
  const [filterTeacher, setFilterTeacher] = useState('all');

  useEffect(() => {
    const ref = scopedBranch ? query(collection(db, 'teacher_reviews'), where('branchId', '==', scopedBranch)) : collection(db, 'teacher_reviews');
    return onSnapshot(
      ref,
      (snap) => setReviews(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as TeacherReview)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'teacher_reviews')
    );
  }, [scopedBranch]);

  const teacher = teachers.find((t) => t.id === teacherId);
  const teacherClasses = classes.filter((c) => teacher && c.teacherEmail === teacher.teacherEmail);
  const overall = avg(Object.values(form.scores));

  const visible = useMemo(
    () =>
      filterByBranch(reviews, branchFilter)
        .filter((r) => filterTeacher === 'all' || r.teacherId === filterTeacher)
        .sort((a, b) => b.reviewDate.localeCompare(a.reviewDate)),
    [reviews, branchFilter, filterTeacher]
  );

  const summary = useMemo(() => {
    const by = new Map<string, { name: string; overall: number[] }>();
    filterByBranch(reviews, branchFilter).forEach((r) => {
      const e = by.get(r.teacherId) || { name: r.teacherName, overall: [] };
      e.overall.push(r.overall);
      by.set(r.teacherId, e);
    });
    return [...by.entries()].map(([id, e]) => ({ id, name: e.name, avg: avg(e.overall), count: e.overall.length })).sort((a, b) => b.avg - a.avg);
  }, [reviews, branchFilter]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacher) return;
    setBusy(true);
    try {
      const id = `trv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const cls = classes.find((c) => c.id === form.classId);
      const payload: Record<string, unknown> = {
        teacherId: teacher.id,
        teacherEmail: teacher.teacherEmail,
        teacherName: teacher.fullName,
        branchId: scopedBranch || teacher.branchId || getActiveWriteBranch(),
        reviewDate: form.reviewDate,
        reviewType: form.reviewType,
        scores: form.scores,
        overall: Math.round(overall * 10) / 10,
        sharedWithTeacher: form.sharedWithTeacher,
        reviewerUid: currentUser.uid,
        reviewerEmail: currentUser.email,
        reviewerName: currentUser.displayName || currentUser.email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cls) {
        payload.classId = cls.id;
        payload.className = cls.name;
      }
      if (form.strengths.trim()) payload.strengths = form.strengths.trim().slice(0, 2000);
      if (form.improvements.trim()) payload.improvements = form.improvements.trim().slice(0, 2000);
      await setDoc(doc(db, 'teacher_reviews', id), payload);
      onFlash(biText(lang, `Review for ${teacher.fullName} saved.`, `Đã lưu đánh giá cho ${teacher.fullName}.`));
      setForm((f) => ({ ...f, strengths: '', improvements: '' }));
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'teacher_reviews');
    } finally {
      setBusy(false);
    }
  };

  const toggleShare = async (r: TeacherReview) => {
    try {
      await updateDoc(doc(db, 'teacher_reviews', r.id), { sharedWithTeacher: !r.sharedWithTeacher, updatedAt: serverTimestamp() });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `teacher_reviews/${r.id}`);
    }
  };
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const remove = async (r: TeacherReview) => {
    if (confirmId !== r.id) {
      setConfirmId(r.id);
      return;
    }
    setConfirmId(null);
    try {
      await deleteDoc(doc(db, 'teacher_reviews', r.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `teacher_reviews/${r.id}`);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <PanelCard padding="lg" className="xl:col-span-5 space-y-4">
        <SectionHeader
          meta={biText(lang, 'Teacher assessment', 'Đánh giá giáo viên')}
          title={biText(lang, 'Rate a teacher', 'Đánh giá giáo viên')}
          subtitle={biText(lang, 'Score each LiLab teaching standard from 1 to 5. Shared reviews appear in the teacher’s portal.', 'Chấm từng tiêu chí giảng dạy của LiLab từ 1 đến 5. Đánh giá được chia sẻ sẽ hiện trong cổng giáo viên.')}
        />
        <form onSubmit={save} className="space-y-3">
          <label className="block text-xs font-semibold text-ink/75">
            {biText(lang, 'Teacher', 'Giáo viên')} *
            <select required value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-ink/15 bg-white text-sm">
              <option value="">{biText(lang, 'Choose a teacher', 'Chọn giáo viên')}</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold text-ink/75">
              {biText(lang, 'Date', 'Ngày')}
              <input type="date" value={form.reviewDate} onChange={(e) => setForm((f) => ({ ...f, reviewDate: e.target.value }))} className="mt-1 w-full px-3 py-2 rounded-lg border border-ink/15 bg-white text-sm" />
            </label>
            <label className="text-xs font-semibold text-ink/75">
              {biText(lang, 'Type', 'Loại')}
              <select value={form.reviewType} onChange={(e) => setForm((f) => ({ ...f, reviewType: e.target.value as typeof f.reviewType }))} className="mt-1 w-full px-3 py-2 rounded-lg border border-ink/15 bg-white text-sm">
                {REVIEW_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {biText(lang, t.en, t.vi)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {teacherClasses.length > 0 && (
            <label className="block text-xs font-semibold text-ink/75">
              {biText(lang, 'Class observed', 'Lớp dự giờ')}
              <select value={form.classId} onChange={(e) => setForm((f) => ({ ...f, classId: e.target.value }))} className="mt-1 w-full px-3 py-2 rounded-lg border border-ink/15 bg-white text-sm">
                <option value="">{biText(lang, 'Not linked to a class', 'Không gắn với lớp')}</option>
                {teacherClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="space-y-2 p-3 rounded-xl bg-paper border border-ink/8">
            {TEACHER_CRITERIA.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink/80">{biText(lang, c.en, c.vi)}</span>
                <div className="flex gap-1" role="radiogroup" aria-label={biText(lang, c.en, c.vi)}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={form.scores[c.id] === n}
                      onClick={() => setForm((f) => ({ ...f, scores: { ...f.scores, [c.id]: n } }))}
                      className={`w-7 h-7 rounded-md text-xs font-bold cursor-pointer border ${form.scores[c.id] >= n ? 'bg-sun border-sun text-ink' : 'bg-white border-ink/12 text-ink/40'}`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between pt-2 border-t border-ink/8 text-sm font-bold">
              <span>{biText(lang, 'Overall', 'Tổng điểm')}</span>
              <span className="flex items-center gap-2">
                <Stars value={overall} /> <span className="font-mono-num">{overall.toFixed(1)}</span>
              </span>
            </div>
          </div>
          <textarea rows={2} value={form.strengths} onChange={(e) => setForm((f) => ({ ...f, strengths: e.target.value }))} placeholder={biText(lang, 'What went well', 'Điểm mạnh')} className="w-full p-3 rounded-lg border border-ink/15 text-sm" />
          <textarea rows={2} value={form.improvements} onChange={(e) => setForm((f) => ({ ...f, improvements: e.target.value }))} placeholder={biText(lang, 'One or two things to work on', 'Một hai điều cần cải thiện')} className="w-full p-3 rounded-lg border border-ink/15 text-sm" />
          <label className="flex items-center gap-2 text-xs font-semibold text-ink/75">
            <input type="checkbox" checked={form.sharedWithTeacher} onChange={(e) => setForm((f) => ({ ...f, sharedWithTeacher: e.target.checked }))} />
            {biText(lang, 'Share this review with the teacher', 'Chia sẻ đánh giá này với giáo viên')}
          </label>
          <button type="submit" disabled={busy || !teacher} className="w-full py-2.5 rounded-lg bg-ink text-white text-sm font-semibold cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5">
            <ClipboardCheck className="w-4 h-4" />
            {busy ? biText(lang, 'Saving…', 'Đang lưu…') : biText(lang, 'Save review', 'Lưu đánh giá')}
          </button>
        </form>
      </PanelCard>

      <div className="xl:col-span-7 space-y-6">
        <PanelCard padding="lg" className="space-y-3">
          <h3 className="font-bold text-ink">{biText(lang, 'Average by teacher', 'Điểm trung bình theo giáo viên')}</h3>
          {summary.length === 0 ? (
            <p className="text-sm text-ink/60">{biText(lang, 'No reviews yet.', 'Chưa có đánh giá nào.')}</p>
          ) : (
            <ul className="space-y-2">
              {summary.map((s) => (
                <li key={s.id} className="flex items-center gap-3 text-sm">
                  <span className="w-40 truncate font-semibold">{s.name}</span>
                  <span className="flex-1 h-2.5 rounded-full bg-ink/8 overflow-hidden">
                    <span className="block h-full bg-lagoon" style={{ width: `${(s.avg / 5) * 100}%` }} />
                  </span>
                  <span className="font-mono-num w-10 text-right">{s.avg.toFixed(1)}</span>
                  <span className="text-xs text-ink/50 w-16 text-right">
                    {s.count} {biText(lang, 'reviews', 'lần')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </PanelCard>

        <PanelCard padding="lg" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-ink">{biText(lang, 'Review history', 'Lịch sử đánh giá')}</h3>
            <select value={filterTeacher} onChange={(e) => setFilterTeacher(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-ink/15 bg-white text-xs">
              <option value="all">{biText(lang, 'All teachers', 'Tất cả giáo viên')}</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}
                </option>
              ))}
            </select>
          </div>
          <ul className="divide-y divide-ink/8">
            {visible.map((r) => (
              <li key={r.id} className="py-3 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm">
                    <span className="font-semibold">{r.teacherName}</span>
                    <span className="text-ink/55">
                      {' '}
                      · {r.reviewDate} · {biText(lang, REVIEW_TYPES.find((t) => t.id === r.reviewType)?.en || '', REVIEW_TYPES.find((t) => t.id === r.reviewType)?.vi || '')}
                      {r.className ? ` · ${r.className}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Stars value={r.overall} />
                    <span className="font-mono-num text-sm font-bold">{r.overall.toFixed(1)}</span>
                    <button type="button" onClick={() => void toggleShare(r)} className="p-1.5 rounded-md hover:bg-ink/5 cursor-pointer" title={r.sharedWithTeacher ? biText(lang, 'Shared with teacher', 'Đã chia sẻ') : biText(lang, 'Private', 'Riêng tư')}>
                      {r.sharedWithTeacher ? <Eye className="w-4 h-4 text-lagoon" /> : <EyeOff className="w-4 h-4 text-ink/40" />}
                    </button>
                    <button type="button" onClick={() => void remove(r)} aria-label={biText(lang, 'Delete review', 'Xoá đánh giá')} className="p-1.5 rounded-md text-lotus hover:bg-lotus/10 cursor-pointer text-xs font-semibold inline-flex items-center gap-1">
                      <Trash2 className="w-4 h-4" />
                      {confirmId === r.id && biText(lang, 'Tap again', 'Bấm lần nữa')}
                    </button>
                  </div>
                </div>
                {(r.strengths || r.improvements) && (
                  <div className="text-xs text-ink/70 space-y-0.5">
                    {r.strengths && <p>👍 {r.strengths}</p>}
                    {r.improvements && <p>🎯 {r.improvements}</p>}
                  </div>
                )}
                {!scopedBranch && branchOf(r) !== 'hq' && <div className="text-[10px] text-ink/45">{branchOf(r)}</div>}
              </li>
            ))}
          </ul>
        </PanelCard>
      </div>
    </div>
  );
};
