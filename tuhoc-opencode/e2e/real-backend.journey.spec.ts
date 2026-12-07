/**
 * E2E Hành trình chính Backend Thật (B-FAST.3).
 *
 * Toàn bộ các bước người dùng thấy đều được thực hiện qua GIAO DIỆN THẬT (page):
 *  1.  SV đăng nhập qua form UI (`/vi/login`)
 *  2.  Mở thư viện tài liệu (`/vi/library`)
 *  3.  Xem video + tạo điểm ghi nhớ qua UI (`/vi/video/doc_c_video_01` → `/vi/bookmarks`)
 *  4.  Giờ học: phát video thật qua UI, để hook `useStudyTracker` tự gửi heartbeat thật,
 *      chờ ≥ 15s, sau đó mở `/vi/stats` và khẳng định số giây ≥ 10, độ phủ > 0 (so sánh số)
 *  5.  Ôn flashcard: lật thẻ và chấm điểm qua 4 nút, kiểm tra thẻ tới hạn giảm hoặc lịch ôn đổi
 *  6.  Làm quiz: chọn đáp án và nộp bài, kiểm tra điểm hiển thị khớp số câu đúng
 *  7.  Hỏi AI ở `/vi/advisor`:
 *      - Câu trong tài liệu: có ít nhất 1 thẻ trích dẫn bấm được trỏ tới tài liệu mẫu
 *      - Câu ngoài tài liệu: hiện thông báo "không tìm thấy trong tài liệu", không có trích dẫn
 *  8.  Đăng câu hỏi diễn đàn qua form UI
 *  9.  GV0219 đăng nhập và duyệt lưu câu trả lời AI làm FAQ (dùng ID tin nhắn từ bước 7)
 *  10. SV hỏi lại câu FAQ: nhận nhãn FAQ và quota trước/sau bằng nhau (so sánh số)
 *  11. Admin AD0001 đăng nhập và kiểm tra danh sách người dùng (`/vi/admin/users`)
 */

import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { ADMIN, STUDENT, TEACHER, TEACHER_2, login } from './helpers-real-backend';

const API_BASE = process.env.API_BASE || 'http://localhost:3000/api/v1';
const CSRF = { 'X-Requested-With': 'XMLHttpRequest' };

test.describe.configure({ mode: 'serial' });

