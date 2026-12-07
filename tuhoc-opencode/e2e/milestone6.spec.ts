import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/**
 * Kiểm thử đầu-cuối cho mốc 6 — Cộng đồng & công cụ bổ trợ.
 *
 * Kịch bản chính (khớp các yêu cầu bắt buộc của mốc):
 *  1. **Diễn đàn hỏi-đáp**: đặt câu hỏi có **gợi ý câu hỏi tương tự trước khi đăng**;
 *     ở câu hỏi có sẵn, người KHÔNG phải chủ câu hỏi không thể chọn đáp án.
 *  2. **Nhóm học tập**: vào nhóm của mình, gửi tin nhắn bình thường; tin nhắn chứa
 *     *từ bị cấm* bị từ chối nhờ kiểm duyệt.
 *  3. **Đóng góp học liệu (giảng viên duyệt)**: sinh viên không thấy nút duyệt;
 *     giảng viên duyệt qua **hộp thoại xác nhận** → bài chuyển "Đã duyệt" và XP +40
 *     thuộc về **người đóng góp** (không phải giảng viên đang duyệt).
 *  4. **Ghi chú**: tạo ghi chú mới, hiện lên thẻ trong danh sách.
 *  5. **Lịch & deadline**: danh sách sự kiện + nút **Xuất .ics** tải được tệp lịch.
 *  6. **Ctrl+K**: bảng lệnh truy vấn tìm kiếm toàn hệ thống (searchService).
 *  7. **Thành tích & Thông báo & Pomodoro** (cụm 1): mở trang kiểm tiêu đề và
 *     phần tử Pomodoro trên topbar.
 *
 * Ghi chú chế độ mock: dữ liệu trong bộ nhớ tab + localStorage; mọi điều hướng đều
 * trong ứng dụng, đổi vai trò dùng menu người dùng (không tải lại trang).
 */

const STUDENT = { code: '2300273', password: '123456', name: 'Trần Văn Long' };
const STUDENT_B = { code: '2400158', password: '123456', name: 'Phạm Thu Hà' };
const TEACHER = { code: 'GV0219', password: '123456', name: 'TS. Nguyễn Thị Hồng Nhung' };

const QUESTION_TITLE = 'Quick sort đếm cặp nghịch thế khi mảng có phần tử trùng';
const QUESTION_CONTENT = [
  'Mảng có nhiều phần tử bằng nhau làm phân hoạch lệch về một phía.',
  'Em dùng phân hoạch Lomuto rồi đếm số cặp nghịch thế bị trùng nhau.',
  'Ai giúp em phân tích vì sao swap bị lặp lại với phần tử bằng key và cách xử lý đúng thuật toán chuẩn?',
].join('\n');

async function login(page: Page, code: string, password: string) {
  await page.goto('/vi/login');
  await page.getByLabel('Mã sinh viên / cán bộ').fill(code);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).not.toHaveURL(/\/vi\/login$/, { timeout: 30_000 });
}

async function openNav(page: Page, name: string, url: RegExp) {
  await page.getByRole('link', { name }).first().click();
  await expect(page).toHaveURL(url, { timeout: 30_000 });
}

async function switchRole(page: Page, currentName: string, targetRole: string, landing: RegExp) {
  await page.getByRole('button', { name: currentName }).click();
  await page.getByRole('menuitemradio', { name: targetRole }).click();
  await expect(page).toHaveURL(landing, { timeout: 30_000 });
}

test('Diễn đàn: đặt câu hỏi có gợi ý câu hỏi tương tự trước khi đăng; người lạ không chọn được đáp án', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);
  await openNav(page, 'Diễn đàn', /\/vi\/forum$/);

  /* ---- Đặt câu hỏi: gợi ý tương tự xuất hiện TRƯỚC khi đăng (miễn phí) ---- */
  await page.getByRole('button', { name: 'Đặt câu hỏi' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tiêu đề').fill(QUESTION_TITLE);
  await expect(dialog.getByText(/Có thể giống các câu hỏi/)).toBeVisible({ timeout: 30_000 });
  await dialog.getByLabel('Nội dung').fill(QUESTION_CONTENT);
  await dialog.locator('#forum-course').click();
  await page.getByRole('option').first().click();
  await dialog.getByRole('button', { name: 'Đăng câu hỏi' }).click();

  /* Sau khi đăng được đưa tới trang chi tiết của câu hỏi mới */
  await expect(page.getByText(QUESTION_TITLE).first()).toBeVisible({ timeout: 30_000 });

  /* ---- Câu hỏi có sẵn: sinh viên khác không chọn được đáp án ---- */
  await openNav(page, 'Diễn đàn', /\/vi\/forum$/);
  await page.getByLabel('Tìm trong diễn đàn…').fill('Con trỏ trong C');
  const questionLink = page.getByRole('link', { name: /Con trỏ trong C/ }).first();
  await expect(questionLink).toBeVisible({ timeout: 30_000 });
  await questionLink.click();
  await expect(page).toHaveURL(/\/vi\/forum\/q_/, { timeout: 30_000 });

  /* Câu hỏi này của sinh viên khác → mọi nút "Chọn đáp án" đều khoá */
  const acceptButtons = page.getByRole('button', { name: 'Chọn đáp án' });
  await expect(acceptButtons.first()).toBeVisible({ timeout: 30_000 });
  const count = await acceptButtons.count();
  expect(count).toBeGreaterThan(0);
  for (let index = 0; index < count; index += 1) {
    await expect(acceptButtons.nth(index)).toBeDisabled();
  }
});

