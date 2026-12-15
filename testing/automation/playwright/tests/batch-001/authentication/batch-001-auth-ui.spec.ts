import { test, expect, Page } from '@playwright/test';
import { getApiBaseUrl, getRoleAccounts, screenshotPath } from './helpers/auth-env';

const EXPECTED_API_HOST = new URL(getApiBaseUrl()).host;

async function fillAndSubmitLogin(page: Page, username: string, password: string) {
  await page.getByPlaceholder('Ví dụ: admin hoặc user@npp.com').fill(username);
  await page.getByPlaceholder('Nhập mật khẩu của bạn').fill(password);
  await page.getByRole('button', { name: /Đăng nhập vào hệ thống|Đang xác thực/i }).click();
}

async function clearClientState(page: Page) {
  await page
    .evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    })
    .catch(() => { });
}

test.describe('BATCH-001 | Authentication UI, Session, Validation, UI/UX & Error Handling', () => {
  test.afterEach(async ({ page }) => {
    await clearClientState(page);
  });

  test('[TC-AUTH-B1-001] Đăng nhập Admin hợp lệ qua UI và xác minh gọi đúng Backend Staging', async ({ page }) => {
    const admin = getRoleAccounts().ADMIN;
    await page.goto('/login', { waitUntil: 'networkidle' });

    const loginResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/login') && res.request().method() === 'POST',
    );
    await fillAndSubmitLogin(page, admin.username, admin.password);
    const loginRes = await loginResPromise;

    expect(new URL(loginRes.url()).host).toBe(EXPECTED_API_HOST);
    expect(loginRes.status()).toBe(200);

    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByText(/Xin chào/i)).toBeVisible();

    const stored = await page.evaluate(() => ({
      hasToken: Boolean(localStorage.getItem('access_token')),
      user: JSON.parse(localStorage.getItem('current_user') || 'null'),
    }));
    expect(stored.hasToken).toBe(true);
    expect(stored.user?.roleCode).toBe('ADMIN');
  });

  test('[TC-AUTH-B1-002] Đăng nhập WAREHOUSE_KEEPER tự động điều hướng sang /warehouse', async ({ page }) => {
    const wh = getRoleAccounts().WAREHOUSE_KEEPER;
    await page.goto('/login', { waitUntil: 'networkidle' });

    const loginResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/login') && res.request().method() === 'POST',
    );
    await fillAndSubmitLogin(page, wh.username, wh.password);
    const loginRes = await loginResPromise;
    expect(loginRes.status()).toBe(200);

    await expect(page).toHaveURL(/\/warehouse$/);
  });

  test('[TC-AUTH-B1-003] Đã đăng nhập truy cập lại /login tự động redirect đúng trang chủ theo vai trò', async ({
    page,
  }) => {
    const admin = getRoleAccounts().ADMIN;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, admin.username, admin.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));

    await page.goto('/login', { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/$/);

    // Kiểm tra tương tự với WAREHOUSE_KEEPER
    await clearClientState(page);
    const wh = getRoleAccounts().WAREHOUSE_KEEPER;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, wh.username, wh.password);
    await page.waitForURL(/\/warehouse$/);

    await page.goto('/login', { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/warehouse$/);
  });

  test('[TC-AUTH-B1-004] Reload trang (F5) gọi GET /api/auth/me xác thực lại và duy trì phiên đăng nhập', async ({
    page,
  }) => {
    const admin = getRoleAccounts().ADMIN;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, admin.username, admin.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));

    const mePromise = page.waitForResponse(
      (res) => res.url().includes('/api/auth/me') && res.request().method() === 'GET',
    );
    await page.reload({ waitUntil: 'networkidle' });
    const meRes = await mePromise;

    expect(meRes.status()).toBe(200);
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.locator('.dms-user-trigger')).toBeVisible();
  });

  test('[TC-AUTH-B1-005] Xem Hồ sơ cá nhân và Đăng xuất sạch phiên trên UI', async ({ page }) => {
    const admin = getRoleAccounts().ADMIN;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, admin.username, admin.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));

    await page.locator('.dms-user-trigger').click();
    await page.getByText('Hồ sơ cá nhân').click();
    await expect(page.getByText(/HỒ SƠ TÀI KHOẢN/i)).toBeVisible();
    await expect(page.getByText(/Quản trị viên/i).first()).toBeVisible();
    await page.getByRole('button', { name: 'Đóng', exact: true }).click();

    const logoutPromise = page.waitForResponse(
      (res) => res.url().includes('/api/auth/logout') && res.request().method() === 'POST',
    );
    await page.locator('.dms-user-trigger').click();
    await page.getByText('Đăng xuất').click();
    const logoutRes = await logoutPromise;
    expect(logoutRes.status()).toBe(200);

    await expect(page).toHaveURL(/\/login/);
    const afterLogout = await page.evaluate(() => ({
      token: localStorage.getItem('access_token'),
      user: localStorage.getItem('current_user'),
    }));
    expect(afterLogout.token).toBeNull();
    expect(afterLogout.user).toBeNull();
  });

  test('[TC-AUTH-B1-007] Single-Device Login: đăng nhập phiên thứ 2 đẩy FORCE_LOGOUT qua Socket.IO làm đăng xuất phiên cũ', async ({
    browser,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    try {
      // Phiên A đăng nhập và đợi Socket.IO register
      await pageA.goto('/login', { waitUntil: 'networkidle' });
      await fillAndSubmitLogin(pageA, driver.username, driver.password);
      await pageA.waitForURL((u) => !u.pathname.includes('/login'));
      await pageA.waitForTimeout(2500);

      // Phiên B đăng nhập cùng tài khoản NVGH001
      await pageB.goto('/login', { waitUntil: 'networkidle' });
      await fillAndSubmitLogin(pageB, driver.username, driver.password);
      await pageB.waitForURL((u) => !u.pathname.includes('/login'));

      // Phiên A phải tự chuyển về /login và hiển thị thông báo cảnh báo thiết bị khác (không hiện màu xanh "Thành công" - BUG-AUTH-008)
      await expect(pageA).toHaveURL(/\/login/, { timeout: 20_000 });
      await expect(pageA.getByText(/thiết bị khác/i)).toBeVisible({ timeout: 10_000 });
      await expect(pageA.getByText('Phiên đăng nhập kết thúc')).toBeVisible({ timeout: 10_000 });
      await expect(pageA.getByText('Thành công', { exact: true })).not.toBeVisible();
      await pageA.screenshot({
        path: screenshotPath('EVIDENCE-TC-AUTH-B1-007-force-logout-toast.png'),
        fullPage: true,
      });

      const tokenA = await pageA.evaluate(() => localStorage.getItem('access_token'));
      expect(tokenA).toBeNull();

      // Phiên B vẫn còn hoạt động
      await expect(pageB).not.toHaveURL(/\/login/);
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });

  test('[TC-AUTH-B1-011] Đăng nhập thất bại khi nhập đúng tài khoản nhưng sai mật khẩu', async ({ page }) => {
    const driver = getRoleAccounts().DRIVER;
    await page.goto('/login', { waitUntil: 'networkidle' });

    const loginPromise = page.waitForResponse(
      (res) => res.url().includes('/api/login') && res.request().method() === 'POST',
    );
    await fillAndSubmitLogin(page, driver.username, 'wrong_qa_password_999');
    const resp = await loginPromise;

    expect(resp.status()).toBe(401);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText('Tài khoản hoặc mật khẩu không chính xác')).toBeVisible();
    const token = await page.evaluate(() => localStorage.getItem('access_token'));
    expect(token).toBeNull();
  });

  test('[TC-AUTH-B1-012] Đăng nhập thất bại khi tài khoản không tồn tại (chống user enumeration)', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });

    const loginPromise = page.waitForResponse(
      (res) => res.url().includes('/api/login') && res.request().method() === 'POST',
    );
    await fillAndSubmitLogin(page, 'qa_nonexistent_999@example.com', 'wrong_qa_password_999');
    const resp = await loginPromise;

    expect(resp.status()).toBe(401);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText('Tài khoản hoặc mật khẩu không chính xác')).toBeVisible();
  });

  test('[TC-AUTH-B1-013] Validation bỏ trống các trường bắt buộc trên form Login', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });

    let apiCalled = false;
    page.on('request', (req) => {
      if (req.url().includes('/api/login')) apiCalled = true;
    });

    const userInput = page.getByPlaceholder('Ví dụ: admin hoặc user@npp.com');
    const passInput = page.getByPlaceholder('Nhập mật khẩu của bạn');
    const submitBtn = page.getByRole('button', { name: /Đăng nhập vào hệ thống/i });

    // 1. Cả 2 ô rỗng
    await submitBtn.click();
    expect(await userInput.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);

    // 2. Chỉ nhập username, bỏ trống password
    await userInput.fill('NVGH001');
    await submitBtn.click();
    expect(await passInput.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);

    // 3. Xóa username, chỉ nhập password
    await userInput.fill('');
    await passInput.fill('DummyPass123');
    await submitBtn.click();
    expect(await userInput.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);

    expect(apiCalled).toBe(false);
    await expect(page).toHaveURL(/\/login/);
  });

  test('[TC-AUTH-B1-014] Modal Đổi mật khẩu báo lỗi khi mật khẩu xác nhận không khớp', async ({ page }) => {
    const driver = getRoleAccounts().DRIVER;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, driver.username, driver.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));

    await page.locator('.dms-user-trigger').click();
    await page.getByText('Đổi mật khẩu').click();

    const modal = page.locator('.modal-backdrop, [role="dialog"], .dms-modal-overlay').first();
    await expect(modal).toBeVisible();

    const inputs = modal.locator('input[type="password"]');
    await inputs.nth(0).fill('dummy_old_pass');
    await inputs.nth(1).fill('NewPass123');
    await inputs.nth(2).fill('DiffPass123');
    await modal.getByRole('button', { name: /Cập nhật mật khẩu/i }).click();

    await expect(modal.getByText('Mật khẩu xác nhận không khớp')).toBeVisible();
  });

  test('[TC-AUTH-B1-015] Modal Đổi mật khẩu báo lỗi khi mật khẩu mới < 6 ký tự', async ({ page }) => {
    const driver = getRoleAccounts().DRIVER;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, driver.username, driver.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));

    await page.locator('.dms-user-trigger').click();
    await page.getByText('Đổi mật khẩu').click();

    const modal = page.locator('.modal-backdrop, [role="dialog"], .dms-modal-overlay').first();
    await expect(modal).toBeVisible();

    const inputs = modal.locator('input[type="password"]');
    await inputs.nth(0).fill('dummy_old_pass');
    await inputs.nth(1).fill('12345');
    await inputs.nth(2).fill('12345');
    await modal.getByRole('button', { name: /Cập nhật mật khẩu/i }).click();

    await expect(modal.getByText('Mật khẩu mới phải có ít nhất 6 ký tự')).toBeVisible();
  });

  test('[TC-AUTH-B1-016] Đổi mật khẩu sai mật khẩu hiện tại chỉ được báo lỗi trong modal, KHÔNG được đăng xuất người dùng', async ({
    page,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, driver.username, driver.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));

    await page.locator('.dms-user-trigger').click();
    await page.getByText('Đổi mật khẩu').click();

    const modal = page.locator('.modal-backdrop, [role="dialog"], .dms-modal-overlay').first();
    await expect(modal).toBeVisible();

    const changePassPromise = page.waitForResponse(
      (res) => res.url().includes('/change-password') && res.request().method() === 'POST',
    );
    const inputs = modal.locator('input[type="password"]');
    await inputs.nth(0).fill('wrong_old_pass_qa_999');
    await inputs.nth(1).fill('TempPass123');
    await inputs.nth(2).fill('TempPass123');
    await modal.getByRole('button', { name: /Cập nhật mật khẩu/i }).click();

    await changePassPromise;
    await page.waitForTimeout(1500);

    const redirectedToLogin = page.url().includes('/login');
    if (redirectedToLogin) {
      await page.screenshot({ path: screenshotPath('BUG-TC-AUTH-B1-016-forced-logout-wrong-old-pass.png'), fullPage: true });
    }
    expect(
      redirectedToLogin,
      'Nhập sai mật khẩu hiện tại trong modal Đổi mật khẩu đã gây đăng xuất cưỡng bức về /login',
    ).toBe(false);
    await expect(modal.getByText(/Mật khẩu hiện tại không chính xác/i)).toBeVisible();
  });

  test('[TC-AUTH-B1-023] Giao diện /login: hiển thị đầy đủ, toggle ẩn/hiện mật khẩu, responsive Desktop & Mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login', { waitUntil: 'networkidle' });

    await expect(page.getByRole('heading', { name: 'DMS-NPP TradeLedger' })).toBeVisible();
    const passInput = page.getByPlaceholder('Nhập mật khẩu của bạn');
    await passInput.fill('DummyMask123');
    await expect(passInput).toHaveAttribute('type', 'password');

    const toggleBtn = page.locator('button.password-toggle');
    await toggleBtn.click();
    await expect(passInput).toHaveAttribute('type', 'text');
    await toggleBtn.click();
    await expect(passInput).toHaveAttribute('type', 'password');

    const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(desktopOverflow).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(mobileOverflow).toBe(false);
  });

  test('[TC-AUTH-B1-024] Accessibility (<label for>) & Tương tác "Quên mật khẩu?" trên /login', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });

    const labelBoundCount = await page.getByLabel(/Tên đăng nhập/i).count();

    const beforeUrl = page.url();
    await page.getByText('Quên mật khẩu?').click();
    await page.waitForTimeout(500);
    const hasDialog = await page
      .locator('[role="dialog"], .modal-backdrop, .dms-modal-overlay')
      .isVisible()
      .catch(() => false);
    const urlChanged = page.url() !== beforeUrl;

    if (labelBoundCount === 0 || (!hasDialog && !urlChanged)) {
      await page.screenshot({ path: screenshotPath('BUG-TC-AUTH-B1-024-login-ux-a11y.png'), fullPage: true });
    }

    expect(labelBoundCount, 'Label "Tên đăng nhập / Email" chưa gắn htmlFor/id với <input>').toBeGreaterThan(0);
    expect(hasDialog || urlChanged, '"Quên mật khẩu?" không mở hộp thoại hay điều hướng hỗ trợ').toBe(true);
  });

  test('[TC-AUTH-B1-032] Chống giả mạo localStorage (fake ADMIN user + fake JWT) khi truy cập /admin/users', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      localStorage.setItem('access_token', 'fake.jwt.token.tampered');
      localStorage.setItem(
        'current_user',
        JSON.stringify({
          id: '1',
          username: 'fake_admin',
          roleCode: 'ADMIN',
          permissions: ['users_roles:manage'],
        }),
      );
    });

    await page.goto('/admin/users', { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });

    const cleaned = await page.evaluate(() => ({
      token: localStorage.getItem('access_token'),
      user: localStorage.getItem('current_user'),
    }));
    expect(cleaned.token).toBeNull();
    expect(cleaned.user).toBeNull();
  });

  test('[TC-AUTH-B1-034] Error Handling: API /api/login trả 500 (mock phía client) hiển thị lỗi & mở khóa nút submit', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.route('**/api/login', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Lỗi máy chủ nội bộ (Mock 500)' }),
      });
    });

    await fillAndSubmitLogin(page, 'NVGH001', 'DummyPass123');
    await expect(page.getByText(/Lỗi máy chủ nội bộ/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('button', { name: /Đăng nhập vào hệ thống/i })).toBeEnabled();
  });

  test('[TC-AUTH-B1-035] Error Handling: Mất kết nối mạng khi submit /login hiển thị lỗi thân thiện & giữ nguyên input', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.route('**/api/login', async (route) => {
      await route.abort('failed');
    });

    await fillAndSubmitLogin(page, 'NVGH001', 'DummyPass123');
    await expect(page.locator('.error-message')).toBeVisible();
    await expect(page.getByPlaceholder('Ví dụ: admin hoặc user@npp.com')).toHaveValue('NVGH001');
    await expect(page.getByRole('button', { name: /Đăng nhập vào hệ thống/i })).toBeEnabled();
  });

  test('[TC-AUTH-B1-036] Error Handling: Gặp 401 phiên hết hạn + refresh thất bại sẽ tự động đăng xuất sạch về /login', async ({
    page,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, driver.username, driver.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));

    // Giả lập phiên hết hạn: cả API nghiệp vụ lẫn /auth/refresh đều trả 401 phía client
    await page.route('**/api/auth/refresh', (route) =>
      route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Expired' }) }),
    );
    await page.route('**/api/delivery-trips**', (route) =>
      route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) }),
    );

    await page.goto('/logistics/delivery-trips', { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
    const token = await page.evaluate(() => localStorage.getItem('access_token'));
    expect(token).toBeNull();
  });
});
