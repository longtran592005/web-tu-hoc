import type {
  AiCacheEntry,
  AiConversation,
  AiMessage,
  AiUsageLog,
  AppNotification,
  CareerMatch,
  CodeExplainCacheEntry,
  CodeSubmission,
  EscalationTicket,
  EssayAttachment,
  EssaySubmission,
  TeacherInboxItem,
  CalendarEvent,
  Document,
  DocumentNote,
  Flashcard,
  FlashcardDeck,
  ID,
  LearningEvent,
  LearningPath,
  LectureNoteDocument,
  LectureNoteVersion,
  PlacementResult,
  ProblemDraft,
  QuizAttempt,
  QuizDraft,
  QuizResult,
  QuizSession,
  ResourceProgress,
  ReviewSessionState,
  StudySession,
  VideoBookmark,
  VideoProgress,
  VideoTimestampNote,
} from '@/types';
import { mockAuthUsers } from './data/users';
import { mockChapters, mockCourses, mockEnrolledCourses } from './data/courses';
import {
  mockDocumentNotes,
  mockDocumentOutlines,
  mockDocumentTags,
  mockDocuments,
  mockShareRequests,
  mockTranscripts,
  mockVideoChapters,
  mockVideoInsights,
  mockVideoProgress,
  mockVideoTimestampNotes,
} from './data/documents';
import { mockLectureNotes, mockLectureNoteVersions } from './data/lecture-notes';
import { mockAiGeneratedFlashcards, mockDecks, mockFlashcardReviews, mockFlashcards } from './data/flashcards';
import { mockCalendarEvents } from './data/calendar';
import { mockLearningPath, mockLearningPaths } from './data/roadmap';
import { mockNotifications, mockNotificationPreferences } from './data/notifications';
import {
  mockAiConfig,
  mockAiUsageLogs,
  mockConversations,
  mockFaqEntries,
  mockMessages,
  mockTeacherInbox,
} from './data/ai';
import { mockCacheEntries, mockForumThreads } from './data/ai-corpus';
import { mockStudySessions } from './data/study';
import { mockConcepts, mockConceptRelations } from './data/concepts';
import { mockCourseExams, mockPlacementTests, mockQuestionBanks, mockQuestions } from './data/questions';
import {
  defaultFlashcardPreferences,
  mockCareerSurveys,
  mockLearningEvents,
  mockPlacementResults,
  mockQuizAttempts,
} from './data/learning';
import type { PersistedCodeProblemState, PersistedEssayDraft, PersistedPlacementDraft, PersistedPlaygroundDraft, PersistedGamificationState } from './persistence';
import { mockCodeProblems } from './data/code';
import { mockDemoCodeSubmissions } from './data/demo-submissions';
import { mockEssayPeers, mockEssaySubmissions, mockEssays, mockRubrics } from './data/essays';
import {
  mockContributions,
  mockForumAnswers,
  mockForumQuestions,
  mockForumTags,
  mockForumVotes,
  mockGroupMessages,
  mockModerationReports,
  mockStudyGroups,
} from './data/community';
import { POMODORO } from '@/lib/constants';
import { buildSimulatedAiUsageArchive } from './data/ai-logs-sim';
import type {
  AiConfig,
  DocumentVersion,
  Contribution,
  ForumAnswer,
  ForumQuestion,
  ForumTag,
  ForumVote,
  GroupMessage,
  Note,
  PomodoroSession,
  PomodoroSettings,
  ReportItem,
  SearchHistoryItem,
  StudyGroup,
} from '@/types';
import type { AuditLogEntry } from '@/types/admin';

/** Bản sao FAQ gốc: `mockFaqEntries` là mảng dùng chung, phải trả về seed khi reset. */
const seededFaqEntries = [...mockFaqEntries];

/** Bản sao liên kết khái niệm → học liệu (mốc 7b.1) để reset sau khi giảng viên gán. */
const seededConceptDocumentIds = mockConcepts.map((concept) => [...concept.documentIds]);

