import React from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../../../firebase';
import { biText } from '../../../i18n';
import type {
  CrmActivityType,
  CrmCampaignStatus,
  CrmChannel,
  CrmContactType,
  CrmDealStage,
  CrmLeadSource,
  CrmLifecycleStage,
  CrmOrgStatus,
  CrmOrgType,
  CrmPostStatus,
  LangCode,
} from '../../../types';

/*
 * Shared vocabulary, formatting and write helpers for every CRM page.
 * Metric definitions follow KTDC-CRM so the two systems read the same way:
 *   Open pipeline = sum of open deal values. Weighted = value x probability.
 *   Win rate = won / (won + lost). Reply rate = replied-or-later / reached.
 */

export type Opt<T extends string = string> = { id: T; en: string; vi: string };

export const DEAL_STAGES: Array<Opt<CrmDealStage> & { tone: string; probability: number }> = [
  { id: 'new', en: 'New lead', vi: 'Lead mới', tone: 'bg-chalk', probability: 10 },
  { id: 'contacted', en: 'Contacted', vi: 'Đã liên hệ', tone: 'bg-chalk', probability: 20 },
  { id: 'trial_booked', en: 'Trial booked', vi: 'Đã hẹn học thử', tone: 'bg-chalk', probability: 40 },
  { id: 'trial_done', en: 'Trial done', vi: 'Đã học thử', tone: 'bg-chalk', probability: 60 },
  { id: 'offer', en: 'Offer sent', vi: 'Đã gửi ưu đãi', tone: 'bg-chalk', probability: 75 },
  { id: 'won', en: 'Enrolled', vi: 'Đã ghi danh', tone: 'bg-[#E6F6F4]', probability: 100 },
  { id: 'lost', en: 'Lost', vi: 'Không thành', tone: 'bg-[#FDECEF]', probability: 0 },
];

export const LIFECYCLE: Array<Opt<CrmLifecycleStage>> = [
  { id: 'subscriber', en: 'Subscriber', vi: 'Quan tâm' },
  { id: 'lead', en: 'Lead', vi: 'Lead' },
  { id: 'qualified', en: 'Qualified', vi: 'Tiềm năng' },
  { id: 'opportunity', en: 'Opportunity', vi: 'Cơ hội' },
  { id: 'customer', en: 'Customer', vi: 'Khách hàng' },
  { id: 'alumni', en: 'Alumni', vi: 'Cựu học viên' },
];

export const CONTACT_TYPES: Array<Opt<CrmContactType>> = [
  { id: 'lead', en: 'Lead', vi: 'Lead' },
  { id: 'parent', en: 'Parent', vi: 'Phụ huynh' },
  { id: 'student', en: 'Student', vi: 'Học viên' },
  { id: 'teacher', en: 'Teacher', vi: 'Giáo viên' },
  { id: 'partner', en: 'Partner', vi: 'Đối tác' },
];

export const SOURCES: Array<Opt<CrmLeadSource>> = [
  { id: 'website', en: 'Website', vi: 'Website' },
  { id: 'signup', en: 'App sign-up', vi: 'Đăng ký trên app' },
  { id: 'zalo', en: 'Zalo', vi: 'Zalo' },
  { id: 'facebook', en: 'Facebook', vi: 'Facebook' },
  { id: 'referral', en: 'Referral', vi: 'Giới thiệu' },
  { id: 'walk_in', en: 'Walk-in', vi: 'Đến trực tiếp' },
  { id: 'event', en: 'Event', vi: 'Sự kiện' },
  { id: 'roster', en: 'Existing roster', vi: 'Danh sách hiện có' },
  { id: 'other', en: 'Other', vi: 'Khác' },
];

export const ACTIVITY_TYPES: Array<Opt<CrmActivityType>> = [
  { id: 'note', en: 'Note', vi: 'Ghi chú' },
  { id: 'call', en: 'Call', vi: 'Cuộc gọi' },
  { id: 'zalo', en: 'Zalo', vi: 'Zalo' },
  { id: 'email', en: 'Email', vi: 'Email' },
  { id: 'meeting', en: 'Meeting', vi: 'Gặp mặt' },
];

