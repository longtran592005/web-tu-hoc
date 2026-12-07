import type { DifficultyLevel, ID, ISODateString } from './common';

/**
 * Kiểu dữ liệu **luyện code & chấm tự động** (mốc 5).
 *
 * Nguyên tắc xuyên suốt: **đúng/sai do test case quyết định, KHÔNG dùng AI để
 * chấm**. AI chỉ chạy khi sinh viên bấm "AI giải thích lỗi" (tốn 1 lượt, trừ
 * quota thật qua tầng quota của mốc 3).
 *
 * Tên kiểu theo tên gọi của đặc tả được khai báo ở cuối tệp dưới dạng bí danh
 * (`CodingProblem`, `ProblemLanguage`, `TestCase`, `StarterCode`, `Submission`,
 * `HintUsage`, `Essay`, `EssayFeedback`) để không phá vỡ các tệp mốc 1.
 */

/** Ngôn ngữ lập trình hỗ trợ trong trình luyện code */
export type CodeLanguage = 'c' | 'cpp' | 'java' | 'python' | 'sql' | 'javascript';

/**
 * Cách chấm của một bài trong bản demo.
 * - `worker`: JavaScript chạy THẬT trong Web Worker bị giới hạn.
 * - `sql`: SQL chạy THẬT bằng sql.js (WASM).
 * - `simulated`: C/C++/Java/Python chấm MÔ PHỎNG xác định (demo).
 *
 * Bản triển khai thật thay `simulated` bằng sandbox (Judge0/Docker) — xem
 * `docs/API_CONTRACT.md`.
 */
export type JudgeKind = 'worker' | 'sql' | 'simulated';

/** Trạng thái một test case sau khi chấm */
export type TestCaseStatus =
  | 'passed'
  | 'wrong_answer'
  | 'compile_error'
  | 'runtime_error'
  | 'time_limit'
  | 'memory_limit'
  | 'skipped';

/**
 * Trạng thái tổng hợp của một lần chạy thử / nộp bài.
 *
 * Thứ tự ưu tiên khi gộp (từ nặng tới nhẹ):
 * `compile_error > runtime_error > memory_limit > time_limit > wrong_answer > accepted`.
 */
export type SubmissionStatus =
  | 'pending'
  | 'accepted'
  | 'wrong_answer'
  | 'compile_error'
  | 'runtime_error'
  | 'time_limit'
  | 'memory_limit';

export interface CodeProblemStarterCode {
  language: CodeLanguage;
  code: string;
}

export interface CodeTestCase {
  id: ID;
  problemId: ID;
  /** Thứ tự hiển thị (0-based) */
  index: number;
  input: string;
  expectedOutput: string;
  /** Test ẩn: KHÔNG trả về input/expected cho client khi chưa đủ điều kiện */
  isHidden: boolean;
  /** Trọng số điểm của test (tổng điểm bài = tổng `weight`) */
  weight: number;
  timeLimitMs: number;
  memoryLimitMb: number;
  /** Ghi chú cho người soạn (không hiển thị cho sinh viên) */
  explanation?: string;
  /** So sánh tập kết quả không phân biệt thứ tự hàng (chỉ dùng cho SQL) */
  ignoreOrder?: boolean;
  /** Schema + dữ liệu mẫu riêng cho test này (chỉ dùng cho SQL) */
  sqlSetup?: string;
}

/** Tầng gợi ý: 1 → 2 → 3 (3 = xem lời giải) */
export type HintLevel = 1 | 2 | 3;

export interface CodeHint {
  level: HintLevel;
  content: string;
}

/**
 * Luật chấm **mô phỏng** cho nhóm C/C++/Java/Python trong bản demo.
 *
 * Vì không có sandbox thật, `MockJudgeProvider` kiểm tra cấu trúc: hàm bắt buộc
 * giữ nguyên từ starter code, từ khoá bắt buộc/bị cấm và lỗi cú pháp cơ bản
 * (thiếu `;`, ngoặc không cân bằng…). Badge "Chấm mô phỏng (demo)" luôn hiện ở
 * nhóm này. Bản thật thay bằng sandbox (Judge0/Docker).
 */
