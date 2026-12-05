import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../../firebase';
import { biText } from '../../../i18n';
import type { CrmCampaign, CrmChannel, CrmContentPost, CrmPostStatus } from '../../../types';
import {
  CHANNELS,
  DeleteConfirm,
  Drawer,
  Field,
  POST_STATUSES,
  PageHeader,
  btnPrimary,
  btnQuiet,
  formatDate,
  inputCls,
  label,
  newId,
  softDelete,
  tdCls,
  thCls,
  todayIso,
  writeAudit,
  type CrmShared,
} from './crmShared';

/* Social posts: KTDC's content calendar. Plan posts by day and channel, link them to a
 * campaign, and record the link and results once they are out. */

type Draft = Omit<CrmContentPost, 'id' | 'createdByEmail' | 'createdAt' | 'updatedAt'>;

const blank = (date: string): Draft => ({
  date,
  channel: 'facebook',
  language: 'vi',
  topic: '',
  copy: '',
  imageUrl: '',
  status: 'idea',
  campaignId: '',
  postedByEmail: '',
  postUrl: '',
  results: '',
});

const statusTone: Record<CrmPostStatus, string> = {
  idea: 'bg-chalk text-muted border-ink/10',
  draft: 'bg-mist text-ink-soft border-ink-soft/20',
  scheduled: 'bg-[#FFF3C4] text-ink border-sun/60',
  posted: 'bg-[#E6F6F4] text-lagoon border-lagoon/30',
};

const pad = (n: number) => String(n).padStart(2, '0');

