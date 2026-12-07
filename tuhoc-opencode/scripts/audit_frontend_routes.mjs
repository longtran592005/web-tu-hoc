import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const SCREENSHOT_DIR = 'D:/1_Tran Van Long/NCKH/WEB-TU-HOC/ai-learning-hub-api/docs/audit/screenshots';
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const ROUTES = [
  // Public
  { path: '/vi/login', role: 'public', name: 'Đăng nhập' },
  { path: '/vi/register', role: 'public', name: 'Đăng ký' },
  { path: '/vi/forgot-password', role: 'public', name: 'Quên mật khẩu' },
  { path: '/vi/about', role: 'public', name: 'Giới thiệu' },

  // Student routes
  { path: '/vi/dashboard', role: 'student', name: 'Dashboard Sinh viên' },
  { path: '/vi/library', role: 'student', name: 'Thư viện học liệu' },
  { path: '/vi/documents/doc_c_video_01', role: 'student', name: 'Chi tiết tài liệu' },
  { path: '/vi/video/doc_c_video_01', role: 'student', name: 'Xem video học tập' },
  { path: '/vi/bookmarks', role: 'student', name: 'Đã lưu / Đánh dấu' },
  { path: '/vi/notes', role: 'student', name: 'Ghi chú bài giảng' },
  { path: '/vi/quiz', role: 'student', name: 'Luyện tập trắc nghiệm' },
  { path: '/vi/flashcards', role: 'student', name: 'Thẻ ghi nhớ (Flashcards)' },
  { path: '/vi/flashcards/deck_c_pointers', role: 'student', name: 'Chi tiết bộ thẻ' },
  { path: '/vi/flashcards/review', role: 'student', name: 'Ôn tập thẻ SM-2' },
  { path: '/vi/code', role: 'student', name: 'Luyện lập trình' },
  { path: '/vi/code/playground', role: 'student', name: 'Sân chơi lập trình (Playground)' },
  { path: '/vi/essays', role: 'student', name: 'Bài tự luận & Báo cáo' },
  { path: '/vi/essays/review', role: 'student', name: 'Hàng đợi duyệt tự luận' },
  { path: '/vi/stats', role: 'student', name: 'Thống kê học tập cá nhân' },
  { path: '/vi/achievements', role: 'student', name: 'Huy hiệu & Thành tích' },
  { path: '/vi/advisor', role: 'student', name: 'Trợ lý AI Cố vấn' },
  { path: '/vi/forum', role: 'student', name: 'Diễn đàn hỏi đáp' },
  { path: '/vi/groups', role: 'student', name: 'Nhóm học tập' },
  { path: '/vi/placement', role: 'student', name: 'Kiểm tra đầu vào (Placement)' },
  { path: '/vi/roadmap', role: 'student', name: 'Lộ trình học cá nhân hóa' },
  { path: '/vi/knowledge-graph', role: 'student', name: 'Sơ đồ tri thức (Knowledge Graph)' },
  { path: '/vi/career', role: 'student', name: 'Cố vấn định hướng nghề nghiệp' },
  { path: '/vi/contributions', role: 'student', name: 'Đóng góp tài liệu' },
  { path: '/vi/notifications', role: 'student', name: 'Thông báo' },
  { path: '/vi/settings', role: 'student', name: 'Cài đặt tài khoản' },
  { path: '/vi/profile', role: 'student', name: 'Hồ sơ cá nhân' },
  { path: '/vi/search', role: 'student', name: 'Tìm kiếm toàn cục' },
  { path: '/vi/school', role: 'student', name: 'Thông tin trường/khoa' },
  { path: '/vi/sus', role: 'student', name: 'Khảo sát khả năng sử dụng (SUS)' },
  { path: '/vi/tools/pomodoro', role: 'student', name: 'Công cụ Pomodoro Focus' },
  { path: '/vi/calendar', role: 'student', name: 'Lịch học & Deadline' },

  // Route động (DATA-1 mục 4.1) — id lấy từ dữ liệu seed thật
  { path: '/vi/documents/doc_c_textbook', role: 'student', name: 'Chi tiết tài liệu PDF' },
  { path: '/vi/documents/doc_dsa_youtube_linkedlist', role: 'student', name: 'Chi tiết tài liệu YouTube' },
  { path: '/vi/documents/doc_dsa_slide_graph', role: 'student', name: 'Chi tiết tài liệu slide' },
  { path: '/vi/documents/doc_my_pdf_java_oop', role: 'student', name: 'Chi tiết tài liệu cá nhân' },
  { path: '/vi/forum/fq_c_01', role: 'student', name: 'Chi tiết câu hỏi diễn đàn' },
  { path: '/vi/groups/grp_dsa_dh12', role: 'student', name: 'Chi tiết nhóm học tập' },
  { path: '/vi/quiz/session/qa_cc4abfe9dee8', role: 'student', name: 'Đang làm quiz' },
  { path: '/vi/quiz/result/qa_cc4abfe9dee8', role: 'student', name: 'Kết quả quiz' },
  { path: '/vi/placement/plc_c_01', role: 'student', name: 'Chi tiết bài kiểm tra đầu vào' },
  { path: '/vi/essays/asm_c_01', role: 'student', name: 'Chi tiết bài tự luận' },
  { path: '/vi/code/cp_c_01', role: 'student', name: 'Chi tiết bài lập trình' },
  { path: '/vi/flashcards/deck_dsa_core', role: 'student', name: 'Chi tiết bộ thẻ (seed)' },

  // Teacher routes
  { path: '/vi/teacher', role: 'teacher', name: 'Tổng quan Giảng viên' },
  { path: '/vi/teacher/dashboard', role: 'teacher', name: 'Dashboard Giảng viên' },
  { path: '/vi/teacher/library', role: 'teacher', name: 'Quản lý học liệu (GV)' },
  { path: '/vi/teacher/documents', role: 'teacher', name: 'Tài liệu môn học (GV)' },
  { path: '/vi/teacher/questions', role: 'teacher', name: 'Ngân hàng câu hỏi (GV)' },
  { path: '/vi/teacher/problems', role: 'teacher', name: 'Quản lý bài code (GV)' },
  { path: '/vi/teacher/code', role: 'teacher', name: 'Chấm code (GV)' },
  { path: '/vi/teacher/essays', role: 'teacher', name: 'Chấm bài tự luận (GV)' },
  { path: '/vi/teacher/at-risk', role: 'teacher', name: 'Cảnh báo sớm sinh viên yếu' },
  { path: '/vi/teacher/inbox', role: 'teacher', name: 'Hộp thư câu hỏi chờ giải đáp' },
  { path: '/vi/teacher/moderation', role: 'teacher', name: 'Kiểm duyệt diễn đàn & đóng góp' },
  { path: '/vi/teacher/contributions', role: 'teacher', name: 'Duyệt học liệu đóng góp' },
  { path: '/vi/teacher/students', role: 'teacher', name: 'Danh sách sinh viên lớp' },

  // Admin routes
  { path: '/vi/admin', role: 'admin', name: 'Tổng quan Quản trị' },
  { path: '/vi/admin/users', role: 'admin', name: 'Quản lý người dùng' },
  { path: '/vi/admin/courses', role: 'admin', name: 'Quản lý học phần' },
  { path: '/vi/admin/ai', role: 'admin', name: 'Tổng quan AI' },
  { path: '/vi/admin/ai/config', role: 'admin', name: 'Cấu hình tham số AI & RAG' },
  { path: '/vi/admin/ai/cost-analytics', role: 'admin', name: 'Phân tích chi phí AI' },
  { path: '/vi/admin/jobs', role: 'admin', name: 'Hàng đợi xử lý tác vụ' },
  { path: '/vi/admin/audit', role: 'admin', name: 'Nhật ký kiểm toán' },
  { path: '/vi/admin/logs', role: 'admin', name: 'Nhật ký hệ thống' },
  { path: '/vi/admin/evaluation', role: 'admin', name: 'Đánh giá thực nghiệm RAG' },
];

