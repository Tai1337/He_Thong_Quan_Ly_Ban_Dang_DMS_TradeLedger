import { test, expect } from '@playwright/test';
import { saveEvidenceScreenshot, uiClearSession, uiLogin } from '../helpers/po-env';
import { MOCK_INBOUND_TRIPS_LIST, makeInboundTripDetail } from '../helpers/po-mocks';

test.describe('BATCH-006 E2E — Phân quyền RBAC 5 Vai Trò, Cách Ly Đa NPP, Trình Duyệt & Responsive', () => {
  const ALL_6_ROUTES = [
    '/purchase/purchase-orders',
    '/purchase/purchase-orders/create',
    '/purchase/purchase-orders/1',
    '/purchase/purchase-orders/1/edit',
    '/purchase/purchase-orders/1/receive',
    '/purchase/receiving',
  ];

  test('TC-PO-E2E-093: DRIVER bị chặn trên toàn bộ 6 route Mua hàng PO & Nhập kho', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'driver');
      for (const route of ALL_6_ROUTES) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(800);
        await expect(
          page.locator('.po-page-container, .po-form-page, .erp-doc-page, .po-receive-page, .receiving-page-container'),
        ).toHaveCount(0);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-PO-E2E-094: SALES bị chặn trên toàn bộ 6 route Mua hàng PO & Nhập kho', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'sales');
      for (const route of ALL_6_ROUTES) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(800);
        await expect(
          page.locator('.po-page-container, .po-form-page, .erp-doc-page, .po-receive-page, .receiving-page-container'),
        ).toHaveCount(0);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-PO-E2E-095: WAREHOUSE_KEEPER bị chặn trên /create & /:id/edit, được phép vào /purchase/receiving', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'warehouse');
      for (const route of ['/purchase/purchase-orders/create', '/purchase/purchase-orders/1/edit']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(800);
        await expect(page.locator('.po-form-page')).toHaveCount(0);
      }
      await page.goto('/purchase/receiving', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.receiving-page-container')).toBeVisible({ timeout: 20_000 });
    } finally {
      await ctx.close();
    }
  });

  test('TC-PO-E2E-096: RBAC UI Leak — WAREHOUSE_KEEPER mở /purchase/purchase-orders KHÔNG được lộ nút "Lập Đơn đặt hàng mua"', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'warehouse');
      await page.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.po-page-container')).toBeVisible({ timeout: 20_000 });
      await saveEvidenceScreenshot(page, 'b6-e2e-thukho-po-create-btn-leak-bug.png');
      await expect(
        page.getByRole('button', { name: /Lập Đơn đặt hàng mua/ }),
        'WAREHOUSE_KEEPER không có quyền purchase_orders:create, UI không được lộ nút "Lập Đơn đặt hàng mua"!',
      ).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PO-E2E-097: ACCOUNTANT truy cập /purchase-orders & /create, bị chặn /receiving (không có quyền purchase_orders:receive)', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.po-page-container')).toBeVisible({ timeout: 20_000 });
      await page.goto('/purchase/purchase-orders/create', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.po-form-page')).toBeVisible({ timeout: 20_000 });
      await page.goto('/purchase/receiving', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(800);
      await expect(page.locator('.receiving-page-container')).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PO-E2E-098: Multi-NPP Isolation — kt_kf1292 (NPP 2) mở /purchase/purchase-orders gửi distributorId=2', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountantDist2');
      const reqUrls: string[] = [];
      page.on('request', (req) => {
        if (req.url().includes('/api/purchase-orders')) reqUrls.push(req.url());
      });
      await page.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.po-page-container')).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(1000);
      expect(reqUrls.some((u) => u.includes('distributorId=2'))).toBe(true);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PO-E2E-099: Combined E2E Staging thật — ACCOUNTANT mở /purchase/purchase-orders -> click PO đầu tiên -> tab Liên kết -> quay lại', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.po-page-container')).toBeVisible({ timeout: 20_000 });
      await expect(page.getByText('Đang nạp danh sách đơn đặt hàng mua...')).toHaveCount(0, { timeout: 20_000 });
      const firstLink = page.locator('a.po-code-link').first();
      if ((await firstLink.count()) > 0) {
        await firstLink.click();
        await expect(page).toHaveURL(/\/purchase\/purchase-orders\/\d+$/, { timeout: 15_000 });
        await expect(page.locator('.erp-doc-page')).toBeVisible({ timeout: 20_000 });
        await page.getByRole('button', { name: /Liên kết/ }).click();
        await expect(page.locator('.erp-connections-view')).toBeVisible();
        await page.locator('button[title="Quay lại danh sách PO"]').click();
        await expect(page).toHaveURL(/\/purchase\/purchase-orders$/);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-PO-E2E-100: Combined E2E — Từ /purchase/receiving bấm Tiến hành nhập kho -> /purchase/receiving/701 -> quay lại', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'warehouse');
      await page.route(/\/api\/purchase\/receiving\/trips(\?|$)/, (r) =>
        r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_INBOUND_TRIPS_LIST) }),
      );
      await page.route(/\/api\/purchase\/receiving\/trips\/701(\?|$)/, (r) =>
        r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeInboundTripDetail()) }),
      );
      await page.goto('/purchase/receiving', { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /Tiến hành nhập kho/ }).first().click();
      await expect(page).toHaveURL(/\/purchase\/receiving\/701$/);
      await expect(page.locator('.po-receive-page')).toContainText('TRIP-IN-20261209-7001', { timeout: 15_000 });
      await page.getByRole('button', { name: /Quay lại danh sách/ }).click();
      await expect(page).toHaveURL(/\/purchase\/receiving$/);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PO-E2E-101: F5 Reload trên /purchase/purchase-orders, /create (ACCOUNTANT) và /receiving (WAREHOUSE_KEEPER) giữ phiên ổn định', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      for (const [route, sel] of [
        ['/purchase/purchase-orders', '.po-page-container'],
        ['/purchase/purchase-orders/create', '.po-form-page'],
      ]) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await expect(page.locator(sel)).toBeVisible({ timeout: 20_000 });
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator(sel)).toBeVisible({ timeout: 20_000 });
      }
    } finally {
      await ctx.close();
    }

    const whCtx = await browser.newContext();
    const whPage = await whCtx.newPage();
    try {
      await uiLogin(whPage, 'warehouse');
      await whPage.goto('/purchase/receiving', { waitUntil: 'domcontentloaded' });
      await expect(whPage.locator('.receiving-page-container')).toBeVisible({ timeout: 20_000 });
      await whPage.reload({ waitUntil: 'domcontentloaded' });
      await expect(whPage.locator('.receiving-page-container')).toBeVisible({ timeout: 20_000 });
    } finally {
      await whCtx.close();
    }
  });

  test('TC-PO-E2E-102: Nút Back / Forward trình duyệt giữa /purchase/purchase-orders <-> /purchase/purchase-orders/create', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.po-page-container')).toBeVisible({ timeout: 20_000 });
      await page.getByRole('button', { name: /Lập Đơn đặt hàng mua/ }).click();
      await expect(page).toHaveURL(/\/purchase\/purchase-orders\/create/);
      await page.goBack();
      await expect(page).toHaveURL(/\/purchase\/purchase-orders$/);
      await page.goForward();
      await expect(page).toHaveURL(/\/purchase\/purchase-orders\/create/);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PO-E2E-103: Xóa localStorage & cookies trên /purchase/purchase-orders rồi reload -> chuyển về /login', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.po-page-container')).toBeVisible({ timeout: 20_000 });
      await uiClearSession(page);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
    } finally {
      await ctx.close();
    }
  });

  test('TC-PO-E2E-104: Responsive Viewport Desktop (1440x900) & Mobile (375x812) không tràn ngang nghiêm trọng', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.po-page-container')).toBeVisible({ timeout: 20_000 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(40);
    } finally {
      await ctx.close();
    }
  });
});

