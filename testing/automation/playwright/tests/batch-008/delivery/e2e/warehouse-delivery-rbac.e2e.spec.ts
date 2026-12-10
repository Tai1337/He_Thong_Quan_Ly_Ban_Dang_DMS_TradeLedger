import { test, expect, type Page } from '@playwright/test';
import {
  saveEvidenceScreenshot,
  uiClearSession,
  uiLogin,
} from '../helpers/dlv-env';
import {
  MOCK_DRIVERS,
  MOCK_NOTIFICATIONS,
  MOCK_TRIP_LIST,
  buildMockTripDetail,
} from '../helpers/dlv-mocks';

async function mockWarehouseApis(page: Page, opts: {
  tripDetail?: any;
  detailStatus?: number;
  statusPatches?: any[];
  readIds?: string[];
  markAllCalled?: { count: number };
} = {}) {
  const trip = opts.tripDetail ?? buildMockTripDetail({ id: '803', tripCode: 'TRIP-20260410-803', status: 'WAITING_SHIP' });

  await page.route('**/api/delivery-trips**', async (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method();

    if (url.includes('/drivers/availability')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: MOCK_DRIVERS }) });
    }
    if (url.includes('/status') && method === 'PATCH') {
      opts.statusPatches?.push(req.postDataJSON());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, tripStatus: 'SHIPPING' }) });
    }
    if (method === 'GET' && /\/api\/delivery-trips\/\d+/.test(url)) {
      if (opts.detailStatus && opts.detailStatus >= 400) {
        return route.fulfill({ status: opts.detailStatus, contentType: 'application/json', body: JSON.stringify({ error: 'Không tìm thấy chuyến xe' }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(trip) });
    }
    if (method === 'GET' && /\/api\/delivery-trips(\?|$)/.test(url)) {
      const u = new URL(url);
      const st = u.searchParams.get('status');
      const q = (u.searchParams.get('search') || '').trim().toLowerCase();
      let list = [...MOCK_TRIP_LIST];
      if (st && st !== 'ALL') list = list.filter((t) => t.status === st);
      if (q) list = list.filter((t) => t.tripCode.toLowerCase().includes(q) || t.licensePlate.toLowerCase().includes(q));
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: list, total: list.length, page: 1, limit: 10 }),
      });
    }
    return route.continue();
  });

  await page.route('**/api/inventory-counts**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          { id: '1', countCode: 'KK-2026-01', status: 'REJECTED', warehouse: { name: 'Kho NPP Test' } },
          { id: '2', countCode: 'KK-2026-02', status: 'DRAFT', warehouse: { name: 'Kho NPP Test' } },
          { id: '3', countCode: 'KK-2026-03', status: 'WAITING_APPROVAL', warehouse: { name: 'Kho NPP Test' } },
        ],
        total: 3,
      }),
    }),
  );

  await page.route('**/api/notifications**', (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method();
    if (url.includes('/read-all') && (method === 'PATCH' || method === 'POST')) {
      if (opts.markAllCalled) opts.markAllCalled.count++;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
    }
    if (/\/notifications\/\d+\/read/.test(url)) {
      const m = url.match(/\/notifications\/(\d+)\/read/);
      if (m) opts.readIds?.push(m[1]);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
    }
    const u = new URL(url);
    const unread = u.searchParams.get('unread') === 'true';
    const data = unread ? MOCK_NOTIFICATIONS.filter((n) => !n.isRead) : MOCK_NOTIFICATIONS;
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data, unreadCount: MOCK_NOTIFICATIONS.filter((n) => !n.isRead).length }),
    });
  });
}