export const ContentView: React.FC<CrmShared & { posts: CrmContentPost[]; campaigns: CrmCampaign[] }> = ({ lang, me, owners, onFlash, posts, campaigns }) => {
  const today = todayIso();
  const [cursor, setCursor] = useState(() => today.slice(0, 7));
  const [mode, setMode] = useState<'month' | 'list'>('month');
  const [openId, setOpenId] = useState<string | null>(null);
  const [newDate, setNewDate] = useState<string | null>(null);

  const [y, m] = cursor.split('-').map(Number);
  const cells = useMemo(() => {
    const first = new Date(y, m - 1, 1);
    const start = (first.getDay() + 6) % 7; // Monday first
    const days = new Date(y, m, 0).getDate();
    const out: Array<string | null> = Array.from({ length: start }, () => null);
    for (let d = 1; d <= days; d++) out.push(`${y}-${pad(m)}-${pad(d)}`);
    while (out.length % 7) out.push(null);
    return out;
  }, [y, m]);

  const byDate = useMemo(() => {
    const map = new Map<string, CrmContentPost[]>();
    posts.forEach((p) => map.set(p.date, [...(map.get(p.date) || []), p]));
    return map;
  }, [posts]);

  const monthPosts = posts.filter((p) => p.date.startsWith(cursor)).sort((a, b) => a.date.localeCompare(b.date));
  const shift = (n: number) => {
    const d = new Date(y, m - 1 + n, 1);
    setCursor(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  };
  const monthTitle = new Date(y, m - 1, 1).toLocaleDateString(lang === 'en' ? 'en-GB' : 'vi-VN', { month: 'long', year: 'numeric' });
  const weekdays = lang === 'en' ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

  const save = async (id: string | null, d: Draft) => {
    const docId = id || newId('post');
    try {
      await setDoc(
        doc(db, 'crm_content', docId),
        {
          ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)),
          topic: d.topic.trim(),
          ...(id ? {} : { createdByEmail: me, createdAt: serverTimestamp() }),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      void writeAudit(me, { action: id ? 'update' : 'create', collection: 'crm_content', docId, label: d.topic });
      onFlash(biText(lang, 'Post saved.', 'Đã lưu bài đăng.'));
      return docId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `crm_content/${docId}`);
      return null;
    }
  };

  const open = posts.find((p) => p.id === openId) || null;
  const counts = POST_STATUSES.map((s) => ({ ...s, n: monthPosts.filter((p) => p.status === s.id).length }));

  return (
    <div className="space-y-5">
      <PageHeader
        title={biText(lang, 'Social posts', 'Lịch đăng bài')}
        lead={counts.map((c) => `${biText(lang, c.en, c.vi)} ${c.n}`).join(' · ')}
        actions={
          <>
            <div className="inline-flex p-1 bg-chalk rounded-lg" role="group" aria-label={biText(lang, 'View', 'Chế độ xem')}>
              {(['month', 'list'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={mode === v}
                  onClick={() => setMode(v)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${mode === v ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
                >
                  {v === 'month' ? biText(lang, 'Month', 'Tháng') : biText(lang, 'List', 'Danh sách')}
                </button>
              ))}
            </div>
            <button type="button" className={btnPrimary} onClick={() => setNewDate(today)}>
              <Plus className="w-3.5 h-3.5" />
              {biText(lang, 'New post', 'Bài mới')}
            </button>
          </>
        }
      />

      <div className="flex items-center gap-2">
        <button type="button" className={btnQuiet} onClick={() => shift(-1)} aria-label={biText(lang, 'Previous month', 'Tháng trước')}>
          <ChevronLeft className="w-4 h-4" />
        </button>
        <h4 className="text-base font-bold text-ink min-w-[10rem] text-center capitalize">{monthTitle}</h4>
        <button type="button" className={btnQuiet} onClick={() => shift(1)} aria-label={biText(lang, 'Next month', 'Tháng sau')}>
          <ChevronRight className="w-4 h-4" />
        </button>
        {cursor !== today.slice(0, 7) && (
          <button type="button" className={btnQuiet} onClick={() => setCursor(today.slice(0, 7))}>
            {biText(lang, 'This month', 'Tháng này')}
          </button>
        )}
      </div>

      {mode === 'month' ? (
        <div className="bg-white border border-ink/10 rounded-2xl overflow-x-auto">
          <div className="grid grid-cols-7 min-w-[720px]">
            {weekdays.map((w) => (
              <div key={w} className="px-2 py-2 text-[11px] font-bold uppercase tracking-wide text-muted border-b border-ink/10 bg-paper">
                {w}
              </div>
            ))}
            {cells.map((iso, i) => (
              <div key={i} className={`min-h-[104px] border-b border-r border-ink/6 p-1.5 space-y-1 ${iso ? '' : 'bg-paper/60'}`}>
                {iso && (
                  <>
                    <button
                      type="button"
                      onClick={() => setNewDate(iso)}
                      className={`w-7 h-7 rounded-full text-xs font-bold tabular-nums cursor-pointer hover:bg-chalk ${iso === today ? 'bg-ink text-white hover:bg-ink' : 'text-ink'}`}
                      aria-label={biText(lang, `Add a post on ${iso}`, `Thêm bài ngày ${iso}`)}
                    >
                      {Number(iso.slice(8))}
                    </button>
                    {(byDate.get(iso) || []).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setOpenId(p.id)}
                        className={`block w-full text-left rounded-md border px-1.5 py-1 text-[11px] font-semibold leading-tight truncate cursor-pointer ${statusTone[p.status]}`}
                        title={`${label(CHANNELS, p.channel, lang)} · ${p.topic}`}
                      >
                        {label(CHANNELS, p.channel, lang)} · {p.topic}
                      </button>
                    ))}
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-ink/10 rounded-2xl overflow-x-auto">
          <table className="w-full min-w-[720px]">
            <thead className="border-b border-ink/10 bg-paper">
              <tr>
                <th className={thCls}>{biText(lang, 'Date', 'Ngày')}</th>
                <th className={thCls}>{biText(lang, 'Channel', 'Kênh')}</th>
                <th className={thCls}>{biText(lang, 'Topic', 'Chủ đề')}</th>
                <th className={thCls}>{biText(lang, 'Language', 'Ngôn ngữ')}</th>
                <th className={thCls}>{biText(lang, 'Status', 'Trạng thái')}</th>
                <th className={thCls}>{biText(lang, 'Results', 'Kết quả')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/6">
              {monthPosts.map((p) => (
                <tr key={p.id} className="hover:bg-paper">
                  <td className={`${tdCls} whitespace-nowrap`}>{formatDate(p.date, lang)}</td>
                  <td className={`${tdCls} text-muted`}>{label(CHANNELS, p.channel, lang)}</td>
                  <td className={tdCls}>
                    <button type="button" onClick={() => setOpenId(p.id)} className="font-bold text-ink hover:underline underline-offset-2 text-left cursor-pointer">
                      {p.topic}
                    </button>
                  </td>
                  <td className={`${tdCls} text-muted uppercase text-xs`}>{p.language === 'both' ? 'VI + EN' : p.language}</td>
                  <td className={tdCls}>
                    <span className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-bold ${statusTone[p.status]}`}>{label(POST_STATUSES, p.status, lang)}</span>
                  </td>
                  <td className={`${tdCls} text-muted text-xs`}>{p.results || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {monthPosts.length === 0 && (
            <p className="text-sm text-muted px-4 py-6 text-center">{biText(lang, 'No posts planned this month.', 'Chưa có bài nào trong tháng này.')}</p>
          )}
        </div>
      )}

      {(open || newDate) && (
        <PostDrawer
          lang={lang}
          owners={owners}
          campaigns={campaigns}
          post={open}
          date={newDate || open?.date || today}
          onClose={() => {
            setOpenId(null);
            setNewDate(null);
          }}
          onSave={async (d) => {
            const id = await save(open?.id || null, d);
            if (id) {
              setNewDate(null);
              setOpenId(null);
            }
          }}
          onDelete={async () => {
            if (!open) return;
            try {
              await softDelete(me, 'crm_content', open.id, open.topic, open as unknown as Record<string, unknown>);
              setOpenId(null);
            } catch (err) {
              handleFirestoreError(err, OperationType.DELETE, `crm_content/${open.id}`);
            }
          }}
        />
      )}
    </div>
  );
};

const PostDrawer: React.FC<{
  lang: CrmShared['lang'];
  owners: CrmShared['owners'];
  campaigns: CrmCampaign[];
  post: CrmContentPost | null;
  date: string;
  onClose: () => void;
  onSave: (d: Draft) => Promise<void>;
  onDelete: () => void;
}> = ({ lang, owners, campaigns, post, date, onClose, onSave, onDelete }) => {
  const [d, setD] = useState<Draft>(() => (post ? { ...blank(post.date), ...post } : blank(date)));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  return (
    <Drawer title={post ? post.topic : biText(lang, 'New post', 'Bài đăng mới')} closeLabel={biText(lang, 'Close', 'Đóng')} onClose={onClose}>
      <form
        className="bg-white border border-ink/10 rounded-2xl p-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (d.topic.trim() && d.date) void onSave(d);
        }}
      >
        <Field label={biText(lang, 'Topic', 'Chủ đề')}>
          <input required className={inputCls} value={d.topic} onChange={(e) => set('topic', e.target.value)} placeholder={biText(lang, 'Week 3 speaking showcase', 'Buổi trình diễn nói tuần 3')} />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={biText(lang, 'Date', 'Ngày đăng')}>
            <input type="date" required className={inputCls} value={d.date} onChange={(e) => set('date', e.target.value)} />
          </Field>
          <Field label={biText(lang, 'Channel', 'Kênh')}>
            <select className={inputCls} value={d.channel} onChange={(e) => set('channel', e.target.value as CrmChannel)}>
              {CHANNELS.map((c) => (
                <option key={c.id} value={c.id}>
                  {biText(lang, c.en, c.vi)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={biText(lang, 'Language', 'Ngôn ngữ')}>
            <select className={inputCls} value={d.language} onChange={(e) => set('language', e.target.value as Draft['language'])}>
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
              <option value="both">{biText(lang, 'Both', 'Song ngữ')}</option>
            </select>
          </Field>
          <Field label={biText(lang, 'Status', 'Trạng thái')}>
            <select className={inputCls} value={d.status} onChange={(e) => set('status', e.target.value as CrmPostStatus)}>
              {POST_STATUSES.map((s) => (
                <option key={s.id} value={s.id}>
                  {biText(lang, s.en, s.vi)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={biText(lang, 'Campaign', 'Chiến dịch')}>
            <select className={inputCls} value={d.campaignId || ''} onChange={(e) => set('campaignId', e.target.value)}>
              <option value="">{biText(lang, 'None', 'Không có')}</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={biText(lang, 'Posted by', 'Người đăng')}>
            <select className={inputCls} value={d.postedByEmail || ''} onChange={(e) => set('postedByEmail', e.target.value)}>
              <option value="">{biText(lang, 'Not yet', 'Chưa có')}</option>
              {owners.map((o) => (
                <option key={o.email} value={o.email}>
                  {o.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label={biText(lang, 'Post copy', 'Nội dung bài')}>
          <textarea className={`${inputCls} min-h-[120px]`} value={d.copy || ''} onChange={(e) => set('copy', e.target.value)} />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={biText(lang, 'Image link', 'Link hình ảnh')}>
            <input type="url" className={inputCls} value={d.imageUrl || ''} onChange={(e) => set('imageUrl', e.target.value)} placeholder="https://" />
          </Field>
          <Field label={biText(lang, 'Link to the post', 'Link bài đã đăng')}>
            <input type="url" className={inputCls} value={d.postUrl || ''} onChange={(e) => set('postUrl', e.target.value)} placeholder="https://" />
          </Field>
        </div>
        <Field label={biText(lang, 'Results', 'Kết quả')}>
          <input className={inputCls} value={d.results || ''} onChange={(e) => set('results', e.target.value)} placeholder={biText(lang, '2.1k views, 14 messages', '2,1k lượt xem, 14 tin nhắn')} />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {post ? <DeleteConfirm lang={lang} what={biText(lang, 'post', 'bài đăng')} onDelete={onDelete} /> : <span />}
          <button type="submit" className={btnPrimary} disabled={!d.topic.trim()}>
            {post ? biText(lang, 'Save post', 'Lưu bài') : biText(lang, 'Add to calendar', 'Thêm vào lịch')}
          </button>
        </div>
      </form>
    </Drawer>
  );
};
