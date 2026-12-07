'use client';

import { useQuery } from '@tanstack/react-query';
import { AI_SIMILAR, QUERY_STALE_TIME } from '@/lib/constants';
import { aiService, type AdvisorQuickSuggestion, type SimilarQuestionOptions } from '@/services';
import { useDebounce } from './use-debounce';

export interface UseQuickSuggestionsOptions extends SimilarQuestionOptions {
  /** Tắt gợi ý (ví dụ khi đang phát streaming) */
  enabled?: boolean;
}

/**
 * Gợi ý câu hỏi tương tự NGAY KHI người dùng gõ (mốc 3, mục 7).
 *
 * Chờ ~400ms sau lần gõ cuối và chỉ chạy khi câu dài từ 8 ký tự trở lên.
 * Xem gợi ý là miễn phí: đây là FAQ/cache/diễn đàn chứ không gọi model.
 */
export function useQuickSuggestions(
  question: string,
  options: UseQuickSuggestionsOptions = {},
): AdvisorQuickSuggestion[] {
  const { enabled = true, ...rest } = options;
  const debounced = useDebounce(question, AI_SIMILAR.debounceMs);
  const active = enabled && debounced.trim().length >= AI_SIMILAR.minChars;

  const { data } = useQuery({
    queryKey: [
      'ai',
      'quick-suggestions',
      debounced.trim(),
      rest.mode ?? 'any',
      rest.scope?.scope ?? 'any',
      rest.courseId ?? 'any',
    ],
    queryFn: () => aiService.findQuickSuggestions(debounced, rest),
    enabled: active,
    staleTime: QUERY_STALE_TIME.medium,
  });

  return data ?? [];
}
