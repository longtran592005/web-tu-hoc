import { describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 20_000 });

/**
 * Hợp đồng tầng dịch vụ (Mốc 8a.2).
 *
 * Mỗi module `*.service.ts` phải:
 *  1. Xuất interface mô tả hợp đồng.
 *  2. Xuất cài đặt mock (`mockXxxService`).
 *  3. Xuất cài đặt HTTP (`httpXxxService`) gọi backend thật.
 *  4. Xuất service đã chọn theo `env.useMock`.
 *
 * Test dưới đây so khớp **tập phương thức công khai** của hai cài đặt. Phương thức
 * tuỳ chọn trong interface vẫn phải có mặt ở cài đặt HTTP nếu mock đã có, trừ khi
 * được ghi rõ trong `OPTIONAL_HTTP_METHODS`.
 */

type ServiceModule = Record<string, unknown>;

interface ContractCase {
  file: string;
  load: () => Promise<ServiceModule>;
  httpName: string;
  mockName: string;
  chosenName: string;
}

const cases: ContractCase[] = [
  {
    file: 'admin.service.ts',
    load: () => import('../admin.service'),
    httpName: 'httpAdminService',
    mockName: 'mockAdminService',
    chosenName: 'adminService',
  },
  {
    file: 'ai.service.ts',
    load: () => import('../ai.service'),
    httpName: 'httpAiService',
    mockName: 'mockAiService',
    chosenName: 'aiService',
  },
  {
    file: 'auth.service.ts',
    load: () => import('../auth.service'),
    httpName: 'httpAuthService',
    mockName: 'mockAuthService',
    chosenName: 'authService',
  },
  {
    file: 'calendar.service.ts',
    load: () => import('../calendar.service'),
    httpName: 'httpCalendarService',
    mockName: 'mockCalendarService',
    chosenName: 'calendarService',
  },
  {
    file: 'career.service.ts',
    load: () => import('../career.service'),
    httpName: 'httpCareerService',
    mockName: 'mockCareerService',
    chosenName: 'careerService',
  },
  {
    file: 'code.service.ts',
    load: () => import('../code.service'),
    httpName: 'httpCodeService',
    mockName: 'mockCodeService',
    chosenName: 'codeService',
  },
  {
    file: 'contributions.service.ts',
    load: () => import('../contributions.service'),
    httpName: 'httpContributionsService',
    mockName: 'mockContributionsService',
    chosenName: 'contributionsService',
  },
  {
    file: 'courses.service.ts',
    load: () => import('../courses.service'),
    httpName: 'httpCoursesService',
    mockName: 'mockCoursesService',
    chosenName: 'coursesService',
  },
  {
    file: 'dashboard.service.ts',
    load: () => import('../dashboard.service'),
    httpName: 'httpDashboardService',
    mockName: 'mockDashboardService',
    chosenName: 'dashboardService',
  },
  {
    file: 'documents.service.ts',
    load: () => import('../documents.service'),
    httpName: 'httpDocumentsService',
    mockName: 'mockDocumentsService',
    chosenName: 'documentsService',
  },
  {
    file: 'essays.service.ts',
    load: () => import('../essays.service'),
    httpName: 'httpEssaysService',
    mockName: 'mockEssaysService',
    chosenName: 'essaysService',
  },
  {
    file: 'flashcards.service.ts',
    load: () => import('../flashcards.service'),
    httpName: 'httpFlashcardsService',
    mockName: 'mockFlashcardsService',
    chosenName: 'flashcardsService',
  },
  {
    file: 'forum.service.ts',
    load: () => import('../forum.service'),
    httpName: 'httpForumService',
    mockName: 'mockForumService',
    chosenName: 'forumService',
  },
  {
    file: 'gamification.service.ts',
    load: () => import('../gamification.service'),
    httpName: 'httpGamificationService',
    mockName: 'mockGamificationService',
    chosenName: 'gamificationService',
  },
  {
    file: 'groups.service.ts',
    load: () => import('../groups.service'),
    httpName: 'httpGroupsService',
    mockName: 'mockGroupsService',
    chosenName: 'groupsService',
  },
  {
    file: 'knowledge.service.ts',
    load: () => import('../knowledge.service'),
    httpName: 'httpKnowledgeService',
    mockName: 'mockKnowledgeService',
    chosenName: 'knowledgeService',
  },
  {
    file: 'learning-events.service.ts',
    load: () => import('../learning-events.service'),
    httpName: 'httpLearningEventsService',
    mockName: 'mockLearningEventsService',
    chosenName: 'learningEventsService',
  },
  {
    file: 'notes.service.ts',
    load: () => import('../notes.service'),
    httpName: 'httpNotesService',
    mockName: 'mockNotesService',
    chosenName: 'notesService',
  },
  {
    file: 'notifications.service.ts',
    load: () => import('../notifications.service'),
    httpName: 'httpNotificationsService',
    mockName: 'mockNotificationsService',
    chosenName: 'notificationsService',
  },
  {
    file: 'placement.service.ts',
    load: () => import('../placement.service'),
    httpName: 'httpPlacementService',
    mockName: 'mockPlacementService',
    chosenName: 'placementService',
  },
  {
    file: 'pomodoro.service.ts',
    load: () => import('../pomodoro.service'),
    httpName: 'httpPomodoroService',
    mockName: 'mockPomodoroService',
    chosenName: 'pomodoroService',
  },
  {
    file: 'quiz.service.ts',
    load: () => import('../quiz.service'),
    httpName: 'httpQuizService',
    mockName: 'mockQuizService',
    chosenName: 'quizService',
  },
  {
    file: 'roadmap.service.ts',
    load: () => import('../roadmap.service'),
    httpName: 'httpRoadmapService',
    mockName: 'mockRoadmapService',
    chosenName: 'roadmapService',
  },
  {
    file: 'search.service.ts',
    load: () => import('../search.service'),
    httpName: 'httpSearchService',
    mockName: 'mockSearchService',
    chosenName: 'searchService',
  },
  {
    file: 'study.service.ts',
    load: () => import('../study.service'),
    httpName: 'httpStudyService',
    mockName: 'mockStudyService',
    chosenName: 'studyService',
  },
  {
    file: 'survey.service.ts',
    load: () => import('../survey.service'),
    httpName: 'httpSurveyService',
    mockName: 'mockSurveyService',
    chosenName: 'surveyService',
  },
  {
    file: 'teacher-analytics.service.ts',
    load: () => import('../teacher-analytics.service'),
    httpName: 'httpTeacherAnalyticsService',
    mockName: 'mockTeacherAnalyticsService',
    chosenName: 'teacherAnalyticsService',
  },
  {
    file: 'users.service.ts',
    load: () => import('../users.service'),
    httpName: 'httpUsersService',
    mockName: 'mockUsersService',
    chosenName: 'usersService',
  },
];