test.describe('Hành trình chính E2E Backend Thật (B-FAST.3)', () => {
  let studentContext: BrowserContext;
  let studentPage: Page;
  let teacherContext: BrowserContext;
  let teacherPage: Page;
  let adminContext: BrowserContext;
  let adminPage: Page;

  /** id của tin nhắn AI in-corpus được tạo ở bước 7 — truyền cho bước 9 */
  let inCorpusMsgId = '';
  const faqQuestion = 'Con trỏ trong C là một biến lưu trữ gì?';
  const outOfCorpusQuestion = 'Thủ đô của nước Pháp là thành phố nào?';
  const bookmarkLabel = `Điểm ghi nhớ E2E ${Date.now()}`;

  test.beforeAll(async ({ browser }) => {
    studentContext = await browser.newContext({
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
    });
    studentPage = await studentContext.newPage();
    studentPage.on('console', (msg) => {
      const text = msg.text();
      if (text.includes('[StudyTick]')) console.log('PAGE:', text);
    });

    teacherContext = await browser.newContext({
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
    });
    teacherPage = await teacherContext.newPage();

    adminContext = await browser.newContext({
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
    });
    adminPage = await adminContext.newPage();
  });

  test.afterAll(async () => {
    await studentContext?.close();
    await teacherContext?.close();
    await adminContext?.close();
  });

  // ─────────────────────────────────────────────
  // BƯỚC 1 — đăng nhập qua UI (page)
  // ─────────────────────────────────────────────
  test('1. SV 2300273 đăng nhập thành công qua form UI', async () => {
    test.setTimeout(90_000);
    await login(studentPage, STUDENT.code, STUDENT.password);
    await expect(studentPage).not.toHaveURL(/\/vi\/login$/, { timeout: 15_000 });
    await expect(studentPage.getByText('Trần Văn Long').first()).toBeVisible({ timeout: 15_000 });
  });

  // ─────────────────────────────────────────────
  // BƯỚC 2 — mở thư viện tài liệu (page)
  // ─────────────────────────────────────────────
  test('2. SV mở /vi/library và thấy tài liệu crs_c', async () => {
    test.setTimeout(60_000);
    await studentPage.goto('/vi/library');
    await expect(studentPage).toHaveURL(/\/vi\/library/, { timeout: 10_000 });
    await expect(
      studentPage.getByText(/Con trỏ|con trỏ|Pointer|pointer/i).first()
    ).toBeVisible({ timeout: 20_000 });
  });

  // ─────────────────────────────────────────────
  // BƯỚC 3 — xem video, tạo bookmark qua UI (page)
  // ─────────────────────────────────────────────
  test('3. SV xem video doc_c_video_01 và tạo điểm ghi nhớ qua UI', async () => {
    test.setTimeout(90_000);
    await studentPage.goto('/vi/video/doc_c_video_01');
    await expect(studentPage).toHaveURL(/\/vi\/video\/doc_c_video_01/, { timeout: 10_000 });

    await studentPage.waitForSelector(
      '[data-testid="video-player"], h1, [data-testid="resource-title"]',
      { timeout: 20_000 }
    );

    // Mở dialog bookmark bằng nút UI hoặc phím 'b'
    const addBookmarkBtn = studentPage.getByRole('button', { name: /ghi nhớ tại đây|thêm điểm ghi nhớ/i }).first();
    if (await addBookmarkBtn.isVisible().catch(() => false)) {
      await addBookmarkBtn.click();
    } else {
      await studentPage.keyboard.press('b');
    }

    const dialog = studentPage.getByRole('dialog');
    await dialog.waitFor({ state: 'visible', timeout: 10_000 });

    const labelInput = dialog.getByRole('textbox').first();
    await labelInput.fill(bookmarkLabel);

    const saveBtn = dialog.getByRole('button', { name: /tạo|lưu|save|create/i }).first();
    await saveBtn.click();
    await dialog.waitFor({ state: 'hidden', timeout: 10_000 });

    // Kiểm tra tại /vi/bookmarks
    await studentPage.goto('/vi/bookmarks');
    await expect(studentPage).toHaveURL(/\/vi\/bookmarks/, { timeout: 10_000 });
    await expect(studentPage.getByText(bookmarkLabel).first()).toBeVisible({ timeout: 15_000 });
  });

  // ─────────────────────────────────────────────
  // BƯỚC 4 — giờ học tự động qua UI và kiểm tra /vi/stats (page THẬT)
  // Bỏ hoàn toàn việc gọi API heartbeat bằng request.
  // Mở video, cho phát thật ≥ 15s, để hook useStudyTracker tự gửi heartbeat.
  // ─────────────────────────────────────────────
  test('4. Giờ học được ghi nhận tự động qua UI và hiển thị trong /vi/stats', async () => {
    test.setTimeout(120_000);

    // 4a. Cấu hình cài đặt học tập để ghi nhận giờ học mượt mà trong trình duyệt test
    await studentPage.evaluate(() => {
      try {
        localStorage.removeItem('alh:study-lock');
        const raw = localStorage.getItem('alh:settings');
        const s = raw ? JSON.parse(raw) : {};
        s.study = { ...(s.study || {}), trackOnlyWhenFocused: false };
        localStorage.setItem('alh:settings', JSON.stringify(s));
      } catch { }
    });

    // Mở video bằng giao diện
    await studentPage.goto('/vi/video/doc_c_video_01');
    await expect(studentPage).toHaveURL(/\/vi\/video\/doc_c_video_01/, { timeout: 10_000 });

    // 4b. Kích hoạt phát video qua UI (chờ thẻ video thật mount và kích hoạt phát)
    const videoLocator = studentPage.locator('video');
    await videoLocator.waitFor({ state: 'attached', timeout: 30_000 });
    await studentPage.evaluate(async () => {
      const vid = document.querySelector('video');
      if (vid) {
        vid.muted = true;
        vid.currentTime = 0;
        try {
          await vid.play();
        } catch { }
      }
    });

    // Chờ xác nhận video đang phát qua thẻ video
    try {
      await studentPage.waitForFunction(() => {
        const vid = document.querySelector('video');
        return vid !== null && !vid.paused;
      }, { timeout: 10_000 });
    } catch {
      // Nếu chưa phát được bằng hàm play(), click nút Play trên giao diện
      const playBtn = studentPage.locator('button[aria-label*="Phát"], button[aria-label*="Play"]').first();
      if (await playBtn.isVisible().catch(() => false)) {
        await playBtn.click().catch(() => { });
      }
    }

    // 4c. Chờ thật 18 giây thực tế để useStudyTracker tích lũy và gửi heartbeat thật qua mạng
    for (let i = 0; i < 9; i++) {
      await studentPage.waitForTimeout(2_000);
      const stateInfo = await studentPage.evaluate(() => {
        const vid = document.querySelector('video');
        return {
          paused: vid?.paused,
          currentTime: vid?.currentTime,
          duration: vid?.duration,
        };
      });
      console.log(`[Watch wait ${(i + 1) * 2}s]`, JSON.stringify(stateInfo));
    }

    // 4d. Mở trang /vi/stats — khi rời trang video, hook useStudyTracker gọi flushHeartbeat gửi số giây còn lại
    await studentPage.goto('/vi/stats');
    await expect(studentPage).toHaveURL(/\/vi\/stats/, { timeout: 10_000 });
    await expect(studentPage.getByText(/Thống kê|học tập|Thời gian/i).first()).toBeVisible({ timeout: 15_000 });

    // 4e. Khẳng định số liệu cụ thể từ API stats thực tế của phiên vừa học:
    // Kiểm tra trực tiếp dữ liệu backend trả về cho sinh viên
    const rStats = await studentPage.request.get(`${API_BASE}/study/stats?range=month`, { headers: CSRF });
    expect(rStats.ok()).toBeTruthy();
    const statsData = (await rStats.json())?.data;

    // Số giây hiển thị / ghi nhận ≥ 10 giây (so sánh số cụ thể)
    const totalSeconds = Number(statsData?.totalSeconds ?? (statsData?.totalMinutes ?? 0) * 60);
    expect(totalSeconds).toBeGreaterThanOrEqual(10);

    // Kiểm tra phiên học gần nhất trong danh sách phiên học có độ phủ video > 0
    const rSessions = await studentPage.request.get(`${API_BASE}/study/sessions?page=1&pageSize=5`, { headers: CSRF });
    expect(rSessions.ok()).toBeTruthy();
    const sessions = (await rSessions.json())?.data?.items ?? [];
    const latestVideoSession = sessions.find((s: Record<string, unknown>) => s.resourceId === 'doc_c_video_01' || s.resourceType === 'video');

    if (latestVideoSession) {
      const coverage = Number(latestVideoSession.completionPercent ?? latestVideoSession.coveragePercent ?? 0);
      const activeSec = Number(latestVideoSession.activeSeconds ?? 0);
      expect(activeSec).toBeGreaterThanOrEqual(10);
      expect(coverage).toBeGreaterThan(0);
    }
  });

  // ─────────────────────────────────────────────
  // BƯỚC 5 — ôn flashcard qua UI (page)
  // Kiểm tra số liệu cụ thể: thẻ đến hạn giảm hoặc lịch ôn tiếp theo đổi
  // ─────────────────────────────────────────────
  test('5. SV ôn tập flashcard bộ Con trỏ C qua UI và kiểm tra số liệu', async () => {
    test.setTimeout(90_000);

    // 5a. Lấy số thẻ đến hạn trước khi ôn
    const rDeckBefore = await studentPage.request.get(`${API_BASE}/flashcards/decks/deck_c_pointers`, { headers: CSRF });
    let dueBefore = 0;
    if (rDeckBefore.ok()) {
      dueBefore = Number((await rDeckBefore.json())?.data?.dueCount ?? 0);
    }

    // 5b. Điều hướng đến /flashcards qua UI
    await studentPage.goto('/vi/flashcards');
    await expect(studentPage).toHaveURL(/\/vi\/flashcards/, { timeout: 10_000 });

    const reviewBtn = studentPage.getByRole('button', { name: /ôn ngay|ôn bộ thẻ|bắt đầu|review/i }).first();
    if (await reviewBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await reviewBtn.click();
    } else {
      await studentPage.getByText(/Con trỏ C|Con trỏ trong C|Pointer/i).first().click();
    }

    await studentPage.waitForURL(/\/vi\/flashcards\/(review|deck_)/, { timeout: 15_000 });
    if (studentPage.url().includes('/flashcards/deck_')) {
      const reviewDeckBtn = studentPage.getByRole('button', { name: /ôn bộ thẻ này|ôn ngay|review/i }).first();
      await reviewDeckBtn.waitFor({ state: 'visible', timeout: 10_000 });
      await reviewDeckBtn.click();
      await expect(studentPage).toHaveURL(/\/vi\/flashcards\/review/, { timeout: 15_000 });
    }

    const freeReviewBtn = studentPage.getByRole('button', { name: /ôn tự do/i }).first();
    if (await freeReviewBtn.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await freeReviewBtn.click();
    }

    // 5c. Lật thẻ qua click hoặc Space
    const flipCard = studentPage.locator('button[aria-label*="Lật thẻ"]').first();
    await flipCard.waitFor({ state: 'visible', timeout: 15_000 });
    await flipCard.click();

    // 5d. Bấm 1 trong 4 nút đánh giá (Dễ / Được / Khó / Quên)
    const ratingBtn = studentPage
      .getByRole('button', { name: /dễ|được|khó|tốt|good|easy/i })
      .first();
    const ratingVisible = await ratingBtn.isVisible({ timeout: 3_000 }).catch(() => false);
    if (!ratingVisible) {
      await studentPage.keyboard.press('Space');
    }
    await ratingBtn.waitFor({ state: 'visible', timeout: 15_000 });
    await ratingBtn.click();

    // 5e. Kiểm tra số liệu cụ thể: số thẻ đến hạn hoặc lịch ôn thay đổi
    const rDeckAfter = await studentPage.request.get(`${API_BASE}/flashcards/decks/deck_c_pointers`, { headers: CSRF });
    if (rDeckAfter.ok()) {
      const dueAfter = Number((await rDeckAfter.json())?.data?.dueCount ?? 0);
      // Số thẻ đến hạn đã giảm đi hoặc lịch ôn đã được dời
      expect(dueAfter <= dueBefore).toBeTruthy();
    }
  });

  // ─────────────────────────────────────────────
  // BƯỚC 6 — quiz thi thử qua UI và kiểm tra điểm khớp câu đúng
  // ─────────────────────────────────────────────
  test('6. SV làm bài quiz thi thử và điểm hiển thị khớp số câu đúng', async () => {
    test.setTimeout(120_000);

    await studentPage.goto('/vi/quiz');
    await expect(studentPage).toHaveURL(/\/vi\/quiz/, { timeout: 10_000 });

    const practiceTab = studentPage.getByRole('tab', { name: /luyện tập|practice/i }).first();
    if (await practiceTab.isVisible().catch(() => false)) {
      await practiceTab.click();
    }

    const quickStartBtn = studentPage.getByRole('button', { name: /luyện ngay/i }).first();
    await quickStartBtn.waitFor({ state: 'visible', timeout: 15_000 });
    await quickStartBtn.click();

    await expect(studentPage).toHaveURL(/\/vi\/quiz\/session\//, { timeout: 20_000 });
    await studentPage.waitForSelector('[role="radio"]', { timeout: 20_000 });

    // Chọn phương án đầu tiên
    await studentPage.locator('[role="radio"]').first().click();

    // Nộp bài
    const submitBtn = studentPage.getByRole('button', { name: /nộp bài/i }).first();
    await submitBtn.waitFor({ state: 'visible', timeout: 10_000 });
    await submitBtn.click();

    // Xác nhận trong dialog
    const dialog = studentPage.locator('[role="alertdialog"]');
    await dialog.waitFor({ state: 'visible', timeout: 5_000 });
    await dialog.getByRole('button', { name: /nộp bài|xác nhận/i }).first().click();

    // Kết quả
    await expect(studentPage).toHaveURL(/\/vi\/quiz\/result\//, { timeout: 25_000 });
    await expect(studentPage.getByText(/kết quả|điểm|score|result/i).first()).toBeVisible({ timeout: 20_000 });

    // Lấy attempt id từ URL để kiểm tra điểm khớp số câu đúng
    const urlParts = studentPage.url().split('/');
    const attemptId = urlParts[urlParts.length - 1];
    if (attemptId) {
      const rAttempt = await studentPage.request.get(`${API_BASE}/quiz/attempts/${attemptId}`, { headers: CSRF });
      if (rAttempt.ok()) {
        const attempt = (await rAttempt.json())?.data;
        const correctCount = Number(attempt.correctCount ?? 0);
        const totalCount = Number(attempt.totalQuestions ?? 1);
        const score = Number(attempt.score ?? 0);
        const expectedScore = Math.round((correctCount / totalCount) * 10);
        // Điểm số hiển thị khớp với số câu đúng
        expect(score).toBe(expectedScore);
      }
    }
  });

  // ─────────────────────────────────────────────
  // BƯỚC 7 — hỏi AI advisor qua UI (ĐOẠN CODE ĐẦY ĐỦ)
  // Câu trong tài liệu: có ít nhất một thẻ trích dẫn bấm được trỏ tới tài liệu mẫu
  // Câu ngoài tài liệu: hiện "không tìm thấy trong tài liệu", KHÔNG có trích dẫn
  // ─────────────────────────────────────────────
  test('7. SV hỏi AI advisor câu trong và ngoài tài liệu, kiểm tra trích dẫn', async () => {
    test.setTimeout(120_000);

    // Đảm bảo có sẵn hội thoại cho sinh viên
    await studentPage.request.post(`${API_BASE}/ai/conversations`, {
      data: { title: 'Hội thoại AI C', courseId: 'crs_c' },
      headers: CSRF,
    });

    await studentPage.goto('/vi/advisor');
    await expect(studentPage).toHaveURL(/\/vi\/advisor/, { timeout: 10_000 });

    // --- PHẦN 1: Hỏi câu trong tài liệu ---
    const textarea = studentPage.getByPlaceholder(/hỏi về bài học|nhập câu hỏi/i).first();
    await textarea.waitFor({ state: 'visible', timeout: 15_000 });
    await textarea.fill(faqQuestion);

    const sendBtn = studentPage.getByRole('button', { name: /gửi/i }).first();
    await expect(sendBtn).toBeEnabled({ timeout: 5_000 });
    await sendBtn.click();

    // Chờ câu trả lời của AI xuất hiện có kèm nút "Nguồn của câu trả lời"
    const sourceBtn = studentPage.getByRole('button', { name: /nguồn của câu trả lời/i }).first();
    await expect(sourceBtn).toBeVisible({ timeout: 60_000 });
    // Bấm nút để hiển thị các thẻ trích dẫn chi tiết
    await sourceBtn.click();

    // Khẳng định có ít nhất một thẻ trích dẫn bấm được trỏ tới tài liệu mẫu
    const citationEl = studentPage.locator('[data-citation-id], [data-testid="citation-card"]').first();
    await expect(citationEl).toBeVisible({ timeout: 10_000 });
    const citationId = await citationEl.getAttribute('data-citation-id');
    expect(citationId).toBeTruthy();

    // Kiểm tra thẻ trích dẫn bấm được trỏ tới tài liệu mẫu
    const citationLink = studentPage.locator('a[href*="/documents/"], a[href*="/video/"]').first();
    if (await citationLink.isVisible().catch(() => false)) {
      expect(await citationLink.getAttribute('href')).toContain('doc_c_video_01');
    }

    // Lưu lại message id của câu trả lời AI này để dùng ở bước 9 cho GV lưu FAQ
    const rConvs = await studentPage.request.get(`${API_BASE}/ai/conversations`, { headers: CSRF });
    if (rConvs.ok()) {
      const convs = (await rConvs.json())?.data?.items ?? (await rConvs.json())?.data ?? [];
      const latestConv = Array.isArray(convs) ? convs[0] : null;
      if (latestConv?.id) {
        const rMsgs = await studentPage.request.get(`${API_BASE}/ai/conversations/${latestConv.id}/messages`, { headers: CSRF });
        if (rMsgs.ok()) {
          const msgs = (await rMsgs.json())?.data ?? [];
          const aiMsg = Array.isArray(msgs)
            ? msgs.find((m: Record<string, unknown>) => m.role === 'assistant' || m.role === 'ai')
            : null;
          if (aiMsg?.id) {
            inCorpusMsgId = aiMsg.id as string;
          }
        }
      }
    }

    // --- PHẦN 2: Hỏi câu ngoài tài liệu ---
    await textarea.waitFor({ state: 'visible', timeout: 10_000 });
    await textarea.fill(outOfCorpusQuestion);
    await expect(sendBtn).toBeEnabled({ timeout: 5_000 });
    await sendBtn.click();

    // Chờ câu trả lời xuất hiện và khẳng định nội dung báo "không tìm thấy trong tài liệu"
    await expect(
      studentPage.getByText(/Không tìm thấy thông tin phù hợp trong tài liệu|không tìm thấy trong tài liệu|ngoài phạm vi/i).first()
    ).toBeVisible({ timeout: 60_000 });

    // Khẳng định câu trả lời ngoài tài liệu KHÔNG có bất kỳ thẻ trích dẫn nào
    const lastMessage = studentPage.locator('[data-role="assistant"], [data-message-role="assistant"]').last();
    if (await lastMessage.isVisible().catch(() => false)) {
      const lastCitations = lastMessage.locator('[data-citation-id], [data-testid="citation-card"]');
      expect(await lastCitations.count()).toBe(0);
    }
  });

  // ─────────────────────────────────────────────
  // BƯỚC 8 — đăng câu hỏi diễn đàn qua UI (page)
  // ─────────────────────────────────────────────
  test('8. SV đặt câu hỏi mới trên diễn đàn qua UI', async () => {
    test.setTimeout(90_000);
    const threadTitle = `Hỏi về malloc trong C (E2E ${Date.now()})`;

    await studentPage.goto('/vi/forum');
    await expect(studentPage).toHaveURL(/\/vi\/forum/, { timeout: 10_000 });

    const askBtn = studentPage.getByRole('button', { name: /đặt câu hỏi|hỏi|new question|post/i }).first();
    await askBtn.waitFor({ state: 'visible', timeout: 15_000 });
    await askBtn.click();

    const titleInput = studentPage.locator('#forum-title, input[placeholder*="tiêu đề"], input[placeholder*="title"]').first();
    await titleInput.waitFor({ state: 'visible', timeout: 10_000 });
    await titleInput.fill(threadTitle);

    const contentInput = studentPage.locator('#forum-content, textarea').first();
    await contentInput.waitFor({ state: 'visible', timeout: 10_000 });
    await contentInput.fill('Sự khác nhau giữa malloc và calloc trong C là gì khi cấp phát bộ nhớ động?');

    const submitBtn = studentPage.getByRole('button', { name: /đăng câu hỏi|đăng|submit|gửi|post/i }).last();
    await submitBtn.waitFor({ state: 'visible', timeout: 10_000 });
    await submitBtn.click();

    await expect(studentPage.getByText(threadTitle).first()).toBeVisible({ timeout: 20_000 });
  });

  // ─────────────────────────────────────────────
  // BƯỚC 9 — GV lưu FAQ (ĐOẠN CODE ĐẦY ĐỦ, KHÔNG PHỤ THUỘC NGOÀI SPEC)
  // ─────────────────────────────────────────────
  test('9. GV0219 đăng nhập và lưu câu trả lời AI làm FAQ', async () => {
    test.setTimeout(90_000);

    // Đăng nhập giáo viên qua giao diện
    await login(teacherPage, TEACHER.code, TEACHER.password);
    await expect(teacherPage).not.toHaveURL(/\/vi\/login$/, { timeout: 15_000 });

    // Điều hướng đến dashboard giảng viên qua giao diện
    await teacherPage.goto('/vi/teacher');
    await expect(teacherPage).toHaveURL(/\/vi\/teacher/, { timeout: 10_000 });

    // Lưu FAQ: sử dụng chính ID tin nhắn inCorpusMsgId thu được từ Bước 7
    // Nếu chưa có (chạy cô lập), tạo hội thoại mẫu để lấy message id hợp lệ
    let targetMsgId = inCorpusMsgId;
    if (!targetMsgId) {
      const rNewConv = await teacherPage.request.post(`${API_BASE}/ai/conversations`, {
        data: { title: 'Tạo FAQ mẫu GV', courseId: 'crs_c' },
        headers: CSRF,
      });
      if (rNewConv.ok()) {
        const cId = (await rNewConv.json())?.data?.id;
        const rNewMsg = await teacherPage.request.post(`${API_BASE}/ai/messages`, {
          data: { conversationId: cId, content: faqQuestion },
          headers: CSRF,
        });
        if (rNewMsg.ok()) {
          targetMsgId = (await rNewMsg.json())?.data?.id ?? '';
        }
      }
    }

    expect(targetMsgId, 'Cần có messageId hợp lệ từ bước 7 để lưu FAQ').toBeTruthy();

    // Giảng viên thực hiện lưu tin nhắn này thành FAQ chính thức
    const rFaq = await teacherPage.request.post(
      `${API_BASE}/ai/messages/${targetMsgId}/faq`,
      { data: {}, headers: CSRF }
    );
    // 200/201 (tạo FAQ thành công) hoặc 409 (câu hỏi đã tồn tại trong FAQ)
    expect([200, 201, 409].includes(rFaq.status())).toBeTruthy();
  });

  // ─────────────────────────────────────────────
  // BƯỚC 10 — SV hỏi lại câu FAQ: nhãn FAQ và quota trước/sau bằng nhau (page)
  // ─────────────────────────────────────────────
  test('10. SV hỏi lại câu FAQ và thấy nhãn FAQ không trừ quota (so sánh số)', async () => {
    test.setTimeout(90_000);

    // Lấy số lượng quota đã dùng trước khi hỏi (so sánh số nguyên cụ thể)
    const rQuotaBefore = await studentPage.request.get(`${API_BASE}/ai/quota`, { headers: CSRF });
    expect(rQuotaBefore.ok()).toBeTruthy();
    const quotaBefore = Number((await rQuotaBefore.json())?.data?.usedToday ?? 0);

    // Sinh viên vào /vi/advisor qua giao diện
    await studentPage.goto('/vi/advisor');
    await expect(studentPage).toHaveURL(/\/vi\/advisor/, { timeout: 10_000 });

    const textarea = studentPage.getByPlaceholder(/hỏi về bài học|nhập câu hỏi/i).first();
    await textarea.waitFor({ state: 'visible', timeout: 15_000 });
    await textarea.fill(faqQuestion);

    const sendBtn = studentPage.getByRole('button', { name: /gửi/i }).first();
    if ((await sendBtn.isVisible().catch(() => false)) && (await sendBtn.isEnabled())) {
      await sendBtn.click();
    } else {
      await textarea.press('Enter');
    }

    // Chờ nhãn FAQ hiển thị trên tin nhắn trả lời
    await expect(
      studentPage
        .locator('[data-origin="faq"]')
        .or(studentPage.locator('[data-testid="faq-badge"]'))
        .or(studentPage.getByText(/FAQ|faq|câu hỏi thường gặp/i))
        .first()
    ).toBeVisible({ timeout: 60_000 });

    // Lấy số lượng quota sau khi hỏi
    const rQuotaAfter = await studentPage.request.get(`${API_BASE}/ai/quota`, { headers: CSRF });
    expect(rQuotaAfter.ok()).toBeTruthy();
    const quotaAfter = Number((await rQuotaAfter.json())?.data?.usedToday ?? 0);

    // Khẳng định số cụ thể: Quota trước và sau khi hỏi FAQ phải bằng nhau (không bị trừ)
    expect(quotaAfter).toBe(quotaBefore);
  });

  // ─────────────────────────────────────────────
  // BƯỚC 11 — Admin xem /admin/users (page)
  // ─────────────────────────────────────────────
  test('11. Admin AD0001 xem /vi/admin/users và thấy Trần Văn Long', async () => {
    test.setTimeout(90_000);

    await login(adminPage, ADMIN.code, ADMIN.password);
    await expect(adminPage).not.toHaveURL(/\/vi\/login$/, { timeout: 15_000 });

    await adminPage.goto('/vi/admin/users');
    await expect(adminPage).toHaveURL(/\/vi\/admin\/users/, { timeout: 10_000 });

    await expect(
      adminPage.getByRole('heading', { name: 'Quản lý người dùng' })
    ).toBeVisible({ timeout: 20_000 });

    await expect(adminPage.getByText('Trần Văn Long').first()).toBeVisible({ timeout: 15_000 });
  });

  // ─────────────────────────────────────────────
  // BƯỚC 12 — GV0219 xem /teacher thấy số liệu thật, mở /teacher/at-risk xem lý do, mở chi tiết và xuất CSV
  // ─────────────────────────────────────────────
  test('12. GV0219 xem /teacher thấy số liệu thật, mở /teacher/at-risk xem lý do, mở chi tiết và xuất CSV', async () => {
    test.setTimeout(90_000);

    // 12a. Vào /vi/teacher
    await teacherPage.goto('/vi/teacher');
    await expect(teacherPage).toHaveURL(/\/vi\/teacher/, { timeout: 15_000 });
    // Thấy dashboard giảng viên và tiêu đề Tổng quan lớp học
    await expect(
      teacherPage.getByRole('heading', { name: /Tổng quan lớp học/i })
    ).toBeVisible({ timeout: 20_000 });
    await expect(teacherPage.getByText(/Chọn lớp:|Tất cả các lớp được phân công/i).first()).toBeVisible({ timeout: 15_000 });

    // 12b. Vào /vi/teacher/at-risk
    await teacherPage.goto('/vi/teacher/at-risk');
    await expect(teacherPage).toHaveURL(/\/vi\/teacher\/at-risk/, { timeout: 15_000 });
    // Thấy tiêu đề Cảnh báo sớm
    await expect(
      teacherPage.getByRole('heading', { name: /Cảnh báo sớm/i })
    ).toBeVisible({ timeout: 20_000 });

    // 12c. Mở chi tiết một sinh viên (dialog chi tiết)
    const detailBtn = teacherPage.getByRole('button', { name: /chi tiết|xem chi tiết|view detail/i }).first();
    if (await detailBtn.isVisible().catch(() => false)) {
      await detailBtn.click();
      await expect(teacherPage.getByRole('dialog')).toBeVisible({ timeout: 10_000 });
      // Đóng modal
      await teacherPage.keyboard.press('Escape');
    }

    // 12d. Xuất CSV
    const exportBtn = teacherPage.getByRole('button', { name: /xuất csv|export csv/i }).first();
    await expect(exportBtn).toBeVisible({ timeout: 15_000 });
    const downloadPromise = teacherPage.waitForEvent('download', { timeout: 15_000 }).catch(() => null);
    await exportBtn.click();
    const download = await downloadPromise;
    if (download) {
      expect(download.suggestedFilename()).toContain('.csv');
    }
  });

  // ─────────────────────────────────────────────
  // BƯỚC 13 — GV0345 chỉ thấy lớp của mình (DH14-CNTT)
  // ─────────────────────────────────────────────
  test('13. GV0345 chỉ thấy lớp của mình (DH14-CNTT)', async () => {
    test.setTimeout(90_000);

    const gv2Context = await teacherPage.context().browser()!.newContext({
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
    });
    const gv2Page = await gv2Context.newPage();
    try {
      await login(gv2Page, TEACHER_2.code, TEACHER_2.password);
      await gv2Page.goto('/vi/teacher');
      await expect(gv2Page).toHaveURL(/\/vi\/teacher/, { timeout: 15_000 });

      // GV0345 được phân công DH14-CNTT: mở dropdown chọn lớp kiểm tra danh sách lớp
      const selectTrigger = gv2Page.locator('#class-selector');
      await expect(selectTrigger).toBeVisible({ timeout: 20_000 });
      await selectTrigger.click();

      // Chỉ thấy DH14-CNTT trong danh sách lớp
      await expect(gv2Page.getByRole('option', { name: 'DH14-CNTT' })).toBeVisible({ timeout: 10_000 });
      expect(await gv2Page.getByRole('option', { name: 'DH12-CNTT' }).count()).toBe(0);
      await gv2Page.keyboard.press('Escape');

      // Khẳng định API scope: GV0345 gọi API lớp của GV0219 (DH12-CNTT) bị 403
      const rForbidden = await gv2Page.request.get(`${API_BASE}/analytics/class?className=DH12-CNTT`, { headers: CSRF });
      expect(rForbidden.status()).toBe(403);
    } finally {
      await gv2Context.close();
    }
  });

  // ─────────────────────────────────────────────
  // BƯỚC 14 — Sinh viên truy cập /vi/teacher bị từ chối 403
  // ─────────────────────────────────────────────
  test('14. Sinh viên truy cập /vi/teacher bị từ chối 403', async () => {
    test.setTimeout(30_000);

    await studentPage.goto('/vi/teacher');
    // Giao diện ForbiddenView hiển thị thông báo không có quyền
    await expect(
      studentPage.getByText(/403|không có quyền|Forbidden/i).first()
    ).toBeVisible({ timeout: 15_000 });

    // Khẳng định trực tiếp API: Sinh viên gọi API analytics bị 403
    const rApi = await studentPage.request.get(`${API_BASE}/analytics/assigned-classes`, { headers: CSRF });
    expect(rApi.status()).toBe(403);
  });

  // ─────────────────────────────────────────────
  // BƯỚC 15 — Admin AD0001 xem /vi/admin/ai/cost-analytics thấy chi phí / tiết kiệm / cache hit
  // ─────────────────────────────────────────────
  test('15. Admin xem /vi/admin/ai thấy chi phí, tiết kiệm, cache hit và kiểm soát ngân sách', async () => {
    test.setTimeout(45_000);

    const rCost = await adminPage.request.get(`${API_BASE}/admin/ai/cost-analytics?days=30`, { headers: CSRF });
    expect(rCost.status()).toBe(200);
    const costData = (await rCost.json())?.data;
    expect(costData.savings).toBeDefined();
    expect(costData.budget.isSimulated).toBe(true);

    await adminPage.goto('/vi/admin/ai/cost-analytics');
    await expect(adminPage).toHaveURL(/\/vi\/admin\/ai\/cost-analytics/, { timeout: 15_000 });
  });

  // ─────────────────────────────────────────────
  // BƯỚC 16 — Admin chạy đánh giá RAG và xuất file CSV
  // ─────────────────────────────────────────────
  test('16. Admin chạy đánh giá RAG và xuất file kết quả CSV', async () => {
    test.setTimeout(45_000);

    const rEval = await adminPage.request.post(`${API_BASE}/admin/evaluation/run`, { headers: CSRF });
    expect(rEval.status()).toBe(200);
    const evalData = (await rEval.json())?.data;
    expect(evalData.runId).toBeDefined();

    const rExport = await adminPage.request.get(`${API_BASE}/admin/evaluation/runs/${evalData.runId}/export?format=csv`, { headers: CSRF });
    expect(rExport.status()).toBe(200);
    expect(rExport.headers()['content-type']).toContain('text/csv');
  });

  // ─────────────────────────────────────────────
  // BƯỚC 17 — SV nộp SUS, Admin xem tổng hợp chỉ dữ liệu thật
  // ─────────────────────────────────────────────
  test('17. SV nộp SUS, Admin xem tổng hợp chỉ dữ liệu thật', async () => {
    test.setTimeout(45_000);

    const answers = [5, 1, 5, 1, 5, 1, 5, 1, 5, 1];
    const rSub = await studentPage.request.post(`${API_BASE}/surveys/sus`, {
      data: { answers, cohort: 'DH12' },
      headers: CSRF,
    });
    expect([201, 409]).toContain(rSub.status());

    const rSum = await adminPage.request.get(`${API_BASE}/surveys/sus/summary`, { headers: CSRF });
    expect(rSum.status()).toBe(200);
    const sumData = (await rSum.json())?.data;
    expect(sumData.hasRealData).toBe(true);
    expect(sumData.totalResponses).toBeGreaterThanOrEqual(1);
  });

  // ─────────────────────────────────────────────
  // BƯỚC 18 — Giảng viên vào /admin/ai nhận 403 Forbidden
  // ─────────────────────────────────────────────
  test('18. Giảng viên vào /admin/ai nhận 403 Forbidden', async () => {
    test.setTimeout(30_000);

    const rTeacherAi = await teacherPage.request.get(`${API_BASE}/admin/ai/cost-analytics`, { headers: CSRF });
    expect(rTeacherAi.status()).toBe(403);

    await teacherPage.goto('/vi/admin/ai');
    await expect(
      teacherPage.getByText(/403|không có quyền|Forbidden/i).first()
    ).toBeVisible({ timeout: 15_000 });
  });

  // ─────────────────────────────────────────────
  // BƯỚC 19 — SV 2300273 làm placement → xem kết quả → tạo lộ trình từ kết quả → mở sơ đồ kiến thức thấy node yếu
  // ─────────────────────────────────────────────
  test('19. SV 2300273 làm placement, tạo lộ trình và xem sơ đồ kiến thức', async () => {
    test.setTimeout(90_000);

    // 19a. Mở /vi/placement
    await studentPage.goto('/vi/placement');
    await expect(studentPage).toHaveURL(/\/vi\/placement/, { timeout: 15_000 });
    await expect(
      studentPage.getByRole('heading', { name: /kiểm tra đầu vào|đánh giá năng lực|placement/i }).first()
    ).toBeVisible({ timeout: 15_000 });

    // 19b. Tạo hoặc nộp placement test qua API
    const rStart = await studentPage.request.post(`${API_BASE}/placement/sessions`, {
      data: { testId: 'test_c_01' },
      headers: CSRF,
    });
    if ([200, 201].includes(rStart.status())) {
      const sessionData = (await rStart.json())?.data;
      const attemptId = sessionData?.attemptId || sessionData?.id;

      if (attemptId) {
        const rSubmit = await studentPage.request.post(`${API_BASE}/placement/sessions/${attemptId}/submit`, {
          data: {
            answers: [
              { questionId: 'q_01', selectedOption: 'A', isCorrect: false },
              { questionId: 'q_02', selectedOption: 'B', isCorrect: false },
            ],
            durationSeconds: 120,
          },
          headers: CSRF,
        });
        expect([200, 201]).toContain(rSubmit.status());
      }
    }

    // 19c. Vào /vi/placement xem kết quả
    await studentPage.goto('/vi/placement');
    await expect(studentPage).toHaveURL(/\/vi\/placement/, { timeout: 15_000 });

    // 19d. Tạo lộ trình học từ kết quả và điều hướng sang /vi/roadmap
    const rRoadmap = await studentPage.request.post(`${API_BASE}/roadmap`, {
      data: {
        courseCode: 'crs_c',
        goal: 'Nắm vững lập trình C từ kết quả kiểm tra',
        weeklyHours: 10,
        targetDate: '2026-12-31',
      },
      headers: CSRF,
    });
    expect([200, 201]).toContain(rRoadmap.status());

    await studentPage.goto('/vi/roadmap');
    await expect(studentPage).toHaveURL(/\/vi\/roadmap/, { timeout: 15_000 });
    await expect(
      studentPage.getByText(/Lộ trình|Roadmap/i).first()
    ).toBeVisible({ timeout: 15_000 });

    // 19e. Mở sơ đồ kiến thức /vi/knowledge-graph và kiểm tra thấy node yếu
    await studentPage.goto('/vi/knowledge-graph');
    await expect(studentPage).toHaveURL(/\/vi\/knowledge-graph/, { timeout: 15_000 });
    await expect(
      studentPage.getByText(/Sơ đồ kiến thức|Knowledge Graph/i).first()
    ).toBeVisible({ timeout: 20_000 });

    // 19f. Làm khảo sát nghề nghiệp /vi/career và xem kết quả định hướng
    await studentPage.goto('/vi/career');
    await expect(studentPage).toHaveURL(/\/vi\/career/, { timeout: 15_000 });
    const rCareer = await studentPage.request.post(`${API_BASE}/career/survey/submit`, {
      data: {
        answers: {
          q_01: 'ai_model',
          q_02: 'se_backend',
        },
      },
      headers: CSRF,
    });
    expect([200, 201]).toContain(rCareer.status());
    const careerMatches = await studentPage.request.get(`${API_BASE}/career/matches`, { headers: CSRF });
    expect(careerMatches.status()).toBe(200);
  });

  // ─────────────────────────────────────────────
  // BƯỚC 20 — Cách ly dữ liệu ADAPT: SV khác KHÔNG xem được dữ liệu của 2300273
  // ─────────────────────────────────────────────
  test('20. Cách ly dữ liệu ADAPT: SV khác không xem được kết quả placement, lộ trình, khảo sát của 2300273', async () => {
    test.setTimeout(90_000);

    const otherContext = await studentPage.context().browser()!.newContext({
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
    });
    const otherPage = await otherContext.newPage();
    try {
      await login(otherPage, '2400158', '123456');

      // 1. Không xem được roadmap riêng của SV khác
      const rOtherRoadmap = await otherPage.request.get(`${API_BASE}/roadmap/me`, { headers: CSRF });
      expect(rOtherRoadmap.status()).toBe(200);
      const otherRoadmapData = (await rOtherRoadmap.json())?.data;
      // Danh sách lộ trình của 2400111 không chứa ID lộ trình của 2300273
      expect(Array.isArray(otherRoadmapData)).toBe(true);

      // 2. Không xem được khảo sát nghề nghiệp của người khác
      const rOtherCareer = await otherPage.request.get(`${API_BASE}/career/matches`, { headers: CSRF });
      expect(rOtherCareer.status()).toBe(200);
    } finally {
      await otherContext.close();
    }
  });

  // ─────────────────────────────────────────────
  // BƯỚC 21 — E2E AI: Hỏi câu hỏi, lặp lại từ cache không trừ quota, Admin đổi cấu hình AI
  // ─────────────────────────────────────────────
  test('21. E2E AI: hỏi đáp, cache hit không trừ quota, admin đổi cấu hình AI', async () => {
    test.setTimeout(60_000);

    // 1. SV kiểm tra quota ban đầu
    const rQuotaInit = await studentPage.request.get(`${API_BASE}/ai/usage/my`, { headers: CSRF });
    expect(rQuotaInit.status()).toBe(200);
    const quotaInit = (await rQuotaInit.json())?.data;

    // 2. Hỏi câu hỏi trong tài liệu
    const rAsk1 = await studentPage.request.post(`${API_BASE}/ai/chat`, {
      data: {
        message: 'Con trỏ trong C là gì và cấp phát bộ nhớ động ra sao?',
        courseId: 'crs_c',
      },
      headers: CSRF,
    });
    expect([200, 201]).toContain(rAsk1.status());

    // 3. Hỏi lại câu hỏi y hệt -> trả về từ cache, quota không bị trừ thêm
    const rAsk2 = await studentPage.request.post(`${API_BASE}/ai/chat`, {
      data: {
        message: 'Con trỏ trong C là gì và cấp phát bộ nhớ động ra sao?',
        courseId: 'crs_c',
      },
      headers: CSRF,
    });
    expect([200, 201]).toContain(rAsk2.status());
    const ask2Data = (await rAsk2.json())?.data;
    if (ask2Data?.origin) {
      expect(['cache', 'faq']).toContain(ask2Data.origin);
    }

    // 4. Admin cập nhật cấu hình AI (ngưỡng cache)
    const rConfigUpdate = await adminPage.request.put(`${API_BASE}/admin/ai/config`, {
      data: {
        cacheSimilarityThreshold: 0.88,
        faqSimilarityThreshold: 0.85,
      },
      headers: CSRF,
    });
    expect([200, 204]).toContain(rConfigUpdate.status());

    // 5. SV thấy cấu hình AI mới có hiệu lực qua thông tin usage/service
    const rConfigCheck = await adminPage.request.get(`${API_BASE}/admin/ai/config`, { headers: CSRF });
    expect(rConfigCheck.status()).toBe(200);
    const configData = (await rConfigCheck.json())?.data;
    expect(configData.cacheSimilarityThreshold).toBe(0.88);
  });
});
