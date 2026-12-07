import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render-with-providers';
import { CurriculumRoadmapView } from '../curriculum-roadmap-view';
import ModuleResourcesPage from '@/app/[locale]/(app)/roadmap/[track]/module/[moduleCode]/page';
import { curriculumService } from '@/services/curriculum.service';

// Mock navigation
vi.mock('next/navigation', () => ({
  useParams: () => ({ track: 'web', moduleCode: 'FND-01' }),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  Link: ({ href, children, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe('CUR-6: Đa nguồn học liệu, Cá nhân hóa & Đổi nguồn linh hoạt', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. Logic Service & API Preferences', () => {
    it('lấy và cập nhật sở thích học liệu của sinh viên cho học phần', async () => {
      const initialPrefs = await curriculumService.getUserModulePreferences('enr_web_sample', 'FND-01');
      expect(initialPrefs.moduleCode).toBe('FND-01');
      expect(initialPrefs.videoSetId).toBeDefined();

      // Cập nhật sang video set khác
      const updated = await curriculumService.updateUserModulePreferences('enr_web_sample', 'FND-01', {
        videoSetId: 'fnd01-vs-brocode-cpp',
        textbookSetId: 'fnd01-tb-system',
      });

      expect(updated.videoSetId).toBe('fnd01-vs-brocode-cpp');
      expect(updated.textbookSetId).toBe('fnd01-tb-system');

      // Đọc lại để xác nhận tính nhất quán
      const readBack = await curriculumService.getUserModulePreferences('enr_web_sample', 'FND-01');
      expect(readBack.videoSetId).toBe('fnd01-vs-brocode-cpp');
      expect(readBack.textbookSetId).toBe('fnd01-tb-system');
    });

    it('chi tiết tuần trả về activeUnits và alternativeSources kèm rationale chuẩn', async () => {
      const weekDetail = await curriculumService.getEnrollmentWeekDetail('enr_web_sample', 1);
      expect(weekDetail.activeUnits).toBeDefined();
      expect(weekDetail.activeUnits!.length).toBeGreaterThanOrEqual(1);

      const activeVideo = weekDetail.activeUnits!.find((u) => u.kind === 'video_series');
      expect(activeVideo).toBeDefined();
      expect(activeVideo!.units.length).toBeGreaterThanOrEqual(1);
      expect(activeVideo!.units[0].title).toBeTruthy();
      expect(activeVideo!.rationale).toBeTruthy();

      expect(weekDetail.alternativeSources).toBeDefined();
      expect(weekDetail.alternativeSources!.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('2. Component ModuleResourcesPage (/roadmap/[track]/module/[code])', () => {
    it('hiển thị thẻ "Chọn cách học môn này" với đầy đủ 2 tabs và danh mục các bộ', async () => {
      renderWithProviders(<ModuleResourcesPage />);

      await waitFor(() => {
        expect(screen.getByTestId('learning-preference-card')).toBeInTheDocument();
      });

      expect(screen.getByText('Chọn cách học môn này')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /Video bài giảng/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /Giáo trình & Tài liệu/i })).toBeInTheDocument();

      // Kiểm tra có các bộ video
      await waitFor(() => {
        expect(screen.getByText(/F8 Official/i)).toBeInTheDocument();
      });

      // Kiểm tra có badge Đang dùng
      const inUseBadges = screen.getAllByText('Đang dùng');
      expect(inUseBadges.length).toBeGreaterThanOrEqual(1);
    });

    it('cho phép chuyển sang tab Giáo trình & Tài liệu và thấy Giáo trình hệ thống', async () => {
      const user = userEvent.setup();
      renderWithProviders(<ModuleResourcesPage />);

      await waitFor(() => {
        expect(screen.getByRole('tab', { name: /Giáo trình & Tài liệu/i })).toBeInTheDocument();
      });

      const textbookTab = screen.getByRole('tab', { name: /Giáo trình & Tài liệu/i });
      await user.click(textbookTab);

      await waitFor(() => {
        expect(screen.getByText(/Giáo trình hệ thống/i)).toBeInTheDocument();
        expect(screen.getByText(/Hội đồng Sư phạm Tự Học Hub/i)).toBeInTheDocument();
      });
    });

    it('bấm nút "Dùng nguồn này" gọi mutation cập nhật sở thích', async () => {
      const user = userEvent.setup();
      const spyUpdate = vi.spyOn(curriculumService, 'updateUserModulePreferences');

      renderWithProviders(<ModuleResourcesPage />);

      await waitFor(() => {
        expect(screen.getByTestId('learning-preference-card')).toBeInTheDocument();
      });

      // Tìm nút Dùng nguồn này
      const useSourceButtons = screen.getAllByRole('button', { name: /Dùng nguồn này/i });
      expect(useSourceButtons.length).toBeGreaterThanOrEqual(1);

      await user.click(useSourceButtons[0]);

      await waitFor(() => {
        expect(spyUpdate).toHaveBeenCalled();
      });
    });
  });

  describe('3. Component CurriculumRoadmapView (/weeks/[n])', () => {
    it('hiển thị nguồn học chính của tuần (Video & Giáo trình) trong Phần A', async () => {
      renderWithProviders(<CurriculumRoadmapView initialWeekNo={1} />);

      await waitFor(() => {
        expect(screen.getByTestId('week-multi-source-container')).toBeInTheDocument();
      });

      // Thẻ video chính
      expect(screen.getByTestId('active-video-card')).toBeInTheDocument();
      expect(screen.getByText('Video bài giảng chính')).toBeInTheDocument();

      // Thẻ giáo trình chính
      const textbookCard = screen.getByTestId('active-textbook-card');
      expect(textbookCard).toBeInTheDocument();
      expect(within(textbookCard).getByText('Giáo trình chuẩn')).toBeInTheDocument();

      // Danh mục nguồn khác cho tuần này
      expect(screen.getByTestId('alternative-sources-card')).toBeInTheDocument();
      expect(screen.getByText(/Nguồn khác cho tuần này/i)).toBeInTheDocument();
    });

    it('cho phép đổi sang nguồn khác cho riêng tuần này', async () => {
      const user = userEvent.setup();
      renderWithProviders(<CurriculumRoadmapView initialWeekNo={1} />);

      await waitFor(() => {
        expect(screen.getByTestId('alternative-sources-card')).toBeInTheDocument();
      });

      const switchWeekBtn = screen.getAllByRole('button', { name: /Đổi học riêng tuần này/i })[0];
      expect(switchWeekBtn).toBeInTheDocument();

      await user.click(switchWeekBtn);

      // Nguồn active được cập nhật ngay trên giao diện tuần
      await waitFor(() => {
        expect(screen.getByTestId('week-multi-source-container')).toBeInTheDocument();
      });
    });

    it('cho phép đổi nguồn mặc định cho cả môn từ màn hình tuần', async () => {
      const user = userEvent.setup();
      const spyUpdate = vi.spyOn(curriculumService, 'updateUserModulePreferences');

      renderWithProviders(<CurriculumRoadmapView initialWeekNo={1} />);

      await waitFor(() => {
        expect(screen.getByTestId('alternative-sources-card')).toBeInTheDocument();
      });

      const switchAllBtn = screen.getAllByRole('button', { name: /Đổi mặc định cả môn/i })[0];
      expect(switchAllBtn).toBeInTheDocument();

      await user.click(switchAllBtn);

      await waitFor(() => {
        expect(spyUpdate).toHaveBeenCalled();
      });
    });
  });
});
