import { test, expect } from '../fixtures/auth.fixture';
import { AUTH_TEST_DATA } from '../utils/test-data';
import { getAdminCredentials } from '../utils/env';

test.describe('Authentication & Session Management', () => {
  test.beforeEach(async ({ loginPage }) => {
    await loginPage.goto();
  });

  test.afterEach(async ({ page }) => {
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    }).catch(() => {});
  });

  test('[TC-AUTH-001] Đăng nhập thành công với tài khoản Admin hợp lệ', async ({ page, loginPage }) => {
    const creds = getAdminCredentials();
    const loginPromise = page.waitForResponse((res) => res.url().includes('/api/login') && res.request().method() === 'POST');
    await loginPage.login(creds.username, creds.password);
    const resp = await loginPromise;
    expect(resp.status()).toBe(200);
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByText(/Xin chào, Nguyễn Phước Admin/i)).toBeVisible();
  });

  test('[TC-AUTH-002] Đăng nhập thất bại khi nhập sai mật khẩu', async ({ page, loginPage }) => {
    const creds = getAdminCredentials();
    const loginPromise = page.waitForResponse((res) => res.url().includes('/api/login') && res.request().method() === 'POST');
    await loginPage.login(creds.username, AUTH_TEST_DATA.invalidPassword);
    const resp = await loginPromise;
    expect(resp.status()).toBe(401);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText(AUTH_TEST_DATA.invalidPasswordErrorText)).toBeVisible();
  });

  test('[TC-AUTH-003] Đăng nhập thất bại khi tài khoản không tồn tại', async ({ page, loginPage }) => {
    const loginPromise = page.waitForResponse((res) => res.url().includes('/api/login') && res.request().method() === 'POST');
    await loginPage.login(AUTH_TEST_DATA.nonExistentUser, AUTH_TEST_DATA.invalidPassword);
    const resp = await loginPromise;
    expect(resp.status()).toBe(401);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText(AUTH_TEST_DATA.invalidPasswordErrorText)).toBeVisible();
  });

  test('[TC-AUTH-004] Validation khi bỏ trống cả Tên đăng nhập và Mật khẩu', async ({ page, loginPage }) => {
    await loginPage.submitButton.click();
    const userInvalid = await loginPage.usernameInput.evaluate((el: HTMLInputElement) => !el.checkValidity());
    expect(userInvalid).toBe(true);
    await expect(page).toHaveURL(/\/login/);
  });

  test('[TC-AUTH-005] Validation khi chỉ nhập Tên đăng nhập và bỏ trống Mật khẩu', async ({ page, loginPage }) => {
    const creds = getAdminCredentials();
    await loginPage.usernameInput.fill(creds.username);
    await loginPage.submitButton.click();
    const pwdInvalid = await loginPage.passwordInput.evaluate((el: HTMLInputElement) => !el.checkValidity());
    expect(pwdInvalid).toBe(true);
    await expect(page).toHaveURL(/\/login/);
  });

  test('[TC-AUTH-006] Bật/tắt hiển thị mật khẩu bằng nút con mắt', async ({ loginPage }) => {
    await loginPage.passwordInput.fill(AUTH_TEST_DATA.sampleSecretText);
    await expect(loginPage.passwordInput).toHaveAttribute('type', 'password');
    await loginPage.passwordToggleButton.click();
    await expect(loginPage.passwordInput).toHaveAttribute('type', 'text');
    await loginPage.passwordToggleButton.click();
    await expect(loginPage.passwordInput).toHaveAttribute('type', 'password');
  });

  test('[TC-AUTH-007] Click "Quên mật khẩu?" phải mở hộp thoại hoặc điều hướng hỗ trợ', async ({ page, loginPage }) => {
    const beforeUrl = page.url();
    await loginPage.forgotPasswordText.click();
    await page.waitForTimeout(500);
    const hasDialog = await page.locator('[role="dialog"], .modal-backdrop').isVisible().catch(() => false);
    const urlChanged = page.url() !== beforeUrl;
    expect(hasDialog || urlChanged, 'Quên mật khẩu? hiện không có phản hồi UI hoặc điều hướng').toBe(true);
  });

  test('[TC-AUTH-008] Xem Hồ sơ cá nhân và Đăng xuất thành công', async ({ page, loginPage, shellPage }) => {
    const creds = getAdminCredentials();
    await loginPage.login(creds.username, creds.password);
    await page.waitForURL((url) => !url.pathname.includes('/login'));

    await shellPage.openUserMenu();
    await page.getByText('Hồ sơ cá nhân').click();
    await expect(page.getByText('HỒ SƠ TÀI KHOẢN')).toBeVisible();
    await expect(page.getByText('INK.AD.NPP-TEST.01').first()).toBeVisible();
    await page.getByRole('button', { name: 'Đóng', exact: true }).click();

    await shellPage.openUserMenu();
    await page.getByText('Đăng xuất').click();
    await expect(page).toHaveURL(/\/login/);
  });

  test('[TC-AUTH-009] Kiểm tra validation Đổi mật khẩu khi mật khẩu mới không khớp (không lưu thay đổi thật)', async ({ page, loginPage, shellPage }) => {
    const creds = getAdminCredentials();
    await loginPage.login(creds.username, creds.password);
    await page.waitForURL((url) => !url.pathname.includes('/login'));

    await shellPage.openUserMenu();
    await page.getByText('Đổi mật khẩu').click();
    const modal = page.locator('.modal-backdrop, [role="dialog"]').first();
    await expect(modal).toBeVisible();

    const pwdInputs = modal.locator('input[type="password"]');
    await pwdInputs.nth(0).fill('wrong_current_pwd');
    await pwdInputs.nth(1).fill('123');
    await pwdInputs.nth(2).fill('456');
    await modal.getByRole('button', { name: /Cập nhật mật khẩu/i }).click();

    // Expect still open (validation error or mismatch) and not navigating away
    await expect(modal).toBeVisible();
    await shellPage.closeModalIfOpen();
  });

  test('[TC-AUTH-010] Truy cập các route nội bộ khi chưa đăng nhập bị redirect về /login', async ({ page }) => {
    for (const route of AUTH_TEST_DATA.protectedRoutes) {
      await page.goto(route, { waitUntil: 'networkidle' });
      await expect(page).toHaveURL(/\/login/);
    }
  });
});

