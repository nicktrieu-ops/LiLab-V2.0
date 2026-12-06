import React, { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { BookMarked, CalendarClock, CheckCircle2, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { biText } from '../../i18n';
import type { AcademyClass, HomeworkItem, LangCode, UserProfile } from '../../types';

const tomorrow = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const todayIso = () => new Date().toISOString().slice(0, 10);

function useHomework(classIds: string[]) {
  const [rows, setRows] = useState<HomeworkItem[]>([]);
  const key = classIds.slice(0, 30).join(',');
  useEffect(() => {
    if (!key) {
      setRows([]);
      return;
    }
    return onSnapshot(
      query(collection(db, 'homework'), where('classId', 'in', key.split(','))),
      (snap) => setRows(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as HomeworkItem)),
      () => setRows([])
    );
  }, [key]);
  return rows;
}

interface TeacherHomeworkProps {
  lang: LangCode;
  currentUser: UserProfile;
  classes: AcademyClass[];
}

/** Teacher: set homework for a class. Families get a reminder the day before it is due. */
export const TeacherHomework: React.FC<TeacherHomeworkProps> = ({ lang, currentUser, classes }) => {
  const email = currentUser.email.toLowerCase();
  const myClasses = classes.filter((c) => (c.teacherEmail || '').toLowerCase() === email || currentUser.role === 'admin' || currentUser.role === 'super_admin');
  const rows = useHomework(myClasses.map((c) => c.id));
  const [form, setForm] = useState({ classId: '', titleEn: '', titleVi: '', details: '', dueDate: tomorrow() });
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = myClasses.find((c) => c.id === (form.classId || myClasses[0]?.id));
    if (!cls) return;
    setBusy(true);
    try {
      const id = `hw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const titleEn = form.titleEn.trim() || form.titleVi.trim();
      const titleVi = form.titleVi.trim() || titleEn;
      const payload: Record<string, unknown> = {
        classId: cls.id,
        className: cls.name,
        titleEn,
        titleVi,
        dueDate: form.dueDate,
        teacherEmail: cls.teacherEmail.toLowerCase() === email ? email : cls.teacherEmail,
        teacherName: cls.teacherName,
        branchId: cls.branchId || 'hq',
        createdByUid: currentUser.uid,
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (form.details.trim()) {
        payload.detailsEn = form.details.trim().slice(0, 3000);
        payload.detailsVi = form.details.trim().slice(0, 3000);
      }
      await setDoc(doc(db, 'homework', id), payload);
      setForm((f) => ({ ...f, titleEn: '', titleVi: '', details: '' }));
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'homework');
    } finally {
      setBusy(false);
    }
  };

  const close = async (h: HomeworkItem) => {
    try {
      await updateDoc(doc(db, 'homework', h.id), { status: h.status === 'closed' ? 'open' : 'closed', updatedAt: serverTimestamp() });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `homework/${h.id}`);
    }
  };
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const remove = async (h: HomeworkItem) => {
    if (confirmId !== h.id) {
      setConfirmId(h.id);
      return;
    }
    setConfirmId(null);
    try {
      await deleteDoc(doc(db, 'homework', h.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `homework/${h.id}`);
    }
  };

  const sorted = [...rows].sort((a, b) => (a.status === 'closed' ? 1 : 0) - (b.status === 'closed' ? 1 : 0) || a.dueDate.localeCompare(b.dueDate));

  return (
    <section className="bg-white border border-ink-soft/12 rounded-xl p-6 space-y-4">
      <div>
        <h3 className="font-display text-lg font-bold text-ink-soft flex items-center gap-2">
          <BookMarked className="w-5 h-5 text-lantern" /> {biText(lang, 'Homework', 'Bài tập về nhà')}
        </h3>
        <p className="text-xs text-ink/60">{biText(lang, 'Families see it in their portal and get a reminder the day before it is due.', 'Phụ huynh thấy trong cổng thông tin và được nhắc trước hạn 1 ngày.')}</p>
      </div>
      {myClasses.length === 0 ? (
        <p className="text-sm text-ink/60">{biText(lang, 'You have no classes yet.', 'Bạn chưa có lớp nào.')}</p>
      ) : (
        <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <select value={form.classId || myClasses[0]?.id} onChange={(e) => setForm((f) => ({ ...f, classId: e.target.value }))} className="px-3 py-2 rounded-lg border border-ink/15 bg-white text-sm" aria-label={biText(lang, 'Class', 'Lớp')}>
            {myClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <label className="text-xs font-semibold text-ink/70 flex items-center gap-2">
            {biText(lang, 'Due', 'Hạn nộp')}
            <input type="date" min={todayIso()} required value={form.dueDate} onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))} className="flex-1 px-3 py-2 rounded-lg border border-ink/15 bg-white text-sm" />
          </label>
          <input value={form.titleEn} onChange={(e) => setForm((f) => ({ ...f, titleEn: e.target.value }))} maxLength={200} placeholder={biText(lang, 'Title in English', 'Tiêu đề tiếng Anh')} className="px-3 py-2 rounded-lg border border-ink/15 text-sm" />
          <input value={form.titleVi} onChange={(e) => setForm((f) => ({ ...f, titleVi: e.target.value }))} maxLength={200} placeholder={biText(lang, 'Title in Vietnamese', 'Tiêu đề tiếng Việt')} className="px-3 py-2 rounded-lg border border-ink/15 text-sm" />
          <textarea rows={2} value={form.details} onChange={(e) => setForm((f) => ({ ...f, details: e.target.value }))} maxLength={3000} placeholder={biText(lang, 'What to do (optional)', 'Hướng dẫn (không bắt buộc)')} className="sm:col-span-2 p-3 rounded-lg border border-ink/15 text-sm" />
          <button type="submit" disabled={busy || (!form.titleEn.trim() && !form.titleVi.trim())} className="sm:col-span-2 py-2.5 rounded-lg bg-ink-soft text-white text-sm font-semibold cursor-pointer disabled:opacity-50">
            {busy ? biText(lang, 'Saving…', 'Đang lưu…') : biText(lang, 'Set homework', 'Giao bài')}
          </button>
        </form>
      )}
      {sorted.length > 0 && (
        <ul className="divide-y divide-ink/8">
          {sorted.map((h) => (
            <li key={h.id} className={`py-2.5 flex items-center justify-between gap-3 ${h.status === 'closed' ? 'opacity-55' : ''}`}>
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{biText(lang, h.titleEn, h.titleVi)}</div>
                <div className="text-xs text-ink/60">
                  {h.className} · {biText(lang, 'due', 'hạn')} <span className="font-mono-num">{h.dueDate}</span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button type="button" onClick={() => void close(h)} className="px-2 py-1 rounded-md text-xs font-semibold hover:bg-ink/5 cursor-pointer">
                  {h.status === 'closed' ? biText(lang, 'Reopen', 'Mở lại') : biText(lang, 'Close', 'Đóng')}
                </button>
                <button type="button" onClick={() => void remove(h)} aria-label={biText(lang, 'Delete homework', 'Xoá bài tập')} className="p-1.5 rounded-md text-lotus hover:bg-lotus/10 cursor-pointer text-xs font-semibold inline-flex items-center gap-1">
                  <Trash2 className="w-4 h-4" />
                  {confirmId === h.id && biText(lang, 'Tap again', 'Bấm lần nữa')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

/** Parent / student: homework for the child's classes, soonest first. */
export const FamilyHomeworkList: React.FC<{ lang: LangCode; classIds: string[] }> = ({ lang, classIds }) => {
  const rows = useHomework(classIds);
  const open = useMemo(() => rows.filter((h) => h.status !== 'closed').sort((a, b) => a.dueDate.localeCompare(b.dueDate)), [rows]);
  if (classIds.length === 0) return null;
  const today = todayIso();
  return (
    <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-3" aria-labelledby="family-hw-title">
      <h3 id="family-hw-title" className="text-lg font-extrabold text-ink flex items-center gap-2">
        <BookMarked className="w-5 h-5 text-lantern" /> {biText(lang, 'Homework', 'Bài tập về nhà')}
      </h3>
      {open.length === 0 ? (
        <p className="text-sm text-ink/60 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 text-lagoon" /> {biText(lang, 'No homework right now.', 'Hiện chưa có bài tập.')}
        </p>
      ) : (
        <ul className="space-y-2">
          {open.map((h) => {
            const late = h.dueDate < today;
            const soon = h.dueDate === today || h.dueDate === tomorrow();
            return (
              <li key={h.id} className="p-3 rounded-xl bg-paper border border-ink/8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-ink">{biText(lang, h.titleEn, h.titleVi)}</span>
                  <span className={`text-xs font-semibold inline-flex items-center gap-1 ${late ? 'text-[#BE123C]' : soon ? 'text-[#B45309]' : 'text-ink/60'}`}>
                    <CalendarClock className="w-3.5 h-3.5" /> {h.dueDate}
                  </span>
                </div>
                <div className="text-xs text-ink/60">
                  {h.className}
                  {h.teacherName ? ` · ${h.teacherName}` : ''}
                </div>
                {(h.detailsVi || h.detailsEn) && <p className="text-xs text-ink/75 mt-1 whitespace-pre-line">{biText(lang, h.detailsEn || '', h.detailsVi || '')}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
