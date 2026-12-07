import { expect, test, type Page } from '@playwright/test';

/**
 * Kiểm thử đầu-cuối cho mốc 5 — Luyện code, chấm tự động, AI giải thích lỗi và tự luận.
 *
 * Kịch bản chính (theo đúng danh sách yêu cầu chất lượng của mốc 5):
 *  1. **SQL chấm thật (sql.js)**: chạy thử rồi nộp bài với khung mã gốc ⇒ sai; kết quả
 *     từng test hiện rõ trạng thái, **test ẩn chỉ hiện `*`**; sửa truy vấn rồi nộp lại ⇒
 *     "Đã đạt" và lịch sử có **2 lần nộp**.
 *  2. **Gợi ý theo tầng**: mở Gợi ý 1 và Gợi ý 2, mỗi lần đều phải qua **hộp thoại xác nhận**.
 *  3. **C chấm mô phỏng**: cố tình thiếu dấu `;` ⇒ lỗi biên dịch kèm nhãn "Chấm mô phỏng
 *     (demo)"; bấm **AI giải thích lỗi** ⇒ tốn đúng **1 lượt AI**; lặp lại ĐÚNG lỗi cũ ⇒
 *     dùng kho chung **"Giải thích có sẵn"** và số lượt không đổi.
 *  4. **Tự luận**: nộp bài **miễn phí**, tự kiểm tra **miễn phí** (không đổi lượt), phản hồi
 *     AI theo rubric **tốn 1 lượt**; giảng viên chốt điểm rồi sinh viên thấy **điểm chính
 *     thức**; tải lại trang (F5) dữ liệu vẫn còn.
 *  5. **JavaScript chấm thật trong Web Worker**: mã đúng được "Đã đạt"; mã có vòng lặp vô
 *     hạn bị **dừng vì quá thời gian** (UI không treo) và chạy lại bằng mã đúng vẫn đạt.
 *
 * Ghi chú chế độ mock: dữ liệu nằm trong bộ nhớ của tab và được lưu theo tài khoản trong
 * `localStorage` (bài tự luận dùng kho dùng chung giữa sinh viên và giảng viên). Vì vậy
 * các bước đều **điều hướng trong ứng dụng**; chỉ bước cuối cố tình tải lại trang để kiểm
 * chứng dữ liệu được giữ lại. Chuyển vai trò dùng nút chuyển nhanh trong menu người dùng
 * (chỉ có ở chế độ mock) để tránh tải lại trang.
 */

const STUDENT = { code: '2300273', password: '123456', name: 'Trần Văn Long' };
const TEACHER = { code: 'GV0219', password: '123456', name: 'TS. Nguyễn Thị Hồng Nhung' };

/** Bài tự luận đủ dài, đủ từ khoá bắt buộc (OSI, TCP/IP, tầng) và có 2 nguồn tham khảo */
const ESSAY_CONTENT = [
  'Mở bài: mô hình OSI và TCP/IP là hai mô hình tham chiếu quan trọng nhất khi học mạng máy tính.',
  'Thân bài: OSI chia truyền thông thành 7 tầng, mỗi tầng đảm nhận một chức năng riêng: tầng vật lý truyền bit, tầng liên kết dữ liệu đóng gói khung, tầng mạng định tuyến gói tin, tầng giao vận bảo đảm độ tin cậy, rồi tầng phiên, trình bày và ứng dụng. TCP/IP gộp lại thành 4 tầng: truy cập mạng, liên mạng, giao vận và ứng dụng. Hai mô hình ánh xạ tương đối rõ: tầng ứng dụng của TCP/IP tương ứng ba tầng trên của OSI, hai tầng dưới thì gần như trùng nhau. Trong thực tế TCP/IP được dùng phổ biến hơn vì ra đời cùng Internet, đơn giản hơn, ít tầng hơn nên triển khai nhanh, và mọi hệ điều hành hiện đại đều hỗ trợ sẵn.',
  'Kết luận: hiểu cả hai mô hình giúp nắm được luồng dữ liệu và chọn đúng tầng khi xử lý sự cố mạng.',
  'Tài liệu tham khảo: [1] Tanenbaum, Computer Networks, 2021. [2] Giáo trình Mạng máy tính, 2023.',
].join('\n\n');

