import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@/services/fields.service', () => ({
  fieldsService: {
    listFields: vi.fn(),
    getFieldDetail: vi.fn(),
    listFieldStudents: vi.fn(),
    getFieldAnalytics: vi.fn(),
  },
}));

import { fieldsService } from '@/services/fields.service';
import { FieldsManagementView } from '../fields-management-view';

describe('FieldsManagementView (CUR-14c)', () => {
  it('hiển thị danh sách lĩnh vực, học phần theo thứ tự và nút Mở trình soạn tuần', async () => {
    vi.mocked(fieldsService.listFields).mockResolvedValue([
      {
        id: 'trk_web',
        code: 'WEB',
        title: 'Phát triển Web Fullstack',
        nameEn: 'Fullstack Web',
        description: 'Web',
        icon: null,
        status: 'active',
        orderIndex: 1,
        standardWeeks: 42,
        moduleCount: 2,
        studentCount: 5,
        canEditAll: true,
      },
    ]);
    vi.mocked(fieldsService.getFieldDetail).mockResolvedValue({
      id: 'trk_web',
      code: 'WEB',
      title: 'Phát triển Web Fullstack',
      nameEn: 'Fullstack Web',
      description: 'Web',
      icon: null,
      status: 'active',
      orderIndex: 1,
      standardWeeks: 42,
      studentCount: 5,
      canEditAll: true,
      modules: [
        {
          id: 'tm1',
          moduleId: 'm1',
          moduleCode: 'WEB-01',
          title: 'HTML5 & CSS3',
          totalWeeks: 4,
          orderIndex: 1,
          role: 'core',
          isRequired: true,
          tier: 'A',
          canEdit: true,
        },
      ],
      prerequisites: [],
      versions: [],
      onboardingSettings: {
        maxFieldsPerStudent: 2,
        placementSkipThresholdPct: 75,
        requireFoundationBeforeCore: false,
      },
      catalogModules: [{ code: 'WEB-01', title: 'HTML5 & CSS3', totalWeeks: 4 }],
    });
    vi.mocked(fieldsService.listFieldStudents).mockResolvedValue([]);
    vi.mocked(fieldsService.getFieldAnalytics).mockResolvedValue({
      trackCode: 'WEB',
      enrollmentCount: 5,
      completedCount: 1,
      avgWeeklyHours: 10,
      moduleBreakdown: [],
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <FieldsManagementView mode="admin" />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText(/HTML5 & CSS3/).length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByRole('link', { name: /Mở trình soạn tuần/i })).toHaveAttribute(
      'href',
      '/admin/curriculum?module=WEB-01',
    );
  });
});
