import { STORAGE_KEYS } from './constants';
import { storage } from './storage';

/**
 * Khoá phiên học giữa các tab (chống ghi trùng thời gian học).
 *
 * Cơ chế: tab đang học ghi { tabId, updatedAt } vào localStorage và làm mới
 * mỗi vài giây. Tab khác đọc thấy khoá còn "tươi" thì tự chuyển sang trạng thái
 * `blocked`. Khoá hết hạn sau LOCK_TTL_MS để tránh kẹt khi tab bị đóng đột ngột.
 */

interface LockPayload {
  tabId: string;
  updatedAt: number;
  resourceTitle?: string;
}

export const LOCK_TTL_MS = 8_000;

export function readStudyLock(): LockPayload | null {
  return storage.get<LockPayload | null>(STORAGE_KEYS.studyLock, null);
}

/** Khoá còn hiệu lực (đang được tab khác giữ) */
export function isLockHeldByOther(tabId: string): boolean {
  const lock = readStudyLock();
  if (!lock) return false;
  if (Date.now() - lock.updatedAt > LOCK_TTL_MS) return false;
  return lock.tabId !== tabId;
}

/** Xin khoá (ghi đè nếu khoá đã hết hạn hoặc do chính tab này giữ) */
export function acquireStudyLock(tabId: string, resourceTitle?: string): boolean {
  if (isLockHeldByOther(tabId)) return false;
  storage.set(STORAGE_KEYS.studyLock, { tabId, updatedAt: Date.now(), resourceTitle } satisfies LockPayload);
  return true;
}

/** Làm mới khoá (giữ quyền ghi nhận) */
export function refreshStudyLock(tabId: string, resourceTitle?: string): void {
  const lock = readStudyLock();
  if (lock && lock.tabId !== tabId && Date.now() - lock.updatedAt <= LOCK_TTL_MS) return;
  storage.set(STORAGE_KEYS.studyLock, { tabId, updatedAt: Date.now(), resourceTitle } satisfies LockPayload);
}

/** Nhả khoá khi kết thúc phiên học */
export function releaseStudyLock(tabId: string): void {
  const lock = readStudyLock();
  if (lock?.tabId === tabId) storage.remove(STORAGE_KEYS.studyLock);
}

/** Tạo id ổn định cho tab hiện tại */
export function createTabId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return `tab_${crypto.randomUUID()}`;
  return `tab_${Math.random().toString(36).slice(2)}`;
}

export type { LockPayload };
