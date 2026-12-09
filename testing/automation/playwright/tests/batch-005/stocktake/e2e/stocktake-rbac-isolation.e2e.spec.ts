import { test, expect } from '@playwright/test';
import {
  saveEvidenceScreenshot,
  uiClearSession,
  uiLogin,
} from '../helpers/st-env';
import { makeCountDetail } from '../helpers/st-mocks';

test.describe('BATCH-005 E2E — Phân quyền RBAC 5 Vai Trò, Cách Ly Đa NPP, Trình Duyệt & Responsive', () => {
  test('TC-ST-E2E-069: DRIVER bị chặn trên cả 4 route Kiểm kê', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'driver');
      for (const route of ['/inventory/counts', '/inventory/counts/1', '/warehouse/stocktake', '/warehouse/stocktake/1']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(700);
        await expect(page.locator('.inventory-count-erp-page, .count-detail-container, .wh-stocktake-detail')).toHaveCount(0);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-ST-E2E-070: SALES bị chặn trên cả 4 route Kiểm kê (không có inventory_counts:view)', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'sales');
      for (const route of ['/inventory/counts', '/inventory/counts/1', '/warehouse/stocktake', '/warehouse/stocktake/1']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(700);
        await expect(page.locator('.inventory-count-erp-page, .count-detail-container, .wh-stocktake-detail')).toHaveCount(0);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-ST-E2E-071: ACCOUNTANT bị chặn trên không gian Thủ kho (/warehouse/stocktake & /:id)', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      for (const route of ['/warehouse/stocktake', '/warehouse/stocktake/1']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(1000);
        await expect(page.locator('.wh-stocktake-page, .wh-stocktake-detail')).toHaveCount(0);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-ST-E2E-072: WAREHOUSE_KEEPER mở /inventory/counts KHÔNG được lộ nút "Mở Phiếu Kiểm Kê Mới" (backend trả 403)', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'warehouse');
      await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.inventory-count-erp-page')).toBeVisible({ timeout: 20_000 });
      await saveEvidenceScreenshot(page, 'b5-e2e-thukho-counts-create-btn-bug.png');
      await expect(
        page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ }),
        'WAREHOUSE_KEEPER không có quyền inventory_counts:create (POST trả 403), UI không được lộ nút Mở Phiếu Kiểm Kê Mới!',
      ).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-ST-E2E-073: ADMIN truy cập được đầy đủ cả 4 màn hình (Quản trị & Thủ kho)', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'admin');
      for (const item of [
        { route: '/inventory/counts', sel: '.inventory-count-erp-page' },
        { route: '/inventory/counts/1', sel: '.count-detail-container' },
        { route: '/warehouse/stocktake', sel: '.inventory-count-erp-page' },
        { route: '/warehouse/stocktake/1', sel: '.wh-stocktake-detail' },
      ]) {
        await page.goto(item.route, { waitUntil: 'domcontentloaded' });
        await expect(page.locator(item.sel)).toBeVisible({ timeout: 20_000 });
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-ST-E2E-074: Cách ly đa NPP trên UI — kt_kf1292 (NPP 2) KHÔNG thấy KK-202611-9001 & dropdown Kho không chứa KHO-TEST (NPP 1)', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountantDist2');
      await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.inventory-count-erp-page')).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(1000);
      await expect(page.locator('.inventory-count-erp-page')).not.toContainText('KK-202611-9001');
      const whSelectText = (await page.locator('.erp-filter-select').first().textContent()) || '';
      await saveEvidenceScreenshot(page, 'b5-e2e-npp2-counts-hardcoded-wh-bug.png');
      expect(
        whSelectText,
        'InventoryCountList.jsx đang hardcode getWarehouses(1) khiến NPP 2 thấy kho của NPP 1 trong dropdown!',
      ).not.toContain('Kho Hàng NPP Test');
    } finally {
      await ctx.close();
    }
  });

  test('TC-ST-E2E-075: Combined E2E — Từ /inventory/counts click KK-202611-9001 -> chi tiết -> bấm quay lại danh sách', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
      await page.locator('.erp-count-code', { hasText: 'KK-202611-9001' }).click();
      await expect(page).toHaveURL(/\/inventory\/counts\/1/);
      await expect(page.locator('h1.doc-code')).toContainText('KK-202611-9001', { timeout: 20_000 });
      await page.locator('.btn-back-nav').click();
      await expect(page).toHaveURL(/\/inventory\/counts$/);
    } finally {
      await ctx.close();
    }
  });

  test('TC-ST-E2E-076: Nút Back / Forward trình duyệt giữa /inventory/counts <-> /inventory/counts/1', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.erp-count-code', { hasText: 'KK-202611-9001' })).toBeVisible({ timeout: 20_000 });
      await page.locator('.erp-count-code', { hasText: 'KK-202611-9001' }).click();
      await expect(page).toHaveURL(/\/inventory\/counts\/1/, { timeout: 15_000 });
      await expect(page.locator('h1.doc-code')).toBeVisible({ timeout: 20_000 });
      await page.goBack();
      await expect(page).toHaveURL(/\/inventory\/counts$/, { timeout: 15_000 });
      await page.goForward();
      await expect(page).toHaveURL(/\/inventory\/counts\/1/, { timeout: 15_000 });
    } finally {
      await ctx.close();
    }
  });

  test('TC-ST-E2E-077: Xóa localStorage trên /inventory/counts rồi reload -> chuyển về /login', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.inventory-count-erp-page')).toBeVisible({ timeout: 20_000 });
      await uiClearSession(page);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
    } finally {
      await ctx.close();
    }
  });

  test('TC-ST-E2E-078: Không có lỗi runtime JS (pageerror) trên cả 4 route Kiểm kê', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await uiLogin(page, 'admin');
      for (const route of ['/inventory/counts', '/inventory/counts/1', '/warehouse/stocktake', '/warehouse/stocktake/1']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(800);
      }
      expect(errors).toEqual([]);
    } finally {
      await ctx.close();
    }
  });

  test('TC-ST-E2E-079: Responsive Tablet (768x1024) trên /inventory/counts & /warehouse/stocktake/1', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 768, height: 1024 } });
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'admin');
      await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ })).toBeVisible({ timeout: 20_000 });
      await page.goto('/warehouse/stocktake/1', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.wh-stocktake-detail')).toBeVisible({ timeout: 20_000 });
    } finally {
      await ctx.close();
    }
  });

  test('TC-ST-E2E-080: Thao tác bàn phím Tab & Copy/Paste (Ctrl+C/Ctrl+V) trên trang Chi tiết Kiểm kê', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.route(/\/api\/inventory\/counts\/901(\?|$)/, (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeCountDetail()) }),
      );
      await page.goto('/inventory/counts/901', { waitUntil: 'domcontentloaded' });
      const searchIn = page.locator('.search-in-table input');
      const notesTa = page.locator('.general-notes-box textarea');
      await expect(notesTa).toBeVisible({ timeout: 20_000 });

      await searchIn.fill('Ghi chu copy QA');
      await searchIn.click();
      await page.keyboard.press('Control+A');
      await page.keyboard.press('Control+C');
      await notesTa.click();
      await page.keyboard.press('Control+A');
      await page.keyboard.press('Control+V');
      await expect(notesTa).toHaveValue('Ghi chu copy QA');
    } finally {
      await ctx.close();
    }
  });
});

