import React, { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Download, FileSpreadsheet, RotateCcw, Trash2, Upload } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../../firebase';
import { biText } from '../../../i18n';
import type {
  CrmActivity,
  CrmAuditEntry,
  CrmCampaign,
  CrmContact,
  CrmContentPost,
  CrmDeal,
  CrmOrganization,
  CrmTask,
  CrmTrashItem,
  LangCode,
} from '../../../types';
import {
  CAMPAIGN_STATUSES,
  CHANNELS,
  CONTACT_TYPES,
  DEAL_STAGES,
  LIFECYCLE,
  ORG_STATUSES,
  ORG_TYPES,
  PageHeader,
  POST_STATUSES,
  SOURCES,
  btnPrimary,
  btnQuiet,
  emailKey,
  formatDate,
  inputCls,
  selectInline,
  newId,
  restoreFromTrash,
  tdCls,
  thCls,
  todayIso,
  writeAudit,
  type CrmShared,
  type Opt,
} from './crmShared';

/* Data: KTDC's Data page. Every CRM list can leave as CSV or Excel and come back in from
 * CSV or Excel (a Google Sheet downloaded either way works too). Deletes wait in the
 * recycle bin, and every change is in the activity log. */

const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';

type XlsxLib = {
  read: (data: ArrayBuffer, opts: { type: 'array' }) => { SheetNames: string[]; Sheets: Record<string, unknown> };
  utils: {
    sheet_to_json: (ws: unknown, opts: { header: 1; raw: false; defval: string }) => string[][];
    aoa_to_sheet: (rows: unknown[][]) => unknown;
    book_new: () => unknown;
    book_append_sheet: (wb: unknown, ws: unknown, name: string) => void;
  };
  writeFile: (wb: unknown, name: string) => void;
};

let xlsxPromise: Promise<XlsxLib> | null = null;
function loadXlsx(): Promise<XlsxLib> {
  const w = window as unknown as { XLSX?: XlsxLib };
  if (w.XLSX) return Promise.resolve(w.XLSX);
  if (!xlsxPromise) {
    xlsxPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = XLSX_URL;
      s.crossOrigin = 'anonymous';
      s.referrerPolicy = 'no-referrer';
      s.onload = () => (w.XLSX ? resolve(w.XLSX) : reject(new Error('Excel reader did not load')));
      s.onerror = () => {
        xlsxPromise = null;
        reject(new Error('Could not load the Excel reader. Check the connection and try again.'));
      };
      document.head.appendChild(s);
    });
  }
  return xlsxPromise;
}

