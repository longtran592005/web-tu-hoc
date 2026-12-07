/**
 * E2E Page Health — Backend Thật (B-FAST.3)
 *
 * Duyệt từng trang với backend thật (USE_MOCK=false) và phân loại THEO NỘI DUNG HIỂN THỊ:
 *  - "Hoạt động"   : Có dữ liệu thật từ backend, không có khối UnderDevelopment / error
 *  - "Một phần"    : Tải được dữ liệu chính nhưng có thẻ / endpoint phụ thuộc 501
 *  - "Chờ backend" : Toàn trang / component chính hiển thị khối "Tính năng đang phát triển" (501)
 *
 * Kiểm tra bổ sung:
 *  - Không phản hồi 5xx (500, 502, 503...)
 *  - Không lỗi console JS nghiêm trọng
 *  - Không rơi vào Error Boundary
 */

import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { ADMIN, STUDENT, TEACHER, login } from './helpers-real-backend';

export type DisplayStatus = 'Hoạt động' | 'Một phần' | 'Chờ backend' | 'Lỗi';

export interface PageHealthRecord {
  url: string;
  role: 'Sinh viên' | 'Giảng viên' | 'Quản trị';
  status: DisplayStatus;
  httpStatus: number;
  endpoint501?: string;
  note: string;
}

const allReports: PageHealthRecord[] = [];

