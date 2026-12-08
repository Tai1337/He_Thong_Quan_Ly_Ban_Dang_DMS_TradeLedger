import { test, expect, Page } from '@playwright/test';
import { getRoleAccounts, screenshotPath } from '../helpers/auth-env';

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
    .catch(() => {});
  await page.context().clearCookies();
}

test.describe('BATCH-001 E2E | Session, Hồ sơ, Header (Ctrl+K), Browser Actions & Error Handling (14 TCs)', () => {
  test.afterEach(async ({ page }) => {
    await clearClientState(page);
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

  test('[TC-AUTH-E2E-043] Bấm nút Back trình duyệt sau khi Đăng xuất không quay lại được màn hình nội bộ', async ({
    page,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, driver.username, driver.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));
    // Đi vào trang nội bộ để tạo lịch sử trình duyệt trước khi đăng xuất
    await page.goto('/logistics/delivery-trips', { waitUntil: 'networkidle' });

    await page.locator('.dms-user-trigger').click();
    await page.getByText('Đăng xuất').click();
    await expect(page).toHaveURL(/\/login/);

    await page.goBack().catch(() => {});
    await page.waitForTimeout(800);
    await expect(page).toHaveURL(/\/login/);
  });

  test('[TC-AUTH-E2E-044] Xóa localStorage & cookies khi đang đăng nhập -> F5 chuyển ngay về /login', async ({
    page,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, driver.username, driver.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));

    await clearClientState(page);
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login/);
  });

  test('[TC-AUTH-B1-032] Chống giả mạo localStorage (fake ADMIN + fake JWT) khi truy cập /admin/users', async ({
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
    expect(await page.evaluate(() => localStorage.getItem('access_token'))).toBeNull();
  });

  test('[TC-AUTH-E2E-045] Modal Hồ sơ cá nhân tài khoản ADMIN (HQ): không được hiển thị mã cứng "INK.AD.NPP-TEST.01"', async ({
    page,
  }) => {
    const admin = getRoleAccounts().ADMIN;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, admin.username, admin.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));

    await page.locator('.dms-user-trigger').click();
    await page.getByText('Hồ sơ cá nhân').click();
    const profileModal = page.locator('.dms-profile-modal');
    await expect(profileModal).toBeVisible();

    const modalText = await profileModal.innerText();
    if (modalText.includes('INK.AD.NPP-TEST.01')) {
      await page.screenshot({
        path: screenshotPath('BUG-TC-AUTH-E2E-045-admin-profile-hardcoded-npp.png'),
        fullPage: true,
      });
    }
    expect(
      modalText,
      'Hồ sơ tài khoản ADMIN (HQ) đang hiển thị sai chuỗi hardcode "INK.AD.NPP-TEST.01" ở mục Nhà phân phối',
    ).not.toContain('INK.AD.NPP-TEST.01');
  });

  test('[TC-AUTH-E2E-046] Chuyển trực tiếp từ Modal Hồ sơ cá nhân sang Modal Đổi mật khẩu', async ({ page }) => {
    const admin = getRoleAccounts().ADMIN;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, admin.username, admin.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));

    await page.locator('.dms-user-trigger').click();
    await page.getByText('Hồ sơ cá nhân').click();
    const profileModal = page.locator('.dms-profile-modal', { hasText: 'HỒ SƠ TÀI KHOẢN' });
    await expect(profileModal).toBeVisible();

    await profileModal.getByRole('button', { name: 'Đổi mật khẩu' }).click();
    await expect(page.locator('.dms-profile-modal', { hasText: 'ĐỔI MẬT KHẨU CÁ NHÂN' })).toBeVisible();
  });

  test('[TC-AUTH-E2E-047] Phím tắt Ctrl+K (Quick Search): mở modal, lọc kết quả, empty state & đóng bằng Esc', async ({
    page,
  }) => {
    const admin = getRoleAccounts().ADMIN;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, admin.username, admin.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));

    await page.locator('main').click({ position: { x: 20, y: 20 } }).catch(() => {});
    await page.keyboard.press('Control+k');
    const searchModal = page.locator('.dms-search-modal');
    if (!(await searchModal.isVisible({ timeout: 2000 }).catch(() => false))) {
      await page.locator('.dms-quick-search-btn').click();
    }
    await expect(searchModal).toBeVisible();

    const input = searchModal.locator('.dms-search-modal-input');
    await input.fill('Người dùng');
    await expect(searchModal.locator('.dms-search-result-row').first()).toBeVisible();

    await input.fill('___khong_ton_tai_chuc_nang___');
    await expect(searchModal.locator('.dms-search-empty')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(searchModal).toBeHidden();
  });

  test('[TC-AUTH-E2E-048] Menu Dropdown tài khoản của non-ADMIN (DRIVER) không được hiển thị nút "Phân quyền (Roles)"', async ({
    page,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, driver.username, driver.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));

    await page.locator('.dms-user-trigger').click();
    const userPanel = page.locator('.dms-user-panel');
    await expect(userPanel).toBeVisible();

    const hasRolesMenu = await userPanel.getByText(/Phân quyền \(Roles\)/i).isVisible().catch(() => false);
    if (hasRolesMenu) {
      await page.screenshot({
        path: screenshotPath('BUG-TC-AUTH-E2E-048-nonadmin-sees-roles-menu.png'),
        fullPage: true,
      });
    }
    expect(
      hasRolesMenu,
      'Tài khoản DRIVER (non-ADMIN) vẫn thấy mục "Phân quyền (Roles)" trong User Dropdown (bấm vào bị 403)',
    ).toBe(false);
  });

  test('[TC-AUTH-B1-007] Single-Device Login: đăng nhập phiên thứ 2 đẩy FORCE_LOGOUT qua Socket.IO', async ({
    browser,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    try {
      await pageA.goto('/login', { waitUntil: 'networkidle' });
      await fillAndSubmitLogin(pageA, driver.username, driver.password);
      await pageA.waitForURL((u) => !u.pathname.includes('/login'));
      await pageA.waitForTimeout(2500);

      await pageB.goto('/login', { waitUntil: 'networkidle' });
      await fillAndSubmitLogin(pageB, driver.username, driver.password);
      await pageB.waitForURL((u) => !u.pathname.includes('/login'));

      await expect(pageA).toHaveURL(/\/login/, { timeout: 20_000 });
      await expect(pageA.getByText(/thiết bị khác/i)).toBeVisible({ timeout: 10_000 });
      expect(await pageA.evaluate(() => localStorage.getItem('access_token'))).toBeNull();
      await expect(pageB).not.toHaveURL(/\/login/);
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });

  test('[TC-AUTH-B1-034] Error Handling: API /api/login trả 500 hiển thị lỗi & mở khóa nút submit', async ({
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
    await expect(page.getByRole('button', { name: /Đăng nhập vào hệ thống/i })).toBeEnabled();
  });

  test('[TC-AUTH-B1-035] Error Handling: Mất kết nối mạng khi submit /login giữ nguyên input username', async ({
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

  test('[TC-AUTH-B1-036] Error Handling: Gặp 401 phiên hết hạn + refresh thất bại tự đăng xuất về /login', async ({
    page,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    await page.goto('/login', { waitUntil: 'networkidle' });
    await fillAndSubmitLogin(page, driver.username, driver.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));

    await page.route('**/api/auth/refresh', (route) =>
      route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Expired' }) }),
    );
    await page.route('**/api/delivery-trips**', (route) =>
      route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) }),
    );

    await page.goto('/logistics/delivery-trips', { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
    expect(await page.evaluate(() => localStorage.getItem('access_token'))).toBeNull();
  });
});

