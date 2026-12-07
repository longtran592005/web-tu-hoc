/**
 * E2E Backend Thật — nhóm ca ADMIN (chạy sau setup `real-backend-auth`).
 *
 * B1c.2: các ca này KHÔNG đăng nhập lại (dùng storageState từ setup) — nguyên
 * nhân ca /admin/audit mất 57.8s trước đây là CHUỖI 429 rate-limit do mỗi ca
 * đăng nhập lại AD0001 trong cửa sổ 60s. Giờ đăng nhập đúng một lần.
 *
 * Cách chạy: npm run test:real-backend (--project=real-backend-admin).
 */
import { expect, test } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

test.describe('E2E Backend Thật (B1c.2): nhóm admin qua storageState', () => {
  test('4. Admin xem /admin/users và nhập CSV có 1 mã sai', async ({ page }) => {
    await page.goto('/vi/admin/users');
    await expect(page.getByRole('heading', { name: 'Quản lý người dùng' })).toBeVisible({
      timeout: 20_000,
    });

    // Bấm nút Nhập CSV
    const importBtn = page.getByRole('button', { name: /Nhập CSV/i });
    await expect(importBtn).toBeVisible();
    await importBtn.click();

    // Nhập CSV có dòng hợp lệ và dòng mã sai (9900999)
    const csvContent =
      'Mã số,Họ tên,Email,Vai trò,Lớp\n2400111,Nguyen Van A,a@alh.edu.vn,student,DH13-CNTT\n9900999,Tran Van Sai,sai@alh.edu.vn,student,';
    const textarea = page.locator('textarea');
    await textarea.fill(csvContent);

    const submitBtn = page.getByRole('button', { name: /Bắt đầu nhập|Nhập dữ liệu|Thực hiện nhập/i });
    if (await submitBtn.isVisible()) {
      await submitBtn.click();
      await expect(
        page.getByText(/lỗi|không hợp lệ|9900999|thất bại/i).first(),
      ).toBeVisible({ timeout: 15_000 });
    }
  });

  test('5. Admin khóa / mở khóa người dùng và đổi vai trò (ConfirmDialog)', async ({ page }) => {
    await page.goto('/vi/admin/users');
    await expect(page.getByRole('heading', { name: 'Quản lý người dùng' })).toBeVisible({
      timeout: 20_000,
    });

    // Dòng của sinh viên đăng ký mới (2600888) — cần ca 1 (project real-backend)
    // đã chạy trước trong cùng DB. Bảng tải async sau heading, nên CHỜ row
    // (15s) rồi mới quyết định skip — không đếm ngay (tránh race count 0).
    const rowNew = page.locator('tr', { hasText: '2600888' });
    try {
      await expect(rowNew.first()).toBeVisible({ timeout: 15_000 });
    } catch {
      test.skip(true, 'Cần ca 1 (đăng ký 2600888) đã chạy trước trong cùng khối DB');
      return;
    }

    // KHÓA: icon-button có title "Khóa tài khoản" → POST /admin/users/:id/toggle-status
    await rowNew.getByRole('button', { name: 'Khóa tài khoản' }).click();
    await expect(rowNew.getByText('Bị khóa')).toBeVisible({ timeout: 10_000 });

    // MỞ KHÓA: cùng nút giờ có title "Mở khóa"
    await rowNew.getByRole('button', { name: 'Mở khóa' }).click();
    await expect(rowNew.getByText('Hoạt động')).toBeVisible({ timeout: 10_000 });

    // ĐỔI VAI TRÒ bằng ConfirmDialog (AppShell dùng vai trò ARIA alertdialog)
    await rowNew.getByRole('button', { name: /Đổi vai trò/i }).click();
    const confirmDialog = page.getByRole('alertdialog');
    await expect(confirmDialog).toBeVisible({ timeout: 10_000 });
    const confirmBtn = confirmDialog.getByRole('button', { name: /Xác nhận/i });
    await expect(confirmBtn).toBeVisible({ timeout: 5_000 });
    await confirmBtn.click();
    // Xác nhận xong dialog đóng → PATCH /admin/users/:id/role đã chạy thật
    await expect(confirmDialog).not.toBeVisible({ timeout: 10_000 });
  });

  test('6. Admin xem /admin/audit < 5s (không còn chờ rate-limit giữa các ca)', async ({ page }) => {
    const startedAt = Date.now();
    await page.goto('/vi/admin/audit');

    // Trang audit đọc dữ liệu thật (/admin/audit, limit 100 row mới nhất)
    await expect(
      page.getByRole('heading', { name: /Nhật ký kiểm toán|Audit/i }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('table')).toBeVisible({ timeout: 10_000 });

    const elapsedSeconds = (Date.now() - startedAt) / 1000;
    // Trước B1c.2 ca này mất 57.8s (chuỗi 429). Sau refactor storageState:
    // mục tiêu < 5s cho cả lượt điều hướng + render bảng.
    expect(elapsedSeconds).toBeLessThan(5);
    // eslint-disable-next-line no-console
    console.log(`[real-backend] ca 6: /admin/audit hiển thị trong ${elapsedSeconds.toFixed(2)}s`);
  });

  test('7. Giảng viên GV0219 chỉ thấy lớp được phân công so với GV0345 trên trang quản lý', async ({ page }) => {
    await page.goto('/vi/admin/users');
    await expect(page.getByRole('heading', { name: 'Quản lý người dùng' })).toBeVisible({
      timeout: 20_000,
    });

    // Tìm dòng của GV0219 và khẳng định có DH13-CNTT
    const gv0219Row = page.locator('tr', { hasText: 'GV0219' });
    await expect(gv0219Row).toBeVisible({ timeout: 15_000 });
    await expect(gv0219Row).toContainText('DH13-CNTT');
    await expect(gv0219Row).not.toContainText('DH14-CNTT');

    // Tìm dòng của GV0345 và khẳng định có DH14-CNTT
    const gv0345Row = page.locator('tr', { hasText: 'GV0345' });
    await expect(gv0345Row).toBeVisible({ timeout: 15_000 });
    await expect(gv0345Row).toContainText('DH14-CNTT');
    await expect(gv0345Row).not.toContainText('DH13-CNTT');
  });
});
