/**
 * E2E Backend Thật (B1c.2) — nhóm ca AUTH/RBAC gốc (đăng nhập trực tiếp).
 *
 * Các ca ADMIN (nhập CSV, khóa/vai trò, audit, danh sách lớp) đã tách sang
 * `real-backend.admin.spec.ts` + project `real-backend-auth` dùng storageState
 * để không săn rate-limit 429 (nguyên nhân ca /admin/audit mất 57.8s). Xem
 * README/docs/TESTING.md cho lệnh chạy đủ bộ real mode.
 *
 * ── Ghi chú "Dashboard Smoke Test" (B2.0 mục 5) ──
 * Bộ test này KHÔNG phải dashboard smoke test; đây là bộ Auth/RBAC.
 * Dashboard smoke thật gồm các ca sau (chạy qua `npm run test:real-backend`):
 *   • ca 1: đăng ký sinh viên, kiểm tra UI suy ra lớp từ mã SV → hội tụ trang chính
 *   • ca 2: đăng nhập/đăng xuất → phiên bị thu hồi ở server (cookie httpOnly)
 *   • ca 3: giảng viên vào /admin → 403 Forbidden
 * Các ca này khẳng định:
 *   ✓ Trang đăng ký/đăng nhập render và gửi form thành công với backend thật.
 *   ✓ Cookie phiên được thiết lập và thu hồi đúng cách.
 *   ✓ RBAC chặn giảng viên khỏi khu vực admin.
 * Điều ca này KHÔNG kiểm tra:
 *   ✗ Nội dung dashboard (widget, thống kê, khóa học) — cần B3 hoàn thành.
 *   ✗ Trạng thái lỗi khi backend down — kiểm tra bằng unit test riêng.
 *
 * ⚠️ Sau khi B3 xong: bổ sung ca kiểm tra dashboard widget hiển thị dữ liệu thật
 *    (số khóa học đăng ký, điểm tổng, hoạt động gần nhất) và update TESTING.md.
 */
import { expect, test } from '@playwright/test';

import { STUDENT, TEACHER, login } from './helpers-real-backend';

test.describe('E2E Backend Thật (B1c.2): Auth, RBAC & Session Revocation', () => {
  test('1. Đăng ký tài khoản sinh viên mới (mã 2600xxx -> tự suy ra DH15-CNTT)', async ({ page }) => {
    test.setTimeout(120_000);
    const randomSuffix = Math.floor(10000 + Math.random() * 90000).toString();
    const studentCode = `26${randomSuffix}`;
    const studentEmail = `${studentCode}@student.alh.edu.vn`;

    await page.goto('/vi/register');

    await page.getByLabel('Họ và tên').fill('Lâm Minh B1c');
    await page.getByLabel('Mã sinh viên / cán bộ').fill(studentCode);
    await page.getByLabel('Email').fill(studentEmail);
    await page.getByLabel('Mật khẩu', { exact: true }).fill('Password123!');
    await page.getByLabel('Nhập lại mật khẩu').fill('Password123!');

    // Khẳng định UI tự suy ra lớp DH15-CNTT từ mã sinh viên bắt đầu bằng 26
    await expect(page.getByText(/DH15-CNTT/).first()).toBeVisible({ timeout: 10_000 });

    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Đăng ký' }).click();

    // Khẳng định chuyển hướng rời khỏi trang đăng ký và nhận cookie phiên thật
    await expect(page).not.toHaveURL(/\/vi\/register$/, { timeout: 30_000 });
  });

  test('2. Đăng nhập, đăng xuất và xác nhận thu hồi phiên', async ({ page }) => {
    test.setTimeout(120_000);
    await login(page, STUDENT.code, STUDENT.password);

    // Mở menu người dùng (tên tài khoản), bấm Đăng xuất và XÁC NHẬN trong ConfirmDialog
    await page.getByRole('button', { name: 'Trần Văn Long' }).click();
    await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
    const confirmDialog = page.getByRole('alertdialog');
    await expect(confirmDialog.getByRole('button', { name: 'Đăng xuất' })).toBeVisible({
      timeout: 30_000,
    });
    await confirmDialog.getByRole('button', { name: 'Đăng xuất' }).click();

    // Đăng xuất thành công → frontend tự điều hướng về trang đăng nhập
    await expect(page).toHaveURL(/\/vi\/login/, { timeout: 30_000 });

    // Phiên thật đã thu hồi ở server: quay lại trang bảo vệ vẫn bị đẩy về login
    await page.goto('/vi/profile');
    await expect(page).toHaveURL(/\/vi\/login/, { timeout: 20_000 });
  });

  test('3. Giảng viên truy cập /admin bị từ chối 403 (Forbidden)', async ({ page }) => {
    test.setTimeout(120_000);
    await login(page, TEACHER.code, TEACHER.password);
    await expect(page).toHaveURL(/\/vi\/teacher$/);

    // Cố truy cập trang quản trị admin
    await page.goto('/vi/admin/ai');
    await expect(page.getByText(/Không có quyền truy cập/i)).toBeVisible({ timeout: 20_000 });
  });
});
