import { env } from '@/lib/env';
import { http } from './http-client';
import { mockForumService } from './mock/forum.mock';
import type {
  CreateAnswerPayload,
  CreateQuestionPayload,
  ForumAnswer,
  ForumFilters,
  ForumQuestion,
  ForumQuestionDetail,
  ForumTag,
  Paginated,
  VotePayload,
} from '@/types';

export interface SuggestAiAnswerResult {
  answer: ForumAnswer;
  /** Lượt AI đã trừ (billed) */
  billed: boolean;
  remaining: number;
}

export interface ForumService {
  getTags(): Promise<ForumTag[]>;
  listQuestions(filters: ForumFilters): Promise<Paginated<ForumQuestion>>;
  getQuestion(id: string): Promise<ForumQuestionDetail>;
  /** Gợi ý câu hỏi tương tự khi đang đặt câu hỏi (demo trước khi đăng) */
  similarQuestions(title: string, courseId?: string): Promise<Array<{ id: string; title: string; score: number }>>;
  createQuestion(payload: CreateQuestionPayload): Promise<ForumQuestion>;
  createAnswer(payload: CreateAnswerPayload): Promise<ForumAnswer>;
  vote(payload: VotePayload): Promise<{ voteCount: number; userVote: 'up' | 'down' | null }>;
  acceptAnswer(questionId: string, answerId: string): Promise<{ question: ForumQuestion; answers: ForumAnswer[] }>;
  /** Gợi ý câu trả lời bằng AI — tốn 1 lượt AI (mốc 3) */
  suggestAiAnswer(questionId: string): Promise<SuggestAiAnswerResult>;
}

export const httpForumService: ForumService = {
  getTags: () => http.get<ForumTag[]>('/forum/tags'),
  listQuestions: (filters) => http.get<Paginated<ForumQuestion>>('/forum/questions', { query: { ...filters } }),
  getQuestion: (id) => http.get<ForumQuestionDetail>(`/forum/questions/${id}`),
  similarQuestions: (title, courseId) => http.get<Array<{ id: string; title: string; score: number }>>('/forum/questions/similar', { query: { title, courseId } }),
  createQuestion: (payload) => http.post<ForumQuestion>('/forum/questions', payload),
  createAnswer: (payload) => http.post<ForumAnswer>('/forum/answers', payload),
  vote: (payload) => http.post<{ voteCount: number; userVote: 'up' | 'down' | null }>('/forum/votes', payload),
  acceptAnswer: (questionId, answerId) => http.post<{ question: ForumQuestion; answers: ForumAnswer[] }>(`/forum/questions/${questionId}/accept/${answerId}`),
  suggestAiAnswer: (questionId) => http.post<SuggestAiAnswerResult>(`/forum/questions/${questionId}/ai-answer`),
};

export const forumService: ForumService = env.useMock ? mockForumService : httpForumService;

export { mockForumService };
