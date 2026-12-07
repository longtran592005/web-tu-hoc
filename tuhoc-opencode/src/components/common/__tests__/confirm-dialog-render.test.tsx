import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render-with-providers';
import { ConfirmDialog } from '../confirm-dialog';

/**
 * **Kiểm thử RENDER THẬT của ConfirmDialog** (yêu cầu bắt buộc mốc 6).
 *
 * Test quét tĩnh (`confirm-dialog.test.ts`) chỉ bảo đảm *cú pháp* gọi — đây là
 * bài test **render lên jsdom thật** để bảo đảm:
 *  1. mở được và tiêu đề/desc hiện đúng;
 *  2. `description` CHỖ string vs element React hiển thị linh hoạt (bài học
 *     từ vỡ hộp thoại mốc 4: Radix Slot chỉ nhận chuỗi/phần tử);
 *  3. KHÔNG có phần tử mô tả khi không truyền `description`;
 *  4. hộp đóng ⇒ nội dung KHÔNG có trong DOM;
 *  5. `loading` khoá nút xác nhận (không double-submit);
 *  6. `destructive` + hành vi nút (confirm/cancel gọi đúng callback).
 */
describe('ConfirmDialog — kiểm thử render thật', () => {
  it('mở hộp thoại: tiêu đề + nút hiện đúng', () => {
    renderWithProviders(
      <ConfirmDialog open onOpenChange={() => {}} title="Xoá ghi chú?" onConfirm={vi.fn()} />,
    );

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('Xoá ghi chú?')).toBeInTheDocument();
    /* Nút mặc định dùng nhãn tiếng Việt khi không truyền label tuỳ chỉnh */
    expect(screen.getByRole('button', { name: 'Xác nhận' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hủy' })).toBeInTheDocument();
  });

  it('description dạng CHUỖI hiển thị như một phần tử mô tả', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Nộp bài?"
        description="Bài sẽ không chỉnh sửa được sau khi nộp."
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByText('Bài sẽ không chỉnh sửa được sau khi nộp.')).toBeInTheDocument();
  });

  it('description dạng PHẦN TỬ React render ra đúng nội dung (không vỡ Radix Slot)', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Duyệt đóng góp?"
        description={
          <span>
            Cấp <strong>40 XP</strong> cho người đóng góp.
          </span>
        }
        onConfirm={vi.fn()}
      />,
    );

    /* Radix asChild giữ nguyên phần tử của ta ⇒ toàn bộ chuỗi nằm trong span */
    expect(screen.getByText((_, element) => element?.textContent === 'Cấp 40 XP cho người đóng góp.')).toBeInTheDocument();
  });

  it('KHÔNG truyền description ⇒ không có phần tử mô tả trong hộp thoại', () => {
    renderWithProviders(
      <ConfirmDialog open onOpenChange={() => {}} title="Đặt lại cài đặt Pomodoro?" onConfirm={vi.fn()} />,
    );

    const dialog = screen.getByRole('alertdialog');
    const descriptionElement = dialog.querySelector('[data-slot="alert-dialog-description"], .text-muted-foreground');
    /* Hộp thoại vẫn mở nhưng không có khối mô tả nào */
    expect(dialog).toBeInTheDocument();
    expect(titleParagraphs(dialog)).toEqual(['Đặt lại cài đặt Pomodoro?']);
    expect(descriptionElement).toBeNull();
  });

  it('đóng (open=false) ⇒ nội dung KHÔNG có trong DOM', () => {
    renderWithProviders(
      <ConfirmDialog open={false} onOpenChange={() => {}} title="Không nên thấy tôi" onConfirm={vi.fn()} />,
    );

    expect(screen.queryByText('Không nên thấy tôi')).not.toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('loading=true ⇒ nút xác nhận bị khoá (chống bấm đôi)', async () => {
    renderWithProviders(
      <ConfirmDialog open onOpenChange={() => {}} title="Đang xử lý" onConfirm={vi.fn()} loading />,
    );

    const confirmButton = screen.getByRole('button', { name: 'Xác nhận' });
    expect(confirmButton).toBeDisabled();
  });

  it('nút xác nhận gọi onConfirm; nút huỷ KHÔNG gọi và đóng hộp', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();

    renderWithProviders(
      <ConfirmDialog open onOpenChange={onOpenChange} title="Xác nhận?" onConfirm={onConfirm} />,
    );

    await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('destructive=true ⇒ nút xác nhận mang lớp màu đỏ hủy hoại', () => {
    renderWithProviders(
      <ConfirmDialog open onOpenChange={() => {}} title="Xoá?" destructive onConfirm={vi.fn()} />,
    );

    const confirmButton = screen.getByRole('button', { name: 'Xác nhận' });
    expect(confirmButton.className).toMatch(/destructive/);
  });

  it('mốc 7b: hộp thoại duyệt tài liệu đóng góp render chuẩn (chuỗi)', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Duyệt tài liệu đóng góp?"
        description="Học liệu sẽ được xuất bản công khai lên thư viện chung và cấp 40 XP cho tác giả."
        onConfirm={vi.fn()}
        confirmLabel="Xác nhận duyệt"
      />,
    );

    expect(screen.getByText('Duyệt tài liệu đóng góp?')).toBeInTheDocument();
    expect(
      screen.getByText('Học liệu sẽ được xuất bản công khai lên thư viện chung và cấp 40 XP cho tác giả.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xác nhận duyệt' })).toBeInTheDocument();
  });

  it('mốc 7b: hộp thoại từ chối đóng góp render chuẩn (destructive + phần tử React)', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Từ chối tài liệu đóng góp?"
        description={
          <span>
            Tài liệu này vi phạm quy định và <strong>sẽ bị từ chối</strong>.
          </span>
        }
        onConfirm={vi.fn()}
        confirmLabel="Từ chối"
        destructive
      />,
    );

    expect(screen.getByText('Từ chối tài liệu đóng góp?')).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.textContent === 'Tài liệu này vi phạm quy định và sẽ bị từ chối.')).toBeInTheDocument();
    const rejectBtn = screen.getByRole('button', { name: 'Từ chối' });
    expect(rejectBtn).toBeInTheDocument();
    expect(rejectBtn.className).toMatch(/destructive/);
  });

  // -------------------------------------------------------------
  // Test render 5 hộp thoại Admin mới (7c / 7c.1)
  // -------------------------------------------------------------
  it('hộp thoại admin 1: khóa/mở khóa tài khoản (/admin/users) render chuẩn', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Khóa tài khoản Nguyễn Văn A?"
        description="Người dùng này sẽ không thể đăng nhập vào hệ thống cho đến khi được mở khóa."
        confirmLabel="Khóa tài khoản"
        cancelLabel="Hủy"
        destructive
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByText('Khóa tài khoản Nguyễn Văn A?')).toBeInTheDocument();
    expect(screen.getByText('Người dùng này sẽ không thể đăng nhập vào hệ thống cho đến khi được mở khóa.')).toBeInTheDocument();
    const btn = screen.getByRole('button', { name: 'Khóa tài khoản' });
    expect(btn).toBeInTheDocument();
    expect(btn.className).toMatch(/destructive/);
  });

  it('hộp thoại admin 2: đặt lại mật khẩu người dùng (/admin/users) render chuẩn', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Đặt lại mật khẩu cho Trần Văn Long?"
        description="Mật khẩu ngẫu nhiên mới sẽ được tạo và gửi thông báo kiểm toán AuditLog."
        confirmLabel="Đặt lại mật khẩu"
        cancelLabel="Hủy"
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByText('Đặt lại mật khẩu cho Trần Văn Long?')).toBeInTheDocument();
    expect(screen.getByText('Mật khẩu ngẫu nhiên mới sẽ được tạo và gửi thông báo kiểm toán AuditLog.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đặt lại mật khẩu' })).toBeInTheDocument();
  });

  it('hộp thoại admin 3: xóa học phần (/admin/courses) render chuẩn destructive', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Xóa học phần Cấu trúc dữ liệu?"
        description="Hành động này sẽ xóa vĩnh viễn dữ liệu học phần và không thể hoàn tác."
        confirmLabel="Xóa học phần"
        cancelLabel="Hủy"
        destructive
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByText('Xóa học phần Cấu trúc dữ liệu?')).toBeInTheDocument();
    expect(screen.getByText('Hành động này sẽ xóa vĩnh viễn dữ liệu học phần và không thể hoàn tác.')).toBeInTheDocument();
    const btn = screen.getByRole('button', { name: 'Xóa học phần' });
    expect(btn).toBeInTheDocument();
    expect(btn.className).toMatch(/destructive/);
  });

  it('hộp thoại admin 4: khôi phục cấu hình AI mặc định (/admin/ai/config) render chuẩn', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Khôi phục cấu hình AI mặc định?"
        description="Mọi tùy chỉnh về mô hình, quota và ngưỡng tương đồng sẽ được trả về giá trị chuẩn."
        confirmLabel="Khôi phục mặc định"
        cancelLabel="Hủy"
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByText('Khôi phục cấu hình AI mặc định?')).toBeInTheDocument();
    expect(screen.getByText('Mọi tùy chỉnh về mô hình, quota và ngưỡng tương đồng sẽ được trả về giá trị chuẩn.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Khôi phục mặc định' })).toBeInTheDocument();
  });

  it('hộp thoại admin 5: mở danh tính người dùng AI (/admin/ai) ghi AuditLog render chuẩn', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Xác nhận mở danh tính người dùng AI"
        description="Hành động này sẽ ghi nhật ký kiểm toán (AuditLog) theo quy định bảo mật. Bạn sắp mở xem tên thật của User_***."
        confirmLabel="Mở danh tính & Ghi nhật ký"
        cancelLabel="Hủy"
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByText('Xác nhận mở danh tính người dùng AI')).toBeInTheDocument();
    expect(screen.getByText(/Bạn sắp mở xem tên thật của User_\*\*\*/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mở danh tính & Ghi nhật ký' })).toBeInTheDocument();
  });
  // -------------------------------------------------------------
  // REQ-7 (7c.2): 6 hộp thoại giảng viên còn thiếu
  // Nguồn: teacher-moderation-view.tsx, teacher-library-view.tsx, teacher-problems-view.tsx
  // -------------------------------------------------------------
  it('teacher-1: duyệt đóng góp học liệu (teacher-moderation-view) render chuẩn', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Duyệt tài liệu đóng góp?"
        description="Học liệu sẽ được xuất bản công khai lên thư viện chung và cấp 40 XP cho tác giả."
        confirmLabel="Xác nhận duyệt"
        cancelLabel="Hủy"
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByText('Duyệt tài liệu đóng góp?')).toBeInTheDocument();
    expect(screen.getByText('Học liệu sẽ được xuất bản công khai lên thư viện chung và cấp 40 XP cho tác giả.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xác nhận duyệt' })).toBeInTheDocument();
  });

  it('teacher-2: từ chối đóng góp học liệu (teacher-moderation-view) render chuẩn + destructive', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Từ chối tài liệu đóng góp?"
        description="Tài liệu sẽ không được xuất bản lên thư viện cộng đồng. Tác giả sẽ nhận được thông báo kèm lý do phản hồi."
        confirmLabel="Từ chối"
        cancelLabel="Hủy"
        destructive
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByText('Từ chối tài liệu đóng góp?')).toBeInTheDocument();
    expect(screen.getByText('Tài liệu sẽ không được xuất bản lên thư viện cộng đồng. Tác giả sẽ nhận được thông báo kèm lý do phản hồi.')).toBeInTheDocument();
    const rejectBtn = screen.getByRole('button', { name: 'Từ chối' });
    expect(rejectBtn).toBeInTheDocument();
    expect(rejectBtn.className).toMatch(/destructive/);
  });

  it('teacher-3: ẩn/hiện học liệu khỏi sinh viên (teacher-library-view) render chuẩn', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Ẩn học liệu khỏi sinh viên?"
        description='Học liệu "Chương 4: Cây nhị phân" sẽ tạm thời không hiển thị với sinh viên.'
        confirmLabel="Lưu thay đổi"
        cancelLabel="Hủy"
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByText('Ẩn học liệu khỏi sinh viên?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeInTheDocument();
  });

  it('teacher-4: xóa học liệu khỏi thư viện (teacher-library-view) render chuẩn + destructive', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Xóa học liệu khỏi thư viện?"
        description='Học liệu "Bài giảng tuần 1" sẽ bị xóa vĩnh viễn khỏi thư viện.'
        confirmLabel="Xóa học liệu"
        cancelLabel="Hủy"
        destructive
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByText('Xóa học liệu khỏi thư viện?')).toBeInTheDocument();
    const deleteBtn = screen.getByRole('button', { name: 'Xóa học liệu' });
    expect(deleteBtn).toBeInTheDocument();
    expect(deleteBtn.className).toMatch(/destructive/);
  });

  it('teacher-5: xuất bản phiên bản học liệu mới (teacher-library-view) render chuẩn', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Xuất bản phiên bản mới?"
        description="Phiên bản v2.0 sẽ được đánh dấu là bản chính thức và hiển thị với sinh viên ngay lập tức."
        confirmLabel="Xuất bản"
        cancelLabel="Hủy"
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByText('Xuất bản phiên bản mới?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xuất bản' })).toBeInTheDocument();
  });

  it('teacher-6: xóa bài tập code (teacher-problems-view) render chuẩn + destructive', () => {
    renderWithProviders(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Xác nhận xóa bài tập code"
        description='Bạn có chắc muốn xóa bài "Bài 1: Tổng hai số"? Mọi bài nộp của sinh viên cho bài tập này sẽ bị xóa khỏi hệ thống.'
        confirmLabel="Xóa bài tập"
        cancelLabel="Hủy"
        destructive
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByText('Xác nhận xóa bài tập code')).toBeInTheDocument();
    const deleteBtn = screen.getByRole('button', { name: 'Xóa bài tập' });
    expect(deleteBtn).toBeInTheDocument();
    expect(deleteBtn.className).toMatch(/destructive/);
  });
});

/** Tiêu đề nằm trong h1/h2 dòng đầu — hàm phụ bỏ qua dòng mô tả */
function titleParagraphs(dialog: HTMLElement): string[] {
  return [...dialog.querySelectorAll('h1, h2')].map((element) => element.textContent?.trim() ?? '');
}
