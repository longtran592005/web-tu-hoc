import { describe, expect, it } from 'vitest';
import { XP_LEVELS } from '@/lib/constants';
import { levelCurve, levelForXp, levelProgress, nextLevelDefinition, xpRequiredForLevel, xpToNextLevel } from '@/lib/levels';

describe('levels · đường cong cấp độ', () => {
  it('xếp đúng cấp ở ranh giới (biên dưới thuộc cấp mới)', () => {
    expect(levelForXp(0).level).toBe(1);
    expect(levelForXp(XP_LEVELS[1]!.minXp - 1).level).toBe(1);
    expect(levelForXp(XP_LEVELS[1]!.minXp).level).toBe(2);
  });

  it('XP vượt cấp cao nhất vẫn ở cấp cao nhất', () => {
    expect(levelForXp(999_999).level).toBe(XP_LEVELS.at(-1)!.level);
  });

  it('tính tiến độ tới cấp kế đúng', () => {
    const progress = levelProgress(150);
    expect(progress.level).toBe(2);
    expect(progress.minXp).toBe(XP_LEVELS[1]!.minXp);
    expect(progress.maxXp).toBe(XP_LEVELS[2]!.minXp);
    expect(progress.xpIntoLevel).toBe(50);
    expect(progress.xpForNextLevel).toBe(100);
    expect(progress.progressPercent).toBe(33);
  });

  it('cấp cao nhất không có trần và xp còn lại bằng 0', () => {
    const progress = levelProgress(1_000_000);
    expect(progress.maxXp).toBeNull();
    expect(progress.xpForNextLevel).toBe(0);
    expect(progress.progressPercent).toBe(100);
    expect(nextLevelDefinition(1_000_000)).toBeNull();
  });

  it('XP cần để đạt một cấp và XP còn lại là nhất quán', () => {
    expect(xpRequiredForLevel(3)).toBe(XP_LEVELS[2]!.minXp);
    expect(xpToNextLevel(0)).toBe(XP_LEVELS[1]!.minXp);
  });

  it('trả về toàn bộ đường cong theo thứ tự cấp tăng dần', () => {
    const curve = levelCurve();
    expect(curve.length).toBe(XP_LEVELS.length);
    expect(curve[0]!.level).toBe(1);
    expect(curve.at(-1)!.level).toBe(XP_LEVELS.at(-1)!.level);
    expect(curve.every((entry, index) => index === 0 || entry.minXp > curve[index - 1]!.minXp)).toBe(true);
  });
});
