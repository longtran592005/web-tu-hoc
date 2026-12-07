import { expect, test, type Page } from '@playwright/test';

/**
 * Kiểm thử đầu-cuối cho mốc 2:
 *  1. Luồng đầy đủ: đăng nhập bằng mã sinh viên → Thư viện học liệu → thêm link
 *     YouTube (xem trước + tiến trình xử lý AI) → mở video → tạo điểm ghi nhớ →
 *     mở lại từ trang Ghi nhớ đúng giây.
 *  2. Video tự tải lên phát được bằng tệp mẫu nội bộ (không cần mạng), có phụ đề
 *     .vtt và chưa cho đánh dấu hoàn thành khi chưa đủ 80% bao phủ.
 *  3. Giảng viên soạn "Nội dung bài giảng" (thêm khối, xem trước KaTeX/code, lịch
 *     sử phiên bản) và sinh viên chỉ được đọc.
 *  4. Trang Thống kê hiển thị biểu đồ và xuất được CSV.
 *
 * Lưu ý: ở chế độ mock, dữ liệu nằm trong bộ nhớ của tab đang mở. Vì vậy sau khi
 * tạo dữ liệu mới, các bước tiếp theo phải điều hướng trong ứng dụng (bấm link)
 * chứ không tải lại trang bằng `page.goto`.
 */

const STUDENT = { code: '2300273', password: '123456' };
const TEACHER = { code: 'GV0219', password: '123456' };

async function login(page: Page, code: string, password: string) {
  await page.goto('/vi/login');
  await page.getByLabel('Mã sinh viên / cán bộ').fill(code);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  // Chờ phiên đăng nhập được thiết lập xong trước khi điều hướng tiếp, nếu không
  // bộ bảo vệ tuyến sẽ đẩy về trang đăng nhập khi chạy nhiều worker song song.
  await expect(page).not.toHaveURL(/\/vi\/login$/, { timeout: 30_000 });
}

test('thêm link YouTube, mở video, tạo điểm ghi nhớ rồi mở lại đúng giây', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);
  await expect(page).toHaveURL(/\/vi\/dashboard$/);
  // Hộp thoại chống gian lận có thể chen vào khi test chờ lâu.
  await page.addLocatorHandler(page.getByRole('dialog', { name: 'Bạn còn đang học không?' }), async () => {
    await page.getByRole('button', { name: 'Vẫn đang học' }).click();
  });

  // Điều hướng nội bộ để giữ nguyên dữ liệu mock trong phiên
  await page.getByRole('link', { name: 'Thư viện học liệu' }).first().click();
  await expect(page).toHaveURL(/\/vi\/library$/);
  await expect(page.getByRole('heading', { name: 'Thư viện học liệu' })).toBeVisible({ timeout: 20_000 });

  // Thêm tài liệu bằng link YouTube
  await page.getByRole('button', { name: 'Thêm tài liệu' }).first().click();
  const addDialog = page.getByRole('dialog');
  await expect(addDialog.getByText('Thêm tài liệu', { exact: true })).toBeVisible();

  await addDialog.getByRole('tab', { name: 'Link YouTube' }).click();
  await addDialog
    .getByLabel('Dán link video hoặc danh sách phát YouTube...')
    .fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await addDialog.getByRole('button', { name: 'Xem trước' }).click();
  await expect(addDialog.getByText(/Video được chia sẻ vào thư viện cá nhân/)).toBeVisible({ timeout: 20_000 });

  await addDialog.getByRole('button', { name: 'Lưu vào thư viện' }).click();

  // Tiến trình xử lý AI chạy tới trạng thái "Sẵn sàng" rồi mới có nút "Mở ngay"
  const openNow = addDialog.getByRole('link', { name: 'Mở ngay' });
  await expect(openNow).toBeVisible({ timeout: 40_000 });
  await openNow.click();

  await expect(page).toHaveURL(/\/vi\/video\/doc_[^/?]+$/);

  // Facade YouTube phủ lên thanh công cụ cho tới khi bấm phát.
  const facade = page.getByTestId('youtube-facade');
  if (await facade.count()) {
    await facade.click({ force: true, timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(1_000);
  }

  // Tạo điểm ghi nhớ tại giây 132 (ô thời điểm sửa được nên không phụ thuộc
  // việc video YouTube có thực sự phát trong môi trường kiểm thử).
  const bookmarkButton = page.getByRole('button', { name: 'Ghi nhớ tại đây' });
  await expect(bookmarkButton).toBeVisible({ timeout: 30_000 });
  // Lớp phủ trình phát chặn click theo toạ độ; gọi trực tiếp handler.
  await bookmarkButton.evaluate((element) => (element as HTMLElement).click());

  const bookmarkDialog = page.getByRole('dialog', { name: 'Tạo điểm ghi nhớ' });
  await bookmarkDialog.getByLabel('Tiêu đề ngắn').fill('Mốc kiểm thử tự động');
  await bookmarkDialog.getByLabel('Thời điểm (giây)').fill('132');
  await expect(bookmarkDialog.getByText('02:12')).toBeVisible();
  await bookmarkDialog.getByRole('button', { name: 'Tạo điểm ghi nhớ' }).click();

  await expect(bookmarkDialog).toBeHidden({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: /Điểm ghi nhớ “Mốc kiểm thử tự động”/ })).toBeVisible({
    timeout: 15_000,
  });

  // Mở lại từ trang Ghi nhớ
  await page.getByRole('link', { name: 'Ghi nhớ', exact: true }).first().click();
  await expect(page).toHaveURL(/\/vi\/bookmarks$/);

  const timecodeButton = page.getByRole('button', { name: 'Mở video tại 02:12' });
  await expect(timecodeButton).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Mốc kiểm thử tự động')).toBeVisible();

  await timecodeButton.click();
  await expect(page).toHaveURL(/\/vi\/video\/doc_[^/?]+\?t=132$/);

  // Trình phát nạp lại điểm ghi nhớ vừa tạo → chứng minh dữ liệu theo tài khoản
  await expect(page.getByRole('button', { name: /Điểm ghi nhớ “Mốc kiểm thử tự động”/ })).toBeVisible({
    timeout: 30_000,
  });
});

