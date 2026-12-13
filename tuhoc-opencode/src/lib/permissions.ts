import type { UserRole } from '@/types';

/**
 * Ma trận phân quyền theo vai trò.
 * Mọi kiểm tra quyền ở UI đều đi qua `can()` / `canAny()`.
 */
export type Permission =
  /* Học tập */
  | 'study:track'
  | 'study:view-stats'
  | 'study:export-report'
  /* Thư viện */
  | 'library:view-school'
  | 'library:view-personal'
  | 'library:manage-personal'
  | 'library:manage-official'
  | 'library:author-lecture-notes'
  | 'library:share-to-community'
  | 'library:review-contribution'
  /* AI */
  | 'ai:chat'
  | 'ai:generate-content'
  | 'ai:answer-student-question'
  | 'ai:configure'
  | 'ai:view-cost'
  /* Luyện tập */
  | 'practice:flashcard'
  | 'practice:quiz'
  | 'practice:code'
  | 'practice:essay-submit'
  | 'practice:essay-grade'
  | 'practice:manage-question-bank'
  | 'practice:manage-code-problems'
  /* Cộng đồng */
  | 'community:post'
  | 'community:answer'
  | 'community:moderate'
  | 'community:manage-groups'
  /* Tiến độ & phần thưởng */
  | 'progress:view-gamification'
  | 'progress:view-roadmap'
  | 'progress:use-knowledge-graph'
  /* Khảo sát hệ thống (mốc 7a) */
  | 'survey:submit-sus'
  | 'survey:manage-sus'
  /* Giảng viên & quản trị */
  | 'teacher:view-class-dashboard'
  | 'teacher:view-risk-alerts'
  | 'teacher:message-student'
  | 'teacher:handle-inbox'
  | 'admin:manage-users'
  | 'admin:manage-courses'
  | 'admin:manage-planning'
  | 'admin:view-audit-log'
  | 'admin:manage-system';

const STUDENT_PERMISSIONS: Permission[] = [
  'study:track',
  'study:view-stats',
  'study:export-report',
  'library:view-school',
  'library:view-personal',
  'library:manage-personal',
  'library:share-to-community',
  'ai:chat',
  'ai:generate-content',
  'practice:flashcard',
  'practice:quiz',
  'practice:code',
  'practice:essay-submit',
  'community:post',
  'community:answer',
  'progress:view-gamification',
  'progress:view-roadmap',
  'progress:use-knowledge-graph',
  'survey:submit-sus',
];

const TEACHER_PERMISSIONS: Permission[] = [
  'study:view-stats',
  'study:export-report',
  'library:view-school',
  'library:manage-official',
  'library:author-lecture-notes',
  'library:review-contribution',
  'ai:chat',
  'ai:generate-content',
  'ai:answer-student-question',
  'ai:view-cost',
  'practice:manage-question-bank',
  'practice:manage-code-problems',
  'practice:essay-grade',
  'community:moderate',
  'teacher:view-class-dashboard',
  'teacher:view-risk-alerts',
  'teacher:message-student',
  'teacher:handle-inbox',
  'survey:submit-sus',
  'admin:view-audit-log',
];

const ADMIN_PERMISSIONS: Permission[] = [
  'study:view-stats',
  'study:export-report',
  'library:view-school',
  'library:manage-official',
  'library:author-lecture-notes',
  'library:review-contribution',
  'ai:configure',
  'ai:view-cost',
  'community:moderate',
  'admin:manage-users',
  'admin:manage-courses',
  'admin:manage-planning',
  'admin:view-audit-log',
  'admin:manage-system',
  'survey:manage-sus',
  'teacher:view-class-dashboard',
  'teacher:view-risk-alerts',
];

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  student: STUDENT_PERMISSIONS,
  teacher: TEACHER_PERMISSIONS,
  admin: ADMIN_PERMISSIONS,
};

export function can(role: UserRole | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function canAny(role: UserRole | undefined | null, permissions: Permission[]): boolean {
  return permissions.some((permission) => can(role, permission));
}

export function canAll(role: UserRole | undefined | null, permissions: Permission[]): boolean {
  return permissions.every((permission) => can(role, permission));
}

/** Trang mặc định sau khi đăng nhập theo vai trò */
export const ROLE_HOME_ROUTE: Record<UserRole, string> = {
  student: '/dashboard',
  teacher: '/teacher',
  admin: '/admin',
};

/** Nhãn vai trò hiển thị (khoá i18n) */
export const ROLE_LABEL_KEY: Record<UserRole, string> = {
  student: 'roles.student',
  teacher: 'roles.teacher',
  admin: 'roles.admin',
};

export const ROLE_BADGE_TONE: Record<UserRole, 'primary' | 'info' | 'warning'> = {
  student: 'primary',
  teacher: 'info',
  admin: 'warning',
};

/** Tiền tố route thuộc về từng vai trò (dùng cho route guard) */
export const ROLE_ROUTE_PREFIX: Record<UserRole, string[]> = {
  student: ['/dashboard', '/library', '/documents', '/video', '/bookmarks', '/advisor', '/practice', '/flashcards', '/quiz', '/placement', '/roadmap', '/mastery', '/knowledge-graph', '/career', '/code', '/essays', '/stats', '/achievements', '/forum', '/groups', '/notes', '/calendar', '/tools', '/notifications', '/settings', '/profile'],
  teacher: ['/teacher', '/library', '/documents', '/video', '/bookmarks', '/advisor', '/practice', '/code', '/essays', '/stats', '/notifications', '/settings', '/profile'],
  admin: ['/admin', '/library', '/documents', '/video', '/bookmarks', '/advisor', '/code', '/essays', '/stats', '/notifications', '/settings', '/profile'],
};