/**
 * Cache nhật ký AI mô phỏng. Việc sinh 60 ngày log cho toàn bộ sinh viên là
 * công việc CPU đáng kể, chỉ dashboard quản trị/giảng viên cần. Trước đây nó
 * chạy ngay khi module `db` được import (tức là mọi trang có dùng mock service),
 * làm tăng TBT vô ích. Dùng getter để trì hoãn tới lần đọc đầu tiên.
 */
let aiUsageArchiveCache: AiUsageLog[] | null = null;

function buildAiUsageArchive(): AiUsageLog[] {
  return buildSimulatedAiUsageArchive(
    mockAuthUsers.filter((user) => user.role === 'student') as unknown as Array<{
      id: string;
      code: string;
      fullName: string;
      createdAt: string;
    }>,
  );
}

/**
 * "Cơ sở dữ liệu" trong bộ nhớ cho chế độ mock.
 *
 * Mọi thao tác ghi (đọc xong tài liệu, ôn flashcard, tạo ghi chú...) đều tác động
 * lên các mảng ở đây, nên trong một phiên làm việc dữ liệu thay đổi nhất quán
 * giống như đang nói chuyện với backend thật.
 */
export const db = {
  /** Người dùng đang đăng nhập ở chế độ mock (đổi khi chuyển vai trò để demo) */
  currentUserId: 'usr_student_01',
  /** Số lượt AI đã tiêu thêm trong phiên demo (trừ vào quota hiển thị) */
  aiCreditUsage: 0,
  /** Số lượt AI tiết kiệm thêm trong phiên demo (nhờ FAQ/cache) */
  aiSavedToday: 0,
  users: mockAuthUsers,
  courses: mockCourses,
  chapters: mockChapters,
  enrollments: mockEnrolledCourses,
  documents: mockDocuments,
  documentTags: mockDocumentTags,
  documentOutlines: mockDocumentOutlines,
  /** Mốc 7b.1: nhật ký phiên bản học liệu chính thống (giảng viên đăng bản mới) */
  documentVersions: [] as Array<DocumentVersion & { documentId: ID }>,
  documentNotes: [...mockDocumentNotes],
  shareRequests: mockShareRequests,
  videoChapters: mockVideoChapters,
  transcripts: mockTranscripts,
  videoInsights: mockVideoInsights,
  videoProgress: [...mockVideoProgress],
  videoNotes: [...mockVideoTimestampNotes],
  videoBookmarks: mockVideoProgress.flatMap((progress) => progress.bookmarks),
  lectureNotes: mockLectureNotes.map((note) => ({ ...note, blocks: [...note.blocks] })),
  lectureNoteVersions: mockLectureNoteVersions.map((version) => ({ ...version, blocks: [...version.blocks] })),
  readingProgress: mockDocuments
    .filter((document) => document.resourceType === 'pdf' || document.resourceType === 'slide' || document.resourceType === 'docx' || document.resourceType === 'pptx')
    .map<ResourceProgress>((document) => ({
      resourceId: document.id,
      userId: 'usr_student_01',
      coveragePercent: document.userProgressPercent ?? 0,
      position: document.userLastPosition ?? 1,
      completed: (document.userProgressPercent ?? 0) >= 100,
      updatedAt: document.userLastStudiedAt ?? document.createdAt,
    })),
  decks: [...mockDecks],
  flashcards: [...mockFlashcards],
  flashcardReviews: [...mockFlashcardReviews],
  aiGeneratedFlashcards: [...mockAiGeneratedFlashcards],
  calendarEvents: [...mockCalendarEvents],
  learningPaths: mockLearningPaths.map((path) => ({ ...path })),
  activePath: mockLearningPath,
  notifications: [...mockNotifications],
  notificationPreferences: mockNotificationPreferences,
  conversations: [...mockConversations],
  messages: [...mockMessages],
  /** Cache ngữ nghĩa dùng chung (mốc 3) — câu trả lời mới được ghi vào đây */
  aiCache: [...mockCacheEntries] as AiCacheEntry[],
  /** Diễn đàn mẫu (kênh miễn phí thứ ba) */
  aiForum: [...mockForumThreads],
  /** Nhật ký mỗi lần gọi AI (mốc 3 ghi tiếp, mốc 7 dựng dashboard) */
  aiUsageLogs: [...mockAiUsageLogs] as AiUsageLog[],
  /**
   * Mốc 7a: NHẬT KÝ AI MÔ PHỎNG — SEED CỐ ĐỊNH (30–60 ngày gần nhất cho mọi
   * sinh viên, dùng cho phân tích AI và cảnh báo sớm). Mỗi bản ghi có
   * `simulated: true` + `simulatedSeed`; dữ liệu sinh lại giống hệt từ seed
   * trong `data/ai-logs-sim.ts` (SIMULATED_AI_ARCHIVE_META). KHÔNG ghi localStorage.
   *
   * Getter: chỉ sinh khi có nơi thật sự đọc (admin/teacher analytics). Nhờ vậy
   * dashboard/video/code/advisor không phải trả chi phí CPU lúc khởi động.
   */
  get aiUsageArchive(): AiUsageLog[] {
    aiUsageArchiveCache ??= buildAiUsageArchive();
    return aiUsageArchiveCache;
  },
  set aiUsageArchive(value: AiUsageLog[]) {
    aiUsageArchiveCache = value;
  },
  /** Mốc 7a: cấu hình AI hiện hành (admin chỉnh động, dùng chung mọi tài khoản) */
  aiConfig: {
    ...mockAiConfig,
    models: { ...mockAiConfig.models },
    routing: { ...mockAiConfig.routing },
    features: { ...mockAiConfig.features },
  } as AiConfig,
  /** Phiếu chuyển câu hỏi cho giảng viên */
  aiEscalations: [] as EscalationTicket[],
  /** Hộp thư giảng viên (nhận thêm phiếu chuyển ở mốc 7) */
  teacherInbox: mockTeacherInbox.map((item) => ({ ...item })),
  studySessions: [...mockStudySessions],

  /* ------------------------- MỐC 4: HỌC TẬP THÍCH ỨNG ------------------------- */
  /** Khái niệm chuẩn (khoá nối mọi hoạt động học) và quan hệ tiên quyết */
  concepts: mockConcepts,
  conceptRelations: mockConceptRelations,
  /** Ngân hàng câu hỏi trắc nghiệm + đề thi thử + bài kiểm tra đầu vào */
  questions: mockQuestions,
  questionBanks: [...mockQuestionBanks],
  courseExams: [...mockCourseExams],
  placementTests: [...mockPlacementTests],
  /** Lượt trắc nghiệm của người dùng hiện tại (mốc 4) */
  quizAttempts: [...mockQuizAttempts],
  /** Bản nháp đang làm dở, giữ qua F5 */
  quizDrafts: {} as Record<string, QuizDraft>,
  /** Phiên làm bài đang chạy */
  quizSessions: [] as QuizSession[],
  /** Kết quả các lượt đã nộp (giữ đủ chi tiết để xem lại miễn phí) */
  quizResults: [] as QuizResult[],
  /** Danh sách câu hỏi người học tự đưa vào ôn lại */
  quizReviewList: [] as ID[],
  placementDrafts: {} as Record<string, PersistedPlacementDraft>,
  placementResults: [...mockPlacementResults],
  /** Tuỳ chọn ôn thẻ của người dùng */
  flashcardPreferences: { ...defaultFlashcardPreferences },
  /** Phiên ôn thẻ đang chạy/đã chạy (mốc 4) */
  flashcardSessions: [] as ReviewSessionState[],
  /** Thẻ AI trong kho dùng chung đã được người học chấp nhận */
  acceptedAiCardIds: [] as string[],
  /** Khảo sát nghề nghiệp + kết quả chấm điểm gần nhất */
  careerSurveys: [...mockCareerSurveys],
  careerMatches: [] as CareerMatch[],
  /** Nhật ký sự kiện học tập (mốc 6 đọc để cộng XP) */
  learningEvents: [...mockLearningEvents],

  /* ------------------------- MỐC 5: LUYỆN CODE & TỰ LUẬN ------------------------- */
  /** Kho bài luyện code (KHÔNG chứa test ẩn hay lời giải) */
  codeProblems: mockCodeProblems,
  /** Trạng thái luyện tập của người dùng hiện tại, theo từng bài */
  codeProblemStates: {} as Record<ID, PersistedCodeProblemState>,
  /** Lịch sử nộp code; seed mô phỏng để giảng viên/admin có dữ liệu demo. */
  codeSubmissions: [...mockDemoCodeSubmissions] as CodeSubmission[],
  /** Bản nháp code theo khoá `problemId:language` */
  codeDrafts: {} as Record<string, ProblemDraft>,
  /** Kho giải thích lỗi dùng chung (dùng lại miễn phí) */
  codeExplainCache: [] as CodeExplainCacheEntry[],
  /** Bản nháp trình luyện code tự do */
  playgroundDraft: null as PersistedPlaygroundDraft | null,
  /** Đề tự luận + bảng tiêu chí */
  essays: mockEssays,
  essayRubrics: mockRubrics,
  /** Sinh viên cùng khoa (dữ liệu mô phỏng cho hàng đợi duyệt) */
  essayPeers: mockEssayPeers,
  /** Bài tự luận đã nộp: bài của sinh viên hiện tại + bài mẫu của bạn học */
  essaySubmissions: [...mockEssaySubmissions] as EssaySubmission[],
  /** Bản nháp bài tự luận giữ qua F5 */
  essayDrafts: {} as Record<string, PersistedEssayDraft>,
  /** Tệp đính kèm đã tải lên (mô phỏng: chỉ lưu tên, kích thước và URL) */
  essayAttachments: [] as EssayAttachment[],

  /* ------------------------- MỐC 6: CỘNG ĐỒNG & CÔNG CỤ ------------------------- */
  /** Trạng thái trò chơi hoá của người dùng hiện tại (nạp từ `gamificationByUser`) */
  gamification: null as PersistedGamificationState | null,
  /** Trạng thái trò chơi hoá THEO TÀI KHOẢN — chống trộn dữ liệu khi đổi vai trò */
  gamificationByUser: {} as Record<string, PersistedGamificationState>,
  /** Diễn đàn hỏi-đáp thật (mốc 6) — ai-router sẽ đọc bài có đáp án tốt từ đây */
  forumThreads: [...mockForumQuestions] as ForumQuestion[],
  forumAnswers: [...mockForumAnswers] as ForumAnswer[],
  forumVotes: [...mockForumVotes] as ForumVote[],
  /** Thẻ (tag) diễn đàn dùng chung */
  forumTags: [...mockForumTags] as ForumTag[],
  /** Nhóm học tập + bài thảo luận (dữ liệu dùng chung) */
  studyGroups: [...mockStudyGroups] as StudyGroup[],
  groupMessages: [...mockGroupMessages] as GroupMessage[],
  /** Đóng góp tài liệu cho thư viện cộng đồng */
  contributions: [...mockContributions] as Contribution[],
  /** Báo cáo vi phạm chờ điều hành */
  moderationReports: [...mockModerationReports] as ReportItem[],
  /** Ghi chú cá nhân của người dùng (mặc định riêng tư) */
  notes: [] as Note[],
  /** Sự kiện lịch người dùng tự tạo (ápquis riêng, không trùng lịch mẫu) */
  personalCalendarEvents: [] as CalendarEvent[],
  /** Phiên Pomodoro đã hoàn thành + cài đặt của người dùng */
  pomodoroSessions: [] as PomodoroSession[],
  pomodoroSettings: {
    focusMinutes: POMODORO.defaults.focusMinutes,
    breakMinutes: POMODORO.defaults.breakMinutes,
    longBreakMinutes: POMODORO.defaults.longBreakMinutes,
    sessionsBeforeLongBreak: POMODORO.defaults.sessionsBeforeLongBreak,
    autoStartBreak: false,
    autoStartFocus: false,
    soundEnabled: true,
  } as PomodoroSettings,
  /** Lịch sử từ khoá tìm kiếm gần đây (Ctrl+K) */
  searchHistory: [] as SearchHistoryItem[],
  /** Mốc 7a: Nhật ký kiểm toán hành động admin/teacher (AuditLog) — ghi mỗi khi thực hiện thao tác quan trọng */
  auditLogs: [] as AuditLogEntry[],
};

