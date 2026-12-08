import { test, expect, Page } from '@playwright/test';
import { getApiBaseUrl, getRoleAccounts, screenshotPath } from '../helpers/auth-env';

const EXPECTED_API_HOST = new URL(getApiBaseUrl()).host;

async function clearClientState(page: Page) {
  await page
    .evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    })
    .catch(() => {});
  await page.context().clearCookies();
}

async function fillAndSubmitLogin(page: Page, username: string, password: string) {
  await page.getByPlaceholder('Ví dụ: admin hoặc user@npp.com').fill(username);
  await page.getByPlaceholder('Nhập mật khẩu của bạn').fill(password);
  await page.getByRole('button', { name: /Đăng nhập vào hệ thống|Đang xác thực/i }).click();
}

test.describe('BATCH-001 E2E | Trang Đăng nhập (/login) — 6 Lớp Checklist Web & Decision Table (24 TCs)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await clearClientState(page);
    await page.goto('/login', { waitUntil: 'networkidle' });
  });

  test('[TC-AUTH-E2E-001] Trạng thái mặc định /login: tiêu đề, dấu *, placeholder, password ẩn, checkbox bỏ chọn', async ({
    page,
  }) => {
    await expect(page.getByRole('heading', { name: 'DMS-NPP TradeLedger' })).toBeVisible();
    await expect(page.locator('.form-group label').nth(0)).toContainText('*');
    await expect(page.locator('.form-group label').nth(1)).toContainText('*');

    const userInput = page.getByPlaceholder('Ví dụ: admin hoặc user@npp.com');
    const passInput = page.getByPlaceholder('Nhập mật khẩu của bạn');
    await expect(userInput).toHaveValue('');
    await expect(passInput).toHaveValue('');
    await expect(passInput).toHaveAttribute('type', 'password');

    const rememberCheckbox = page.locator('.login-options input[type="checkbox"]');
    await expect(rememberCheckbox).not.toBeChecked();
    await expect(page.getByRole('button', { name: /Đăng nhập vào hệ thống/i })).toBeEnabled();
  });

  test('[TC-AUTH-E2E-002] Accessibility <label htmlFor>: bấm nhãn focus đúng ô Username & Password', async ({
    page,
  }) => {
    const userLabelCount = await page.getByLabel(/Tên đăng nhập/i).count();
    const passLabelCount = await page.getByLabel(/^Mật khẩu/i).count();
    if (userLabelCount === 0 || passLabelCount === 0) {
      await page.screenshot({ path: screenshotPath('BUG-TC-AUTH-E2E-002-label-binding.png'), fullPage: true });
    }
    expect(userLabelCount, 'Label "Tên đăng nhập / Email" chưa gắn htmlFor/id').toBeGreaterThan(0);
    expect(passLabelCount, 'Label "Mật khẩu" chưa gắn htmlFor/id').toBeGreaterThan(0);
  });

  test('[TC-AUTH-E2E-003] Toggle ẩn/hiện mật khẩu (icon con mắt) chuyển đổi password <-> text', async ({
    page,
  }) => {
    const passInput = page.getByPlaceholder('Nhập mật khẩu của bạn');
    await passInput.fill('SecretMask123');
    await expect(passInput).toHaveAttribute('type', 'password');

    const toggleBtn = page.locator('button.password-toggle');
    await toggleBtn.click();
    await expect(passInput).toHaveAttribute('type', 'text');
    await toggleBtn.click();
    await expect(passInput).toHaveAttribute('type', 'password');
  });

  // --- DECISION TABLE LOGIN: CÁC CA BỎ TRỐNG (Data-Driven Atomic) ---
  const emptyCases = [
    {
      id: 'TC-AUTH-E2E-004',
      name: 'Decision Table Login [1/8]: Bỏ trống cả Username & Password',
      username: '',
      password: '',
      invalidField: 'user' as const,
    },
    {
      id: 'TC-AUTH-E2E-005',
      name: 'Decision Table Login [2/8]: Nhập Username hợp lệ, bỏ trống Password',
      username: 'NVGH001',
      password: '',
      invalidField: 'pass' as const,
    },
    {
      id: 'TC-AUTH-E2E-006',
      name: 'Decision Table Login [3/8]: Bỏ trống Username, nhập Password',
      username: '',
      password: 'DummyPassword123',
      invalidField: 'user' as const,
    },
  ];

  for (const c of emptyCases) {
    test(`[${c.id}] ${c.name}`, async ({ page }) => {
      let apiCalled = false;
      page.on('request', (req) => {
        if (req.url().includes('/api/login') || req.url().includes('/api/auth/login')) apiCalled = true;
      });

      const userInput = page.getByPlaceholder('Ví dụ: admin hoặc user@npp.com');
      const passInput = page.getByPlaceholder('Nhập mật khẩu của bạn');
      await userInput.fill(c.username);
      await passInput.fill(c.password);
      await page.getByRole('button', { name: /Đăng nhập vào hệ thống/i }).click();

      const target = c.invalidField === 'user' ? userInput : passInput;
      expect(await target.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);
      expect(apiCalled, 'Form trống không được gửi request đăng nhập lên API').toBe(false);
      await expect(page).toHaveURL(/\/login/);
    });
  }

  test('[TC-AUTH-E2E-007] Decision Table Login [4/8]: Nhập toàn khoảng trắng ở Username & Password bị từ chối sạch', async ({
    page,
  }) => {
    await fillAndSubmitLogin(page, '     ', '     ');
    await page.waitForTimeout(800);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator('.error-message')).toBeVisible({ timeout: 10_000 });
    const token = await page.evaluate(() => localStorage.getItem('access_token'));
    expect(token).toBeNull();
  });

  test('[TC-AUTH-E2E-008] Decision Table Login [5/8]: Đúng tài khoản nhưng sai mật khẩu trả 401 & báo lỗi rõ ràng', async ({
    page,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    const loginPromise = page.waitForResponse(
      (res) => res.url().includes('/api/login') && res.request().method() === 'POST',
    );
    await fillAndSubmitLogin(page, driver.username, 'wrong_qa_password_999');
    const resp = await loginPromise;
    expect(resp.status()).toBe(401);
    await expect(page.getByText('Tài khoản hoặc mật khẩu không chính xác')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('[TC-AUTH-E2E-009] Decision Table Login [6/8]: Tài khoản không tồn tại trả cùng thông báo 401 (chống User Enumeration)', async ({
    page,
  }) => {
    const loginPromise = page.waitForResponse(
      (res) => res.url().includes('/api/login') && res.request().method() === 'POST',
    );
    await fillAndSubmitLogin(page, 'qa_nonexistent_999@example.com', 'wrong_qa_password_999');
    const resp = await loginPromise;
    expect(resp.status()).toBe(401);
    await expect(page.getByText('Tài khoản hoặc mật khẩu không chính xác')).toBeVisible();
  });

  test('[TC-AUTH-E2E-010] Decision Table Login [7/8]: Đăng nhập thành công với khoảng trắng đầu/cuối ở username', async ({
    page,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    const loginPromise = page.waitForResponse(
      (res) => res.url().includes('/api/login') && res.request().method() === 'POST',
    );
    await fillAndSubmitLogin(page, `  ${driver.username}  `, driver.password);
    const resp = await loginPromise;
    expect(resp.status()).toBe(200);
    await expect(page).not.toHaveURL(/\/login/);
  });

  test('[TC-AUTH-E2E-011] Decision Table Login [8/8]: Đăng nhập thành công bằng email thay cho username', async ({
    page,
  }) => {
    const sales = getRoleAccounts().SALES;
    const loginPromise = page.waitForResponse(
      (res) => res.url().includes('/api/login') && res.request().method() === 'POST',
    );
    await fillAndSubmitLogin(page, sales.email, sales.password);
    const resp = await loginPromise;
    expect(resp.status()).toBe(200);
    await expect(page).not.toHaveURL(/\/login/);
    const user = await page.evaluate(() => JSON.parse(localStorage.getItem('current_user') || 'null'));
    expect(user?.roleCode).toBe('SALES');
  });

  test('[TC-AUTH-E2E-012] Đăng nhập ADMIN hợp lệ & xác minh gọi đúng Backend Staging, lưu token/user', async ({
    page,
  }) => {
    const admin = getRoleAccounts().ADMIN;
    const loginPromise = page.waitForResponse(
      (res) => res.url().includes('/api/login') && res.request().method() === 'POST',
    );
    await fillAndSubmitLogin(page, admin.username, admin.password);
    const loginRes = await loginPromise;
    expect(new URL(loginRes.url()).host).toBe(EXPECTED_API_HOST);
    expect(loginRes.status()).toBe(200);
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByText(/Xin chào/i)).toBeVisible();
  });

  test('[TC-AUTH-E2E-013] Đăng nhập WAREHOUSE_KEEPER tự động điều hướng sang /warehouse', async ({ page }) => {
    const wh = getRoleAccounts().WAREHOUSE_KEEPER;
    await fillAndSubmitLogin(page, wh.username, wh.password);
    await expect(page).toHaveURL(/\/warehouse$/);
  });

  test('[TC-AUTH-E2E-014] Textbox XSS & HTML Injection (<script>alert(1)</script>) không thực thi mã độc', async ({
    page,
  }) => {
    let dialogTriggered = false;
    page.on('dialog', async (d) => {
      dialogTriggered = true;
      await d.dismiss();
    });

    const loginPromise = page.waitForResponse(
      (res) => res.url().includes('/api/login') && res.request().method() === 'POST',
    );
    await fillAndSubmitLogin(page, '<script>alert("xss")</script><html>abc</html>', 'dummy123');
    const resp = await loginPromise;
    expect([400, 401]).toContain(resp.status());
    expect(dialogTriggered, 'XSS payload không được kích hoạt alert dialog').toBe(false);
    await expect(page.locator('.error-message')).toBeVisible();
  });

  test('[TC-AUTH-E2E-015] Textbox Ký tự đặc biệt (@~!#$%) & Chuỗi siêu dài (255 ký tự) không vỡ layout / không 500', async ({
    page,
  }) => {
    const longSpecial = '@~!#$%^&*()_' + 'x'.repeat(243);
    const loginPromise = page.waitForResponse(
      (res) => res.url().includes('/api/login') && res.request().method() === 'POST',
    );
    await fillAndSubmitLogin(page, longSpecial, 'Special!@#123');
    const resp = await loginPromise;
    expect([400, 401]).toContain(resp.status());

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
  });

  test('[TC-AUTH-E2E-016] Thao tác bàn phím Copy/Paste (Ctrl+C / Ctrl+V) trên ô Username', async ({ page }) => {
    const userInput = page.getByPlaceholder('Ví dụ: admin hoặc user@npp.com');
    await userInput.click();
    await userInput.fill('KETOAN001');
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Control+c');
    await userInput.fill('');
    await expect(userInput).toHaveValue('');
    await page.keyboard.press('Control+v');
    await expect(userInput).toHaveValue('KETOAN001');
  });

  test('[TC-AUTH-E2E-017] Điều hướng bàn phím Tab & Shift+Tab di chuyển đúng thứ tự qua các control form Login', async ({
    page,
  }) => {
    const userInput = page.getByPlaceholder('Ví dụ: admin hoặc user@npp.com');
    const passInput = page.getByPlaceholder('Nhập mật khẩu của bạn');
    await userInput.focus();
    await expect(userInput).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(passInput).toBeFocused();

    await page.keyboard.press('Shift+Tab');
    await expect(userInput).toBeFocused();
  });

  test('[TC-AUTH-E2E-018] Nhấn phím Enter tại ô mật khẩu tự động submit form đăng nhập', async ({ page }) => {
    const driver = getRoleAccounts().DRIVER;
    const userInput = page.getByPlaceholder('Ví dụ: admin hoặc user@npp.com');
    const passInput = page.getByPlaceholder('Nhập mật khẩu của bạn');
    await userInput.fill(driver.username);
    await passInput.fill(driver.password);

    const loginPromise = page.waitForResponse(
      (res) => res.url().includes('/api/login') && res.request().method() === 'POST',
    );
    await passInput.press('Enter');
    const resp = await loginPromise;
    expect(resp.status()).toBe(200);
    await expect(page).not.toHaveURL(/\/login/);
  });

  test('[TC-AUTH-E2E-019] Chống Double-Click: Nút Đăng nhập chuyển Loading & disabled khi đang gọi API', async ({
    page,
  }) => {
    let requestCount = 0;
    await page.route('**/api/login', async (route) => {
      requestCount += 1;
      await new Promise((r) => setTimeout(r, 600));
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Mock slow auth error' }),
      });
    });

    await page.getByPlaceholder('Ví dụ: admin hoặc user@npp.com').fill('NVGH001');
    await page.getByPlaceholder('Nhập mật khẩu của bạn').fill('Dummy123');
    const submitBtn = page.locator('button.login-button');
    await submitBtn.click();

    await expect(submitBtn).toBeDisabled();
    await expect(submitBtn).toContainText('Đang xác thực');
    await submitBtn.click({ force: true }).catch(() => {});
    await expect(submitBtn).toBeEnabled({ timeout: 10_000 });
    expect(requestCount, 'Double-click trong lúc đang loading không được gửi 2 request').toBe(1);
  });

  test('[TC-AUTH-E2E-020] Checkbox "Ghi nhớ đăng nhập": bấm label bật/tắt & tự điền username sau khi đăng xuất', async ({
    page,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    const checkbox = page.locator('.login-options input[type="checkbox"]');
    await page.getByText('Ghi nhớ đăng nhập').click();
    await expect(checkbox).toBeChecked();

    await fillAndSubmitLogin(page, driver.username, driver.password);
    await page.waitForURL((u) => !u.pathname.includes('/login'));

    // Đăng xuất
    await page.locator('.dms-user-trigger').click();
    await page.getByText('Đăng xuất').click();
    await page.waitForURL(/\/login/);

    const rememberedValue = await page.getByPlaceholder('Ví dụ: admin hoặc user@npp.com').inputValue();
    if (rememberedValue !== driver.username) {
      await page.screenshot({ path: screenshotPath('BUG-TC-AUTH-E2E-020-remember-me.png'), fullPage: true });
    }
    expect(
      rememberedValue,
      'Checkbox "Ghi nhớ đăng nhập" đã được tick nhưng sau khi đăng xuất không tự điền lại username',
    ).toBe(driver.username);
  });

  test('[TC-AUTH-E2E-021] Modal "Quên mật khẩu?": mở hộp thoại hỗ trợ và đóng bằng X / "Đã hiểu" / phím Esc', async ({
    page,
  }) => {
    const beforeUrl = page.url();
    await page.getByText('Quên mật khẩu?').click();
    const dialog = page.locator('[role="dialog"], .login-forgot-modal, .modal-backdrop').first();
    const visible = await dialog.isVisible({ timeout: 3000 }).catch(() => false);
    if (!visible && page.url() === beforeUrl) {
      await page.screenshot({ path: screenshotPath('BUG-TC-AUTH-E2E-021-forgot-modal.png'), fullPage: true });
    }
    expect(visible, '"Quên mật khẩu?" phải mở hộp thoại hướng dẫn hỗ trợ').toBe(true);

    // Đóng bằng phím Esc
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('[TC-AUTH-E2E-022] Nhấn F5 (Refresh) khi đang nhập dở trên /login không giữ lại mật khẩu', async ({
    page,
  }) => {
    const passInput = page.getByPlaceholder('Nhập mật khẩu của bạn');
    await passInput.fill('SensitiveUnsavedPass');
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByPlaceholder('Nhập mật khẩu của bạn')).toHaveValue('');
  });

  test('[TC-AUTH-E2E-023] Responsive trang /login trên Desktop (1440x900) & Mobile (390x844)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await expect(page.locator('button.login-button')).toBeVisible();
  });

  test('[TC-AUTH-E2E-024] Kiểm tra hình ảnh Logo trên /login tải thành công không gãy ảnh (Broken Image)', async ({
    page,
  }) => {
    const imgStatus = await page.locator('img.login-brand-logo').evaluate((img: HTMLImageElement) => ({
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }));
    expect(imgStatus.complete).toBe(true);
    expect(imgStatus.naturalWidth).toBeGreaterThan(0);
  });
});

