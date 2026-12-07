import { expect, test, type Page } from '@playwright/test';

/**
 * E2E Mốc 8c — hành trình đầy đủ của sinh viên, giảng viên → quản trị viên,
 * đăng ký mã sinh viên và nút đặt lại dữ liệu demo.
 *
 * Các bài ở đây dùng dữ liệu mock trong tab. Vì vậy sau khi tạo dữ liệu mới,
 * các bước tiếp theo điều hướng bằng link trong ứng dụng (không `page.goto`)
 * để không làm mất bộ nhớ mock; chỉ bước đặt lại dữ liệu cố tình reload.
 */

const STUDENT = { code: '2300273', password: '123456', name: 'Trần Văn Long' };
const TEACHER = { code: 'GV0219', password: '123456', name: 'TS. Nguyễn Thị Hồng Nhung' };

const C_ACCEPTED = [
  'int tinhTong(int a[], int n) {',
  '    int tong = 0;',
  '    for (int i = 0; i < n; i++) tong += a[i];',
  '    return tong;',
  '}',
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

async function askAdvisor(page: Page, question: string) {
  // Nút "Dừng" chỉ tồn tại khi câu trả lời trước còn đang stream.
  await expect(page.getByRole('button', { name: 'Dừng' })).toBeHidden({ timeout: 60_000 });
  const box = page.getByRole('textbox', { name: /Hỏi về bài học/ }).first();
  await box.fill(question);
  await box.press('Enter');
}

async function setEditorCode(page: Page, code: string) {
  await page.evaluate(async (text) => {
    await navigator.clipboard.writeText(text);
  }, code);
  const lightweight = page.getByTestId('code-fallback-editor');
  // Trang code có thể còn skeleton khi vừa điều hướng; chờ vùng soạn thảo nhẹ
  // xuất hiện rồi mới kích hoạt Monaco.
  await lightweight.waitFor({ state: 'visible', timeout: 60_000 }).catch(() => {});
  if (await lightweight.isVisible().catch(() => false)) {
    await lightweight.click();
    await page.locator('.monaco-editor').first().waitFor({ state: 'visible', timeout: 60_000 });
  }
  await page.locator('.monaco-editor').first().click({ timeout: 15_000 });
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Control+V');
}

/** Bắt lỗi thiếu bản dịch — đây là hồi quy thật của việc tách messages theo tuyến. */
function collectMissingMessages(page: Page) {
  const missing: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('MISSING_MESSAGE')) {
      missing.push(message.text().split('\n')[0] ?? message.text());
    }
  });
  return missing;
}

test('Đăng ký mã sinh viên mới: tự suy ra lớp DH15 và vào dashboard', async ({ page }) => {
  test.setTimeout(120_000);
  const missing = collectMissingMessages(page);

  await page.goto('/vi/register');
  await page.getByLabel('Họ và tên').fill('Nguyễn Minh 8C');
  await page.getByLabel('Mã sinh viên / cán bộ').fill('2600999');
  await page.getByLabel('Email').fill('2600999@alh.edu.vn');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('123456');
  await page.getByLabel('Nhập lại mật khẩu').fill('123456');
  await expect(page.getByText(/DH15-CNTT/).first()).toBeVisible({ timeout: 10_000 });
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Đăng ký' }).click();

  await expect(page).toHaveURL(/\/vi\/dashboard$/, { timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });
  expect(missing).toEqual([]);
});

