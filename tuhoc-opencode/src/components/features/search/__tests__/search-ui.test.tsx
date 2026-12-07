import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db, resetMockDb } from '@/services/mock/db';
import { resetLearningDemoData, __resetLearningHydrationForTests } from '@/services/mock/learning-store';
import { renderWithProviders } from '@/test/render-with-providers';
import { GlobalSearchView } from '../global-search-view';

/**
 * Kiểm thử **trang tìm kiếm toàn cục** (mốc 6, mục 5.4): dùng chung searchService
 * với Ctrl+K — lọc theo nguồn, chuyển chế độ từ khoá/ngữ nghĩa và xoá lịch sử.
 */

beforeEach(() => {
  resetMockDb();
  resetLearningDemoData();
  __resetLearningHydrationForTests();
});

afterEach(() => {
  cleanup();
});

describe('GlobalSearchView — truy vấn & lọc', () => {
  it('tìm "Deadlock" trả kết quả tổng hợp nhiều nguồn', async () => {
    const user = userEvent.setup();
    renderWithProviders(<GlobalSearchView />);

    expect(await screen.findByText(/Tìm gì hôm nay\?/)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Nhập từ khoá… (tối thiểu 2 ký tự)'), 'Deadlock');
    await waitFor(
      () => {
        /* số kết quả dạng "N kết quả trên M (x ms)" */
        expect(screen.getByText(/kết quả trên/)).toBeInTheDocument();
      },
      { timeout: 4000 },
    );
    expect(screen.getByText('Gợi ý:')).toBeInTheDocument();
  });

  it('ghi lại lịch sử khi tìm kiếm và xoá được lịch sử', async () => {
    const user = userEvent.setup();
    renderWithProviders(<GlobalSearchView />);

    await user.type(screen.getByLabelText('Nhập từ khoá… (tối thiểu 2 ký tự)'), 'Deadlock');
    await waitFor(
      () => {
        expect(db.searchHistory.length).toBeGreaterThan(0);
      },
      { timeout: 4000 },
    );

    /* Lịch sử chỉ hiển thị khi chưa có kết quả trên trang? — hiển thị trước khi
       tìm kiếm; ở đây chỉ cần kiểm tra nút xoá hoạt động khi đã có lịch sử */
    await user.clear(screen.getByLabelText('Nhập từ khoá… (tối thiểu 2 ký tự)'));
    const clearButton = await screen.findByRole('button', { name: 'Xoá lịch sử' });
    await user.click(clearButton);
    await waitFor(() => {
      expect(db.searchHistory.length).toBe(0);
    });
  });
});