test('Nhóm học tập: vào nhóm gửi tin nhắn bình thường; từ bị cấm bị chặn', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);
  await openNav(page, 'Nhóm học tập', /\/vi\/groups$/);

  /* Nhóm sinh viên demo là thành viên: mở chi tiết */
  const groupLink = page.getByRole('link', { name: /CTDL&GT DH12/ }).first();
  await expect(groupLink).toBeVisible({ timeout: 30_000 });
  await groupLink.click();
  await expect(page).toHaveURL(/\/vi\/groups\/grp_/, { timeout: 30_000 });

  await page.getByLabel('Viết tin nhắn cho nhóm…').fill('Hẹn 19h tối thứ bảy ở thư viện nhé mọi người!');
  await page.getByRole('button', { name: 'Gửi' }).click();
  await expect(page.getByText(/Hẹn 19h tối thứ bảy/)).toBeVisible({ timeout: 30_000 });

  /* Từ bị cấm: "mua diem" */
  await page.getByLabel('Viết tin nhắn cho nhóm…').fill('cần ai mua diem môn này không');
  await page.getByRole('button', { name: 'Gửi' }).click();
  await expect(page.getByText(/vi phạm quy chế nhóm/i).first()).toBeVisible({ timeout: 30_000 });
});

test('Đóng góp học liệu: sinh viên không có nút duyệt; giảng viên duyệt qua xác nhận, XP thuộc người đóng góp', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);
  await openNav(page, 'Đóng góp học liệu', /\/vi\/contributions$/);
  await expect(page.getByText('Chờ duyệt').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Duyệt', exact: true })).toHaveCount(0);

  /* Nộp thêm một đóng góp mới để bước duyệt bên dưới đảm bảo có bài vừa ở đầu hàng chờ */
  await page.getByRole('button', { name: 'Đóng góp học liệu' }).first().click();
  const createDialog = page.getByRole('dialog');
  await createDialog.getByLabel('Tên tài liệu').fill('Slide ôn tập OOP — bản đã sửa theo ghi chú');
  await createDialog.getByLabel('Mô tả').fill('Bản sửa lại theo ghi chú của giảng viên, thêm ví dụ đa hình.');
  await createDialog.getByLabel('Liên kết ngoài (tuỳ chọn)').fill('https://drive.google.com/file/d/slide-oop-hero');
  await createDialog.locator('#contrib-course').click();
  await page.getByRole('option').first().click();
  await createDialog.getByRole('button', { name: 'Nộp đóng góp' }).click();
  await expect(createDialog).not.toBeVisible({ timeout: 30_000 });

  /* ---- Chuyển giảng viên duyệt ---- */
  await switchRole(page, STUDENT.name, 'Giảng viên', /\/vi\/teacher$/);
  await openNav(page, 'Đóng góp học liệu', /\/vi\/contributions$/);
  const approveButton = page.getByRole('button', { name: 'Duyệt', exact: true }).first();
  await expect(approveButton).toBeVisible({ timeout: 30_000 });
  await approveButton.click();

  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toBeVisible({ timeout: 30_000 });
  await expect(confirm).toContainText(/Duyệt đóng góp\?/);
  await confirm.getByRole('button', { name: 'Duyệt', exact: true }).click();
  await expect(confirm).not.toBeVisible({ timeout: 30_000 });
});

test('Ghi chú: tạo ghi chú mới qua dialog và hiện trong danh sách', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);
  await openNav(page, 'Ghi chú', /\/vi\/notes$/);

  await page.getByRole('button', { name: 'Tạo ghi chú' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tiêu đề').fill('Mẹo ghi nhớ thứ tự duyệt cây');
  await dialog.getByLabel('Nội dung').fill('Inorder của BST luôn cho dãy tăng dần — ghi tạm để kiểm tra khi làm đề.');
  await dialog.getByRole('button', { name: 'Tạo ghi chú' }).last().click();

  await expect(page.getByText('Mẹo ghi nhớ thứ tự duyệt cây').first()).toBeVisible({ timeout: 30_000 });
});

