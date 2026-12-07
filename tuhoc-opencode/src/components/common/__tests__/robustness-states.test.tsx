import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/render-with-providers';
import { ErrorBoundary } from '../error-boundary';
import { EmptyState } from '../empty-state';
import { PageLoading } from '../skeletons';

/** Mốc 8b.4 — trạng thái rỗng/lỗi/khung xương phải có phản hồi rõ ràng. */

afterEach(() => {
  vi.restoreAllMocks();
});

function ThrowingWidget(): never {
  throw new Error('widget hỏng');
}

describe('trạng thái rỗng, lỗi và khung xương', () => {
  it('ErrorBoundary bắt lỗi widget và cho phép thử lại', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    renderWithProviders(
      <ErrorBoundary>
        <ThrowingWidget />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('widget hỏng')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /tải lại trang/i })).toBeInTheDocument();
  });

  it('EmptyState hiển thị tiêu đề, mô tả và hành động', () => {
    renderWithProviders(
      <EmptyState
        title="Chưa có dữ liệu"
        description="Hãy thêm học liệu đầu tiên."
        action={<button type="button">Thêm học liệu</button>}
      />,
    );

    expect(screen.getByText('Chưa có dữ liệu')).toBeInTheDocument();
    expect(screen.getByText('Hãy thêm học liệu đầu tiên.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thêm học liệu' })).toBeInTheDocument();
  });

  it('PageLoading đánh dấu vùng đang tải cho trình đọc màn hình', () => {
    const { container } = render(<PageLoading />);
    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
  });
});