export interface ProblemSimulationRules {
  /** Hàm/phương thức bắt buộc phải còn trong bài nộp */
  requiredFunctions?: string[];
  /** Từ khoá bắt buộc (ví dụ `malloc`, `free`) */
  requiredKeywords?: string[];
  /** Từ khoá bị cấm — xuất hiện nghĩa là chưa làm bài */
  forbiddenKeywords?: string[];
}

export interface HintUsage {
  problemId: ID;
  level: HintLevel;
  usedAt: ISODateString;
  /** Đã qua hộp thoại xác nhận (mọi tầng đều cần xác nhận) */
  confirmed: boolean;
}

export interface CodeProblem {
  id: ID;
  slug: string;
  title: string;
  /** Đề bài dạng Markdown (có thể chứa công thức KaTeX, code block) */
  statement: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  examples: Array<{ input: string; output: string; explanation?: string }>;
  /** Ba tầng gợi ý do giảng viên soạn (miễn phí, chỉ ảnh hưởng điểm thưởng mốc 6) */
  hints: CodeHint[];
  /** Mô tả hướng giải (chỉ lộ khi đã đủ điều kiện xem lời giải) */
  solutionApproach: string;
  /** Lời giải tham khảo theo ngôn ngữ — GIỮ Ở SERVER trong bản thật */
  solutionCode: CodeProblemStarterCode[];
  courseId: ID;
  courseName: string;
  courseShortName: string;
  chapterId?: ID;
  chapterTitle?: string;
  /** Khái niệm chuẩn (mốc 4) — khoá nối để cập nhật mức thành thạo */
  conceptId: ID;
  topic: string;
  difficulty: DifficultyLevel;
  languages: CodeLanguage[];
  /** Cách chấm của bài trong bản demo (hiển thị badge trên UI) */
  judgeKind: JudgeKind;
  /** Luật chấm mô phỏng (chỉ dùng khi `judgeKind === 'simulated'`) */
  simulationRules?: ProblemSimulationRules;
  /** Lệnh tạo schema + dữ liệu mẫu cho bài SQL (chạy trước truy vấn của sinh viên) */
  sqlSetup?: string;
  starterCode: CodeProblemStarterCode[];
  tags: string[];
  /** Chỉ số tổng hợp */
  totalSubmissions: number;
  acceptedSubmissions: number;
  acceptanceRate: number;
  averageAttempts: number;
  createdBy: 'teacher' | 'ai' | 'system';
  approved: boolean;
  isOfficial: boolean;
  estimatedMinutes: number;
  /** Số lần nộp tối thiểu trước khi được phép xem lời giải */
  minSubmissionsForSolution: number;
  createdAt: ISODateString;

  /* --------- Trạng thái của người dùng hiện tại (điền ở tầng dịch vụ) --------- */
  userStatus: 'not-started' | 'attempted' | 'solved';
  userBestScore?: number;
  userSolvedAt?: ISODateString;
  userAttemptCount: number;
  /** Các tầng gợi ý đã mở (tăng dần) */
  hintsUsed: HintLevel[];
  solutionViewed: boolean;
  /** Tầng gợi ý mở được tiếp theo (null nếu đã mở hết) */
  nextHintLevel: HintLevel | null;
  /** Đã đủ điều kiện xem lời giải chưa */
  canViewSolution: boolean;
  /** Số giây còn lại trước khi được nộp tiếp (0 = được nộp ngay) */
  cooldownSeconds: number;

  /* --------- CUR-11: Function-style fields --------- */
  /** 'function' = LeetCode-style, 'legacy_stdin' = old stdin/stdout */
  style?: 'function' | 'legacy_stdin';
  /** Tên hàm cần viết (e.g. "solve") */
  functionName?: string;
  /** Danh sách tham số: [{name, type}] */
  params?: Array<{ name: string; type: string }>;
  /** Kiểu trả về (e.g. "int", "str", "list[int]") */
  returnType?: string;
  /** Chữ ký hàm theo ngôn ngữ */
  signatureByLang?: Record<string, string>;
}

/** Chi tiết bài: chỉ chứa test CÔNG KHAI (test ẩn do server giữ) */
export interface CodeProblemDetail extends CodeProblem {
  testCases: CodeTestCase[];
}

