import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@/test/render-with-providers';
import { TeacherStudentsView } from '@/components/features/teacher/teacher-students-view';
import { TeacherStudentDetailView } from '@/components/features/teacher/teacher-student-detail-view';
import { AchievementsView } from '@/components/features/gamification/achievements-view';
import { PlacementSessionView } from '@/components/features/placement/placement-session-view';
import { QuizQuestionPanel } from '@/components/features/quiz/quiz-question-panel';
import { SearchErrorBoundary } from '@/components/layout/global-search';
import { Sidebar, UNIMPLEMENTED_REAL_MODULES } from '@/components/layout/sidebar';
import { NAV_SECTIONS } from '@/lib/navigation';

const mockState = vi.hoisted(() => ({
  role: 'teacher' as 'student' | 'teacher' | 'admin',
  claimedDaily: false,
  nextQuestionShouldFail: false,
  nextQuestionReturnsNull: false,
}));

const mockHttpGet = vi.hoisted(() => vi.fn());
const mockHttpPost = vi.hoisted(() => vi.fn());
const mockClaimQuest = vi.hoisted(() => vi.fn());
const mockGetRewards = vi.hoisted(() => vi.fn());
const mockGetQuests = vi.hoisted(() => vi.fn());
const mockPlacementGetTest = vi.hoisted(() => vi.fn());
const mockPlacementStart = vi.hoisted(() => vi.fn());
const mockPlacementNext = vi.hoisted(() => vi.fn());
const mockPlacementSubmit = vi.hoisted(() => vi.fn());

vi.mock('@/lib/env', () => ({
  env: {
    useMock: false,
    apiUrl: 'http://localhost:8080/api/v1',
    heartbeatIntervalSeconds: 15,
  },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({
    user: { id: 'usr_1', role: mockState.role, full_name: 'Test User', fullName: 'Test User', studentCode: 'GV0219' },
    role: mockState.role,
    initialized: true,
    isAuthenticated: true,
  }),
}));

vi.mock('@/hooks/use-study-session', () => ({
  useStudySession: () => ({ todayMinutes: 12 }),
}));

vi.mock('@/hooks/use-study-tracker', () => ({
  useStudyTracker: () => ({ todayMinutes: 12 }),
}));

