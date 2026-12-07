'use client';

import { create } from 'zustand';
import { STORAGE_KEYS } from '@/lib/constants';
import { sessionStore, storage } from '@/lib/storage';
import type { AdvisorContext, AiChatMode, AiScopeConfig, ID } from '@/types';

/**
 * Trạng thái giao diện của AI cố vấn (mốc 3).
 *
 * - Chỉ lưu thứ thuộc về "ý người dùng": hội thoại đang mở, chế độ, phạm vi,
 *   bản nháp đang gõ và tiện ích đang mở hay thu gọn.
 * - Không lưu token hay dữ liệu nhạy cảm.
 * - Widget nổi dùng chung trạng thái này để "nhớ hội thoại đang dùng" giữa các trang.
 */

export interface AdvisorPrefs {
  conversationId?: ID;
  mode: AiChatMode;
  scope: AiScopeConfig;
  widgetOpen: boolean;
  expanded: boolean;
  draft: string;
}

export const DEFAULT_ADVISOR_PREFS: AdvisorPrefs = {
  mode: 'rag',
  scope: { scope: 'all', semanticEnabled: true },
  widgetOpen: false,
  expanded: false,
  draft: '',
};

export const ADVISOR_DEFAULT_SCOPE: AiScopeConfig = { scope: 'all', semanticEnabled: true };

interface AdvisorState extends AdvisorPrefs {
  hydrated: boolean;
  /** Ngữ cảnh trang hiện tại do trình xem PDF/video đẩy vào */
  pageContext: AdvisorContext | null;
  hydrate: () => void;
  setConversation: (conversationId?: ID) => void;
  setMode: (mode: AiChatMode) => void;
  setScope: (scope: AiScopeConfig) => void;
  setDraft: (draft: string) => void;
  setWidgetOpen: (open: boolean) => void;
  setExpanded: (expanded: boolean) => void;
  setPageContext: (context: AdvisorContext | null) => void;
  reset: () => void;
}

function persistPrefs(state: Omit<AdvisorPrefs, 'draft'>): void {
  storage.set<Omit<AdvisorPrefs, 'draft'>>(STORAGE_KEYS.advisorPrefs, {
    conversationId: state.conversationId,
    mode: state.mode,
    scope: state.scope,
    widgetOpen: state.widgetOpen,
    expanded: state.expanded,
  });
}

export const useAdvisorStore = create<AdvisorState>((set, get) => ({
  ...DEFAULT_ADVISOR_PREFS,
  hydrated: false,
  pageContext: null,

  hydrate: () => {
    if (get().hydrated) return;
    const stored = storage.get<Partial<AdvisorPrefs> | null>(STORAGE_KEYS.advisorPrefs, null);
    set({
      ...DEFAULT_ADVISOR_PREFS,
      ...(stored ?? {}),
      draft: sessionStore.get<string>(STORAGE_KEYS.aiDraft, ''),
      scope: { ...DEFAULT_ADVISOR_PREFS.scope, ...(stored?.scope ?? {}) },
      hydrated: true,
    });
  },

  setConversation: (conversationId) => {
    set({ conversationId });
    persistPrefs(get());
  },

  setMode: (mode) => {
    set({ mode });
    persistPrefs(get());
  },

  setScope: (scope) => {
    set({ scope });
    persistPrefs(get());
  },

  setDraft: (draft) => {
    set({ draft });
    sessionStore.set(STORAGE_KEYS.aiDraft, draft);
  },

  setWidgetOpen: (widgetOpen) => {
    set({ widgetOpen });
    persistPrefs(get());
  },

  setExpanded: (expanded) => {
    set({ expanded, widgetOpen: true });
    persistPrefs(get());
  },

  setPageContext: (pageContext) => set({ pageContext }),

  reset: () => {
    set({ ...DEFAULT_ADVISOR_PREFS, pageContext: null, hydrated: true });
    storage.remove(STORAGE_KEYS.advisorPrefs);
    sessionStore.remove(STORAGE_KEYS.aiDraft);
  },
}));
