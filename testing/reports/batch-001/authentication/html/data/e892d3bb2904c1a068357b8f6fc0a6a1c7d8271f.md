# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: batch-001-auth-ui.spec.ts >> BATCH-001 | Authentication UI, Session, Validation, UI/UX & Error Handling >> [TC-AUTH-B1-024] Accessibility (<label for>) & Tương tác "Quên mật khẩu?" trên /login
- Location: playwright\tests\batch-001\authentication\batch-001-auth-ui.spec.ts:341:3

# Error details

```
Error: Label "Tên đăng nhập / Email" chưa gắn htmlFor/id với <input>

expect(received).toBeGreaterThan(expected)

Expected: > 0
Received:   0
```

# Page snapshot

```yaml
- generic [ref=e4]:
  - generic [ref=e5]:
    - generic [ref=e6]:
      - img "Logo DMS TradeLedger" [ref=e7]
      - heading "DMS-NPP TradeLedger" [level=1] [ref=e8]
    - paragraph [ref=e9]: Hệ thống Quản lý Bán hàng, Mua hàng & Tồn kho NPP
  - generic [ref=e10]:
    - generic [ref=e11]:
      - generic [ref=e12]: Tên đăng nhập / Email *
      - 'textbox "Ví dụ: admin hoặc user@npp.com" [ref=e14]'
    - generic [ref=e15]:
      - generic [ref=e16]: Mật khẩu *
      - generic [ref=e17]:
        - textbox "Nhập mật khẩu của bạn" [ref=e18]
        - button "Hiện mật khẩu" [ref=e19] [cursor=pointer]
    - generic [ref=e25]:
      - generic [ref=e26] [cursor=pointer]:
        - checkbox "Ghi nhớ đăng nhập" [ref=e27]
        - generic [ref=e28]: Ghi nhớ đăng nhập
      - generic [ref=e29] [cursor=pointer]: Quên mật khẩu?
    - button "Đăng nhập vào hệ thống" [ref=e30] [cursor=pointer]
    - generic [ref=e34]:
      - generic [ref=e35]: "Gợi ý đăng nhập thử nghiệm:"
      - code [ref=e36]: admin@example.com / 123456
```

# Test source

