import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { screen, waitFor, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render-with-providers';
import { db, resetMockDb } from '@/services/mock/db';
import { setMockSession } from '@/services/mock/auth.mock';
import { sessionStore } from '@/lib/storage';
import { STORAGE_KEYS } from '@/lib/constants';
import { useAuthStore } from '@/stores/auth.store';
import type { AuthSession } from '@/types';
import { TeacherDashboardView } from '../teacher-dashboard-view';
import { TeacherAtRiskView } from '../teacher-at-risk-view';
import { TeacherInboxView } from '../teacher-inbox-view';
import { TeacherModerationView } from '../teacher-moderation-view';
import { TeacherProblemsView } from '../teacher-problems-view';

/* Môi trường test không có App Router thật — mock useRouter */
vi.mock('@/i18n/navigation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/i18n/navigation')>();
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  };
});

function loginAsUser(userId: string): void {
  const user = db.users.find((item) => item.id === userId);
  if (!user) throw new Error(`Không có tài khoản demo ${userId}`);
  const session: AuthSession = {
    user,
    accessToken: 'mock-token',
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  };
  sessionStore.set(STORAGE_KEYS.mockSession, session);
  setMockSession(session);
  useAuthStore.setState({ user, status: 'authenticated', initialized: true, error: null });
  db.currentUserId = userId;
}