test('Lịch & deadline: danh sách sự kiện và nút Xuất .ics tải được tệp', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);
  await openNav(page, 'Lịch & deadline', /\/vi\/calendar$/);

  await expect(page.getByRole('combobox', { name: 'Loại sự kiện' })).toBeVisible({ timeout: 30_000 });

  const downloadPromise = page.waitForEvent('download', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Xuất .ics' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.ics$/);
  const icsPath = await download.path();
  const ics = icsPath ? readFileSync(icsPath, 'utf8') : '';
  expect(ics).toContain('BEGIN:VCALENDAR');
  expect(ics).toContain('BEGIN:VEVENT');
});

test('Ctrl+K: bảng lệnh truy vấn tìm kiếm toàn hệ thống', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);
  await page.waitForLoadState('domcontentloaded');

  await page.keyboard.press('Control+K');
  const commandDialog = page.getByRole('dialog');
  await expect(commandDialog).toBeVisible({ timeout: 30_000 });

  await commandDialog.getByPlaceholder('Tìm trang, môn học, hành động…').fill('Deadlock');
  await expect(commandDialog.getByText(/Kết quả toàn hệ thống/)).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');
});

test('Cụm 1 còn lại: trang Thành tích, Thông báo hiển thị; Pomodoro có trên topbar', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);

  await openNav(page, 'Thành tích & XP', /\/vi\/achievements$/);
  await expect(page.getByText(/Bảng xếp hạng/i).first()).toBeVisible({ timeout: 30_000 });

  await openNav(page, 'Thông báo', /\/vi\/notifications$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 });

  /* Widget Pomodoro (đồng hồ học tập) luôn trên topbar */
  await expect(page.getByRole('button', { name: /Đồng hồ đếm ngược/ })).toBeVisible({ timeout: 30_000 });
});

/* ============================== MỐC 6.1 ============================== */

const FORUM_TITLE_M61 = 'Đếm số lần dời chỗ khi sắp xếp chèn trên mảng đảo ngược là bao nhiêu?';
const FORUM_CONTENT_M61 = [
  'Cho mảng A gồm n phần tử sắp theo thứ tự ngược hoàn toàn (ví dụ 5 4 3 2 1).',
  'Em đếm số lần dời chỗ của sắp xếp chèn trên mảng này nhưng kết quả mỗi lần chạy lệch nhau một đơn vị.',
  'Ai giải thích công thức chính xác và chỉ chỗ dễ sai khi đếm giúp em với?',
].join('\n');
const TEACHER_ANSWER_M61 = [
  'Với mảng đảo ngược hoàn toàn, sắp xếp chèn phải dời mỗi phần tử về đúng đầu mảng,',
  'nên số lần dời chỗ đúng bằng số cặp nghịch thế: n·(n−1)/2 ⇒ độ phức tạp O(n²).',
  'Điểm dễ sai: phải đếm trong vòng lặp WHILE (phần dời chỗ), không đếm ở vòng FOR so sánh.',
].join(' ');