export interface CodeProblemFilters {
  courseId?: ID | 'all';
  chapterId?: ID | 'all';
  difficulty?: DifficultyLevel | 'all';
  language?: CodeLanguage | 'all';
  topic?: string | 'all';
  /** Chưa làm | đã thử | đã đạt */
  status?: CodeProblem['userStatus'] | 'all';
  conceptId?: ID;
  search?: string;
  sortBy?: 'recent' | 'difficulty' | 'acceptance' | 'popular';
  tag?: string | 'all';
}

/* ============================ CHẤM BÀI (JUDGE) ============================ */

export interface TestCaseResult {
  testCaseId: ID;
  index: number;
  isHidden: boolean;
  status: TestCaseStatus;
  /** null với test ẩn (không lộ dữ liệu kiểm thử) */
  input: string | null;
  expectedOutput: string | null;
  actualOutput: string | null;
  stderr: string | null;
  executionMs: number;
  memoryKb: number;
  weight: number;
  earnedWeight: number;
  /** Giải thích gợi mở cho test công khai (nếu người soạn cung cấp) */
  explanation?: string;
  /** CUR-11: giá trị trả về của hàm (function-style) */
  returnValue?: any;
  /** CUR-11: chi tiết sai (function-style) */
  wrongAnswerDetail?: string;
  /** CUR-11: stdout riêng (nếu hàm có print) */
  userStdout?: string;
}

/**
 * Yêu cầu chấm bài — ánh xạ trực tiếp tới Judge0 sau này.
 * `mode: 'run'` = chạy thử (không chấm điểm); `mode: 'submit'` = chấm toàn bộ test.
 */
export interface JudgeRequest {
  problemId: ID;
  language: CodeLanguage;
  code: string;
  /** Input tự nhập ở chế độ chạy thử */
  customInput?: string;
  mode: 'run' | 'submit';
  /** Chạy thử bằng các test mẫu công khai (không chấm điểm) */
  useSamples?: boolean;
}

export interface JudgeResult {
  id: ID;
  problemId: ID;
  language: CodeLanguage;
  mode: JudgeRequest['mode'];
  judgeKind: JudgeKind;
  /** Có phải chấm mô phỏng (nhóm C/C++/Java/Python trong bản demo) */
  simulated: boolean;
  status: SubmissionStatus;
  totalMs: number;
  maxMemoryKb: number;
  passedCount: number;
  totalCount: number;
  score: number;
  maxScore: number;
  compileError?: string;
  /** stdout/stderr đã cắt giới hạn (chỉ có ở chế độ chạy thử) */
  stdout?: string;
  stderr?: string;
  results: TestCaseResult[];
  createdAt: ISODateString;
}

/** Bí danh tương thích mốc 1 */
export type CodeRunResult = JudgeResult;

export interface RunCodePayload {
  problemId: ID;
  language: CodeLanguage;
  code: string;
  customInput?: string;
  /** CUR-11: custom args for function-style (e.g. [5, 3]) */
  customArgs?: any[];
}

export interface SubmitCodePayload {
  problemId: ID;
  language: CodeLanguage;
  code: string;
}

export interface CodeSubmission {
  id: ID;
  problemId: ID;
  problemTitle: string;
  courseId: ID;
  userId: ID;
  userName: string;
  language: CodeLanguage;
  code: string;
  status: SubmissionStatus;
  score: number;
  maxScore: number;
  passedCount: number;
  totalCount: number;
  executionMs: number;
  memoryKb: number;
  judgeKind: JudgeKind;
  simulated: boolean;
  /** Kết quả chi tiết từng test (xem lại miễn phí, test ẩn vẫn không lộ dữ liệu) */
  results: TestCaseResult[];
  compileError?: string;
  submittedAt: ISODateString;
  /** Đã dùng "AI giải thích lỗi" cho bài này chưa */
  aiExplainUsed: boolean;
  /** Đã xem lời giải trước khi đạt ⇒ không tính điểm thưởng ở mốc 6 */
  solutionViewed: boolean;
  /** Số tầng gợi ý đã mở tính tới lúc nộp */
  hintsUsed: HintLevel[];
  /** Lần nộp thứ mấy của bài (1-based) */
  attemptNumber: number;
}

/** Bản nháp code tự lưu theo (bài × ngôn ngữ) */
export interface ProblemDraft {
  problemId: ID;
  language: CodeLanguage;
  code: string;
  updatedAt: ISODateString;
}