async function login(page, code, password) {
  await page.goto('http://localhost:3000/vi/login', { waitUntil: 'networkidle' });
  await page.locator('input[name="code"]').fill(code);
  await page.locator('input[name="password"]').fill(password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle', timeout: 15000 }).catch(() => {}),
    page.locator('button[type="submit"]').click(),
  ]);
  await page.waitForTimeout(1000);
}

async function main() {
  console.log('Starting Playwright Frontend Route Audit...');
  const browser = await chromium.launch({ headless: true });
  const results = [];

  const roles = [
    { role: 'public', code: null, pw: null },
    { role: 'student', code: '2300273', pw: '123456' },
    { role: 'teacher', code: 'GV0219', pw: '123456' },
    { role: 'admin', code: 'AD0001', pw: '123456' },
  ];

  for (const r of roles) {
    const roleRoutes = ROUTES.filter(item => item.role === r.role);
    if (roleRoutes.length === 0) continue;

    console.log(`\n=== Auditing Role: ${r.role.toUpperCase()} (${roleRoutes.length} routes) ===`);
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();

    if (r.code) {
      console.log(`Logging in as ${r.code}...`);
      await login(page, r.code, r.pw);
    }

    for (const item of roleRoutes) {
      const consoleErrors = [];
      const http501Endpoints = [];
      const httpErrors = [];

      page.on('console', msg => {
        if (msg.type() === 'error') {
          const txt = msg.text();
          // 501: STUB theo hợp đồng; 401: hết phiên hợp lệ; 403: heartbeat bị từ
          // chối ngoài phiên học (RBAC hợp lệ); 423: xung đột phiên học đang mở
          // (LOCKED — hành vi hợp lệ của /study/sessions); favicon: noise.
          if (!txt.includes('status of 501') && !txt.includes('status of 401') && !txt.includes('favicon')
            && !txt.includes('status of 403') && !txt.includes('status of 423')) {
            consoleErrors.push(txt);
          }
        }
      });
      page.on('pageerror', err => consoleErrors.push(`[pageerror] ${err.message}`));

      const responseHandler = res => {
        const url = res.url();
        const status = res.status();
        if (status === 501) {
          http501Endpoints.push(url.replace('http://localhost:3000', '').replace('http://localhost:8080', ''));
        } else if (status >= 400 && status !== 401 && !(status === 403 && url.includes('study/heartbeat'))) {
          httpErrors.push(`${status} ${url.replace('http://localhost:3000', '').replace('http://localhost:8080', '')}`);
        }
      };
      page.on('response', responseHandler);

      const targetUrl = `http://localhost:3000${item.path}`;
      process.stdout.write(`Visiting ${item.path}... `);

      let navStatus = 'OK';
      try {
        await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 8000 });
      } catch (e) {
        navStatus = 'TIMEOUT';
      }
      await page.waitForTimeout(600);

      // Check DOM
      const html = await page.content();
      const bodyText = await page.locator('body').innerText().catch(() => '');
      // Chỉ phân loại theo nội dung <main>: sidebar có badge "Sắp ra mắt" cho
      // các mục chưa làm, đọc cả body sẽ khiến mọi trang bị xếp loại (3).
      const mainText = await page.locator('main').innerText().catch(() => '');
      const contentText = mainText.trim().length > 0 ? mainText : bodyText;
      const contentLower = contentText.toLowerCase();

      // Screenshot
      const slug = (r.role + '_' + item.path.replace(/[^a-zA-Z0-9]/g, '_')).replace(/_+/g, '_').replace(/_$/, '');
      const screenshotFile = `${slug}.jpg`;
      const screenshotPath = path.join(SCREENSHOT_DIR, screenshotFile);
      await page.screenshot({ path: screenshotPath, type: 'jpeg', quality: 60 });

      // Classification
      let category = '';
      const hasErrorBoundary = bodyText.includes('Đã có lỗi xảy ra') || bodyText.includes('Error Boundary') || bodyText.includes('Something went wrong') || html.includes('data-testid="error-boundary"');
      const hasDevNotice =
        contentLower.includes('đang phát triển') ||
        contentLower.includes('sắp ra mắt') ||
        contentLower.includes('chức năng đang được xây dựng') ||
        html.includes('under-development');
      // Empty state: chuỗi rỗng phổ biến + bảng 0 dòng + danh sách chính 0 phần tử.
      const emptyTextHits = [
        'Chưa có dữ liệu', 'Không tìm thấy', 'Chưa có học liệu', 'Chưa có ghi chú',
        'Chưa có câu hỏi', 'Chưa có thông báo', 'Chưa có bài tập', '0 kết quả',
        'Danh sách trống', 'Chưa có thẻ', 'Chưa có bài nộp', 'Chưa có thành viên',
        'Không có dữ liệu', 'Chưa có bài giảng', 'Chưa có hoạt động',
      ];
      const tableRows = await page.locator('main table tbody tr').count().catch(() => 0);
      const hasVisibleTable = await page.locator('main table tbody').count().catch(() => 0);
      const zeroRowTable = hasVisibleTable > 0 && tableRows === 0;
      // Chỉ coi là "trang trống" khi nội dung chính NGẮN (rỗng thật) — tránh
      // bắt nhầm các khối rỗng phụ (tab ghi chú, mục lục…) trên trang có dữ liệu.
      const mostlyEmpty = contentText.trim().length < 400;
      const hasEmptyState = (mostlyEmpty && emptyTextHits.some((s) => contentText.includes(s))) || zeroRowTable;

      if (hasErrorBoundary || consoleErrors.length > 0 || httpErrors.some(e => e.startsWith('500'))) {
        category = '(5) Lỗi (console / error boundary / 5xx)';
      } else if (http501Endpoints.length > 0 && !hasDevNotice) {
        category = '(4) Chờ backend hoàn toàn';
      } else if (hasDevNotice || (http501Endpoints.length > 0 && hasDevNotice)) {
        category = '(3) Một phần (khối đang phát triển / 501)';
      } else if (hasEmptyState) {
        category = '(2) Hoạt động nhưng TRỐNG (empty state)';
      } else {
        category = '(1) Hoạt động đầy đủ có dữ liệu';
      }

      console.log(`-> ${category} [501: ${http501Endpoints.length}, err: ${consoleErrors.length}]`);

      results.push({
        path: item.path,
        name: item.name,
        role: item.role,
        category,
        http501Endpoints: [...new Set(http501Endpoints)],
        httpErrors: [...new Set(httpErrors)],
        consoleErrorsCount: consoleErrors.length,
        screenshot: `docs/audit/screenshots/${screenshotFile}`,
        notes: hasErrorBoundary ? 'Error boundary kích hoạt' : (hasDevNotice ? 'Có nhãn đang phát triển' : (hasEmptyState ? 'Màn hình rỗng / empty state' : 'Hiển thị dữ liệu bình thường')),
      });

      page.off('response', responseHandler);
    }

    await context.close();
  }

  await browser.close();

  // Save to JSON
  const outJson = 'D:/1_Tran Van Long/NCKH/WEB-TU-HOC/ai-learning-hub-api/docs/audit/frontend_routes_audit.json';
  fs.writeFileSync(outJson, JSON.stringify(results, null, 2), 'utf8');
  console.log(`\nAudit completed! Results saved to ${outJson}`);

  // Summary by category
  console.log('\n--- SUMMARY BY CATEGORY ---');
  const catCount = {};
  results.forEach(r => {
    catCount[r.category] = (catCount[r.category] || 0) + 1;
  });
  for (const [k, v] of Object.entries(catCount)) {
    console.log(`${k}: ${v} routes`);
  }
}

main().catch(console.error);
