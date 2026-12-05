import React, { useMemo, useState } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { biText } from '../../../i18n';
import type { CrmActivityType, CrmContact } from '../../../types';
import {
  ACTIVITY_TYPES,
  LIFECYCLE,
  PageHeader,
  btnPrimary,
  btnQuiet,
  formatDate,
  inputCls,
  label,
  todayIso,
  zaloLink,
  type CrmShared,
} from './crmShared';

/* Follow-ups: KTDC's Outreach page. Every contact with a next-step date lands in one queue,
 * oldest first. Logging a touch records the activity, counts it and sets the next date. */

type Bucket = 'overdue' | 'today' | 'week' | 'later' | 'none';

const addDays = (iso: string, n: number) => {
  const d = new Date(iso);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

export const OutreachView: React.FC<
  CrmShared & {
    contacts: CrmContact[];
    onOpenContact: (id: string) => void;
    onUpdate: (id: string, data: Partial<CrmContact>) => Promise<void>;
    onLog: (contactId: string, type: CrmActivityType, body: string) => Promise<void>;
  }
> = ({ lang, me, ownerName, onFlash, contacts, onOpenContact, onUpdate, onLog }) => {
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [loggingId, setLoggingId] = useState<string | null>(null);
  const today = todayIso();
  const weekEnd = addDays(today, 7);

  const groups = useMemo(() => {
    const active = contacts.filter(
      (c) => c.contactType !== 'teacher' && (scope === 'all' || !c.ownerEmail || c.ownerEmail === me)
    );
    const b: Record<Bucket, CrmContact[]> = { overdue: [], today: [], week: [], later: [], none: [] };
    active.forEach((c) => {
      const d = c.nextStepDate;
      if (!d) {
        if (['lead', 'qualified', 'opportunity'].includes(c.lifecycleStage)) b.none.push(c);
      } else if (d < today) b.overdue.push(c);
      else if (d === today) b.today.push(c);
      else if (d <= weekEnd) b.week.push(c);
      else b.later.push(c);
    });
    (Object.keys(b) as Bucket[]).forEach((k) => b[k].sort((x, y) => (x.nextStepDate || '').localeCompare(y.nextStepDate || '') || x.fullName.localeCompare(y.fullName)));
    return b;
  }, [contacts, scope, me, today, weekEnd]);

  const sections: Array<{ id: Bucket; en: string; vi: string; tone: string }> = [
    { id: 'overdue', en: 'Overdue', vi: 'Quá hạn', tone: 'text-lotus' },
    { id: 'today', en: 'Today', vi: 'Hôm nay', tone: 'text-ink' },
    { id: 'week', en: 'Next 7 days', vi: '7 ngày tới', tone: 'text-ink' },
    { id: 'later', en: 'Later', vi: 'Sau đó', tone: 'text-muted' },
    { id: 'none', en: 'Open leads with no next step', vi: 'Lead chưa có bước tiếp theo', tone: 'text-muted' },
  ];

  const total = groups.overdue.length + groups.today.length;

  return (
    <div className="space-y-5">
      <PageHeader
        title={biText(lang, 'Follow-ups', 'Cần liên hệ')}
        lead={
          total
            ? biText(lang, `${total} families to contact today, oldest first.`, `${total} gia đình cần liên hệ hôm nay, ưu tiên quá hạn trước.`)
            : biText(lang, 'Nobody is waiting on you today.', 'Hôm nay không có ai đang chờ bạn.')
        }
        actions={
          <div className="inline-flex p-1 bg-chalk rounded-lg" role="group" aria-label={biText(lang, 'Whose follow-ups', 'Của ai')}>
            {(['mine', 'all'] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={scope === s}
                onClick={() => setScope(s)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${scope === s ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
              >
                {s === 'mine' ? biText(lang, 'Mine', 'Của tôi') : biText(lang, 'Everyone', 'Tất cả')}
              </button>
            ))}
          </div>
        }
      />

      {sections.map((sec) =>
        groups[sec.id].length === 0 ? null : (
          <section key={sec.id} className="space-y-2">
            <h4 className={`text-sm font-bold ${sec.tone}`}>
              {biText(lang, sec.en, sec.vi)} <span className="text-muted font-semibold">· {groups[sec.id].length}</span>
            </h4>
            <ul className="bg-white border border-ink/10 rounded-2xl divide-y divide-ink/6">
              {groups[sec.id].slice(0, sec.id === 'later' || sec.id === 'none' ? 15 : 100).map((c) => (
                <li key={c.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-start gap-3">
                    <button type="button" onClick={() => onOpenContact(c.id)} className="flex-1 min-w-[12rem] text-left cursor-pointer">
                      <span className="block text-sm font-bold text-ink">{c.fullName}</span>
                      <span className="block text-xs text-muted">
                        {c.nextStep || biText(lang, 'Follow up', 'Liên hệ lại')}
                        {c.nextStepDate ? ` · ${formatDate(c.nextStepDate, lang)}` : ''}
                      </span>
                      <span className="block text-[11px] text-muted mt-0.5">
                        {label(LIFECYCLE, c.lifecycleStage, lang)} · {biText(lang, `${c.touches || 0} touches`, `${c.touches || 0} lần liên hệ`)}
                        {c.lastActivityAt ? ` · ${biText(lang, 'last', 'gần nhất')} ${formatDate(c.lastActivityAt, lang)}` : ''}
                        {scope === 'all' && c.ownerEmail ? ` · ${ownerName(c.ownerEmail)}` : ''}
                      </span>
                    </button>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {c.phone && (
                        <a href={`tel:${c.phone}`} className={btnQuiet} aria-label={biText(lang, `Call ${c.fullName}`, `Gọi ${c.fullName}`)}>
                          <Phone className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {zaloLink(c.phone) && (
                        <a href={zaloLink(c.phone)} target="_blank" rel="noreferrer" className={btnQuiet} aria-label={`Zalo ${c.fullName}`}>
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button type="button" className={btnQuiet} onClick={() => void onUpdate(c.id, { nextStepDate: addDays(c.nextStepDate && c.nextStepDate > today ? c.nextStepDate : today, 3) })}>
                        {biText(lang, '+3 days', '+3 ngày')}
                      </button>
                      <button type="button" className={btnPrimary} onClick={() => setLoggingId(loggingId === c.id ? null : c.id)} aria-expanded={loggingId === c.id}>
                        {biText(lang, 'Log touch', 'Ghi lại')}
                      </button>
                    </div>
                  </div>
                  {loggingId === c.id && (
                    <TouchForm
                      lang={lang}
                      contact={c}
                      today={today}
                      onCancel={() => setLoggingId(null)}
                      onSubmit={async (type, body, next, nextStep) => {
                        await onLog(c.id, type, body);
                        await onUpdate(c.id, {
                          touches: (c.touches || 0) + 1,
                          nextStepDate: next,
                          nextStep: next ? nextStep : '',
                          ...(c.lifecycleStage === 'subscriber' ? { lifecycleStage: 'lead' } : {}),
                        });
                        setLoggingId(null);
                        onFlash(biText(lang, `Logged for ${c.fullName}.`, `Đã ghi lại cho ${c.fullName}.`));
                      }}
                    />
                  )}
                </li>
              ))}
            </ul>
          </section>
        )
      )}

      {sections.every((s) => groups[s.id].length === 0) && (
        <div className="rounded-2xl border border-dashed border-ink/20 bg-white px-6 py-10 text-center">
          <p className="text-sm text-muted max-w-md mx-auto">
            {biText(
              lang,
              'Give a contact a next-step date (in its Details, or when you create it) and it shows up here on that day.',
              'Đặt ngày liên hệ lại cho một liên hệ (trong phần Thông tin, hoặc khi tạo mới) và họ sẽ xuất hiện ở đây đúng ngày đó.'
            )}
          </p>
        </div>
      )}
    </div>
  );
};

const TouchForm: React.FC<{
  lang: CrmShared['lang'];
  contact: CrmContact;
  today: string;
  onCancel: () => void;
  onSubmit: (type: CrmActivityType, body: string, nextDate: string, nextStep: string) => Promise<void>;
}> = ({ lang, contact, today, onCancel, onSubmit }) => {
  const [type, setType] = useState<CrmActivityType>(contact.phone ? 'zalo' : 'email');
  const [body, setBody] = useState('');
  const [next, setNext] = useState(addDays(today, 3));
  const [nextStep, setNextStep] = useState(contact.nextStep || '');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mt-3 rounded-xl bg-paper border border-ink/10 p-3 space-y-2.5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!body.trim()) return;
        setBusy(true);
        await onSubmit(type, body.trim().slice(0, 4000), next, nextStep.trim().slice(0, 300));
        setBusy(false);
      }}
    >
      <div className="flex flex-wrap gap-1.5">
        {ACTIVITY_TYPES.filter((t) => t.id !== 'note').map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={type === t.id}
            onClick={() => setType(t.id)}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${type === t.id ? 'bg-ink text-white' : 'bg-white text-muted hover:text-ink border border-ink/10'}`}
          >
            {biText(lang, t.en, t.vi)}
          </button>
        ))}
      </div>
      <textarea
        className={`${inputCls} min-h-[60px]`}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={biText(lang, 'What did you say, and what did they answer?', 'Bạn đã nói gì và họ trả lời ra sao?')}
        aria-label={biText(lang, 'What happened', 'Nội dung')}
        autoFocus
      />
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
        <input className={inputCls} value={nextStep} onChange={(e) => setNextStep(e.target.value)} placeholder={biText(lang, 'Next step', 'Bước tiếp theo')} aria-label={biText(lang, 'Next step', 'Bước tiếp theo')} />
        <input type="date" className={`${inputCls} sm:w-auto`} value={next} onChange={(e) => setNext(e.target.value)} aria-label={biText(lang, 'Next step date', 'Ngày liên hệ lại')} />
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className={btnQuiet} onClick={onCancel}>
          {biText(lang, 'Cancel', 'Huỷ')}
        </button>
        <button type="submit" className={btnPrimary} disabled={!body.trim() || busy}>
          {biText(lang, 'Save and schedule', 'Lưu và đặt lịch')}
        </button>
      </div>
    </form>
  );
};