async function login(page: Page, code: string, password: string) {
  await page.goto('/vi/login');
  await page.getByLabel('Mã sinh viên / cán bộ').fill(code);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).not.toHaveURL(/\/vi\/login$/, { timeout: 30_000 });
}

/** Mở một mục ở thanh điều hướng bên trái bằng điều hướng trong ứng dụng. */
async function openNav(page: Page, name: string, url: RegExp) {
  await page.getByRole('link', { name }).first().click();
  await expect(page).toHaveURL(url, { timeout: 30_000 });
}

/** Chuyển nhanh vai trò bằng menu người dùng (chỉ ở chế độ mock). */
async function switchRole(page: Page, currentName: string, targetRole: string, landing: RegExp) {
  await page.getByRole('button', { name: currentName }).click();
  await page.getByRole('menuitemradio', { name: targetRole }).click();
  await expect(page).toHaveURL(landing, { timeout: 30_000 });
}

/** Khu vực nội dung chính — dùng để loại trừ toast (sonner hiển thị ngoài `#main-content`) */
function content(page: Page) {
  return page.locator('#main-content');
}

/** Số lượt AI còn lại trên chip topbar */
async function quotaText(page: Page): Promise<string> {
  const chip = page.getByRole('button', { name: /^Còn \d+\/\d+ lượt$/ });
  await expect(chip).toBeVisible({ timeout: 30_000 });
  return (await chip.innerText()).trim();
}

/** Chờ tới khi chip quota hiển thị giá trị KHÁC `previous` (đã trừ lượt và làm mới xong) */
async function waitQuotaChange(page: Page, previous: string): Promise<string> {
  await expect.poll(() => quotaText(page), { timeout: 30_000 }).not.toBe(previous);
  return quotaText(page);
}

/**
 * Thay toàn bộ nội dung Monaco bằng cách **DÁN** (clipboard) từ nội dung cho trước.
 *
 * Vì sao không dùng `keyboard.insertText`: Monaco vẫn áp dụng tự đóng ngoặc và tự thụt
 * lề cho văn bản nhiều dòng, nên mã C/JS nhiều dấu `{}` bị sinh thêm dấu đóng và hỏng
 * cú pháp. Dán thì Monaco chèn **nguyên văn**.
 */
async function setEditorCode(page: Page, code: string) {
  await page.evaluate(async (text) => {
    await navigator.clipboard.writeText(text);
  }, code);
  // Mốc 8c: Monaco chỉ tải sau khi người dùng chạm vào vùng soạn thảo nhẹ.
  const lightweight = page.getByTestId('code-fallback-editor');
  if (await lightweight.count()) {
    await lightweight.click();
    await page.locator('.monaco-editor').first().waitFor({ state: 'visible', timeout: 60_000 });
  }
  await page.locator('.monaco-editor').first().click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Control+V');
}

