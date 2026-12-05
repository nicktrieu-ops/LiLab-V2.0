import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Plus } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../../firebase';
import { biText } from '../../../i18n';
import type { CrmCampaign, CrmCampaignStatus, CrmChannel, CrmContact, CrmDeal } from '../../../types';
import {
  CAMPAIGN_STATUSES,
  CHANNELS,
  DeleteConfirm,
  Drawer,
  Empty,
  Field,
  PageHeader,
  Stat,
  btnPrimary,
  formatDate,
  formatVnd,
  formatVndShort,
  inputCls,
  label,
  newId,
  pct,
  softDelete,
  tdCls,
  thCls,
  writeAudit,
  type CrmShared,
} from './crmShared';

/* Campaigns: KTDC's campaign tracker with the academy's funnel. Leads and enrolments are
 * counted from contacts and deals tagged with the campaign, so they never need typing in. */

type Draft = Omit<CrmCampaign, 'id' | 'createdByEmail' | 'createdAt' | 'updatedAt'>;

const blank = (me: string): Draft => ({
  name: '',
  audience: '',
  channels: ['zalo'],
  status: 'draft',
  launchDate: '',
  endDate: '',
  budgetVnd: 0,
  recipients: 0,
  replies: 0,
  trialsBooked: 0,
  ownerEmail: me,
  notes: '',
});

const statusTone: Record<CrmCampaignStatus, string> = {
  draft: 'bg-chalk text-muted',
  scheduled: 'bg-mist text-ink-soft',
  running: 'bg-[#E6F6F4] text-lagoon',
  done: 'bg-chalk text-ink',
  paused: 'bg-[#FFF3C4] text-ink',
};

