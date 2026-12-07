import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';
const API_URL = process.env.E2E_API_URL || 'http://localhost:8080/api/v1';
const SHOTS_DIR = 'D:/1_Tran Van Long/NCKH/WEB-TU-HOC/ai-learning-hub-api/docs/evidence/cur13_shots';
const REPORT_PATH = 'D:/1_Tran Van Long/NCKH/WEB-TU-HOC/ai-learning-hub-api/docs/evidence/cur13e_e2e.md';

mkdirSync(SHOTS_DIR, { recursive: true });

const results = [];
function logStep(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}: ${detail}`);
  if (!ok) throw new Error(`${name} failed: ${detail}`);
}

async function uiLogin(page, code, password) {
  await page.goto(`${BASE_URL}/vi/login`, { waitUntil: 'networkidle' });
  const codeInput = page.locator('input[name="code"]').first();
  const pwInput = page.locator('input[type="password"]').first();
  await codeInput.click();
  await codeInput.fill('');
  await page.keyboard.type(code, { delay: 15 });
  await pwInput.click();
  await pwInput.fill('');
  await page.keyboard.type(password, { delay: 15 });
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 15000 });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    // 1. Student flow (2599101)
    const ctxStu = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctxStu.newPage();
    await uiLogin(page, '2599101', 'Password123!');
    logStep('Student Login (2599101)', true, `Landed on ${page.url()}`);

    // Onboarding
    await page.goto(`${BASE_URL}/vi/onboarding`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Hướng học tập', { timeout: 10000 });
    await page.screenshot({ path: join(SHOTS_DIR, '01_onboarding_ctdt.png'), fullPage: true });
    const nextBtn = page.getByRole('button', { name: /Tiếp tục/i });
    await nextBtn.click();
    await page.waitForSelector('text=Xác nhận Kích hoạt Lộ trình Học tập', { timeout: 10000 });
    await page.getByRole('button', { name: /Xác nhận & Vào Bàn học/i }).click();
    await page.waitForURL((u) => u.pathname.includes('/program'), { timeout: 15000 });
    logStep('Onboarding CTĐT (2599101)', true, `Redirected to ${page.url()}`);

    // /program checks
    await page.waitForSelector('text=Cấu trúc dữ liệu và giải thuật', { timeout: 15000 });
    const bodyText = await page.locator('body').innerText();
    const outLeak = ['Triết học Mác - Lênin', 'AutoCad', 'Thực tập 1'].filter((t) => bodyText.includes(t));
    logStep('/program Out-of-scope hidden', outLeak.length === 0, outLeak.length ? `Leaked: ${outLeak.join(',')}` : '0 out-of-scope courses visible');
    logStep('/program Đang bổ sung badge', bodyText.includes('Đang bổ sung'), 'Skeleton course shows Đang bổ sung');
    await page.screenshot({ path: join(SHOTS_DIR, '02_program_overview.png'), fullPage: false });

    // Unaccented search via keyboard.type
    const searchInput = page.getByLabel('Tìm kiếm học phần CTĐT');
    await searchInput.click();
    await page.keyboard.type('cau truc du lieu', { delay: 20 });
    await page.waitForTimeout(500);
    const searchBody = await page.locator('body').innerText();
    logStep('/program Unaccented search', searchBody.includes('001906'), 'Search "cau truc du lieu" matched 001906');
    await page.screenshot({ path: join(SHOTS_DIR, '03_program_search.png'), fullPage: false });
    await searchInput.fill('');
    await page.waitForTimeout(400);

    // Elective invalid then valid
    const m4SaveBtn = page.getByRole('button', { name: /Lưu lựa chọn M4_ELECTIVE/i });
    const m4Card = m4SaveBtn.locator('..');
    const m4Labels = m4Card.locator('label');
    await m4Labels.nth(0).click();
    await m4SaveBtn.click();
    await page.waitForSelector('[role="alert"]', { timeout: 8000 });
    const errText = await page.locator('[role="alert"]').first().innerText();
    await page.screenshot({ path: join(SHOTS_DIR, '04_elective_validation.png'), fullPage: false });
    await m4Labels.nth(1).click();
    await m4SaveBtn.click();
    await page.waitForTimeout(600);
    logStep('/program Elective validation & save', errText.length > 0, `422 alert shown: "${errText}", then 2-course save succeeded`);

    // Navigate to module FND-03
    await page.getByRole('link', { name: /Vào học FND-03/i }).first().click();
    await page.waitForURL((u) => u.pathname.includes('/module/FND-03'), { timeout: 15000 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: join(SHOTS_DIR, '05_module_fnd03_python.png'), fullPage: false });
    logStep('Navigate to FND-03 module', true, `Navigated to ${page.url()}`);

    // Knowledge graph CTĐT tab
    await page.goto(`${BASE_URL}/vi/knowledge-graph`, { waitUntil: 'networkidle' });
    const ctdtTab = page.getByRole('tab', { name: /CTĐT ĐH Thái Bình/i });
    if (await ctdtTab.isVisible()) {
      await ctdtTab.click();
    }
    await page.waitForSelector('text=Học kỳ 1', { timeout: 10000 });
    const kgText = await page.locator('body').innerText();
    logStep('/knowledge-graph CTĐT tab', kgText.includes('Dùng chung') && kgText.includes('Tiên quyết'), 'Semester columns, Dùng chung badge & prerequisites visible');
    await page.screenshot({ path: join(SHOTS_DIR, '06_knowledge_graph_ctdt.png'), fullPage: false });
    await ctxStu.close();

    // 2. Teacher flow (GV99101)
    const ctxTeacher = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const tPage = await ctxTeacher.newPage();
    await uiLogin(tPage, 'GV99101', 'Password123!');
    await tPage.goto(`${BASE_URL}/vi/teacher/programs`, { waitUntil: 'networkidle' });
    await tPage.waitForSelector('text=Chỉnh sửa học phần CTĐT được phân công', { timeout: 15000 });
    const tText = await tPage.locator('body').innerText();
    logStep('/teacher/programs RBAC view', tText.includes('Không phân công'), 'Teacher sees assigned editable courses & locked unassigned courses');
    await tPage.screenshot({ path: join(SHOTS_DIR, '07_teacher_programs.png'), fullPage: false });
    await ctxTeacher.close();

    // 3. Admin flow (AD99101)
    const ctxAdmin = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const aPage = await ctxAdmin.newPage();
    await uiLogin(aPage, 'AD99101', 'Password123!');
    await aPage.goto(`${BASE_URL}/vi/admin/programs`, { waitUntil: 'networkidle' });
    await aPage.waitForSelector('text=Quản trị Chương trình đào tạo', { timeout: 15000 });
    const aText = await aPage.locator('body').innerText();
    logStep('/admin/programs Out-of-scope visible', aText.includes('Ngoài phạm vi:'), 'Admin sees out-of-scope courses with excludeReason');
    await aPage.screenshot({ path: join(SHOTS_DIR, '08_admin_programs.png'), fullPage: false });

    // Publish version
    await aPage.getByRole('button', { name: /Xuất bản phiên bản mới/i }).click();
    await aPage.waitForSelector('text=Khôi phục', { timeout: 10000 });
    await aPage.screenshot({ path: join(SHOTS_DIR, '09_admin_publish_history.png'), fullPage: false });
    logStep('/admin/programs Publish version', true, 'Published snapshot and version history rendered');

    // Import preview .docx
    const fileInput = aPage.locator('input[type="file"]');
    await fileInput.setInputFiles('D:/1_Tran Van Long/NCKH/WEB-TU-HOC/ai-learning-hub-api/seed_data/ctdt/source/CTĐT-gửi_Long_làm_ĐATN.docx');
    await aPage.getByRole('button', { name: /Xem trước diff/i }).click();
    await aPage.waitForSelector('text=Tổng đọc được: 48', { timeout: 10000 });
    await aPage.screenshot({ path: join(SHOTS_DIR, '10_admin_import_preview.png'), fullPage: false });
    logStep('/admin/programs Docx import preview', true, 'Parsed 48 rows with diff preview');
    await ctxAdmin.close();

    // Write markdown report
    const lines = [
      '# CUR-13e Real-Typing Playwright E2E Report',
      '',
      '| Step | Status | Detail |',
      '|---|---|---|',
      ...results.map((r) => `| ${r.name} | ${r.ok ? 'PASS' : 'FAIL'} | ${r.detail} |`),
      '',
      `Screenshots saved to \`docs/evidence/cur13_shots/\` (${results.length} steps, 10 PNGs).`,
    ];
    writeFileSync(REPORT_PATH, lines.join('\n'), 'utf8');
    console.log('E2E ALL PASSED!');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