/** Kết quả một lần nộp: bản ghi lịch sử + trạng thái bài sau khi nộp */
export interface SubmitCodeResult {
  submission: CodeSubmission;
  result: JudgeResult;
  problem: CodeProblem;
}

/** Tổng hợp lịch sử nộp bài của một bài (cho tab "Bài nộp") */
export interface CodeProblemStats {
  problemId: ID;
  attempted: number;
  solved: number;
  averageAttempts: number;
  averageMinutes: number;
  commonErrors: Array<{ type: string; count: number }>;
  hintsUsage: Array<{ level: number; count: number }>;
}

export interface CodeLeaderboardEntry {
  userId: ID;
  userName: string;
  avatarUrl?: string;
  solvedCount: number;
  totalScore: number;
  averageAttempts: number;
  language: CodeLanguage;
  rank: number;
}

/* ============================ AI GIẢI THÍCH LỖI ============================ */

/** Ngữ cảnh gửi lên AI (cắt gọn) — hiển thị trước cho sinh viên xem chính xác */
export interface CodeExplainContext {
  language: CodeLanguage;
  problemTitle: string;
  /** Thông báo lỗi đã cắt gọn */
  errorExcerpt: string;
  /** Đoạn code quanh vị trí lỗi (tối đa N dòng) */
  codeExcerpt: string;
  startLine: number;
  endLine: number;
  totalLines: number;
  /** Dòng nghi lỗi (1-based) nếu suy ra được */
  line?: number;
}

export interface ExplainCodeErrorPayload {
  problemId: ID;
  language: CodeLanguage;
  code: string;
  errorOutput: string;
  testCaseIndex?: number;
  /** Người dùng xác nhận tốn 1 lượt AI */
  confirmCost: boolean;
}

export interface CodeErrorExplanation {
  id: ID;
  problemId: ID;
  /** Chẩn đoán dạng Markdown — CHỈ chỉ ra lỗi, KHÔNG viết lại bài hoàn chỉnh */
  diagnosis: string;
  errorType: 'syntax' | 'logic' | 'edge-case' | 'performance' | 'memory' | 'type' | 'unknown';
  lineHints: Array<{ line: number; note: string }>;
  guidingQuestions: string[];
  conceptsToReview: Array<{ name: string; documentId?: ID; title: string }>;
  /** Guard đã từ chối/ cắt bớt lời giải đầy đủ hay chưa */
  refusedFullSolution: boolean;
  tokensUsed: number;
  createdAt: ISODateString;
  /** Lấy từ kho dùng chung (không tốn lượt) */
  fromCache: boolean;
  billed: boolean;
  /** Hết lượt AI trong ngày ⇒ không chạy AI, chỉ hiển thị hướng dẫn miễn phí */
  outOfQuota?: boolean;
  quotaRemaining: number;
}

/** Kho dùng chung: lỗi đã giải thích, dùng lại miễn phí */
export interface CodeExplainCacheEntry {
  id: ID;
  /** Khoá = hash(ngôn ngữ + thông báo lỗi chuẩn hoá + bài) */
  cacheKey: string;
  problemId: ID;
  language: CodeLanguage;
  diagnosis: string;
  errorType: CodeErrorExplanation['errorType'];
  lineHints: CodeErrorExplanation['lineHints'];
  guidingQuestions: string[];
  conceptsToReview: CodeErrorExplanation['conceptsToReview'];
  refusedFullSolution: boolean;
  tokensUsed: number;
  hitCount: number;
  createdAt: ISODateString;
}

/* ============================ BÀI TỰ LUẬN / BÁO CÁO ============================ */

export interface RubricCriterion {
  id: ID;
  name: string;
  description: string;
  maxPoints: number;
  /** Trọng số khi quy đổi ra thang 100 */
  weight: number;
  /** Các mức điểm mô tả (tùy chọn) */
  levels?: Array<{ label: string; points: number; description: string }>;
}

/** Bảng tiêu chí chấm tự luận (gắn với một đề) */
export interface Rubric {
  id: ID;
  assignmentId?: ID;
  title: string;
  criteria: RubricCriterion[];
  maxScore: number;
}

export interface RubricScore {
  criterionId: ID;
  points: number;
  comment: string;
  /** Điểm do AI đề xuất (giảng viên có thể sửa) */
  aiSuggestedPoints?: number;
}

