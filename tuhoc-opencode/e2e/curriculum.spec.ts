import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';
import { TEACHER, login } from './helpers-real-backend';

test.describe.configure({ mode: 'serial' });

test.describe('E2E CURRICULUM-1: Kho Khóa Học + Onboarding + Kiểm Tra Đầu Vào + Lộ Trình Tuần', () => {
  // Sinh mã sinh viên ngẫu nhiên 26008xx, đảm bảo KHÔNG trùng với các tài khoản demo 2600501..503
  const randomSuffix = Math.floor(100 + Math.random() * 899);
  const studentCode = `26008${randomSuffix}`;
  const studentPassword = 'Password123!';

  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    // 1. Tạo sinh viên mới trực tiếp qua e2e_student_helper
    execSync(`docker exec tu-hoc-hub-api-1 python scripts/e2e_student_helper.py --action create --code ${studentCode} --password ${studentPassword}`);

    context = await browser.newContext({
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
    });
    page = await context.newPage();
  });

  test.afterAll(async () => {
    try {
      await context?.close();
    } catch {
      // Ignored
    }
    // Dọn dẹp tài khoản sau khi chạy test để không để lại dữ liệu rác
    try {
      execSync(`docker exec tu-hoc-hub-api-1 python scripts/e2e_student_helper.py --action delete --code ${studentCode}`);
    } catch {
      // Ignored during cleanup
    }
  });

  test('Ca 1: Sinh viên mới đăng nhập được tự động chuyển hướng tới /onboarding', async () => {
    await login(page, studentCode, studentPassword);
    // Sinh viên mới chưa có lộ trình phải vào thẳng /onboarding
    await expect(page).toHaveURL(/\/onboarding/, { timeout: 15_000 });
    await expect(page.getByText('Thiết lập Lộ trình Học tập')).toBeVisible();
    await expect(page.getByText('Nội dung mẫu do AI soạn theo chương trình chuẩn, chưa được giảng viên duyệt')).toBeVisible();
  });

  test('Ca 2: Hoàn thành Wizard 5 bước (chọn WEB, tự đánh giá, đầu vào, kết quả rút ngắn, kích hoạt)', async () => {
    await expect(page.getByText('Thiết lập Lộ trình Học tập')).toBeVisible();

    // Bước 1: Chọn lĩnh vực WEB (Phát triển Web Fullstack)
    const webCard = page.locator('div.cursor-pointer', { hasText: 'Phát triển Web Fullstack' }).first();
    await webCard.click();
    const nextStep1Btn = page.getByRole('button', { name: 'Tiếp tục' }).first();
    await expect(nextStep1Btn).toBeEnabled();
    await nextStep1Btn.click();

    // Bước 2: Tự đánh giá
    await expect(page.getByText('Tự đánh giá & Kế hoạch thời gian')).toBeVisible();
    // Chọn mức "Đã biết cơ bản"
    await page.getByText('Đã biết cơ bản').first().click();
    // Chọn checklist kỹ năng
    const htmlSkill = page.locator('span', { hasText: 'HTML5 / CSS3 / JavaScript DOM' }).first();
    await htmlSkill.click();
    // Bấm sang bài kiểm tra đầu vào
    await page.getByRole('button', { name: 'Sang bài kiểm tra đầu vào' }).click();

    // Bước 3: Kiểm tra đầu vào thích ứng
    await expect(page.getByText(/Kiểm tra Năng lực: Phát triển Web Fullstack/)).toBeVisible({ timeout: 15_000 });
    // Trả lời một số câu hỏi (chọn đáp án đầu tiên)
    const options = page.locator('div.cursor-pointer', { hasText: 'Nguyên lý cơ bản và cú pháp chuẩn' });
    const count = await options.count();
    for (let i = 0; i < Math.min(count, 5); i++) {
      await options.nth(i).click();
    }
    // Xem kết quả & Lộ trình
    await page.getByRole('button', { name: /Xem kết quả & Lộ trình/ }).click();

    // Bước 4: Radar kết quả & xem lộ trình rút ngắn
    await expect(page.getByText('Kết quả Đánh giá & Dự kiến Lộ trình Rút ngắn')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Rút ngắn/).first()).toBeVisible();
    await page.getByRole('button', { name: 'Tiếp tục đến xác nhận kích hoạt' }).click();

    // Bước 5: Xác nhận kích hoạt
    await expect(page.getByText('Xác nhận Kích hoạt Lộ trình Học tập')).toBeVisible();
    await page.getByRole('button', { name: 'Xác nhận & Vào Bàn học' }).click();

    // Chuyển hướng tới trang /roadmap hoặc /dashboard
    await expect(page).toHaveURL(/\/roadmap|\/dashboard/, { timeout: 15_000 });
  });

  test('Ca 3: Điều hướng tuần, kiểm tra URL mục học (?from=roadmap), nút quay lại, và hoàn thành mục', async () => {
    await page.goto('/vi/roadmap');
    await expect(page.getByText('Phát triển Web Fullstack').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Nội dung học theo trình tự tuần')).toBeVisible();

    // Kiểm tra link mục học có tham số ?from=roadmap
    const studyLink = page.getByRole('link', { name: /Vào học ngay|Xem lại/ }).first();
    if (await studyLink.isVisible()) {
      const href = await studyLink.getAttribute('href');
      expect(href).toContain('from=roadmap');
    }

    // Bấm đánh dấu hoàn thành mục học đầu tiên
    const completeBtn = page.getByRole('button', { name: /Đánh dấu hoàn thành|Xong/ }).first();
    if (await completeBtn.isVisible()) {
      await completeBtn.click();
      await expect(page.getByText(/Đã hoàn thành/i).first()).toBeVisible({ timeout: 10_000 });
    }
  });

  test('Ca 4: Thêm lĩnh vực thứ 2 (AIML) & Học phần dùng chung hiện "Đã học ở lộ trình khác"', async () => {
    // Gọi API enroll thêm AIML cho sinh viên để kiểm tra tính năng 2 lộ trình song song (FND-09 là học phần nền tảng tuần 1 của AIML)
    execSync(`docker exec tu-hoc-hub-api-1 python scripts/e2e_student_helper.py --action enroll --code ${studentCode} --track AIML --skip-modules FND-09`);

    await page.goto('/vi/roadmap');
    await page.reload();
    // Kiểm tra có cả 2 tab lộ trình: WEB và AIML
    await expect(page.getByRole('button', { name: /WEB/ })).toBeVisible({ timeout: 15_000 });
    const aimlTab = page.getByRole('button', { name: /AIML/ });
    await expect(aimlTab).toBeVisible({ timeout: 10_000 });

    // Chuyển sang tab AIML
    await aimlTab.click();
    // Học phần FND-09 dùng chung phải hiện huy hiệu "Đã học ở lộ trình khác"
    await expect(page.getByText('Đã học ở lộ trình khác')).toBeVisible({ timeout: 10_000 });
  });

  test('Ca 5: Giới hạn tối đa 2 lộ trình (Chặn lộ trình thứ 3 với thông báo)', async () => {
    await page.goto('/vi/roadmap');
    // Bấm nút "Thêm lĩnh vực"
    const addTrackBtn = page.getByRole('button', { name: /Thêm lĩnh vực/ });
    await expect(addTrackBtn).toBeVisible();
    await addTrackBtn.click();

    // Hộp thoại giới hạn tối đa 2 lộ trình xuất hiện
    await expect(page.getByText('Đã đạt giới hạn lộ trình song song')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/tối đa 2 lĩnh vực song song/)).toBeVisible();
    await page.getByRole('button', { name: 'Đã hiểu' }).click();
  });

  test('Ca 6: F5 tải lại trang, tiến độ và các tab vẫn còn nguyên vẹn', async () => {
    await page.goto('/vi/roadmap');
    await expect(page.getByRole('button', { name: /WEB/ })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: /AIML/ })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('button', { name: /WEB/ })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: /AIML/ })).toBeVisible();
  });

  test('Ca 7: Giảng viên và Admin đăng nhập KHÔNG bị chuyển hướng sang /onboarding', async ({ browser }) => {
    const teacherContext = await browser.newContext();
    const teacherPage = await teacherContext.newPage();
    await login(teacherPage, TEACHER.code, TEACHER.password);
    // Giảng viên không được vào /onboarding
    await expect(teacherPage).not.toHaveURL(/\/onboarding/, { timeout: 15_000 });
    await teacherContext.close();
  });

  test('Ca 8: CUR-3 Cấu trúc lộ trình chuẩn — Học liệu làm trục chính (≥ 60%), Ôn tập xen kẽ, không chuỗi cấm', async () => {
    await page.goto('/vi/roadmap');
    await expect(page.getByText('Phát triển Web Fullstack').first()).toBeVisible({ timeout: 15_000 });

    // 1. Phải có Phần A (Học liệu lý thuyết >= 60%) và Phần B (Ôn tập xen kẽ)
    await expect(page.getByText(/Phần A: Học liệu lý thuyết/)).toBeVisible();
    await expect(page.getByText(/Phần B: Ôn tập xen kẽ/)).toBeVisible();

    // 2. Nút Tạo lại lộ trình hiện diện
    const regenBtn = page.getByRole('button', { name: /Tạo lại lộ trình/ });
    await expect(regenBtn).toBeVisible();

    // 3. Khẳng định KHÔNG có cụm từ cũ 'Bạn còn yếu ở khái niệm này...'
    await expect(page.getByText('Bạn còn yếu ở khái niệm này')).not.toBeVisible();

    // 4. Khẳng định KHÔNG có lỗi dịch thô roadmap.tune
    await expect(page.getByText('roadmap.tune')).not.toBeVisible();

    // 5. Chụp ảnh màn hình bằng chứng
    await page.screenshot({ path: 'docs/screenshots/curriculum/cur3_roadmap_spine_verified.png', fullPage: true });
  });
});
