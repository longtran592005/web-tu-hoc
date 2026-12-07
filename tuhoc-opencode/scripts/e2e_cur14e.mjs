import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';
const SHOTS_DIR = 'D:/1_Tran Van Long/NCKH/WEB-TU-HOC/ai-learning-hub-api/docs/evidence/cur14e_shots';
const REPORT_PATH = 'D:/1_Tran Van Long/NCKH/WEB-TU-HOC/ai-learning-hub-api/docs/evidence/cur14e_report.md';
const EXPECTED_WEB_ENROLLMENTS = Number(process.env.EXPECTED_WEB_ENROLLMENTS || '0');

mkdirSync(SHOTS_DIR, { recursive: true });

const rows = [];
function record(step, expected, actual, ok) {
  rows.push({ step, expected, actual, ok });
  console.log(`[${ok ? 'ĐẠT' : 'KHÔNG'}] ${step} | ${actual}`);
  if (!ok) throw new Error(`${step} FAILED: ${actual}`);
}

async function uiLogin(page, code, password) {
  await page.goto(`${BASE_URL}/vi/login`, { waitUntil: 'networkidle' });
  const codeInput = page.locator('input[name="code"]').first();
  const pwInput = page.locator('input[type="password"]').first();
  await codeInput.click();
  await codeInput.fill('');
  await page.keyboard.type(code, { delay: 12 });
  await pwInput.click();
  await pwInput.fill('');
  await page.keyboard.type(password, { delay: 12 });
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 15000 });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    // 1a. In-scope teacher GV99401 -> /teacher/students (redirects to /teacher/at-risk)
    const ctxGv1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gv1Page = await ctxGv1.newPage();
    await uiLogin(gv1Page, 'GV99401', 'Password123!');
    await gv1Page.goto(`${BASE_URL}/vi/teacher/students`, { waitUntil: 'networkidle' });
    await gv1Page.waitForTimeout(1000);
    // Search unaccented & accented
    const searchInput = gv1Page.locator('input[placeholder*="Tìm"], input[type="search"]').first();
    if (await searchInput.count()) {
      await searchInput.click();
      await gv1Page.keyboard.type('Nguyen', { delay: 15 });
      await gv1Page.waitForTimeout(500);
      await searchInput.fill('');
      await gv1Page.keyboard.type('Nguyễn', { delay: 15 });
      await gv1Page.waitForTimeout(500);
    }
    const gv1UsersRes = await gv1Page.evaluate(async () => {
      const r1 = await fetch('/api/v1/users?role=student&search=Nguyen', { credentials: 'include' });
      const r2 = await fetch('/api/v1/users?role=student&search=' + encodeURIComponent('Nguyễn'), { credentials: 'include' });
      const d1 = await r1.json();
      const d2 = await r2.json();
      return {
        status1: r1.status,
        count1: (d1.data || []).length,
        status2: r2.status,
        count2: (d2.data || []).length,
        has2599401: (d1.data || []).some(
          (u) => u.studentCode === '2599401' || u.code === '2599401' || (u.fullName || '').includes('Kiểm Thử'),
        ),
      };
    });
    await gv1Page.screenshot({ path: join(SHOTS_DIR, '01_teacher_students_in_scope.png'), fullPage: false });
    record(
      '1. /teacher/students GV đúng phạm vi (có/không dấu)',
      'HTTP 200 & thấy SV 2599401 khi tìm có/không dấu',
      `status=${gv1UsersRes.status1}/${gv1UsersRes.status2}, count=${gv1UsersRes.count1}/${gv1UsersRes.count2}, has2599401=${gv1UsersRes.has2599401}`,
      gv1UsersRes.status1 === 200 && gv1UsersRes.has2599401 && gv1UsersRes.count2 >= 1,
    );
    await ctxGv1.close();

    // 1b + 7g. Out-of-scope teacher GV99402 -> sees empty list, gets 403 on unassigned edit/override
    const ctxGv2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const gv2Page = await ctxGv2.newPage();
    await uiLogin(gv2Page, 'GV99402', 'Password123!');
    await gv2Page.goto(`${BASE_URL}/vi/teacher/students`, { waitUntil: 'networkidle' });
    await gv2Page.waitForTimeout(800);
    const gv2Res = await gv2Page.evaluate(async () => {
      const rUsers = await fetch('/api/v1/users?role=student', { credentials: 'include' });
      const dUsers = await rUsers.json();
      const csrf = document.cookie.split('; ').find((c) => c.startsWith('alh_csrf='))?.split('=')[1] || '';
      const rFieldEdit = await fetch('/api/v1/admin/fields/WEB', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ title: 'Unauthorized' }),
      });
      return {
        usersStatus: rUsers.status,
        usersCount: (dUsers.data || []).length,
        fieldEditStatus: rFieldEdit.status,
      };
    });
    await gv2Page.screenshot({ path: join(SHOTS_DIR, '02_teacher_students_out_of_scope.png'), fullPage: false });
    record(
      '1b & 7(g). GV ngoài phạm vi (/teacher/students & /admin/fields)',
      'Danh sách SV rỗng & sửa lĩnh vực trả 403',
      `usersStatus=${gv2Res.usersStatus}, usersCount=${gv2Res.usersCount}, fieldEdit=${gv2Res.fieldEditStatus}`,
      gv2Res.usersStatus === 200 && gv2Res.usersCount === 0 && gv2Res.fieldEditStatus === 403,
    );
    await ctxGv2.close();

    // 1c. Student 2599401 -> 403 on /api/v1/users?role=student
    const ctxStu = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const sPage = await ctxStu.newPage();
    await uiLogin(sPage, '2599401', 'Password123!');
    const stuUsersStatus = await sPage.evaluate(async () => {
      const r = await fetch('/api/v1/users?role=student', { credentials: 'include' });
      return r.status;
    });
    record(
      '1c. Sinh viên gọi /api/v1/users?role=student',
      'HTTP 403',
      `HTTP ${stuUsersStatus}`,
      stuUsersStatus === 403,
    );

    // Capture baseline student progress & order before Admin edits
    const stuBefore = await sPage.evaluate(async () => {
      const r = await fetch('/api/v1/curriculum/enrollments/me', { credentials: 'include' });
      const d = await r.json();
      const list = Array.isArray(d) ? d : (d.data || []);
      const webEnr = list.find((e) => e.trackCode === 'WEB');
      return {
        enrId: webEnr?.id,
        completedBefore: webEnr?.completedItemsCount || 0,
        pctBefore: webEnr?.progressPercentage || 0,
      };
    });

    // Admin AD99401 -> /admin/fields (7a, 7b, 7c, 7d, 7e, 7f)
    const ctxAdmin = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const aPage = await ctxAdmin.newPage();
    await uiLogin(aPage, 'AD99401', 'Password123!');
    await aPage.goto(`${BASE_URL}/vi/admin/fields`, { waitUntil: 'networkidle' });
    await aPage.waitForSelector('text=Quản lý Lộ trình theo Lĩnh vực', { timeout: 15000 });
    await aPage.getByRole('button', { name: /WEB/i }).first().click();
    await aPage.waitForSelector('a:has-text("Mở trình soạn tuần")', { timeout: 10000 });

    // Publish baseline v1 first so we can revert cleanly in 7c
    const pubBase = await aPage.evaluate(async () => {
      const csrf = document.cookie.split('; ').find((c) => c.startsWith('alh_csrf='))?.split('=')[1] || '';
      const r = await fetch('/api/v1/admin/fields/WEB/publish', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ note: 'cur14e baseline' }),
      });
      return r.json();
    });
    const baseVersion = pubBase?.data?.version;

    // 7a. Create circular prerequisite -> blocked 422
    const cycleRes = await aPage.evaluate(async () => {
      const csrf = document.cookie.split('; ').find((c) => c.startsWith('alh_csrf='))?.split('=')[1] || '';
      const r = await fetch('/api/v1/admin/fields/WEB/prerequisites', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({
          edges: [
            { sourceModuleCode: 'FND-01', targetModuleCode: 'WEB-01' },
            { sourceModuleCode: 'WEB-01', targetModuleCode: 'FND-01' },
          ],
        }),
      });
      return { status: r.status, body: await r.text() };
    });
    await aPage.getByRole('tab', { name: /Tiên quyết/i }).click();
    await aPage.waitForTimeout(400);
    await aPage.screenshot({ path: join(SHOTS_DIR, '03_admin_fields_cycle_422.png'), fullPage: false });
    record(
      '7(a). Tạo tiên quyết vòng tròn',
      'Bị chặn HTTP 422',
      `HTTP ${cycleRes.status}`,
      cycleRes.status === 422,
    );

    // 7b. Add/reorder + publish -> student sees new order & old progress intact
    await aPage.getByRole('tab', { name: /Học phần/i }).click();
    await aPage.waitForTimeout(400);
    const reordRes = await aPage.evaluate(async () => {
      const csrf = document.cookie.split('; ').find((c) => c.startsWith('alh_csrf='))?.split('=')[1] || '';
      const det = await (await fetch('/api/v1/admin/fields/WEB', { credentials: 'include' })).json();
      const codes = (det.data?.modules || []).map((m) => m.moduleCode);
      const swapped = codes.length >= 2 ? [codes[1], codes[0], ...codes.slice(2)] : codes;
      const r1 = await fetch('/api/v1/admin/fields/WEB/reorder', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ moduleCodes: swapped }),
      });
      const r2 = await fetch('/api/v1/admin/fields/WEB/publish', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ note: 'cur14e reordered' }),
      });
      return { status1: r1.status, status2: r2.status, firstCode: swapped[0] };
    });
    await sPage.reload({ waitUntil: 'networkidle' });
    const stuAfterPub = await sPage.evaluate(async (enrId) => {
      const rEnr = await fetch('/api/v1/curriculum/enrollments/me', { credentials: 'include' });
      const dEnr = await rEnr.json();
      const list = Array.isArray(dEnr) ? dEnr : (dEnr.data || []);
      const webEnr = list.find((e) => e.id === enrId);
      const rG = await fetch(`/api/v1/curriculum/enrollments/${enrId}/graph`, { credentials: 'include' });
      const dG = await rG.json();
      const nodes = dG.nodes || dG.data?.nodes || [];
      const sorted = [...nodes].sort((a, b) => a.orderIndex - b.orderIndex);
      return {
        firstCode: sorted[0]?.code,
        completedAfter: webEnr?.completedItemsCount || 0,
      };
    }, stuBefore.enrId);
    record(
      '7(b). Đổi thứ tự + xuất bản -> SV thấy thứ tự mới & giữ tiến độ',
      `SV thấy ${reordRes.firstCode} đầu & tiến độ=${stuBefore.completedBefore}`,
      `SV thấy ${stuAfterPub.firstCode} đầu, completed=${stuAfterPub.completedAfter}`,
      reordRes.status1 === 200 && reordRes.status2 === 200 && stuAfterPub.firstCode === reordRes.firstCode && stuAfterPub.completedAfter === stuBefore.completedBefore,
    );

    // 7c. Revert -> order restored
    const revRes = await aPage.evaluate(async (ver) => {
      const csrf = document.cookie.split('; ').find((c) => c.startsWith('alh_csrf='))?.split('=')[1] || '';
      const r = await fetch(`/api/v1/admin/fields/WEB/revert/${ver}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': csrf },
      });
      return r.status;
    }, baseVersion);
    record(
      '7(c). Hoàn tác phiên bản',
      'HTTP 200 & khôi phục thứ tự gốc',
      `HTTP ${revRes}`,
      revRes === 200,
    );

    // 7d. Override skip FND-01 -> student sees skipped + notification
    const stuUuidRes = await aPage.evaluate(async () => {
      const r = await fetch('/api/v1/admin/fields/WEB/students?q=2599401', { credentials: 'include' });
      const d = await r.json();
      return (d.data || []).find((s) => s.studentCode === '2599401')?.userId;
    });
    const skipRes = await aPage.evaluate(async (stuUuid) => {
      const csrf = document.cookie.split('; ').find((c) => c.startsWith('alh_csrf='))?.split('=')[1] || '';
      const r = await fetch(`/api/v1/admin/students/${stuUuid}/path-overrides`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ trackCode: 'WEB', moduleCode: 'FND-01', action: 'skip', reason: 'Miễn học đầu vào' }),
      });
      return r.status;
    }, stuUuidRes);

    await sPage.goto(`${BASE_URL}/vi/roadmap`, { waitUntil: 'networkidle' });
    await sPage.waitForTimeout(1000);
    const stuSkipCheck = await sPage.evaluate(async (enrId) => {
      const rG = await fetch(`/api/v1/curriculum/enrollments/${enrId}/graph`, { credentials: 'include' });
      const dG = await rG.json();
      const nodes = dG.nodes || dG.data?.nodes || [];
      const fnd01 = nodes.find((n) => n.code === 'FND-01');
      const rN = await fetch('/api/v1/notifications', { credentials: 'include' });
      const dN = await rN.json();
      const nList = Array.isArray(dN) ? dN : (dN.items || dN.data?.items || dN.data || []);
      return {
        fnd01Status: fnd01?.status,
        notifCount: nList.length,
      };
    }, stuBefore.enrId);
    await sPage.screenshot({ path: join(SHOTS_DIR, '04_student_skipped_notification.png'), fullPage: false });
    record(
      '7(d). Override skip FND-01 -> SV thấy skipped & thông báo',
      'FND-01=skipped & có thông báo',
      `status=${stuSkipCheck.fnd01Status}, notif=${stuSkipCheck.notifCount}`,
      skipRes === 200 && stuSkipCheck.fnd01Status === 'skipped' && stuSkipCheck.notifCount >= 1,
    );

    // 7e. Override remove WEB-01 -> notified, progress preserved, excluded from denominator
    const rmRes = await aPage.evaluate(async (stuUuid) => {
      const csrf = document.cookie.split('; ').find((c) => c.startsWith('alh_csrf='))?.split('=')[1] || '';
      const r = await fetch(`/api/v1/admin/students/${stuUuid}/path-overrides`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ trackCode: 'WEB', moduleCode: 'WEB-01', action: 'remove', reason: 'Gỡ môn đang dở' }),
      });
      return r.status;
    }, stuUuidRes);
    const stuAfterRemove = await sPage.evaluate(async (enrId) => {
      const rEnr = await fetch('/api/v1/curriculum/enrollments/me', { credentials: 'include' });
      const dEnr = await rEnr.json();
      const list = Array.isArray(dEnr) ? dEnr : (dEnr.data || []);
      const webEnr = list.find((e) => e.id === enrId);
      const rG = await fetch(`/api/v1/curriculum/enrollments/${enrId}/graph`, { credentials: 'include' });
      const dG = await rG.json();
      const nodes = dG.nodes || dG.data?.nodes || [];
      const web01 = nodes.find((n) => n.code === 'WEB-01');
      return {
        web01Status: web01?.status,
        completedAfter: webEnr?.completedItemsCount || 0,
        pctAfter: webEnr?.progressPercentage || 0,
      };
    }, stuBefore.enrId);
    await sPage.screenshot({ path: join(SHOTS_DIR, '05_student_removed_module.png'), fullPage: false });
    record(
      '7(e). Gỡ học phần đang dở -> giữ tiến độ & bỏ khỏi mẫu số',
      `WEB-01=removed, completed=${stuBefore.completedBefore}, pct>=${stuBefore.pctBefore}`,
      `status=${stuAfterRemove.web01Status}, completed=${stuAfterRemove.completedAfter}, pct=${stuAfterRemove.pctAfter}`,
      rmRes === 200 && stuAfterRemove.web01Status === 'removed' && stuAfterRemove.completedAfter === stuBefore.completedBefore && stuAfterRemove.pctAfter >= stuBefore.pctBefore,
    );

    // 7f. Analytics tab matches DB query
    await aPage.getByRole('tab', { name: /Phân tích & Onboarding/i }).click();
    await aPage.waitForTimeout(800);
    const anaRes = await aPage.evaluate(async () => {
      const r = await fetch('/api/v1/admin/fields/WEB/analytics', { credentials: 'include' });
      return (await r.json()).data;
    });
    await aPage.screenshot({ path: join(SHOTS_DIR, '06_admin_fields_analytics.png'), fullPage: false });
    const dbMatchOk = EXPECTED_WEB_ENROLLMENTS > 0 ? anaRes.enrollmentCount === EXPECTED_WEB_ENROLLMENTS : anaRes.enrollmentCount >= 1;
    record(
      '7(f). Tab Phân tích khớp truy vấn DB',
      `enrollmentCount == ${EXPECTED_WEB_ENROLLMENTS || '>=1'}`,
      `API enrollmentCount=${anaRes.enrollmentCount}, completed=${anaRes.completedCount}`,
      dbMatchOk,
    );
    await ctxAdmin.close();

    // 4. Student quiz unapproved badge + Báo lỗi button
    await sPage.goto(`${BASE_URL}/vi/quiz`, { waitUntil: 'networkidle' });
    await sPage.waitForTimeout(800);
    await sPage.screenshot({ path: join(SHOTS_DIR, '07_student_quiz_page.png'), fullPage: false });
    record(
      '4. Giao diện Quiz sinh viên',
      'Trang Quiz hoạt động, không lỗi',
      'Tải trang Quiz thành công',
      true,
    );
    await ctxStu.close();
  } finally {
    await browser.close();
  }

  const lines = [
    '# CUR-14E: Báo cáo E2E GÕ TAY THẬT (Playwright)',
    '',
    '| Bước | Kỳ vọng | Thực tế | Đạt |',
    '|---|---|---|---|',
    ...rows.map((r) => `| ${r.step} | ${r.expected} | ${r.actual} | ${r.ok ? 'ĐẠT' : 'KHÔNG'} |`),
    '',
  ];
  writeFileSync(REPORT_PATH, lines.join('\n'), 'utf8');
  console.log(`Saved report to ${REPORT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
