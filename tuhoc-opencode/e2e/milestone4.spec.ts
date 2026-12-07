import { expect, test, type Page } from '@playwright/test';

/**
 * Kiểm thử đầu-cuối cho mốc 4 — Học tập thích ứng và luyện tập.
 *
 * Kịch bản chính (theo đúng danh sách yêu cầu chất lượng của mốc 4):
 *  1. Đăng nhập bằng mã sinh viên → ôn 3 thẻ tới hạn; mỗi nút đánh giá đều hiện
 *     **xem trước khoảng cách ôn** và khoảng ôn đổi theo trạng thái từng thẻ.
 *  2. Kết thúc phiên ⇒ quay lại danh sách thẻ ⇒ **số thẻ tới hạn giảm đúng 3**.
 *  3. Vào thi thử ⇒ nộp bài ⇒ xem lại từng câu (đáp án đúng + giải thích).
 *  4. Làm bài kiểm tra đầu vào ⇒ xem **biểu đồ radar theo chủ đề** ⇒ tạo lộ trình từ kết quả.
 *  5. Mở sơ đồ kiến thức, xem bảng dữ liệu có **khái niệm yếu/lỗ hổng**, xem thứ tự vá lỗ hổng.
 *  6. Tải lại trang (F5) ⇒ lộ trình và tiến độ vẫn còn (lưu theo tài khoản).
 *
 * Ghi chú chế độ mock: dữ liệu nằm trong bộ nhớ của tab và được lưu theo tài khoản
 * trong `localStorage`, nên giữa các bước ưu tiên điều hướng trong ứng dụng; bước
 * cuối cố tình tải lại trang để kiểm chứng dữ liệu được giữ lại.
 */

const STUDENT = { code: '2300273', password: '123456' };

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

test('Ôn flashcard: xem trước khoảng ôn đổi theo thẻ và số thẻ tới hạn giảm sau khi ôn', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, STUDENT.code, STUDENT.password);
  await expect(page).toHaveURL(/\/vi\/dashboard$/);

  await openNav(page, 'Flashcard', /\/vi\/flashcards$/);
  await expect(page.getByRole('heading', { name: 'Flashcard & ôn tập', level: 1 })).toBeVisible({
    timeout: 20_000,
  });

  // Số thẻ tới hạn trước khi ôn (nút "Ôn thẻ tới hạn (N)")
  const dueButton = page.getByRole('button', { name: /^Ôn thẻ tới hạn/ });
  await expect(dueButton).toBeVisible({ timeout: 20_000 });
  const dueBefore = Number(/\((\d+)\)/.exec((await dueButton.innerText()) ?? '')?.[1] ?? '0');
  expect(dueBefore).toBeGreaterThanOrEqual(3);

  await dueButton.click();
  await expect(page).toHaveURL(/\/vi\/flashcards\/review/, { timeout: 30_000 });

  // Ôn 3 thẻ: lật thẻ rồi chấm "Được"; ghi lại nhãn xem trước của 4 nút mỗi thẻ
  const cardPreviews: string[][] = [];
  for (let index = 0; index < 3; index += 1) {
    await page.getByRole('button', { name: 'Lật thẻ để xem câu trả lời' }).click({ timeout: 30_000 });

    const ratingGroup = page.getByRole('group', { name: 'Đánh giá mức độ nhớ' });
    await expect(ratingGroup).toBeVisible({ timeout: 20_000 });

    const labels = await ratingGroup
      .getByRole('button')
      .evaluateAll((elements) => elements.map((element) => element.getAttribute('aria-label') ?? ''));
    expect(labels).toHaveLength(4);
    // Mỗi nhãn đều nêu khoảng ôn kế tiếp: "…, lần tới sau X ngày"
    labels.forEach((label) => expect(label).toMatch(/lần tới sau/));
    cardPreviews.push(labels);

    await ratingGroup.getByRole('button', { name: /Được/ }).click();
  }

  // Xem trước khoảng ôn thay đổi theo trạng thái từng thẻ (thẻ khác nhau ⇒ khoảng ôn khác nhau)
  expect(cardPreviews[0]).not.toEqual(cardPreviews[1]);
  expect(cardPreviews[1]).not.toEqual(cardPreviews[2]);

  // Kết thúc phiên sớm để xem tổng kết, rồi quay lại danh sách bộ thẻ
  await page.getByRole('button', { name: 'Kết thúc', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Hoàn thành phiên ôn', level: 1 })).toBeVisible({
    timeout: 30_000,
  });

  await page.getByRole('button', { name: 'Tất cả bộ thẻ' }).click();
  await expect(page).toHaveURL(/\/vi\/flashcards$/, { timeout: 30_000 });

  // Số thẻ tới hạn giảm đúng bằng số thẻ vừa ôn (3) — dữ liệu thẻ được lưu lại
  const dueAfterButton = page.getByRole('button', { name: /^Ôn thẻ tới hạn/ });
  await expect(dueAfterButton).toBeVisible({ timeout: 20_000 });
  await expect
    .poll(async () => Number(/\((\d+)\)/.exec((await dueAfterButton.innerText()) ?? '')?.[1] ?? '-1'), {
      timeout: 20_000,
    })
    .toBe(dueBefore - 3);
});

