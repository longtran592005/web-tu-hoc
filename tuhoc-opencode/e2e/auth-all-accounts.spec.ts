import { test, expect } from '@playwright/test';

const SEED_ACCOUNTS = [
  // 13 Sinh viên
  { code: '2300273', role: 'student', name: 'Trần Văn Long (DH12)', landing: /\/vi\/dashboard/ },
  { code: '2400158', role: 'student', name: 'Phạm Thu Hà (DH13)', landing: /\/vi\/dashboard/ },
  { code: '2500342', role: 'student', name: 'Nguyễn Đức Huy (DH14)', landing: /\/vi\/dashboard/ },
  { code: '2300417', role: 'student', name: 'Vũ Thị Mai (DH12)', landing: /\/vi\/dashboard/ },
  { code: '2600091', role: 'student', name: 'Đỗ Minh Quân (DH15)', landing: /\/vi\/dashboard/ },
  { code: '2400523', role: 'student', name: 'Hoàng Thùy Linh (DH13)', landing: /\/vi\/dashboard/ },
  { code: '2300684', role: 'student', name: 'Bùi Anh Tuấn (DH12)', landing: /\/vi\/dashboard/ },
  { code: '2500219', role: 'student', name: 'Ngô Thị Yến (DH14)', landing: /\/vi\/dashboard/ },
  { code: '2400776', role: 'student', name: 'Trịnh Quốc Cường (DH13)', landing: /\/vi\/dashboard/ },
  { code: '2600338', role: 'student', name: 'Lâm Ngọc Trân (DH15)', landing: /\/vi\/dashboard/ },
  { code: '2400611', role: 'student', name: 'Phan Nhật Tân (DH13)', landing: /\/vi\/dashboard/ },
  { code: '2500288', role: 'student', name: 'Đặng Khánh Vy (DH14)', landing: /\/vi\/dashboard/ },
  { code: '2600310', role: 'student', name: 'Lý Gia Bảo (DH15)', landing: /\/vi\/dashboard/ },
  // 4 Giảng viên
  { code: 'GV0219', role: 'teacher', name: 'TS. Nguyễn Thị Hồng Nhung', landing: /\/vi\/teacher/ },
  { code: 'GV0345', role: 'teacher', name: 'ThS. Đặng Văn Kiên', landing: /\/vi\/teacher/ },
  { code: 'GV0410', role: 'teacher', name: 'TS. Phan Thị Bích Ngọc', landing: /\/vi\/teacher/ },
  { code: 'GV0522', role: 'teacher', name: 'ThS. Trương Minh Đức', landing: /\/vi\/teacher/ },
  // 1 Quản trị viên
  { code: 'AD0001', role: 'admin', name: 'Lê Quốc Bảo (Admin)', landing: /\/vi\/admin/ },
];

test.describe('FIX-1 Mục 00: Đăng nhập giao diện thật cho các tài khoản seed', () => {
  test.describe.configure({ mode: 'serial' });

  for (const acc of SEED_ACCOUNTS) {
    test(`Đăng nhập UI thành công: ${acc.code} (${acc.role} - ${acc.name})`, async ({ page }) => {
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          const text = msg.text();
          // Bỏ qua lỗi preload font hoặc icon không ảnh hưởng
          if (!text.includes('favicon') && !text.includes('Download the React DevTools')) {
            consoleErrors.push(text);
          }
        }
      });

      await page.goto('/vi/login');
      await expect(page).toHaveURL(/\/vi\/login/);

      // Điền form UI thật
      await page.locator('input[name="code"]').fill(acc.code);
      await page.locator('input[name="password"]').fill('123456');

      // Click nút submit
      await page.locator('button[type="submit"]').click();

      // Khẳng định vào đúng trang đích của vai trò
      await expect(page).toHaveURL(acc.landing, { timeout: 15_000 });

      // Khẳng định KHÔNG có lỗi console mạng TypeError "Không thể kết nối tới máy chủ"
      const networkErrors = consoleErrors.filter(
        (e) => e.includes('TypeError') || e.includes('Không thể kết nối') || e.includes('Failed to fetch'),
      );
      expect(networkErrors).toHaveLength(0);

      // Đăng xuất sạch sẽ để chuẩn bị cho ca tiếp theo
      await page.evaluate(() => {
        try {
          fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' });
          sessionStorage.clear();
        } catch { }
      });
      await page.context().clearCookies();
    });
  }

  test('Đăng nhập qua 127.0.0.1 vào đúng trang đích', async ({ page }) => {
    const port = process.env.PORT || '3000';
    await page.goto(`http://127.0.0.1:${port}/vi/login`);
    await expect(page).toHaveURL(new RegExp(`127\\.0\\.0\\.1:${port}/vi/login`));

    await page.locator('input[name="code"]').fill('2300273');
    await page.locator('input[name="password"]').fill('123456');
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(new RegExp(`127\\.0\\.0\\.1:${port}/vi/dashboard`), { timeout: 15_000 });
    await page.context().clearCookies();
  });

  test('Mật khẩu sai: hiển thị đúng thông báo lỗi nghiệp vụ, không báo mất mạng', async ({ page }) => {
    await page.goto('/vi/login');
    await page.locator('input[name="code"]').fill('2300273');
    await page.locator('input[name="password"]').fill('sai_mat_khau_123');
    await page.locator('button[type="submit"]').click();

    // Khẳng định xuất hiện thông báo lỗi sai mật khẩu
    const errorAlert = page.locator('text=Mã đăng nhập hoặc mật khẩu không chính xác');
    await expect(errorAlert.first()).toBeVisible({ timeout: 10_000 });

    // Khẳng định TUYỆT ĐỐI KHÔNG xuất hiện thông báo "Không thể kết nối tới máy chủ"
    const networkAlert = page.locator('text=Không thể kết nối tới máy chủ');
    await expect(networkAlert).not.toBeVisible();
  });
});
