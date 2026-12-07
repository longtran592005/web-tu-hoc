import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render-with-providers';
import { OnboardingWizard } from '../onboarding-wizard';
import { CurriculumRoadmapView } from '../curriculum-roadmap-view';
import { RoadmapReturnBanner } from '@/components/layout/roadmap-return-banner';

// Mock next/navigation
const mockSearchParams = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useSearchParams: () => mockSearchParams,
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  Link: ({ href, children, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe('Giao diện Khởi tạo & Lộ trình học (CURRICULUM-1)', () => {
  it('OnboardingWizard: hiển thị 12 lĩnh vực và thông báo nội dung mẫu do AI soạn', async () => {
    renderWithProviders(<OnboardingWizard />);

    // Nhãn quy định bắt buộc
    expect(
      screen.getByText('Nội dung mẫu do AI soạn theo chương trình chuẩn, chưa được giảng viên duyệt')
    ).toBeInTheDocument();

    // Tiêu đề bước 1
    expect(screen.getByText('Thiết lập Lộ trình Học tập')).toBeInTheDocument();
    expect(screen.getByText('1. Chọn Lĩnh vực')).toBeInTheDocument();

    // Danh sách 12 lĩnh vực chuẩn
    await waitFor(() => {
      expect(screen.getByText('Phát triển Web Fullstack')).toBeInTheDocument();
      expect(screen.getByText('Trí tuệ nhân tạo & Machine Learning')).toBeInTheDocument();
      expect(screen.getByText('An toàn thông tin')).toBeInTheDocument();
    });
  });

  it('OnboardingWizard: chọn lĩnh vực và chuyển sang bước 2 tự đánh giá', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OnboardingWizard />);

    await waitFor(() => {
      expect(screen.getByText('Phát triển Web Fullstack')).toBeInTheDocument();
    });

    // Bấm chọn lĩnh vực Web
    const webCard = screen.getByText('Phát triển Web Fullstack');
    await user.click(webCard);

    // Bấm Tiếp tục
    const nextBtn = screen.getByRole('button', { name: /tiếp tục/i });
    expect(nextBtn).toBeEnabled();
    await user.click(nextBtn);

    // Bước 2: Tự đánh giá
    await waitFor(() => {
      expect(screen.getByText('Tự đánh giá & Kế hoạch thời gian')).toBeInTheDocument();
      expect(screen.getByText('Người mới hoàn toàn')).toBeInTheDocument();
      expect(screen.getByText('Đã biết cơ bản')).toBeInTheDocument();
    });
  });

  it('CurriculumRoadmapView: hiển thị đúng thứ tự 5 mục học theo tuần', async () => {
    renderWithProviders(<CurriculumRoadmapView initialWeekNo={1} />);

    // Đợi tải thông tin tuần
    await waitFor(() => {
      expect(screen.getByText(/Nội dung học theo trình tự tuần/i)).toBeInTheDocument();
    });

    // Thứ tự 5 mục bắt buộc:
    // 1. BÀI GIẢNG -> 2. FLASHCARD -> 3. TRẮC NGHIỆM -> 4. LUYỆN CODE / LAB -> 5. TỰ LUẬN
    expect(screen.getByText(/1\. BÀI GIẢNG/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. FLASHCARD/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. TRẮC NGHIỆM/i)).toBeInTheDocument();
    expect(screen.getByText(/4\. LUYỆN CODE/i)).toBeInTheDocument();
    expect(screen.getByText(/5\. TỰ LUẬN/i)).toBeInTheDocument();
  });

  it('CUR-3: hiển thị học liệu làm trục chính (Phần A >= 60%), ôn tập xen kẽ (Phần B), có nút Tạo lại lộ trình và không có cụm Bạn còn yếu', async () => {
    renderWithProviders(<CurriculumRoadmapView initialWeekNo={1} />);

    await waitFor(() => {
      expect(screen.getByText(/Phần A: Học liệu lý thuyết/i)).toBeInTheDocument();
      expect(screen.getByText(/Phần B: Ôn tập xen kẽ/i)).toBeInTheDocument();
    });

    // Nút tạo lại lộ trình
    expect(screen.getByRole('button', { name: /Tạo lại lộ trình/i })).toBeInTheDocument();

    // Huy hiệu tỷ lệ học liệu
    expect(screen.getByText(/Chuẩn học liệu ≥ 60%/i)).toBeInTheDocument();

    // KHÔNG chứa cụm từ bị cấm
    expect(screen.queryByText(/Bạn còn yếu ở khái niệm này/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/roadmap\.tune/i)).not.toBeInTheDocument();
  });

  it('RoadmapReturnBanner: hiển thị khi có tham số from=roadmap và ẩn khi không có', () => {
    // Trường hợp 1: Không có from=roadmap
    mockSearchParams.delete('from');
    const { rerender } = renderWithProviders(<RoadmapReturnBanner />);
    expect(screen.queryByText(/Lộ trình học/i)).not.toBeInTheDocument();

    // Trường hợp 2: Có from=roadmap
    mockSearchParams.set('from', 'roadmap');
    mockSearchParams.set('weekNo', '3');
    mockSearchParams.set('enrollmentId', 'enr_123');

    rerender(<RoadmapReturnBanner />);
    expect(screen.getByText(/Lộ trình học/i)).toBeInTheDocument();
    expect(screen.getByText(/Đang học nội dung thuộc/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /quay lại lộ trình/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /tuần kế/i })).toBeInTheDocument();
  });
});
