import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/program',
}));

vi.mock('@/services/programs.service', () => ({
  programsService: {
    getProgramDetail: vi.fn(),
    getMyProgram: vi.fn(),
    getMyElectives: vi.fn(),
    getMyProgramProgress: vi.fn(),
    enrollMyProgram: vi.fn(),
    updateMyElectives: vi.fn(),
  },
}));

import { programsService } from '@/services/programs.service';
import { ProgramView } from '../program-view';

describe('ProgramView (CUR-13c)', () => {
  it('hiển thị tiến độ, học kỳ, nhãn Đang bổ sung và cảnh báo tiên quyết không chặn vào học', async () => {
    vi.mocked(programsService.getProgramDetail).mockResolvedValue({
      id: 'p1',
      code: 'dhtb-cntt',
      nameVi: 'Công nghệ thông tin',
      nameEn: 'Information Technology',
      institution: 'Trường Đại học Thái Bình',
      major: 'CNTT',
      version: 1,
      appliesToCohorts: 'K23–K26',
      status: 'published',
      sourceNote: null,
      electiveGroups: [],
      courses: [
        {
          id: 'c1',
          courseCode: '001906',
          nameVi: 'Cấu trúc dữ liệu và giải thuật',
          nameEn: 'DSA',
          creditsTotal: 4,
          creditsTheory: 2,
          creditsPractice: 2,
          creditsSelf: 0,
          block: 'M4',
          requirement: 'required',
          electiveGroupId: null,
          electiveGroupCode: null,
          semesterSuggested: 3,
          isInScope: true,
          isOptionalScope: false,
          ord: 1,
          sourceNote: null,
          prerequisites: ['003424'],
          modules: [{ moduleCode: 'FND-03', coverage: 'full', note: null }],
          contentStatus: 'ready',
          contentBadge: null,
        },
        {
          id: 'c2',
          courseCode: '002177',
          nameVi: 'Kiến trúc máy tính và quản lý hệ thống máy tính',
          nameEn: null,
          creditsTotal: 3,
          creditsTheory: 2,
          creditsPractice: 1,
          creditsSelf: 0,
          block: 'M4',
          requirement: 'required',
          electiveGroupId: null,
          electiveGroupCode: null,
          semesterSuggested: 2,
          isInScope: true,
          isOptionalScope: false,
          ord: 2,
          sourceNote: null,
          prerequisites: [],
          modules: [{ moduleCode: 'CTDT-ARCH', coverage: 'none', note: null }],
          contentStatus: 'pending',
          contentBadge: 'Đang bổ sung',
        },
      ],
    });
    vi.mocked(programsService.getMyProgram).mockResolvedValue({
      enrolled: true,
      suggestedSemester: 3,
      enrollment: {
        id: 'e1',
        programId: 'p1',
        programCode: 'dhtb-cntt',
        programName: 'Công nghệ thông tin',
        cohort: 'K25',
        learningMode: 'ctdt',
        startSemester: 1,
        currentSemester: 3,
        status: 'active',
      },
    });
    vi.mocked(programsService.getMyElectives).mockResolvedValue([]);
    vi.mocked(programsService.getMyProgramProgress).mockResolvedValue({
      programCode: 'dhtb-cntt',
      totalCredits: 62,
      completedCredits: 4,
      progressPct: 6.5,
      bySemester: [{ semester: 3, totalCredits: 4, completedCredits: 4, courseCount: 1 }],
      courses: [
        {
          courseCode: '001906',
          nameVi: 'Cấu trúc dữ liệu và giải thuật',
          creditsTotal: 4,
          semesterSuggested: 3,
          progressPct: 100,
          completed: true,
          unmetPrerequisites: ['003424'],
          prerequisiteWarning: 'Chưa hoàn thành tiên quyết: 003424',
        },
      ],
      electiveGroupCount: 2,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <ProgramView programCode="dhtb-cntt" />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Cấu trúc dữ liệu và giải thuật/)).toBeInTheDocument();
    });

    expect(screen.getByText(/Đang bổ sung/)).toBeInTheDocument();
    expect(screen.getByText(/Chưa hoàn thành tiên quyết: 003424/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Vào học FND-03/i })).toHaveAttribute(
      'href',
      '/roadmap/fnd/module/FND-03',
    );
  });
});
