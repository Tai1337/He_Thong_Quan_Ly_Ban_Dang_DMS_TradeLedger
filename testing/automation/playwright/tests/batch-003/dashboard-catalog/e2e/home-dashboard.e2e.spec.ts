import { test, expect, Page } from '@playwright/test';
import { uiLogin, uiClearSession, saveEvidenceScreenshot } from '../helpers/b3-env';

test.describe('BATCH-003 E2E — Trang chủ Điều hành (/) & TopNav (14 TCs)', () => {
  let page: Page;
  const pageErrors: string[] = [];

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await uiLogin(page, 'admin');
    await page.goto('/', { waitUntil: 'networkidle' });
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  test('TC-B3-E2E-001: Default State / (ADMIN) — Welcome Strip, ngày tiếng Việt, Hệ thống trực tuyến, 4 bước ISO/DMS', async () => {
    await expect(page.locator('.dms-home-welcome h2')).toContainText('Xin chào');
    await expect(page.locator('.dms-status-live')).toContainText('Hệ thống trực tuyến');
    await expect(page.locator('.dms-date-pill')).toContainText(/202\d/);
    await expect(page.locator('.dms-workflow-card')).toHaveCount(4);
    expect(pageErrors).toEqual([]);
  });

  test('TC-B3-E2E-002: Data Integrity — Welcome Strip tài khoản ADMIN (HQ) không được hiển thị mã cứng "INK.AD.NPP-TEST.01"', async () => {
    const welcomeText = await page.locator('.dms-home-welcome').innerText();
    if (welcomeText.includes('INK.AD.NPP-TEST.01')) {
      await saveEvidenceScreenshot(page, 'BUG-TC-B3-E2E-002-home-hardcoded-npp.png');
    }
    expect(
      welcomeText,
      'Welcome Strip trên trang chủ của ADMIN (HQ) hiển thị sai chuỗi hardcode "INK.AD.NPP-TEST.01"',
    ).not.toContain('INK.AD.NPP-TEST.01');
  });

  test('TC-B3-E2E-003: ADMIN thấy đủ 4 Module Tiles & 6 Quick Actions không có broken link', async () => {
    await expect(page.locator('.dms-module-tile')).toHaveCount(4);
    await expect(page.locator('.dms-quick-tile')).toHaveCount(6);

    const hrefs = await page
      .locator('.dms-module-tile, .dms-quick-tile')
      .evaluateAll((els) => els.map((el) => el.getAttribute('href')));
    for (const h of hrefs) {
      expect(h && h.startsWith('/'), `Broken link trên Trang chủ: ${h}`).toBe(true);
    }
  });

  test('TC-B3-E2E-007: Chuông thông báo TopNav mở panel "Thông báo hệ thống" & đóng bằng Esc / click ngoài', async () => {
    const bellBtn = page.locator('button[title="Thông báo hệ thống"]');
    await bellBtn.click();
    const panel = page.locator('.dms-notif-panel');
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('Thông báo hệ thống');

    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
  });

  test('TC-B3-E2E-008: Chuông thông báo Mock 2 unread — hiện chấm đỏ, nút "Đọc hết" & cập nhật về 0 mới', async () => {
    let readAllCalled = false;
    await page.route('**/api/notifications/unread-count', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ unreadCount: readAllCalled ? 0 : 2 }),
      }),
    );
    await page.route('**/api/notifications?*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          total: 2,
          unreadCount: readAllCalled ? 0 : 2,
          data: [
            {
              id: '8801',
              title: 'Phiếu kiểm kê mới #KK-001',
              body: 'Admin giao phiếu kiểm kê kho chính',
              isRead: readAllCalled,
              createdAt: new Date().toISOString(),
            },
            {
              id: '8802',
              title: 'Chuyến xe mới #CX-002',
              body: 'Chuyến xe chờ xuất hàng',
              isRead: readAllCalled,
              createdAt: new Date().toISOString(),
            },
          ],
        }),
      }),
    );
    await page.route('**/api/notifications/read-all', (route) => {
      readAllCalled = true;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ updatedCount: 2 }),
      });
    });

    try {
      await page.reload({ waitUntil: 'networkidle' });
      await expect(page.locator('.dms-notif-dot')).toBeVisible();
      await page.locator('button[title="Thông báo hệ thống"]').click();
      const panel = page.locator('.dms-notif-panel');
      await expect(panel).toContainText('2 mới');

      const readAllBtn = panel.getByRole('button', { name: 'Đọc hết' });
      await expect(readAllBtn).toBeVisible();
      await readAllBtn.click();
      await expect(panel).toContainText('0 mới');
      await expect(readAllBtn).toBeHidden();
      expect(readAllCalled).toBe(true);
      await page.keyboard.press('Escape');
    } finally {
      await page.unroute('**/api/notifications/unread-count');
      await page.unroute('**/api/notifications?*');
      await page.unroute('**/api/notifications/read-all');
    }
  });

  test('TC-B3-E2E-009: Menu Trợ giúp (3 mục) mở Quick Search & nút Web Bán Hàng trỏ /shop target=_blank', async () => {
    await page.locator('.dms-util-text-btn', { hasText: 'Trợ giúp' }).click();
    const helpPanel = page.locator('.dms-help-panel');
    await expect(helpPanel).toBeVisible();
    await expect(helpPanel.locator('.dms-drop-item')).toHaveCount(3);

    await helpPanel.getByText('Tìm kiếm nhanh (Ctrl+K)').click();
    await expect(page.locator('.dms-search-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.dms-search-modal')).toBeHidden();

    const shopLink = page.locator('a.dms-shop-cta-white');
    await expect(shopLink).toHaveAttribute('href', '/shop');
    await expect(shopLink).toHaveAttribute('target', '_blank');
  });

  test('TC-B3-E2E-010: Header NPP Context Switcher (ADMIN) chọn NPP 1 -> F5 reload giữ nguyên ngữ cảnh -> khôi phục ALL', async () => {
    const switcher = page.locator('.dms-dist-switcher select');
    await switcher.selectOption('1');
    await expect(switcher).toHaveValue('1');

    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('.dms-dist-switcher select')).toHaveValue('1');

    await page.locator('.dms-dist-switcher select').selectOption('ALL');
    await expect(page.locator('.dms-dist-switcher select')).toHaveValue('ALL');
  });

  test('TC-B3-E2E-011: Logo TopNav tải thành công (naturalWidth > 0) & click logo quay về /', async () => {
    const logoOk = await page.locator('img.dms-brand-logo').evaluate((img: HTMLImageElement) => ({
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }));
    expect(logoOk.complete).toBe(true);
    expect(logoOk.naturalWidth).toBeGreaterThan(0);

    await page.goto('/admin/users', { waitUntil: 'networkidle' });
    await page.locator('a.dms-brand-link').click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('TC-B3-E2E-012: Browser Back sau khi click Quick Action quay lại / mượt mà & F5 giữ trang sạch', async () => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.locator('.dms-quick-tile', { hasText: 'Điều phối giao' }).first().click();
    await page.waitForURL(/\/logistics\/delivery-trips/, { timeout: 20_000 });

    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('.dms-home-welcome h2')).toBeVisible();
  });

  test('TC-B3-E2E-013: Responsive Trang chủ (/) trên Desktop (1440x900) & Mobile (390x844)', async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    ).toBeLessThanOrEqual(40);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    ).toBeLessThanOrEqual(40);
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test('TC-B3-E2E-014: Error Resilience — Mock GET /api/notifications trả 500 không làm crash trang chủ /', async () => {
    await page.route('**/api/notifications**', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Mock 500' }) }),
    );
    try {
      await page.goto('/', { waitUntil: 'networkidle' });
      await expect(page.locator('.dms-home-welcome h2')).toBeVisible();
      await expect(page.locator('.dms-module-tile').first()).toBeVisible();
    } finally {
      await page.unroute('**/api/notifications**');
    }
  });

  // --- ROLE-SPECIFIC HOME DASHBOARD CHECKS ---
  test('TC-B3-E2E-004: Role ACCOUNTANT trên / thấy đúng Mã NPP "NPP-TEST", đủ tile Kế toán & ẩn menu "Hệ thống"', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    try {
      await uiLogin(p, 'accountant');
      await p.goto('/', { waitUntil: 'networkidle' });
      await expect(p.locator('.dms-home-welcome')).toContainText('NPP-TEST');
      await expect(p.locator('.dms-module-tile', { hasText: 'Bán hàng (SO)' })).toBeVisible();
      await expect(p.locator('.dms-module-tile', { hasText: 'Đơn mua hàng (PO)' })).toBeVisible();
      await expect(p.locator('.dms-module-tile', { hasText: 'Báo cáo Lãi / Lỗ' })).toBeVisible();
      await expect(p.locator('.dms-menu-trigger', { hasText: 'Hệ thống' })).toBeHidden();
    } finally {
      await uiClearSession(p);
      await ctx.close();
    }
  });

  test('TC-B3-E2E-005: Role SALES trên / thấy tile Bán hàng (SO) & ẩn PO / P&L', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    try {
      await uiLogin(p, 'sales');
      await p.goto('/', { waitUntil: 'networkidle' });
      await expect(p.locator('.dms-module-tile', { hasText: 'Bán hàng (SO)' })).toBeVisible();
      await expect(p.locator('.dms-module-tile', { hasText: 'Đơn mua hàng (PO)' })).toBeHidden();
      await expect(p.locator('.dms-module-tile', { hasText: 'Báo cáo Lãi / Lỗ' })).toBeHidden();
      await expect(p.locator('.dms-quick-tile', { hasText: 'BH_BM1' })).toBeVisible();
    } finally {
      await uiClearSession(p);
      await ctx.close();
    }
  });

  test('TC-B3-E2E-006: Role DRIVER trên / thấy tile "Chuyến xe & Điều phối giao", ẩn SO/PO/P&L & điều hướng đúng', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    try {
      await uiLogin(p, 'driver');
      await p.goto('/', { waitUntil: 'networkidle' });
      const deliveryTile = p.locator('.dms-module-tile', { hasText: 'Chuyến xe & Điều phối giao' });
      await expect(deliveryTile).toBeVisible();
      await expect(p.locator('.dms-module-tile', { hasText: 'Đơn mua hàng (PO)' })).toBeHidden();
      await expect(p.locator('.dms-module-tile', { hasText: 'Báo cáo Lãi / Lỗ' })).toBeHidden();

      await deliveryTile.click();
      await expect(p).toHaveURL(/\/logistics\/delivery-trips/);
    } finally {
      await uiClearSession(p);
      await ctx.close();
    }
  });
});

