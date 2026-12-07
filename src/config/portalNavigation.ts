import type { LangCode } from '../types';
import { biText } from '../i18n';

export type AdminTab =
  | 'classes'
  | 'overview'
  | 'reports'
  | 'users'
  | 'crm'
  | 'programs'
  | 'finance'
  | 'gemini_notes'
  | 'certificates'
  | 'demo'
  | 'teacher_reviews'
  | 'messages'
  | 'analytics'
  | 'files'
  | 'operations';

export type TeacherTab = 'schedule' | 'assess' | 'classes' | 'curriculum' | 'profile';

export type ParentTab =
  | 'dashboard'
  | 'calendar'
  | 'resources'
  | 'certificates'
  | 'activities'
  | 'enroll'
  | 'billing';

export type StudentTab =
  | 'studio'
  | 'speaking'
  | 'vocabulary'
  | 'reading'
  | 'vibe'
  | 'mindmap'
  | 'notes'
  | 'calendar'
  | 'resources'
  | 'reports'
  | 'certificates';

export type PortalKey = 'admin' | 'teacher' | 'parent' | 'student';

export interface PortalAccentTheme {
  key: PortalKey;
  primaryHex: string;
  hoverHex: string;
  tintHex: string;
  activeTabClass: string;
  primaryBtnClass: string;
  subtleBadgeClass: string;
  ringClass: string;
  accentTextClass: string;
}

export const PORTAL_ACCENTS: Record<PortalKey, PortalAccentTheme> = {
  student: {
    key: 'student',
    primaryHex: '#FF6B00',
    hoverHex: '#E05A00',
    tintHex: '#FFF5EE',
    activeTabClass: 'bg-lantern text-white',
    primaryBtnClass: 'bg-lantern hover:bg-lantern-deep text-white',
    subtleBadgeClass: 'bg-[#FFF5EE] text-[#C2410C] border border-lantern/25',
    ringClass: 'focus:border-lantern focus:ring-lantern/20',
    accentTextClass: 'text-lantern',
  },
  parent: {
    key: 'parent',
    primaryHex: '#1A2462',
    hoverHex: '#2B3A8F',
    tintHex: '#EAF0FB',
    activeTabClass: 'bg-ink text-white',
    primaryBtnClass: 'bg-ink hover:bg-ink-soft text-white',
    subtleBadgeClass: 'bg-mist text-ink-soft border border-ink-soft/25',
    ringClass: 'focus:border-ink-soft focus:ring-ink-soft/20',
    accentTextClass: 'text-ink-soft',
  },
  teacher: {
    key: 'teacher',
    primaryHex: '#2B3A8F',
    hoverHex: '#1A2462',
    tintHex: '#EAF0FB',
    activeTabClass: 'bg-ink-soft text-white',
    primaryBtnClass: 'bg-ink-soft hover:bg-ink text-white',
    subtleBadgeClass: 'bg-mist text-ink-soft border border-ink-soft/25',
    ringClass: 'focus:border-ink-soft focus:ring-ink-soft/20',
    accentTextClass: 'text-ink-soft',
  },
  admin: {
    key: 'admin',
    primaryHex: '#1A2462',
    hoverHex: '#2B3A8F',
    tintHex: '#EAF0FB',
    activeTabClass: 'bg-ink text-white',
    primaryBtnClass: 'bg-ink hover:bg-ink-soft text-white',
    subtleBadgeClass: 'bg-mist text-ink border border-ink/25',
    ringClass: 'focus:border-ink focus:ring-ink/20',
    accentTextClass: 'text-ink',
  },
};

export interface NavTabItem<T extends string = string> {
  id: T;
  label: string;
  group?: 'primary' | 'more';
}

export function getAdminNavTabs(lang: LangCode): NavTabItem<AdminTab>[] {
  return [
    { id: 'classes', label: biText(lang, 'Classes & Schedule', 'Lớp & Lịch Học') },
    { id: 'overview', label: biText(lang, 'Overview', 'Tổng quan') },
    { id: 'reports', label: biText(lang, 'Reports', 'Báo cáo') },
    { id: 'users', label: biText(lang, 'Users & Roster', 'Học viên & NS') },
    { id: 'crm', label: biText(lang, 'CRM', 'CRM Khách hàng') },
    { id: 'programs', label: biText(lang, 'Programs', 'Chương trình') },
    { id: 'finance', label: biText(lang, 'Accounts & Banking', 'Tài chính') },
    { id: 'gemini_notes', label: biText(lang, 'Resource Library', 'Thư viện Học liệu') },
    { id: 'certificates', label: biText(lang, 'Certificates', 'Cấp Chứng nhận') },
    { id: 'operations', label: biText(lang, 'Operations', 'Vận hành') },
  ];
}

export function getTeacherNavTabs(lang: LangCode): NavTabItem<TeacherTab>[] {
  return [
    { id: 'schedule', label: biText(lang, 'Schedule', 'Lịch Dạy') },
    { id: 'assess', label: biText(lang, 'Assessments', 'Đánh giá CEFR') },
    { id: 'classes', label: biText(lang, 'Classes', 'Lớp & Học viên') },
    { id: 'curriculum', label: biText(lang, 'Library', 'Học liệu') },
    { id: 'profile', label: biText(lang, 'Profile & Pay', 'Hồ sơ & Lương') },
  ];
}

export function getParentNavTabs(lang: LangCode): NavTabItem<ParentTab>[] {
  return [
    { id: 'dashboard', label: biText(lang, 'Overview', 'Tổng quan') },
    { id: 'calendar', label: biText(lang, 'Schedule', 'Lịch Học') },
    { id: 'resources', label: biText(lang, 'Library', 'Học liệu') },
    { id: 'certificates', label: biText(lang, 'Certificates', 'Chứng nhận') },
    { id: 'enroll', label: biText(lang, 'Programs', 'Ghi danh') },
    { id: 'billing', label: biText(lang, 'Billing', 'Học phí') },
  ];
}

export function getStudentNavTabs(lang: LangCode): NavTabItem<StudentTab>[] {
  return [
    { id: 'studio', label: biText(lang, 'Animation Studio', 'Xưởng Hoạt Hình') },
    { id: 'speaking', label: biText(lang, 'Speaking Lab', 'Phòng Luyện Nói') },
    { id: 'vocabulary', label: biText(lang, 'Vocabulary', 'Từ vựng') },
    { id: 'reading', label: biText(lang, 'Reading', 'Đọc hiểu') },
    { id: 'vibe', label: biText(lang, 'Vibe Coding', 'Lập Trình Vibe') },
    { id: 'mindmap', label: biText(lang, 'Mind Map', 'Sơ đồ Tư duy') },
    { id: 'notes', label: biText(lang, 'Study Notes', 'Sổ Tay') },
    { id: 'calendar', label: biText(lang, 'Schedule', 'Lịch Học') },
    { id: 'reports', label: biText(lang, 'Reports', 'Báo cáo') },
    { id: 'resources', label: biText(lang, 'Library', 'Học liệu'), group: 'more' },
    { id: 'certificates', label: biText(lang, 'Certificates', 'Chứng nhận'), group: 'more' },
  ];
}