test('Hành trình sinh viên đầy đủ: YouTube → xem/ghi nhớ → AI → flashcard → code → XP → diễn đàn', async ({ page }) => {
  test.setTimeout(360_000);
  const missing = collectMissingMessages(page);

  await login(page, STUDENT.code, STUDENT.password);
  await expect(page).toHaveURL(/\/vi\/dashboard$/);
  // Hộp thoại chống gian lận có thể xuất hiện khi bài test chờ lâu; luôn xác nhận
  // còn học trước mỗi thao tác để nó không chặn dialog nghiệp vụ.
  await page.addLocatorHandler(page.getByRole('dialog', { name: 'Bạn còn đang học không?' }), async () => {
    await page.getByRole('button', { name: 'Vẫn đang học' }).click();
  });

  /* 1) Thêm link YouTube vào thư viện và mở video vừa thêm */
  await openNav(page, 'Thư viện học liệu', /\/vi\/library$/);
  await expect(page.getByRole('heading', { name: 'Thư viện học liệu' })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Thêm tài liệu' }).first().click();

  const addDialog = page.getByRole('dialog');
  await addDialog.getByRole('tab', { name: 'Link YouTube' }).click();
  await addDialog
    .getByLabel('Dán link video hoặc danh sách phát YouTube...')
    .fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await addDialog.getByRole('button', { name: 'Xem trước' }).click();
  await expect(addDialog.getByText(/Video được chia sẻ vào thư viện cá nhân/)).toBeVisible({ timeout: 20_000 });
  await addDialog.getByRole('button', { name: 'Lưu vào thư viện' }).click();

  const openNow = addDialog.getByRole('link', { name: 'Mở ngay' });
  await expect(openNow).toBeVisible({ timeout: 40_000 });
  await openNow.click();
  await expect(page).toHaveURL(/\/vi\/video\/doc_[^/?]+$/);

  /* 2) Xem video + tạo điểm ghi nhớ tại 132 giây */
  // YouTube dùng facade: lớp phủ giữ chỗ che thanh công cụ cho tới khi bấm phát.
  const facade = page.getByTestId('youtube-facade');
  if (await facade.count()) {
    await facade.click({ force: true, timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(1_000);
  }
  const bookmarkButton = page.getByRole('button', { name: 'Ghi nhớ tại đây' });
  await expect(bookmarkButton).toBeVisible({ timeout: 30_000 });
  // Lớp phủ của trình phát chặn click theo toạ độ; gọi trực tiếp handler của nút.
  await bookmarkButton.evaluate((element) => (element as HTMLElement).click());
  const bookmarkDialog = page.getByRole('dialog', { name: 'Tạo điểm ghi nhớ' });
  await expect(bookmarkDialog).toBeVisible({ timeout: 15_000 });
  await bookmarkDialog.getByLabel('Tiêu đề ngắn').fill('Mốc hành trình 8c');
  await bookmarkDialog.getByLabel('Thời điểm (giây)').fill('132');
  await bookmarkDialog.getByRole('button', { name: 'Tạo điểm ghi nhớ' }).click();
  await expect(bookmarkDialog).toBeHidden({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: /Điểm ghi nhớ “Mốc hành trình 8c”/ })).toBeVisible({
    timeout: 15_000,
  });

  /* 3) AI cố vấn: FAQ miễn phí → tài liệu → lặp lại dùng cache, quota không đổi */
  await openNav(page, 'AI cố vấn', /\/vi\/advisor$/);
  await expect(page.getByRole('heading', { name: 'AI cố vấn học tập' })).toBeVisible({ timeout: 20_000 });

  await askAdvisor(page, 'Vì sao effect trong useEffect chạy hai lần?');
  await expect(page.getByText('Từ FAQ').first()).toBeVisible({ timeout: 40_000 });

  await askAdvisor(page, 'Cây nhị phân tìm kiếm là gì?');
  await expect(page.getByText('Từ tài liệu (model nhỏ)').first()).toBeVisible({ timeout: 40_000 });
  await expect(page.getByRole('button', { name: 'Dừng' })).toBeHidden({ timeout: 60_000 });
  const quotaChip = page.getByText(/Còn \d+\/\d+ lượt hôm nay/).first();
  const quotaAfterDocument = (await quotaChip.textContent()) ?? '';

  await askAdvisor(page, 'Cây nhị phân tìm kiếm là gì?');
  await expect(page.getByText('Từ tài liệu (model nhỏ)').last()).toBeVisible({ timeout: 40_000 });
  await expect(quotaChip).toHaveText(quotaAfterDocument);

  /* 4) Ôn một flashcard tới hạn */
  await openNav(page, 'Flashcard', /\/vi\/flashcards$/);
  await expect(page.getByRole('heading', { name: 'Flashcard & ôn tập', level: 1 })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole('button', { name: /^Ôn thẻ tới hạn/ }).click();
  await expect(page).toHaveURL(/\/vi\/flashcards\/review/, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Lật thẻ để xem câu trả lời' }).click({ timeout: 30_000 });
  await page.getByRole('group', { name: 'Đánh giá mức độ nhớ' }).getByRole('button', { name: /Được/ }).click();
  await page.getByRole('button', { name: 'Kết thúc', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Hoàn thành phiên ôn', level: 1 })).toBeVisible({
    timeout: 30_000,
  });

  /* 5) Giải bài code C, nhận XP/streak */
  await openNav(page, 'Luyện code', /\/vi\/code$/);
  await expect(page.getByRole('heading', { name: 'Luyện code', level: 1 })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('textbox', { name: 'Tìm bài luyện code' }).fill('Tính tổng các phần tử của mảng');
  await expect(page.getByRole('heading', { name: 'Tính tổng các phần tử của mảng', level: 3 })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole('button', { name: 'Làm bài' }).first().click();
  await expect(page).toHaveURL(/\/vi\/code\/cp_c_01$/, { timeout: 30_000 });

  await setEditorCode(page, C_ACCEPTED);
  await page.getByRole('button', { name: 'Nộp bài' }).click();
  const submitDialog = page.getByRole('alertdialog');
  if (await submitDialog.isVisible()) {
    await submitDialog.getByRole('button', { name: 'Nộp bài' }).click();
  }
  await expect(page.getByText(/Đã đạt! Điểm 3\/3|Đã đạt/).first()).toBeVisible({ timeout: 40_000 });

  await openNav(page, 'Thành tích & XP', /\/vi\/achievements$/);
  await expect(page.getByText(/XP/).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/ngày chuỗi/).first()).toBeVisible({ timeout: 20_000 });

  /* 6) Đặt câu hỏi trên diễn đàn */
  await openNav(page, 'Diễn đàn', /\/vi\/forum$/);
  await page.getByRole('button', { name: 'Đặt câu hỏi' }).click();
  const forumDialog = page.getByRole('dialog');
  const title = 'Hành trình 8c: cách kiểm tra độ phức tạp của thuật toán?';
  await forumDialog.getByLabel('Tiêu đề').fill(title);
  await forumDialog.getByLabel('Nội dung').fill(
    'Em muốn hỏi cách xác định độ phức tạp thời gian của một đoạn code C và khi nào nên dùng ký hiệu Big-O.',
  );
  await forumDialog.locator('#forum-course').click();
  await page.getByRole('option').first().click();
  await forumDialog.getByRole('button', { name: 'Đăng câu hỏi' }).click();
  await expect(page).toHaveURL(/\/vi\/forum\/q_/, { timeout: 30_000 });
  await expect(page.getByText(title).first()).toBeVisible({ timeout: 20_000 });

  expect(missing).toEqual([]);
});

test('Giảng viên → quản trị viên: chuyển vai trò, xem tổng quan và quản lý người dùng', async ({ page }) => {
  test.setTimeout(120_000);
  const missing = collectMissingMessages(page);

  await login(page, TEACHER.code, TEACHER.password);
  await expect(page).toHaveURL(/\/vi\/teacher$/);
  await expect(page.getByRole('heading', { name: /Tổng quan lớp học/ })).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: TEACHER.name }).click();
  await page.getByRole('menuitemradio', { name: 'Quản trị viên' }).click();
  await expect(page).toHaveURL(/\/vi\/admin$/, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Tổng quan quản trị' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('simulated-data-badge').first()).toBeVisible();

  await page.goto('/vi/admin/users');
  await expect(page.getByRole('heading', { name: 'Quản lý người dùng' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('2300273').first()).toBeVisible({ timeout: 20_000 });

  expect(missing).toEqual([]);
});

test('Đặt lại dữ liệu demo: xoá cài đặt cục bộ và khôi phục trạng thái ban đầu', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, STUDENT.code, STUDENT.password);
  await openNav(page, 'Cài đặt', /\/vi\/settings$/);
  await page.getByRole('tab', { name: 'Dữ liệu & bản demo' }).click();

  await page.evaluate(() => {
    window.localStorage.setItem('alh:settings', JSON.stringify({ seeded: true }));
    window.localStorage.setItem('alh:learning-state', JSON.stringify({ seeded: true }));
  });

  await page.getByRole('button', { name: 'Đặt lại dữ liệu demo' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible({ timeout: 10_000 });
  await dialog.getByRole('button', { name: 'Đặt lại dữ liệu demo' }).click();
  await expect(page.getByText('Đã đặt lại dữ liệu demo.').first()).toBeVisible({ timeout: 5_000 });

  await expect
    .poll(() => page.evaluate(() => window.localStorage.getItem('alh:settings')), { timeout: 20_000 })
    .toBeNull();
});