test('video tải lên phát được bằng tệp mẫu nội bộ, có phụ đề và cổng hoàn thành đúng ngưỡng', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);
  await page.goto('/vi/video/doc_my_video_mp4?t=2');

  const bookmarkButton = page.getByRole('button', { name: 'Ghi nhớ tại đây' });
  await expect(bookmarkButton).toBeVisible({ timeout: 30_000 });

  // Tệp video mẫu nằm trong /public/sample nên phát được cả khi không có mạng
  await page.waitForFunction(() => {
    const video = document.querySelector('video');
    return Boolean(video && video.readyState >= 2 && video.duration > 0);
  });

  // Phụ đề .vtt cục bộ được nạp vào trình phát
  await page.waitForFunction(() => {
    const video = document.querySelector('video');
    return Boolean(video && video.textTracks.length > 0);
  });

  // Chưa đủ 80% bao phủ nên chưa thể đánh dấu hoàn thành
  await expect(page.getByRole('button', { name: /Đánh dấu hoàn thành/ })).toBeDisabled();

  // Phát video thật: bộ đếm thời gian học chuyển sang "Đang ghi nhận" và độ bao phủ tăng
  await page.getByRole('button', { name: 'Phát', exact: true }).first().click();
  await expect(page.getByText('Đang ghi nhận').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Đã xem [1-9]\d*% video/)).toBeVisible({ timeout: 30_000 });
});

test('giảng viên soạn nội dung bài giảng với trình soạn thảo khối và lịch sử phiên bản', async ({ page }) => {
  await login(page, TEACHER.code, TEACHER.password);
  await expect(page).toHaveURL(/\/vi\/teacher$/);
  await page.goto('/vi/video/doc_dsa_youtube_linkedlist');

  await expect(page.getByText('Nội dung bài giảng').first()).toBeVisible({ timeout: 30_000 });

  const editButton = page.getByRole('button', { name: 'Sửa nội dung' });
  await expect(editButton).toBeVisible({ timeout: 20_000 });

  // Lịch sử phiên bản: mỗi lần xuất bản một phiên bản, khôi phục được
  await page.getByRole('button', { name: 'Lịch sử phiên bản' }).click();
  const historyDialog = page.getByRole('dialog');
  await expect(historyDialog.getByText(/Phiên bản \d+/).first()).toBeVisible({ timeout: 20_000 });
  await expect(historyDialog.getByRole('button', { name: 'Khôi phục' }).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(historyDialog).toBeHidden();

  // Trình soạn thảo khối
  await editButton.click();
  await expect(page.getByText('Đang sửa nội dung')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xuất bản' })).toBeVisible();
  for (const label of ['Đoạn văn', 'Khối code', 'Hình ảnh', 'Bảng', 'Lưu ý / Cảnh báo']) {
    await expect(page.getByRole('button', { name: label, exact: true }).first()).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Kéo để sắp xếp khối' }).first()).toBeVisible();

  // Xem trước: công thức KaTeX và khối code tô sáng, kèm nút mở trình luyện code
  await page.getByRole('button', { name: 'Xem trước' }).click();
  await expect(page.locator('.katex').first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Mở trong trình luyện code' }).first()).toBeVisible();
});

test('sinh viên chỉ được đọc nội dung bài giảng', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);
  await page.goto('/vi/video/doc_dsa_youtube_linkedlist');

  await expect(page.getByText('Nội dung bài giảng').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Phiên bản \d+/).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Không tốn lượt AI').first()).toBeVisible();

  await expect(page.getByRole('button', { name: 'Sửa nội dung' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Lịch sử phiên bản' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Kéo để sắp xếp khối' })).toHaveCount(0);
});

test('trang thống kê hiển thị biểu đồ và xuất được CSV', async ({ page }) => {
  await login(page, STUDENT.code, STUDENT.password);

  await page.getByRole('link', { name: 'Thống kê học tập' }).first().click();
  await expect(page).toHaveURL(/\/vi\/stats$/);
  await expect(page.getByRole('heading', { name: 'Thống kê học tập' })).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText('Tổng thời gian học')).toBeVisible();
  await expect(page.getByText('Danh sách phiên học')).toBeVisible();
  await expect(page.locator('.recharts-surface').first()).toBeVisible({ timeout: 25_000 });

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất CSV' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^thoi-gian-hoc-.*\.csv$/);
});