test('SQL chấm thật: nộp sai → sửa → đã đạt; test ẩn chỉ hiện *; gợi ý mở theo tầng', async ({ page }) => {
  test.setTimeout(240_000);
  await login(page, STUDENT.code, STUDENT.password);
  await expect(page).toHaveURL(/\/vi\/dashboard$/);

  /* --------------------------- 1) Tìm bài SQL --------------------------- */
  await openNav(page, 'Luyện code', /\/vi\/code$/);
  await expect(page.getByRole('heading', { name: 'Luyện code', level: 1 })).toBeVisible({ timeout: 30_000 });

  await page.getByRole('textbox', { name: 'Tìm bài luyện code' }).fill('Lọc sinh viên theo lớp');
  await expect(page.getByRole('heading', { name: 'Lọc sinh viên theo lớp', level: 3 })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/^1 bài$/)).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: 'Làm bài' }).first().evaluate((element) => (element as HTMLElement).click());
  await expect(page).toHaveURL(/\/vi\/code\/cp_sql_01$/, { timeout: 30_000 });

  // Nhãn nói rõ cách chấm: SQL chạy thật bằng SQLite
  await expect(page.getByText('Chạy thật (SQLite)').first()).toBeVisible({ timeout: 30_000 });

  /* ------------------- 2) Chạy thử và nộp bài (sai) ------------------- */
  await page.getByRole('button', { name: 'Chạy thử' }).click();
  await expect(page.getByText('Kết quả chạy thử')).toBeVisible({ timeout: 30_000 });
  // Huy hiệu trạng thái khớp CHÍNH XÁC (khung AI giải thích lỗi cũng có cụm
  // "sai kết quả" trong câu mô tả nên không được dùng khớp một phần). Phạm vi là
  // khu vực nội dung vì toast thông báo lỗi có cùng nội dung.
  await expect(content(page).getByText('Sai kết quả', { exact: true })).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: 'Nộp bài' }).click();
  await expect(page.getByText('Kết quả chấm bài')).toBeVisible({ timeout: 30_000 });
  await expect(content(page).getByText('Sai kết quả', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(content(page).getByText('Điểm 0/2', { exact: true })).toBeVisible({ timeout: 30_000 });

  /* Bảng kết quả từng test: khung đề bài (cột trái) cũng dựng bảng "Test công khai"
     với CÙNG nhãn nên phải chọn bảng nằm sau trong DOM (bảng của khung kết quả). */
  const resultTable = page.getByRole('table', { name: 'Kết quả từng test' }).last();
  await expect(resultTable).toBeVisible({ timeout: 30_000 });
  // Khung mã gốc `SELECT *` trả về cả lớp khác ⇒ cả 2 test đều "Sai"
  await expect(resultTable.getByText('Sai', { exact: true })).toHaveCount(2, { timeout: 30_000 });

  // Test công khai: mở chi tiết thấy đầy đủ dữ liệu vào / mong đợi / thực tế
  await resultTable.getByRole('button', { name: 'Xem chi tiết test 1' }).click();
  await expect(page.getByText('3 | Cuong | DH13-CNTT').first()).toBeVisible({ timeout: 30_000 });

  // Test ẩn: KHÔNG lộ dữ liệu vào/mong đợi — chỉ hiện dấu *
  await expect(resultTable.getByText('*', { exact: true })).toHaveCount(2);
  await resultTable.getByRole('button', { name: 'Xem chi tiết test 2' }).click();
  await expect(page.getByText(/dữ liệu được giữ ở phía máy chủ/)).toBeVisible({ timeout: 30_000 });

  /* ------------------------ 3) Sửa và nộp lại ------------------------ */
  // Chờ hết thời gian chờ nộp bài (10 giây) — trong lúc chờ nút đổi thành "Chờ 10s"
  const submitButton = page.getByRole('button', { name: 'Nộp bài' });
  await expect(submitButton).toBeEnabled({ timeout: 40_000 });

  await setEditorCode(page, "SELECT id, name, class_code FROM students WHERE class_code = 'DH13-CNTT' ORDER BY id;");
  await submitButton.click();

  await expect(page.getByText(/Đã đạt! Điểm 2\/2/)).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText('Điểm 2/2', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Đã đạt', { exact: true }).first()).toBeVisible({ timeout: 30_000 });

  // Lịch sử có đủ 2 lần nộp và so sánh được hai lần nộp
  await page.getByRole('tab', { name: 'Bài nộp' }).click();
  await expect(page.getByText('2 lần nộp')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Lần 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Lần 2', { exact: true })).toBeVisible();

  /* ------------------- 4) Gợi ý theo tầng (xác nhận) ------------------- */
  await page.getByRole('tab', { name: 'Gợi ý' }).click();
  await page.getByRole('button', { name: 'Mở gợi ý 1' }).click();
  await expect(page.getByRole('alertdialog').getByText('Mở gợi ý 1?')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('alertdialog').getByRole('button', { name: 'Đồng ý mở' }).click();
  await expect(page.getByText('Đã mở', { exact: true })).toHaveCount(1, { timeout: 30_000 });

  await page.getByRole('button', { name: 'Mở gợi ý 2' }).click();
  await expect(page.getByRole('alertdialog').getByText('Mở gợi ý 2?')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('alertdialog').getByRole('button', { name: 'Đồng ý mở' }).click();
  await expect(page.getByText('Đã mở', { exact: true })).toHaveCount(2, { timeout: 30_000 });

  // Đã mở Gợi ý 2 và đã nộp đủ 2 lần ⇒ đủ điều kiện xem lời giải
  await expect(page.getByText('Đã mở 2 gợi ý')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Xem lời giải' })).toBeEnabled({ timeout: 30_000 });
});

test('Chấm mô phỏng: lỗi biên dịch; AI giải thích lỗi tốn 1 lượt, lặp lại lỗi cũ dùng miễn phí', async ({ page }) => {
  test.setTimeout(240_000);
  await login(page, STUDENT.code, STUDENT.password);
  await openNav(page, 'Luyện code', /\/vi\/code$/);

  await page.getByRole('textbox', { name: 'Tìm bài luyện code' }).fill('Tính tổng các phần tử của mảng');
  await expect(page.getByRole('heading', { name: 'Tính tổng các phần tử của mảng', level: 3 })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole('button', { name: 'Làm bài' }).first().click();
  await expect(page).toHaveURL(/\/vi\/code\/cp_c_01$/, { timeout: 30_000 });

  // C/C++ được chấm MÔ PHỎNG trong bản demo — giao diện phải nói rõ
  await expect(page.getByText('Chấm mô phỏng (demo)').first()).toBeVisible({ timeout: 30_000 });

  const quotaBefore = await quotaText(page);

  /* -------------------- 1) Lỗi biên dịch (mô phỏng) -------------------- */
  await setEditorCode(page, 'int x = 1\n');
  await page.getByRole('button', { name: 'Chạy thử' }).click();
  await expect(page.getByText('Lỗi biên dịch').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/thiếu dấu/).first()).toBeVisible({ timeout: 30_000 });

  /* --------------------- 2) AI giải thích lỗi (1 lượt) --------------------- */
  await page.getByRole('button', { name: 'AI giải thích lỗi' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByText('Dữ liệu sẽ gửi cho AI')).toBeVisible({ timeout: 30_000 });
  await expect(dialog.getByText('Hành động này tốn 1 lượt AI.')).toBeVisible();
  // Xem trước nêu rõ ngữ cảnh gửi đi (ngôn ngữ + tên bài), không gửi đề bài đầy đủ
  await expect(dialog.getByText('Tính tổng các phần tử của mảng').first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Gửi và giải thích' }).click();

  await expect(page.getByText('Vừa dùng 1 lượt AI')).toBeVisible({ timeout: 40_000 });
  // Chip quota phải giảm sau khi trừ lượt (chờ tới khi giao diện làm mới xong)
  const quotaAfterFirst = await waitQuotaChange(page, quotaBefore);

  /* ------------- 3) Lặp lại ĐÚNG lỗi cũ: dùng lại miễn phí ------------- */
  await page.getByRole('button', { name: 'AI giải thích lỗi' }).click();
  await dialog.getByRole('button', { name: 'Gửi và giải thích' }).click();
  await expect(page.getByText('Giải thích có sẵn')).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText(/dùng lại miễn phí/)).toBeVisible({ timeout: 30_000 });
  // Dùng lại kho chung nên KHÔNG trừ thêm lượt AI
  expect(await quotaText(page)).toBe(quotaAfterFirst);
});

test('Tự luận: tự kiểm tra miễn phí, phản hồi AI tốn lượt, giảng viên chốt điểm và dữ liệu còn sau F5', async ({ page }) => {
  test.setTimeout(360_000);
  await login(page, STUDENT.code, STUDENT.password);
  await expect(page).toHaveURL(/\/vi\/dashboard$/);

  const quotaBefore = await quotaText(page);

  /* --------------------------- 1) Mở đề tự luận --------------------------- */
  await openNav(page, 'Tự luận', /\/vi\/essays$/);
  await expect(page.getByRole('heading', { name: 'Bài tự luận', level: 1 })).toBeVisible({ timeout: 30_000 });

  const essayCard = page.getByRole('listitem').filter({ hasText: 'OSI' }).first();
  await essayCard.getByRole('button', { name: 'Bắt đầu viết' }).click();
  await expect(page).toHaveURL(/\/vi\/essays\/ess_net_01$/, { timeout: 30_000 });

  /* --------------- 2) Soạn bài, tự kiểm tra miễn phí --------------- */
  await page.getByLabel('Nội dung bài viết (Markdown)').fill(ESSAY_CONTENT);
  await expect(page.getByText(/\d+ từ \(yêu cầu/)).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: 'Tự kiểm tra miễn phí' }).click();
  await expect(page.getByText('Miễn phí — không tốn lượt AI')).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText(/KHÔNG phải điểm chính thức/)).toBeVisible();
  // Tự kiểm tra là luật thuần: KHÔNG trừ lượt AI
  expect(await quotaText(page)).toBe(quotaBefore);

  /* ------------------------- 3) Nộp bài (miễn phí) ------------------------- */
  await page.getByRole('button', { name: 'Nộp bài' }).click();
  const submitDialog = page.getByRole('alertdialog');
  await expect(submitDialog.getByText('Nộp bài lần thứ 1?')).toBeVisible({ timeout: 30_000 });
  await submitDialog.getByRole('button', { name: 'Nộp bài' }).click();
  await expect(page.getByText(/Đã nộp phiên bản 1/)).toBeVisible({ timeout: 40_000 });
  expect(await quotaText(page)).toBe(quotaBefore);

  /* -------------- 4) Phản hồi AI theo rubric (tốn 1 lượt) -------------- */
  await page.getByRole('button', { name: 'Nhận phản hồi AI' }).click();
  const aiDialog = page.getByRole('alertdialog');
  await expect(aiDialog.getByText('Nhận phản hồi AI theo rubric?')).toBeVisible({ timeout: 30_000 });
  await expect(aiDialog.getByText(/Điểm tham khảo do AI/)).toBeVisible();
  await aiDialog.getByRole('button', { name: 'Nhận phản hồi' }).click();

  await expect(content(page).getByText('AI đã nhận xét', { exact: true }).first()).toBeVisible({ timeout: 40_000 });
  const quotaAfterAi = await waitQuotaChange(page, quotaBefore);

  /* ---------------- 5) Giảng viên chấm và chốt điểm ---------------- */
  await switchRole(page, STUDENT.name, 'Giảng viên', /\/vi\/teacher$/);

  await openNav(page, 'Tự luận', /\/vi\/essays$/);
  await page.getByRole('button', { name: 'Hàng đợi chấm bài' }).click();
  await expect(page).toHaveURL(/\/vi\/essays\/review$/, { timeout: 30_000 });

  const studentRow = page.getByRole('row').filter({ hasText: STUDENT.name }).first();
  await expect(studentRow).toBeVisible({ timeout: 30_000 });
  await studentRow.getByRole('button', { name: 'Chấm bài' }).click();

  const gradeDialog = page.getByRole('dialog');
  await expect(gradeDialog.getByText(/Chấm bài của/)).toBeVisible({ timeout: 40_000 });
  // Giảng viên thấy bài làm và phản hồi AI cạnh nhau, sửa được từng tiêu chí
  await expect(gradeDialog.getByText('Chỉnh điểm theo từng tiêu chí')).toBeVisible();
  const firstCriterion = gradeDialog.getByRole('spinbutton').first();
  const maxPoints = Number(/tối đa ([\d.]+)\)/.exec((await firstCriterion.getAttribute('aria-label')) ?? '')?.[1] ?? '3');
  await firstCriterion.fill(String(maxPoints));
  await gradeDialog.getByLabel('Nhận xét chung').fill('Bài trình bày rõ, cần thêm ví dụ về ánh xạ tầng.');
  await gradeDialog.getByRole('button', { name: 'Chốt điểm' }).click();
  await expect(page.getByText('Đã chốt điểm chính thức.')).toBeVisible({ timeout: 40_000 });

  /* ------------- 6) Sinh viên thấy điểm chính thức, F5 vẫn còn ------------- */
  await switchRole(page, TEACHER.name, 'Sinh viên', /\/vi\/dashboard$/);

  await openNav(page, 'Tự luận', /\/vi\/essays$/);
  // Đổi vai trò phải xoá bộ nhớ đệm truy vấn nên danh sách hiện NGAY trạng thái vừa chốt
  await expect(content(page).getByText('Đã chấm', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
  await page
    .getByRole('listitem')
    .filter({ hasText: 'OSI' })
    .first()
    .getByRole('button', { name: 'Mở bài' })
    .click();
  await expect(page).toHaveURL(/ess_net_01$/, { timeout: 30_000 });

  // Điểm chính thức do giảng viên chốt (khác điểm tham khảo của AI) hiện cho sinh viên
  await expect(page.getByText('Điểm chính thức', { exact: true })).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText('Bài trình bày rõ, cần thêm ví dụ về ánh xạ tầng.').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Điểm chốt', { exact: true })).toBeVisible();
  await expect(page.getByText(/Giảng viên đã chỉnh điểm|AI đề xuất/).first()).toBeVisible();

  // F5: điểm chính thức và số lượt AI vẫn còn (dữ liệu lưu bền theo tài khoản)
  await page.reload();
  await expect(page.getByText('Điểm chính thức', { exact: true })).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText('Bài trình bày rõ, cần thêm ví dụ về ánh xạ tầng.').first()).toBeVisible({ timeout: 40_000 });
  expect(await quotaText(page)).toBe(quotaAfterAi);
});

test('JavaScript chấm THẬT trong Web Worker: mã đúng được đạt, vòng lặp vô hạn bị dừng', async ({ page }) => {
  test.setTimeout(240_000);
  await login(page, STUDENT.code, STUDENT.password);
  await openNav(page, 'Luyện code', /\/vi\/code$/);

  await page.getByRole('textbox', { name: 'Tìm bài luyện code' }).fill('Tính tổng các số trong mảng');
  await expect(page.getByRole('heading', { name: 'Tính tổng các số trong mảng (JavaScript)', level: 3 })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole('button', { name: 'Làm bài' }).first().click();
  await expect(page).toHaveURL(/\/vi\/code\/cp_js_01$/, { timeout: 30_000 });

  // JavaScript được chấm THẬT ngay trên trình duyệt (Web Worker), không mô phỏng
  await expect(page.getByText('Chạy thật (Worker)').first()).toBeVisible({ timeout: 30_000 });

  /* ---------- 1) Mã đúng ⇒ đạt cả 3 test (2 công khai + 1 ẩn) ---------- */
  await setEditorCode(
    page,
    'function solve(input) {\n  const nums = input.trim().split(/\\s+/).map(Number);\n  return nums.reduce((a, b) => a + b, 0);\n}',
  );
  await page.getByRole('button', { name: 'Nộp bài' }).click();
  await expect(page.getByText(/Đã đạt! Điểm 3\/3/)).toBeVisible({ timeout: 60_000 });

  /* --- 2) Vòng lặp vô hạn: worker bị DỪNG, giao diện không bị treo --- */
  await setEditorCode(page, 'function solve(input) {\n  while (true) {\n    // vòng lặp vô hạn: worker phải bị dừng vì quá thời gian\n  }\n}');
  await page.getByRole('button', { name: 'Chạy thử' }).click();
  await expect(content(page).getByText('Kết quả chạy thử')).toBeVisible({ timeout: 30_000 });
  // Hết thời gian chờ (worker bị `terminate()`) chứ KHÔNG treo trang
  await expect(content(page).getByText('Quá thời gian', { exact: true }).first()).toBeVisible({ timeout: 60_000 });

  /* ------- 3) Giao diện vẫn dùng được: chạy lại mã đúng ⇒ đạt ------- */
  await setEditorCode(page, 'function solve(input) {\n  return input.split(/\\s+/).reduce((a, b) => a + Number(b), 0);\n}');
  await page.getByRole('button', { name: 'Chạy thử' }).click();
  await expect(content(page).getByText('Đã đạt', { exact: true }).first()).toBeVisible({ timeout: 60_000 });
  await expect(content(page).getByText('2/2 test đạt').first()).toBeVisible({ timeout: 30_000 });
});