/** Small RFC 4180 CSV reader: quoted fields, doubled quotes, CRLF, BOM. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const toCsv = (rows: unknown[][]) =>
  '﻿' +
  rows
    .map((r) =>
      r
        .map((v) => {
          const s = String(v ?? '');
          return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(',')
    )
    .join('\r\n');

function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}

// ---- list definitions --------------------------------------------------------

type Col = { key: string; header: string; aliases?: string[]; kind?: 'number' | 'list' | 'bool'; options?: Opt[] };

type ListKey = 'contacts' | 'organizations' | 'deals' | 'tasks' | 'campaigns' | 'posts' | 'activities';

type Lists = {
  contacts: CrmContact[];
  organizations: CrmOrganization[];
  deals: CrmDeal[];
  tasks: CrmTask[];
  campaigns: CrmCampaign[];
  posts: CrmContentPost[];
  activities: CrmActivity[];
};

const LISTS: Array<{ key: ListKey; collection: string; en: string; vi: string; importable: boolean; cols: Col[] }> = [
  {
    key: 'contacts',
    collection: 'crm_contacts',
    en: 'Contacts',
    vi: 'Liên hệ',
    importable: true,
    cols: [
      { key: 'fullName', header: 'Full name', aliases: ['name', 'họ tên', 'ho ten', 'tên', 'parent name'] },
      { key: 'email', header: 'Email', aliases: ['e-mail', 'parent email'] },
      { key: 'phone', header: 'Phone', aliases: ['sđt', 'sdt', 'zalo', 'mobile', 'điện thoại'] },
      { key: 'contactType', header: 'Type', aliases: ['loại'], options: CONTACT_TYPES },
      { key: 'lifecycleStage', header: 'Lifecycle stage', aliases: ['stage', 'giai đoạn', 'status'], options: LIFECYCLE },
      { key: 'leadSource', header: 'Source', aliases: ['nguồn', 'lead source'], options: SOURCES },
      { key: 'childNames', header: 'Children', aliases: ['child', 'children names', 'tên bé', 'các bé'] },
      { key: 'childAge', header: 'Child age', aliases: ['age', 'tuổi'] },
      { key: 'district', header: 'District', aliases: ['quận', 'area', 'khu vực'] },
      { key: 'interest', header: 'Interested in', aliases: ['interest', 'program', 'quan tâm', 'course'] },
      { key: 'ownerEmail', header: 'Owner', aliases: ['owner email', 'phụ trách'] },
      { key: 'nextStep', header: 'Next step', aliases: ['bước tiếp theo'] },
      { key: 'nextStepDate', header: 'Next step date', aliases: ['follow up', 'ngày liên hệ lại'] },
      { key: 'touches', header: 'Touches', kind: 'number' },
      { key: 'marketingOk', header: 'Marketing OK', kind: 'bool', aliases: ['marketing', 'nhận tin'] },
      { key: 'tags', header: 'Tags', kind: 'list', aliases: ['nhãn'] },
      { key: 'notes', header: 'Notes', aliases: ['ghi chú', 'note'] },
    ],
  },
  {
    key: 'organizations',
    collection: 'crm_organizations',
    en: 'Schools & partners',
    vi: 'Trường & đối tác',
    importable: true,
    cols: [
      { key: 'name', header: 'Name', aliases: ['company', 'school', 'tên', 'tên trường', 'organisation', 'organization'] },
      { key: 'orgType', header: 'Type', aliases: ['loại'], options: ORG_TYPES },
      { key: 'status', header: 'Status', aliases: ['trạng thái'], options: ORG_STATUSES },
      { key: 'district', header: 'District', aliases: ['quận'] },
      { key: 'city', header: 'City', aliases: ['thành phố'] },
      { key: 'phone', header: 'Phone', aliases: ['sđt', 'điện thoại'] },
      { key: 'email', header: 'Email' },
      { key: 'website', header: 'Website', aliases: ['web', 'url'] },
      { key: 'size', header: 'Size', aliases: ['headcount', 'quy mô'] },
      { key: 'fitScore', header: 'Fit score', kind: 'number', aliases: ['fit', 'score'] },
      { key: 'whyFit', header: 'Why they fit', aliases: ['why', 'why they would benefit'] },
      { key: 'ownerEmail', header: 'Owner' },
      { key: 'tags', header: 'Tags', kind: 'list' },
      { key: 'notes', header: 'Notes', aliases: ['ghi chú'] },
    ],
  },
  {
    key: 'deals',
    collection: 'crm_deals',
    en: 'Deals',
    vi: 'Cơ hội',
    importable: true,
    cols: [
      { key: 'title', header: 'Deal', aliases: ['title', 'tên cơ hội'] },
      { key: 'contactEmail', header: 'Contact email', aliases: ['email'] },
      { key: 'contactName', header: 'Contact', aliases: ['contact name', 'liên hệ'] },
      { key: 'programTitle', header: 'Programme', aliases: ['program', 'course', 'chương trình'] },
      { key: 'amountVnd', header: 'Value (VND)', kind: 'number', aliases: ['value', 'amount', 'giá trị'] },
      { key: 'stage', header: 'Stage', aliases: ['giai đoạn'], options: DEAL_STAGES },
      { key: 'probability', header: 'Probability %', kind: 'number', aliases: ['probability'] },
      { key: 'participants', header: 'Children', kind: 'number', aliases: ['participants'] },
      { key: 'expectedCloseDate', header: 'Expected close', aliases: ['close date', 'dự kiến chốt'] },
      { key: 'ownerEmail', header: 'Owner' },
      { key: 'nextStep', header: 'Next step' },
    ],
  },
  {
    key: 'campaigns',
    collection: 'crm_campaigns',
    en: 'Campaigns',
    vi: 'Chiến dịch',
    importable: true,
    cols: [
      { key: 'name', header: 'Campaign', aliases: ['name', 'tên'] },
      { key: 'audience', header: 'Audience', aliases: ['đối tượng'] },
      { key: 'channels', header: 'Channels', kind: 'list', aliases: ['kênh'] },
      { key: 'status', header: 'Status', options: CAMPAIGN_STATUSES },
      { key: 'launchDate', header: 'Launch date', aliases: ['launch'] },
      { key: 'endDate', header: 'End date' },
      { key: 'budgetVnd', header: 'Budget (VND)', kind: 'number', aliases: ['budget'] },
      { key: 'recipients', header: 'Reached', kind: 'number', aliases: ['recipients'] },
      { key: 'replies', header: 'Replies', kind: 'number' },
      { key: 'trialsBooked', header: 'Trials booked', kind: 'number', aliases: ['trials', 'meetings'] },
      { key: 'ownerEmail', header: 'Owner' },
      { key: 'notes', header: 'Notes' },
    ],
  },
  {
    key: 'posts',
    collection: 'crm_content',
    en: 'Social posts',
    vi: 'Lịch đăng bài',
    importable: true,
    cols: [
      { key: 'date', header: 'Date', aliases: ['ngày'] },
      { key: 'channel', header: 'Channel', options: CHANNELS, aliases: ['kênh'] },
      { key: 'language', header: 'Language', aliases: ['ngôn ngữ'] },
      { key: 'topic', header: 'Topic', aliases: ['chủ đề', 'title'] },
      { key: 'copy', header: 'Copy', aliases: ['nội dung', 'text'] },
      { key: 'imageUrl', header: 'Image', aliases: ['image url'] },
      { key: 'status', header: 'Status', options: POST_STATUSES },
      { key: 'postUrl', header: 'Post link', aliases: ['link'] },
      { key: 'results', header: 'Results', aliases: ['kết quả'] },
    ],
  },
  {
    key: 'tasks',
    collection: 'crm_tasks',
    en: 'Tasks',
    vi: 'Công việc',
    importable: false,
    cols: [
      { key: 'title', header: 'Task' },
      { key: 'contactName', header: 'Contact' },
      { key: 'dueDate', header: 'Due' },
      { key: 'ownerEmail', header: 'Owner' },
      { key: 'done', header: 'Done', kind: 'bool' },
    ],
  },
  {
    key: 'activities',
    collection: 'crm_activities',
    en: 'Activity',
    vi: 'Lịch sử liên hệ',
    importable: false,
    cols: [
      { key: 'occurredAt', header: 'Date' },
      { key: 'contactId', header: 'Contact id' },
      { key: 'activityType', header: 'Type' },
      { key: 'body', header: 'Summary' },
      { key: 'authorEmail', header: 'By' },
    ],
  },
];

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

function exportRows(def: (typeof LISTS)[number], items: unknown[]): unknown[][] {
  return [
    def.cols.map((c) => c.header),
    ...items.map((it) => {
      const r = it as Record<string, unknown>;
      return def.cols.map((c) => {
        const v = r[c.key];
        if (Array.isArray(v)) return v.join(', ');
        if (typeof v === 'boolean') return v ? 'Yes' : 'No';
        return v ?? '';
      });
    }),
  ];
}

/** Turns a cell into the stored value: numbers, lists, yes/no, and labels back into ids. */
function coerce(col: Col, raw: string): unknown {
  const v = raw.trim();
  if (!v) return undefined;
  if (col.kind === 'number') {
    const n = Number(v.replace(/[^\d.-]/g, ''));
    return Number.isFinite(n) ? n : undefined;
  }
  if (col.kind === 'list') {
    const parts = v.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
    if (col.key === 'channels') return parts.map((p) => CHANNELS.find((c) => [c.id, norm(c.en), norm(c.vi)].includes(norm(p)))?.id || 'other');
    return parts.slice(0, 20);
  }
  if (col.kind === 'bool') return /^(y|yes|true|1|có|co|x)$/i.test(v);
  if (col.options) {
    const hit = col.options.find((o) => [o.id, norm(o.en), norm(o.vi)].includes(norm(v)));
    return hit ? hit.id : undefined;
  }
  if (/date/i.test(col.key) || col.key === 'date') {
    // Accept 2026-12-05, 05/12/2026 (Vietnamese order) and Excel's own text dates.
    const dmy = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? v : d.toISOString().slice(0, 10);
  }
  if (col.key === 'email' || col.key === 'ownerEmail' || col.key === 'contactEmail') return v.toLowerCase();
  return v.slice(0, col.key === 'copy' ? 6000 : 4000);
}

