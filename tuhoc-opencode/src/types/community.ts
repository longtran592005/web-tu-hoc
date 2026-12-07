import type { DifficultyLevel, ID, ISODateString } from './common';

/* ============================ DIỄN ĐÀN HỎI ĐÁP ============================ */

export interface CommunityAuthor {
  id: ID;
  fullName: string;
  avatarUrl?: string;
  role: 'student' | 'teacher' | 'admin';
  className?: string;
  reputation: number;
  badges: number;
}

export interface ForumQuestion {
  id: ID;
  title: string;
  /** Nội dung Markdown, có thể chứa code block */
  content: string;
  courseId: ID;
  courseName: string;
  courseShortName: string;
  tags: string[];
  author: CommunityAuthor;
  createdAt: ISODateString;
  updatedAt: ISODateString;
  voteCount: number;
  viewCount: number;
  answerCount: number;
  commentCount: number;
  hasAcceptedAnswer: boolean;
  /** Câu trả lời đã được giảng viên xác nhận */
  teacherVerified: boolean;
  solved: boolean;
  pinned: boolean;
  userVote: 'up' | 'down' | null;
  isBookmarked: boolean;
  attachedDocumentId?: ID;
  attachedDocumentTitle?: string;
  /** Câu trả lời do AI gợi ý (đã lưu để dùng chung) */
  hasAiSuggestedAnswer: boolean;
  aiAnswerUsedCount: number;
  difficulty: DifficultyLevel;
}

export interface ForumAnswer {
  id: ID;
  questionId: ID;
  content: string;
  author: CommunityAuthor;
  createdAt: ISODateString;
  updatedAt: ISODateString;
  voteCount: number;
  isAccepted: boolean;
  isAiGenerated: boolean;
  isTeacherVerified: boolean;
  userVote: 'up' | 'down' | null;
  comments: ForumComment[];
  citations?: Array<{ documentId: ID; title: string; pageNumber?: number; timeSeconds?: number }>;
  editReason?: string;
}

export interface ForumComment {
  id: ID;
  answerId?: ID;
  questionId: ID;
  content: string;
  author: CommunityAuthor;
  createdAt: ISODateString;
  voteCount: number;
}

