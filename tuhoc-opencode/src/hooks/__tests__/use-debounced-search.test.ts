import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useDebouncedSearch } from '../use-debounced-search';

const replaceMock = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
  usePathname: () => '/code',
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => mockSearchParams,
}));

describe('useDebouncedSearch', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    replaceMock.mockReset();
    mockSearchParams = new URLSearchParams('q=initial&page=3');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('khởi tạo từ URL query, debounce và reset page=1 khi đồng bộ URL', () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedSearch({ delayMs: 200, onDebouncedChange: onChange }),
    );

    expect(result.current.query).toBe('initial');
    expect(result.current.debouncedQuery).toBe('initial');

    act(() => {
      result.current.setQuery('ngoi sao');
    });
    expect(result.current.query).toBe('ngoi sao');
    expect(result.current.debouncedQuery).toBe('initial');

    act(() => {
      vi.advanceTimersByTime(210);
    });
    expect(result.current.debouncedQuery).toBe('ngoi sao');
    expect(onChange).toHaveBeenCalledWith('ngoi sao');
    expect(replaceMock).toHaveBeenCalledWith('/code?q=ngoi+sao&page=1', { scroll: false });

    act(() => {
      result.current.clear();
    });
    expect(result.current.query).toBe('');
    expect(result.current.debouncedQuery).toBe('');
  });
});