/** Mốc 7b.1: payload giảng viên tạo đề bài tự luận (kèm rubric + hạn nộp + giới hạn nộp lại) */
export interface CreateEssayAssignmentPayload {
  title: string;
  description: string;
  courseId: ID;
  conceptId?: ID;
  chapterId?: ID;
  chapterTitle?: string;
  wordLimitMin?: number;
  wordLimitMax?: number;
  maxScore: number;
  /** Hạn chót (ISO) */
  dueDate: string;
  maxSubmissions: number;
  allowAiFeedback?: boolean;
  requiredKeywords?: string[];
  requiredSections?: string[];
  minReferences?: number;
  /** Rubric tự mô tả; bỏ trống dùng bộ tiêu chí chuẩn 4 mục */
  rubricCriteria?: RubricCriterion[];
}

/** Mốc 7c.0: giảng viên sửa bộ tiêu chí rubric của đề đã tạo */
export interface UpdateEssayRubricPayload {
  assignmentId: ID;
  criteria: RubricCriterion[];
}

export interface EssayMaterial {
  title: string;
  kind: 'document' | 'link';
  url?: string;
  documentId?: ID;
}

export interface Essay {
  id: ID;
  title: string;
  /** Đề bài dạng Markdown */
  description: string;
  courseId: ID;
  courseName: string;
  courseShortName: string;
  chapterId?: ID;
  chapterTitle?: string;
  /** Khái niệm chuẩn (mốc 4) */
  conceptId: ID;
  rubricId?: ID;
  rubric: RubricCriterion[];
  wordLimitMin: number;
  wordLimitMax: number;
  /** Từ khoá/khái niệm bắt buộc phải có (dùng cho tự kiểm tra miễn phí) */
  requiredKeywords: string[];
  /** Số trích dẫn tối thiểu */
  minReferences: number;
  /** Bố cục bắt buộc (để tự kiểm tra) */
  requiredSections: string[];
  materials: EssayMaterial[];
  dueDate: ISODateString;
  maxScore: number;
  allowAiFeedback: boolean;
  /** Số lần nộp lại tối đa */
  maxSubmissions: number;
  status: 'open' | 'closed';
  createdBy: 'teacher' | 'system';
  createdByName: string;
  publishedAt: ISODateString;
}

export interface EssayAttachment {
  id: ID;
  name: string;
  sizeKb: number;
  kind: 'pdf' | 'docx';
  url: string;
  uploadedAt: ISODateString;
}

export type EssaySubmissionStatus = 'draft' | 'submitted' | 'ai-graded' | 'graded' | 'reopened';

/** Một dòng trong lịch sử chấm (AI đề xuất, giảng viên sửa, chốt điểm) */
export interface EssayGradeRevision {
  id: ID;
  submissionId: ID;
  /** `ai` = đề xuất tự động, `teacher` = giảng viên chỉnh, `final` = chốt điểm */
  kind: 'ai' | 'teacher' | 'final';
  rubricScores: RubricScore[];
  totalScore: number;
  comment: string;
  byName: string;
  at: ISODateString;
}

export interface EssayPrecheckCheck {
  id: string;
  category: 'length' | 'structure' | 'keywords' | 'references' | 'format';
  label: string;
  passed: boolean;
  detail: string;
  /** Trọng số của tiêu chí tự kiểm tra */
  weight: number;
  /** Điểm đạt được (0..weight) */
  score: number;
}

export interface EssayPrecheckResult {
  submissionId?: ID;
  wordCount: number;
  checks: EssayPrecheckCheck[];
  passedCount: number;
  totalCount: number;
  /** 0-100 */
  score: number;
  /** Điểm gợi ý (tham khảo, KHÔNG phải điểm chính thức) */
  suggestedScore: number;
  ranAt: ISODateString;
}

export interface EssayAiFeedback {
  id: ID;
  submissionId: ID;
  summary: string;
  strengths: string[];
  improvements: string[];
  rubricScores: RubricScore[];
  /** Điểm tham khảo do AI (0..maxScore) */
  overallScore: number;
  suggestions: Array<{ title: string; detail: string; documentId?: ID }>;
  plagiarismRisk: number;
  fromCache: boolean;
  tokensUsed: number;
  billed: boolean;
  /** Hết lượt AI trong ngày ⇒ chỉ hiển thị phần tự kiểm tra miễn phí */
  outOfQuota?: boolean;
  quotaRemaining: number;
  createdAt: ISODateString;
}

