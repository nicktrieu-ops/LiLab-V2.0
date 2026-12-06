import React, { useEffect, useId, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CalendarCheck, CheckCircle2, MessageCircle, Phone, X } from 'lucide-react';
import { db } from '../firebase';
import { biText } from '../i18n';
import { HQ_BRANCH_ID, subscribeBranches } from '../services/branches';
import { LILAB_CONTACT } from './AcademyContactSection';
import type { Branch, LangCode } from '../types';

interface DemoClassModalProps {
  isOpen: boolean;
  lang: LangCode;
  onClose: () => void;
  /** Course picked elsewhere, e.g. in the programme pop-up. */
  programTitle?: string;
}

const field =
  'w-full px-3 py-2.5 rounded-lg border border-ink/15 text-sm bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-lantern/40';

const todayPlus = (days: number) => {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().slice(0, 10);
};

const PROGRAM_CHOICES: Array<[string, string]> = [
  ['English & Values (ages 4–12)', 'Tiếng Anh & Giá trị sống (4–12 tuổi)'],
  ['Music & Poetry', 'Âm nhạc & Thơ ca'],
  ['MC & Public speaking', 'MC & Thuyết trình'],
  ['Cultural exploration', 'Khám phá văn hoá'],
  ['Not sure yet', 'Chưa chắc, cần tư vấn'],
];

/**
 * Public "book a free demo class" form. Saves to demo_requests; admins follow up from the Demo tab
 * and can turn the booking into a CRM lead with one click.
 */