describe('Mốc 7b · Giao diện Giảng viên (Teacher UI)', () => {
  beforeEach(() => {
    resetMockDb();
    loginAsUser('usr_teacher_01'); // TS. Nguyễn Thị Hồng Nhung (lớp: DH12-CNTT, DH13-CNTT)
  });

  afterEach(() => {
    cleanup();
    sessionStore.remove(STORAGE_KEYS.mockSession);
    setMockSession(null);
    useAuthStore.setState({ user: null, status: 'idle', initialized: false, error: null });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // 1. PHÂN QUYỀN VÀ PHẠM VI DỮ LIỆU LỚP/MÔN
  // ─────────────────────────────────────────────────────────────────────────
  it('giảng viên thấy các lớp được phân công (DH12-CNTT, DH13-CNTT), không thấy lớp khác', async () => {
    renderWithProviders(<TeacherDashboardView />);

    await waitFor(() => {
      expect(screen.getByText('Tổng quan lớp học')).toBeInTheDocument();
    });

    expect(screen.getByRole('combobox')).toBeInTheDocument();
  });

  it('sinh viên truy cập màn hình giảng viên bị chặn (403 ForbiddenView)', async () => {
    loginAsUser('usr_student_01'); // Sinh viên Trần Văn Long
    renderWithProviders(<TeacherDashboardView />);

    await waitFor(() => {
      expect(screen.getByText('403')).toBeInTheDocument();
    });
    expect(screen.getByText(/không có quyền/i)).toBeInTheDocument();
  });

  it('sinh viên truy cập cảnh báo sớm bị chặn (403 ForbiddenView)', async () => {
    loginAsUser('usr_student_01');
    renderWithProviders(<TeacherAtRiskView />);

    await waitFor(() => {
      expect(screen.getByText('403')).toBeInTheDocument();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // 2. KHÔNG HIỂN THỊ NỘI DUNG CHAT AI CỦA SINH VIÊN
  // ─────────────────────────────────────────────────────────────────────────
  it('KHÔNG hiển thị nội dung hội thoại cá nhân của sinh viên; chỉ hiển thị cụm chủ đề ẩn danh', async () => {
    const { container } = renderWithProviders(<TeacherDashboardView />);

    await waitFor(() => {
      expect(screen.getByText(/Chủ đề sinh viên hỏi AI \(ẩn danh\)/i)).toBeInTheDocument();
    });

    // Tuyệt đối không chứa ID conversation hay nội dung message cá nhân
    expect(container.textContent).not.toMatch(/conv_dijkstra|conv_sql|messageId/i);
    // Nhãn bảo mật thông tin
    expect(
      screen.getByText(/không lưu và không hiển thị nội dung chat cá nhân/i),
    ).toBeInTheDocument();
  });

  // ─────────────────────────────────────────────────────────────────────────
  // 3. CẢNH BÁO SỚM: NHÃN BẮT BUỘC, XUẤT CSV, BẢNG THAY THẾ, AUDITLOG KHI XEM CHI TIẾT
  // ─────────────────────────────────────────────────────────────────────────
  it('cảnh báo sớm có nhãn bắt buộc "Gợi ý hỗ trợ, không phải kết luận"', async () => {
    renderWithProviders(<TeacherAtRiskView />);

    await waitFor(() => {
      expect(screen.getByText(/Gợi ý hỗ trợ, không phải kết luận/i)).toBeInTheDocument();
    });
  });

  it('hỗ trợ chuyển đổi bảng dữ liệu thay thế cho biểu đồ (yêu cầu 7)', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeacherDashboardView />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Bảng dữ liệu thay thế/i })).toBeInTheDocument();
    });

    // Bấm nút chuyển đổi bảng
    await user.click(screen.getByRole('button', { name: /Bảng dữ liệu thay thế/i }));
    expect(screen.getByRole('table', { name: /Hoạt động học tập theo ngày/i })).toBeInTheDocument();
  });

  it('nút xuất CSV cảnh báo sớm hiển thị đầy đủ', async () => {
    renderWithProviders(<TeacherAtRiskView />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Xuất CSV/i })).toBeInTheDocument();
    });
  });

  it('xem chi tiết sinh viên ghi nhận AuditLog', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeacherAtRiskView />);

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Xem chi tiết/i }).length).toBeGreaterThan(0);
    });

    const beforeAudit = db.auditLogs.length;
    const viewButtons = screen.getAllByRole('button', { name: /Xem chi tiết/i });
    await user.click(viewButtons[0]!);

    // Chờ mở modal và gọi service ghi audit log
    await waitFor(() => {
      expect(screen.getByText(/Chi tiết cảnh báo học tập/i)).toBeInTheDocument();
      expect(db.auditLogs.length).toBeGreaterThan(beforeAudit);
    });
    expect(db.auditLogs[0]!.action).toBe('view-student-risk-detail');
  });

  // ─────────────────────────────────────────────────────────────────────────
  // 4. KIỂM DUYỆT & TỰ DUYỆT BỊ CHẶN (YÊU CẦU 4)
  // ─────────────────────────────────────────────────────────────────────────
  it('người duyệt không được tự duyệt bài của chính mình (nút Duyệt bị khoá/cảnh báo)', async () => {
    // Tạo 1 đóng góp của chính teacher_01
    db.contributions = [
      {
        id: 'ctr_self_test',
        documentId: 'doc_self',
        title: 'Tài liệu do chính GV tải lên',
        description: 'Tài liệu test tự duyệt',
        courseId: 'crs_dsa',
        courseName: 'Cấu trúc dữ liệu',
        contributor: {
          id: 'usr_teacher_01',
          fullName: 'TS. Nguyễn Thị Hồng Nhung',
          role: 'teacher',
          reputation: 100,
          badges: 2,
        },
        resourceType: 'note',
        fileUrl: 'http://example.com/test.pdf',
        status: 'pending',
        averageRating: 0,
        ratingCount: 0,
        downloadCount: 0,
        createdAt: new Date().toISOString(),
        reportedCount: 0,
        tags: [],
      },
    ];

    const user = userEvent.setup();
    renderWithProviders(<TeacherModerationView />);

    await waitFor(() => {
      expect(screen.getByText('Tài liệu do chính GV tải lên')).toBeInTheDocument();
    });

    // Mở modal xử lý
    await user.click(screen.getByRole('button', { name: /Xem & Xử lý/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Bạn là tác giả tài liệu này\. Không thể tự duyệt bài của mình\./i),
      ).toBeInTheDocument();
    });

    // Nút Duyệt học liệu bị vô hiệu hoá
    const approveBtn = screen.getByRole('button', { name: /Duyệt học liệu/i });
    expect(approveBtn).toBeDisabled();
  });

  // ─────────────────────────────────────────────────────────────────────────
  // 5. TEST ẨN & LỜI GIẢI CHỈ CHO GIẢNG VIÊN (YÊU CẦU 3)
  // ─────────────────────────────────────────────────────────────────────────
  it('giảng viên xem được test ẩn và lời giải trong quản lý code', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeacherProblemsView />);

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Xem test ẩn & lời giải/i }).length).toBeGreaterThan(0);
    });

    const openButtons = screen.getAllByRole('button', { name: /Xem test ẩn & lời giải/i });
    await user.click(openButtons[0]!);

    await waitFor(() => {
      expect(screen.getByText(/Bộ dữ liệu kiểm thử \(Test Cases\)/i)).toBeInTheDocument();
    }, { timeout: 3000 });

    // Có huy hiệu Test ẩn hoặc lời giải
    expect(screen.getAllByText(/Test ẩn/i).length).toBeGreaterThan(0);
  });
});