// ---- view ----------------------------------------------------------------------

export const DataView: React.FC<CrmShared & { lists: Lists }> = (props) => {
  const { lang } = props;
  const [tab, setTab] = useState<'io' | 'bin' | 'log'>('io');
  return (
    <div className="space-y-5">
      <PageHeader
        title={biText(lang, 'Import, export & log', 'Nhập, xuất & nhật ký')}
        lead={biText(
          lang,
          'Move lists in and out as CSV or Excel, put back anything deleted, and see who changed what.',
          'Nhập và xuất danh sách dạng CSV hoặc Excel, khôi phục mục đã xoá và xem ai đã thay đổi gì.'
        )}
      />
      <div className="inline-flex p-1 bg-chalk rounded-lg" role="tablist" aria-label={biText(lang, 'Data sections', 'Các mục dữ liệu')}>
        {(
          [
            ['io', biText(lang, 'Import & export', 'Nhập & xuất')],
            ['bin', biText(lang, 'Recycle bin', 'Thùng rác')],
            ['log', biText(lang, 'Activity log', 'Nhật ký thay đổi')],
          ] as const
        ).map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-bold cursor-pointer ${tab === id ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
          >
            {text}
          </button>
        ))}
      </div>
      {tab === 'io' && <ImportExport {...props} />}
      {tab === 'bin' && <RecycleBin {...props} />}
      {tab === 'log' && <AuditLog lang={lang} ownerName={props.ownerName} />}
    </div>
  );
};

