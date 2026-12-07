import { MOCK_LATENCY, matchKeyword, mockDelay, sortItems } from './mock-utils';
import { AppError } from '@/lib/errors';
import { findSimilarForumQuestions, mergeSimilarSuggestions } from '@/lib/forum-similarity';
import { checkContentAllowed } from '@/lib/moderation';
import { db } from './db';
import { emitLearningEventFor, ensureLearningHydrated, makeId, persistLearning } from './learning-store';
import { authorOf } from './data/community';
import { spendAiCredits } from './ai.mock';
import type {
  CreateAnswerPayload,
  CreateQuestionPayload,
  ForumAnswer,
  ForumComment,
  ForumFilters,
  ForumQuestion,
  ForumQuestionDetail,
  ForumTag,
  Paginated,
  VotePayload,
} from '@/types';
import type { ForumService, SuggestAiAnswerResult } from '../forum.service';
import type { LearningEventType } from '@/types';

/**
 * Mock **diễn đàn hỏi-đáp** (mốc 6, mục 3).
 *
 * Dữ liệu dùng chung giữa mọi vai trò; việc đăng câu hỏi, trả lời, vote, chọn
 * đáp án đều ghi **sự kiện học tập** để động cơ XP (mục 1) tính thưởng đúng.
 */

function currentAuthor() {
  ensureLearningHydrated();
  return authorOf(db.currentUserId);
}

/** Ghi một sự kiện học tập (chưa processed — XP sẽ được cộng khi đọc) */
function emitEvent(type: LearningEventType, payload: Record<string, string | number | boolean>, userId?: string): void {
  emitLearningEventFor(type, payload, userId ? { userId } : undefined);
}

function paginate<T>(items: T[], page?: number, pageSize?: number): Paginated<T> {
  const size = pageSize ?? 20;
  const current = Math.min(Math.max(1, page ?? 1), Math.max(1, Math.ceil(items.length / size)));
  return {
    items: items.slice((current - 1) * size, current * size),
    page: current,
    pageSize: size,
    total: items.length,
    totalPages: Math.max(1, Math.ceil(items.length / size)),
  };
}

function filterQuestions(filters: ForumFilters): ForumQuestion[] {
  const mine = db.currentUserId;
  let items = [...db.forumThreads];

  if (filters.courseId && filters.courseId !== 'all') {
    items = items.filter((question) => question.courseId === filters.courseId);
  }
  if (filters.tag && filters.tag !== 'all') {
    items = items.filter((question) => question.tags.includes(filters.tag as string));
  }
  switch (filters.status) {
    case 'unanswered':
      items = items.filter((question) => question.answerCount === 0);
      break;
    case 'solved':
      items = items.filter((question) => question.solved);
      break;
    case 'teacher-verified':
      items = items.filter((question) => question.teacherVerified);
      break;
    case 'mine':
      items = items.filter((question) => question.author.id === mine);
      break;
    default:
      break;
  }
  if (filters.search?.trim()) {
    items = items.filter((question) => matchKeyword(question.title, filters.search) || matchKeyword(question.content, filters.search));
  }
  if (filters.sortBy === 'votes') items = sortItems(items, (a, b) => a.voteCount - b.voteCount, 'desc');
  else if (filters.sortBy === 'answers') items = sortItems(items, (a, b) => a.answerCount - b.answerCount, 'desc');
  else if (filters.sortBy === 'views') items = sortItems(items, (a, b) => a.viewCount - b.viewCount, 'desc');
  else items = sortItems(items, (a, b) => a.createdAt.localeCompare(b.createdAt), 'desc');

  /* Câu hỏi được ghim luôn đứng đầu */
  return [...items.filter((question) => question.pinned), ...items.filter((question) => !question.pinned)];
}

