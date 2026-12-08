import { test, expect, Page } from '@playwright/test';
import { uiLogin, uiClearSession, saveEvidenceScreenshot } from '../helpers/b3-env';

test.describe('BATCH-003 E2E — Không gian làm việc Thủ kho (/warehouse) — 12 TCs', () => {
  let page: Page;
  const pageErrors: string[] = [];

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await uiLogin(page, 'warehouse');
    await page.waitForURL(/\/warehouse/, { timeout: 25_000 });
    await page.waitForLoadState('networkidle');
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  test('TC-B3-E2E-015: Default State /warehouse (THUKHO001) — tiêu đề, 4 KPI, 2 bảng & khung Thông báo gần đây', async () => {
    await expect(page.locator('h1')).toContainText('Không Gian Làm Việc Thủ Kho');
    await expect(page.locator('.erp-kpi-card')).toHaveCount(4);
    await expect(page.locator('.wh-erp-section-card')).toHaveCount(3);
    await expect(page.locator('body')).toContainText('Phiếu kiểm kê cần xử lý');
    await expect(page.locator('body')).toContainText('Chuyến xe chờ xuất kho');
    await expect(page.locator('body')).toContainText('Thông báo gần đây');
    expect(pageErrors).toEqual([]);
  });

  test('TC-B3-E2E-016: 4 thẻ KPI hiển thị số nguyên >= 0 hợp lệ', async () => {
    const vals = await page.locator('.erp-kpi-value').allInnerTexts();
    expect(vals.length).toBe(4);
    for (const v of vals) {
      const n = Number(v.trim());
      expect(Number.isInteger(n) && n >= 0, `KPI value không hợp lệ: "${v}"`).toBe(true);
    }
  });

  test('TC-B3-E2E-017: Click lần lượt 4 thẻ KPI điều hướng đúng route lọc tương ứng', async () => {
    const expectedUrls = [
      '/warehouse/stocktake?status=REJECTED',
      '/warehouse/stocktake?status=DRAFT',
      '/warehouse/stocktake?status=WAITING_APPROVAL',
      '/warehouse/delivery',
    ];
    for (let i = 0; i < 4; i += 1) {
      await page.goto('/warehouse', { waitUntil: 'networkidle' });
      await page.locator('.erp-kpi-card').nth(i).click();
      await page.waitForURL((u) => (u.pathname + u.search).includes(expectedUrls[i]), { timeout: 15_000 });
    }
    await page.goto('/warehouse', { waitUntil: 'networkidle' });
  });

  test('TC-B3-E2E-018: Các nút Header & "Xem tất cả" điều hướng đúng route không broken link', async () => {
    await page.locator('button', { hasText: 'Yêu cầu xuất kho' }).click();
    await expect(page).toHaveURL(/\/warehouse\/delivery/);

    await page.goto('/warehouse', { waitUntil: 'networkidle' });
    await page.locator('button', { hasText: 'Tất cả thông báo' }).click();
    await expect(page).toHaveURL(/\/warehouse\/notifications/);

    await page.goto('/warehouse', { waitUntil: 'networkidle' });
  });

  test('TC-B3-E2E-019: Mock bảng Phiếu kiểm kê (REJECTED/DRAFT), Chuyến xe chờ xuất & Thông báo hiển thị badge chính xác', async () => {
    await page.route('**/api/inventory/counts**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [
            { id: '701', countCode: 'KK-MOCK-REJ', status: 'REJECTED', warehouse: { name: 'Kho Test 1' } },
            { id: '702', countCode: 'KK-MOCK-DFT', status: 'DRAFT', warehouse: { name: 'Kho Test 1' } },
          ],
        }),
      }),
    );
    await page.route('**/api/delivery-trips**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [
            { id: '801', tripCode: 'CX-MOCK-01', licensePlate: '51C-999.99', ordersCount: 3, totalPackagesCount: 45 },
          ],
        }),
      }),
    );
    await page.route('**/api/notifications**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          total: 1,
          unreadCount: 1,
          data: [
            {
              id: '9901',
              title: 'Phiếu KK-MOCK-REJ bị từ chối',
              body: 'Vui lòng đếm lại lô 001',
              isRead: false,
              navigateTo: '/warehouse/stocktake',
              createdAt: new Date().toISOString(),
            },
          ],
        }),
      }),
    );

    try {
      await page.reload({ waitUntil: 'networkidle' });
      await expect(page.locator('.erp-kpi-card').nth(0)).toContainText('Cần sửa ngay');
      await expect(page.locator('body')).toContainText('KK-MOCK-REJ');
      await expect(page.locator('body')).toContainText('Bị từ chối');
      await expect(page.locator('body')).toContainText('CX-MOCK-01');
      await expect(page.locator('body')).toContainText('Chờ xuất kho');
      await expect(page.locator('.wh-list-item.unread')).toContainText('Phiếu KK-MOCK-REJ bị từ chối');
    } finally {
      await page.unroute('**/api/inventory/counts**');
      await page.unroute('**/api/delivery-trips**');
      await page.unroute('**/api/notifications**');
    }
  });

  test('TC-B3-E2E-020: Click thông báo chưa đọc trên /warehouse gửi PATCH /read (Mock) & điều hướng tới navigateTo', async () => {
    let readId = '';
    await page.route('**/api/notifications?*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          total: 1,
          unreadCount: 1,
          data: [
            {
              id: '9901',
              title: 'Thông báo kiểm kho mới',
              body: 'Mở danh sách kiểm kho',
              isRead: false,
              navigateTo: '/warehouse/stocktake',
              createdAt: new Date().toISOString(),
            },
          ],
        }),
      }),
    );
    await page.route('**/api/notifications/9901/read', (route) => {
      readId = '9901';
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: '9901', isRead: true }),
      });
    });

    try {
      await page.goto('/warehouse', { waitUntil: 'networkidle' });
      await page.locator('.wh-list-item.unread').first().click();
      await page.waitForURL(/\/warehouse\/stocktake/, { timeout: 15_000 });
      expect(readId).toBe('9901');
    } finally {
      await page.unroute('**/api/notifications?*');
      await page.unroute('**/api/notifications/9901/read');
    }
  });

  test('TC-B3-E2E-021: Trạng thái rỗng (Empty State) hiển thị đủ 3 thông báo trống rõ ràng', async () => {
    await page.route('**/api/inventory/counts**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) }),
    );
    await page.route('**/api/delivery-trips**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) }),
    );
    await page.route('**/api/notifications**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [], total: 0, unreadCount: 0 }),
      }),
    );

    try {
      await page.goto('/warehouse', { waitUntil: 'networkidle' });
      await expect(page.locator('body')).toContainText('Không có phiếu kiểm kê nào cần thực hiện ngay');
      await expect(page.locator('body')).toContainText('Hiện chưa có chuyến xe nào chờ xuất hàng');
      await expect(page.locator('body')).toContainText('Chưa có thông báo nào.');
    } finally {
      await page.unroute('**/api/inventory/counts**');
      await page.unroute('**/api/delivery-trips**');
      await page.unroute('**/api/notifications**');
    }
  });

  test('TC-B3-E2E-022: Error Handling HTTP 500 khi tải dữ liệu /warehouse hiển thị banner lỗi, không crash trắng', async () => {
    await page.route('**/api/inventory/counts**', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Simulated Warehouse 500' }),
      }),
    );
    try {
      await page.goto('/warehouse', { waitUntil: 'networkidle' });
      await expect(page.locator('.create-modal-error')).toBeVisible({ timeout: 15_000 });
    } finally {
      await page.unroute('**/api/inventory/counts**');
    }
  });

  test('TC-B3-E2E-023: Nhấn F5 (Refresh) tại /warehouse duy trì phiên Thủ kho & hiển thị lại 4 KPI', async () => {
    await page.goto('/warehouse', { waitUntil: 'networkidle' });
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/warehouse/);
    await expect(page.locator('.erp-kpi-card')).toHaveCount(4);
  });

  test('TC-B3-E2E-026: Responsive /warehouse trên Desktop (1440x900) & Mobile (390x844)', async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/warehouse', { waitUntil: 'networkidle' });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    ).toBeLessThanOrEqual(40);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(mobileOverflow).toBeLessThanOrEqual(40);
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test('TC-B3-E2E-024: ADMIN chọn NPP 2 trên Header Switcher rồi mở /warehouse phải gọi API với distributorId=2 (không hardcode 1)', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    try {
      await uiLogin(p, 'admin');
      await p.goto('/', { waitUntil: 'networkidle' });
      await p.locator('.dms-dist-switcher select').selectOption('2');

      const countsUrls: string[] = [];
      p.on('request', (req) => {
        if (req.url().includes('/api/inventory/counts')) countsUrls.push(req.url());
      });

      await p.goto('/warehouse', { waitUntil: 'networkidle' });
      await p.waitForTimeout(500);
      const usedDist2 = countsUrls.some((u) => u.includes('distributorId=2'));
      if (!usedDist2) {
        await saveEvidenceScreenshot(p, 'BUG-TC-B3-E2E-024-warehouse-hardcoded-dist1.png');
      }
      expect(
        usedDist2,
        `ADMIN đã chọn NPP 2 trên Header nhưng /warehouse lại gọi ${countsUrls.join(', ')} (hardcode distributorId=1)`,
      ).toBe(true);
    } finally {
      await uiClearSession(p);
      await ctx.close();
    }
  });

  test('TC-B3-E2E-025: RBAC /warehouse — ACCOUNTANT, SALES, DRIVER bị chặn 403 & Anonymous về /login', async ({
    browser,
  }) => {
    // Anonymous
    const anonCtx = await browser.newContext();
    const anonPage = await anonCtx.newPage();
    try {
      await anonPage.goto('/warehouse', { waitUntil: 'domcontentloaded' });
      await expect(anonPage).toHaveURL(/\/login/);
    } finally {
      await anonCtx.close();
    }

    // 3 non-warehouse roles
    for (const rk of ['accountant', 'sales', 'driver'] as const) {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      try {
        await uiLogin(p, rk);
        await p.goto('/warehouse', { waitUntil: 'networkidle' });
        await expect(p.getByText('403 — Không có quyền truy cập')).toBeVisible();
      } finally {
        await uiClearSession(p);
        await ctx.close();
      }
    }
  });
});