export const CampaignsView: React.FC<CrmShared & { campaigns: CrmCampaign[]; contacts: CrmContact[]; deals: CrmDeal[] }> = ({
  lang,
  me,
  owners,
  ownerName,
  onFlash,
  campaigns,
  contacts,
  deals,
}) => {
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const perf = useMemo(() => {
    const m = new Map<string, { leads: number; won: number; wonValue: number }>();
    campaigns.forEach((c) => m.set(c.id, { leads: 0, won: 0, wonValue: 0 }));
    contacts.forEach((c) => c.campaignId && m.has(c.campaignId) && m.get(c.campaignId)!.leads++);
    deals.forEach((d) => {
      const cid = d.campaignId || contacts.find((c) => c.id === d.contactId)?.campaignId;
      if (!cid || !m.has(cid) || d.stage !== 'won') return;
      m.get(cid)!.won++;
      m.get(cid)!.wonValue += d.amountVnd || 0;
    });
    return m;
  }, [campaigns, contacts, deals]);

  const totals = useMemo(() => {
    let leads = 0;
    let wonValue = 0;
    let budget = 0;
    campaigns.forEach((c) => {
      const p = perf.get(c.id);
      leads += p?.leads || 0;
      wonValue += p?.wonValue || 0;
      budget += c.budgetVnd || 0;
    });
    return { leads, wonValue, budget, cpl: leads ? budget / leads : 0 };
  }, [campaigns, perf]);

  const sorted = campaigns.slice().sort((a, b) => {
    const order = ['running', 'scheduled', 'draft', 'paused', 'done'];
    return order.indexOf(a.status) - order.indexOf(b.status) || (b.launchDate || '').localeCompare(a.launchDate || '');
  });

  const save = async (id: string | null, d: Draft) => {
    const docId = id || newId('cmp');
    try {
      await setDoc(
        doc(db, 'crm_campaigns', docId),
        {
          ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)),
          name: d.name.trim(),
          ...(id ? {} : { createdByEmail: me, createdAt: serverTimestamp() }),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      void writeAudit(me, { action: id ? 'update' : 'create', collection: 'crm_campaigns', docId, label: d.name });
      onFlash(biText(lang, `Saved ${d.name}.`, `Đã lưu ${d.name}.`));
      return docId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `crm_campaigns/${docId}`);
      return null;
    }
  };

  const open = campaigns.find((c) => c.id === openId) || null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={biText(lang, 'Campaigns', 'Chiến dịch')}
        lead={biText(
          lang,
          'Tag contacts and deals with a campaign and its leads and enrolments add up here by themselves.',
          'Gắn chiến dịch cho liên hệ và cơ hội, số lead và ghi danh sẽ tự cộng dồn tại đây.'
        )}
        actions={
          <button type="button" className={btnPrimary} onClick={() => setCreating(true)}>
            <Plus className="w-3.5 h-3.5" />
            {biText(lang, 'New campaign', 'Chiến dịch mới')}
          </button>
        }
      />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Stat label={biText(lang, 'Running now', 'Đang chạy')} value={String(campaigns.filter((c) => c.status === 'running').length)} />
        <Stat label={biText(lang, 'Leads from campaigns', 'Lead từ chiến dịch')} value={String(totals.leads)} />
        <Stat label={biText(lang, 'Enrolled from campaigns', 'Ghi danh từ chiến dịch')} value={formatVndShort(totals.wonValue, lang)} tone={totals.wonValue ? 'good' : 'plain'} />
        <Stat
          label={biText(lang, 'Cost per lead', 'Chi phí mỗi lead')}
          value={totals.cpl ? formatVndShort(totals.cpl, lang) : '—'}
          sub={biText(lang, `Budget ${formatVndShort(totals.budget, lang)}`, `Ngân sách ${formatVndShort(totals.budget, lang)}`)}
        />
      </div>

      {campaigns.length === 0 ? (
        <Empty
          action={
            <button type="button" className={btnPrimary} onClick={() => setCreating(true)}>
              <Plus className="w-3.5 h-3.5" />
              {biText(lang, 'Plan a campaign', 'Lên kế hoạch chiến dịch')}
            </button>
          }
        >
          {biText(
            lang,
            'A campaign is any push for new families: a Zalo broadcast, a Facebook ad, an open day, a flyer at a school gate.',
            'Chiến dịch là mọi hoạt động tìm gia đình mới: tin Zalo, quảng cáo Facebook, ngày hội mở cửa, tờ rơi ở cổng trường.'
          )}
        </Empty>
      ) : (
        <div className="bg-white border border-ink/10 rounded-2xl overflow-x-auto">
          <table className="w-full min-w-[860px]">
            <thead className="border-b border-ink/10 bg-paper">
              <tr>
                <th className={thCls}>{biText(lang, 'Campaign', 'Chiến dịch')}</th>
                <th className={thCls}>{biText(lang, 'Status', 'Trạng thái')}</th>
                <th className={thCls}>{biText(lang, 'Channels', 'Kênh')}</th>
                <th className={thCls}>{biText(lang, 'Launch', 'Bắt đầu')}</th>
                <th className={`${thCls} text-right`}>{biText(lang, 'Reached', 'Tiếp cận')}</th>
                <th className={`${thCls} text-right`}>{biText(lang, 'Replies', 'Phản hồi')}</th>
                <th className={`${thCls} text-right`}>{biText(lang, 'Leads', 'Lead')}</th>
                <th className={`${thCls} text-right`}>{biText(lang, 'Trials', 'Học thử')}</th>
                <th className={`${thCls} text-right`}>{biText(lang, 'Enrolled', 'Ghi danh')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/6">
              {sorted.map((c) => {
                const p = perf.get(c.id);
                const replyRate = pct(c.replies || 0, c.recipients || 0);
                return (
                  <tr key={c.id} className="hover:bg-paper">
                    <td className={tdCls}>
                      <button type="button" onClick={() => setOpenId(c.id)} className="font-bold text-ink hover:underline underline-offset-2 text-left cursor-pointer">
                        {c.name}
                      </button>
                      {c.audience && <span className="block text-xs text-muted truncate max-w-[16rem]">{c.audience}</span>}
                    </td>
                    <td className={tdCls}>
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${statusTone[c.status]}`}>{label(CAMPAIGN_STATUSES, c.status, lang)}</span>
                    </td>
                    <td className={`${tdCls} text-muted text-xs`}>{(c.channels || []).map((ch) => label(CHANNELS, ch, lang)).join(', ') || '—'}</td>
                    <td className={`${tdCls} text-muted whitespace-nowrap`}>{formatDate(c.launchDate, lang)}</td>
                    <td className={`${tdCls} text-right tabular-nums`}>{c.recipients || 0}</td>
                    <td className={`${tdCls} text-right tabular-nums`}>
                      {c.replies || 0}
                      {replyRate !== null && <span className="block text-[11px] text-muted">{replyRate}%</span>}
                    </td>
                    <td className={`${tdCls} text-right tabular-nums`}>{p?.leads || 0}</td>
                    <td className={`${tdCls} text-right tabular-nums`}>{c.trialsBooked || 0}</td>
                    <td className={`${tdCls} text-right tabular-nums`}>
                      {p?.won || 0}
                      {p?.wonValue ? <span className="block text-[11px] text-muted">{formatVndShort(p.wonValue, lang)}</span> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {(creating || open) && (
        <CampaignDrawer
          lang={lang}
          me={me}
          owners={owners}
          ownerName={ownerName}
          campaign={open}
          perf={open ? perf.get(open.id) : undefined}
          onClose={() => {
            setCreating(false);
            setOpenId(null);
          }}
          onSave={async (d) => {
            const id = await save(open?.id || null, d);
            if (id && creating) {
              setCreating(false);
              setOpenId(id);
            }
          }}
          onDelete={async () => {
            if (!open) return;
            try {
              await softDelete(me, 'crm_campaigns', open.id, open.name, open as unknown as Record<string, unknown>);
              setOpenId(null);
            } catch (err) {
              handleFirestoreError(err, OperationType.DELETE, `crm_campaigns/${open.id}`);
            }
          }}
        />
      )}
    </div>
  );
};

const CampaignDrawer: React.FC<{
  lang: CrmShared['lang'];
  me: string;
  owners: CrmShared['owners'];
  ownerName: CrmShared['ownerName'];
  campaign: CrmCampaign | null;
  perf?: { leads: number; won: number; wonValue: number };
  onClose: () => void;
  onSave: (d: Draft) => Promise<void>;
  onDelete: () => void;
}> = ({ lang, me, owners, ownerName, campaign, perf, onClose, onSave, onDelete }) => {
  const [d, setD] = useState<Draft>(() => (campaign ? { ...blank(me), ...campaign } : blank(me)));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const num = (v: string) => Math.max(0, Math.round(Number(v) || 0));
  const roi = campaign && perf && d.budgetVnd ? Math.round((perf.wonValue / d.budgetVnd) * 10) / 10 : null;

  return (
    <Drawer
      title={campaign ? campaign.name : biText(lang, 'New campaign', 'Chiến dịch mới')}
      subtitle={campaign ? `${label(CAMPAIGN_STATUSES, campaign.status, lang)} · ${biText(lang, 'Owner', 'Phụ trách')}: ${ownerName(campaign.ownerEmail)}` : undefined}
      closeLabel={biText(lang, 'Close', 'Đóng')}
      onClose={onClose}
    >
      {campaign && perf && (
        <div className="grid grid-cols-3 gap-3">
          <Stat label={biText(lang, 'Leads', 'Lead')} value={String(perf.leads)} />
          <Stat label={biText(lang, 'Enrolled', 'Ghi danh')} value={String(perf.won)} sub={formatVnd(perf.wonValue)} tone={perf.won ? 'good' : 'plain'} />
          <Stat label={biText(lang, 'Return on budget', 'Doanh thu / ngân sách')} value={roi === null ? '—' : `${roi}×`} />
        </div>
      )}
      <form
        className="bg-white border border-ink/10 rounded-2xl p-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (d.name.trim()) void onSave(d);
        }}
      >
        <Field label={biText(lang, 'Name', 'Tên chiến dịch')}>
          <input required className={inputCls} value={d.name} onChange={(e) => set('name', e.target.value)} placeholder={biText(lang, 'Summer MC camp, Zalo push', 'Trại hè MC, tin Zalo')} />
        </Field>
        <Field label={biText(lang, 'Audience', 'Đối tượng')}>
          <input className={inputCls} value={d.audience || ''} onChange={(e) => set('audience', e.target.value)} placeholder={biText(lang, 'Parents of 7 to 12 year olds in Thủ Đức', 'Phụ huynh có con 7 đến 12 tuổi ở Thủ Đức')} />
        </Field>
        <fieldset className="space-y-1.5">
          <legend className="text-xs font-semibold text-muted">{biText(lang, 'Channels', 'Kênh')}</legend>
          <div className="flex flex-wrap gap-1.5">
            {CHANNELS.map((ch) => {
              const on = d.channels.includes(ch.id);
              return (
                <button
                  key={ch.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set('channels', on ? d.channels.filter((x) => x !== ch.id) : ([...d.channels, ch.id] as CrmChannel[]))}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${on ? 'bg-ink text-white' : 'bg-chalk text-muted hover:text-ink'}`}
                >
                  {biText(lang, ch.en, ch.vi)}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={biText(lang, 'Status', 'Trạng thái')}>
            <select className={inputCls} value={d.status} onChange={(e) => set('status', e.target.value as CrmCampaignStatus)}>
              {CAMPAIGN_STATUSES.map((s) => (
                <option key={s.id} value={s.id}>
                  {biText(lang, s.en, s.vi)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={biText(lang, 'Owner', 'Phụ trách')}>
            <select className={inputCls} value={d.ownerEmail || ''} onChange={(e) => set('ownerEmail', e.target.value)}>
              {owners.map((o) => (
                <option key={o.email} value={o.email}>
                  {o.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={biText(lang, 'Launch date', 'Ngày bắt đầu')}>
            <input type="date" className={inputCls} value={d.launchDate || ''} onChange={(e) => set('launchDate', e.target.value)} />
          </Field>
          <Field label={biText(lang, 'End date', 'Ngày kết thúc')}>
            <input type="date" className={inputCls} value={d.endDate || ''} onChange={(e) => set('endDate', e.target.value)} />
          </Field>
          <Field label={biText(lang, 'Budget (VND)', 'Ngân sách (VND)')}>
            <input type="number" min={0} step={100000} className={`${inputCls} tabular-nums`} value={d.budgetVnd || ''} onChange={(e) => set('budgetVnd', num(e.target.value))} />
          </Field>
          <Field label={biText(lang, 'People reached', 'Số người tiếp cận')}>
            <input type="number" min={0} className={`${inputCls} tabular-nums`} value={d.recipients || ''} onChange={(e) => set('recipients', num(e.target.value))} />
          </Field>
          <Field label={biText(lang, 'Replies', 'Phản hồi')}>
            <input type="number" min={0} className={`${inputCls} tabular-nums`} value={d.replies || ''} onChange={(e) => set('replies', num(e.target.value))} />
          </Field>
          <Field label={biText(lang, 'Trials booked', 'Buổi học thử đã hẹn')}>
            <input type="number" min={0} className={`${inputCls} tabular-nums`} value={d.trialsBooked || ''} onChange={(e) => set('trialsBooked', num(e.target.value))} />
          </Field>
        </div>
        <Field label={biText(lang, 'Notes', 'Ghi chú')}>
          <textarea className={`${inputCls} min-h-[72px]`} value={d.notes || ''} onChange={(e) => set('notes', e.target.value)} />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {campaign ? <DeleteConfirm lang={lang} what={biText(lang, 'campaign', 'chiến dịch')} onDelete={onDelete} /> : <span />}
          <button type="submit" className={btnPrimary} disabled={!d.name.trim()}>
            {campaign ? biText(lang, 'Save campaign', 'Lưu chiến dịch') : biText(lang, 'Create campaign', 'Tạo chiến dịch')}
          </button>
        </div>
      </form>
    </Drawer>
  );
};
