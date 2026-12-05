import React, { useMemo, useState } from 'react';
import { biText } from '../../../i18n';
import type { CrmCampaign, CrmContact, CrmDeal, CrmOrganization, LangCode, ProgramCourse, TuitionInvoice } from '../../../types';
import { BarList, CONTACT_TYPES, LIFECYCLE, ORG_TYPES, PageHeader, SOURCES, Stat, formatVnd, formatVndShort, pct, todayIso } from './crmShared';

/* Revenue and Audiences: KTDC's two report pages, read from the academy's own records. */

const monthKey = (iso?: string) => (iso || '').slice(0, 7);

function lastMonths(n: number) {
  const out: string[] = [];
  const d = new Date();
  d.setDate(1);
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

const monthLabel = (key: string, lang: LangCode) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(lang === 'en' ? 'en-GB' : 'vi-VN', { month: 'short', year: '2-digit' });
};

export const RevenueReport: React.FC<{
  lang: LangCode;
  deals: CrmDeal[];
  invoices: TuitionInvoice[];
  programs: ProgramCourse[];
  ownerName: (email?: string) => string;
}> = ({ lang, deals, invoices, programs, ownerName }) => {
  const [range, setRange] = useState<6 | 12>(6);
  const months = useMemo(() => lastMonths(range), [range]);

  const r = useMemo(() => {
    const won = deals.filter((d) => d.stage === 'won');
    const paid = invoices.filter((i) => i.status === 'paid');
    const outstanding = invoices.filter((i) => i.status !== 'paid');
    const today = todayIso();
    const overdue = outstanding.filter((i) => i.status === 'overdue' || (i.dueDate && i.dueDate < today));
    const byMonth = months.map((k) => {
      const enrolled = won.filter((d) => monthKey(d.expectedCloseDate) === k).reduce((a, d) => a + (d.amountVnd || 0), 0);
      const cash = paid.filter((i) => monthKey(i.paidAt || i.dueDate) === k).reduce((a, i) => a + (i.amountVnd || 0), 0);
      return { k, enrolled, cash };
    });
    const max = Math.max(1, ...byMonth.flatMap((x) => [x.enrolled, x.cash]));
    const progTitle = (id?: string, fallback?: string) => {
      const p = programs.find((x) => x.id === id);
      return p ? (lang === 'en' ? p.titleEn : p.titleVi) : fallback || biText(lang, 'No programme set', 'Chưa chọn chương trình');
    };
    const group = <T,>(items: T[], key: (x: T) => string, name: (x: T) => string, val: (x: T) => number) => {
      const m = new Map<string, { label: string; value: number }>();
      items.forEach((x) => {
        const k = key(x);
        const cur = m.get(k) || { label: name(x), value: 0 };
        cur.value += val(x);
        m.set(k, cur);
      });
      return [...m.entries()]
        .map(([key2, v]) => ({ key: key2, label: v.label, value: v.value, display: formatVndShort(v.value, lang) }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 8);
    };
    const inRange = won.filter((d) => months.includes(monthKey(d.expectedCloseDate)));
    return {
      byMonth,
      max,
      wonTotal: inRange.reduce((a, d) => a + (d.amountVnd || 0), 0),
      wonCount: inRange.length,
      cashTotal: paid.filter((i) => months.includes(monthKey(i.paidAt || i.dueDate))).reduce((a, i) => a + (i.amountVnd || 0), 0),
      outstanding: outstanding.reduce((a, i) => a + (i.amountVnd || 0), 0),
      overdue: overdue.reduce((a, i) => a + (i.amountVnd || 0), 0),
      overdueCount: overdue.length,
      avgDeal: inRange.length ? inRange.reduce((a, d) => a + (d.amountVnd || 0), 0) / inRange.length : 0,
      byProgram: group(inRange, (d) => d.programId || d.programTitle || 'none', (d) => progTitle(d.programId, d.programTitle), (d) => d.amountVnd || 0),
      byOwner: group(inRange, (d) => d.ownerEmail || 'none', (d) => ownerName(d.ownerEmail), (d) => d.amountVnd || 0),
    };
  }, [deals, invoices, months, programs, lang, ownerName]);

  return (
    <div className="space-y-5">
      <PageHeader
        title={biText(lang, 'Revenue', 'Doanh thu')}
        lead={biText(
          lang,
          'Enrolled is the tuition on deals marked Enrolled, by close month. Collected is paid invoices, by payment month.',
          'Ghi danh là học phí của các cơ hội đã chốt, theo tháng chốt. Đã thu là hoá đơn đã thanh toán, theo tháng thanh toán.'
        )}
        actions={
          <div className="inline-flex p-1 bg-chalk rounded-lg" role="group" aria-label={biText(lang, 'Range', 'Khoảng thời gian')}>
            {[6, 12].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={range === n}
                onClick={() => setRange(n as 6 | 12)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${range === n ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
              >
                {biText(lang, `${n} months`, `${n} tháng`)}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Stat label={biText(lang, 'Enrolled', 'Ghi danh')} value={formatVndShort(r.wonTotal, lang)} sub={biText(lang, `${r.wonCount} deals`, `${r.wonCount} cơ hội`)} tone="good" />
        <Stat label={biText(lang, 'Collected', 'Đã thu')} value={formatVndShort(r.cashTotal, lang)} />
        <Stat label={biText(lang, 'Average enrolment', 'Trung bình mỗi ghi danh')} value={formatVndShort(r.avgDeal, lang)} />
        <Stat
          label={biText(lang, 'Still to collect', 'Còn phải thu')}
          value={formatVndShort(r.outstanding, lang)}
          sub={r.overdueCount ? biText(lang, `${r.overdueCount} overdue · ${formatVndShort(r.overdue, lang)}`, `${r.overdueCount} quá hạn · ${formatVndShort(r.overdue, lang)}`) : undefined}
          tone={r.overdueCount ? 'alert' : 'plain'}
        />
      </div>

      <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h4 className="text-sm font-bold text-ink">{biText(lang, 'By month', 'Theo tháng')}</h4>
          <div className="flex items-center gap-4 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-ink" aria-hidden="true" />
              {biText(lang, 'Enrolled', 'Ghi danh')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-sun" aria-hidden="true" />
              {biText(lang, 'Collected', 'Đã thu')}
            </span>
          </div>
        </div>
        <div className="grid items-end gap-2 h-52" style={{ gridTemplateColumns: `repeat(${r.byMonth.length}, minmax(0, 1fr))` }}>
          {r.byMonth.map((x) => (
            <div key={x.k} className="flex flex-col items-center gap-1.5 h-full justify-end">
              <div className="flex items-end gap-1 h-full w-full justify-center">
                <span
                  className="w-1/3 max-w-[22px] rounded-t-md bg-ink"
                  style={{ height: `${(x.enrolled / r.max) * 100}%` }}
                  title={`${biText(lang, 'Enrolled', 'Ghi danh')}: ${formatVnd(x.enrolled)}`}
                />
                <span
                  className="w-1/3 max-w-[22px] rounded-t-md bg-sun"
                  style={{ height: `${(x.cash / r.max) * 100}%` }}
                  title={`${biText(lang, 'Collected', 'Đã thu')}: ${formatVnd(x.cash)}`}
                />
              </div>
              <span className="text-[11px] text-muted whitespace-nowrap">{monthLabel(x.k, lang)}</span>
            </div>
          ))}
        </div>
        <table className="sr-only">
          <caption>{biText(lang, 'Revenue by month', 'Doanh thu theo tháng')}</caption>
          <tbody>
            {r.byMonth.map((x) => (
              <tr key={x.k}>
                <th>{x.k}</th>
                <td>{formatVnd(x.enrolled)}</td>
                <td>{formatVnd(x.cash)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-3">
          <h4 className="text-sm font-bold text-ink">{biText(lang, 'Enrolled by programme', 'Ghi danh theo chương trình')}</h4>
          <BarList rows={r.byProgram} tone="ink" empty={biText(lang, 'No enrolments in this range.', 'Chưa có ghi danh trong khoảng này.')} />
        </section>
        <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-3">
          <h4 className="text-sm font-bold text-ink">{biText(lang, 'Enrolled by owner', 'Ghi danh theo người phụ trách')}</h4>
          <BarList rows={r.byOwner} tone="lagoon" empty={biText(lang, 'No enrolments in this range.', 'Chưa có ghi danh trong khoảng này.')} />
        </section>
      </div>
    </div>
  );
};

export const AudiencesReport: React.FC<{
  lang: LangCode;
  contacts: CrmContact[];
  deals: CrmDeal[];
  organizations: CrmOrganization[];
  campaigns: CrmCampaign[];
}> = ({ lang, contacts, deals, organizations, campaigns }) => {
  const a = useMemo(() => {
    const count = <T extends { id: string; en: string; vi: string }>(list: T[], get: (c: CrmContact) => string | undefined) =>
      list
        .map((o) => ({ key: o.id, label: biText(lang, o.en, o.vi), value: contacts.filter((c) => get(c) === o.id).length }))
        .filter((x) => x.value > 0)
        .sort((x, y) => y.value - x.value);
    const free = (get: (c: CrmContact) => string | undefined, none: string) => {
      const m = new Map<string, number>();
      contacts.forEach((c) => {
        const raw = (get(c) || '').trim();
        const k = raw || none;
        m.set(k, (m.get(k) || 0) + 1);
      });
      return [...m.entries()].map(([k, v]) => ({ key: k, label: k, value: v })).sort((x, y) => y.value - x.value).slice(0, 8);
    };
    const enrolledIds = new Set(deals.filter((d) => d.stage === 'won').map((d) => d.contactId));
    const conversionBySource = SOURCES.map((s) => {
      const group = contacts.filter((c) => c.leadSource === s.id);
      const conv = group.filter((c) => enrolledIds.has(c.id) || c.lifecycleStage === 'customer' || c.lifecycleStage === 'alumni').length;
      return { key: s.id, label: biText(lang, s.en, s.vi), value: pct(conv, group.length) ?? 0, display: group.length ? `${pct(conv, group.length)}% · ${conv}/${group.length}` : '—', size: group.length };
    })
      .filter((x) => x.size > 0)
      .sort((x, y) => y.value - x.value);
    const orgKind = ORG_TYPES.map((t) => ({
      key: t.id,
      label: biText(lang, t.en, t.vi),
      value: contacts.filter((c) => organizations.find((o) => o.id === c.organizationId)?.orgType === t.id).length,
    })).filter((x) => x.value > 0);
    const byCampaign = campaigns
      .map((c) => ({ key: c.id, label: c.name, value: contacts.filter((x) => x.campaignId === c.id).length }))
      .filter((x) => x.value > 0)
      .sort((x, y) => y.value - x.value)
      .slice(0, 8);
    return {
      lifecycle: count(LIFECYCLE, (c) => c.lifecycleStage),
      type: count(CONTACT_TYPES, (c) => c.contactType),
      source: count(SOURCES, (c) => c.leadSource),
      district: free((c) => c.district, biText(lang, 'Not recorded', 'Chưa ghi')),
      interest: free((c) => c.interest, biText(lang, 'Not recorded', 'Chưa ghi')),
      conversionBySource,
      orgKind,
      byCampaign,
      marketingOk: contacts.filter((c) => c.marketingOk).length,
      withPhone: contacts.filter((c) => (c.phone || '').replace(/\D/g, '').length >= 8).length,
      withEmail: contacts.filter((c) => (c.email || '').includes('@')).length,
    };
  }, [contacts, deals, organizations, campaigns, lang]);

  const total = contacts.length;
  const card = (title: string, rows: Array<{ key: string; label: string; value: number; display?: string }>, tone: 'ink' | 'lantern' | 'lagoon' | 'lotus' = 'ink') => (
    <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-3">
      <h4 className="text-sm font-bold text-ink">{title}</h4>
      <BarList rows={rows} tone={tone} empty={biText(lang, 'Nothing recorded yet.', 'Chưa có dữ liệu.')} />
    </section>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={biText(lang, 'Audiences', 'Phân khúc khách hàng')}
        lead={biText(lang, 'Who is in the CRM, where they come from and which groups enrol.', 'Ai đang có trong CRM, đến từ đâu và nhóm nào ghi danh nhiều nhất.')}
      />
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Stat label={biText(lang, 'Contacts', 'Liên hệ')} value={String(total)} />
        <Stat label={biText(lang, 'Reachable by phone / Zalo', 'Liên hệ được qua SĐT / Zalo')} value={`${pct(a.withPhone, total) ?? 0}%`} sub={`${a.withPhone}/${total}`} />
        <Stat label={biText(lang, 'With email', 'Có email')} value={`${pct(a.withEmail, total) ?? 0}%`} sub={`${a.withEmail}/${total}`} />
        <Stat label={biText(lang, 'Agreed to news and offers', 'Đồng ý nhận tin')} value={String(a.marketingOk)} sub={`${pct(a.marketingOk, total) ?? 0}%`} />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {card(biText(lang, 'Enrolment rate by source', 'Tỉ lệ ghi danh theo nguồn'), a.conversionBySource, 'lagoon')}
        {card(biText(lang, 'Lifecycle stage', 'Giai đoạn khách hàng'), a.lifecycle)}
        {card(biText(lang, 'Source', 'Nguồn'), a.source, 'lantern')}
        {card(biText(lang, 'Type', 'Loại liên hệ'), a.type)}
        {card(biText(lang, 'District', 'Quận / huyện'), a.district)}
        {card(biText(lang, 'Interested in', 'Quan tâm chương trình'), a.interest, 'lantern')}
        {card(biText(lang, 'Contacts by campaign', 'Liên hệ theo chiến dịch'), a.byCampaign, 'lotus')}
        {card(biText(lang, 'Contacts by school type', 'Liên hệ theo loại trường'), a.orgKind)}
      </div>
    </div>
  );
};
