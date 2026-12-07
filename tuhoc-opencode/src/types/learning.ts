import type { DifficultyLevel, ID, ISODateString } from './common';

/**
 * Kiến thức nền dùng chung cho **mốc 4** (học tập thích ứng).
 *
 * Khái niệm "chủ đề" (`Concept`) là **khoá nối** giữa mọi hoạt động học:
 * câu hỏi trắc nghiệm, flashcard, tài liệu, video, bài code (mốc 5) và lộ trình
 * đều trỏ tới `conceptId`. Nhờ vậy hệ thống tính được mức thành thạo, phát hiện
 * lỗ hổng kiến thức và gợi ý ôn tập mà **không cần gọi AI**.
 */

/* ============================ KHÁI NIỆM & QUAN HỆ ============================ */

/** Quan hệ giữa hai khái niệm */
export type ConceptRelationKind = 'prerequisite' | 'related' | 'contains';

export interface Concept {
  id: ID;
  /** Mã ngắn, ví dụ "dsa-bst" */
  slug: string;
  courseId: ID;
  courseName: string;
  courseShortName: string;
  /** Tên tiếng Việt hiển thị mặc định */
  name: string;
  /** Tên tiếng Anh (hiển thị khi chuyển ngôn ngữ) */
  nameEn: string;
  description: string;
  /** Chương chứa khái niệm (nếu có) */
  chapterId?: ID;
  difficulty: DifficultyLevel;
  /** Số phút trung bình để nắm khái niệm này */
  estimatedMinutes: number;
  /** Tài liệu/video minh hoạ cho khái niệm */
  documentIds: ID[];
  /** Bộ thẻ flashcard gắn với khái niệm */
  deckIds: ID[];
  /** Điểm số dùng cho thuật toán xếp hạng (không đổi theo thời gian) */
  weight: number;
  tags: string[];
}

/** Mốc 7b.1: gán học liệu vào các khái niệm của sơ đồ kiến thức (quan hệ nhiều-nhiều) */
export interface SetDocumentConceptsPayload {
  documentId: ID;
  conceptIds: ID[];
}

export interface ConceptRelation {  source: ID;
  target: ID;
  kind: ConceptRelationKind;
  label: string;
}

/** Node hiển thị trên sơ đồ kiến thức (React Flow) */
export interface ConceptNode extends Record<string, unknown> {
  id: ID;
  label: string;
  courseId: ID;
  courseName: string;
  courseShortName: string;
  colorHex: string;
  mastery: MasteryLevel;
  masteryScore: number;
  difficulty: DifficultyLevel;
  estimatedMinutes: number;
  /** Số khái niệm phụ thuộc vào khái niệm này */
  dependents: number;
  /** Khái niệm tiên quyết chưa vững đang chặn đường tới node này */
  blockedBy: ID[];
  isGap: boolean;
}

/** Edge hiển thị trên sơ đồ kiến thức */
export interface ConceptEdge extends Record<string, unknown> {
  id: ID;
  source: ID;
  target: ID;
  kind: ConceptRelationKind;
  label: string;
}

/* ============================ MỨC THÀNH THẠO ============================ */

export type MasteryLevel = 'not-started' | 'learning' | 'strong' | 'weak';

/** Bằng chứng dùng để suy ra mức thành thạo của một khái niệm */
export interface MasteryEvidence {
  /** Độ chính xác trắc nghiệm gần đây (0-1), đã có trọng số theo thời gian */
  quizAccuracy: number;
  /** Số câu trắc nghiệm đã làm cho khái niệm này */
  quizAttempts: number;
  /** Điểm bài kiểm tra đầu vào (0-1), undefined nếu chưa làm */
  placementScore?: number;
  /** Tỉ lệ thẻ ôn thành công (0-1) */
  flashcardRetention: number;
  /** Số lượt ôn thẻ */
  flashcardReviews: number;
  /** Tỉ lệ học liệu (tài liệu/video) đã học xong (0-1) */
  coverageRatio: number;
  /** Tỉ lệ bài code đã đạt (0-1) — mốc 5 */
  codeSolvedRatio?: number;
  /** Số lần nộp bài code cho khái niệm này — mốc 5 */
  codeAttempts?: number;
  /** Đã từng xem lời giải ở khái niệm này (bị trừ trọng số) — mốc 5 */
  codeSolutionViewed?: boolean;
  /** Lần tương tác gần nhất với khái niệm */
  lastActivityAt?: ISODateString;
}

export interface ConceptMastery {
  conceptId: ID;
  level: MasteryLevel;
  /** 0-100, càng cao càng vững */
  score: number;
  evidence: MasteryEvidence;
  /** Yếu tố nào kéo điểm xuống (hiển thị cho người học) */
  weakSignals: string[];
  computedAt: ISODateString;
}