export const ORG_TYPES: Array<Opt<CrmOrgType>> = [
  { id: 'school', en: 'School', vi: 'Trường học' },
  { id: 'kindergarten', en: 'Kindergarten', vi: 'Trường mầm non' },
  { id: 'company', en: 'Company', vi: 'Doanh nghiệp' },
  { id: 'community', en: 'Community / residence', vi: 'Cộng đồng / chung cư' },
  { id: 'partner', en: 'Partner', vi: 'Đối tác' },
  { id: 'other', en: 'Other', vi: 'Khác' },
];

export const ORG_STATUSES: Array<Opt<CrmOrgStatus>> = [
  { id: 'prospect', en: 'Prospect', vi: 'Tiềm năng' },
  { id: 'contacted', en: 'Contacted', vi: 'Đã liên hệ' },
  { id: 'meeting', en: 'Meeting booked', vi: 'Đã hẹn gặp' },
  { id: 'proposal', en: 'Proposal sent', vi: 'Đã gửi đề xuất' },
  { id: 'partner', en: 'Partner', vi: 'Đối tác' },
  { id: 'paused', en: 'Not now', vi: 'Tạm dừng' },
];

export const CHANNELS: Array<Opt<CrmChannel>> = [
  { id: 'zalo', en: 'Zalo', vi: 'Zalo' },
  { id: 'facebook', en: 'Facebook', vi: 'Facebook' },
  { id: 'tiktok', en: 'TikTok', vi: 'TikTok' },
  { id: 'instagram', en: 'Instagram', vi: 'Instagram' },
  { id: 'email', en: 'Email', vi: 'Email' },
  { id: 'event', en: 'Event', vi: 'Sự kiện' },
  { id: 'flyer', en: 'Flyer', vi: 'Tờ rơi' },
  { id: 'website', en: 'Website', vi: 'Website' },
  { id: 'other', en: 'Other', vi: 'Khác' },
];

export const CAMPAIGN_STATUSES: Array<Opt<CrmCampaignStatus>> = [
  { id: 'draft', en: 'Draft', vi: 'Nháp' },
  { id: 'scheduled', en: 'Scheduled', vi: 'Đã lên lịch' },
  { id: 'running', en: 'Running', vi: 'Đang chạy' },
  { id: 'done', en: 'Finished', vi: 'Đã kết thúc' },
  { id: 'paused', en: 'Paused', vi: 'Tạm dừng' },
];

export const POST_STATUSES: Array<Opt<CrmPostStatus>> = [
  { id: 'idea', en: 'Idea', vi: 'Ý tưởng' },
  { id: 'draft', en: 'Draft', vi: 'Nháp' },
  { id: 'scheduled', en: 'Scheduled', vi: 'Đã lên lịch' },
  { id: 'posted', en: 'Posted', vi: 'Đã đăng' },
];

export const label = <T extends Opt>(list: T[], id: string | undefined, lang: LangCode) => {
  const item = list.find((x) => x.id === id);
  return item ? biText(lang, item.en, item.vi) : id || '—';
};

export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export const emailKey = (email: string) => email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 100);

export const todayIso = () => new Date().toISOString().slice(0, 10);

export const formatVnd = (n: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(n || 0) + ' ₫';

/** Compact money for KPI tiles: 12,5 tr ₫ / 1,2 tỷ ₫. */
export const formatVndShort = (n: number, lang: LangCode) => {
  const v = n || 0;
  const fmt = (x: number) => new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'vi-VN', { maximumFractionDigits: 1 }).format(x);
  if (Math.abs(v) >= 1e9) return `${fmt(v / 1e9)} ${lang === 'en' ? 'bn' : 'tỷ'} ₫`;
  if (Math.abs(v) >= 1e6) return `${fmt(v / 1e6)} ${lang === 'en' ? 'm' : 'tr'} ₫`;
  return formatVnd(v);
};