export type MockDb = typeof db;

/** Khôi phục dữ liệu mock về trạng thái ban đầu (dùng cho test và nút "đặt lại demo") */
export function resetMockDb(): void {
  db.currentUserId = 'usr_student_01';
  db.aiCreditUsage = 0;
  db.aiSavedToday = 0;
  db.documentNotes = [...mockDocumentNotes];
  db.videoProgress = [...mockVideoProgress];
  db.videoNotes = [...mockVideoTimestampNotes];
  db.videoBookmarks = mockVideoProgress.flatMap((progress) => progress.bookmarks);
  db.documentVersions = [] as Array<DocumentVersion & { documentId: ID }>;
  db.lectureNotes = mockLectureNotes.map((note) => ({ ...note, blocks: [...note.blocks] }));
  db.lectureNoteVersions = mockLectureNoteVersions.map((version) => ({ ...version, blocks: [...version.blocks] }));
  db.decks = [...mockDecks];
  db.flashcards = [...mockFlashcards];
  db.flashcardReviews = [...mockFlashcardReviews];
  db.aiGeneratedFlashcards = [...mockAiGeneratedFlashcards];
  db.calendarEvents = [...mockCalendarEvents];
  db.learningPaths = mockLearningPaths.map((path) => ({ ...path }));
  db.notifications = [...mockNotifications];
  db.conversations = [...mockConversations];
  db.messages = [...mockMessages];
  db.aiCache = [...mockCacheEntries];
  db.aiForum = [...mockForumThreads];
  db.aiUsageLogs = [...mockAiUsageLogs];
  /* Mốc 7a: nhật ký AI mô phỏng sinh lại đúng như seed (các bản ghi có simulated: true) */
  db.aiUsageArchive = buildAiUsageArchive();
  db.aiConfig = {
    ...mockAiConfig,
    models: { ...mockAiConfig.models },
    routing: { ...mockAiConfig.routing },
    features: { ...mockAiConfig.features },
  };
  db.aiEscalations = [];
  db.teacherInbox = mockTeacherInbox.map((item) => ({ ...item }));
  /* Mốc 7b.1: FAQ là mảng dùng chung (không nằm trong db) — trả về đúng seed */
  mockFaqEntries.length = 0;
  mockFaqEntries.push(...seededFaqEntries);
  /* Mốc 7b.1: khôi phục liên kết khái niệm → học liệu đã bị gán trong phiên trước */
  mockConcepts.forEach((concept, index) => {
    const seed = seededConceptDocumentIds[index];
    if (seed) concept.documentIds = [...seed];
  });
  db.studySessions = [...mockStudySessions];

  /* ------------------------- MỐC 4: HỌC TẬP THÍCH ỨNG ------------------------- */
  db.questions = [...mockQuestions];
  db.questionBanks = [...mockQuestionBanks];
  db.courseExams = [...mockCourseExams];
  db.placementTests = [...mockPlacementTests];
  db.quizAttempts = [...mockQuizAttempts];
  db.quizDrafts = {};
  db.quizSessions = [];
  db.quizResults = [];
  db.quizReviewList = [];
  db.placementDrafts = {};
  db.placementResults = [...mockPlacementResults];
  db.flashcardPreferences = { ...defaultFlashcardPreferences };
  db.flashcardSessions = [];
  db.acceptedAiCardIds = [];
  db.careerSurveys = [...mockCareerSurveys];
  db.careerMatches = [];
  db.learningEvents = [...mockLearningEvents];

  /* ------------------------- MỐC 5: LUYỆN CODE & TỰ LUẬN ------------------------- */
  db.codeProblemStates = {};
  db.codeSubmissions = [...mockDemoCodeSubmissions];
  db.codeDrafts = {};
  db.codeExplainCache = [];
  db.playgroundDraft = null;
  db.essaySubmissions = [...mockEssaySubmissions];
  db.essayDrafts = {};
  db.essayAttachments = [];

  /* ------------------------- MỐC 6: CỘNG ĐỒNG & CÔNG CỤ ------------------------- */
  db.gamification = null;
  db.gamificationByUser = {};
  db.forumThreads = [...mockForumQuestions];
  db.forumAnswers = [...mockForumAnswers];
  db.forumVotes = [...mockForumVotes];
  db.forumTags = [...mockForumTags];
  db.studyGroups = [...mockStudyGroups];
  db.groupMessages = [...mockGroupMessages];
  db.contributions = [...mockContributions];
  db.moderationReports = [...mockModerationReports];
  db.notes = [];
  db.personalCalendarEvents = [];
  db.pomodoroSessions = [];
  db.pomodoroSettings = {
    focusMinutes: POMODORO.defaults.focusMinutes,
    breakMinutes: POMODORO.defaults.breakMinutes,
    longBreakMinutes: POMODORO.defaults.longBreakMinutes,
    sessionsBeforeLongBreak: POMODORO.defaults.sessionsBeforeLongBreak,
    autoStartBreak: false,
    autoStartFocus: false,
    soundEnabled: true,
  };
  db.searchHistory = [];
  db.auditLogs = [];
}

