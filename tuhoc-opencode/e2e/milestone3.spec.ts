import { expect, test, type Page } from '@playwright/test';

/**
 * Kiểm thử đầu-cuối cho mốc 3 — AI cố vấn học tập.
 *
 * Kịch bản chính (theo đúng danh sách yêu cầu chất lượng của mốc 3):
 *  1. Đăng nhập bằng mã sinh viên → mở `/advisor`.
 *  2. Hỏi câu đã có trong FAQ ⇒ miễn phí, có nhãn nguồn `Từ FAQ`, quota không đổi.
 *  3. Hỏi câu dựa trên tài liệu ⇒ tốn 1 lượt, có thẻ/chip trích dẫn.
 *  4. Bấm chip trích dẫn video ⇒ mở đúng giây (`?t=2400`).
 *  5. Hỏi câu ngoài phạm vi học liệu ⇒ "Không tìm thấy trong tài liệu" + 3 lựa chọn.
 *  6. Tải lại trang ⇒ hội thoại và quota vẫn còn (lưu theo tài khoản).
 *
 * Lưu ý chế độ mock: dữ liệu nằm trong bộ nhớ của tab, vì vậy giữa các bước phải
 * điều hướng trong ứng dụng (bấm link) trừ bước cuối cố tình tải lại trang.
 */

const STUDENT = { code: '2300273', password: '123456' };

async function login(page: Page, code: string, password: string) {
  await page.goto('/vi/login');
  await page.getByLabel('Mã sinh viên / cán bộ').fill(code);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).not.toHaveURL(/\/vi\/login$/, { timeout: 30_000 });
}

/** Gửi một câu hỏi và chờ câu trả lời trước kết thúc (nút "Dừng" biến mất) */
async function ask(page: Page, question: string) {
  await expect(page.getByRole('button', { name: 'Dừng', exact: true })).toHaveCount(0);
  const box = page.getByRole('textbox', { name: /Hỏi về bài học/ }).first();
  // `fill` tự đưa con trỏ vào ô nhập nên không bị lớp phủ tuyệt đối chặn như `click`.
  await box.fill(question);
  await box.press('Enter');
}

test('AI cố vấn: FAQ miễn phí, trích dẫn tài liệu tốn 1 lượt, mở nguồn video đúng giây và nhớ hội thoại', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);
  await expect(page).toHaveURL(/\/vi\/dashboard$/);

  // Điều hướng trong ứng dụng để giữ nguyên dữ liệu mock của phiên
  await page.getByRole('link', { name: 'AI cố vấn' }).first().click();
  await expect(page).toHaveURL(/\/vi\/advisor$/, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'AI cố vấn học tập' })).toBeVisible({ timeout: 20_000 });

  // Quota ban đầu của tài khoản sinh viên demo: 18/30
  await expect(page.getByText('Còn 18/30 lượt hôm nay').first()).toBeVisible({ timeout: 20_000 });

  // 1) Câu hỏi đã có trong kho FAQ ⇒ trả lời miễn phí, không trừ lượt
  await ask(page, 'Vì sao effect trong useEffect chạy hai lần?');
  await expect(page.getByText('Từ FAQ').first()).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText('Còn 18/30 lượt hôm nay').first()).toBeVisible();

  // 2) Câu hỏi dựa trên học liệu ⇒ tốn đúng 1 lượt và luôn kèm trích dẫn
  await ask(page, 'Cây nhị phân tìm kiếm là gì?');
  await expect(page.getByText('Từ tài liệu (model nhỏ)').first()).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText('Còn 17/30 lượt hôm nay').first()).toBeVisible();
  await expect(page.locator('[data-cite-index="1"]').first()).toBeVisible();

  // 3) Câu hỏi về video ⇒ trích dẫn video kèm mốc thời gian, bấm vào mở đúng giây
  await ask(page, 'Giải phóng bộ nhớ khi xoá node trong danh sách liên kết');
  await expect(page.getByText('Còn 16/30 lượt hôm nay').first()).toBeVisible({ timeout: 40_000 });

  // Đợi tin nhắn AI thứ 3 render xong: có "Video tại HH:MM" (xác nhận đây là câu về video)
  // Dùng data-message-id cuối để cô lập chip [1] của đúng tin nhắn, tránh nhầm với chip [1] của câu BST.
  const lastAiMessage = page.locator('[data-origin]').last();
  await expect(lastAiMessage.getByText(/Video tại \d{2}:\d{2}/)).toBeVisible({ timeout: 30_000 });
  await expect(lastAiMessage.locator('[data-cite-index="1"]').first()).toBeVisible({ timeout: 10_000 });

  await lastAiMessage.locator('[data-cite-index="1"]').first().click();
  await expect(page).toHaveURL(/\/vi\/video\/doc_dsa_youtube_linkedlist\?t=2400$/, { timeout: 30_000 });

  // Quay lại trang AI cố vấn để kiểm tra trường hợp thiếu ngữ cảnh
  await page.getByRole('link', { name: 'AI cố vấn' }).first().click();
  await expect(page).toHaveURL(/\/vi\/advisor$/, { timeout: 30_000 });

  // 4) Câu hỏi ngoài phạm vi tài liệu ⇒ từ chối lịch sự + 3 lựa chọn (mục 6)
  await ask(page, 'Thời tiết Hà Nội hôm nay thế nào?');
  await expect(page.getByText('Mình không tìm thấy nội dung này trong tài liệu').first()).toBeVisible({
    timeout: 40_000,
  });
  await expect(page.getByRole('button', { name: 'Gửi câu hỏi cho giảng viên' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đăng lên diễn đàn' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Cho phép AI trả lời kiến thức chung/ })).toBeVisible();
  await expect(page.getByText('Còn 16/30 lượt hôm nay').first()).toBeVisible();

  // 5) Tải lại trang: hội thoại + quota được lưu theo tài khoản (localStorage ở chế độ mock)
  await page.reload();
  await expect(page.getByRole('heading', { name: 'AI cố vấn học tập' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Thời tiết Hà Nội hôm nay thế nào?').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Còn 16/30 lượt hôm nay').first()).toBeVisible({ timeout: 20_000 });
});

test('panel Hỏi AI trong trình xem video dùng đúng ngữ cảnh tài liệu và điền sẵn câu hỏi từ phụ đề', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);
  await page.goto('/vi/video/doc_dsa_youtube_linkedlist?t=600');

  // Mở tab phụ đề rồi dùng nút "Hỏi AI về đoạn này" trên một dòng phụ đề
  await page.getByRole('tab').nth(1).click();
  const askLine = page.getByRole('button', { name: 'Hỏi AI về đoạn này' }).first();
  await expect(askLine).toBeVisible({ timeout: 20_000 });
  await askLine.click();

  // Hệ thống tự chuyển sang tab "Hỏi AI" và điền sẵn câu hỏi kèm mốc thời gian
  await expect(page.getByRole('textbox', { name: /Hỏi về bài học/ }).first()).toHaveValue(
    /^Giải thích đoạn ở phút \d{2}:\d{2} giúp mình$/,
  );

  // Hỏi trong phạm vi "chỉ tài liệu này": câu trả lời bám đúng video và có trích dẫn
  await ask(page, 'Giải phóng bộ nhớ khi xoá node trong danh sách liên kết');
  await expect(page.getByText('Từ tài liệu (model nhỏ)').first()).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText(/Video tại \d{2}:\d{2}/).first()).toBeVisible({ timeout: 20_000 });
});
