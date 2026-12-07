import { STORAGE_KEYS } from './constants';
import type { OfflineQueueItem } from '@/types';

/**
 * Bọc localStorage an toàn (không ném lỗi khi bị chặn/đầy).
 * Lưu ý bảo mật: KHÔNG bao giờ lưu token thật ở đây.
 * Ở chế độ mock, phiên demo được lưu trong sessionStorage và ghi rõ là không an toàn.
 */

/** Bộ nhớ tạm khi localStorage không khả dụng */
const memoryStore = new Map<string, string>();

function canUseStorage(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const probe = '__alh_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

export const storage = {
  get<T>(key: string, fallback: T): T {
    if (typeof window === 'undefined') return fallback;
    try {
      const raw = canUseStorage() ? window.localStorage.getItem(key) : (memoryStore.get(key) ?? null);
      if (!raw) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },

  set<T>(key: string, value: T): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = JSON.stringify(value);
      if (canUseStorage()) window.localStorage.setItem(key, raw);
      else memoryStore.set(key, raw);
    } catch {
      /* bỏ qua: chế độ riêng tư hoặc dung lượng đầy */
    }
  },

  remove(key: string): void {
    if (typeof window === 'undefined') return;
    try {
      if (canUseStorage()) window.localStorage.removeItem(key);
      memoryStore.delete(key);
    } catch {
      /* bỏ qua */
    }
  },
};

/** Lưu tạm trong sessionStorage (mất khi đóng tab) - dùng cho phiên mock */
export const sessionStore = {
  get<T>(key: string, fallback: T): T {
    if (typeof window === 'undefined') return fallback;
    try {
      const raw = window.sessionStorage.getItem(key) ?? memoryStore.get(key) ?? null;
      if (!raw) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },

  set<T>(key: string, value: T): void {
    if (typeof window === 'undefined') return;
    const raw = JSON.stringify(value);
    try {
      window.sessionStorage.setItem(key, raw);
    } catch {
      memoryStore.set(key, raw);
    }
  },

  remove(key: string): void {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      /* bỏ qua */
    }
    memoryStore.delete(key);
  },
};

/**
 * Hàng đợi gửi lại request khi mất mạng (dùng cho heartbeat học tập).
 */
export const offlineQueue = {
  all(): OfflineQueueItem[] {
    return storage.get<OfflineQueueItem[]>(STORAGE_KEYS.heartbeatQueue, []);
  },

  push(item: OfflineQueueItem): void {
    const items = offlineQueue.all();
    items.push(item);
    // Giữ tối đa 200 bản ghi để không tràn dung lượng
    storage.set(STORAGE_KEYS.heartbeatQueue, items.slice(-200));
  },

  replaceAll(items: OfflineQueueItem[]): void {
    storage.set(STORAGE_KEYS.heartbeatQueue, items.slice(-200));
  },

  clear(): void {
    storage.remove(STORAGE_KEYS.heartbeatQueue);
  },

  size(): number {
    return offlineQueue.all().length;
  },
};
