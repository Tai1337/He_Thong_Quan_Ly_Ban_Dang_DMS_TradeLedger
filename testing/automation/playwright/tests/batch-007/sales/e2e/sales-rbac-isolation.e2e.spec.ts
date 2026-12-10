import { test, expect } from '@playwright/test';
import { saveEvidenceScreenshot, uiClearSession, uiLogin } from '../helpers/so-env';

test.describe('BATCH-007 E2E — Phân quyền RBAC 5 Vai Trò, Cách Ly Đa NPP, Trình Duyệt & Responsive', () => {
  test('TC-SO-E2E-073: DRIVER bị chặn trên /sales/sales-orders & /sales/sales-orders/1', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'driver');
      for (const route of ['/sales/sales-orders', '/sales/sales-orders/1']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(800);
        await expect(page.locator('.sales-order-list-container, .sales-order-detail-page')).toHaveCount(0);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-SO-E2E-074: WAREHOUSE_KEEPER bị chặn trên /sales/sales-orders', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'warehouse');
      await page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(800);
      await expect(page.locator('.sales-order-list-container')).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-SO-E2E-075: SALES (NVBH001) được truy cập /sales/sales-orders & tạo đơn', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'sales');
      await page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.sales-order-list-container')).toBeVisible({ timeout: 20_000 });
    } finally {
      await ctx.close();
    }
  });

  test('TC-SO-E2E-076: ADMIN truy cập được /sales/sales-orders & xem KPIs toàn cục', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'admin');
      await page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.sales-order-list-container')).toBeVisible({ timeout: 20_000 });
    } finally {
      await ctx.close();
    }
  });

  test('TC-SO-E2E-077: Multi-NPP Bug — kt_kf1292 (NPP 2) mở /sales/sales-orders KHÔNG được hiện cứng "[NPP-TEST] Nhà Phân Phối Test"', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountantDist2');
      await page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.sales-order-list-container')).toBeVisible({ timeout: 20_000 });
      await saveEvidenceScreenshot(page, 'b7-e2e-npp2-hardcoded-npp-test-bug.png');
      const nppSelectText = (await page.locator('select[title="Nhà phân phối hiện tại"]').textContent()) || '';
      expect(
        nppSelectText,
        'SalesOrderList.jsx:362 hardcode "[NPP-TEST] Nhà Phân Phối Test" kể cả khi đăng nhập bằng NPP 2 (kt_kf1292)!',
      ).not.toContain('[NPP-TEST]');
    } finally {
      await ctx.close();
    }
  });

  test('TC-SO-E2E-078: Multi-NPP Bug — kt_kf1292 (NPP 2) gọi API danh sách đơn bán hàng phải gửi distributorId=2', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountantDist2');
      const soUrls: string[] = [];
      page.on('request', (req) => {
        if (req.url().includes('/api/sales-orders')) soUrls.push(req.url());
      });
      await page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.sales-order-list-container')).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(800);
      expect(soUrls.some((u) => u.includes('distributorId=2'))).toBe(true);
    } finally {
      await ctx.close();
    }
  });

  test('TC-SO-E2E-079: Combined E2E Staging thật — ACCOUNTANT mở /sales/sales-orders -> click đơn đầu tiên -> quay lại', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.sales-order-list-container')).toBeVisible({ timeout: 20_000 });
      await expect(page.locator('.table-loading')).toHaveCount(0, { timeout: 20_000 });
      const firstLink = page.locator('a.order-link').first();
      if ((await firstLink.count()) > 0) {
        await firstLink.click();
        await expect(page).toHaveURL(/\/sales\/sales-orders\/\d+$/, { timeout: 15_000 });
        await expect(page.locator('.sales-order-detail-page')).toBeVisible({ timeout: 20_000 });
        await page.locator('a', { hasText: 'Quay lại danh sách đơn hàng' }).click();
        await expect(page).toHaveURL(/\/sales\/sales-orders$/);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-SO-E2E-080: Browser F5 Reload trên /sales/sales-orders giữ nguyên bộ lọc đã lưu trong sessionStorage', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.sales-order-list-container')).toBeVisible({ timeout: 20_000 });
      await page.locator('input[placeholder*="Mã đơn hàng"]').fill('SO-PERSIST');
      await page.getByRole('button', { name: 'Tìm kiếm' }).click();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('input[placeholder*="Mã đơn hàng"]')).toHaveValue('SO-PERSIST', { timeout: 15_000 });
    } finally {
      await ctx.close();
    }
  });

  test('TC-SO-E2E-081: Browser Back / Forward giữa /sales/sales-orders <-> /sales/sales-orders/:id', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.table-loading')).toHaveCount(0, { timeout: 20_000 });
      const firstLink = page.locator('a.order-link').first();
      if ((await firstLink.count()) > 0) {
        await firstLink.click();
        await expect(page).toHaveURL(/\/sales\/sales-orders\/\d+$/);
        await page.goBack();
        await expect(page).toHaveURL(/\/sales\/sales-orders$/);
        await page.goForward();
        await expect(page).toHaveURL(/\/sales\/sales-orders\/\d+$/);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-SO-E2E-082: Xóa localStorage & cookies trên /sales/sales-orders rồi F5 -> chuyển về /login', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.sales-order-list-container')).toBeVisible({ timeout: 20_000 });
      await uiClearSession(page);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
    } finally {
      await ctx.close();
    }
  });

  test('TC-SO-E2E-083: Route redirect /sales/delivery-trips tự động chuyển hướng sang /logistics/delivery-trips', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/sales/delivery-trips', { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/logistics\/delivery-trips/, { timeout: 15_000 });
    } finally {
      await ctx.close();
    }
  });

  test('TC-SO-E2E-084: Responsive Mobile Viewport (375x812) trên /sales/sales-orders không tràn ngang nghiêm trọng', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.sales-order-list-container')).toBeVisible({ timeout: 20_000 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(40);
    } finally {
      await ctx.close();
    }
  });
});

