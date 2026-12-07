import type { LangCode } from '../types';
import { biText } from '../i18n';
import type { StudentTab } from './portalNavigation';

/** Learning tools an admin can switch on or off for each student. */
export type StudentModuleId = 'studio' | 'speaking' | 'vocabulary' | 'reading' | 'vibe' | 'mindmap' | 'notes';

export interface StudentModuleInfo {
  id: StudentModuleId;
  emoji: string;
  labelEn: string;
  labelVi: string;
  hintEn: string;
  hintVi: string;
}

export const STUDENT_MODULES: StudentModuleInfo[] = [
  { id: 'studio', emoji: '🎬', labelEn: 'Animation Studio', labelVi: 'Xưởng Hoạt Hình', hintEn: 'Make animated stories', hintVi: 'Làm phim hoạt hình' },
  { id: 'speaking', emoji: '🎤', labelEn: 'Speaking Lab', labelVi: 'Phòng Luyện Nói', hintEn: 'Speak and get feedback', hintVi: 'Luyện nói, nhận góp ý' },
  { id: 'vocabulary', emoji: '🌱', labelEn: 'Vocabulary', labelVi: 'Từ vựng', hintEn: 'Flashcards and match game', hintVi: 'Thẻ từ và trò ghép từ' },
  { id: 'reading', emoji: '📖', labelEn: 'Reading', labelVi: 'Đọc hiểu', hintEn: 'Short stories and questions', hintVi: 'Truyện ngắn và câu hỏi' },
  { id: 'vibe', emoji: '💻', labelEn: 'Vibe Coding', labelVi: 'Lập Trình Vibe', hintEn: 'Build little apps with AI', hintVi: 'Tạo ứng dụng nhỏ với AI' },
  { id: 'mindmap', emoji: '🧠', labelEn: 'Mind Map', labelVi: 'Sơ đồ Tư duy', hintEn: 'Organise ideas visually', hintVi: 'Sắp xếp ý tưởng bằng hình' },
  { id: 'notes', emoji: '📝', labelEn: 'Study Notes', labelVi: 'Sổ Tay', hintEn: 'Personal study notebook', hintVi: 'Sổ ghi chép cá nhân' },
];

export const ALL_STUDENT_MODULE_IDS: StudentModuleId[] = STUDENT_MODULES.map((m) => m.id);

/** No saved choice means every tool is on, so existing students keep what they had. */
export function resolveStudentModules(saved: readonly string[] | undefined | null): StudentModuleId[] {
  if (!Array.isArray(saved)) return ALL_STUDENT_MODULE_IDS;
  return ALL_STUDENT_MODULE_IDS.filter((id) => saved.includes(id));
}

export function isStudentModuleTab(tab: StudentTab): tab is StudentModuleId {
  return (ALL_STUDENT_MODULE_IDS as string[]).includes(tab);
}

export function moduleLabel(m: StudentModuleInfo, lang: LangCode): string {
  return biText(lang, m.labelEn, m.labelVi);
}