export interface ForumFilters {
  courseId?: ID | 'all';
  tag?: string | 'all';
  status?: 'all' | 'unanswered' | 'solved' | 'teacher-verified' | 'mine';
  sortBy?: 'recent' | 'votes' | 'answers' | 'views';
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface ForumQuestionDetail extends ForumQuestion {
  answers: ForumAnswer[];
  relatedQuestions: Array<{ id: ID; title: string; answerCount: number }>;
}

export interface CreateQuestionPayload {
  title: string;
  content: string;
  courseId: ID;
  tags: string[];
  attachedDocumentId?: ID;
}

export interface CreateAnswerPayload {
  questionId: ID;
  content: string;
  citations?: Array<{ documentId: ID; pageNumber?: number; timeSeconds?: number }>;
}

export interface VotePayload {
  targetId: ID;
  targetType: 'question' | 'answer' | 'comment';
  value: 'up' | 'down' | null;
}

export interface SuggestAiAnswerPayload {
  questionId: ID;
  /** Người dùng xác nhận tốn 1 lượt AI (kết quả lưu lại cho cả cộng đồng) */
  confirmCost: boolean;
}

/* ============================ NHÓM HỌC TẬP ============================ */

export interface StudyGroup {
  id: ID;
  name: string;
  description: string;
  courseId: ID;
  courseName: string;
  courseShortName: string;
  colorHex: string;
  owner: CommunityAuthor;
  memberCount: number;
  maxMembers: number;
  /** Trình độ mục tiêu của nhóm */
  level: 'beginner' | 'intermediate' | 'advanced' | 'mixed';
  goal: string;
  weeklyTargetMinutes: number;
  members: StudyGroupMember[];
  isMember: boolean;
  isPending: boolean;
  visibility: 'public' | 'private';
  createdAt: ISODateString;
  nextSessionAt?: ISODateString;
  challenge?: GroupChallenge;
  unreadMessages: number;
}

export interface StudyGroupMember {
  id: ID;
  user: CommunityAuthor;
  role: 'leader' | 'member';
  joinedAt: ISODateString;
  weeklyMinutes: number;
  completedTasks: number;
  online: boolean;
  matchScore?: number;
}

export interface GroupChallenge {
  id: ID;
  title: string;
  description: string;
  target: number;
  unit: string;
  current: number;
  endsAt: ISODateString;
  participants: number;
  rewardXp: number;
  joined: boolean;
}

export interface GroupMessage {
  id: ID;
  groupId: ID;
  author: CommunityAuthor;
  content: string;
  createdAt: ISODateString;
  attachments?: Array<{ name: string; url: string; type: string }>;
  mentions?: ID[];
}

export interface GroupFilters {
  courseId?: ID | 'all';
  level?: StudyGroup['level'] | 'all';
  search?: string;
  onlyMine?: boolean;
  onlyOpen?: boolean;
}

export interface CreateGroupPayload {
  name: string;
  description: string;
  courseId: ID;
  level: StudyGroup['level'];
  goal: string;
  weeklyTargetMinutes: number;
  maxMembers: number;
  visibility: StudyGroup['visibility'];
}

export interface StudyPartnerSuggestion {
  user: CommunityAuthor;
  matchScore: number;
  sharedCourses: string[];
  studyMinutes: number;
  level: number;
  reasons: string[];
  compatibilities: Array<{ label: string; value: number }>;
}

/* ============================ ĐÓNG GÓP TÀI LIỆU ============================ */

export interface Contribution {
  id: ID;
  documentId: ID;
  title: string;
  description: string;
  courseId: ID;
  courseName: string;
  contributor: CommunityAuthor;
  resourceType: string;
  fileUrl?: string;
  externalUrl?: string;
  status: 'pending' | 'approved' | 'rejected' | 'revision-requested';
  reviewNote?: string;
  reviewedBy?: CommunityAuthor;
  reviewedAt?: ISODateString;
  averageRating: number;
  ratingCount: number;
  downloadCount: number;
  createdAt: ISODateString;
  myRating?: number;
  reportedCount: number;
  tags: string[];
}

export interface RateContributionPayload {
  contributionId: ID;
  stars: number;
  comment?: string;
}

export interface ReportPayload {
  targetId: ID;
  targetType: 'contribution' | 'forum-question' | 'forum-answer' | 'group-message' | 'ai-answer' | 'user';
  reason: 'spam' | 'copyright' | 'inappropriate' | 'misinformation' | 'harassment' | 'other';
  description: string;
}

export interface ReportItem extends ReportPayload {
  id: ID;
  reporter: CommunityAuthor;
  targetTitle: string;
  createdAt: ISODateString;
  status: 'new' | 'reviewing' | 'resolved' | 'dismissed';
  handledBy?: string;
  resolutionNote?: string;
}

export interface ReviewContributionPayload {
  contributionId: ID;
  decision: 'approved' | 'rejected' | 'revision-requested';
  note: string;
  officialLevel?: 'required' | 'reference' | 'optional';
}

export interface CommunitySummary {
  myQuestions: number;
  myAnswers: number;
  acceptedAnswers: number;
  contributions: number;
  approvedContributions: number;
  reputation: number;
  reputationRank: string;
  groupsJoined: number;
  helpfulVotes: number;
  teacherVerifiedAnswers: number;
}

/* ============================ MỐC 6 — BỔ SUNG ============================ */

/** Bí danh: "bài đăng" diễn đàn = câu hỏi */
export type ForumPost = ForumQuestion;

/** Một thẻ (tag) của diễn đàn */
export interface ForumTag {
  id: ID;
  slug: string;
  name: string;
  description?: string;
  courseId?: ID;
  postCount: number;
}

/** Một phiếu bình chọn (mỗi người một phiếu, không tự vote bài của mình) */
export interface ForumVote {
  id: ID;
  targetId: ID;
  targetType: 'question' | 'answer' | 'comment';
  voterId: ID;
  value: 1 | -1;
  createdAt: ISODateString;
}

/** Bí danh: thành viên nhóm = `StudyGroupMember` */
export type GroupMember = StudyGroupMember;

/** Kết quả một lần duyệt đóng góp tài liệu */
export interface ContributionReview {
  id: ID;
  contributionId: ID;
  decision: 'approved' | 'rejected' | 'revision-requested';
  note: string;
  officialLevel: 'required' | 'reference' | 'optional';
  reviewerId: ID;
  reviewerName: string;
  createdAt: ISODateString;
}

/* ---------------------------- Payload mốc 6 ---------------------------- */

export interface CreateCommentPayload {
  questionId: ID;
  answerId?: ID;
  content: string;
}

export interface AcceptAnswerPayload {
  questionId: ID;
  answerId: ID;
}

export interface VerifyAnswerPayload {
  questionId: ID;
  answerId: ID;
  /** Bỏ xác nhận khi đã xác nhận */
  verified: boolean;
}

export interface CreateGroupMessagePayload {
  groupId: ID;
  content: string;
}

export interface JoinGroupPayload {
  groupId: ID;
  /** Nhóm "private" cần duyệt trưởng nhóm */
  request: boolean;
}

export interface CreateChallengePayload {
  groupId: ID;
  title: string;
  description: string;
  target: number;
  unit: string;
  endsAt: ISODateString;
  rewardXp: number;
}

export interface CreateContributionPayload {
  title: string;
  description: string;
  courseId: ID;
  resourceType: string;
  /** Nội dung ghi chú/tài liệu dạng Markdown */
  content: string;
  tags: string[];
  externalUrl?: string;
}

/** Bình chọn một nội dung (dùng cho diễn đàn, đóng góp) */
export interface VoteContributionPayload {
  contributionId: ID;
  value: 1 | -1;
}

/** Bí danh: bản ghi báo cáo vi phạm (từ hệ thống báo cáo gốc của mốc 1) */
export type ModerationReport = ReportItem;

/** Nhóm bạn học gợi ý (đã lọc quyền riêng tư) */
export interface StudyPartnerMatch {
  user: CommunityAuthor;
  score: number;
  reasons: string[];
  sharedCourses: string[];
  /** Chỉ hiện mức tổng quát, KHÔNG lộ điểm chi tiết */
  studySummary: 'newbie' | 'steady' | 'committed' | 'top';
  sameClass: boolean;
  optOut: boolean;
}
