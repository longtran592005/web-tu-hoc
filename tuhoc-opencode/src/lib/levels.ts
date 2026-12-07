import { XP_LEVELS } from './constants';
import { levelOf } from './xp';
import type { LevelDefinition } from '@/types';

/**
 * **Đường cong cấp độ** (mốc 6, mục 1).
 *
 * Đọc từ `XP_LEVELS` (cấu hình) — thêm cấp mới chỉ cần sửa bảng ở `constants.ts`.
 * Mọi hàm ở đây là hàm thuần và có unit test biên (XP đúng ngưỡng, vượt cấp cao nhất).
 */

/** Mô tả đầy đủ một cấp: khoảng XP + tiến độ tới cấp kế */
export interface LevelProgress {
  level: number;
  minXp: number;
  /** `null` nghĩa là cấp cao nhất (không có trần) */
  maxXp: number | null;
  nameKey: string;
  icon: string;
  /** XP đã có trong cấp hiện tại */
  xpIntoLevel: number;
  /** Số XP còn lại để lên cấp kế (`0` ở cấp cao nhất) */
  xpForNextLevel: number;
  /** 0-100 */
  progressPercent: number;
}

/** Tìm định nghĩa cấp theo số cấp (không phụ thuộc XP) */
export function levelDefinition(level: number): LevelDefinition {
  const index = XP_LEVELS.findIndex((entry) => entry.level === level);
  const current = index >= 0 ? XP_LEVELS[index] : XP_LEVELS[0];
  const next = index >= 0 ? XP_LEVELS[index + 1] : undefined;
  return {
    level: current!.level,
    minXp: current!.minXp,
    maxXp: next ? next.minXp : Number.POSITIVE_INFINITY,
    icon: current!.icon,
    colorHex: '#2563eb',
    name: current!.nameKey,
    perks: [],
  };
}

/** Định nghĩa cấp đang đứng của một tổng XP */
export function levelForXp(xp: number): LevelDefinition {
  const level = levelOf(xp);
  return levelDefinition(level);
}

/** Mô tả tiến độ của một tổng XP (kèm khoảng cấp) */
export function levelProgress(xp: number): LevelProgress {
  const safe = Math.max(0, xp);
  const level = levelOf(safe);
  const index = XP_LEVELS.findIndex((entry) => entry.level === level);
  const current = XP_LEVELS[index]!;
  const next = XP_LEVELS[index + 1];
  const maxXp = next ? next.minXp : null;
  const span = maxXp === null ? 0 : Math.max(1, maxXp - current.minXp);
  const intoLevel = maxXp === null ? 0 : Math.min(safe - current.minXp, span);
  const xpForNextLevel = maxXp === null ? 0 : Math.max(0, maxXp - safe);
  const progressPercent = maxXp === null ? 100 : Math.round((intoLevel / span) * 100);

  return {
    level: current.level,
    minXp: current.minXp,
    maxXp,
    nameKey: current.nameKey,
    icon: current.icon,
    xpIntoLevel: intoLevel,
    xpForNextLevel,
    progressPercent,
  };
}

/** Số XP còn lại để lên cấp kế (`0` nếu đã ở cấp cao nhất) */
export function xpToNextLevel(xp: number): number {
  return levelProgress(xp).xpForNextLevel;
}

/** Cấp kế tiếp (`null` nếu đã ở cấp cao nhất) */
export function nextLevelDefinition(xp: number): LevelDefinition | null {
  const index = XP_LEVELS.findIndex((entry) => entry.level === levelOf(Math.max(0, xp)));
  const next = XP_LEVELS[index + 1];
  return next ? levelDefinition(next.level) : null;
}

/** XP tối thiểu để đạt một cấp (hữu ích cho hiển thị "cần thêm X XP") */
export function xpRequiredForLevel(level: number): number {
  return XP_LEVELS.find((entry) => entry.level === level)?.minXp ?? 0;
}

/** Toàn bộ đường cong cấp độ (dùng cho trang Thành tựu) */
export function levelCurve(): LevelDefinition[] {
  return XP_LEVELS.map((entry) => levelDefinition(entry.level));
}
