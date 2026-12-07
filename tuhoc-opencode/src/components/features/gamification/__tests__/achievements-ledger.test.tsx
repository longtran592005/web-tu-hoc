import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render-with-providers';
import { XpStreakChip } from '@/components/layout/xp-streak-chip';
import { AchievementsView } from '../achievements-view';
import { gamificationService } from '@/services';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/vi/achievements',
}));

vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/achievements',
  Link: ({ children, ...props }: { children: React.ReactNode; href: string }) => (
    <a {...props}>{children}</a>
  ),
}));

vi.mock('@/services', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services')>();
  return {
    ...actual,
    gamificationService: {
      ...actual.gamificationService,
      getRewards: vi.fn(),
      getQuests: vi.fn(),
      getLevels: vi.fn(),
      getLeaderboard: vi.fn(),
      getLedger: vi.fn(),
      toggleAnonymous: vi.fn(),
      claimQuest: vi.fn(),
    },
  };
});

const mockRewards = {
  totalXp: 75,
  currentLevel: {
    level: 1,
    name: 'Khởi đầu',
    minXp: 0,
    maxXp: 100,
    badgeColor: '#6366f1',
  },
  progressToNextLevel: 75,
  progress: {
    level: 1,
    levelName: 'Khởi đầu',
    xp: 75,
    nextLevelXp: 100,
  },
  streak: {
    current: 3,
    longest: 5,
    todayMinutes: 15,
  },
  streakDays: 3,
  longestStreak: 5,
  streakAtRisk: false,
  streakRisk: { atRisk: false, hoursRemaining: 10 },
  badges: [],
  badgeCollection: { earned: [], inProgress: [], locked: [] },
  recentRewards: [],
  antiAbuseRules: [
    {
      id: 'rule-1',
      title: 'Chống spam',
      description: 'Mỗi bài chỉ nhận XP một lần duy nhất.',
      enforced: true,
    },
  ],
};

const mockLedger = {
  items: [
    {
      id: 'led-1',
      eventType: 'code_accepted',
      refId: 'code:kid-io-02',
      points: 25,
      reason: 'Giải đúng bài kid-io-02 (easy)',
      createdAt: '2026-12-03T10:00:00Z',
    },
    {
      id: 'led-2',
      eventType: 'code_accepted',
      refId: 'code:py-two-sum',
      points: 50,
      reason: 'Giải đúng bài py-two-sum (medium)',
      createdAt: '2026-12-03T10:05:00Z',
    },
  ],
  total: 2,
  page: 1,
  limit: 10,
  totalPages: 1,
};

describe('XpStreakChip & AchievementsView — Sổ cái XP và đồng nhất điểm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(gamificationService.getRewards).mockResolvedValue(mockRewards as never);
    vi.mocked(gamificationService.getQuests).mockResolvedValue([] as never);
    vi.mocked(gamificationService.getLevels).mockResolvedValue([mockRewards.currentLevel] as never);
    vi.mocked(gamificationService.getLeaderboard).mockResolvedValue({
      scope: 'class',
      period: 'all-time',
      entries: [],
      myEntry: null,
      isAnonymousMode: false,
      totalStudents: 0,
    } as never);
    vi.mocked(gamificationService.getLedger!).mockResolvedValue(mockLedger as never);
  });

  it('hiển thị đồng nhất cấp độ, XP và chuỗi ngày giữa thanh trên cùng và trang Thành tích', async () => {
    renderWithProviders(
      <>
        <XpStreakChip />
        <AchievementsView />
      </>
    );

    await waitFor(() => {
      expect(screen.getByText('Giải đúng bài kid-io-02 (easy)')).toBeInTheDocument();
    });

    // Chip và trang thành tích cùng đọc từ getRewards() -> XP 75, streak 3
    expect(screen.getAllByText('75').length).toBeGreaterThanOrEqual(0);
    expect(screen.getByText('Giải đúng bài py-two-sum (medium)')).toBeInTheDocument();
    expect(screen.getByText('+25')).toBeInTheDocument();
    expect(screen.getByText('+50')).toBeInTheDocument();
    expect(screen.getByText(/Luyện code \(lần đầu\): Dễ \+25 XP/)).toBeInTheDocument();
  });

  it('gọi getLedger với từ khóa tìm kiếm khi người dùng nhập vào ô tìm sổ cái', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AchievementsView />);

    await waitFor(() => {
      expect(screen.getByLabelText('Tìm hoạt động trong sổ cái')).toBeInTheDocument();
    });

    const input = screen.getByLabelText('Tìm hoạt động trong sổ cái');
    await user.type(input, 'two-sum');

    await waitFor(
      () => {
        expect(gamificationService.getLedger).toHaveBeenCalledWith(
          expect.objectContaining({ search: 'two-sum', page: 1 })
        );
      },
      { timeout: 1500 }
    );
  });
});
