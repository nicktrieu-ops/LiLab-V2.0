import React, { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { CalendarCheck, Mail, MessageCircle, Phone, Trash2, UserPlus } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { biText } from '../../i18n';
import { branchOf, filterByBranch } from '../../services/branches';
import { postJson } from '../../services/apiFetch';
import { PanelCard, SectionHeader, StatusText } from '../ui/Primitives';
import type { Branch, DemoRequest, DemoRequestStatus, LangCode } from '../../types';

interface DemoRequestsPanelProps {
  lang: LangCode;
  scopedBranch: string | null;
  branchFilter: string;
  branches: Branch[];
  currentEmail: string;
  onFlash: (msg: string) => void;
}

const STATUSES: Array<{ id: DemoRequestStatus; en: string; vi: string; tone: 'success' | 'danger' | 'neutral' | 'warning' }> = [
  { id: 'new', en: 'New', vi: 'Mới', tone: 'warning' },
  { id: 'contacted', en: 'Contacted', vi: 'Đã liên hệ', tone: 'neutral' },
  { id: 'scheduled', en: 'Booked', vi: 'Đã xếp lịch', tone: 'neutral' },
  { id: 'attended', en: 'Attended', vi: 'Đã học thử', tone: 'success' },
  { id: 'enrolled', en: 'Enrolled', vi: 'Đã ghi danh', tone: 'success' },
  { id: 'no_show', en: 'No-show', vi: 'Không đến', tone: 'danger' },
  { id: 'cancelled', en: 'Cancelled', vi: 'Đã huỷ', tone: 'danger' },
];

const ms = (v: unknown) => {
  const t = v as { toMillis?: () => number; seconds?: number } | undefined;
  return t?.toMillis ? t.toMillis() : t?.seconds ? t.seconds * 1000 : 0;
};

/** Admin "Demo classes" tab: bookings from the public form, follow-up status and one-click CRM lead. */
export const DemoRequestsPanel: React.FC<DemoRequestsPanelProps> = ({ lang, scopedBranch, branchFilter, branches, currentEmail, onFlash }) => {
  const [rows, setRows] = useState<DemoRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<'open' | 'all' | DemoRequestStatus>('open');
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  useEffect(() => {
    const ref = scopedBranch
      ? query(collection(db, 'demo_requests'), where('branchId', '==', scopedBranch))
      : collection(db, 'demo_requests');
    return onSnapshot(
      ref,
      (snap) => setRows(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as DemoRequest)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'demo_requests')
    );
  }, [scopedBranch]);

  const branchName = (id: string) => branches.find((b) => b.id === id)?.name || id;

  const visible = useMemo(() => {
    let list = filterByBranch(rows, branchFilter);
    if (statusFilter === 'open') list = list.filter((r) => ['new', 'contacted', 'scheduled'].includes(r.status));
    else if (statusFilter !== 'all') list = list.filter((r) => r.status === statusFilter);
    return [...list].sort((a, b) => (a.status === 'new' ? -1 : 0) - (b.status === 'new' ? -1 : 0) || ms(b.createdAt) - ms(a.createdAt));
  }, [rows, branchFilter, statusFilter]);

  const counts = useMemo(() => {
    const scoped = filterByBranch(rows, branchFilter);
    const c: Record<string, number> = { all: scoped.length, open: 0 };
    scoped.forEach((r) => {
      c[r.status] = (c[r.status] || 0) + 1;
      if (['new', 'contacted', 'scheduled'].includes(r.status)) c.open += 1;
    });
    return c;
  }, [rows, branchFilter]);

  const setStatus = async (r: DemoRequest, status: DemoRequestStatus) => {
    setBusy(`st_${r.id}`);
    try {
      await updateDoc(doc(db, 'demo_requests', r.id), { status, handledByEmail: currentEmail, updatedAt: serverTimestamp() });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `demo_requests/${r.id}`);
    } finally {
      setBusy(null);
    }
  };

  const toCrm = async (r: DemoRequest) => {
    setBusy(`crm_${r.id}`);
    try {
      await postJson(`/api/admin/demo-requests/${encodeURIComponent(r.id)}/to-crm`);
      onFlash(biText(lang, `${r.parentName} was added to the CRM as a lead.`, `Đã thêm ${r.parentName} vào CRM (khách tiềm năng).`));
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (r: DemoRequest) => {
    if (busy) return;
    if (confirmDelete !== r.id) {
      setConfirmDelete(r.id);
      return;
    }
    setConfirmDelete(null);
    setBusy(`rm_${r.id}`);
    try {
      await deleteDoc(doc(db, 'demo_requests', r.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `demo_requests/${r.id}`);
    } finally {
      setBusy(null);
    }
  };

  const filters: Array<{ id: typeof statusFilter; label: string }> = [
    { id: 'open', label: biText(lang, 'To follow up', 'Cần xử lý') },
    ...STATUSES.map((s) => ({ id: s.id as typeof statusFilter, label: biText(lang, s.en, s.vi) })),
    { id: 'all', label: biText(lang, 'All', 'Tất cả') },
  ];

  return (
    <PanelCard padding="lg" className="space-y-5">
      <SectionHeader
        meta={biText(lang, 'From the website form', 'Từ form đăng ký trên web')}
        title={biText(lang, 'Demo class bookings', 'Đăng ký học thử')}
        subtitle={biText(
          lang,
          'Families who booked a free demo class. Call or Zalo them, update the status, and add them to the CRM so the lead is tracked. New bookings also reach the CRM automatically each evening.',
          'Các gia đình đăng ký học thử miễn phí. Gọi hoặc nhắn Zalo, cập nhật trạng thái, và thêm vào CRM để theo dõi. Đăng ký mới cũng tự động vào CRM mỗi tối.'
        )}
      />

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={biText(lang, 'Filter by status', 'Lọc theo trạng thái')}>
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={statusFilter === f.id}
            onClick={() => setStatusFilter(f.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer border ${
              statusFilter === f.id ? 'bg-ink text-white border-ink' : 'bg-white text-ink/75 border-ink/12 hover:bg-paper'
            }`}
          >
            {f.label} <span className="opacity-60 font-mono-num">{counts[f.id] || 0}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="py-10 text-center text-sm text-ink/60">
          <CalendarCheck className="w-8 h-8 mx-auto mb-2 text-ink/25" />
          {statusFilter === 'open'
            ? biText(lang, 'Nothing to follow up. New bookings from the website appear here.', 'Không có đăng ký cần xử lý. Đăng ký mới từ website sẽ hiện ở đây.')
            : biText(lang, 'No bookings with this status.', 'Không có đăng ký nào ở trạng thái này.')}
        </div>
      ) : (
        <ul className="divide-y divide-ink/8">
          {visible.map((r) => {
            const st = STATUSES.find((s) => s.id === r.status) || STATUSES[0];
            const tel = r.parentPhone.replace(/[^\d+]/g, '');
            return (
              <li key={r.id} className="py-3.5 flex flex-col lg:flex-row lg:items-center gap-3">
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">{r.studentName}</span>
                    {r.studentAge ? <span className="text-xs text-ink/60">{r.studentAge} {biText(lang, 'yrs', 'tuổi')}</span> : null}
                    <StatusText tone={st.tone} label={biText(lang, st.en, st.vi)} />
                    {r.crmContactId && <span className="text-[11px] font-semibold text-lagoon">CRM ✓</span>}
                  </div>
                  <div className="text-xs text-ink/70">
                    {biText(lang, 'Parent', 'Phụ huynh')}: <span className="font-semibold">{r.parentName}</span> ·{' '}
                    {biText(lang, 'Demo date', 'Ngày học thử')}: <span className="font-mono-num font-semibold">{r.courseDate}</span>
                    {!scopedBranch && <> · {branchName(branchOf(r))}</>}
                  </div>
                  {(r.programTitle || r.notes) && (
                    <div className="text-xs text-ink/60 truncate">
                      {r.programTitle}
                      {r.programTitle && r.notes ? ' · ' : ''}
                      {r.notes}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-3 text-xs">
                    <a href={`tel:${tel}`} className="inline-flex items-center gap-1 text-ink hover:underline">
                      <Phone className="w-3.5 h-3.5" /> {r.parentPhone}
                    </a>
                    <a href={`https://zalo.me/${tel.replace(/^\+84/, '0')}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#0068FF] hover:underline">
                      <MessageCircle className="w-3.5 h-3.5" /> Zalo
                    </a>
                    <a href={`mailto:${r.parentEmail}`} className="inline-flex items-center gap-1 text-ink/70 hover:underline">
                      <Mail className="w-3.5 h-3.5" /> {r.parentEmail}
                    </a>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={r.status}
                    onChange={(e) => void setStatus(r, e.target.value as DemoRequestStatus)}
                    disabled={busy === `st_${r.id}`}
                    aria-label={biText(lang, `Status for ${r.studentName}`, `Trạng thái của ${r.studentName}`)}
                    className="px-2.5 py-1.5 rounded-lg border border-ink/15 bg-white text-xs"
                  >
                    {STATUSES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {biText(lang, s.en, s.vi)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void toCrm(r)}
                    disabled={Boolean(r.crmContactId) || busy === `crm_${r.id}`}
                    className="px-2.5 py-1.5 rounded-lg bg-ink text-white text-xs font-semibold cursor-pointer disabled:opacity-40 inline-flex items-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {r.crmContactId ? biText(lang, 'In CRM', 'Đã có trong CRM') : biText(lang, 'Add to CRM', 'Thêm vào CRM')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(r)}
                    aria-label={biText(lang, `Delete booking for ${r.studentName}`, `Xoá đăng ký của ${r.studentName}`)}
                    className="px-1.5 py-1.5 rounded-lg text-lotus hover:bg-lotus/10 cursor-pointer inline-flex items-center gap-1 text-xs font-semibold"
                  >
                    <Trash2 className="w-4 h-4" />
                    {confirmDelete === r.id && biText(lang, 'Tap again to delete', 'Bấm lần nữa để xoá')}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </PanelCard>
  );
};