export const formatDate = (iso: string | undefined, lang: LangCode) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(lang === 'en' ? 'en-GB' : 'vi-VN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);

export const zaloLink = (phone?: string) => {
  const digits = (phone || '').replace(/\D/g, '');
  return digits ? `https://zalo.me/${digits}` : '';
};

export const dealProbability = (d: { stage: CrmDealStage; probability?: number }) =>
  typeof d.probability === 'number' ? d.probability : DEAL_STAGES.find((s) => s.id === d.stage)?.probability ?? 0;

// ---- styling shared by every CRM page -------------------------------------

export const inputCls =
  'w-full px-3 py-2 rounded-lg border border-ink/15 bg-white text-sm text-ink focus:border-ink/40 transition-colors';
/** A select that sits in a filter row: full width on phones, its own width from small screens up. */
export const selectInline =
  'w-full sm:w-auto px-3 py-2 rounded-lg border border-ink/15 bg-white text-sm text-ink focus:border-ink/40 transition-colors';
export const btnPrimary =
  'px-3.5 py-2 rounded-lg bg-lantern hover:bg-lantern-deep text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50';
export const btnQuiet =
  'px-3 py-2 rounded-lg border border-ink/15 bg-white hover:bg-chalk text-ink text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50';
export const thCls = 'text-left text-[11px] font-bold uppercase tracking-wide text-muted px-3 py-2.5 whitespace-nowrap';
export const tdCls = 'px-3 py-2.5 text-sm text-ink align-middle';

export const Field: React.FC<{ label: string; children: React.ReactNode; className?: string }> = ({ label: text, children, className = '' }) => (
  <label className={`block space-y-1 ${className}`}>
    <span className="text-xs font-semibold text-muted">{text}</span>
    {children}
  </label>
);

export const PageHeader: React.FC<{ title: string; lead?: string; actions?: React.ReactNode }> = ({ title, lead, actions }) => (
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div className="space-y-1 min-w-0">
      <h3 className="text-lg font-extrabold text-ink tracking-tight">{title}</h3>
      {lead && <p className="text-sm text-muted max-w-[70ch]">{lead}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
);

export const Empty: React.FC<{ children: React.ReactNode; action?: React.ReactNode }> = ({ children, action }) => (
  <div className="rounded-2xl border border-dashed border-ink/20 bg-white px-6 py-10 text-center space-y-3">
    <p className="text-sm text-muted max-w-md mx-auto">{children}</p>
    {action}
  </div>
);

/** Horizontal bar list used by dashboards and reports. */
export const BarList: React.FC<{
  rows: Array<{ key: string; label: string; value: number; display?: string }>;
  tone?: 'ink' | 'lantern' | 'lagoon' | 'lotus';
  empty?: string;
}> = ({ rows, tone = 'ink', empty }) => {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const bar = { ink: 'bg-ink', lantern: 'bg-lantern', lagoon: 'bg-lagoon', lotus: 'bg-lotus' }[tone];
  if (!rows.length) return <p className="text-sm text-muted">{empty || '—'}</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-ink" title={r.label}>
            {r.label}
          </span>
          <span className="h-2.5 rounded-full bg-chalk overflow-hidden" aria-hidden="true">
            <span className={`block h-full rounded-full ${bar}`} style={{ width: `${Math.max(3, (r.value / max) * 100)}%` }} />
          </span>
          <span className="tabular-nums text-xs text-muted text-right min-w-[3.5rem]">{r.display ?? r.value}</span>
        </li>
      ))}
    </ul>
  );
};

