import { env } from '@/lib/env';
import { http } from './http-client';
import { mockSearchService } from './mock/search.mock';
import type { GlobalSearchResponse, SearchHistoryItem } from '@/types';

export interface SearchService {
  query(text: string, mode?: 'keyword' | 'semantic'): Promise<GlobalSearchResponse>;
  history(): Promise<SearchHistoryItem[]>;
  clearHistory(): Promise<void>;
}

export const httpSearchService: SearchService = {
  query: (text, mode) => http.get<GlobalSearchResponse>('/search', { query: { q: text, mode } }),
  history: () => http.get<SearchHistoryItem[]>('/search/history'),
  clearHistory: () => http.delete<void>('/search/history'),
};

export const searchService: SearchService = env.useMock ? mockSearchService : httpSearchService;

export { mockSearchService };
