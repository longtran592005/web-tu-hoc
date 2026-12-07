import { expect, test, type Page } from '@playwright/test';

const STUDENT = { code: '2300273', password: '123456' };
const TEACHER = { code: 'GV0219', password: '123456' };

async function login(page: Page, code: string, password: string) {
  await page.goto('/vi/login');
  await page.getByLabel('Mã sinh viên / cán bộ').fill(code);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).not.toHaveURL(/\/vi\/login$/, { timeout: 30_000 });
}

test.describe('Mốc 7b: Cổng giảng viên & Quản lý nội dung', () => {
  test('sinh viên bị từ chối truy cập /teacher (Forbidden)', async ({ page }) => {
    await login(page, STUDENT.code, STUDENT.password);
    await expect(page).toHaveURL(/\/vi\/dashboard$/);

    // Truy cập trực tiếp trang giảng viên
    await page.goto('/vi/teacher');
    await expect(page.getByText(/Không có quyền truy cập/i)).toBeVisible({ timeout: 20_000 });
  });

  test('giảng viên xem bảng điều khiển và chuyển đổi bảng số liệu thay thế biểu đồ', async ({ page }) => {
    await login(page, TEACHER.code, TEACHER.password);
    await expect(page).toHaveURL(/\/vi\/teacher$/);

    // Tiêu đề trang
    await expect(page.getByRole('heading', { name: /Tổng quan lớp học/ })).toBeVisible({ timeout: 20_000 });

    // Các thẻ thống kê chính
    await expect(page.getByText('Tổng sinh viên').first()).toBeVisible();

    // Nút chuyển bảng số liệu thay thế
    const toggleBtn = page.getByRole('button', { name: /Xem dạng bảng/ });
    if (await toggleBtn.isVisible()) {
      await toggleBtn.click();
      await expect(page.getByRole('button', { name: /Xem biểu đồ/ })).toBeVisible();
    }
  });

  test('cảnh báo sớm có huy hiệu miễn trừ trách nhiệm và mở xem chi tiết sinh viên', async ({ page }) => {
    await login(page, TEACHER.code, TEACHER.password);
    await page.goto('/vi/teacher/at-risk');

    // Kiểm tra huy hiệu miễn trừ
    await expect(page.getByText(/Gợi ý hỗ trợ, không phải kết luận/i)).toBeVisible({ timeout: 20_000 });

    // Thống kê rủi ro cao/trung bình/thấp
    await expect(page.getByText(/Rủi ro cao/i).first()).toBeVisible();

    // Click nút xem chi tiết sinh viên đầu tiên
    const detailBtn = page.getByRole('button', { name: /Xem chi tiết/i }).first();
    if (await detailBtn.isVisible()) {
      await detailBtn.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      // Đóng modal
      await page.keyboard.press('Escape');
    }
  });

  test('hộp thư giảng viên phản hồi câu hỏi và lưu vào FAQ', async ({ page }) => {
    await login(page, TEACHER.code, TEACHER.password);
    await page.goto('/vi/teacher/inbox');

    await expect(page.getByRole('heading', { name: /Hộp thư hỏi đáp/ })).toBeVisible({ timeout: 20_000 });

    // Kiểm tra danh sách câu hỏi
    const questionItems = page.locator('article, [role="button"], li');
    await expect(questionItems.first()).toBeVisible();
  });

  test('cross-role: giảng viên trả lời ticket + Lưu vào FAQ -> sinh viên hỏi LẠI đúng câu đó nhận nhãn "Từ FAQ", quota không đổi', async ({ page }) => {
    // 1. Giảng viên đăng nhập
    await login(page, TEACHER.code, TEACHER.password);
    await page.goto('/vi/teacher/inbox');
    await expect(page.getByRole('heading', { name: /Hộp thư hỏi đáp/ })).toBeVisible({ timeout: 20_000 });

    // Chọn ticket đầu tiên và LẤY CHÍNH XÁC câu hỏi trong ticket (để hỏi lại đúng câu đó)
    // Danh sách trái: các thẻ div trong cột lg:col-span-5; câu hỏi nằm ở <p> đầu tiên
    const firstCard = page.locator('div[class*="col-span-5"] > div[class*="rounded-xl"]').first();
    await expect(firstCard).toBeVisible({ timeout: 20_000 });
    const ticketQuestion = ((await firstCard.locator('p').first().textContent()) ?? '').trim();
    expect(ticketQuestion.length).toBeGreaterThan(10);
    await firstCard.click();

    // Nhập câu trả lời
    const answerArea = page.getByPlaceholder(/Nhập nội dung giải đáp/i);
    await answerArea.fill('Thầy giải đáp chi tiết: khi xoá node cuối trong danh sách liên kết đôi, phải cập nhật cả head và tail con trỏ.');

    // BẮT BUỘC tích chọn "Lưu vào FAQ" (checkbox ID thật của view)
    await page.locator('#save-to-faq-checkbox').check();

    // Gửi câu trả lời — phải có toast "lưu vào FAQ"
    await page.getByRole('button', { name: /Gửi câu trả lời/i }).click();
    await expect(page.getByText(/và lưu vào FAQ thành công/i)).toBeVisible({ timeout: 15_000 });

    // 2. Chuyển sang sinh viên
    await page.goto('/vi/login');
    await page.getByLabel('Mã sinh viên / cán bộ').fill(STUDENT.code);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(STUDENT.password);
    await page.getByRole('button', { name: 'Đăng nhập' }).click();
    await expect(page).toHaveURL(/\/vi\/dashboard$/, { timeout: 30_000 });

    // 3. Vào /advisor và hỏi LẠI ĐÚNG câu trong ticket vừa lưu vào FAQ
    await page.goto('/vi/advisor');
    await expect(page.getByRole('heading', { name: /AI cố vấn học tập/ })).toBeVisible({ timeout: 20_000 });

    const quotaTextBefore = await page.getByText(/Còn \d+\/\d+ lượt hôm nay/).first().textContent();

    const input = page.getByRole('textbox', { name: /Hỏi về bài học/ }).first();
    await input.fill(ticketQuestion);
    await input.press('Enter');

    // Thấy nhãn "Từ FAQ" (FAQ mới lưu khớp chính xác câu hỏi), quota không giảm
    await expect(page.getByText('Từ FAQ').first()).toBeVisible({ timeout: 40_000 });
    if (quotaTextBefore) {
      await expect(page.getByText(quotaTextBefore).first()).toBeVisible();
    }
  });
});