const ImportExport: React.FC<CrmShared & { lists: Lists }> = ({ lang, me, onFlash, lists }) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [target, setTarget] = useState<ListKey>('contacts');
  const [preview, setPreview] = useState<null | { def: (typeof LISTS)[number]; header: string[]; map: Array<Col | null>; rows: string[][]; fileName: string }>(null);

  const exportOne = async (key: ListKey, format: 'csv' | 'xlsx') => {
    const def = LISTS.find((l) => l.key === key)!;
    const rows = exportRows(def, lists[key]);
    const name = `lilab-crm-${key}-${todayIso()}`;
    setError('');
    try {
      if (format === 'csv') download(`${name}.csv`, new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
      else {
        setBusy(`x_${key}`);
        const X = await loadXlsx();
        const wb = X.utils.book_new();
        X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows), def.en.slice(0, 31));
        X.writeFile(wb, `${name}.xlsx`);
      }
      void writeAudit(me, { action: 'export', collection: def.collection, detail: `${lists[key].length} rows as ${format.toUpperCase()}` });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const exportAll = async () => {
    setBusy('all');
    setError('');
    try {
      const X = await loadXlsx();
      const wb = X.utils.book_new();
      LISTS.forEach((def) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(exportRows(def, lists[def.key])), def.en.slice(0, 31)));
      X.writeFile(wb, `lilab-crm-all-${todayIso()}.xlsx`);
      void writeAudit(me, { action: 'export', collection: 'crm_*', detail: 'All lists in one Excel file' });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const readFile = async (file: File) => {
    setError('');
    const def = LISTS.find((l) => l.key === target)!;
    try {
      let table: string[][];
      if (/\.(xlsx|xls)$/i.test(file.name)) {
        const X = await loadXlsx();
        const wb = X.read(await file.arrayBuffer(), { type: 'array' });
        table = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }).map((r) => r.map((c) => String(c ?? '')));
      } else table = parseCsv(await file.text());
      table = table.filter((r) => r.some((c) => String(c).trim()));
      if (table.length < 2) throw new Error(biText(lang, 'The file has a header row but no records.', 'Tệp chỉ có dòng tiêu đề, chưa có dữ liệu.'));
      if (table.length > 2001) throw new Error(biText(lang, 'Import up to 2,000 rows at a time.', 'Mỗi lần chỉ nhập tối đa 2.000 dòng.'));
      const header = table[0].map((h) => String(h));
      const map = header.map((h) => def.cols.find((c) => [norm(c.key), norm(c.header), ...(c.aliases || []).map(norm)].includes(norm(h))) || null);
      if (!map.some(Boolean)) throw new Error(biText(lang, 'None of the column names match this list. Export it once to see the expected headers.', 'Không có cột nào khớp với danh sách này. Hãy xuất thử một lần để xem tên cột cần dùng.'));
      setPreview({ def, header, map, rows: table.slice(1), fileName: file.name });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const records = useMemo(() => {
    if (!preview) return [];
    return preview.rows.map((r) => {
      const o: Record<string, unknown> = {};
      preview.map.forEach((col, i) => {
        if (!col) return;
        const v = coerce(col, String(r[i] ?? ''));
        if (v !== undefined) o[col.key] = v;
      });
      return o;
    });
  }, [preview]);

  const plan = useMemo(() => {
    if (!preview) return null;
    const key = preview.def.key;
    let create = 0;
    let update = 0;
    let skip = 0;
    const ops: Array<{ id: string; data: Record<string, unknown>; isNew: boolean }> = [];
    records.forEach((rec) => {
      if (key === 'contacts') {
        if (!rec.fullName && !rec.email) return void skip++;
        const email = String(rec.email || '');
        const existing = lists.contacts.find((c) => (email && c.email === email) || (!email && c.fullName === rec.fullName));
        const id = existing?.id || (email ? `e_${emailKey(email)}` : newId('ct'));
        ops.push({
          id,
          isNew: !existing,
          data: existing
            ? rec
            : { contactType: 'lead', lifecycleStage: 'lead', leadSource: 'other', tags: [], ownerEmail: me, ...rec, fullName: rec.fullName || email },
        });
        existing ? update++ : create++;
      } else if (key === 'deals') {
        const email = String(rec.contactEmail || '');
        const contact = lists.contacts.find((c) => (email && c.email === email) || (!!rec.contactName && c.fullName === rec.contactName));
        if (!contact) return void skip++;
        const { contactEmail: _drop, ...rest } = rec;
        void _drop;
        ops.push({
          id: newId('deal'),
          isNew: true,
          data: { stage: 'new', amountVnd: 0, ownerEmail: me, ...rest, title: rest.title || `${contact.fullName} · ${rest.programTitle || 'Enrolment'}`, contactId: contact.id, contactName: contact.fullName },
        });
        create++;
      } else {
        const nameKey = key === 'posts' ? 'topic' : 'name';
        if (!rec[nameKey]) return void skip++;
        const pool = (key === 'organizations' ? lists.organizations : key === 'campaigns' ? lists.campaigns : lists.posts) as unknown as Array<Record<string, unknown>>;
        const existing = pool.find((x) => norm(String(x[nameKey] || '')) === norm(String(rec[nameKey])) && (key !== 'posts' || x.date === rec.date));
        const defaults: Record<string, unknown> =
          key === 'organizations'
            ? { orgType: 'school', status: 'prospect', tags: [], ownerEmail: me }
            : key === 'campaigns'
              ? { status: 'draft', channels: [], ownerEmail: me }
              : { date: todayIso(), channel: 'facebook', language: 'vi', status: 'idea' };
        ops.push({ id: (existing?.id as string) || newId(key === 'organizations' ? 'org' : key === 'campaigns' ? 'cmp' : 'post'), isNew: !existing, data: existing ? rec : { ...defaults, ...rec } });
        existing ? update++ : create++;
      }
    });
    return { create, update, skip, ops };
  }, [preview, records, lists, me]);

  const runImport = async () => {
    if (!preview || !plan) return;
    setBusy('import');
    setError('');
    try {
      for (let i = 0; i < plan.ops.length; i += 400) {
        const batch = writeBatch(db);
        plan.ops.slice(i, i + 400).forEach((op) =>
          batch.set(
            doc(db, preview.def.collection, op.id),
            { ...op.data, ...(op.isNew ? { createdByEmail: me, createdAt: serverTimestamp() } : {}), updatedAt: serverTimestamp() },
            { merge: true }
          )
        );
        await batch.commit();
      }
      void writeAudit(me, {
        action: 'import',
        collection: preview.def.collection,
        detail: `${preview.fileName}: ${plan.create} new, ${plan.update} updated, ${plan.skip} skipped`,
      });
      onFlash(biText(lang, `Imported ${plan.create} new and updated ${plan.update}.`, `Đã nhập ${plan.create} mục mới và cập nhật ${plan.update} mục.`));
      setPreview(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, preview.def.collection);
      setError(biText(lang, 'The import stopped part-way. Rows already saved stay saved; check the list and try the rest again.', 'Quá trình nhập bị dừng giữa chừng. Các dòng đã lưu vẫn được giữ; hãy kiểm tra và nhập lại phần còn lại.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {error && (
        <p role="alert" className="rounded-xl border border-lotus/30 bg-[#FDECEF] px-4 py-3 text-sm text-ink">
          {error}
        </p>
      )}

      <section className="bg-white border border-ink/10 rounded-2xl overflow-x-auto">
        <table className="w-full min-w-[620px]">
          <thead className="border-b border-ink/10 bg-paper">
            <tr>
              <th className={thCls}>{biText(lang, 'List', 'Danh sách')}</th>
              <th className={`${thCls} text-right`}>{biText(lang, 'Rows', 'Số dòng')}</th>
              <th className={`${thCls} text-right`}>{biText(lang, 'Export', 'Xuất')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/6">
            {LISTS.map((def) => (
              <tr key={def.key}>
                <td className={`${tdCls} font-semibold`}>{biText(lang, def.en, def.vi)}</td>
                <td className={`${tdCls} text-right tabular-nums`}>{lists[def.key].length}</td>
                <td className={`${tdCls} text-right`}>
                  <div className="inline-flex gap-1.5">
                    <button type="button" className={btnQuiet} onClick={() => void exportOne(def.key, 'csv')}>
                      <Download className="w-3.5 h-3.5" />
                      CSV
                    </button>
                    <button type="button" className={btnQuiet} onClick={() => void exportOne(def.key, 'xlsx')} disabled={busy === `x_${def.key}`}>
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Excel
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex justify-end px-3 py-3 border-t border-ink/10">
          <button type="button" className={btnPrimary} onClick={() => void exportAll()} disabled={busy === 'all'}>
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {busy === 'all' ? biText(lang, 'Preparing…', 'Đang chuẩn bị…') : biText(lang, 'All lists in one Excel file', 'Tất cả danh sách trong một tệp Excel')}
          </button>
        </div>
      </section>

      <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-4">
        <div className="space-y-1">
          <h4 className="text-sm font-bold text-ink">{biText(lang, 'Import a list', 'Nhập danh sách')}</h4>
          <p className="text-sm text-muted max-w-[70ch]">
            {biText(
              lang,
              'CSV or Excel, first row as column names. Contacts match on email, schools and campaigns on name, so importing the same file twice updates instead of duplicating. Deals attach to an existing contact by email or name.',
              'CSV hoặc Excel, dòng đầu là tên cột. Liên hệ được so khớp theo email, trường và chiến dịch theo tên, nên nhập lại cùng tệp sẽ cập nhật chứ không tạo trùng. Cơ hội được gắn vào liên hệ có sẵn theo email hoặc tên.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className={selectInline} value={target} onChange={(e) => { setTarget(e.target.value as ListKey); setPreview(null); }} aria-label={biText(lang, 'Import into', 'Nhập vào')}>
            {LISTS.filter((l) => l.importable).map((l) => (
              <option key={l.key} value={l.key}>
                {biText(lang, l.en, l.vi)}
              </option>
            ))}
          </select>
          <label className={`${btnPrimary} relative`}>
            <Upload className="w-3.5 h-3.5" />
            {biText(lang, 'Choose CSV or Excel file', 'Chọn tệp CSV hoặc Excel')}
            <input
              type="file"
              accept=".csv,.xlsx,.xls,text/csv"
              className="absolute inset-0 opacity-0 cursor-pointer"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void readFile(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {preview && plan && (
          <div className="space-y-3">
            <p className="text-sm text-ink">
              <span className="font-bold">{preview.fileName}</span> ·{' '}
              {biText(lang, `${plan.create} new, ${plan.update} to update, ${plan.skip} skipped`, `${plan.create} mới, ${plan.update} cập nhật, ${plan.skip} bỏ qua`)}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {preview.header.map((h, i) => (
                <span
                  key={i}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${preview.map[i] ? 'bg-[#E6F6F4] text-lagoon' : 'bg-chalk text-muted line-through'}`}
                  title={preview.map[i] ? `→ ${preview.map[i]!.header}` : biText(lang, 'Not imported', 'Không nhập')}
                >
                  {h || '—'}
                  {preview.map[i] && norm(preview.map[i]!.header) !== norm(h) ? ` → ${preview.map[i]!.header}` : ''}
                </span>
              ))}
            </div>
            <div className="overflow-x-auto border border-ink/10 rounded-xl">
              <table className="w-full text-xs">
                <thead className="bg-paper">
                  <tr>
                    {preview.def.cols
                      .filter((c) => preview.map.includes(c))
                      .map((c) => (
                        <th key={c.key} className={thCls}>
                          {c.header}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/6">
                  {records.slice(0, 5).map((r, i) => (
                    <tr key={i}>
                      {preview.def.cols
                        .filter((c) => preview.map.includes(c))
                        .map((c) => (
                          <td key={c.key} className="px-3 py-2 text-ink whitespace-nowrap max-w-[14rem] truncate">
                            {Array.isArray(r[c.key]) ? (r[c.key] as string[]).join(', ') : String(r[c.key] ?? '')}
                          </td>
                        ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {plan.skip > 0 && (
              <p className="text-xs text-muted">
                {preview.def.key === 'deals'
                  ? biText(lang, 'Skipped rows have no matching contact. Import the contacts first.', 'Các dòng bị bỏ qua không có liên hệ khớp. Hãy nhập liên hệ trước.')
                  : biText(lang, 'Skipped rows have no name.', 'Các dòng bị bỏ qua không có tên.')}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className={btnQuiet} onClick={() => setPreview(null)}>
                {biText(lang, 'Cancel', 'Huỷ')}
              </button>
              <button type="button" className={btnPrimary} onClick={() => void runImport()} disabled={busy === 'import' || plan.ops.length === 0}>
                {busy === 'import'
                  ? biText(lang, 'Importing…', 'Đang nhập…')
                  : biText(lang, `Import ${plan.ops.length} rows`, `Nhập ${plan.ops.length} dòng`)}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

const COLLECTION_LABEL: Record<string, Opt> = {
  crm_contacts: { id: 'crm_contacts', en: 'Contact', vi: 'Liên hệ' },
  crm_organizations: { id: 'crm_organizations', en: 'School / partner', vi: 'Trường / đối tác' },
  crm_deals: { id: 'crm_deals', en: 'Deal', vi: 'Cơ hội' },
  crm_tasks: { id: 'crm_tasks', en: 'Task', vi: 'Công việc' },
  crm_campaigns: { id: 'crm_campaigns', en: 'Campaign', vi: 'Chiến dịch' },
  crm_content: { id: 'crm_content', en: 'Social post', vi: 'Bài đăng' },
  'crm_*': { id: 'crm_*', en: 'All lists', vi: 'Tất cả danh sách' },
};
const collLabel = (c: string, lang: LangCode) => (COLLECTION_LABEL[c] ? biText(lang, COLLECTION_LABEL[c].en, COLLECTION_LABEL[c].vi) : c);

const RecycleBin: React.FC<CrmShared> = ({ lang, me, ownerName, onFlash }) => {
  const [items, setItems] = useState<CrmTrashItem[]>([]);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'crm_trash'), orderBy('deletedAt', 'desc'), limit(300)),
        (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }) as CrmTrashItem)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'crm_trash')
      ),
    []
  );

  if (items.length === 0)
    return (
      <div className="rounded-2xl border border-dashed border-ink/20 bg-white px-6 py-10 text-center">
        <p className="text-sm text-muted">{biText(lang, 'The recycle bin is empty.', 'Thùng rác đang trống.')}</p>
      </div>
    );

  return (
    <div className="bg-white border border-ink/10 rounded-2xl overflow-x-auto">
      <table className="w-full min-w-[640px]">
        <thead className="border-b border-ink/10 bg-paper">
          <tr>
            <th className={thCls}>{biText(lang, 'Record', 'Mục')}</th>
            <th className={thCls}>{biText(lang, 'List', 'Danh sách')}</th>
            <th className={thCls}>{biText(lang, 'Deleted', 'Đã xoá')}</th>
            <th className={`${thCls} text-right`}>{biText(lang, 'Actions', 'Thao tác')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink/6">
          {items.map((it) => (
            <tr key={it.id}>
              <td className={`${tdCls} font-semibold`}>{it.label || it.docId}</td>
              <td className={`${tdCls} text-muted`}>{collLabel(it.collection, lang)}</td>
              <td className={`${tdCls} text-muted text-xs`}>
                {formatDate(it.deletedAt, lang)} · {ownerName(it.deletedByEmail)}
              </td>
              <td className={`${tdCls} text-right`}>
                {confirmId === it.id ? (
                  <div className="inline-flex items-center gap-1.5">
                    <span className="text-xs text-lotus font-semibold">{biText(lang, 'Delete for good?', 'Xoá vĩnh viễn?')}</span>
                    <button
                      type="button"
                      className="px-3 py-2 rounded-lg bg-lotus text-white text-xs font-bold cursor-pointer"
                      onClick={async () => {
                        try {
                          await deleteDoc(doc(db, 'crm_trash', it.id));
                          setConfirmId(null);
                        } catch (err) {
                          handleFirestoreError(err, OperationType.DELETE, `crm_trash/${it.id}`);
                        }
                      }}
                    >
                      {biText(lang, 'Delete', 'Xoá')}
                    </button>
                    <button type="button" className={btnQuiet} onClick={() => setConfirmId(null)}>
                      {biText(lang, 'Keep', 'Giữ')}
                    </button>
                  </div>
                ) : (
                  <div className="inline-flex gap-1.5">
                    <button
                      type="button"
                      className={btnQuiet}
                      onClick={async () => {
                        try {
                          await restoreFromTrash(me, it);
                          onFlash(biText(lang, `Restored ${it.label}.`, `Đã khôi phục ${it.label}.`));
                        } catch (err) {
                          handleFirestoreError(err, OperationType.WRITE, `${it.collection}/${it.docId}`);
                        }
                      }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {biText(lang, 'Restore', 'Khôi phục')}
                    </button>
                    <button type="button" className={btnQuiet} onClick={() => setConfirmId(it.id)} aria-label={biText(lang, `Delete ${it.label} for good`, `Xoá vĩnh viễn ${it.label}`)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const ACTION_LABEL: Record<CrmAuditEntry['action'], Opt> = {
  create: { id: 'create', en: 'Created', vi: 'Tạo mới' },
  update: { id: 'update', en: 'Edited', vi: 'Chỉnh sửa' },
  delete: { id: 'delete', en: 'Deleted', vi: 'Xoá' },
  restore: { id: 'restore', en: 'Restored', vi: 'Khôi phục' },
  import: { id: 'import', en: 'Imported', vi: 'Nhập' },
  export: { id: 'export', en: 'Exported', vi: 'Xuất' },
};

const AuditLog: React.FC<{ lang: LangCode; ownerName: (email?: string) => string }> = ({ lang, ownerName }) => {
  const [rows, setRows] = useState<CrmAuditEntry[]>([]);
  const [who, setWho] = useState('all');
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'crm_audit'), orderBy('at', 'desc'), limit(300)),
        (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }) as CrmAuditEntry)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'crm_audit')
      ),
    []
  );
  const people = [...new Set(rows.map((r) => r.byEmail))];
  const shown = rows.filter((r) => who === 'all' || r.byEmail === who);

  return (
    <div className="space-y-3">
      {people.length > 1 && (
        <select className={selectInline} value={who} onChange={(e) => setWho(e.target.value)} aria-label={biText(lang, 'Person', 'Người thực hiện')}>
          <option value="all">{biText(lang, 'Everyone', 'Tất cả mọi người')}</option>
          {people.map((p) => (
            <option key={p} value={p}>
              {ownerName(p)}
            </option>
          ))}
        </select>
      )}
      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink/20 bg-white px-6 py-10 text-center">
          <p className="text-sm text-muted">{biText(lang, 'Changes made in the CRM will be listed here.', 'Các thay đổi trong CRM sẽ được liệt kê tại đây.')}</p>
        </div>
      ) : (
        <div className="bg-white border border-ink/10 rounded-2xl overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="border-b border-ink/10 bg-paper">
              <tr>
                <th className={thCls}>{biText(lang, 'When', 'Thời gian')}</th>
                <th className={thCls}>{biText(lang, 'Who', 'Ai')}</th>
                <th className={thCls}>{biText(lang, 'What', 'Hành động')}</th>
                <th className={thCls}>{biText(lang, 'On', 'Đối tượng')}</th>
                <th className={thCls}>{biText(lang, 'Detail', 'Chi tiết')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/6">
              {shown.map((r) => (
                <tr key={r.id}>
                  <td className={`${tdCls} text-xs text-muted whitespace-nowrap tabular-nums`}>
                    {new Date(r.at).toLocaleString(lang === 'en' ? 'en-GB' : 'vi-VN', { dateStyle: 'short', timeStyle: 'short' })}
                  </td>
                  <td className={`${tdCls} text-xs`}>{ownerName(r.byEmail)}</td>
                  <td className={`${tdCls} text-xs font-semibold`}>{biText(lang, ACTION_LABEL[r.action]?.en || r.action, ACTION_LABEL[r.action]?.vi || r.action)}</td>
                  <td className={`${tdCls} text-xs`}>
                    {collLabel(r.collection, lang)}
                    {r.label ? <span className="block text-muted truncate max-w-[14rem]">{r.label}</span> : null}
                  </td>
                  <td className={`${tdCls} text-xs text-muted`}>{r.detail || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