export const Stat: React.FC<{ label: string; value: string; sub?: string; tone?: 'plain' | 'alert' | 'good'; onClick?: () => void }> = ({
  label: text,
  value,
  sub,
  tone = 'plain',
  onClick,
}) => {
  const body = (
    <>
      <p className="text-xs font-semibold text-muted">{text}</p>
      <p className={`text-2xl font-extrabold tracking-tight mt-1 ${tone === 'alert' ? 'text-lotus' : tone === 'good' ? 'text-lagoon' : 'text-ink'}`}>
        {value}
      </p>
      {sub && <p className="text-xs text-muted mt-0.5 tabular-nums">{sub}</p>}
    </>
  );
  const cls = 'bg-white border border-ink/10 rounded-2xl px-4 py-3 text-left';
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} hover:border-ink/25 transition-colors cursor-pointer`}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
};

// ---- audit log and recycle bin --------------------------------------------

export async function writeAudit(
  me: string,
  entry: { action: 'create' | 'update' | 'delete' | 'restore' | 'import' | 'export'; collection: string; docId?: string; label?: string; detail?: string }
) {
  const id = newId('aud');
  try {
    await setDoc(doc(db, 'crm_audit', id), {
      action: entry.action,
      collection: entry.collection,
      ...(entry.docId ? { docId: entry.docId } : {}),
      ...(entry.label ? { label: entry.label.slice(0, 160) } : {}),
      ...(entry.detail ? { detail: entry.detail.slice(0, 300) } : {}),
      byEmail: me,
      at: new Date().toISOString(),
    });
  } catch {
    // The log never blocks the work it records.
  }
}

/** Deletes a CRM record after keeping a copy in the recycle bin. */
export async function softDelete(me: string, collectionName: string, docId: string, labelText: string, data: Record<string, unknown>) {
  const clean: Record<string, unknown> = {};
  Object.entries(data).forEach(([k, v]) => {
    if (k === 'id' || v === undefined) return;
    // Firestore timestamps from snapshots are kept as ISO strings in the copy.
    if (v && typeof v === 'object' && 'toDate' in (v as object) && typeof (v as { toDate: unknown }).toDate === 'function') {
      clean[k] = (v as { toDate: () => Date }).toDate().toISOString();
    } else clean[k] = v;
  });
  const trashId = newId('bin');
  await setDoc(doc(db, 'crm_trash', trashId), {
    collection: collectionName,
    docId,
    label: labelText.slice(0, 160),
    data: clean,
    deletedByEmail: me,
    deletedAt: new Date().toISOString(),
  });
  await deleteDoc(doc(db, collectionName, docId));
  await writeAudit(me, { action: 'delete', collection: collectionName, docId, label: labelText });
}

export async function restoreFromTrash(me: string, item: { id: string; collection: string; docId: string; label: string; data: Record<string, unknown> }) {
  await setDoc(doc(db, item.collection, item.docId), { ...item.data, updatedAt: serverTimestamp() });
  await deleteDoc(doc(db, 'crm_trash', item.id));
  await writeAudit(me, { action: 'restore', collection: item.collection, docId: item.docId, label: item.label });
}

// ---- overlays ---------------------------------------------------------------

function useEscape(onClose: () => void) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
}

/** Right-hand record page, the same shell the contact record uses. */
export const Drawer: React.FC<{ title: string; subtitle?: React.ReactNode; closeLabel: string; onClose: () => void; children: React.ReactNode; wide?: boolean }> = ({
  title,
  subtitle,
  closeLabel,
  onClose,
  children,
  wide,
}) => {
  useEscape(onClose);
  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label={closeLabel} className="absolute inset-0 bg-ink/40 cursor-default" onClick={onClose} />
      <aside className={`relative w-full ${wide ? 'max-w-[760px]' : 'max-w-[640px]'} h-full bg-paper overflow-y-auto shadow-2xl`}>
        <header className="sticky top-0 z-10 bg-white border-b border-ink/10 px-5 py-4 flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-extrabold text-ink truncate">{title}</h2>
            {subtitle && <div className="text-xs text-muted mt-0.5">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="p-2 rounded-lg hover:bg-chalk cursor-pointer text-ink">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </header>
        <div className="p-5 space-y-5">{children}</div>
      </aside>
    </div>
  );
};

/** Two-step delete used on every record page: the copy goes to the recycle bin. */
export const DeleteConfirm: React.FC<{ lang: LangCode; what: string; onDelete: () => void }> = ({ lang, what, onDelete }) => {
  const [ask, setAsk] = React.useState(false);
  return ask ? (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-lotus font-semibold">
        {biText(lang, `Move this ${what} to the recycle bin?`, `Chuyển ${what} này vào thùng rác?`)}
      </span>
      <button type="button" className="px-3 py-2 rounded-lg bg-lotus text-white text-xs font-bold cursor-pointer" onClick={onDelete}>
        {biText(lang, 'Move to recycle bin', 'Chuyển vào thùng rác')}
      </button>
      <button type="button" className={btnQuiet} onClick={() => setAsk(false)}>
        {biText(lang, 'Keep', 'Giữ lại')}
      </button>
    </div>
  ) : (
    <button type="button" className="text-xs font-semibold text-muted hover:text-lotus cursor-pointer" onClick={() => setAsk(true)}>
      {biText(lang, `Delete ${what}`, `Xoá ${what}`)}
    </button>
  );
};

export const SearchBox: React.FC<{ value: string; onChange: (v: string) => void; placeholder: string }> = ({ value, onChange, placeholder }) => (
  <label className="relative block flex-1 min-w-[200px]">
    <span className="sr-only">{placeholder}</span>
    <svg viewBox="0 0 24 24" className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
    <input className={`${inputCls} pl-9`} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
  </label>
);

export type CrmShared = {
  lang: LangCode;
  me: string;
  owners: Array<{ email: string; name: string }>;
  ownerName: (email?: string) => string;
  onFlash: (msg: string) => void;
};
