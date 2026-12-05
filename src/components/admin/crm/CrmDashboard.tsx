import React, { useMemo } from 'react';
import { Plus } from 'lucide-react';
import { biText } from '../../../i18n';
import type { CrmActivity, CrmCampaign, CrmContact, CrmDeal, CrmTask, LangCode } from '../../../types';
import type { CrmView } from './CrmNav';
import {
  ACTIVITY_TYPES,
  BarList,
  DEAL_STAGES,
  SOURCES,
  Stat,
  btnPrimary,
  btnQuiet,
  dealProbability,
  formatDate,
  formatVndShort,
  label,
  pct,
  todayIso,
} from './crmShared';

/* Sales dashboard: the KTDC "Overview" adapted to an academy. One screen answers
 * "how much is in play, what converts, and who do I call today". */

const FUNNEL: Array<{ en: string; vi: string; from: number }> = [
  { en: 'Leads', vi: 'Lead', from: 0 },
  { en: 'Contacted', vi: 'Đã liên hệ', from: 1 },
  { en: 'Trial booked', vi: 'Hẹn học thử', from: 2 },
  { en: 'Trial done', vi: 'Đã học thử', from: 3 },
  { en: 'Enrolled', vi: 'Ghi danh', from: 5 },
];

export const CrmDashboard: React.FC<{
  lang: LangCode;
  me: string;
  contacts: CrmContact[];
  deals: CrmDeal[];
  tasks: CrmTask[];
  activities: CrmActivity[];
  campaigns: CrmCampaign[];
  pendingCount: number;
  ownerName: (email?: string) => string;
  onGo: (v: CrmView) => void;
  onOpenContact: (id: string) => void;
  onNewContact: () => void;
  onNewDeal: () => void;
}> = ({ lang, me, contacts, deals, tasks, activities, campaigns, pendingCount, ownerName, onGo, onOpenContact, onNewContact, onNewDeal }) => {
  const today = todayIso();
  const month = today.slice(0, 7);

  const m = useMemo(() => {
    const open = deals.filter((d) => d.stage !== 'won' && d.stage !== 'lost');
    const won = deals.filter((d) => d.stage === 'won');
    const lost = deals.filter((d) => d.stage === 'lost');
    const openValue = open.reduce((a, d) => a + (d.amountVnd || 0), 0);
    const weighted = open.reduce((a, d) => a + ((d.amountVnd || 0) * dealProbability(d)) / 100, 0);
    const wonMonth = won.filter((d) => (d.expectedCloseDate || '').startsWith(month));
    const reached = contacts.filter((c) => (c.touches || 0) > 0 || !!c.lastActivityAt);
    const replied = reached.filter((c) => ['qualified', 'opportunity', 'customer', 'alumni'].includes(c.lifecycleStage));
    const followUpsDue = contacts.filter((c) => c.nextStepDate && c.nextStepDate <= today);
    const newLeadsMonth = contacts.filter((c) => {
      const t = c.createdAt as { toDate?: () => Date } | undefined;
      const iso = t && typeof t.toDate === 'function' ? t.toDate().toISOString() : '';
      return iso.startsWith(month);
    });
    const stageIndex = (s: string) => DEAL_STAGES.findIndex((x) => x.id === s);
    const funnel = FUNNEL.map((f) => ({
      ...f,
      count:
        f.from === 0
          ? contacts.filter((c) => c.contactType !== 'teacher').length
          : deals.filter((d) => d.stage !== 'lost' && stageIndex(d.stage) >= f.from).length,
    }));
    const bySource = SOURCES.map((s) => ({ key: s.id, label: biText(lang, s.en, s.vi), value: contacts.filter((c) => c.leadSource === s.id).length }))
      .filter((r) => r.value > 0)
      .sort((a, b) => b.value - a.value);
    const byStage = DEAL_STAGES.filter((s) => s.id !== 'won' && s.id !== 'lost').map((s) => {
      const items = open.filter((d) => d.stage === s.id);
      const v = items.reduce((a, d) => a + (d.amountVnd || 0), 0);
      return { key: s.id, label: biText(lang, s.en, s.vi), value: v, display: `${items.length} · ${formatVndShort(v, lang)}` };
    });
    return {
      open,
      openValue,
      weighted,
      wonMonth,
      wonMonthValue: wonMonth.reduce((a, d) => a + (d.amountVnd || 0), 0),
      winRate: pct(won.length, won.length + lost.length),
      closed: won.length + lost.length,
      replyRate: pct(replied.length, reached.length),
      reached: reached.length,
      followUpsDue,
      newLeadsMonth: newLeadsMonth.length,
      funnel,
      bySource,
      byStage,
    };
  }, [contacts, deals, lang, month, today]);

  const myAgenda = useMemo(() => {
    const t = tasks
      .filter((x) => !x.done && x.dueDate <= today && (!x.ownerEmail || x.ownerEmail === me))
      .map((x) => ({ key: `t_${x.id}`, when: x.dueDate, text: x.title, who: x.contactName, contactId: x.contactId, kind: biText(lang, 'Task', 'Việc') }));
    const f = m.followUpsDue
      .filter((c) => !c.ownerEmail || c.ownerEmail === me)
      .map((c) => ({ key: `c_${c.id}`, when: c.nextStepDate || today, text: c.nextStep || biText(lang, 'Follow up', 'Liên hệ lại'), who: c.fullName, contactId: c.id, kind: biText(lang, 'Follow-up', 'Liên hệ lại') }));
    return [...t, ...f].sort((a, b) => a.when.localeCompare(b.when)).slice(0, 8);
  }, [tasks, m.followUpsDue, me, today, lang]);

  const runningCampaigns = campaigns.filter((c) => c.status === 'running');
  const funnelMax = Math.max(1, ...m.funnel.map((f) => f.count));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-lg font-extrabold text-ink tracking-tight">{biText(lang, 'Sales dashboard', 'Tổng quan bán hàng')}</h3>
          <p className="text-sm text-muted">
            {biText(lang, 'Live from the CRM. Values are tuition in VND.', 'Số liệu trực tiếp từ CRM. Giá trị là học phí (VND).')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnQuiet} onClick={onNewDeal} disabled={!contacts.length}>
            <Plus className="w-3.5 h-3.5" />
            {biText(lang, 'New deal', 'Cơ hội mới')}
          </button>
          <button type="button" className={btnPrimary} onClick={onNewContact}>
            <Plus className="w-3.5 h-3.5" />
            {biText(lang, 'New contact', 'Liên hệ mới')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Stat
          label={biText(lang, 'Open pipeline', 'Giá trị đang mở')}
          value={formatVndShort(m.openValue, lang)}
          sub={biText(lang, `${m.open.length} deals · weighted ${formatVndShort(m.weighted, lang)}`, `${m.open.length} cơ hội · dự kiến ${formatVndShort(m.weighted, lang)}`)}
          onClick={() => onGo('pipeline')}
        />
        <Stat
          label={biText(lang, 'Enrolled this month', 'Ghi danh tháng này')}
          value={String(m.wonMonth.length)}
          sub={formatVndShort(m.wonMonthValue, lang)}
          tone={m.wonMonth.length ? 'good' : 'plain'}
          onClick={() => onGo('revenue')}
        />
        <Stat
          label={biText(lang, 'Win rate', 'Tỉ lệ chốt')}
          value={m.winRate === null ? '—' : `${m.winRate}%`}
          sub={biText(lang, `${m.closed} closed deals`, `${m.closed} cơ hội đã đóng`)}
        />
        <Stat
          label={biText(lang, 'Follow-ups due', 'Cần liên hệ hôm nay')}
          value={String(m.followUpsDue.length)}
          sub={biText(lang, `Reply rate ${m.replyRate ?? '—'}${m.replyRate === null ? '' : '%'} of ${m.reached} reached`, `Phản hồi ${m.replyRate ?? '—'}${m.replyRate === null ? '' : '%'} / ${m.reached} đã liên hệ`)}
          tone={m.followUpsDue.length ? 'alert' : 'plain'}
          onClick={() => onGo('outreach')}
        />
      </div>

      {pendingCount > 0 && (
        <button
          type="button"
          onClick={() => onGo('signups')}
          className="w-full flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-lotus/30 bg-[#FDECEF] px-4 py-3 text-left cursor-pointer hover:border-lotus/60 transition-colors"
        >
          <span className="text-sm font-bold text-ink">
            {biText(lang, `${pendingCount} new sign-up${pendingCount > 1 ? 's' : ''} waiting for approval`, `${pendingCount} tài khoản mới đang chờ duyệt`)}
          </span>
          <span className="text-xs font-bold text-lotus">{biText(lang, 'Review now', 'Duyệt ngay')}</span>
        </button>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        <section className="xl:col-span-3 bg-white border border-ink/10 rounded-2xl p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="text-sm font-bold text-ink">{biText(lang, 'From lead to enrolment', 'Từ lead đến ghi danh')}</h4>
            <span className="text-xs text-muted">{biText(lang, `${m.newLeadsMonth} new contacts this month`, `${m.newLeadsMonth} liên hệ mới tháng này`)}</span>
          </div>
          <ol className="space-y-2">
            {m.funnel.map((f, i) => {
              const prev = i ? m.funnel[i - 1].count : 0;
              const conv = i ? pct(f.count, prev) : null;
              return (
                <li key={f.en} className="grid grid-cols-[7.5rem_1fr_4.5rem] items-center gap-3 text-sm">
                  <span className="text-ink font-semibold truncate">{biText(lang, f.en, f.vi)}</span>
                  <span className="h-7 rounded-lg bg-chalk overflow-hidden" aria-hidden="true">
                    <span
                      className={`flex items-center h-full rounded-lg px-2 text-xs font-bold tabular-nums ${i === m.funnel.length - 1 ? 'bg-lagoon text-white' : 'bg-ink text-white'}`}
                      style={{ width: `${Math.max(8, (f.count / funnelMax) * 100)}%` }}
                    >
                      {f.count}
                    </span>
                  </span>
                  <span className="text-xs text-muted text-right tabular-nums">{conv === null ? '' : `${conv}%`}</span>
                </li>
              );
            })}
          </ol>
          <p className="text-xs text-muted">
            {biText(lang, 'Percentages show how many moved on from the step above.', 'Phần trăm cho biết bao nhiêu chuyển tiếp từ bước trên.')}
          </p>
        </section>

        <section className="xl:col-span-2 bg-white border border-ink/10 rounded-2xl p-5 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="text-sm font-bold text-ink">{biText(lang, 'My day', 'Việc của tôi hôm nay')}</h4>
            <button type="button" onClick={() => onGo('outreach')} className="text-xs font-bold text-ink-soft hover:text-ink cursor-pointer">
              {biText(lang, 'All follow-ups', 'Xem tất cả')}
            </button>
          </div>
          {myAgenda.length === 0 ? (
            <p className="text-sm text-muted">{biText(lang, 'Nothing due. Nice and clear.', 'Không có việc đến hạn.')}</p>
          ) : (
            <ul className="divide-y divide-ink/6">
              {myAgenda.map((a) => (
                <li key={a.key}>
                  <button
                    type="button"
                    onClick={() => a.contactId && onOpenContact(a.contactId)}
                    disabled={!a.contactId}
                    className="w-full text-left py-2.5 flex items-start gap-3 cursor-pointer disabled:cursor-default"
                  >
                    <span className={`mt-0.5 text-[11px] font-bold tabular-nums w-16 shrink-0 ${a.when < today ? 'text-lotus' : 'text-ink-soft'}`}>
                      {a.when < today ? biText(lang, 'Overdue', 'Quá hạn') : biText(lang, 'Today', 'Hôm nay')}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink truncate">{a.text}</span>
                      <span className="block text-xs text-muted truncate">
                        {a.kind}
                        {a.who ? ` · ${a.who}` : ''}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-3">
          <h4 className="text-sm font-bold text-ink">{biText(lang, 'Open deals by stage', 'Cơ hội theo giai đoạn')}</h4>
          <BarList rows={m.byStage} tone="ink" />
        </section>
        <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-3">
          <h4 className="text-sm font-bold text-ink">{biText(lang, 'Where contacts come from', 'Nguồn liên hệ')}</h4>
          <BarList rows={m.bySource} tone="lantern" empty={biText(lang, 'No contacts yet.', 'Chưa có liên hệ.')} />
        </section>
        <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="text-sm font-bold text-ink">{biText(lang, 'Recent activity', 'Hoạt động gần đây')}</h4>
            {runningCampaigns.length > 0 && (
              <button type="button" onClick={() => onGo('campaigns')} className="text-xs font-bold text-ink-soft hover:text-ink cursor-pointer">
                {biText(lang, `${runningCampaigns.length} campaigns running`, `${runningCampaigns.length} chiến dịch đang chạy`)}
              </button>
            )}
          </div>
          {activities.length === 0 ? (
            <p className="text-sm text-muted">{biText(lang, 'Nothing logged yet.', 'Chưa có hoạt động.')}</p>
          ) : (
            <ul className="space-y-2.5">
              {activities.slice(0, 6).map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => onOpenContact(a.contactId)} className="w-full text-left cursor-pointer">
                    <span className="block text-xs text-muted">
                      <span className="font-bold text-ink">
                        {a.activityType === 'stage_change' ? biText(lang, 'Deal', 'Cơ hội') : a.activityType === 'approval' ? biText(lang, 'Account', 'Tài khoản') : label(ACTIVITY_TYPES, a.activityType, lang)}
                      </span>{' '}
                      · {formatDate(a.occurredAt, lang)} · {ownerName(a.authorEmail)}
                    </span>
                    <span className="block text-sm text-ink line-clamp-2">{a.body}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
