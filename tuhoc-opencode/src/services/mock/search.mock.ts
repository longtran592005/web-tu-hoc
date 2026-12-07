import { MOCK_LATENCY, mockDelay } from './mock-utils';
import { db } from './db';
import { ensureLearningHydrated, persistLearning } from './learning-store';
import { rankResults } from '@/lib/search-rank';
import type { GlobalSearchResponse, GlobalSearchResult, SearchEntityType, SearchHistoryItem } from '@/types';
import type { SearchService } from '../search.service';

/**
 * Mock **tìm kiếm toàn cục** (mốc 6, mục 7) cho phím tắt **Ctrl+K**.
 *
 * Nguồn dữ liệu xếp hạng bằng `lib/search-rank` (mok 6 thuần đã có test):
 * tài liệu/video, bộ thẻ flashcard, bài luyện code, câu hỏi diễn đàn, ghi chú
 * cá nhân, nhóm học, môn học. Lịch sử tìm kiếm lưu theo người dùng.
 */

interface Candidate extends Record<string, unknown> {
  id: string;
  title: string;
  subtitle: string;
  snippet: string;
  href: string;
  entityType: SearchEntityType;
  icon: string;
  updatedAt: string;
  popularity: number;
  isOfficial: boolean;
}

function buildCandidates(): Candidate[] {
  ensureLearningHydrated();

  const candidates: Candidate[] = [];

  for (const document of db.documents) {
    const isVideo = document.resourceType === 'video';
    candidates.push({
      id: document.id,
      title: document.title,
      subtitle: document.courseName ?? 'Tài liệu',
      snippet: document.description ?? '',
      href: `/${isVideo ? 'video' : 'documents'}/${document.id}`,
      entityType: isVideo ? 'video' : 'document',
      icon: isVideo ? 'video' : 'file-text',
      updatedAt: document.createdAt ?? '',
      popularity: Math.min(1, (document.viewCount ?? 0) / 200),
      isOfficial: document.source === 'school',
    });
  }

  for (const deck of db.decks) {
    candidates.push({
      id: deck.id,
      title: deck.name,
      subtitle: `Bộ thẻ · ${courseNameOf(deck.courseId)}`,
      snippet: deck.description ?? '',
      href: `/flashcards/${deck.id}`,
      entityType: 'flashcard',
      icon: 'layers',
      updatedAt: deck.updatedAt ?? '',
      popularity: Math.min(1, (db.flashcards.filter((card) => card.deckId === deck.id).length ?? 0) / 60),
      isOfficial: true,
    });
  }

  for (const problem of db.codeProblems) {
    candidates.push({
      id: problem.id,
      title: problem.title,
      subtitle: `Luyện code · ${problem.difficulty}`,
      snippet: problem.statement?.slice(0, 160) ?? '',
      href: `/code/${problem.id}`,
      entityType: 'code-problem',
      icon: 'code',
      updatedAt: '',
      popularity: 0.3,
      isOfficial: true,
    });
  }

  for (const question of db.forumThreads) {
    candidates.push({
      id: question.id,
      title: question.title,
      subtitle: `Diễn đàn · ${question.courseShortName}`,
      snippet: question.content.slice(0, 160),
      href: `/forum/${question.id}`,
      entityType: 'forum',
      icon: 'message-circle',
      updatedAt: question.updatedAt,
      popularity: Math.min(1, (question.voteCount + question.viewCount / 10) / 60),
      isOfficial: false,
    });
  }

  for (const note of db.notes.filter((item) => item.userId === db.currentUserId)) {
    candidates.push({
      id: note.id,
      title: note.title,
      subtitle: `Ghi chú · ${note.courseName ?? 'riêng tư'}`,
      snippet: note.content.slice(0, 160),
      href: `/notes?open=${note.id}`,
      entityType: 'note',
      icon: 'sticky-note',
      updatedAt: note.updatedAt,
      popularity: note.pinned ? 0.9 : 0.4,
      isOfficial: false,
    });
  }

  for (const group of db.studyGroups) {
    candidates.push({
      id: group.id,
      title: group.name,
      subtitle: `Nhóm học · ${group.courseShortName}`,
      snippet: group.description?.slice(0, 160) ?? '',
      href: `/groups/${group.id}`,
      entityType: 'group',
      icon: 'users',
      updatedAt: group.createdAt,
      popularity: Math.min(1, group.memberCount / group.maxMembers),
      isOfficial: false,
    });
  }

  for (const course of db.courses) {
    candidates.push({
      id: course.id,
      title: course.name,
      subtitle: `Môn học · ${course.shortName ?? ''}`,
      snippet: course.description ?? '',
      href: `/library?course=${course.id}`,
      entityType: 'course',
      icon: 'book-open',
      updatedAt: '',
      popularity: 0.2,
      isOfficial: true,
    });
  }

  return candidates;
}