/** Phương thức chỉ có ở mock vì là thao tác demo, không có endpoint thật. */
const OPTIONAL_HTTP_METHODS = new Set<string>([
  // Chỉ dùng để chuyển nhanh vai trò trong demo; backend thật không có endpoint này.
  'auth:switchRole',
]);

function methodNames(service: unknown): string[] {
  if (!service || typeof service !== 'object') return [];
  return Object.entries(service)
    .filter(([, value]) => typeof value === 'function')
    .map(([key]) => key)
    .sort();
}

describe('hợp đồng service: mock + http cùng chữ ký', () => {
  for (const testCase of cases) {
    it(`${testCase.file} xuất mock, http và service đã chọn`, async () => {
      const serviceModule = await testCase.load();
      const httpService = serviceModule[testCase.httpName];
      const mockService = serviceModule[testCase.mockName];
      const chosenService = serviceModule[testCase.chosenName];

      expect(httpService, `${testCase.httpName} phải tồn tại`).toBeTypeOf('object');
      expect(mockService, `${testCase.mockName} phải tồn tại`).toBeTypeOf('object');
      expect(chosenService, `${testCase.chosenName} phải tồn tại`).toBeTypeOf('object');

      const prefix = testCase.file.replace('.service.ts', '');
      const httpMethods = methodNames(httpService);
      const mockMethods = methodNames(mockService);

      expect(httpMethods.length, `${testCase.httpName} phải có ít nhất một phương thức`).toBeGreaterThan(0);
      expect(mockMethods.length, `${testCase.mockName} phải có ít nhất một phương thức`).toBeGreaterThan(0);

      const missingInHttp = mockMethods.filter(
        (method) => !httpMethods.includes(method) && !OPTIONAL_HTTP_METHODS.has(`${prefix}:${method}`),
      );
      const missingInMock = httpMethods.filter((method) => !mockMethods.includes(method));

      expect(missingInHttp, `mock có nhưng http thiếu ở ${testCase.file}`).toEqual([]);
      expect(missingInMock, `http có nhưng mock thiếu ở ${testCase.file}`).toEqual([]);
    });
  }
});