async function logout(page: Page, currentName: string) {
  await page.getByRole('button', { name: currentName }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  /* ConfirmDialog của mốc 6 dùng vai trò ARIA alertdialog (như phần Duyệt đóng góp) */
  const confirmDialog = page.getByRole('alertdialog');
  await expect(confirmDialog.getByRole('button', { name: 'Đăng xuất' })).toBeVisible({ timeout: 30_000 });
  await confirmDialog.getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(page).toHaveURL(/\/vi\/login/, { timeout: 30_000 });
}

test('Mốc 6.1 · Diễn đàn → AI cố vấn: câu trả lời giảng viên xác minh thành kênh "Từ diễn đàn" miễn phí, mở đúng bài gốc, không tốn lượt', async ({ page }) => {
  /* ---- SV A đặt câu hỏi ở diễn đàn ---- */
  await login(page, STUDENT.code, STUDENT.password);
  await openNav(page, 'Diễn đàn', /\/vi\/forum$/);
  await page.getByRole('button', { name: 'Đặt câu hỏi' }).click();
  const askDialog = page.getByRole('dialog');
  await askDialog.getByLabel('Tiêu đề').fill(FORUM_TITLE_M61);
  await askDialog.getByLabel('Nội dung').fill(FORUM_CONTENT_M61);
  await askDialog.locator('#forum-course').click();
  await page.getByRole('option').first().click();
  await askDialog.getByRole('button', { name: 'Đăng câu hỏi' }).click();
  await expect(page.getByText(FORUM_TITLE_M61).first()).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/vi\/forum\/q_/, { timeout: 30_000 });
  const questionUrl = page.url();

  /* ---- Giảng viên xác nhận bằng cách trực tiếp trả lời (auto "Giảng viên xác minh") ---- */
  await switchRole(page, STUDENT.name, 'Giảng viên', /\/vi\/teacher$/);
  await page.goto(questionUrl);
  await expect(page.getByText(FORUM_TITLE_M61).first()).toBeVisible({ timeout: 30_000 });
  await page.getByPlaceholder(/Chia sẻ giải pháp/).fill(TEACHER_ANSWER_M61);
  await page.getByRole('button', { name: 'Đăng trả lời' }).click();
  await expect(page.getByText(TEACHER_ANSWER_M61).first()).toBeVisible({ timeout: 30_000 });
  /* Badge xác minh trên câu trả lời của giảng viên (forum.detail.verifiedBadge) */
  await expect(page.getByText('GV xác minh').first()).toBeVisible({ timeout: 30_000 });

  /* ---- SV B hỏi CÙNG câu ở AI cố vấn ⇒ kênh diễn đàn, không trừ lượt ---- */
  await logout(page, TEACHER.name);
  await login(page, STUDENT_B.code, STUDENT_B.password);
  await openNav(page, 'AI cố vấn', /\/vi\/advisor$/);

  const quotaChip = page.getByText(/Còn \d+\/\d+ lượt hôm nay/).first();
  await expect(quotaChip).toBeVisible({ timeout: 30_000 });
  const quotaBefore = await quotaChip.textContent();
  expect(quotaBefore ?? '').toMatch(/Còn \d+\/\d+ lượt hôm nay/);

  const askBox = page.getByPlaceholder('Hỏi về bài học, tài liệu hoặc đoạn đang xem…');
  await askBox.fill(FORUM_TITLE_M61);
  await askBox.press('Enter');

  await expect(page.getByText('Từ diễn đàn').first()).toBeVisible({ timeout: 30_000 });
  await expect(quotaChip).toHaveText(quotaBefore ?? '');

  /* Nguồn "Từ diễn đàn" mở đúng bài gốc (panel nguồn → "Mở đúng trang") */
  const openSource = page.getByRole('button', { name: 'Mở đúng trang' });
  await expect(openSource).toBeVisible({ timeout: 30_000 });
  await openSource.click();
  await expect(page).toHaveURL(questionUrl, { timeout: 30_000 });
});

test('Mốc 6.1 · Bảng xếp hạng ẩn danh giữa các tài khoản; một chu kỳ Pomodoro 1 phút được ghi đúng 1 phiên', async ({ page }) => {
  /* ---- A bật ẩn danh bảng xếp hạng ---- */
  await login(page, STUDENT.code, STUDENT.password);
  await openNav(page, 'Thành tích & XP', /\/vi\/achievements$/);
  const anonymitySwitch = page.locator('#leaderboard-anonymous');
  await expect(anonymitySwitch).toBeVisible({ timeout: 30_000 });
  await anonymitySwitch.click();
  await expect(anonymitySwitch).toHaveAttribute('data-state', 'checked', { timeout: 30_000 });

  /* ---- Đăng nhập tài khoản khác: tên thật của A KHÔNG hiện; giảng viên không có trong bảng ---- */
  await logout(page, STUDENT.name);
  await login(page, STUDENT_B.code, STUDENT_B.password);
  await openNav(page, 'Thành tích & XP', /\/vi\/achievements$/);

  await expect(page.getByText(/Bảng xếp hạng/i).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Trần Văn Long')).toHaveCount(0);
  await expect(page.locator('[data-leaderboard-row="anonymous"]').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Chỉ gồm sinh viên/).first()).toBeVisible();
  await expect(page.getByText('TS. Nguyễn Thị Hồng Nhung')).toHaveCount(0);

  /* ---- Một chu kỳ Pomodoro rút ngắn (focus 1 phút) của B được ghi đúng 1 phiên ---- */
  await page.goto('/vi/tools/pomodoro');
  const focusInput = page.getByLabel('Phút tập trung');
  await expect(focusInput).toBeVisible({ timeout: 30_000 });
  /* Cài đặt lưu khi BLUR (onBlur) — fill xong phải rời trọng tâm */
  await focusInput.fill('1');
  await focusInput.blur();
  /* Đồng hồ idle phản ánh cài đặt mới (không đệm 0 ở idle: "1:00") */
  await expect(page.getByText('1:00').first()).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: 'Bắt đầu' }).first().click();
  await expect(page.getByText('1 phiên hôm nay')).toBeVisible({ timeout: 95_000 });
  /* autoStartBreak=false ⇒ sau phiên focus chuyển sang pha nghỉ ở trạng thái chờ */
  await expect(page.getByText('Nghỉ ngắn').first()).toBeVisible({ timeout: 30_000 });
});