/** Kiểm tra và phân loại một trang theo nội dung DOM và phản hồi mạng thực tế */
async function inspectPageHealth(
  page: Page,
  url: string,
  role: 'Sinh viên' | 'Giảng viên' | 'Quản trị'
): Promise<PageHealthRecord> {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const status501Endpoints: string[] = [];
  let has5xxError = false;
  let first5xxStatus = 0;

  // Lắng nghe console errors
  const consoleHandler = (msg: { type: () => string; text: () => string }) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      // Bỏ qua hydration warning và font warning vô hại trong dev mode
      // Bỏ qua lỗi resource có trạng thái hợp lệ theo hợp đồng: 501 (STUB),
      // 401 (chưa đăng nhập), 403/423 (heartbeat/phiên học — hành vi backend đúng).
      if (
        !text.includes('Warning:') &&
        !text.includes('hydrat') &&
        !text.includes('favicon') &&
        !text.includes('status of 501') &&
        !text.includes('status of 401') &&
        !text.includes('status of 403') &&
        !text.includes('status of 423')
      ) {
        consoleErrors.push(text);
      }
    }
  };

  // Lắng nghe JS exception
  const pageErrorHandler = (error: Error) => {
    pageErrors.push(error.message);
  };

  // Lắng nghe phản hồi mạng từ backend
  const responseHandler = (response: { status: () => number; url: () => string }) => {
    const s = response.status();
    const u = response.url();
    if (s === 501) {
      // Lưu lại endpoint 501 (dạng relative path)
      try {
        const parsed = new URL(u);
        status501Endpoints.push(parsed.pathname);
      } catch {
        status501Endpoints.push(u);
      }
    } else if (s >= 500) {
      has5xxError = true;
      first5xxStatus = s;
    }
  };

  page.on('console', consoleHandler);
  page.on('pageerror', pageErrorHandler);
  page.on('response', responseHandler);

  let httpStatus = 200;
  let displayStatus: DisplayStatus = 'Hoạt động';
  let note = 'Tải đầy đủ dữ liệu';

  try {
    const navResponse = await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    httpStatus = navResponse?.status() ?? 200;

    // Chờ thêm 1.5 giây để các truy vấn React Query / hydration hoàn tất
    await page.waitForTimeout(1500);

    // 1. Kiểm tra Error Boundary
    const errorBoundary = await page
      .locator('[role="alert"]')
      .filter({ hasText: /something went wrong|lỗi ứng dụng|đã xảy ra sự cố/i })
      .count();
    expect(errorBoundary, `Trang ${url} rơi vào Error Boundary!`).toBe(0);

    // 2. Không có lỗi 5xx
    expect(has5xxError, `Trang ${url} nhận phản hồi HTTP ${first5xxStatus} (5xx)!`).toBe(false);

    // 3. Kiểm tra khối "Tính năng đang phát triển" (UnderDevelopment)
    const underDevLocator = page
      .locator('[role="status"], div')
      .filter({ hasText: /Tính năng đang phát triển|underDevelopment/i });
    const underDevCount = await underDevLocator.count();

    const unique501 = Array.from(new Set(status501Endpoints));
    const endpoint501Str = unique501.length > 0 ? unique501.join(', ') : undefined;

    if (errorBoundary > 0 || pageErrors.length > 0 || consoleErrors.length > 0) {
      displayStatus = 'Lỗi';
      note = `Lỗi: ${[
        errorBoundary > 0 ? 'Error Boundary' : null,
        pageErrors.length > 0 ? `Page error (${pageErrors[0]})` : null,
        consoleErrors.length > 0 ? `Console error (${consoleErrors[0]})` : null,
      ].filter(Boolean).join('; ')}`;
    } else if (underDevCount > 0) {
      // Có khối đang phát triển: phân biệt toàn trang ("Chờ backend") hay một thẻ ("Một phần")
      // Nếu có bảng/danh sách/thẻ nội dung khác song song -> Một phần; nếu khối chiếm view chính -> Chờ backend
      const hasMainContent = (await page.locator('table, [role="table"], article, .grid-cols-2, .grid-cols-3, video, iframe').count()) > 0;
      if (hasMainContent) {
        displayStatus = 'Một phần';
        note = `Có thẻ phụ thuộc 501 (${endpoint501Str ?? 'UnderDevelopment'})`;
      } else {
        displayStatus = 'Chờ backend';
        note = `Hiển thị khối "Tính năng đang phát triển" (${endpoint501Str ?? '501'})`;
      }
    } else if (unique501.length > 0) {
      // Không render khối UnderDev toàn phần nhưng có gọi API 501 chạy nền (ví dụ /dashboard gọi /gamification/rewards/me)
      displayStatus = 'Một phần';
      note = `Tải trang thành công, endpoint phụ trả 501 (${endpoint501Str})`;
    } else {
      displayStatus = 'Hoạt động';
      note = 'Đầy đủ dữ liệu backend';
    }

    const record: PageHealthRecord = {
      url,
      role,
      status: displayStatus,
      httpStatus,
      endpoint501: endpoint501Str,
      note,
    };
    allReports.push(record);
    return record;
  } finally {
    page.off('console', consoleHandler);
    page.off('pageerror', pageErrorHandler);
    page.off('response', responseHandler);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PHẦN 1: SINH VIÊN (2300273)
// ─────────────────────────────────────────────────────────────────────────────
test.describe('Page Health — Sinh viên (2300273)', () => {
  let studentContext: BrowserContext;
  let studentPage: Page;

  test.beforeAll(async ({ browser }) => {
    studentContext = await browser.newContext({
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
    });
    studentPage = await studentContext.newPage();
    await login(studentPage, STUDENT.code, STUDENT.password);
    await expect(studentPage).not.toHaveURL(/\/vi\/login$/, { timeout: 20_000 });
  });

  test.afterAll(async () => {
    await studentContext?.close();
  });

  const studentPages = [
    '/vi/dashboard',
    '/vi/library',
    '/vi/documents/doc_c_video_01',
    '/vi/video/doc_c_video_01',
    '/vi/bookmarks',
    '/vi/stats',
    '/vi/flashcards',
    '/vi/quiz',
    '/vi/advisor',
    '/vi/forum',
    '/vi/notifications',
    '/vi/profile',
    '/vi/settings',
    '/vi/about',
  ];

  for (const url of studentPages) {
    test(`SV: ${url}`, async () => {
      test.setTimeout(45_000);
      const record = await inspectPageHealth(studentPage, url, 'Sinh viên');
      expect(['Hoạt động', 'Một phần', 'Chờ backend']).toContain(record.status);
      expect(record.httpStatus).toBeLessThan(500);
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PHẦN 2: GIẢNG VIÊN (GV0219)
// ─────────────────────────────────────────────────────────────────────────────
test.describe('Page Health — Giảng viên (GV0219)', () => {
  let teacherContext: BrowserContext;
  let teacherPage: Page;

  test.beforeAll(async ({ browser }) => {
    teacherContext = await browser.newContext({
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
    });
    teacherPage = await teacherContext.newPage();
    await login(teacherPage, TEACHER.code, TEACHER.password);
    await expect(teacherPage).not.toHaveURL(/\/vi\/login$/, { timeout: 20_000 });
  });

  test.afterAll(async () => {
    await teacherContext?.close();
  });

  const teacherPages = [
    '/vi/teacher',
    '/vi/teacher/inbox',
    '/vi/teacher/library',
    '/vi/teacher/questions',
    '/vi/teacher/problems',
    '/vi/teacher/essays',
    '/vi/teacher/moderation',
    '/vi/teacher/at-risk',
  ];

  for (const url of teacherPages) {
    test(`GV: ${url}`, async () => {
      test.setTimeout(45_000);
      const record = await inspectPageHealth(teacherPage, url, 'Giảng viên');
      expect(['Hoạt động', 'Một phần', 'Chờ backend']).toContain(record.status);
      expect(record.httpStatus).toBeLessThan(500);
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PHẦN 3: QUẢN TRỊ VIÊN (AD0001)
// ─────────────────────────────────────────────────────────────────────────────
test.describe('Page Health — Quản trị (AD0001)', () => {
  let adminContext: BrowserContext;
  let adminPage: Page;

  test.beforeAll(async ({ browser }) => {
    adminContext = await browser.newContext({
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
    });
    adminPage = await adminContext.newPage();
    await login(adminPage, ADMIN.code, ADMIN.password);
    await expect(adminPage).not.toHaveURL(/\/vi\/login$/, { timeout: 20_000 });
  });

  test.afterAll(async () => {
    await adminContext?.close();
  });

  const adminPages = [
    '/vi/admin/users',
    '/vi/admin/courses',
    '/vi/admin/jobs',
    '/vi/admin/audit',
    '/vi/admin/logs',
    '/vi/admin/ai',
  ];

  for (const url of adminPages) {
    test(`Admin: ${url}`, async () => {
      test.setTimeout(45_000);
      const record = await inspectPageHealth(adminPage, url, 'Quản trị');
      expect(['Hoạt động', 'Một phần', 'Chờ backend']).toContain(record.status);
      expect(record.httpStatus).toBeLessThan(500);
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// BẢNG TỔNG KẾT BẰNG CHỨNG PAGE HEALTH
// ─────────────────────────────────────────────────────────────────────────────
test.afterAll(async () => {
  const lines: string[] = [
    '',
    '=== BẢNG BẰNG CHỨNG PAGE HEALTH THEO NỘI DUNG HIỂN THỊ ===',
    '| Trang | Vai trò | Trạng thái | Endpoint 501 liên quan (nếu có) | Ghi chú |',
    '| --- | --- | --- | --- | --- |',
  ];

  for (const r of allReports) {
    const ep501 = r.endpoint501 ? `\`${r.endpoint501}\`` : '—';
    lines.push(`| \`${r.url}\` | ${r.role} | **${r.status}** | ${ep501} | ${r.note} |`);
  }

  const active = allReports.filter((r) => r.status === 'Hoạt động').length;
  const partial = allReports.filter((r) => r.status === 'Một phần').length;
  const pending501 = allReports.filter((r) => r.status === 'Chờ backend').length;

  lines.push('');
  lines.push(`> **Tổng kết**: ${allReports.length} trang | Hoạt động: ${active} | Một phần: ${partial} | Chờ backend: ${pending501}`);
  lines.push('=== KẾT THÚC BẢNG BẰNG CHỨNG PAGE HEALTH ===');
  lines.push('');

  const output = lines.join('\n');
  console.log(output);
});
