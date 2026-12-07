import { create } from 'zustand';
import { DEFAULT_APP_SETTINGS, STORAGE_KEYS } from '@/lib/constants';
import { storage } from '@/lib/storage';
import type { AppSettings } from '@/types';

/**
 * Cài đặt giao diện & học tập của người dùng, lưu vào localStorage.
 * Không chứa dữ liệu nhạy cảm.
 */
interface SettingsState {
  settings: AppSettings;
  /** true sau khi đã đọc xong localStorage (tránh nhấp nháy giao diện) */
  hydrated: boolean;
  hydrate: () => void;
  update: (patch: Partial<AppSettings>) => void;
  updateStudy: (patch: Partial<AppSettings['study']>) => void;
  updateAi: (patch: Partial<AppSettings['ai']>) => void;
  updatePomodoro: (patch: Partial<AppSettings['pomodoro']>) => void;
  reset: () => void;
}

function mergeSettings(stored: Partial<AppSettings> | null): AppSettings {
  if (!stored) return DEFAULT_APP_SETTINGS;
  return {
    ...DEFAULT_APP_SETTINGS,
    ...stored,
    pomodoro: { ...DEFAULT_APP_SETTINGS.pomodoro, ...stored.pomodoro },
    study: { ...DEFAULT_APP_SETTINGS.study, ...stored.study },
    ai: { ...DEFAULT_APP_SETTINGS.ai, ...stored.ai },
  };
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_APP_SETTINGS,
  hydrated: false,

  hydrate: () => {
    if (get().hydrated) return;
    const stored = storage.get<Partial<AppSettings> | null>(STORAGE_KEYS.settings, null);
    set({ settings: mergeSettings(stored), hydrated: true });
  },

  update: (patch) => {
    const next = { ...get().settings, ...patch };
    storage.set(STORAGE_KEYS.settings, next);
    set({ settings: next });
  },

  updateStudy: (patch) => {
    const next = { ...get().settings, study: { ...get().settings.study, ...patch } };
    storage.set(STORAGE_KEYS.settings, next);
    set({ settings: next });
  },

  updateAi: (patch) => {
    const next = { ...get().settings, ai: { ...get().settings.ai, ...patch } };
    storage.set(STORAGE_KEYS.settings, next);
    set({ settings: next });
  },

  updatePomodoro: (patch) => {
    const next = { ...get().settings, pomodoro: { ...get().settings.pomodoro, ...patch } };
    storage.set(STORAGE_KEYS.settings, next);
    set({ settings: next });
  },

  reset: () => {
    storage.set(STORAGE_KEYS.settings, DEFAULT_APP_SETTINGS);
    set({ settings: DEFAULT_APP_SETTINGS });
  },
}));
