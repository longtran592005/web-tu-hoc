/**
 * Điểm xuất tầng dịch vụ.
 *
 * Mọi truy cập dữ liệu trong ứng dụng đi qua các service ở đây.
 * Chế độ mock/thật được chọn tự động trong từng service dựa trên
 * biến môi trường NEXT_PUBLIC_USE_MOCK (xem src/lib/env.ts).
 */

export { authService, DEMO_ACCOUNTS, DEMO_PASSWORD } from './auth.service';
export type { AuthService, ActionResult, PasswordResetResult } from './auth.service';

export { usersService } from './users.service';
export type { UsersService } from './users.service';

export { coursesService } from './courses.service';
export type { CoursesService } from './courses.service';

export { studyService } from './study.service';
export type {
  StudyService,
  SaveVideoProgressInput,
  SaveReadingProgressInput,
  HeartbeatResult,
  CompleteResourceResult,
} from './study.service';

export { documentsService } from './documents.service';
export type {
  DocumentsService,
  VideoPlayerData,
  CreateDocumentNotePayload,
  UpdateDocumentNotePayload,
  CreateVideoNotePayload,
  UpdateVideoNotePayload,
  VideoLibraryEntry,
  TranscriptLike,
} from './documents.service';

export { gamificationService } from './gamification.service';
export type { GamificationService, ClaimQuestResult } from './gamification.service';

export { notificationsService } from './notifications.service';
export type { NotificationsService, NotificationFilters } from './notifications.service';

export { aiService } from './ai.service';
export type {
  AiService,
  AiSavingTip,
  FaqQuery,
  ConversationQuery,
  CreateConversationPayload,
  UpdateConversationPayload,
  SimilarQuestionOptions,
  AiUsageLogQuery,
  AdvisorQuickSuggestion,
} from './ai.service';

export { resetAiDemoData } from './mock/ai.mock';

export { dashboardService } from './dashboard.service';
export type { DashboardService } from './dashboard.service';

/* ============================ MỐC 4 — HỌC TẬP THÍCH ỨNG ============================ */

export { flashcardsService } from './flashcards.service';
export type { FlashcardsService, ReviewCardResult, GenerateFlashcardsResult, ReviewSessionStateSummary } from './flashcards.service';

export { quizService } from './quiz.service';
export type { QuizService, QuizBankFilters, QuizStartPracticeInput, AddWrongToFlashcardsResult } from './quiz.service';

export { placementService } from './placement.service';
export type { PlacementService, PlacementSubmitResult } from './placement.service';

export { roadmapService } from './roadmap.service';
export type {
  RoadmapService,
  RoadmapTuneResult,
  RoadmapTuneSuggestion,
  RoadmapReorderResult,
} from './roadmap.service';

export { knowledgeService } from './knowledge.service';
export type { KnowledgeService } from './knowledge.service';

export { careerService } from './career.service';
export type { CareerService, CareerMatchBundle, CareerTrackDetail } from './career.service';

export { learningEventsService, emitLearningEvent } from './learning-events.service';
export type { LearningEventsService } from './learning-events.service';

/** Đặt lại toàn bộ dữ liệu học tập của demo (nút trong Cài đặt) */
export { resetLearningDemoData } from './mock/learning-store';

/* ==================== MỐC 5 — LUYỆN CODE, CHẤM TỰ ĐỘNG, TỰ LUẬN ==================== */

export { codeService } from './code.service';
export type {
  CodeService,
  CodeSummary,
  UnlockHintResult,
  ProblemSolutionResult,
} from './code.service';

export { essaysService } from './essays.service';
export type { EssayService, EssayDraftResult } from './essays.service';

/** Tầng chấm bài trừu tượng (Worker / sql.js / mô phỏng / HTTP) */
export { judgeProvider } from './judge';
export type { JudgeProvider, JudgeProblem, JudgeProblemLookup, JudgeTestCase } from './judge';

/* ============================ MỐC 6 — CỘNG ĐỒNG & CÔNG CỤ ============================ */

/** Diễn đàn hỏi-đáp (mục 3) */
export { forumService } from './forum.service';
export type { ForumService, SuggestAiAnswerResult } from './forum.service';

/** Nhóm học tập (mục 4) */
export { groupsService } from './groups.service';
export type { GroupsService } from './groups.service';

/** Đóng góp học liệu (mục 3b) */
export { contributionsService } from './contributions.service';
export type { ContributionsService, ContributionFilters, CreateContributionPayload } from './contributions.service';

/** Ghi chú cá nhân (mục 5) */
export { notesService } from './notes.service';
export type { NotesService } from './notes.service';

/** Lịch học & deadline (mục 6) */
export { calendarService } from './calendar.service';
export type { CalendarService } from './calendar.service';

/** Tìm kiếm toàn cục Ctrl+K (mục 7) */
export { searchService } from './search.service';
export type { SearchService } from './search.service';

/** Pomodoro (mục 6) */
export { pomodoroService } from './pomodoro.service';
export type { PomodoroService, CompletePomodoroPayload } from './pomodoro.service';
export { teacherAnalyticsService } from './teacher-analytics.service';
export type { TeacherAnalyticsService } from './teacher-analytics.service';
export { surveyService, resetSusDemoData } from './survey.service';
export type { SurveyService } from './survey.service';

export { adminService } from './admin.service';
export type { AdminService } from './admin.service';

/** Kho khóa học theo lĩnh vực + Onboarding + Kiểm tra đầu vào (CURRICULUM-1) */
export { curriculumService } from './curriculum.service';
export type {
  EnrollTrackPayload,
  PatchEnrollmentPayload,
  CompleteItemPayload,
  EvaluatePlacementPayload,
} from './curriculum.service';

/** Tiện ích HTTP dùng khi gọi backend thật ngoài các service đã có */
export { http, httpRequest, sendBeacon, getApiUrl } from './http-client';
export type { RequestOptions } from './http-client';

