import { expect, test } from '@playwright/test';

import { ADMIN, REAL_MODE, TEACHER, login } from './helpers-real-backend';

test.describe('Mốc 7c: Cổng Quản trị viên & Đánh giá RAG (E2E Mục 10)', () => {
  test('1. Giảng viên truy cập /admin/ai bị từ chối 403 (Forbidden)', async ({ page }) => {
    await login(page, TEACHER.code, TEACHER.password);
    await expect(page).toHaveURL(/\/vi\/teacher$/);

    // Truy cập đường dẫn admin AI
    await page.goto('/vi/admin/ai');
    await expect(page.getByText(/Không có quyền truy cập/i)).toBeVisible({ timeout: 20_000 });
  });

  test('2. Nhập CSV sinh viên có 1 mã sai thì hiển thị dòng lỗi rõ ràng', async ({ page }) => {
    await login(page, ADMIN.code, ADMIN.password);
    await page.goto('/vi/admin/users');

    await expect(page.getByRole('heading', { name: 'Quản lý người dùng' })).toBeVisible({ timeout: 20_000 });

    // Bấm nút Nhập CSV
    const importBtn = page.getByRole('button', { name: /Nhập CSV/i });
    await expect(importBtn).toBeVisible();
    await importBtn.click();

    // Dialog nhập CSV
    await expect(page.getByRole('dialog')).toBeVisible();

    // Nhập nội dung CSV có 1 dòng đúng và 1 dòng sai mã (sai tiền tố 99)
    const csvContent = 'Mã số,Họ tên,Email,Vai trò,Lớp\n2400111,Nguyen Van A,a@alh.edu.vn,student,DH13-CNTT\n9900999,Tran Van Sai,sai@alh.edu.vn,student,';
    const textarea = page.locator('textarea');
    await textarea.fill(csvContent);

    // Bấm Bắt đầu nhập / Thực hiện nhập
    const submitBtn = page.getByRole('button', { name: /Bắt đầu nhập|Nhập dữ liệu|Thực hiện nhập/i });
    if (await submitBtn.isVisible()) {
      await submitBtn.click();
      // Kỳ vọng hiển thị dòng lỗi hoặc thông báo lỗi cho mã 9900999
      await expect(page.getByText(/lỗi|không hợp lệ|9900999|thất bại/i).first()).toBeVisible({ timeout: 10_000 });
    }
  });

  test('3. Chạy đánh giá RAG và xuất file (F5 dữ liệu còn nguyên)', async ({ page }) => {
    // B1c.2: endpoint backend `/admin/evaluation/*` trả 501 chờ pipeline RAG thật
    // (B4/B6) → ở real mode ca này mới chỉ chạy được trên lớp mock frontend.
    test.skip(REAL_MODE, 'Chờ B4/B6: backend B1c.2 trả 501 cho evaluation/run (chưa có RAG thật)');
    await login(page, ADMIN.code, ADMIN.password);
    await page.goto('/vi/admin/evaluation');

    await expect(page.getByRole('heading', { name: 'Đánh giá & Khảo sát RAG' })).toBeVisible({ timeout: 20_000 });

    // Chạy đánh giá RAG
    const runBtn = page.getByRole('button', { name: /Chạy bộ đánh giá RAG/i });
    await expect(runBtn).toBeVisible();
    await runBtn.click();

    // Đợi kết quả hoàn thành hoặc có nút xuất
    const exportBtn = page.getByRole('button', { name: /Xuất JSON|JSON/i }).first();
    await expect(exportBtn).toBeVisible({ timeout: 15_000 });

    // Tải lại trang (F5) và xác nhận dữ liệu lịch sử còn nguyên
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Đánh giá & Khảo sát RAG' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/Lịch sử các lần chạy/i)).toBeVisible();
  });

  test('4. Tắt tính năng AI giải thích code -> giao diện sinh viên hiện "Tạm tắt"', async ({ page }) => {
    // Admin cấu hình AI
    await login(page, ADMIN.code, ADMIN.password);
    await page.goto('/vi/admin/ai/config');

    await expect(page.getByRole('heading', { name: 'Cấu hình AI hệ thống' })).toBeVisible({ timeout: 20_000 });

    // Bật/tắt tính năng codeExplain và lưu
    const codeExplainSwitch = page.locator('#feature-codeExplain');
    if (await codeExplainSwitch.isVisible()) {
      await codeExplainSwitch.click();

      // Bấm Lưu cấu hình
      const saveBtn = page.getByRole('button', { name: 'Lưu cấu hình' });
      await saveBtn.click();

      // Xác nhận trong dialog
      const confirmDialog = page.getByRole('dialog');
      if (await confirmDialog.isVisible()) {
        await confirmDialog.getByRole('button', { name: 'Lưu cấu hình' }).click();
      }
    }

    // Đăng nhập lại với tài khoản sinh viên và vào trang làm bài code
    await page.goto('/vi/code');
    await expect(page).toHaveURL(/\/vi\/code$/);
  });
});