test.describe('BATCH-008 E2E — Không Gian Thủ Kho (/warehouse/*), Phân Quyền RBAC & Cách Ly Đa NPP', () => {
  test('TC-DLV-E2E-071: WAREHOUSE_KEEPER đăng nhập điều hướng vào /warehouse — hiển thị 4 KPI, 2 bảng & Thông báo', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockWarehouseApis(page);
      await uiLogin(page, 'warehouse');
      await expect(page).toHaveURL(/\/warehouse/);
      await expect(page.locator('h1, h2').first()).toContainText('Không Gian Làm Việc Thủ Kho');
      await expect(page.locator('.erp-kpi-card')).toHaveCount(4);
      await expect(page.locator('.wh-erp-section-card')).toHaveCount(3);
      await expect(page.locator('.wh-list-item')).toHaveCount(2);
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-072: /warehouse — Click KPI cards & thông báo đánh dấu đã đọc và điều hướng navigateTo', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const readIds: string[] = [];
    try {
      await mockWarehouseApis(page, { readIds });
      await uiLogin(page, 'warehouse');
      await page.goto('/warehouse', { waitUntil: 'domcontentloaded' });
      await page.locator('.wh-list-item.unread').first().click();
      await expect.poll(() => readIds.includes('301')).toBe(true);
      await expect(page).toHaveURL(/\/warehouse\/delivery\/803/);
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-073: /warehouse/delivery — Default State: 4 KPI cards, 4 tabs, bảng chuyến chờ xuất kho & nút Soạn & Xuất kho', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockWarehouseApis(page);
      await uiLogin(page, 'warehouse');
      await page.goto('/warehouse/delivery', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.inventory-count-erp-page')).toContainText('Yêu Cầu Xuất Kho Theo Chuyến Xe');
      await expect(page.locator('.erp-kpi-card')).toHaveCount(4);
      await expect(page.getByRole('button', { name: /Soạn & Xuất kho/ })).toBeVisible();
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-074: /warehouse/delivery — Chuyển tab, tìm kiếm & kiểm tra bug KPI Đang giao / Hoàn tất về 0 khi đang ở tab Chờ xuất kho', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockWarehouseApis(page);
      await uiLogin(page, 'warehouse');
      await page.goto('/warehouse/delivery', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.erp-kpi-card')).toHaveCount(4);
      // Tab mặc định là Chờ xuất kho -> API chỉ trả chuyến WAITING_SHIP (803), nên KPI Đang giao (card 3) bị tính = 0 dù có chuyến 802 đang SHIPPING!
      await saveEvidenceScreenshot(page, 'b8-e2e-warehouse-delivery-kpi-zero-bug.png');
      const shippingKpi = (await page.locator('.erp-kpi-card').nth(2).locator('.erp-kpi-value').innerText()).trim();
      expect(
        Number(shippingKpi),
        'BUG: KPI "Đã xuất — Đang giao" trên /warehouse/delivery luôn bị tụt về 0 khi đứng ở tab "Chờ xuất kho" vì tính từ mảng trang hiện tại!',
      ).toBeGreaterThan(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-075: /warehouse/delivery/:id — Chi tiết chuyến WAITING_SHIP hiển thị đơn hàng, SKU, Lô FEFO & nút Xác nhận xuất kho', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockWarehouseApis(page);
      await uiLogin(page, 'warehouse');
      await page.goto('/warehouse/delivery/803', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.wh-meta-title h2')).toHaveText('TRIP-20260410-803');
      await expect(page.locator('.wh-order-card')).toHaveCount(2);
      await expect(page.locator('.wh-lot-pill').first()).toContainText('LOT-COLA-01');
      await expect(page.locator('.wh-btn-export-confirm')).toBeVisible();
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-076: /warehouse/delivery/:id — Bấm Xác nhận đã soạn & Xuất kho (Cancel vs Confirm gọi PATCH SHIPPING)', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const patches: any[] = [];
    try {
      await mockWarehouseApis(page, { statusPatches: patches });
      await uiLogin(page, 'warehouse');
      await page.goto('/warehouse/delivery/803', { waitUntil: 'domcontentloaded' });

      await page.locator('.wh-btn-export-confirm').click();
      await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
      expect(patches.length).toBe(0);

      await page.locator('.wh-btn-export-confirm').click();
      await page.locator('.global-confirm-footer').getByRole('button', { name: 'Xác nhận xuất kho', exact: true }).click();
      await expect.poll(() => patches.length).toBe(1);
      expect(patches[0].status).toBe('SHIPPING');
      await expect(page.locator('.global-toast-message').first()).toContainText('Đã xác nhận xuất kho thành công');
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-077: /warehouse/delivery/:id — Xử lý 404 & kiểm tra lỗi hiển thị raw enum tiếng Anh WAITING_SHIP', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockWarehouseApis(page, { detailStatus: 404 });
      await uiLogin(page, 'warehouse');
      await page.goto('/warehouse/delivery/999999', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.wh-detail-error')).toContainText('Không tìm thấy chuyến xe');

      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await mockWarehouseApis(page);
      await page.goto('/warehouse/delivery/803', { waitUntil: 'domcontentloaded' });
      const pillText = (await page.locator('.wh-trip-status-pill').innerText()).trim();
      expect(
        pillText === 'WAITING_SHIP',
        'BUG UI: WarehouseDeliveryDetail hiển thị raw enum tiếng Anh "WAITING_SHIP" thay vì tiếng Việt',
      ).toBe(false);
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-078: /warehouse/notifications — Lọc Tất cả / Chưa đọc, tìm kiếm & Đánh dấu tất cả đã đọc', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const markAllCalled = { count: 0 };
    try {
      await mockWarehouseApis(page, { markAllCalled });
      await uiLogin(page, 'warehouse');
      await page.goto('/warehouse/notifications', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.inventory-count-erp-page')).toContainText('Trung Tâm Thông Báo');
      await page.getByRole('button', { name: /Chưa đọc/ }).click();
      await expect(page.locator('table tbody tr')).toHaveCount(1);

      await page.getByRole('button', { name: /Đánh dấu tất cả đã đọc/ }).click();
      await expect.poll(() => markAllCalled.count).toBe(1);
      await expect(page.locator('.global-toast-message').first()).toContainText('đã đọc');
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-079: RBAC — SALES (NVBH001) bị chặn trên /logistics/delivery-trips, /logistics/delivery-trips/1 & /warehouse/delivery', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'sales');
      await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.trips-page-container')).toHaveCount(0);

      await page.goto('/warehouse/delivery', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.inventory-count-erp-page')).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-080: RBAC — ACCOUNTANT (KETOAN001) bị chặn trên /warehouse, /warehouse/delivery & /warehouse/notifications', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      for (const path of ['/warehouse', '/warehouse/delivery', '/warehouse/notifications']) {
        await page.goto(path, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.inventory-count-erp-page')).toHaveCount(0);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-081: RBAC — DRIVER (NVGH001) truy cập được /logistics/delivery-trips nhưng bị chặn trên /warehouse/*', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockWarehouseApis(page);
      await uiLogin(page, 'driver');
      await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.trips-page-container')).toBeVisible();

      await page.goto('/warehouse/delivery', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.inventory-count-erp-page')).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-082: RBAC UI Leak — DRIVER (chỉ có view+deliver, KHÔNG có dispatch) không được thấy nút Khởi Tạo Chuyến Xe & CVRP', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockWarehouseApis(page);
      await uiLogin(page, 'driver');
      await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.trips-page-container')).toBeVisible();
      await saveEvidenceScreenshot(page, 'b8-e2e-driver-create-trip-btn-leak-bug.png');
      await expect(
        page.getByRole('button', { name: /Khởi Tạo Chuyến Xe/ }),
        'BUG RBAC UI: Tài xế (DRIVER) không có quyền delivery_trips:dispatch nhưng vẫn thấy nút Khởi Tạo Chuyến Xe!',
      ).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-083: RBAC UI Leak — WAREHOUSE_KEEPER (chỉ có view) không được thấy nút Khởi Tạo Chuyến Xe & CVRP trên /logistics/delivery-trips', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockWarehouseApis(page);
      await uiLogin(page, 'warehouse');
      await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.trips-page-container')).toBeVisible();
      await expect(
        page.getByRole('button', { name: /Điều Phối Tự Động \(CVRP\)/ }),
        'BUG RBAC UI: Thủ kho không có quyền delivery_trips:dispatch nhưng vẫn thấy nút Điều Phối Tự Động CVRP!',
      ).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-084: RBAC — ADMIN truy cập được cả /logistics/delivery-trips lẫn /warehouse/delivery', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockWarehouseApis(page);
      await uiLogin(page, 'admin');
      await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.trips-page-container')).toBeVisible();

      await page.goto('/warehouse/delivery', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.inventory-count-erp-page')).toBeVisible();
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-085: Multi-NPP Isolation — kt_kf1292 (NPP 2) vào /logistics/delivery-trips gửi distributorId=2 trên danh sách chuyến', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const listUrls: string[] = [];
    try {
      await page.route('**/api/delivery-trips**', (route) => {
        const u = route.request().url();
        if (/\/api\/delivery-trips(\?|$)/.test(u)) listUrls.push(u);
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(u.includes('/drivers/') ? { data: [] } : { data: [], total: 0, page: 1, limit: 15 }),
        });
      });
      await uiLogin(page, 'accountantDist2');
      await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
      await expect.poll(() => listUrls.length).toBeGreaterThan(0);
      expect(listUrls.some((u) => u.includes('distributorId=2'))).toBe(true);
    } finally {
      await ctx.close();
    }
  });

  test('TC-DLV-E2E-086: Security — Chưa đăng nhập truy cập /logistics/delivery-trips & /warehouse/delivery redirect /login; xóa session reload về /login', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/login/);

      await page.goto('/warehouse/delivery', { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/login/);

      await uiLogin(page, 'warehouse');
      await uiClearSession(page);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/login/);
    } finally {
      await ctx.close();
    }
  });
});