/* ============================ TIỆN ÍCH TRUY VẤN ============================ */

export function findDocument(id: string): Document | undefined {
  return db.documents.find((document) => document.id === id);
}

export function findDeck(id: string): FlashcardDeck | undefined {
  return db.decks.find((deck) => deck.id === id);
}

export function findCardsByDeck(deckId: string): Flashcard[] {
  return db.flashcards.filter((card) => card.deckId === deckId);
}

export function findVideoProgress(videoId: string, userId: string): VideoProgress | undefined {
  return db.videoProgress.find((progress) => progress.videoId === videoId && progress.userId === userId);
}

export function findConversation(id: string): AiConversation | undefined {
  return db.conversations.find((conversation) => conversation.id === id);
}

export function findMessages(conversationId: string): AiMessage[] {
  return db.messages.filter((message) => message.conversationId === conversationId);
}

export function findNotification(id: string): AppNotification | undefined {
  return db.notifications.find((notification) => notification.id === id);
}

export function findNotesByDocument(documentId: string): DocumentNote[] {
  return db.documentNotes.filter((note) => note.documentId === documentId);
}

export function findVideoNotes(videoId: string): VideoTimestampNote[] {
  return db.videoNotes.filter((note) => note.videoId === videoId);
}

export function findVideoBookmarks(videoId: string): VideoBookmark[] {
  return db.videoBookmarks.filter((bookmark) => bookmark.videoId === videoId);
}

export function findLectureNotes(documentId: string): LectureNoteDocument | undefined {
  return db.lectureNotes.find((note) => note.documentId === documentId);
}

export function findLectureNoteVersions(documentId: string): LectureNoteVersion[] {
  return db.lectureNoteVersions
    .filter((version) => version.documentId === documentId)
    .sort((a, b) => b.version - a.version);
}

export function findReadingProgress(documentId: string, userId: string): ResourceProgress | undefined {
  return db.readingProgress.find((item) => item.resourceId === documentId && item.userId === userId);
}

export function findCalendarEvent(id: string): CalendarEvent | undefined {
  return db.calendarEvents.find((event) => event.id === id);
}

export function findLearningPath(id: string): LearningPath | undefined {
  return db.learningPaths.find((path) => path.id === id);
}

export function findStudySession(id: string): StudySession | undefined {
  return db.studySessions.find((session) => session.id === id);
}
