import { test, expect } from '@playwright/test';
import {
  saveEvidenceScreenshot,
  uiClearSession,
  uiLogin,
} from '../helpers/wms-env';

test.describe('BATCH-004 E2E — Phân quyền RBAC, Cách ly Đa NPP, Trình duyệt & Responsive', () => {
  test('TC-WMS-E2E-121: DRIVER bị chặn truy cập /inventory/warehouses, /floor-map, /expiry', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'driver');
      for (const route of ['/inventory/warehouses', '/inventory/floor-map', '/inventory/expiry']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(800);
        await expect(page.locator('.wm-page, .wfm-page, .exp-page')).toHaveCount(0);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-WMS-E2E-122: DRIVER bị chặn truy cập /inventory/adjustments, /transfers, /sales-returns', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'driver');
      for (const route of ['/inventory/adjustments', '/inventory/transfers', '/inventory/sales-returns']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(800);
        await expect(page.locator('.adj-page, .trf-page, .sr-page')).toHaveCount(0);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-WMS-E2E-123: DRIVER bị chặn truy cập /inventory/replenishment, /transactions, /rpt083', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'driver');
      for (const route of ['/inventory/replenishment', '/inventory/transactions', '/inventory/rpt083']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(800);
        await expect(page.locator('.rep-page, .inventory-transactions-page, .rpt083-container')).toHaveCount(0);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-WMS-E2E-124: SALES xem được /warehouses & /expiry nhưng KHÔNG được thấy nút ghi vốn bị backend chặn 403', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'sales');
      await page.goto('/inventory/warehouses', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.wm-page h2')).toBeVisible({ timeout: 20_000 });
      await saveEvidenceScreenshot(page, 'b4-e2e-sales-warehouses-write-btns-bug.png');
      await expect(
        page.getByRole('button', { name: 'Thêm Kho Mới' }),
        'SALES chỉ có quyền xem (POST /warehouses trả 403), UI không được lộ nút Thêm Kho Mới!',
      ).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-WMS-E2E-125: SALES xem được /adjustments & /transfers nhưng KHÔNG được thấy nút Lập Phiếu vốn bị backend chặn 403', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'sales');
      await page.goto('/inventory/adjustments', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.adj-page h2')).toBeVisible({ timeout: 20_000 });
      await expect(
        page.getByRole('button', { name: 'Lập Phiếu Điều Chỉnh' }),
        'SALES bị backend chặn 403 khi POST /adjustments, UI không được lộ nút Lập Phiếu Điều Chỉnh!',
      ).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-WMS-E2E-126: WAREHOUSE_KEEPER truy cập được các màn hình WMS & KHÔNG thấy cột Phê duyệt Admin', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'warehouse');
      for (const item of [
        { route: '/inventory/warehouses', sel: '.wm-page h2' },
        { route: '/inventory/floor-map', sel: '.wfm-page h2' },
        { route: '/inventory/expiry', sel: '.exp-page h2' },
        { route: '/inventory/adjustments', sel: '.adj-page h2' },
        { route: '/inventory/transfers', sel: '.trf-page h2' },
        { route: '/inventory/sales-returns', sel: '.sr-page h2' },
        { route: '/inventory/rpt083', sel: '.rpt083-container h2' },
      ]) {
        await page.goto(item.route, { waitUntil: 'domcontentloaded' });
        await expect(page.locator(item.sel)).toBeVisible({ timeout: 20_000 });
      }
      await page.goto('/inventory/adjustments', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.adj-btn-ok')).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-WMS-E2E-127: Cách ly UI đa NPP — kt_kf1292 (NPP 2) chỉ thấy kho G-10KF1292, KHÔNG thấy KHO-TEST (NPP 1)', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountantDist2');
      await page.goto('/inventory/warehouses', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('table.dms-ledger-table').last()).toContainText('G-10KF1292', { timeout: 20_000 });
      await expect(page.locator('table.dms-ledger-table').last()).not.toContainText('KHO-TEST');
    } finally {
      await ctx.close();
    }
  });

  test('TC-WMS-E2E-128: Cách ly UI đa NPP — kt_kf1292 (NPP 2) mở /inventory/rpt083 hiện đúng NPP 2, không hiện [NPP-TEST]', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountantDist2');
      await page.goto('/inventory/rpt083', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.rpt083-filter-grid select').first()).toBeVisible({ timeout: 20_000 });
      const distText = await page.locator('.rpt083-filter-grid select').first().textContent();
      expect(distText || '').not.toContain('NPP-TEST');
    } finally {
      await ctx.close();
    }
  });

  test('TC-WMS-E2E-129: HQ ADMIN mở /inventory/rpt083 không được hardcode cứng [NPP-TEST] Nhà Phân Phối Test', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'admin');
      await page.goto('/inventory/rpt083', { waitUntil: 'domcontentloaded' });
      const distSel = page.locator('.rpt083-filter-grid select').first();
      await expect(distSel).toBeVisible({ timeout: 20_000 });
      await saveEvidenceScreenshot(page, 'b4-e2e-admin-rpt083-hardcoded-npp-bug.png');
      const distText = (await distSel.textContent()) || '';
      const isDisabled = await distSel.isDisabled();
      expect(
        isDisabled && distText.includes('NPP-TEST'),
        'HQ ADMIN (distributorId=null) không được bị khóa cứng vào "[NPP-TEST] Nhà Phân Phối Test" trên RPT-083!',
      ).toBe(false);
    } finally {
      await ctx.close();
    }
  });

  test('TC-WMS-E2E-130: Combined E2E — Từ /inventory/warehouses bấm Sơ đồ 2D chuyển sang /floor-map?warehouseId=1 đúng kho', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/inventory/warehouses', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.wm-row-btns a', { hasText: 'Sơ đồ 2D' }).first()).toBeVisible({ timeout: 20_000 });
      await page.locator('.wm-row-btns a', { hasText: 'Sơ đồ 2D' }).first().click();
      await expect(page).toHaveURL(/\/inventory\/floor-map\?warehouseId=1/);
      await expect(page.locator('.wfm-wh-select')).toHaveValue('1', { timeout: 15_000 });
    } finally {
      await ctx.close();
    }
  });

  test('TC-WMS-E2E-131: Nút Back / Forward trình duyệt qua chuỗi trang WMS không màn hình trắng', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/inventory/warehouses', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.wm-page h2')).toBeVisible({ timeout: 20_000 });
      await page.goto('/inventory/expiry', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.exp-page h2')).toBeVisible({ timeout: 20_000 });
      await page.goto('/inventory/rpt083', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.rpt083-container h2')).toBeVisible({ timeout: 20_000 });

      await page.goBack();
      await expect(page).toHaveURL(/\/inventory\/expiry/);
      await expect(page.locator('.exp-page h2')).toBeVisible();

      await page.goBack();
      await expect(page).toHaveURL(/\/inventory\/warehouses/);
      await expect(page.locator('.wm-page h2')).toBeVisible();

      await page.goForward();
      await expect(page).toHaveURL(/\/inventory\/expiry/);
    } finally {
      await ctx.close();
    }
  });

  test('TC-WMS-E2E-132: Xóa localStorage (access_token) trên /inventory/warehouses rồi reload chuyển về /login', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/inventory/warehouses', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.wm-page h2')).toBeVisible({ timeout: 20_000 });

      await uiClearSession(page);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
    } finally {
      await ctx.close();
    }
  });

  test('TC-WMS-E2E-133: Kiểm tra không có lỗi runtime JS (pageerror) trên toàn bộ 9 màn hình WMS', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    try {
      await uiLogin(page, 'accountant');
      const routes = [
        '/inventory/warehouses',
        '/inventory/floor-map',
        '/inventory/expiry',
        '/inventory/adjustments',
        '/inventory/transfers',
        '/inventory/sales-returns',
        '/inventory/replenishment',
        '/inventory/transactions',
        '/inventory/rpt083',
      ];
      for (const r of routes) {
        await page.goto(r, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('h2').first()).toBeVisible({ timeout: 20_000 });
      }
      expect(pageErrors, `Phát hiện pageerror trên các trang WMS: ${pageErrors.join(' | ')}`).toEqual([]);
    } finally {
      await ctx.close();
    }
  });

  test('TC-WMS-E2E-134: Responsive Tablet (768x1024) trên warehouses, floor-map & rpt083 vẫn hiển thị nút chính', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 768, height: 1024 } });
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/inventory/warehouses', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('button', { name: 'Thêm Kho Mới' })).toBeVisible({ timeout: 20_000 });

      await page.goto('/inventory/floor-map', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.wfm-wh-select')).toBeVisible({ timeout: 20_000 });

      await page.goto('/inventory/rpt083', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('button', { name: 'Xuất Excel' })).toBeVisible({ timeout: 20_000 });
    } finally {
      await ctx.close();
    }
  });
});

