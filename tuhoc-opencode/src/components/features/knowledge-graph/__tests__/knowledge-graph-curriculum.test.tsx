import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render-with-providers';
import { KnowledgeGraphView } from '../knowledge-graph-view';
import { curriculumService } from '@/services/curriculum.service';

vi.mock('@/services/curriculum.service', () => ({
  curriculumService: {
    getMyEnrollments: vi.fn(),
    getEnrollmentGraph: vi.fn(),
    getModuleResources: vi.fn(),
  },
}));

describe('KnowledgeGraphView — Sơ đồ lộ trình học tập theo chuyên ngành đã chọn', () => {
  it('hiển thị EmptyState khi người dùng chưa đăng ký lộ trình nào', async () => {
    vi.mocked(curriculumService.getMyEnrollments).mockResolvedValueOnce([]);

    renderWithProviders(<KnowledgeGraphView />);

    expect(await screen.findByText('Chưa có lộ trình học tập')).toBeInTheDocument();
    expect(screen.getByText('Khám phá và chọn lộ trình ngay')).toBeInTheDocument();
  });

  it('hiển thị tiêu đề lộ trình và các học phần trong chế độ bảng', async () => {
    vi.mocked(curriculumService.getMyEnrollments).mockResolvedValueOnce([
      {
        id: 'enr-1',
        trackId: 'trk_web',
        trackCode: 'WEB',
        trackTitle: 'Phát triển Web Fullstack',
        status: 'active',
        weeklyHours: 8,
        startDate: '2026-01-01',
        standardWeeks: 40,
        savedWeeks: 0,
        skippedModuleIds: [],
        condensedModuleIds: [],
        completedItemsCount: 2,
        progressPercentage: 10,
        currentWeek: 1,
        createdAt: '2026-01-01',
      },
    ]);

    vi.mocked(curriculumService.getEnrollmentGraph).mockResolvedValueOnce({
      enrollmentId: 'enr-1',
      trackCode: 'WEB',
      trackTitle: 'Phát triển Web Fullstack',
      nodes: [
        {
          id: 'mod-1',
          code: 'FND-01',
          title: 'Nhập môn lập trình C/C++',
          description: 'Nền tảng tư duy lập trình',
          orderIndex: 1,
          isRequired: true,
          totalWeeks: 6,
          estimatedHours: 48,
          status: 'in_progress',
          completedItems: 2,
          totalItems: 31,
          progressPercent: 6.5,
        },
        {
          id: 'mod-2',
          code: 'WEB-01',
          title: 'HTML5 & CSS3 Responsive',
          description: 'Giao diện web hiện đại',
          orderIndex: 2,
          isRequired: true,
          totalWeeks: 4,
          estimatedHours: 32,
          status: 'not_started',
          completedItems: 0,
          totalItems: 21,
          progressPercent: 0,
        },
      ],
      edges: [
        {
          id: 'e1',
          source: 'mod-1',
          target: 'mod-2',
          fromCode: 'FND-01',
          toCode: 'WEB-01',
          kind: 'recommended',
        },
      ],
    });

    renderWithProviders(<KnowledgeGraphView />);

    expect(await screen.findByText(/Sơ đồ mạng kiến thức: Phát triển Web Fullstack/i)).toBeInTheDocument();

    // Chuyển sang chế độ xem bảng
    const tableTab = screen.getByRole('tab', { name: /Danh sách bảng/i });
    await userEvent.click(tableTab);

    expect(await screen.findByText('Nhập môn lập trình C/C++')).toBeInTheDocument();
    expect(screen.getByText('HTML5 & CSS3 Responsive')).toBeInTheDocument();
    expect(screen.getByText('FND-01')).toBeInTheDocument();
    expect(screen.getByText('WEB-01')).toBeInTheDocument();
  });
});