/* ============================ SỰ KIỆN HỌC TẬP ============================ */

/**
 * Loại sự kiện học tập. Mốc 6 (trò chơi hoá) sẽ lắng nghe các sự kiện này để
 * cộng XP; **mốc 4 không tự cộng XP** — chỉ phát sự kiện.
 */
export type LearningEventType =
  | 'flashcard-review'
  | 'flashcard-session-complete'
  | 'quiz-submit'
  | 'placement-complete'
  | 'roadmap-item-complete'
  | 'roadmap-generated'
  | 'career-survey-complete'
  /* ---------------------------- Mốc 5: luyện code ---------------------------- */
  | 'code-run'
  | 'code-submit'
  | 'code-solved'
  | 'code-hint'
  | 'code-solution-view'
  | 'code-ai-explain'
  /* ------------------------ Mốc 5: bài tự luận / báo cáo ------------------------ */
  | 'essay-submit'
  | 'essay-precheck'
  | 'essay-ai-feedback'
  | 'essay-graded'
  /* ------------------------- Mốc 6: cộng đồng & công cụ ------------------------- */
  | 'forum-question-posted'
  | 'forum-answer-posted'
  | 'forum-accepted'
  | 'forum-teacher-verified'
  | 'contribution-submitted'
  | 'contribution-approved'
  | 'contribution-rejected'
  | 'group-joined'
  | 'pomodoro-complete';

export interface LearningEvent {
  id: ID;
  type: LearningEventType;
  userId: ID;
  courseId?: ID;
  conceptIds: ID[];
  /** Số phút học hiệu quả gắn với sự kiện (nếu có) */
  minutes?: number;
  /** Dữ liệu chi tiết tuỳ loại sự kiện */
  payload: Record<string, string | number | boolean | null>;
  occurredAt: ISODateString;
  /** Đã được mốc 6 xử lý để cộng XP chưa */
  processed: boolean;
}

export interface EmitLearningEventInput {
  type: LearningEventType;
  courseId?: ID;
  conceptIds?: ID[];
  minutes?: number;
  payload?: Record<string, string | number | boolean | null>;
}

/* ============================ SƠ ĐỒ KIẾN THỨC ============================ */

/** Đồ thị khái niệm sẵn sàng cho React Flow (đã có toạ độ bố cục theo tầng) */
export interface KnowledgeGraph {
  nodes: Array<{ id: ID; position: { x: number; y: number }; data: ConceptNode; type?: string }>;
  edges: Array<{ id: ID; source: ID; target: ID; data: Omit<ConceptEdge, 'id' | 'source' | 'target'>; type?: string }>;
}

/** Chi tiết một khái niệm khi bấm vào node */
export interface KnowledgeNodeDetail {
  nodeId: ID;
  node: ConceptNode;
  description: string;
  mastery: ConceptMastery;
  relatedDocuments: Array<{ id: ID; title: string; type: string; minutes: number; progressPercent: number }>;
  relatedDecks: Array<{ id: ID; name: string; cardCount: number; dueCount: number }>;
  /** Khái niệm phải học trước */
  prerequisites: Array<{ nodeId: ID; label: string; mastery: MasteryLevel; masteryScore: number }>;
  /** Khái niệm mở ra sau khi vững khái niệm này */
  unlocks: Array<{ nodeId: ID; label: string; mastery: MasteryLevel; masteryScore: number }>;
  studyPlan: Array<{ order: number; title: string; type: string; minutes: number; href?: string }>;
  estimatedMinutes: number;
}

/** Tổng hợp lỗ hổng kiến thức và thứ tự vá đề xuất */
export interface KnowledgeGapSummary {
  totalNodes: number;
  strongCount: number;
  learningCount: number;
  weakCount: number;
  notStartedCount: number;
  /** Danh sách khái niệm yếu/chưa học có ảnh hưởng lớn */
  gaps: Array<{
    nodeId: ID;
    label: string;
    courseName: string;
    masteryScore: number;
    /** 0-100: số khái niệm bị chặn (trực tiếp và gián tiếp) */
    impactScore: number;
    blockedCount: number;
  }>;
  /** Thứ tự nên vá trước (đã tôn trọng quan hệ tiên quyết) */
  recommendedOrder: Array<{ nodeId: ID; label: string; reason: string; minutes: number }>;
  /** Đường đi từ khái niệm đích ngược về các lỗ hổng (chế độ "Lỗ hổng kiến thức") */
  path?: { targetId: ID; nodeIds: ID[]; blockedNodeIds: ID[] };
}

/** Lọc đồ thị kiến thức theo môn/mức thành thạo/khoá */
export interface KnowledgeGraphFilters {
  courseId?: ID | 'all';
  mastery?: MasteryLevel | 'all';
  search?: string;
  onlyGaps?: boolean;
}