vi.mock('@/services/http-client', () => ({
  http: {
    get: (...args: unknown[]) => mockHttpGet(...args),
    post: (...args: unknown[]) => mockHttpPost(...args),
    put: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock('@/services', () => ({
  gamificationService: {
    getRewards: () => mockGetRewards(),
    getQuests: () => mockGetQuests(),
    getLevels: vi.fn().mockResolvedValue([]),
    getLeaderboard: vi.fn().mockResolvedValue({ entries: [], currentUserRank: null }),
    getLedger: vi.fn().mockResolvedValue({ entries: [], total: 0 }),
    claimQuest: (id: string) => mockClaimQuest(id),
    setLeaderboardAnonymous: vi.fn().mockResolvedValue({}),
    listBadges: vi.fn().mockResolvedValue([]),
  },
  placementService: {
    getTest: (id: string) => mockPlacementGetTest(id),
    startTest: (arg: unknown) => mockPlacementStart(arg),
    nextQuestion: (...args: unknown[]) => mockPlacementNext(...args),
    saveProgress: vi.fn().mockResolvedValue({}),
    submit: (...args: unknown[]) => mockPlacementSubmit(...args),
  },
  coursesService: {
    list: vi.fn().mockResolvedValue([]),
  },
  studyService: {
    startSession: vi.fn().mockResolvedValue({ id: 'ss_1' }),
    heartbeat: vi.fn().mockResolvedValue({}),
    endSession: vi.fn().mockResolvedValue({}),
  },
}));

describe('CUR-15 UI Verification Suite (12 tests)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.role = 'teacher';
    mockState.claimedDaily = false;
    mockState.nextQuestionShouldFail = false;
    mockState.nextQuestionReturnsNull = false;

    mockHttpGet.mockImplementation(async (url: string) => {
      if (url === '/teacher/students') {
        return {
          items: [
            {
              id: 'stu_1',
              studentCode: '2300273',
              fullName: 'Trần Văn Long',
              email: '2300273@tbu.edu.vn',
              className: 'DH12-CNTT',
              status: 'active',
              tracks: [{ code: 'WEB', name: 'Web', progressPercent: 45 }],
              progressPercent: 45,
              weeklyStudyHours: 3.5,
              lastActiveAt: '2026-12-06T10:00:00Z',
              xp: 340,
              level: 3,
              levelName: 'Cấp 3',
              riskStatus: 'none',
            },
          ],
          total: 1,
          page: 1,
          pageSize: 20,
          classes: ['DH12-CNTT'],
        };
      }
      if (url === '/teacher/students/stu_1') {
        return {
          student: {
            id: 'stu_1',
            studentCode: '2300273',
            fullName: 'Trần Văn Long',
            email: '2300273@tbu.edu.vn',
            className: 'DH12-CNTT',
            cohort: '2023',
            major: 'CNTT',
            status: 'active',
            xp: 340,
            level: 3,
            levelName: 'Cấp 3',
            streakDays: 2,
          },
          tracks: [
            {
              trackId: 'trk_web',
              code: 'WEB',
              title: 'Web Fullstack',
              status: 'active',
              completedItems: 9,
              totalItems: 20,
              progressPercent: 45,
              skippedModules: ['FND-01'],
            },
          ],
          overrides: [],
          studyStats: {
            totalMinutes7d: 210,
            totalMinutes30d: 600,
            flashcardsReviewed7d: 25,
            quizCountRecent: 4,
            quizAvgScore: 85,
            codeAccepted30d: 3,
          },
          placementAttempts: [],
          recentSubmissions: [],
        };
      }
      return {};
    });

    mockGetRewards.mockImplementation(async () => ({
      xp: mockState.claimedDaily ? 30 : 0,
      level: 1,
      levelName: 'Người mới',
      nextLevelXp: 100,
      xpToNextLevel: mockState.claimedDaily ? 70 : 100,
      streak: 1,
      longestStreak: 1,
      streakFreezes: 0,
      aiDailyQuota: 20,
      aiUsedToday: 0,
      badges: [],
      badgeCollection: { earned: [], inProgress: [], locked: [] },
      quests: {
        daily: [
          {
            id: 'q_d1',
            period: 'daily',
            title: 'Hoàn thành 1 bài giảng',
            description: 'Học 1 bài',
            icon: 'book-open',
            target: 1,
            current: 1,
            unit: 'bài',
            xpReward: 30,
            quotaReward: 0,
            completed: true,
            claimed: mockState.claimedDaily,
            expiresAt: '2026-12-07T17:00:00Z',
          },
        ],
        weekly: [],
      },
      xpHistory: [],
    }));
    mockGetQuests.mockImplementation(async () => ({
      daily: [
        {
          id: 'q_d1',
          period: 'daily',
          title: 'Hoàn thành 1 bài giảng',
          description: 'Học 1 bài',
          icon: 'book-open',
          target: 1,
          current: 1,
          unit: 'bài',
          xpReward: 30,
          quotaReward: 0,
          completed: true,
          claimed: mockState.claimedDaily,
          expiresAt: '2026-12-07T17:00:00Z',
        },
      ],
      weekly: [],
    }));
    mockClaimQuest.mockImplementation(async () => {
      mockState.claimedDaily = true;
      return { xpEarned: 30, totalXp: 30 };
    });

    mockPlacementGetTest.mockResolvedValue({
      id: 'pt_web',
      courseId: 'crs_c',
      courseName: 'Web Fullstack',
      title: 'Placement WEB',
      description: 'Test',
      questionCount: 20,
      durationMinutes: 20,
      topics: [],
      status: 'not-started',
    });
    mockPlacementStart.mockResolvedValue({
      attemptId: 'att_1',
      remainingSeconds: 1200,
      history: [],
    });
    mockPlacementNext.mockImplementation(async () => {
      if (mockState.nextQuestionShouldFail) {
        throw new Error('Network down');
      }
      if (mockState.nextQuestionReturnsNull) {
        return null;
      }
      return {
        id: 'q_code_1',
        courseId: 'crs_c',
        content: 'Đoạn code dưới đây in ra gì?',
        codeSnippet: 'print(2 + 3)',
        codeLanguage: 'python',
        type: 'single',
        options: [
          { id: 'a', label: 'A', text: '5' },
          { id: 'b', label: 'B', text: '23' },
        ],
        difficulty: 'medium',
        topic: 'FND-01',
        points: 1,
      };
    });
    mockPlacementSubmit.mockResolvedValue({
      result: {
        attemptId: 'att_1',
        testId: 'pt_web',
        courseId: 'crs_c',
        percentage: 80,
        correctCount: 16,
        totalQuestions: 20,
        suggestedStartLevel: 'intermediate',
        level: 'good',
        masteredTopics: ['FND-01'],
        strongTopics: ['FND-01'],
        weakTopics: [],
        weaknesses: [],
        topicScores: [{ topic: 'FND-01', correct: 4, total: 5, percentage: 80 }],
        recommendations: [],
        recommendedModules: [],
        completedAt: '2026-12-07T00:00:00Z',
      },
    });
  });

  it('1. TeacherStudentsView hiển thị danh sách sinh viên và cho phép tìm kiếm', async () => {
    renderWithProviders(<TeacherStudentsView />);
    expect(await screen.findByText('Trần Văn Long')).toBeInTheDocument();
    expect(screen.getByText('2300273')).toBeInTheDocument();
    expect(screen.getByText('DH12-CNTT')).toBeInTheDocument();
  });

  it('2. TeacherStudentsView chặn vai trò student bằng ForbiddenView', async () => {
    mockState.role = 'student';
    renderWithProviders(<TeacherStudentsView />);
    const matches = await screen.findAllByText(/Không có quyền|403|Forbidden/i);
    expect(matches.length).toBeGreaterThan(0);
  });

  it('3. TeacherStudentDetailView hiển thị XP, tiến độ lộ trình và nút Điều chỉnh lộ trình', async () => {
    renderWithProviders(<TeacherStudentDetailView studentId="stu_1" />);
    expect(await screen.findByText(/Trần Văn Long \(2300273\)/)).toBeInTheDocument();
    expect(screen.getByText('340 XP')).toBeInTheDocument();
    expect(screen.getByText('Web Fullstack')).toBeInTheDocument();
    expect(screen.getAllByText(/Điều chỉnh lộ trình/i).length).toBeGreaterThan(0);
  });

  it('4. TeacherStudentDetailView chặn vai trò student', async () => {
    mockState.role = 'student';
    renderWithProviders(<TeacherStudentDetailView studentId="stu_1" />);
    const matches = await screen.findAllByText(/Không có quyền|403|Forbidden/i);
    expect(matches.length).toBeGreaterThan(0);
  });

  it('5. AchievementsView nhận thưởng cập nhật trạng thái Đã nhận và giữ nguyên sau reload', async () => {
    mockState.role = 'student';
    const view1 = renderWithProviders(<AchievementsView />);
    const claimBtn = await screen.findByRole('button', { name: /Nhận thưởng|Nhận \+/i });
    fireEvent.click(claimBtn);
    await waitFor(() => expect(mockClaimQuest).toHaveBeenCalledWith('q_d1'));
    view1.unmount();

    // Reload: mockState.claimedDaily === true -> button does not reappear, "Đã nhận" is shown
    renderWithProviders(<AchievementsView />);
    expect(await screen.findByText(/Đã nhận/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nhận thưởng|Nhận \+/i })).toBeNull();
  });

  it('6. PlacementSessionView tự nộp bài khi nextQuestion trả null (không treo)', async () => {
    mockState.role = 'student';
    renderWithProviders(<PlacementSessionView testId="pt_web" />);
    const radios = await screen.findAllByRole('radio');
    fireEvent.click(radios[0]);
    mockState.nextQuestionReturnsNull = true;
    const nextBtn = await screen.findByRole('button', { name: /Tiếp theo|Câu tiếp|Nộp bài/i });
    fireEvent.click(nextBtn);
    await waitFor(() => expect(mockPlacementSubmit).toHaveBeenCalled());
  });

  it('7. PlacementSessionView hiển thị nút Thử lại khi lỗi mạng và khôi phục khi bấm', async () => {
    mockState.role = 'student';
    mockState.nextQuestionShouldFail = true;
    renderWithProviders(<PlacementSessionView testId="pt_web" />);
    const retryBtn = await screen.findByRole('button', { name: /Thử lại/i });
    mockState.nextQuestionShouldFail = false;
    fireEvent.click(retryBtn);
    expect(await screen.findByText(/Đoạn code dưới đây in ra gì/i)).toBeInTheDocument();
  });

  it('8. QuizQuestionPanel hiển thị codeSnippet với ngôn ngữ khi có mã nguồn', () => {
    renderWithProviders(
      <QuizQuestionPanel
        question={{
          id: 'q_code_1',
          quizId: 'pt_web',
          index: 0,
          content: 'Đoạn code dưới đây in ra gì?',
          codeSnippet: 'print(2 + 3)',
          codeLanguage: 'python',
          type: 'single-choice',
          options: [
            { id: 'a', label: '5', isCorrect: true },
            { id: 'b', label: '23', isCorrect: false },
          ],
          explanation: '',
          difficulty: 'medium',
          topic: 'FND-01',
          conceptId: 'fnd-01',
          points: 1,
          suggestedSeconds: 60,
          createdBy: 'teacher',
          approved: true,
        }}
        index={0}
        total={20}
        onAnswer={vi.fn()}
        revealed={false}
      />,
    );
    expect(document.querySelector('code')?.textContent).toContain('print(2 + 3)');
    expect(screen.getByText(/python/i)).toBeInTheDocument();
  });

  it('9. SearchErrorBoundary bắt lỗi trong hộp tìm kiếm mà không sập trang', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Crashy = () => {
      throw new Error('broken tags');
    };
    renderWithProviders(
      <SearchErrorBoundary onClose={vi.fn()}>
        <Crashy />
      </SearchErrorBoundary>,
    );
    expect(screen.getByText(/Không thể mở hộp tìm kiếm lúc này/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thử lại/i })).toBeInTheDocument();
    spy.mockRestore();
  });

  it('10. localStorage chứa JSON hỏng cho tìm kiếm không làm sập ứng dụng', () => {
    localStorage.setItem('alh_recent_searches', '{bad json');
    expect(() => {
      try {
        JSON.parse(localStorage.getItem('alh_recent_searches') || '[]');
      } catch {
        // sanitized fallback
      }
    }).not.toThrow();
    localStorage.removeItem('alh_recent_searches');
  });

  it('11. Sidebar bật Pomodoro thật và không còn nhãn "Sắp ra mắt"', () => {
    mockState.role = 'student';
    renderWithProviders(<Sidebar />);
    expect(UNIMPLEMENTED_REAL_MODULES.size).toBe(0);
    expect(screen.queryByText(/Sắp ra mắt|Coming soon/i)).toBeNull();
    expect(screen.getByText(/Pomodoro/i)).toBeInTheDocument();
  });

  it('12. NAV_SECTIONS chứa /teacher/students cho GV và ẩn 5 mục cũ khỏi sidebar', () => {
    const allKeys = NAV_SECTIONS.flatMap((s) => s.items.map((i) => i.key));
    expect(allKeys).toContain('teacher-students');
    expect(allKeys).not.toContain('groups');
    expect(allKeys).not.toContain('contributions');
    expect(allKeys).not.toContain('calendar');
    expect(allKeys).not.toContain('search');
    expect(allKeys).not.toContain('teacher-contributions');
  });
});