export const DemoClassModal: React.FC<DemoClassModalProps> = ({ isOpen, lang, onClose, programTitle }) => {
  const titleId = useId();
  const firstRef = useRef<HTMLInputElement>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [form, setForm] = useState({
    studentName: '',
    studentAge: '',
    parentName: '',
    parentEmail: '',
    parentPhone: '',
    courseDate: todayPlus(3),
    branchId: HQ_BRANCH_ID,
    programTitle: programTitle || '',
    notes: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const unsub = subscribeBranches((rows) => setBranches(rows.filter((b) => b.status !== 'inactive')));
    const t = setTimeout(() => firstRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      unsub();
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (programTitle) setForm((f) => ({ ...f, programTitle }));
  }, [programTitle]);

  if (!isOpen) return null;

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const phone = form.parentPhone.replace(/[^\d+]/g, '');
    if (phone.length < 9) {
      setError(biText(lang, 'Please enter a phone number we can call or Zalo.', 'Vui lòng nhập số điện thoại để LiLab gọi hoặc nhắn Zalo.'));
      return;
    }
    if (form.courseDate < todayPlus(0)) {
      setError(biText(lang, 'Please pick a date from today onwards.', 'Vui lòng chọn ngày từ hôm nay trở đi.'));
      return;
    }
    setBusy(true);
    try {
      const id = `demo_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const age = Number(form.studentAge);
      const payload: Record<string, unknown> = {
        studentName: form.studentName.trim(),
        parentName: form.parentName.trim(),
        parentEmail: form.parentEmail.trim().toLowerCase(),
        parentPhone: phone.slice(0, 20),
        courseDate: form.courseDate,
        branchId: form.branchId || HQ_BRANCH_ID,
        lang,
        status: 'new',
        createdAt: serverTimestamp(),
      };
      if (Number.isInteger(age) && age >= 2 && age <= 18) payload.studentAge = age;
      if (form.programTitle.trim()) payload.programTitle = form.programTitle.trim().slice(0, 200);
      if (form.notes.trim()) payload.notes = form.notes.trim().slice(0, 1000);
      await setDoc(doc(db, 'demo_requests', id), payload);
      setDone(true);
    } catch {
      setError(
        biText(
          lang,
          `We could not save your booking. Please call or Zalo ${LILAB_CONTACT.hotlineDisplay}.`,
          `Chưa lưu được đăng ký. Vui lòng gọi hoặc nhắn Zalo ${LILAB_CONTACT.hotlineDisplay}.`
        )
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-ink/60 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl shadow-2xl"
      >
        <div className="sticky top-0 bg-white border-b border-ink/8 px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-lg font-extrabold text-ink flex items-center gap-2">
              <CalendarCheck className="w-5 h-5 text-lantern" />
              {biText(lang, 'Book a free demo class', 'Đăng ký học thử miễn phí')}
            </h2>
            <p className="text-xs text-ink/60 mt-0.5">
              {biText(lang, 'LiLab will call or Zalo you within one working day to confirm.', 'LiLab sẽ gọi hoặc nhắn Zalo xác nhận trong 1 ngày làm việc.')}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={biText(lang, 'Close', 'Đóng')} className="p-1.5 rounded-lg hover:bg-ink/5 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {done ? (
          <div className="p-6 space-y-4 text-center">
            <CheckCircle2 className="w-12 h-12 text-lagoon mx-auto" />
            <div className="text-lg font-bold text-ink">{biText(lang, 'Thank you! Your booking is in.', 'Cảm ơn ba mẹ! LiLab đã nhận đăng ký.')}</div>
            <p className="text-sm text-ink/70">
              {biText(
                lang,
                `We will contact ${form.parentName || 'you'} about ${form.studentName || 'your child'}'s demo class on ${form.courseDate}.`,
                `LiLab sẽ liên hệ ${form.parentName || 'ba mẹ'} về buổi học thử của bé ${form.studentName || ''} ngày ${form.courseDate}.`
              )}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <a href={`tel:${LILAB_CONTACT.hotlineTel}`} className="px-4 py-2 rounded-lg bg-lantern text-white text-sm font-semibold inline-flex items-center gap-1.5">
                <Phone className="w-4 h-4" /> {LILAB_CONTACT.hotlineDisplay}
              </a>
              <a href={LILAB_CONTACT.zaloUrl} target="_blank" rel="noopener noreferrer" className="px-4 py-2 rounded-lg bg-[#0068FF] text-white text-sm font-semibold inline-flex items-center gap-1.5">
                <MessageCircle className="w-4 h-4" /> Zalo
              </a>
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-ink/15 text-sm font-semibold cursor-pointer">
                {biText(lang, 'Close', 'Đóng')}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="p-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="text-xs font-semibold text-ink/75 sm:col-span-2">
                {biText(lang, "Child's full name", 'Họ tên bé')} *
                <input ref={firstRef} required minLength={2} maxLength={120} value={form.studentName} onChange={set('studentName')} className={`${field} mt-1`} autoComplete="off" />
              </label>
              <label className="text-xs font-semibold text-ink/75">
                {biText(lang, 'Age', 'Tuổi')}
                <input type="number" min={2} max={18} value={form.studentAge} onChange={set('studentAge')} className={`${field} mt-1`} inputMode="numeric" />
              </label>
            </div>
            <label className="block text-xs font-semibold text-ink/75">
              {biText(lang, "Parent's full name", 'Họ tên cha mẹ')} *
              <input required minLength={2} maxLength={120} value={form.parentName} onChange={set('parentName')} className={`${field} mt-1`} autoComplete="name" />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-ink/75">
                {biText(lang, "Parent's email", 'Email cha mẹ')} *
                <input required type="email" maxLength={160} value={form.parentEmail} onChange={set('parentEmail')} className={`${field} mt-1`} autoComplete="email" />
              </label>
              <label className="text-xs font-semibold text-ink/75">
                {biText(lang, 'Phone / Zalo', 'Số điện thoại / Zalo')} *
                <input required type="tel" maxLength={20} value={form.parentPhone} onChange={set('parentPhone')} className={`${field} mt-1`} autoComplete="tel" inputMode="tel" placeholder="09xx xxx xxx" />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-ink/75">
                {biText(lang, 'Demo class date', 'Ngày học thử')} *
                <input required type="date" min={todayPlus(0)} value={form.courseDate} onChange={set('courseDate')} className={`${field} mt-1`} />
              </label>
              <label className="text-xs font-semibold text-ink/75">
                {biText(lang, 'Branch', 'Cơ sở')}
                <select value={form.branchId} onChange={set('branchId')} className={`${field} mt-1`}>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block text-xs font-semibold text-ink/75">
              {biText(lang, 'Course of interest', 'Khoá học quan tâm')}
              <select value={form.programTitle} onChange={set('programTitle')} className={`${field} mt-1`}>
                <option value="">{biText(lang, 'Choose a course (optional)', 'Chọn khoá học (không bắt buộc)')}</option>
                {programTitle && !PROGRAM_CHOICES.some(([en, vi]) => en === programTitle || vi === programTitle) && <option value={programTitle}>{programTitle}</option>}
                {PROGRAM_CHOICES.map(([en, vi]) => {
                  const label = biText(lang, en, vi);
                  return (
                    <option key={en} value={label}>
                      {label}
                    </option>
                  );
                })}
              </select>
            </label>
            <label className="block text-xs font-semibold text-ink/75">
              {biText(lang, 'Anything we should know?', 'Ghi chú thêm cho LiLab')}
              <textarea rows={2} maxLength={1000} value={form.notes} onChange={set('notes')} className={`${field} mt-1`} />
            </label>
            {error && (
              <p role="alert" className="text-sm text-[#BE123C] bg-[#FEF2F2] border border-[#FECDD3] rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-lantern hover:bg-lantern-deep text-white font-bold cursor-pointer disabled:opacity-60">
              {busy ? biText(lang, 'Sending…', 'Đang gửi…') : biText(lang, 'Book my free demo class', 'Đăng ký học thử')}
            </button>
            <p className="text-[11px] text-ink/55 text-center">
              {biText(lang, 'Prefer to talk? Call or Zalo', 'Muốn trao đổi trực tiếp? Gọi hoặc Zalo')}{' '}
              <a className="font-semibold text-ink underline" href={`tel:${LILAB_CONTACT.hotlineTel}`}>
                {LILAB_CONTACT.hotlineDisplay}
              </a>
            </p>
          </form>
        )}
      </div>
    </div>
  );
};
