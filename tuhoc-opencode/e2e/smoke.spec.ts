import { expect, test, type Page } from '@playwright/test';

/**
 * Kiểm thử khói (smoke) cho mốc 1:
 *  1. Người chưa đăng nhập bị đưa về trang đăng nhập.
 *  2. Sinh viên đăng nhập và thấy trang tổng quan.
 *  3. Giảng viên đăng nhập và được đưa về trang cá nhân (mốc 1 chưa có dashboard giảng viên).
 *
 * Tất cả chạy ở chế độ mock nên không cần backend.
 */

const STUDENT = { code: '2300273', password: '123456' };
const TEACHER = { code: 'GV0219', password: '123456' };

async function login(page: Page, code: string, password: string) {
  await page.goto('/vi/login');
  await page.getByLabel('Mã sinh viên / cán bộ').fill(code);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
}

test('người chưa đăng nhập được đưa từ trang gốc về trang đăng nhập', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/vi\/login$/);
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible();
});

test('sinh viên đăng nhập và thấy tổng quan học tập', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);

  await expect(page).toHaveURL(/\/vi\/dashboard$/);
  if (process.env.NEXT_PUBLIC_USE_MOCK === 'false') {
    /* Backend thật B1: các widget tổng quan (pomodoro, flashcard, XP…) thuộc
     * B2+ và trả 501 STUB_ENDPOINT theo hợp đồng (không mock). Vùng nội dung
     * chính phải hiển thị đúng trạng thái đó trong khi shell + nav nguyên vẹn. */
    await expect(page.getByText(/Chức năng chưa triển khai/i)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('link', { name: 'Trang cá nhân' })).toBeVisible();
  } else {
    await expect(page.getByRole('heading', { name: 'Tổng quan học tập của bạn' })).toBeVisible({ timeout: 20_000 });
  }

  // Bảng điều hướng và các thẻ chính của dashboard sinh viên
  await expect(page.getByRole('link', { name: /Tổng quan/ }).first()).toBeVisible();
});

test('giảng viên đăng nhập và được đưa về bảng điều khiển giảng viên', async ({ page }) => {
  await login(page, TEACHER.code, TEACHER.password);

  await expect(page).toHaveURL(/\/vi\/teacher$/);
  await expect(page.getByRole('heading', { name: /Tổng quan lớp học/ })).toBeVisible({ timeout: 20_000 });
});

test('điều hướng sinh viên: mọi mục trong thanh điều hướng đã sẵn sàng từ mốc 1–6', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);
  await expect(page).toHaveURL(/\/vi\/dashboard$/);

  // Sau mốc 6, thanh điều hướng của sinh viên không còn mục "kế hoạch" nào nữa:
  // các mục chưa phát triển của mốc sau (bảng điều khiển giảng viên, phần quản trị,
  // trang TTS giấy...) là những mục KHÔNG nằm trong nav sinh viên.
  const plannedItems = page
    .locator('nav[aria-label="Điều hướng chính"] button[aria-disabled="true"]');
  await expect(plannedItems).toHaveCount(0, { timeout: 20_000 });

  // Mục công cụ của mốc 6 đều là link thật (không phải nút-disabled) và click được
  for (const [name, path] of [
    ['Diễn đàn', '/vi/forum'],
    ['Ghi chú', '/vi/notes'],
    ['Lịch & deadline', '/vi/calendar'],
    ['Tìm kiếm', '/vi/search'],
    ['Thành tích & XP', '/vi/achievements'],
    ['Thông báo', '/vi/notifications'],
  ] as const) {
    const link = page.getByRole('link', { name, exact: true }).first();
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', path);
  }
});

test('sinh viên 2300273 mở /about thấy Khoa Công nghệ và Kỹ thuật và danh sách đúng', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);
  await expect(page).toHaveURL(/\/vi\/dashboard$/);
  await page.goto('/vi/about');
  await expect(page).toHaveURL(/\/vi\/about$/);
  await expect(page.getByRole('heading', { name: /Giới thiệu trường/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Khoa Công nghệ và Kỹ thuật/i })).toBeVisible();
  await expect(page.getByText('Thông tin do nhà trường cung cấp').first()).toBeVisible();
  await expect(page.getByText('Trường Đại học Thái Bình').first()).toBeVisible();
  await expect(page.getByRole('cell', { name: 'CNTT', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'CK', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'DDT', exact: true })).toBeVisible();
});