function courseNameOf(courseId?: string): string {
  if (!courseId) return 'chưa gắn môn';
  return db.courses.find((course) => course.id === courseId)?.name ?? 'chưa gắn môn';
}

function toResult(candidate: Candidate, rank: { score: number; matchType: 'title' | 'keyword' | 'semantic' }): GlobalSearchResult {
  return {
    id: candidate.id,
    entityType: candidate.entityType,
    title: candidate.title,
    subtitle: candidate.subtitle,
    snippet: candidate.snippet,
    href: candidate.href,
    icon: candidate.icon,
    score: rank.score,
    matchType: rank.matchType,
    isOfficial: candidate.isOfficial,
  };
}

const GROUP_LABELS: Record<SearchEntityType, string> = {
  document: 'Tài liệu & slide',
  video: 'Video bài giảng',
  flashcard: 'Bộ thẻ flashcard',
  'code-problem': 'Bài luyện code',
  forum: 'Diễn đàn hỏi-đáp',
  note: 'Ghi chú của bạn',
  course: 'Môn học',
  group: 'Nhóm học tập',
  quiz: 'Bài kiểm tra',
};

function pushHistory(query: string, resultCount: number): void {
  const text = query.trim();
  if (!text) return;
  const duplicate = db.searchHistory.find((item) => item.query.toLowerCase() === text.toLowerCase());
  if (duplicate) {
    duplicate.searchedAt = new Date().toISOString();
    duplicate.resultCount = resultCount;
    return;
  }
  const entry: SearchHistoryItem = {
    id: `sh_${Date.now().toString(36)}`,
    query: text,
    mode: 'keyword',
    searchedAt: new Date().toISOString(),
    resultCount,
  };
  db.searchHistory = [entry, ...db.searchHistory].slice(0, 10);
}

export const mockSearchService: SearchService = {
  async query(text: string): Promise<GlobalSearchResponse> {
    await mockDelay(MOCK_LATENCY.fast);
    const started = Date.now();
    const trimmed = text.trim();
    if (!trimmed) {
      const history = [...db.searchHistory];
      return {
        results: [],
        grouped: [],
        total: 0,
        tookMs: 0,
        mode: 'keyword',
        suggestions: history.slice(0, 5).map((item) => item.query),
        quickLinks: [
          { label: 'Diễn đàn hỏi-đáp', href: '/forum' },
          { label: 'Nhóm học tập', href: '/groups' },
          { label: 'Ghi chú cá nhân', href: '/notes' },
          { label: 'Bảng thành tích', href: '/achievements' },
        ],
      };
    }

    const ranked = rankResults(trimmed, buildCandidates(), { limit: 24 }).map((item) => toResult(item.item, item));
    const grouped = Object.entries(
      ranked.reduce<Record<string, GlobalSearchResult[]>>((accumulator, result) => {
        accumulator[result.entityType] = [...(accumulator[result.entityType] ?? []), result];
        return accumulator;
      }, {}),
    ).map(([entityType, items]) => ({ entityType: entityType as SearchEntityType, label: GROUP_LABELS[entityType as SearchEntityType] ?? entityType, items }));

    pushHistory(trimmed, ranked.length);
    persistLearning();
    return {
      results: ranked,
      grouped,
      total: ranked.length,
      tookMs: Date.now() - started,
      mode: trimmed.split(/\s+/).length >= 2 ? 'semantic' : 'keyword',
      suggestions: db.searchHistory.filter((item) => item.query.toLowerCase().includes(trimmed.toLowerCase())).slice(0, 4).map((item) => item.query),
      quickLinks: [],
    };
  },

  async history(): Promise<SearchHistoryItem[]> {
    await mockDelay(MOCK_LATENCY.instant);
    ensureLearningHydrated();
    return [...db.searchHistory];
  },

  async clearHistory(): Promise<void> {
    await mockDelay(MOCK_LATENCY.instant);
    db.searchHistory = [];
    persistLearning();
  },
};