export interface EssaySubmission {
  id: ID;
  assignmentId: ID;
  assignmentTitle: string;
  courseId: ID;
  courseName: string;
  userId: ID;
  userName: string;
  /** Phiên bản nộp (tăng dần khi nộp lại) */
  version: number;
  content: string;
  wordCount: number;
  attachments: EssayAttachment[];
  /** Kết quả tự kiểm tra miễn phí lần nộp gần nhất */
  precheck?: EssayPrecheckResult;
  submittedAt: ISODateString;
  updatedAt: ISODateString;
  status: EssaySubmissionStatus;
  /** Điểm chính thức do giảng viên chốt */
  score?: number;
  maxScore: number;
  rubricScores: RubricScore[];
  aiFeedback?: EssayAiFeedback;
  overallComment?: string;
  gradedByName?: string;
  gradedAt?: ISODateString;
  /** Giảng viên đã chỉnh điểm AI hay chưa */
  teacherAdjusted: boolean;
  /** Lịch sử chấm */
  gradeHistory: EssayGradeRevision[];
  /** Đã được giảng viên mở lại để chấm lại / cho nộp lại */
  reopened: boolean;
}

export interface SaveEssayDraftPayload {
  assignmentId: ID;
  content: string;
  attachmentIds?: ID[];
}

export interface SubmitEssayPayload {
  assignmentId: ID;
  content: string;
  attachmentIds?: ID[];
  /** Yêu cầu phản hồi AI ngay khi nộp (tốn 1 lượt) */
  requestAiFeedback: boolean;
}

export interface RequestEssayFeedbackPayload {
  submissionId: ID;
  /** Người dùng xác nhận tốn 1 lượt AI */
  confirmCost: boolean;
}

export interface GradeEssayPayload {
  submissionId: ID;
  rubricScores: RubricScore[];
  overallComment: string;
  finalScore: number;
}

export interface EssayFilters {
  courseId?: ID | 'all';
  status?: 'all' | 'not-submitted' | 'submitted' | 'graded';
  search?: string;
  sortBy?: 'due' | 'recent' | 'score';
}

/** Mục danh sách bài tự luận kèm trạng thái nộp của người dùng hiện tại */
export interface EssayListItem extends Essay {
  /** Số bài đã nộp của người dùng (0 = chưa nộp) */
  submissionCount: number;
  latestSubmissionId?: ID;
  latestStatus?: EssaySubmissionStatus;
  /** Trạng thái hiển thị cho sinh viên */
  progressStatus: 'not-submitted' | 'submitted' | 'graded';
  /** Điểm chính thức (nếu đã chốt) */
  score?: number;
  isOverdue: boolean;
  daysLeft: number;
  /** Trích đoạn đề bài (dùng hiển thị thẻ trong danh sách giảng viên) */
  promptSnippet?: string;
  /** Thời hạn nộp bài (alias của dueDate để tương thích UI) */
  deadline?: ISODateString;
  /** Số tiêu chí trong rubric */
  rubricCriteriaCount?: number;
}

/** Mục hàng đợi duyệt của giảng viên */
export interface EssayReviewItem {
  submissionId: ID;
  assignmentId: ID;
  assignmentTitle: string;
  courseId: ID;
  courseName: string;
  studentId: ID;
  studentName: string;
  studentCode: string;
  className: string;
  version: number;
  wordCount: number;
  submittedAt: ISODateString;
  status: EssaySubmissionStatus;
  /** Điểm AI đề xuất (tham khảo) */
  aiScore?: number;
  /** Điểm giảng viên đã chốt (nếu có) */
  finalScore?: number;
  hasAttachment: boolean;
}

/* ============================ BÍ DANH THEO TÊN ĐẶC TẢ ============================ */

/** Tên gọi trong đặc tả mốc 5 (cùng một kiểu dữ liệu) */
export type ProblemLanguage = CodeLanguage;
export type StarterCode = CodeProblemStarterCode;
export type TestCase = CodeTestCase;
export type CodingProblem = CodeProblem;
export type Submission = CodeSubmission;
export type CodeHintUsage = HintUsage;
export type EssayAssignment = Essay;
export type EssayFeedback = EssayAiFeedback;
