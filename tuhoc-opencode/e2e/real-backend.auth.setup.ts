/**
 * Setup project `real-backend-auth`: đăng nhập ADMIN MỘT LẦN và lưu phiên
 * (storageState) để các ca admin (`real-backend.admin.spec.ts`) KHÔNG phải
 * đăng nhập lại → tránh hàng chục giây chờ rate-limit 429 của backend thật.
 *
 * Cách chạy (khi real mode): npm run test:real-backend
 * (script set NEXT_PUBLIC_USE_MOCK=false rồi gọiPlaywright với 2 project).
 */
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { ADMIN, ADMIN_STATE_FILE, login } from './helpers-real-backend';

test.describe.configure({ mode: 'serial' });

test('Admin: đăng nhập một lần và lưu phiên (storageState) cho nhóm ca admin', async ({ page }) => {
  mkdirSync('e2e/.auth', { recursive: true });
  await login(page, ADMIN.code, ADMIN.password);
  await expect(page).not.toHaveURL(/\/vi\/login$/, { timeout: 10_000 });

  // Lưu cookie phiên (alh_session/alh_refresh httpOnly) ra file để project
  // `real-backend-admin` tái sử dụng — không đăng nhập lại.
  await page.context().storageState({ path: ADMIN_STATE_FILE });
});
