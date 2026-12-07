import { STORAGE_KEYS } from './constants';
import { sessionStore } from './storage';
import type { LectureNoteLanguage } from '@/types';

/**
 * Cầu nối giữa nội dung bài giảng và trình luyện code (Monaco).
 *
 * Mốc 2 chưa có trang `/code`, nên code được lưu tạm vào `sessionStorage` để
 * trình luyện code (mốc 5) đọc lại nguyên trạng khi được mở.
 */

export interface CodeDraft {
  code: string;
  language: LectureNoteLanguage;
  fileName?: string;
  sourceDocumentId?: string;
  sourceDocumentTitle?: string;
  createdAt: string;
}

const DRAFT_KEY = `${STORAGE_KEYS.lectureNoteDraft}:code`;

export function saveCodeDraft(draft: Omit<CodeDraft, 'createdAt'>): CodeDraft {
  const payload: CodeDraft = { ...draft, createdAt: new Date().toISOString() };
  sessionStore.set(DRAFT_KEY, payload);
  return payload;
}

export function readCodeDraft(): CodeDraft | null {
  return sessionStore.get<CodeDraft | null>(DRAFT_KEY, null);
}

export function clearCodeDraft(): void {
  sessionStore.remove(DRAFT_KEY);
}
