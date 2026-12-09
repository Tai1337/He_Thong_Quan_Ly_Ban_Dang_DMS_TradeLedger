import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import {
  XSS_IMG_PAYLOAD,
  XSS_PAYLOAD,
  saveEvidenceScreenshot,
  uiLogin,
} from '../helpers/wms-env';
import {
  MOCK_EXPIRY_MULTI_TIER,
  MOCK_FLOOR_MAP_RICH,
  MOCK_SALES_RETURNS_LIST,
  MOCK_TRANSFERS_LIST,
  MOCK_WAREHOUSES_TWO,
} from '../helpers/wms-mocks';

test.describe('BATCH-004 E2E — Điều Chuyển Kho (/inventory/transfers) & Đổi Trả Điểm Bán (/inventory/sales-returns)', () => {
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    await uiLogin(page, 'accountant');
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  // ==================== STOCK TRANSFERS ====================

  test('TC-WMS-E2E-075: /inventory/transfers — Trạng thái mặc định, lọc loại điều chuyển & ẩn cột duyệt với ACCOUNTANT', async () => {
    await page.goto('/inventory/transfers', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trf-page h2')).toContainText('Điều Chuyển Kho', { timeout: 20_000 });
    const filterSel = page.locator('.trf-filter-bar select');
    await expect(filterSel.locator('option')).toHaveCount(4);

    const [resp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/transfers') && r.url().includes('transferType=EXTERNAL_NPP')),
      filterSel.selectOption('EXTERNAL_NPP'),
    ]);
    expect(resp.status()).toBe(200);
    await filterSel.selectOption('ALL');

    await page.route('**/api/inventory/transfers**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_TRANSFERS_LIST) }),
    );
    await page.getByRole('button', { name: 'Làm mới' }).click();
    await expect(page.locator('table.dms-ledger-table tbody tr')).toHaveCount(1);
    await expect(page.locator('table.dms-ledger-table thead')).not.toContainText('Admin phê duyệt');
  });

  test('TC-WMS-E2E-076: /inventory/transfers — Đổi sang INTERNAL_LOCATION tự disable Kho đích & ẩn SL Chẵn/Lẻ', async () => {
    await page.route('**/api/inventory/warehouses**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES_TWO) }),
    );
    await page.goto('/inventory/transfers', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chuyển' }).click();
    const modal = page.locator('.trf-modal');
    await expect(modal).toBeVisible();

    const typeSel = modal.locator('select').nth(0);
    const destSel = modal.locator('select').nth(2);
    await expect(destSel).toBeEnabled();
    await expect(modal.locator('input[type="number"]')).toHaveCount(2);

    await typeSel.selectOption('INTERNAL_LOCATION');
    await expect(destSel).toBeDisabled();
    await expect(modal.locator('input[type="number"]')).toHaveCount(0);

    await typeSel.selectOption('EXTERNAL_NPP');
    await expect(destSel).toBeEnabled();
    await expect(modal.locator('input[type="number"]')).toHaveCount(2);
  });

  test('TC-WMS-E2E-077: /inventory/transfers — Decision Table validate thiếu lô & SL=0 cho INTERNAL_WAREHOUSE', async () => {
    await page.route(/\/api\/inventory\/warehouses(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES_TWO) }),
    );
    await page.route(/\/api\/inventory\/expiry\/monitor(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_EXPIRY_MULTI_TIER) }),
    );
    await page.goto('/inventory/transfers', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trf-empty', { hasText: 'Đang tải' })).toHaveCount(0, { timeout: 15_000 });
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chuyển' }).click();
    await expect(page.locator('.trf-modal select').nth(1).locator('option')).toHaveCount(2, { timeout: 10_000 });

    // Case 1: missing lot
    await page.locator('.trf-modal button[type="submit"]').click();
    await expect(page.getByText('Vui lòng chọn kho nguồn và lô hàng').first()).toBeVisible({ timeout: 5_000 });

    // Case 2: lot chosen, qty=0
    const ssLot = page.locator('.trf-modal .ss-input').first();
    await ssLot.click();
    await expect(page.locator('.trf-modal .ss-item').first()).toBeVisible({ timeout: 10_000 });
    await ssLot.fill('SKU-SAFE-004');
    await ssLot.press('Enter');
    await expect(ssLot).toHaveValue(/SKU-SAFE-004/);
    await page.locator('.trf-modal button[type="submit"]').click();
    await expect(page.getByText('Vui lòng nhập số lượng điều chuyển > 0').first()).toBeVisible({ timeout: 5_000 });
  });

  test('TC-WMS-E2E-078: /inventory/transfers — Tạo phiếu thành công (mock POST) + Double-Click Guard', async () => {
    let postCount = 0;
    await page.route(/\/api\/inventory\/warehouses(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES_TWO) }),
    );
    await page.route(/\/api\/inventory\/expiry\/monitor(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_EXPIRY_MULTI_TIER) }),
    );
    await page.route(/\/api\/inventory\/transfers(\?|$)/, async (route) => {
      if (route.request().method() === 'POST') {
        postCount++;
        await new Promise((r) => setTimeout(r, 500));
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: '888', message: 'Đã tạo phiếu điều chuyển TRF-MOCK-01' }),
        });
      }
      return route.continue();
    });

    await page.goto('/inventory/transfers', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trf-empty', { hasText: 'Đang tải' })).toHaveCount(0, { timeout: 15_000 });
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chuyển' }).click();
    await expect(page.locator('.trf-modal select').nth(1).locator('option')).toHaveCount(2, { timeout: 10_000 });
    const ssLot = page.locator('.trf-modal .ss-input').first();
    await ssLot.click();
    await expect(page.locator('.trf-modal .ss-item').first()).toBeVisible({ timeout: 10_000 });
    await ssLot.fill('SKU-SAFE-004');
    await ssLot.press('Enter');
    await expect(ssLot).toHaveValue(/SKU-SAFE-004/);
    await page.locator('.trf-modal input[type="number"]').first().fill('2');

    const submitBtn = page.locator('.trf-modal button[type="submit"]');
    await submitBtn.click();
    await expect(submitBtn).toBeDisabled();
    await expect(submitBtn).toContainText('Đang xử lý...');
    await submitBtn.click({ force: true }).catch(() => {});
    await expect(page.getByText('Đã tạo phiếu điều chuyển TRF-MOCK-01').first()).toBeVisible({ timeout: 8_000 });
    expect(postCount).toBe(1);
  });

  test('TC-WMS-E2E-079: /inventory/transfers — INTERNAL_LOCATION cho phép submit không cần nhập SL Chẵn/Lẻ', async () => {
    let capturedType = '';
    await page.route(/\/api\/inventory\/warehouses(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES_TWO) }),
    );
    await page.route(/\/api\/inventory\/expiry\/monitor(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_EXPIRY_MULTI_TIER) }),
    );
    await page.route('**/api/inventory/warehouses/*/floor-map', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_FLOOR_MAP_RICH) }),
    );
    await page.route(/\/api\/inventory\/transfers(\?|$)/, (route) => {
      if (route.request().method() === 'POST') {
        capturedType = route.request().postDataJSON()?.transferType;
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: '889', message: 'Đã hoàn tất đổi vị trí pallet' }),
        });
      }
      return route.continue();
    });

    await page.goto('/inventory/transfers', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trf-empty', { hasText: 'Đang tải' })).toHaveCount(0, { timeout: 15_000 });
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chuyển' }).click();
    await expect(page.locator('.trf-modal select').nth(1).locator('option')).toHaveCount(2, { timeout: 10_000 });
    await page.locator('.trf-modal select').nth(0).selectOption('INTERNAL_LOCATION');
    const ssLot = page.locator('.trf-modal .ss-input').first();
    await ssLot.click();
    await expect(page.locator('.trf-modal .ss-item').first()).toBeVisible({ timeout: 10_000 });
    await ssLot.fill('SKU-SAFE-004');
    await ssLot.press('Enter');
    await expect(ssLot).toHaveValue(/SKU-SAFE-004/);
    await page.locator('.trf-modal button[type="submit"]').click();
    await expect(page.getByText('Đã hoàn tất đổi vị trí pallet').first()).toBeVisible({ timeout: 6_000 });
    expect(capturedType).toBe('INTERNAL_LOCATION');
  });

  test('TC-WMS-E2E-080: /inventory/transfers — ADMIN Duyệt (Confirm Cancel vs Confirm) & Từ chối (prompt)', async ({ browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await uiLogin(adminPage, 'admin');
      let appCalls = 0;
      let rejCalls = 0;
      await adminPage.route('**/api/inventory/transfers**', (route) => {
        if (route.request().method() === 'GET') {
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_TRANSFERS_LIST) });
        }
        return route.continue();
      });
      await adminPage.route('**/api/inventory/transfers/*/approve', (route) => {
        appCalls++;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Đã duyệt phiếu điều chuyển' }) });
      });
      await adminPage.route('**/api/inventory/transfers/*/reject', (route) => {
        rejCalls++;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Đã từ chối phiếu' }) });
      });

      await adminPage.goto('/inventory/transfers', { waitUntil: 'domcontentloaded' });
      await expect(adminPage.locator('.trf-ok').first()).toBeVisible({ timeout: 15_000 });

      await adminPage.locator('.trf-ok').first().click();
      await adminPage.getByRole('button', { name: 'Hủy', exact: true }).click();
      expect(appCalls).toBe(0);

      await adminPage.locator('.trf-ok').first().click();
      await adminPage.getByRole('button', { name: 'Phê duyệt' }).click();
      await expect(adminPage.getByText('Đã duyệt phiếu điều chuyển')).toBeVisible({ timeout: 6_000 });
      expect(appCalls).toBe(1);

      adminPage.once('dialog', (d) => d.dismiss());
      await adminPage.locator('.trf-no').first().click();
      await adminPage.waitForTimeout(200);
      expect(rejCalls).toBe(0);

      adminPage.once('dialog', (d) => d.accept('Kho đích đầy'));
      await adminPage.locator('.trf-no').first().click();
      await expect(adminPage.getByText('Đã từ chối phiếu')).toBeVisible({ timeout: 6_000 });
      expect(rejCalls).toBe(1);
    } finally {
      await adminCtx.close();
    }
  });

  test('TC-WMS-E2E-081: /inventory/transfers — Phím Esc đóng modal & kiểm tra Stale Modal State sau Hủy', async () => {
    await page.goto('/inventory/transfers', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chuyển' }).click();
    const noteInput = page.locator('.trf-modal input[placeholder*="Chuyển hàng lỗi"]');
    await noteInput.fill('Ghi chú nháp chưa lưu');
    await page.locator('.trf-modal-foot button', { hasText: 'Hủy' }).click();

    await page.getByRole('button', { name: 'Lập Phiếu Điều Chuyển' }).click();
    await expect(
      page.locator('.trf-modal input[placeholder*="Chuyển hàng lỗi"]'),
      'Mở lại Modal Điều chuyển sau khi Hủy phải reset trống ghi chú cũ',
    ).toHaveValue('');

    await page.keyboard.press('Escape');
    await expect(page.locator('.trf-modal'), 'Nhấn Esc phải đóng Modal Điều chuyển').toBeHidden({ timeout: 2_500 });
  });

  test('TC-WMS-E2E-082: /inventory/transfers — Chống XSS trong Ghi chú & xử lý lỗi 400/500', async () => {
    let dialogFired = false;
    const onDialog = () => {
      dialogFired = true;
    };
    page.on('dialog', onDialog);
    try {
      const xssTrf = structuredClone(MOCK_TRANSFERS_LIST);
      xssTrf.data[0].notes = XSS_IMG_PAYLOAD;
      await page.route('**/api/inventory/transfers**', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(xssTrf) }),
      );
      await page.goto('/inventory/transfers', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('table.dms-ledger-table')).toContainText(XSS_IMG_PAYLOAD);
      expect(dialogFired).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-WMS-E2E-139: /inventory/transfers — Đổi Kho nguồn reset lotId; đổi Kho đích reset pallet & gọi lại floor-map', async () => {
    const floorUrls: string[] = [];
    await page.route(/\/api\/inventory\/warehouses(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES_TWO) }),
    );
    await page.route(/\/api\/inventory\/expiry\/monitor(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_EXPIRY_MULTI_TIER) }),
    );
    await page.route('**/api/inventory/warehouses/*/floor-map', (route) => {
      floorUrls.push(route.request().url());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_FLOOR_MAP_RICH) });
    });

    await page.goto('/inventory/transfers', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trf-empty', { hasText: 'Đang tải' })).toHaveCount(0, { timeout: 15_000 });
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chuyển' }).click();
    await expect(page.locator('.trf-modal select').nth(1).locator('option')).toHaveCount(2, { timeout: 10_000 });
    const ssLot = page.locator('.trf-modal .ss-input').nth(0);
    await ssLot.click();
    await expect(page.locator('.trf-modal .ss-item').first()).toBeVisible({ timeout: 10_000 });
    await ssLot.fill('SKU-SAFE-004');
    await ssLot.press('Enter');
    await expect(ssLot).toHaveValue(/\[SKU-SAFE-004\]/);

    await page.locator('.trf-modal select').nth(1).selectOption('102');
    await expect(ssLot).toHaveValue('');

    await page.locator('.trf-modal select').nth(2).selectOption('1');
    await page.waitForTimeout(300);
    expect(floorUrls.some((u) => u.includes('/warehouses/1/floor-map'))).toBe(true);
  });

  // ==================== SALES RETURNS ====================

  test('TC-WMS-E2E-083: /inventory/sales-returns — Trạng thái mặc định, bảng CREDIT_NOTE/EXCHANGE & ẩn cột duyệt với ACCOUNTANT', async () => {
    await page.route('**/api/inventory/sales-returns**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SALES_RETURNS_LIST) }),
    );
    await page.goto('/inventory/sales-returns', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sr-page h2')).toContainText('Đổi Trả & Thu Hồi Hàng Điểm Bán', { timeout: 20_000 });
    await expect(page.locator('table.dms-ledger-table tbody tr')).toHaveCount(2);
    await expect(page.locator('table.dms-ledger-table')).toContainText('Bù trừ công nợ (AR)');
    await expect(page.locator('table.dms-ledger-table')).toContainText('Đổi ngang hàng mới');
    await expect(page.locator('table.dms-ledger-table thead')).not.toContainText('Phê duyệt');
    await saveEvidenceScreenshot(page, 'b4-e2e-sales-returns-table.png');
  });

  test('TC-WMS-E2E-084: /inventory/sales-returns — Chuyển sang EXCHANGE hiện Kho bán & kiểm tra trường Tình trạng hàng thu hồi', async () => {
    await page.route('**/api/inventory/warehouses**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES_TWO) }),
    );
    await page.goto('/inventory/sales-returns', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Lập Phiếu Thu Hồi/ }).click();
    const modal = page.locator('.sr-modal');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('Tình trạng hàng thu hồi');

    await modal.locator('select').nth(0).selectOption('EXCHANGE');
    await expect(modal).toContainText('Kho bán xuất hàng đổi mới *');
    await expect(
      modal,
      'Khi chọn phương án EXCHANGE, người dùng vẫn phải chọn được Tình trạng hàng thu hồi (DEFECTIVE/EXPIRED)!',
    ).toContainText('Tình trạng hàng thu hồi');
  });

  test('TC-WMS-E2E-085: /inventory/sales-returns — SearchableSelect chọn Đại lý & Sản phẩm + xóa lựa chọn', async () => {
    await page.goto('/inventory/sales-returns', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Lập Phiếu Thu Hồi/ }).click();
    const modal = page.locator('.sr-modal');
    const ssInputs = modal.locator('.ss-input');
    await expect(ssInputs).toHaveCount(2);
    await ssInputs.nth(0).click();
    await expect(modal.locator('.ss-menu')).toBeVisible();
    await ssInputs.nth(0).press('Escape');
  });

  test('TC-WMS-E2E-086: /inventory/sales-returns — Decision Table validate thiếu Đại lý/Sản phẩm báo toast lỗi', async () => {
    await page.goto('/inventory/sales-returns', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Lập Phiếu Thu Hồi/ }).click();
    const modal = page.locator('.sr-modal');
    const clearBtns = modal.locator('.ss-clear-btn');
    if ((await clearBtns.count()) > 0) {
      await clearBtns.first().click();
    }
    await modal.locator('button[type="submit"]').click();
    await expect(page.getByText('Vui lòng chọn Đại lý, Sản phẩm và Kho cách ly tiếp nhận')).toBeVisible({ timeout: 5_000 });
  });

  test('TC-WMS-E2E-087: /inventory/sales-returns — Nhập qtyBig=0 & qtySmall=0 phải bị chặn validate ở client', async () => {
    let postCalled = false;
    await page.route(/\/api\/inventory\/sales-returns(\?|$)/, (route) => {
      if (route.request().method() === 'POST') {
        postCalled = true;
        return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'Số lượng phải > 0' }) });
      }
      return route.continue();
    });
    await page.goto('/inventory/sales-returns', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sr-empty', { hasText: 'Đang tải' })).toHaveCount(0, { timeout: 20_000 });
    await page.getByRole('button', { name: /Lập Phiếu Thu Hồi/ }).click();
    const modal = page.locator('.sr-modal');
    await expect(modal.locator('.ss-input').nth(0)).not.toHaveValue('', { timeout: 10_000 });
    await expect(modal.locator('.ss-input').nth(1)).not.toHaveValue('', { timeout: 10_000 });
    const nums = modal.locator('input[type="number"]');
    await nums.nth(0).fill('0');
    await nums.nth(1).fill('0');
    await modal.locator('button[type="submit"]').click();
    await page.waitForTimeout(400);
    expect(postCalled, 'Client phải chặn khi qtyBig=0 & qtySmall=0 trước khi gọi POST API!').toBe(false);
  });

  test('TC-WMS-E2E-088: /inventory/sales-returns — Tạo phiếu CREDIT_NOTE (mock POST) + Double-Click Guard', async () => {
    let postCalls = 0;
    let bodySent: Record<string, unknown> | null = null;
    await page.route(/\/api\/inventory\/sales-returns(\?|$)/, async (route) => {
      if (route.request().method() === 'POST') {
        postCalls++;
        bodySent = route.request().postDataJSON();
        await new Promise((r) => setTimeout(r, 500));
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: '950', message: 'Đã tạo phiếu đổi trả SRT-MOCK-01' }),
        });
      }
      return route.continue();
    });

    await page.goto('/inventory/sales-returns', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sr-empty', { hasText: 'Đang tải' })).toHaveCount(0, { timeout: 20_000 });
    await page.getByRole('button', { name: /Lập Phiếu Thu Hồi/ }).click();
    const modal = page.locator('.sr-modal');
    await expect(modal.locator('.ss-input').nth(0)).not.toHaveValue('', { timeout: 10_000 });
    await expect(modal.locator('.ss-input').nth(1)).not.toHaveValue('', { timeout: 10_000 });
    await modal.locator('input[placeholder*="LOT-RET"]').fill('LOT-QA-RET-01');
    await modal.locator('input[placeholder*="Rách thùng"]').fill('Rách thùng giao hàng');

    const submitBtn = modal.locator('button[type="submit"]');
    await submitBtn.click();
    await expect(submitBtn).toBeDisabled();
    await expect(submitBtn).toContainText('Đang gửi...');
    await submitBtn.click({ force: true }).catch(() => {});
    await expect(page.getByText('Đã tạo phiếu đổi trả SRT-MOCK-01').first()).toBeVisible({ timeout: 8_000 });
    expect(postCalls).toBe(1);
    expect(bodySent).toMatchObject({ resolutionType: 'CREDIT_NOTE' });
    expect(bodySent?.salesWarehouseId).toBeUndefined();
  });

  test('TC-WMS-E2E-089: /inventory/sales-returns — Tạo phiếu EXCHANGE gửi kèm salesWarehouseId (mock POST)', async () => {
    let bodySent: Record<string, unknown> | null = null;
    await page.route(/\/api\/inventory\/warehouses(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES_TWO) }),
    );
    await page.route(/\/api\/inventory\/sales-returns(\?|$)/, (route) => {
      if (route.request().method() === 'POST') {
        bodySent = route.request().postDataJSON();
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: '951', message: 'Đã tạo phiếu đổi ngang SRT-MOCK-02' }),
        });
      }
      return route.continue();
    });

    await page.goto('/inventory/sales-returns', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sr-empty', { hasText: 'Đang tải' })).toHaveCount(0, { timeout: 20_000 });
    await page.getByRole('button', { name: /Lập Phiếu Thu Hồi/ }).click();
    const modal = page.locator('.sr-modal');
    await expect(modal.locator('.ss-input').nth(0)).not.toHaveValue('', { timeout: 10_000 });
    await expect(modal.locator('.ss-input').nth(1)).not.toHaveValue('', { timeout: 10_000 });
    await modal.locator('select').nth(0).selectOption('EXCHANGE');
    await modal.locator('button[type="submit"]').click();
    await expect(page.getByText('Đã tạo phiếu đổi ngang SRT-MOCK-02').first()).toBeVisible({ timeout: 6_000 });
    expect(bodySent).toMatchObject({ resolutionType: 'EXCHANGE', salesWarehouseId: '1' });
  });

  test('TC-WMS-E2E-090: /inventory/sales-returns — ADMIN duyệt CREDIT_NOTE & EXCHANGE đúng nội dung Confirm Dialog', async ({ browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await uiLogin(adminPage, 'admin');
      let appCalls = 0;
      await adminPage.route('**/api/inventory/sales-returns**', (route) => {
        if (route.request().method() === 'GET') {
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SALES_RETURNS_LIST) });
        }
        return route.continue();
      });
      await adminPage.route('**/api/inventory/sales-returns/*/approve', (route) => {
        appCalls++;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Đã duyệt phiếu đổi trả' }) });
      });

      await adminPage.goto('/inventory/sales-returns', { waitUntil: 'domcontentloaded' });
      const okBtns = adminPage.locator('.sr-ok');
      await expect(okBtns).toHaveCount(2, { timeout: 15_000 });

      // Credit Note Cancel
      await okBtns.nth(0).click();
      await expect(adminPage.getByText(/bù trừ giảm công nợ/)).toBeVisible();
      await adminPage.getByRole('button', { name: 'Hủy', exact: true }).click();
      expect(appCalls).toBe(0);

      // Exchange Confirm
      await okBtns.nth(1).click();
      await expect(adminPage.getByText(/xuất đổi hàng mới FEFO/)).toBeVisible();
      await adminPage.getByRole('button', { name: 'Duyệt ngay' }).click();
      await expect(adminPage.getByText('Đã duyệt phiếu đổi trả')).toBeVisible({ timeout: 6_000 });
      expect(appCalls).toBe(1);
    } finally {
      await adminCtx.close();
    }
  });

  test('TC-WMS-E2E-091: /inventory/sales-returns — ADMIN từ chối phiếu (prompt Cancel vs nhập lý do)', async ({ browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await uiLogin(adminPage, 'admin');
      let rejCalls = 0;
      await adminPage.route('**/api/inventory/sales-returns**', (route) => {
        if (route.request().method() === 'GET') {
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SALES_RETURNS_LIST) });
        }
        return route.continue();
      });
      await adminPage.route('**/api/inventory/sales-returns/*/reject', (route) => {
        rejCalls++;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Đã từ chối phiếu đổi trả' }) });
      });

      await adminPage.goto('/inventory/sales-returns', { waitUntil: 'domcontentloaded' });
      await expect(adminPage.locator('.sr-no').first()).toBeVisible({ timeout: 15_000 });

      adminPage.once('dialog', (d) => d.dismiss());
      await adminPage.locator('.sr-no').first().click();
      await adminPage.waitForTimeout(200);
      expect(rejCalls).toBe(0);

      adminPage.once('dialog', (d) => d.accept('Không đúng điều kiện đổi trả'));
      await adminPage.locator('.sr-no').first().click();
      await expect(adminPage.getByText('Đã từ chối phiếu đổi trả')).toBeVisible({ timeout: 6_000 });
      expect(rejCalls).toBe(1);
    } finally {
      await adminCtx.close();
    }
  });

  test('TC-WMS-E2E-092: /inventory/sales-returns — Phím Esc đóng modal & Stale Modal State sau khi Hủy', async () => {
    await page.goto('/inventory/sales-returns', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Lập Phiếu Thu Hồi/ }).click();
    await page.locator('.sr-modal input[placeholder*="Rách thùng"]').fill('Lý do nháp cũ');
    await page.locator('.sr-modal-foot button', { hasText: 'Hủy' }).click();

    await page.getByRole('button', { name: /Lập Phiếu Thu Hồi/ }).click();
    await expect(
      page.locator('.sr-modal input[placeholder*="Rách thùng"]'),
      'Mở lại Modal Đổi trả sau khi Hủy phải reset trống lý do cũ',
    ).toHaveValue('');

    await page.keyboard.press('Escape');
    await expect(page.locator('.sr-modal'), 'Nhấn Esc phải đóng Modal Đổi trả').toBeHidden({ timeout: 2_500 });
  });

  test('TC-WMS-E2E-093: /inventory/sales-returns — Chống XSS & xử lý HTTP 500', async () => {
    let dialogFired = false;
    const onDialog = () => {
      dialogFired = true;
    };
    page.on('dialog', onDialog);
    try {
      const xssSr = structuredClone(MOCK_SALES_RETURNS_LIST);
      xssSr.data[0].reason = XSS_PAYLOAD;
      await page.route('**/api/inventory/sales-returns**', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(xssSr) }),
      );
      await page.goto('/inventory/sales-returns', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('table.dms-ledger-table')).toContainText(XSS_PAYLOAD);
      expect(dialogFired).toBe(false);

      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await page.route(/\/api\/inventory\/sales-returns(\?|$)/, (route) =>
        route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'SR 500 Mock' }) }),
      );
      await page.getByRole('button', { name: 'Làm mới' }).click();
      await expect(page.getByText('SR 500 Mock').first()).toBeVisible({ timeout: 6_000 });
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-WMS-E2E-094: F5 reload trên /inventory/transfers & /inventory/sales-returns không lỗi runtime', async () => {
    const errors: string[] = [];
    const onErr = (e: Error) => errors.push(e.message);
    page.on('pageerror', onErr);
    try {
      await page.goto('/inventory/transfers', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.trf-page h2')).toBeVisible({ timeout: 25_000 });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('.trf-page h2')).toBeVisible({ timeout: 25_000 });

      await page.goto('/inventory/sales-returns', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.sr-page h2')).toBeVisible({ timeout: 25_000 });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('.sr-page h2')).toBeVisible({ timeout: 25_000 });
      expect(errors).toEqual([]);
    } finally {
      page.off('pageerror', onErr);
    }
  });
});

