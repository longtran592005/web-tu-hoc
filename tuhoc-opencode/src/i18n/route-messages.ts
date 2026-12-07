import type { AbstractIntlMessages } from 'next-intl';
import { routing } from './routing';

/**
 * Tách messages theo tuyến thay vì gửi toàn bộ vi.json/en.json (~178–210 kB thô)
 * xuống client ở mọi trang.
 *
 * - `CORE_NAMESPACES`: những namespace mà khung ứng dụng (sidebar, topbar, tìm
 *   kiếm, session, widget học tập) thực sự dùng trên mọi trang.
 * - `ROUTE_NAMESPACES`: namespace riêng của từng nhóm tuyến.
 * - Tuyến không có trong bảng (ví dụ trang mới thêm) nhận toàn bộ messages để
 *   không bao giờ mất bản dịch; đây là fallback an toàn, không phải đường tối ưu.
 */
export const CORE_NAMESPACES = [
  'common',
  'nav',
  'roles',
  'auth',
  'errors',
  'command',
  'topbar',
  'notifications',
  'study',
  'pomodoro',
  'ai',
  'dashboard',
  'theme',
  'offline',
  'pwa',
  'fontScale',
  'library',
  'simulatedData',
  'bookmarks',
  'searchPage',
  // Nút mở widget AI nổi nằm trong app shell trên mọi trang.
  'advisor',
  // Dùng ở form đăng ký/đăng nhập và các biểu mẫu trong app shell.
  'school',
  'validation',
] as const;

export const ROUTE_NAMESPACES: Record<string, readonly string[]> = {
  dashboard: ['dashboard', 'code', 'gamification'],
  library: ['library', 'documents', 'addDocument', 'notes', 'video', 'bookmarks'],
  video: ['video', 'documents', 'notes', 'lectureNotes', 'advisor', 'ai', 'bookmarks'],
  code: ['code', 'ai', 'gamification', 'forbidden'],
  advisor: ['advisor', 'ai', 'documents', 'notes'],
  documents: ['documents', 'notes', 'lectureNotes', 'advisor', 'bookmarks'],
  essays: ['essays', 'teacher', 'library', 'forbidden'],
  // CodeBlock dùng namespace lectureNotes.code trên thẻ/quiz có đoạn mã.
  quiz: ['quiz', 'gamification', 'study', 'lectureNotes'],
  flashcards: ['flashcards', 'gamification', 'study', 'lectureNotes'],
  'knowledge-graph': ['knowledgeGraph', 'library'],
  settings: ['settings', 'theme', 'fontScale', 'profile'],
  'tools': ['study', 'pomodoro', 'gamification'],
  profile: ['profile', 'settings'],
  career: ['career', 'roadmap', 'library'],
  roadmap: ['roadmap', 'career'],
  forum: ['forum', 'contributions', 'library'],
  groups: ['groups', 'contributions', 'library'],
  'study-groups': ['groups', 'contributions'],
  stats: ['stats', 'dashboard'],
  bookmarks: ['bookmarks', 'video', 'documents', 'notes'],
  calendar: ['calendar', 'study'],
  notes: ['notes', 'lectureNotes'],
  contributions: ['contributions', 'forum'],
  placement: ['placement', 'quiz'],
  achievements: ['gamification'],
  teacher: ['teacher', 'admin', 'sharedUi', 'ai', 'simulatedData', 'forbidden'],
  admin: ['admin', 'sharedUi', 'ai', 'simulatedData', 'teacher', 'forbidden'],
  login: ['auth'],
  register: ['auth'],
  'forgot-password': ['auth'],
};

export function routeKeyFromPathname(pathname: string | null | undefined): string {
  if (!pathname) return '';
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length > 0 && (routing.locales as readonly string[]).includes(segments[0])) {
    segments.shift();
  }
  return segments[0] ?? '';
}

export function messagesForPath(
  messages: AbstractIntlMessages,
  pathname: string | null | undefined,
): AbstractIntlMessages {
  const routeKey = routeKeyFromPathname(pathname);
  const routeNamespaces = ROUTE_NAMESPACES[routeKey];
  if (!routeNamespaces) return messages;

  const keep = new Set<string>([...CORE_NAMESPACES, ...routeNamespaces]);
  const filtered: AbstractIntlMessages = {};
  for (const key of Object.keys(messages)) {
    if (keep.has(key)) filtered[key] = messages[key];
  }
  return filtered;
}