```ts
  259 |     await page.goto('/login', { waitUntil: 'networkidle' });
  260 |     await fillAndSubmitLogin(page, driver.username, driver.password);
  261 |     await page.waitForURL((u) => !u.pathname.includes('/login'));
  262 | 
  263 |     await page.locator('.dms-user-trigger').click();
  264 |     await page.getByText('Đổi mật khẩu').click();
  265 | 
  266 |     const modal = page.locator('.modal-backdrop, [role="dialog"], .dms-modal-overlay').first();
  267 |     await expect(modal).toBeVisible();
  268 | 
  269 |     const inputs = modal.locator('input[type="password"]');
  270 |     await inputs.nth(0).fill('dummy_old_pass');
  271 |     await inputs.nth(1).fill('12345');
  272 |     await inputs.nth(2).fill('12345');
  273 |     await modal.getByRole('button', { name: /Cập nhật mật khẩu/i }).click();
  274 | 
  275 |     await expect(modal.getByText('Mật khẩu mới phải có ít nhất 6 ký tự')).toBeVisible();
  276 |   });
  277 | 
  278 |   test('[TC-AUTH-B1-016] Đổi mật khẩu sai mật khẩu hiện tại chỉ được báo lỗi trong modal, KHÔNG được đăng xuất người dùng', async ({
  279 |     page,
  280 |   }) => {
  281 |     const driver = getRoleAccounts().DRIVER;
  282 |     await page.goto('/login', { waitUntil: 'networkidle' });
  283 |     await fillAndSubmitLogin(page, driver.username, driver.password);
  284 |     await page.waitForURL((u) => !u.pathname.includes('/login'));
  285 | 
  286 |     await page.locator('.dms-user-trigger').click();
  287 |     await page.getByText('Đổi mật khẩu').click();
  288 | 
  289 |     const modal = page.locator('.modal-backdrop, [role="dialog"], .dms-modal-overlay').first();
  290 |     await expect(modal).toBeVisible();
  291 | 
  292 |     const changePassPromise = page.waitForResponse(
  293 |       (res) => res.url().includes('/change-password') && res.request().method() === 'POST',
  294 |     );
  295 |     const inputs = modal.locator('input[type="password"]');
  296 |     await inputs.nth(0).fill('wrong_old_pass_qa_999');
  297 |     await inputs.nth(1).fill('TempPass123');
  298 |     await inputs.nth(2).fill('TempPass123');
  299 |     await modal.getByRole('button', { name: /Cập nhật mật khẩu/i }).click();
  300 | 
  301 |     await changePassPromise;
  302 |     await page.waitForTimeout(1500);
  303 | 
  304 |     const redirectedToLogin = page.url().includes('/login');
  305 |     if (redirectedToLogin) {
  306 |       await page.screenshot({ path: screenshotPath('BUG-TC-AUTH-B1-016-forced-logout-wrong-old-pass.png'), fullPage: true });
  307 |     }
  308 |     expect(
  309 |       redirectedToLogin,
  310 |       'Nhập sai mật khẩu hiện tại trong modal Đổi mật khẩu đã gây đăng xuất cưỡng bức về /login',
  311 |     ).toBe(false);
  312 |     await expect(modal.getByText(/Mật khẩu hiện tại không chính xác/i)).toBeVisible();
  313 |   });
  314 | 
  315 |   test('[TC-AUTH-B1-023] Giao diện /login: hiển thị đầy đủ, toggle ẩn/hiện mật khẩu, responsive Desktop & Mobile', async ({
  316 |     page,
  317 |   }) => {
  318 |     await page.setViewportSize({ width: 1440, height: 900 });
  319 |     await page.goto('/login', { waitUntil: 'networkidle' });
  320 | 
  321 |     await expect(page.getByRole('heading', { name: 'DMS-NPP TradeLedger' })).toBeVisible();
  322 |     const passInput = page.getByPlaceholder('Nhập mật khẩu của bạn');
  323 |     await passInput.fill('DummyMask123');
  324 |     await expect(passInput).toHaveAttribute('type', 'password');
  325 | 
  326 |     const toggleBtn = page.locator('button.password-toggle');
  327 |     await toggleBtn.click();
  328 |     await expect(passInput).toHaveAttribute('type', 'text');
  329 |     await toggleBtn.click();
  330 |     await expect(passInput).toHaveAttribute('type', 'password');
  331 | 
  332 |     const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  333 |     expect(desktopOverflow).toBe(false);
  334 | 
  335 |     await page.setViewportSize({ width: 390, height: 844 });
  336 |     await page.waitForTimeout(300);
  337 |     const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  338 |     expect(mobileOverflow).toBe(false);
  339 |   });
  340 | 
  341 |   test('[TC-AUTH-B1-024] Accessibility (<label for>) & Tương tác "Quên mật khẩu?" trên /login', async ({ page }) => {
  342 |     await page.goto('/login', { waitUntil: 'networkidle' });
  343 | 
  344 |     const labelBoundCount = await page.getByLabel(/Tên đăng nhập/i).count();
  345 | 
  346 |     const beforeUrl = page.url();
  347 |     await page.getByText('Quên mật khẩu?').click();
  348 |     await page.waitForTimeout(500);
  349 |     const hasDialog = await page
  350 |       .locator('[role="dialog"], .modal-backdrop, .dms-modal-overlay')
  351 |       .isVisible()
  352 |       .catch(() => false);
  353 |     const urlChanged = page.url() !== beforeUrl;
  354 | 
  355 |     if (labelBoundCount === 0 || (!hasDialog && !urlChanged)) {
  356 |       await page.screenshot({ path: screenshotPath('BUG-TC-AUTH-B1-024-login-ux-a11y.png'), fullPage: true });
  357 |     }
  358 | 
> 359 |     expect(labelBoundCount, 'Label "Tên đăng nhập / Email" chưa gắn htmlFor/id với <input>').toBeGreaterThan(0);
      |                                                                                              ^ Error: Label "Tên đăng nhập / Email" chưa gắn htmlFor/id với <input>
  360 |     expect(hasDialog || urlChanged, '"Quên mật khẩu?" không mở hộp thoại hay điều hướng hỗ trợ').toBe(true);
  361 |   });
  362 | 
  363 |   test('[TC-AUTH-B1-032] Chống giả mạo localStorage (fake ADMIN user + fake JWT) khi truy cập /admin/users', async ({
  364 |     page,
  365 |   }) => {
  366 |     await page.goto('/login', { waitUntil: 'networkidle' });
  367 |     await page.evaluate(() => {
  368 |       localStorage.setItem('access_token', 'fake.jwt.token.tampered');
  369 |       localStorage.setItem(
  370 |         'current_user',
  371 |         JSON.stringify({
  372 |           id: '1',
  373 |           username: 'fake_admin',
  374 |           roleCode: 'ADMIN',
  375 |           permissions: ['users_roles:manage'],
  376 |         }),
  377 |       );
  378 |     });
  379 | 
  380 |     await page.goto('/admin/users', { waitUntil: 'networkidle' });
  381 |     await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
  382 | 
  383 |     const cleaned = await page.evaluate(() => ({
  384 |       token: localStorage.getItem('access_token'),
  385 |       user: localStorage.getItem('current_user'),
  386 |     }));
  387 |     expect(cleaned.token).toBeNull();
  388 |     expect(cleaned.user).toBeNull();
  389 |   });
  390 | 
  391 |   test('[TC-AUTH-B1-034] Error Handling: API /api/login trả 500 (mock phía client) hiển thị lỗi & mở khóa nút submit', async ({
  392 |     page,
  393 |   }) => {
  394 |     await page.goto('/login', { waitUntil: 'networkidle' });
  395 |     await page.route('**/api/login', async (route) => {
  396 |       await route.fulfill({
  397 |         status: 500,
  398 |         contentType: 'application/json',
  399 |         body: JSON.stringify({ message: 'Lỗi máy chủ nội bộ (Mock 500)' }),
  400 |       });
  401 |     });
  402 | 
  403 |     await fillAndSubmitLogin(page, 'NVGH001', 'DummyPass123');
  404 |     await expect(page.getByText(/Lỗi máy chủ nội bộ/i)).toBeVisible();
  405 |     await expect(page).toHaveURL(/\/login/);
  406 |     await expect(page.getByRole('button', { name: /Đăng nhập vào hệ thống/i })).toBeEnabled();
  407 |   });
  408 | 
  409 |   test('[TC-AUTH-B1-035] Error Handling: Mất kết nối mạng khi submit /login hiển thị lỗi thân thiện & giữ nguyên input', async ({
  410 |     page,
  411 |   }) => {
  412 |     await page.goto('/login', { waitUntil: 'networkidle' });
  413 |     await page.route('**/api/login', async (route) => {
  414 |       await route.abort('failed');
  415 |     });
  416 | 
  417 |     await fillAndSubmitLogin(page, 'NVGH001', 'DummyPass123');
  418 |     await expect(page.locator('.error-message')).toBeVisible();
  419 |     await expect(page.getByPlaceholder('Ví dụ: admin hoặc user@npp.com')).toHaveValue('NVGH001');
  420 |     await expect(page.getByRole('button', { name: /Đăng nhập vào hệ thống/i })).toBeEnabled();
  421 |   });
  422 | 
  423 |   test('[TC-AUTH-B1-036] Error Handling: Gặp 401 phiên hết hạn + refresh thất bại sẽ tự động đăng xuất sạch về /login', async ({
  424 |     page,
  425 |   }) => {
  426 |     const driver = getRoleAccounts().DRIVER;
  427 |     await page.goto('/login', { waitUntil: 'networkidle' });
  428 |     await fillAndSubmitLogin(page, driver.username, driver.password);
  429 |     await page.waitForURL((u) => !u.pathname.includes('/login'));
  430 | 
  431 |     // Giả lập phiên hết hạn: cả API nghiệp vụ lẫn /auth/refresh đều trả 401 phía client
  432 |     await page.route('**/api/auth/refresh', (route) =>
  433 |       route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Expired' }) }),
  434 |     );
  435 |     await page.route('**/api/delivery-trips**', (route) =>
  436 |       route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) }),
  437 |     );
  438 | 
  439 |     await page.goto('/logistics/delivery-trips', { waitUntil: 'networkidle' });
  440 |     await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
  441 |     const token = await page.evaluate(() => localStorage.getItem('access_token'));
  442 |     expect(token).toBeNull();
  443 |   });
  444 | });
  445 | 
```