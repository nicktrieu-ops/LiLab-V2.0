import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { db } from '../../firebase';
import { biText, formatVnd } from '../../i18n';
import { branchOf, filterByBranch } from '../../services/branches';
import { PanelCard, SectionHeader } from '../ui/Primitives';
import type {
  AcademyClass,
  Branch,
  ClassSchedule,
  DemoRequest,
  EnrollmentRequest,
  LangCode,
  StudentAssessment,
  StudentProfile,
  TeacherProfile,
  TuitionInvoice,
} from '../../types';

interface AnalyticsPanelProps {
  lang: LangCode;
  scopedBranch: string | null;
  branchFilter: string;
  branches: Branch[];
  students: StudentProfile[];
  teachers: TeacherProfile[];
  classes: AcademyClass[];
  schedules: ClassSchedule[];
  assessments: StudentAssessment[];
  invoices: TuitionInvoice[];
  enrollments: EnrollmentRequest[];
  /** Hide money for roles that should not see academy revenue. */
  showMoney: boolean;
}

type Period = '30' | '90' | '365' | 'all';

const ms = (v: unknown): number => {
  if (!v) return 0;
  if (typeof v === 'string') return Date.parse(v) || 0;
  const t = v as { toMillis?: () => number; seconds?: number };
  return t.toMillis ? t.toMillis() : t.seconds ? t.seconds * 1000 : 0;
};
const monthKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const minutes = (hhmm: string) => {
  const [h, m] = (hhmm || '').split(':').map(Number);
  return Number.isFinite(h) ? h * 60 + (Number.isFinite(m) ? m : 0) : 0;
};
const COLORS = { billed: '#1E2A6B', collected: '#1F9A92', line: '#FF6B00', bar: '#4F46E5' };
const SKILLS: Array<{ key: keyof StudentAssessment; en: string; vi: string }> = [
  { key: 'speakingScore', en: 'Speaking', vi: 'Nói' },
  { key: 'readingScore', en: 'Reading', vi: 'Đọc' },
  { key: 'writingScore', en: 'Writing', vi: 'Viết' },
  { key: 'vocabularyScore', en: 'Vocabulary', vi: 'Từ vựng' },
  { key: 'comprehensionScore', en: 'Comprehension', vi: 'Đọc hiểu' },
  { key: 'socialScore', en: 'Social', vi: 'Xã hội' },
  { key: 'emotionalScore', en: 'Emotional', vi: 'Cảm xúc' },
];

const Kpi: React.FC<{ label: string; value: string; hint?: string }> = ({ label, value, hint }) => (
  <div className="p-4 rounded-xl bg-white border border-ink/10">
    <div className="text-[11px] font-semibold text-ink/60">{label}</div>
    <div className="text-2xl font-extrabold text-ink font-mono-num mt-0.5">{value}</div>
    {hint && <div className="text-[11px] text-ink/50 mt-0.5">{hint}</div>}
  </div>
);

