import React from 'react';
import {
  BarChart3,
  Building2,
  CalendarDays,
  CheckSquare,
  Database,
  Kanban,
  LayoutDashboard,
  Megaphone,
  MessageSquareReply,
  PieChart,
  UserCheck,
  Users,
} from 'lucide-react';
import { biText } from '../../../i18n';
import type { LangCode } from '../../../types';

export type CrmView =
  | 'dashboard'
  | 'contacts'
  | 'organizations'
  | 'pipeline'
  | 'tasks'
  | 'signups'
  | 'outreach'
  | 'campaigns'
  | 'content'
  | 'revenue'
  | 'audiences'
  | 'data';

type Item = { id: CrmView; en: string; vi: string; icon: React.ComponentType<{ className?: string }> };

/* Same grouping as KTDC-CRM's sidebar: records first, then the work, then what it adds up to. */
const GROUPS: Array<{ en: string; vi: string; items: Item[] }> = [
  { en: '', vi: '', items: [{ id: 'dashboard', en: 'Dashboard', vi: 'Tổng quan', icon: LayoutDashboard }] },
  {
    en: 'Records',
    vi: 'Dữ liệu khách hàng',
    items: [
      { id: 'contacts', en: 'Contacts', vi: 'Liên hệ', icon: Users },
      { id: 'organizations', en: 'Schools & partners', vi: 'Trường & đối tác', icon: Building2 },
      { id: 'pipeline', en: 'Deals', vi: 'Cơ hội', icon: Kanban },
      { id: 'signups', en: 'Sign-ups', vi: 'Duyệt tài khoản', icon: UserCheck },
    ],
  },
  {
    en: 'Sales',
    vi: 'Bán hàng',
    items: [
      { id: 'outreach', en: 'Follow-ups', vi: 'Cần liên hệ', icon: MessageSquareReply },
      { id: 'tasks', en: 'Tasks', vi: 'Công việc', icon: CheckSquare },
    ],
  },
  {
    en: 'Marketing',
    vi: 'Marketing',
    items: [
      { id: 'campaigns', en: 'Campaigns', vi: 'Chiến dịch', icon: Megaphone },
      { id: 'content', en: 'Social posts', vi: 'Lịch đăng bài', icon: CalendarDays },
    ],
  },
  {
    en: 'Reports',
    vi: 'Báo cáo',
    items: [
      { id: 'revenue', en: 'Revenue', vi: 'Doanh thu', icon: BarChart3 },
      { id: 'audiences', en: 'Audiences', vi: 'Phân khúc', icon: PieChart },
    ],
  },
  { en: 'Data', vi: 'Dữ liệu', items: [{ id: 'data', en: 'Import, export & log', vi: 'Nhập, xuất & nhật ký', icon: Database }] },
];

export const CrmNav: React.FC<{
  lang: LangCode;
  value: CrmView;
  onChange: (v: CrmView) => void;
  counts: Partial<Record<CrmView, number>>;
  alerts: Partial<Record<CrmView, boolean>>;
  /** Views to leave out (Branch Admins don't get academy-wide sections). */
  hidden?: CrmView[];
}> = ({ lang, value, onChange, counts, alerts, hidden = [] }) => {
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((it) => !hidden.includes(it.id)) })).filter((g) => g.items.length > 0);
  const all = groups.flatMap((g) => g.items);
  return (
    <>
      {/* Phones and tablets: one scrollable row */}
      <nav aria-label={biText(lang, 'CRM sections', 'Các mục CRM')} className="lg:hidden -mx-1 overflow-x-auto no-scrollbar">
        <ul className="flex gap-1.5 px-1 pb-1 min-w-max">
          {all.map((it) => (
            <li key={it.id}>
              <button
                type="button"
                aria-current={value === it.id ? 'page' : undefined}
                onClick={() => onChange(it.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  value === it.id ? 'bg-ink text-white' : 'bg-white border border-ink/12 text-ink hover:bg-chalk'
                }`}
              >
                <it.icon className="w-3.5 h-3.5" />
                {biText(lang, it.en, it.vi)}
                {counts[it.id] ? (
                  <span className={`tabular-nums ${alerts[it.id] && value !== it.id ? 'text-lotus' : 'opacity-70'}`}>{counts[it.id]}</span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {/* Desktop: grouped sidebar */}
      <nav aria-label={biText(lang, 'CRM sections', 'Các mục CRM')} className="hidden lg:block sticky top-24 bg-white border border-ink/10 rounded-2xl p-2.5">
        {groups.map((g, gi) => (
          <div key={gi} className={gi ? 'mt-3' : ''}>
            {g.en && <p className="px-2.5 pb-1 text-[11px] font-bold text-muted uppercase tracking-wide">{biText(lang, g.en, g.vi)}</p>}
            <ul className="space-y-0.5">
              {g.items.map((it) => {
                const active = value === it.id;
                return (
                  <li key={it.id}>
                    <button
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => onChange(it.id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-semibold text-left cursor-pointer transition-colors ${
                        active ? 'bg-ink text-white' : 'text-ink hover:bg-chalk'
                      }`}
                    >
                      <it.icon className={`w-4 h-4 shrink-0 ${active ? 'text-sun' : 'text-ink-soft'}`} />
                      <span className="flex-1 truncate">{biText(lang, it.en, it.vi)}</span>
                      {counts[it.id] ? (
                        <span
                          className={`min-w-[1.5rem] px-1.5 py-0.5 rounded-full text-[11px] font-bold text-center tabular-nums ${
                            alerts[it.id] ? 'bg-lotus text-white' : active ? 'bg-white/15 text-white' : 'bg-chalk text-muted'
                          }`}
                        >
                          {counts[it.id]}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </>
  );
};