test('Trắc nghiệm → kiểm tra đầu vào → lộ trình → sơ đồ kiến thức, dữ liệu còn sau khi tải lại', async ({ page }) => {
  test.setTimeout(180_000);
  await login(page, STUDENT.code, STUDENT.password);
  await expect(page).toHaveURL(/\/vi\/dashboard$/);

  /* ----------------------------- 1) Thi thử ----------------------------- */
  await openNav(page, 'Trắc nghiệm', /\/vi\/quiz$/);
  await expect(page.getByRole('heading', { name: 'Luyện tập & thi thử', level: 1 })).toBeVisible({
    timeout: 20_000,
  });

  await page.getByRole('tab', { name: 'Thi thử' }).click();
  await expect(page.getByText('Đề thi thử theo môn')).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: 'Vào thi' }).first().click();
  await expect(page).toHaveURL(/\/vi\/quiz\/session\//, { timeout: 30_000 });

  // Nộp bài từ bảng câu hỏi (không cần trả lời hết) để đi tới trang kết quả
  await page.getByRole('button', { name: 'Nộp bài' }).first().click({ timeout: 30_000 });
  await page.getByRole('alertdialog').getByRole('button', { name: 'Nộp bài' }).click();

  await expect(page).toHaveURL(/\/vi\/quiz\/result\//, { timeout: 30_000 });
  await expect(page.getByText('Xem lại từng câu')).toBeVisible({ timeout: 20_000 });
  // Biểu đồ radar kết quả có bảng dữ liệu thay thế cho trình đọc màn hình
  await expect(page.getByText('Tỉ lệ đúng theo chủ đề').first()).toBeVisible({ timeout: 20_000 });

  // Mở một câu để xem đáp án đúng và giải thích đã lưu sẵn (không gọi AI)
  await page.getByRole('main').getByRole('button', { expanded: false }).first().click();
  await expect(page.getByText(/Đáp án đúng/).first()).toBeVisible({ timeout: 20_000 });

  /* ------------------------- 2) Kiểm tra đầu vào ------------------------- */
  await openNav(page, 'Kiểm tra đầu vào', /\/vi\/placement$/);
  await expect(page.getByRole('heading', { name: 'Kiểm tra đầu vào', level: 1 })).toBeVisible({
    timeout: 20_000,
  });

  await page.getByRole('button', { name: /^(Bắt đầu|Làm lại|Làm tiếp)$/ }).first().click({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/vi\/placement\/plt_/, { timeout: 30_000 });

  // Trả lời câu hỏi đầu tiên (câu tiếp theo do luật thuần chọn, không gọi AI)
  await page.getByRole('radio').first().click({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Kết thúc và xem kết quả' }).click();

  await expect(page.getByText('Kết quả vừa tính (bằng luật, miễn phí)')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Năng lực theo chủ đề').first()).toBeVisible({ timeout: 20_000 });

  /* --------------------- 3) Tạo lộ trình từ kết quả --------------------- */
  await page.getByRole('button', { name: 'Tạo lộ trình từ kết quả này' }).click({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/vi\/roadmap$/, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Lộ trình học cá nhân hoá', level: 1 })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText(/Đã xong \d+\/\d+ mục/).first()).toBeVisible({ timeout: 20_000 });

  /* ---------------------- 4) Sơ đồ kiến thức & lỗ hổng ---------------------- */
  await openNav(page, 'Sơ đồ kiến thức', /\/vi\/knowledge-graph$/);
  await expect(page.getByRole('heading', { name: 'Sơ đồ kiến thức', level: 1 })).toBeVisible({
    timeout: 20_000,
  });
  // Thẻ "Lỗ hổng kiến thức và thứ tự vá" luôn kèm bảng dữ liệu thay thế cho sơ đồ
  await expect(page.getByText('Lỗ hổng kiến thức và thứ tự vá')).toBeVisible({ timeout: 20_000 });

  await page.getByRole('tab', { name: 'Bảng dữ liệu' }).click();
  // Bảng có ít nhất một khái niệm bị đánh dấu là lỗ hổng (yếu hoặc chưa học)
  await expect(page.getByRole('cell', { name: /lỗ hổng/ }).first()).toBeVisible({ timeout: 20_000 });

  /* ------------------------ 5) Tải lại trang (F5) ------------------------ */
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sơ đồ kiến thức', level: 1 })).toBeVisible({
    timeout: 30_000,
  });

  await openNav(page, 'Lộ trình học tập', /\/vi\/roadmap$/);
  await expect(page.getByText(/Đã xong \d+\/\d+ mục/).first()).toBeVisible({ timeout: 30_000 });
});
