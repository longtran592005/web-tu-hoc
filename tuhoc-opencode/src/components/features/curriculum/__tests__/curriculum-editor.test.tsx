import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render-with-providers';
import { CurriculumEditor } from '../curriculum-editor';
import { CurriculumRoadmapView } from '../curriculum-roadmap-view';
import { curriculumEditorService } from '@/services/curriculum-editor.service';
import { curriculumService } from '@/services/curriculum.service';

// Mock router
vi.mock('next/navigation', () => ({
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

describe('Giao diện Quản lý Lộ trình Học tập (CUR-9)', () => {
  const mockModules = [
    {
      code: 'FND-01',
      title: 'Nhập môn lập trình',
      totalWeeks: 15,
      status: 'active',
      canEdit: true,
      teacherAllowed: true,
      activeVersion: 2,
    },
    {
      code: 'AIML-07',
      title: 'Học sâu & Thị giác máy tính',
      totalWeeks: 15,
      status: 'active',
      canEdit: true,
      teacherAllowed: false,
      activeVersion: 1,
    },
  ];

  const mockEditorData = {
    module: {
      code: 'FND-01',
      title: 'Nhập môn lập trình',
      activeVersion: 2,
      canEdit: true,
      isAssignedTeacher: true,
    },
    weeks: [
      {
        weekNumber: 1,
        title: 'Giới thiệu lập trình & Môi trường phát triển',
        learning: [
          {
            id: 'item-1',
            itemId: 'unit-vid-1',
            title: 'Cài đặt môi trường VSCode & GCC',
            itemType: 'video',
            blockType: 'learning' as const,
            ord: 1,
            dueDayOfWeek: 5,
            unlockAt: null,
            isRequired: true,
            estimatedMinutes: 45,
            customMetadata: {},
          },
        ],
        practice: [
          {
            id: 'item-2',
            itemId: 'prob-two-sum',
            title: 'Two Sum - Tìm cặp số có tổng bằng Target',
            itemType: 'code_problem',
            blockType: 'practice' as const,
            ord: 1,
            dueDayOfWeek: 7,
            unlockAt: null,
            isRequired: true,
            estimatedMinutes: 35,
            customMetadata: {
              slug: 'two-sum',
              difficulty: 'easy',
            },
          },
        ],
        totalEstimatedMinutes: 80,
      },
    ],
  };

  beforeEach(() => {
    vi.restoreAllMocks();

    vi.spyOn(curriculumEditorService, 'listModules').mockResolvedValue(mockModules as any);
    vi.spyOn(curriculumEditorService, 'getModuleEditor').mockResolvedValue(mockEditorData as any);
    vi.spyOn(curriculumEditorService, 'searchLibrary').mockResolvedValue([
      {
        id: 'lib-unit-1',
        setId: 'set-1',
        setKind: 'video_series',
        setTitle: 'Lập trình C cơ bản',
        ord: 1,
        kind: 'video',
        title: 'Biến và kiểu dữ liệu trong C',
        locator: 'https://youtube.com/watch?v=mock123',
        durationSeconds: 1200,
        verified: true,
        embeddable: true,
      },
    ]);
    vi.spyOn(curriculumEditorService, 'searchBank').mockResolvedValue([
      {
        id: 'bank-prob-1',
        type: 'code_problem',
        title: 'Valid Parentheses',
        difficulty: 'easy',
        slug: 'valid-parentheses',
        timeLimitMs: 1000,
        memoryLimitMb: 128,
      },
    ]);
    vi.spyOn(curriculumEditorService, 'getVersions').mockResolvedValue([
      {
        id: 'ver-1',
        versionNumber: 1,
        publishedBy: 'user-admin',
        publishedByName: 'Quản trị viên',
        changelog: 'Phiên bản ban đầu',
        publishedAt: new Date().toISOString(),
        isActive: false,
        totalItems: 10,
      },
      {
        id: 'ver-2',
        versionNumber: 2,
        publishedBy: 'user-admin',
        publishedByName: 'Quản trị viên',
        changelog: 'Bổ sung bài tập LeetCode',
        publishedAt: new Date().toISOString(),
        isActive: true,
        totalItems: 12,
      },
    ]);
    vi.spyOn(curriculumEditorService, 'publishVersion').mockResolvedValue({
      success: true,
      versionNumber: 3,
    });
    vi.spyOn(curriculumEditorService, 'rollbackVersion').mockResolvedValue({
      success: true,
      versionNumber: 1,
    });
    vi.spyOn(curriculumEditorService, 'createItem').mockResolvedValue({
      id: 'item-new',
      itemId: 'bank-prob-1',
      title: 'Valid Parentheses',
      itemType: 'code_problem',
      blockType: 'practice',
      ord: 2,
      dueDayOfWeek: 7,
      unlockAt: null,
      isRequired: true,
      estimatedMinutes: 30,
    });
    vi.spyOn(curriculumEditorService, 'reorderItems').mockResolvedValue({
      success: true,
      updatedCount: 2,
    });
    vi.spyOn(curriculumEditorService, 'deleteItem').mockResolvedValue({
      success: true,
      deletedId: 'item-1',
    });
  });

  it('D1: Admin mở trang quản lý lộ trình hiển thị đủ 2 khối HỌC và ÔN TẬP / THỰC HÀNH', async () => {
    renderWithProviders(<CurriculumEditor role="admin" initialModuleCode="FND-01" />);

    expect(screen.getByText('Quản lý lộ trình học tập')).toBeInTheDocument();
    expect(screen.getByText('Quản trị viên')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('week-card-1')).toBeInTheDocument();
      expect(screen.getByTestId('block-learning-week-1')).toBeInTheDocument();
      expect(screen.getByTestId('block-practice-week-1')).toBeInTheDocument();
    });

    // Kiểm tra các nhãn của khối HỌC và THỰC HÀNH
    expect(screen.getByText(/KHỐI HỌC/i)).toBeInTheDocument();
    expect(screen.getByText(/KHỐI ÔN TẬP & THỰC HÀNH/i)).toBeInTheDocument();

    // Hiển thị bài tập LeetCode với độ khó
    expect(screen.getByText('Two Sum - Tìm cặp số có tổng bằng Target')).toBeInTheDocument();
    expect(screen.getByText('Dễ')).toBeInTheDocument();
  });

  it('D2: Giảng viên chỉ được sửa học phần được phân công; học phần khác báo cảnh báo', async () => {
    // Với học phần AIML-07 không được phân công
    vi.spyOn(curriculumEditorService, 'getModuleEditor').mockResolvedValueOnce({
      module: {
        code: 'AIML-07',
        title: 'Học sâu & Thị giác máy tính',
        activeVersion: 1,
        canEdit: false,
        isAssignedTeacher: false,
      },
      weeks: [],
    } as any);

    renderWithProviders(<CurriculumEditor role="teacher" initialModuleCode="AIML-07" />);

    await waitFor(() => {
      expect(screen.getByTestId('teacher-unauthorized-card')).toBeInTheDocument();
      expect(screen.getByText('Bạn không phụ trách học phần này')).toBeInTheDocument();
    });
  });

  it('D3: Mở modal Thêm từ Thư viện học tập và gán học liệu vào tuần', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CurriculumEditor role="admin" initialModuleCode="FND-01" />);

    await waitFor(() => {
      expect(screen.getByTestId('block-learning-week-1')).toBeInTheDocument();
    });

    // Bấm nút "Thêm từ Thư viện"
    const addLibBtn = screen.getByRole('button', { name: /thêm từ thư viện/i });
    await user.click(addLibBtn);

    // Modal mở ra
    await waitFor(() => {
      expect(screen.getByText(/Thêm học liệu vào Tuần 1/i)).toBeInTheDocument();
      expect(screen.getByText('Biến và kiểu dữ liệu trong C')).toBeInTheDocument();
    });

    // Bấm nút "Gắn vào Tuần 1"
    const attachBtn = screen.getByRole('button', { name: /gắn vào tuần 1/i });
    await user.click(attachBtn);

    expect(curriculumEditorService.createItem).toHaveBeenCalled();
  });

  it('D4: Mở modal Thêm bài tập (LeetCode) và gán bài tập vào tuần', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CurriculumEditor role="admin" initialModuleCode="FND-01" />);

    await waitFor(() => {
      expect(screen.getByTestId('block-practice-week-1')).toBeInTheDocument();
    });

    // Bấm nút "Thêm bài tập"
    const addBankBtn = screen.getByRole('button', { name: /thêm bài tập/i });
    await user.click(addBankBtn);

    // Modal mở ra
    await waitFor(() => {
      expect(screen.getByText(/Thêm bài tập vào Tuần 1/i)).toBeInTheDocument();
      expect(screen.getByText('Valid Parentheses')).toBeInTheDocument();
    });

    // Bấm nút "Gắn vào Tuần 1"
    const attachBtn = screen.getByRole('button', { name: /gắn vào tuần 1/i });
    await user.click(attachBtn);

    expect(curriculumEditorService.createItem).toHaveBeenCalled();
  });

  it('D5: Xuất bản phiên bản và xem lịch sử phiên bản / khôi phục', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CurriculumEditor role="admin" initialModuleCode="FND-01" />);

    await waitFor(() => {
      expect(screen.getByText('Xuất bản phiên bản')).toBeInTheDocument();
    });

    // 1. Mở modal xuất bản
    const publishBtn = screen.getByRole('button', { name: /xuất bản phiên bản/i });
    await user.click(publishBtn);

    await waitFor(() => {
      expect(screen.getByText(/Xuất bản phiên bản lộ trình mới/i)).toBeInTheDocument();
    });

    const confirmPublishBtn = screen.getByRole('button', { name: /xác nhận xuất bản/i });
    await user.click(confirmPublishBtn);

    expect(curriculumEditorService.publishVersion).toHaveBeenCalled();

    // 2. Mở modal lịch sử phiên bản
    const historyBtn = screen.getByRole('button', { name: /lịch sử phiên bản/i });
    await user.click(historyBtn);

    await waitFor(() => {
      expect(screen.getByText(/Lịch sử phiên bản: FND-01/i)).toBeInTheDocument();
      expect(screen.getByText('Bản đang áp dụng')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /khôi phục bản này/i })).toBeInTheDocument();
    });

    const rollbackBtn = screen.getByRole('button', { name: /khôi phục bản này/i });
    await user.click(rollbackBtn);

    expect(curriculumEditorService.rollbackVersion).toHaveBeenCalledWith('FND-01', 'ver-1');
  });

  it('D6: Đồng bộ sang giao diện sinh viên: lộ trình hiển thị đúng 2 khối và trỏ đúng /code/[slug]', async () => {
    // Mock getEnrollmentWeekDetail trả về curriculumBlocks
    vi.spyOn(curriculumService, 'getMyEnrollments').mockResolvedValue([
      {
        id: 'enr-1',
        trackId: 'track_web',
        trackCode: 'WEB',
        trackTitle: 'Phát triển Web Fullstack',
        status: 'active',
        weeklyHours: 10,
        startDate: new Date().toISOString(),
        standardWeeks: 42,
        savedWeeks: 0,
        skippedModuleIds: [],
        condensedModuleIds: [],
        completedItemsCount: 1,
        progressPercentage: 20,
        currentWeek: 1,
        createdAt: new Date().toISOString(),
      },
    ] as any);

    vi.spyOn(curriculumService, 'getEnrollmentWeeks').mockResolvedValue([
      {
        globalWeekNo: 1,
        title: 'Tuần 1: Giới thiệu',
        status: 'in_progress',
        isCurrent: true,
        isSkipped: false,
        totalItems: 2,
        completedItems: 1,
      },
    ] as any);

    vi.spyOn(curriculumService, 'getEnrollmentWeekDetail').mockResolvedValue({
      enrollmentId: 'enr-1',
      globalWeekNo: 1,
      moduleCode: 'FND-01',
      moduleTitle: 'Nhập môn lập trình',
      weekNoInModule: 1,
      weekTitle: 'Giới thiệu lập trình',
      objectives: ['Hiểu biến và cấu trúc điều khiển'],
      concepts: ['biến', 'vòng lặp'],
      items: [],
      curriculumBlocks: {
        learning: [
          {
            id: 'dyn-item-1',
            itemId: 'unit-vid-1',
            title: 'Bài giảng biến và kiểu dữ liệu',
            itemType: 'video',
            blockType: 'learning',
            ord: 1,
            dueDayOfWeek: 5,
            unlockAt: null,
            isRequired: true,
            estimatedMinutes: 30,
            status: 'completed',
          },
        ],
        practice: [
          {
            id: 'dyn-item-2',
            itemId: 'prob-two-sum',
            title: 'Two Sum',
            itemType: 'code_problem',
            blockType: 'practice',
            ord: 1,
            dueDayOfWeek: 7,
            unlockAt: null,
            isRequired: true,
            estimatedMinutes: 35,
            status: 'not_started',
            customMetadata: {
              slug: 'two-sum',
              difficulty: 'easy',
            },
          },
        ],
      },
      totalWeeksInTrack: 15,
    } as any);

    renderWithProviders(<CurriculumRoadmapView initialWeekNo={1} />);

    await waitFor(() => {
      expect(screen.getByText('Bài giảng biến và kiểu dữ liệu')).toBeInTheDocument();
      expect(screen.getByText('Two Sum')).toBeInTheDocument();
    });

    // Kiểm tra link của bài tập Two Sum trỏ tới /code/two-sum
    const problemLink = screen.getByRole('link', { name: /vào học ngay/i });
    expect(problemLink).toHaveAttribute('href', expect.stringContaining('/code/two-sum'));
  });
});
