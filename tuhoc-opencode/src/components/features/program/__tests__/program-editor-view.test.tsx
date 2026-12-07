import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/services/programs.service', () => ({
  programsService: {
    adminGetProgram: vi.fn(),
    teacherGetProgram: vi.fn(),
    adminUpdateCourse: vi.fn(),
    teacherUpdateCourse: vi.fn(),
    adminPublishProgram: vi.fn(),
    adminRevertProgram: vi.fn(),
    adminImportPreview: vi.fn(),
    adminImportApply: vi.fn(),
  },
}));

import { programsService } from '@/services/programs.service';
import { ProgramEditorView } from '../program-editor-view';

describe('ProgramEditorView (CUR-13d)', () => {
  it('hiển thị học phần ngoài phạm vi với lý do cho admin và khóa môn không phân công cho teacher', async () => {
    vi.mocked(programsService.adminGetProgram).mockResolvedValue({
      id: 'p1',
      code: 'dhtb-cntt',
      nameVi: 'Công nghệ thông tin',
      nameEn: 'IT',
      institution: 'ĐH Thái Bình',
      major: 'CNTT',
      version: 1,
      appliesToCohorts: 'K23–K26',
      status: 'published',
      sourceNote: null,
      electiveGroups: [],
      versions: [],
      courses: [
        {
          id: 'c1',
          courseCode: '000001',
          nameVi: 'Triết học Mác - Lênin',
          nameEn: null,
          creditsTotal: 3,
          creditsTheory: 3,
          creditsPractice: 0,
          creditsSelf: 0,
          block: 'M1',
          requirement: 'required',
          electiveGroupId: null,
          electiveGroupCode: null,
          semesterSuggested: 1,
          isInScope: false,
          isOptionalScope: false,
          ord: 1,
          sourceNote: null,
          prerequisites: [],
          modules: [],
          contentStatus: 'pending',
          contentBadge: 'Đang bổ sung',
          excludeReason: 'Môn chung M1 ngoài chuyên ngành CNTT',
          canEdit: true,
        },
      ],
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <ProgramEditorView mode="admin" programCode="dhtb-cntt" />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Triết học Mác - Lênin/)).toBeInTheDocument();
    });
    expect(screen.getByText(/Ngoài phạm vi: Môn chung M1 ngoài chuyên ngành CNTT/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xuất bản phiên bản mới/i })).toBeInTheDocument();
  });
});
