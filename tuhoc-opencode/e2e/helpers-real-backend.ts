/**
 * Dùng chung cho các ca E2E chạy với BACKEND THẬT (real mode).
 *
 * Rate-limit thật của backend: 5 lượt đăng nhập/phút mỗi mã, cửa sổ trượt 60s.
 * Khi nhiều ca dùng chung một mã (AD0001) dồn trong vài giây, kết quả 429 là
 * hành vi ĐÚNG của backend — không hạ rào chắn; điều chỉnh ở phía test: chờ hết
 * cửa sổ rồi thử lại đúng MỘT lần.
 */
import { expect, test, type Page } from '@playwright/test';

export const STUDENT = { code: '2300273', password: '123456' } as const;
export const TEACHER = { code: 'GV0219', password: '123456' } as const;
export const TEACHER_2 = { code: 'GV0345', password: '123456' } as const;
export const ADMIN = { code: 'AD0001', password: '123456' } as const;

/** Real mode = backend thật (compose alh_api) thay vì lớp mock frontend. */
export const REAL_MODE = process.env.NEXT_PUBLIC_USE_MOCK !== 'true';

/** File storageState phiên admin (project real-backend-admin dùng lại). */
export const ADMIN_STATE_FILE = 'e2e/.auth/admin-state.json';

export async function login(page: Page, code: string, password: string): Promise<void> {
  await page.goto('/vi/login');
  await page.getByLabel('Mã sinh viên / cán bộ').fill(code);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  try {
    await expect(page).not.toHaveURL(/\/vi\/login$/, { timeout: 10_000 });
  } catch {
    // 429 do cửa sổ trượt 60 giây: chờ hết cửa sổ rồi thử lại đúng một lần.
    test.info().annotations.push({ type: 'note', description: 'Đăng nhập chờ hết cửa sổ rate-limit 60s (429)' });
    await page.waitForTimeout(45_000);
    await page.getByRole('button', { name: 'Đăng nhập' }).click();
    await expect(page).not.toHaveURL(/\/vi\/login$/, { timeout: 45_000 });
  }
}
