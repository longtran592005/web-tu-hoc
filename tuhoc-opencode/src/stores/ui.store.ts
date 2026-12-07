import { create } from 'zustand';

/**
 * Trạng thái giao diện tạm thời (không lưu bền).
 * Cài đặt bền (theme, ngôn ngữ…) nằm ở settings.store.
 */
interface UiState {
  /** Drawer điều hướng trên mobile */
  mobileNavOpen: boolean;
  /** Bảng tìm kiếm nhanh (Ctrl K) */
  commandOpen: boolean;
  /** Bộ lọc đang mở ở màn hình thư viện (dùng ở mốc 2) */
  filtersOpen: boolean;

  setMobileNavOpen: (open: boolean) => void;
  setCommandOpen: (open: boolean) => void;
  toggleCommand: () => void;
  setFiltersOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  mobileNavOpen: false,
  commandOpen: false,
  filtersOpen: false,

  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  setCommandOpen: (open) => set({ commandOpen: open }),
  toggleCommand: () => set({ commandOpen: !get().commandOpen }),
  setFiltersOpen: (open) => set({ filtersOpen: open }),
}));