/** Admin "Analytics": the questions owners ask each week, for one branch or all, over a chosen period. */
export const AnalyticsPanel: React.FC<AnalyticsPanelProps> = (p) => {
  const { lang, scopedBranch, branchFilter, branches, showMoney } = p;
  const [period, setPeriod] = useState<Period>('90');
  const [demos, setDemos] = useState<DemoRequest[]>([]);

  useEffect(() => {
    const ref = scopedBranch ? query(collection(db, 'demo_requests'), where('branchId', '==', scopedBranch)) : collection(db, 'demo_requests');
    return onSnapshot(ref, (snap) => setDemos(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as DemoRequest)), () => setDemos([]));
  }, [scopedBranch]);

  const since = period === 'all' ? 0 : Date.now() - Number(period) * 86400000;
  const inPeriod = (t: number) => t >= since;

  const data = useMemo(() => {
    const demoRows = filterByBranch(demos, branchFilter);
    const activeStudents = p.students.filter((s) => s.status === 'active');
    const newStudents = p.students.filter((s) => inPeriod(ms(s.createdAt)));
    const inv = p.invoices.filter((i) => inPeriod(Date.parse(i.dueDate) || ms(i.createdAt)));
    const billed = inv.reduce((a, i) => a + (i.amountVnd || 0), 0);
    const collected = p.invoices.filter((i) => i.status === 'paid' && inPeriod(ms(i.paidAt) || Date.parse(i.dueDate))).reduce((a, i) => a + (i.amountVnd || 0), 0);
    const outstanding = p.invoices.filter((i) => i.status !== 'paid').reduce((a, i) => a + (i.amountVnd || 0), 0);
    const overdue = p.invoices.filter((i) => i.status !== 'paid' && i.dueDate < new Date().toISOString().slice(0, 10)).length;
    const demoPeriod = demoRows.filter((d) => inPeriod(ms(d.createdAt)));
    const enrolledFromDemo = demoPeriod.filter((d) => d.status === 'enrolled').length;

    // Money by month (last 6 months)
    const months: string[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      months.push(monthKey(d.getTime()));
    }
    const moneyByMonth = months.map((m) => ({
      month: m.slice(5) + '/' + m.slice(2, 4),
      billed: p.invoices.filter((i) => (i.dueDate || '').slice(0, 7) === m).reduce((a, i) => a + (i.amountVnd || 0), 0) / 1e6,
      collected: p.invoices.filter((i) => i.status === 'paid' && monthKey(ms(i.paidAt) || Date.parse(i.dueDate)) === m).reduce((a, i) => a + (i.amountVnd || 0), 0) / 1e6,
    }));
    const growth = months.map((m) => ({
      month: m.slice(5) + '/' + m.slice(2, 4),
      students: p.students.filter((s) => monthKey(ms(s.createdAt)) === m).length,
      demos: demoRows.filter((d) => monthKey(ms(d.createdAt)) === m).length,
    }));

    const funnel = (['new', 'contacted', 'scheduled', 'attended', 'enrolled'] as const).map((st, idx, arr) => ({
      st,
      // People who reached this step or a later one.
      n: demoPeriod.filter((d) => arr.indexOf(d.status as (typeof arr)[number]) >= idx).length,
    }));

    const assess = p.assessments.filter((a) => inPeriod(ms(a.createdAt)));
    const skills = SKILLS.map((s) => {
      const vals = assess.map((a) => Number(a[s.key])).filter((v) => Number.isFinite(v) && v > 0);
      return { skill: biText(lang, s.en, s.vi), avg: vals.length ? Math.round((vals.reduce((x, y) => x + y, 0) / vals.length) * 10) / 10 : 0 };
    }).filter((s) => s.avg > 0);

    const teacherLoad = p.teachers
      .map((t) => {
        const mine = p.schedules.filter((s) => (s.teacherEmail || '').toLowerCase() === t.teacherEmail.toLowerCase() && s.status !== 'cancelled');
        const hours = mine.reduce((a, s) => a + Math.max(0, minutes(s.endTime) - minutes(s.startTime)), 0) / 60;
        return { name: t.fullName, classes: p.classes.filter((c) => c.teacherEmail === t.teacherEmail).length, hours: Math.round(hours * 10) / 10 };
      })
      .filter((t) => t.classes > 0 || t.hours > 0)
      .sort((a, b) => b.hours - a.hours);

    const sessionsCompleted = p.schedules.filter((s) => s.status === 'completed').length;
    const fillRate = p.classes.length
      ? Math.round((p.classes.reduce((a, c) => a + (c.studentIds?.length || 0), 0) / Math.max(1, p.classes.reduce((a, c) => a + (c.maxStudents || 0), 0))) * 100)
      : 0;

    return { activeStudents, newStudents, billed, collected, outstanding, overdue, demoPeriod, enrolledFromDemo, moneyByMonth, growth, funnel, skills, teacherLoad, sessionsCompleted, fillRate, assessCount: assess.length };
  }, [p.students, p.invoices, p.assessments, p.teachers, p.schedules, p.classes, demos, branchFilter, since, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const branchRows = useMemo(() => {
    if (scopedBranch || branchFilter !== 'all') return [];
    return branches.map((b) => ({
      b,
      students: p.students.filter((s) => branchOf(s) === b.id && s.status === 'active').length,
      classes: p.classes.filter((c) => branchOf(c) === b.id).length,
      collected: p.invoices.filter((i) => branchOf(i) === b.id && i.status === 'paid' && inPeriod(ms(i.paidAt) || Date.parse(i.dueDate))).reduce((a, i) => a + i.amountVnd, 0),
      outstanding: p.invoices.filter((i) => branchOf(i) === b.id && i.status !== 'paid').reduce((a, i) => a + i.amountVnd, 0),
      demos: demos.filter((d) => branchOf(d) === b.id && inPeriod(ms(d.createdAt))).length,
    }));
  }, [branches, p.students, p.classes, p.invoices, demos, scopedBranch, branchFilter, since]); // eslint-disable-line react-hooks/exhaustive-deps

  const funnelLabels: Record<string, [string, string]> = {
    new: ['Booked online', 'Đăng ký online'],
    contacted: ['Contacted', 'Đã liên hệ'],
    scheduled: ['Demo booked', 'Đã xếp lịch'],
    attended: ['Attended demo', 'Đã học thử'],
    enrolled: ['Enrolled', 'Ghi danh'],
  };
  const funnelMax = Math.max(1, data.funnel[0]?.n || 0);
  const periods: Array<[Period, string, string]> = [
    ['30', 'Last 30 days', '30 ngày'],
    ['90', 'Last 90 days', '90 ngày'],
    ['365', 'Last 12 months', '12 tháng'],
    ['all', 'All time', 'Tất cả'],
  ];

  return (
    <div className="space-y-6">
      <PanelCard padding="lg" className="space-y-4">
        <SectionHeader
          meta={biText(lang, 'Analytics', 'Phân tích')}
          title={biText(lang, 'How the academy is doing', 'Tình hình học viện')}
          subtitle={biText(lang, 'Live from your data. Use the branch picker at the top to compare branches.', 'Số liệu trực tiếp. Dùng bộ chọn chi nhánh phía trên để so sánh.')}
          action={
            <div className="inline-flex bg-paper border border-ink/10 rounded-lg p-0.5" role="group" aria-label={biText(lang, 'Period', 'Khoảng thời gian')}>
              {periods.map(([id, en, vi]) => (
                <button key={id} type="button" aria-pressed={period === id} onClick={() => setPeriod(id)} className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${period === id ? 'bg-ink text-white' : 'text-ink/70'}`}>
                  {biText(lang, en, vi)}
                </button>
              ))}
            </div>
          }
        />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Kpi label={biText(lang, 'Active students', 'Học viên đang học')} value={String(data.activeStudents.length)} hint={biText(lang, `+${data.newStudents.length} new in period`, `+${data.newStudents.length} mới trong kỳ`)} />
          <Kpi label={biText(lang, 'Classes · fill rate', 'Lớp · tỉ lệ lấp đầy')} value={`${p.classes.length} · ${data.fillRate}%`} hint={biText(lang, `${p.teachers.length} teachers`, `${p.teachers.length} giáo viên`)} />
          <Kpi
            label={biText(lang, 'Demo bookings', 'Đăng ký học thử')}
            value={String(data.demoPeriod.length)}
            hint={biText(lang, `${data.enrolledFromDemo} enrolled (${data.demoPeriod.length ? Math.round((data.enrolledFromDemo / data.demoPeriod.length) * 100) : 0}%)`, `${data.enrolledFromDemo} ghi danh (${data.demoPeriod.length ? Math.round((data.enrolledFromDemo / data.demoPeriod.length) * 100) : 0}%)`)}
          />
          <Kpi label={biText(lang, 'Reports written', 'Báo cáo đã viết')} value={String(data.assessCount)} hint={biText(lang, `${data.sessionsCompleted} sessions marked done`, `${data.sessionsCompleted} buổi đã hoàn thành`)} />
          {showMoney && (
            <>
              <Kpi label={biText(lang, 'Billed in period', 'Đã xuất hoá đơn')} value={formatVnd(data.billed)} />
              <Kpi label={biText(lang, 'Collected in period', 'Đã thu')} value={formatVnd(data.collected)} hint={data.billed ? biText(lang, `${Math.round((data.collected / data.billed) * 100)}% of billed`, `${Math.round((data.collected / data.billed) * 100)}% số đã xuất`) : undefined} />
              <Kpi label={biText(lang, 'Still to collect', 'Còn phải thu')} value={formatVnd(data.outstanding)} hint={biText(lang, `${data.overdue} overdue invoices`, `${data.overdue} hoá đơn quá hạn`)} />
              <Kpi label={biText(lang, 'Enrolment requests', 'Yêu cầu ghi danh')} value={String(p.enrollments.filter((e) => inPeriod(ms(e.createdAt))).length)} hint={biText(lang, `${p.enrollments.filter((e) => e.status === 'pending').length} waiting`, `${p.enrollments.filter((e) => e.status === 'pending').length} đang chờ`)} />
            </>
          )}
        </div>
      </PanelCard>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {showMoney && (
          <PanelCard padding="lg" className="space-y-2">
            <h3 className="font-bold text-ink">{biText(lang, 'Billed and collected, last 6 months (million ₫)', 'Đã xuất và đã thu, 6 tháng (triệu ₫)')}</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.moneyByMonth} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => `${Number(v).toFixed(1)} tr ₫`} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="billed" name={biText(lang, 'Billed', 'Đã xuất')} fill={COLORS.billed} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="collected" name={biText(lang, 'Collected', 'Đã thu')} fill={COLORS.collected} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </PanelCard>
        )}

        <PanelCard padding="lg" className="space-y-2">
          <h3 className="font-bold text-ink">{biText(lang, 'New students and demo bookings per month', 'Học viên mới và đăng ký học thử theo tháng')}</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.growth} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="students" name={biText(lang, 'New students', 'Học viên mới')} stroke={COLORS.collected} strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="demos" name={biText(lang, 'Demo bookings', 'Đăng ký học thử')} stroke={COLORS.line} strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </PanelCard>

        <PanelCard padding="lg" className="space-y-3">
          <h3 className="font-bold text-ink">{biText(lang, 'From demo booking to enrolment', 'Từ đăng ký học thử đến ghi danh')}</h3>
          {data.funnel[0]?.n ? (
            <ul className="space-y-2">
              {data.funnel.map((f) => (
                <li key={f.st} className="flex items-center gap-3 text-sm">
                  <span className="w-32 shrink-0 text-ink/75">{biText(lang, funnelLabels[f.st][0], funnelLabels[f.st][1])}</span>
                  <span className="flex-1 h-6 rounded-md bg-ink/6 overflow-hidden">
                    <span className="block h-full rounded-md" style={{ width: `${(f.n / funnelMax) * 100}%`, backgroundColor: COLORS.line }} />
                  </span>
                  <span className="w-16 text-right font-mono-num font-semibold">
                    {f.n} <span className="text-ink/45 text-xs">{Math.round((f.n / funnelMax) * 100)}%</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink/60">{biText(lang, 'No demo bookings in this period yet.', 'Chưa có đăng ký học thử trong kỳ này.')}</p>
          )}
        </PanelCard>

        <PanelCard padding="lg" className="space-y-2">
          <h3 className="font-bold text-ink">{biText(lang, 'Average skill scores in reports', 'Điểm kỹ năng trung bình trong báo cáo')}</h3>
          {data.skills.length ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.skills} layout="vertical" margin={{ top: 4, right: 16, left: 24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E5E7EB" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="skill" tick={{ fontSize: 11 }} width={90} />
                  <Tooltip />
                  <Bar dataKey="avg" name={biText(lang, 'Average', 'Trung bình')} fill={COLORS.bar} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-ink/60">{biText(lang, 'No reports in this period yet.', 'Chưa có báo cáo trong kỳ này.')}</p>
          )}
        </PanelCard>

        <PanelCard padding="lg" className="space-y-3 xl:col-span-2">
          <h3 className="font-bold text-ink">{biText(lang, 'Teacher load (weekly teaching hours)', 'Khối lượng giảng dạy (giờ/tuần)')}</h3>
          {data.teacherLoad.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-ink/60 border-b border-ink/10">
                    <th className="py-2 pr-3 font-semibold">{biText(lang, 'Teacher', 'Giáo viên')}</th>
                    <th className="py-2 pr-3 font-semibold text-right">{biText(lang, 'Classes', 'Lớp')}</th>
                    <th className="py-2 pr-3 font-semibold text-right">{biText(lang, 'Hours / week', 'Giờ / tuần')}</th>
                    <th className="py-2 font-semibold w-1/2" />
                  </tr>
                </thead>
                <tbody>
                  {data.teacherLoad.map((t) => (
                    <tr key={t.name} className="border-b border-ink/6">
                      <td className="py-2 pr-3 font-semibold">{t.name}</td>
                      <td className="py-2 pr-3 text-right font-mono-num">{t.classes}</td>
                      <td className="py-2 pr-3 text-right font-mono-num">{t.hours}</td>
                      <td className="py-2">
                        <span className="block h-2.5 rounded-full bg-lagoon" style={{ width: `${Math.min(100, (t.hours / Math.max(1, data.teacherLoad[0].hours)) * 100)}%` }} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-ink/60">{biText(lang, 'No weekly sessions scheduled yet.', 'Chưa có buổi học hằng tuần.')}</p>
          )}
        </PanelCard>

        {branchRows.length > 1 && (
          <PanelCard padding="lg" className="space-y-3 xl:col-span-2">
            <h3 className="font-bold text-ink">{biText(lang, 'Branches side by side', 'So sánh các chi nhánh')}</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-ink/60 border-b border-ink/10">
                    <th className="py-2 pr-3 font-semibold">{biText(lang, 'Branch', 'Chi nhánh')}</th>
                    <th className="py-2 pr-3 font-semibold text-right">{biText(lang, 'Active students', 'Học viên')}</th>
                    <th className="py-2 pr-3 font-semibold text-right">{biText(lang, 'Classes', 'Lớp')}</th>
                    <th className="py-2 pr-3 font-semibold text-right">{biText(lang, 'Demo bookings', 'Học thử')}</th>
                    {showMoney && <th className="py-2 pr-3 font-semibold text-right">{biText(lang, 'Collected', 'Đã thu')}</th>}
                    {showMoney && <th className="py-2 font-semibold text-right">{biText(lang, 'To collect', 'Còn phải thu')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {branchRows.map((r) => (
                    <tr key={r.b.id} className="border-b border-ink/6">
                      <td className="py-2 pr-3 font-semibold">{r.b.name}</td>
                      <td className="py-2 pr-3 text-right font-mono-num">{r.students}</td>
                      <td className="py-2 pr-3 text-right font-mono-num">{r.classes}</td>
                      <td className="py-2 pr-3 text-right font-mono-num">{r.demos}</td>
                      {showMoney && <td className="py-2 pr-3 text-right font-mono-num">{formatVnd(r.collected)}</td>}
                      {showMoney && <td className="py-2 text-right font-mono-num">{formatVnd(r.outstanding)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </PanelCard>
        )}
      </div>
    </div>
  );
};