function answersOf(questionId: string): ForumAnswer[] {
  const items = db.forumAnswers.filter((answer) => answer.questionId === questionId);
  /* Đáp án được chấp nhận/giảng viên xác nhận đứng trước, sau đó theo vote */
  return sortItems(items, (a, b) => {
    const rankOf = (answer: ForumAnswer) => (answer.isAccepted ? 2 : answer.isTeacherVerified ? 1 : 0);
    if (rankOf(a) !== rankOf(b)) return rankOf(a) - rankOf(b);
    return a.voteCount - b.voteCount;
  }, 'desc');
}

function findQuestionOrThrow(id: string): ForumQuestion {
  const question = db.forumThreads.find((item) => item.id === id);
  if (!question) throw AppError.notFound('Không tìm thấy câu hỏi trên diễn đàn.');
  return question;
}

export const mockForumService: ForumService = {
  async getTags(): Promise<ForumTag[]> {
    await mockDelay(MOCK_LATENCY.fast);
    return [...db.forumTags];
  },

  async listQuestions(filters: ForumFilters): Promise<Paginated<ForumQuestion>> {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();
    return paginate(filterQuestions(filters), filters.page, filters.pageSize);
  },

  async getQuestion(id: string): Promise<ForumQuestionDetail> {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();
    const question = findQuestionOrThrow(id);
    question.viewCount += 1;
    const answers = answersOf(id);
    const related = mergeSimilarSuggestions(
      [findSimilarForumQuestions(question.title, db.forumThreads.filter((item) => item.id !== id), {
        limit: 6,
        threshold: 0.14,
      })],
      4,
    );
    persistLearning();
    return {
      ...question,
      answers,
      relatedQuestions: related.map((item) => {
        const target = db.forumThreads.find((thread) => thread.id === item.id);
        return { id: item.id, title: item.title, answerCount: target?.answerCount ?? 0 };
      }),
    };
  },

  async similarQuestions(title: string, courseId?: string) {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return findSimilarForumQuestions(
      title,
      db.forumThreads.map((question) => ({
        id: question.id,
        title: question.title,
        courseId: question.courseId,
        solved: question.solved,
        teacherVerified: question.teacherVerified,
      })),
      { limit: 4, threshold: 0.12, courseId },
    ).map((item) => ({ id: item.id, title: item.title, score: item.score }));
  },

  async createQuestion(payload: CreateQuestionPayload): Promise<ForumQuestion> {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();
    const check = checkContentAllowed({ title: payload.title, content: payload.content, minChars: 10, maxChars: 2000 });
    if (!check.ok) {
      throw check.reason === 'banned-word'
        ? AppError.validation(`Nội dung chứa từ khoá vi phạm quy chế: ${check.detail}.`)
        : check.reason === 'too-short'
          ? AppError.validation(`Câu hỏi cần ít nhất ${check.detail} ký tự.`)
          : AppError.validation(`Câu hỏi tối đa ${check.detail} ký tự.`);
    }
    const course = (() => {
      const thread = db.forumThreads.find((item) => item.courseId === payload.courseId);
      return thread ? { name: thread.courseName, short: thread.courseShortName } : undefined;
    })();
    const now = new Date().toISOString();
    const question: ForumQuestion = {
      id: makeId('q'),
      title: payload.title.trim(),
      content: payload.content,
      courseId: payload.courseId,
      courseName: course?.name ?? 'Môn học',
      courseShortName: course?.short ?? 'MH',
      tags: payload.tags,
      author: currentAuthor(),
      createdAt: now,
      updatedAt: now,
      voteCount: 0,
      viewCount: 1,
      answerCount: 0,
      commentCount: 0,
      hasAcceptedAnswer: false,
      teacherVerified: false,
      solved: false,
      pinned: false,
      userVote: null,
      isBookmarked: false,
      attachedDocumentId: payload.attachedDocumentId,
      attachedDocumentTitle: payload.attachedDocumentId
        ? db.documents.find((document) => document.id === payload.attachedDocumentId)?.title
        : undefined,
      hasAiSuggestedAnswer: false,
      aiAnswerUsedCount: 0,
      difficulty: 'medium',
    };
    db.forumThreads = [question, ...db.forumThreads];
    emitEvent('forum-question-posted', { itemId: question.id, courseId: question.courseId, title: question.title });
    persistLearning();
    return question;
  },

  async createAnswer(payload: CreateAnswerPayload): Promise<ForumAnswer> {
    await mockDelay(MOCK_LATENCY.normal);
    ensureLearningHydrated();
    const question = findQuestionOrThrow(payload.questionId);
    const check = checkContentAllowed({ content: payload.content, minChars: 12, maxChars: 4000 });
    if (!check.ok) {
      throw check.reason === 'banned-word'
        ? AppError.validation(`Nội dung chứa từ khoá vi phạm quy chế: ${check.detail}.`)
        : check.reason === 'too-short'
          ? AppError.validation('Câu trả lời cần ít nhất 12 ký tự.')
          : AppError.validation(`Câu trả lời tối đa ${check.detail} ký tự.`);
    }
    const now = new Date().toISOString();
    const author = currentAuthor();
    const answer: ForumAnswer = {
      id: makeId('as'),
      questionId: question.id,
      content: payload.content,
      author,
      createdAt: now,
      updatedAt: now,
      voteCount: 0,
      isAccepted: false,
      isAiGenerated: false,
      isTeacherVerified: author.role === 'teacher',
      userVote: null,
      comments: [],
      citations: payload.citations
        ?.filter((citation) => citation.documentId)
        .map((citation) => ({
          documentId: citation.documentId,
          title: db.documents.find((document) => document.id === citation.documentId)?.title ?? '',
          pageNumber: citation.pageNumber,
          timeSeconds: citation.timeSeconds,
        })),
    };
    if (answer.isTeacherVerified) question.teacherVerified = true;
    question.answerCount += 1;
    question.updatedAt = now;
    db.forumAnswers = [...db.forumAnswers, answer];
    emitEvent('forum-answer-posted', { itemId: answer.id, courseId: question.courseId });
    persistLearning();
    return answer;
  },

  async vote(payload: VotePayload): Promise<{ voteCount: number; userVote: 'up' | 'down' | null }> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    const value = payload.value === 'up' ? 1 : payload.value === 'down' ? -1 : 0;
    const existing = db.forumVotes.find(
      (vote) => vote.targetId === payload.targetId && vote.targetType === payload.targetType && vote.voterId === db.currentUserId,
    );

    const target = payload.targetType === 'question'
      ? db.forumThreads.find((item) => item.id === payload.targetId)
      : db.forumAnswers.find((item) => item.id === payload.targetId);
    if (!target) throw AppError.notFound('Không tìm thấy nội dung cần vote.');
    if (target.author.id === db.currentUserId) {
      throw AppError.forbidden('Bạn không thể tự bầu cho nội dung do chính mình viết.');
    }

    let delta = value;
    if (existing) delta = value - existing.value;
    if (delta !== 0) target.voteCount += delta;

    if (value === 0) {
      db.forumVotes = db.forumVotes.filter((vote) => vote !== existing);
    } else if (existing) {
      existing.value = value as 1 | -1;
      existing.createdAt = new Date().toISOString();
    } else {
      db.forumVotes = [
        ...db.forumVotes,
        { id: makeId('fv'), targetId: payload.targetId, targetType: payload.targetType, voterId: db.currentUserId, value: value as 1 | -1, createdAt: new Date().toISOString() },
      ];
    }

    const userVote = value === 0 ? null : (value as 1 | -1) === 1 ? 'up' : 'down';
    target.userVote = userVote;
    persistLearning();
    return { voteCount: target.voteCount, userVote };
  },

  async acceptAnswer(questionId: string, answerId: string): Promise<{ question: ForumQuestion; answers: ForumAnswer[] }> {
    await mockDelay(MOCK_LATENCY.fast);
    ensureLearningHydrated();
    const question = findQuestionOrThrow(questionId);
    if (question.author.id !== db.currentUserId) {
      throw AppError.forbidden('Chỉ người đặt câu hỏi mới được chọn đáp án.');
    }
    const answer = db.forumAnswers.find((item) => item.id === answerId && item.questionId === questionId);
    if (!answer) throw AppError.notFound('Không tìm thấy câu trả lời.');

    /* Điều chỉnh XP (mục 1): người hỏi KHÔNG được tự chọn câu trả lời của chính
       mình — thưởng chỉ trao cho người viết đáp án, hợp lệ từ câu trả lời của
       người khác. Đáp án AI không được chọn và không sinh XP. */
    if (answer.author.id === db.currentUserId) {
      throw AppError.validation('Không thể chọn đáp án do chính bạn viết — hãy chờ người khác trả lời.');
    }
    if (answer.isAiGenerated || answer.author.id === 'ai-assistant') {
      throw AppError.validation('Đáp án từ AI chỉ dùng để tham khảo, không thể chọn làm đáp án chính thức.');
    }

    const firstAccept = !db.forumAnswers.some((item) => item.questionId === questionId && item.isAccepted);
    db.forumAnswers.forEach((item) => {
      if (item.questionId === questionId) item.isAccepted = false;
    });
    answer.isAccepted = true;
    answer.updatedAt = new Date().toISOString();
    question.hasAcceptedAnswer = true;
    question.solved = true;
    question.updatedAt = answer.updatedAt;

    /* Người được chọn đáp án nhận 50 XP (một lần cho mỗi câu trả lời, mục 1) */
    if (firstAccept && !answer.isAiGenerated) {
      emitEvent('forum-accepted', { itemId: answer.id, questionId, difficulty: 'medium' }, answer.author.id);
      /* Thông báo cho tác giả đáp án (mục 8) */
      db.notifications = [
        {
          id: makeId('noti'),
          userId: answer.author.id,
          type: 'achievement',
          title: 'Câu trả lời của bạn được chọn',
          body: `Đáp án cho câu hỏi "${question.title}" vừa được chấp nhận — +50 XP.`,
          href: `/forum/${questionId}`,
          read: false,
          priority: 'normal',
          createdAt: new Date().toISOString(),
        },
        ...db.notifications,
      ];
    }
    persistLearning();
    return { question, answers: answersOf(questionId) };
  },

  async suggestAiAnswer(questionId: string): Promise<SuggestAiAnswerResult> {
    await mockDelay(MOCK_LATENCY.slow);
    ensureLearningHydrated();
    const question = findQuestionOrThrow(questionId);
    const spend = spendAiCredits(1, { feature: 'forum', note: `Gợi ý đáp án: ${question.title}` });
    if (!spend.billed) throw AppError.quota('Bạn đã hết lượt AI hôm nay — hãy thử tự trả lời hoặc quay lại sau.');

    const now = new Date().toISOString();
    const answer: ForumAnswer = {
      id: makeId('as'),
      questionId,
      content: `**Gợi ý từ AI (tham khảo, chưa kiểm chứng):** câu hỏi "${question.title}" thường được giải theo hướng ${question.tags.join(', ') || 'khái niệm lõi của môn'}. Bạn nên đọc lại tài liệu gắn với câu hỏi, thử tự trình bày từng bước rồi so với đáp án của giảng viên. Lượt AI đã tiêu 1/${spend.remaining + 1} — dữ liệu này được lưu lại để cả nhóm dùng chung.`,
      author: {
        id: 'ai-assistant',
        fullName: 'Trợ lý AI của trường',
        role: 'student',
        reputation: 0,
        badges: 0,
      },
      createdAt: now,
      updatedAt: now,
      voteCount: 0,
      isAccepted: false,
      isAiGenerated: true,
      isTeacherVerified: false,
      userVote: null,
      comments: [] as ForumComment[],
      citations: question.attachedDocumentId
        ? [{ documentId: question.attachedDocumentId, title: question.attachedDocumentTitle ?? '' }]
        : undefined,
    };
    db.forumAnswers = [...db.forumAnswers, answer];
    question.hasAiSuggestedAnswer = true;
    question.aiAnswerUsedCount += 1;
    question.updatedAt = now;
    persistLearning();
    return { answer, billed: spend.billed, remaining: spend.remaining };
  },
};
