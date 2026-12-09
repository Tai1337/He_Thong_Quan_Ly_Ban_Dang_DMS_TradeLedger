import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import {
  XSS_PAYLOAD,
  saveEvidenceScreenshot,
  uiLogin,
} from '../helpers/wms-env';
import { MOCK_EXPIRY_MULTI_TIER } from '../helpers/wms-mocks';

test.describe('BATCH-004 E2E — Kiểm Soát Lô & Hạn Sử Dụng FEFO (/inventory/expiry)', () => {
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    await uiLogin(page, 'accountant');
    await page.goto('/inventory/expiry', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.exp-page h2')).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('.exp-empty', { hasText: 'Đang tải' })).toHaveCount(0, { timeout: 20_000 });
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('TC-WMS-E2E-043: Trạng thái mặc định màn hình FEFO — 5 thẻ KPI, lịch quét 00:05 & bảng lô Staging', async () => {
    await expect(page.locator('.exp-page h2')).toContainText('Hạn Sử Dụng (FEFO)');
    await expect(page.locator('.exp-kpi')).toHaveCount(5);
    await expect(page.locator('.exp-scan-meta')).toContainText('00:05 hằng ngày');
    await expect(page.locator('a[href="/promotions"]')).toBeVisible();
    await expect(page.getByRole('button', { name: /Quét Hết Hạn Ngay/ })).toBeVisible();
    const rowCount = await page.locator('table.dms-ledger-table tbody tr').count();
    expect(rowCount).toBeGreaterThanOrEqual(1);
    await saveEvidenceScreenshot(page, 'b4-e2e-expiry-default.png');
  });

  test('TC-WMS-E2E-044: Click thẻ KPI lọc theo mức cảnh báo & click lần 2 tắt lọc về ALL', async () => {
    const safeCard = page.locator('.exp-kpi.green');
    const [respOn] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/expiry/monitor') && r.url().includes('alertLevel=SAFE')),
      safeCard.click(),
    ]);
    expect(respOn.status()).toBe(200);
    await expect(safeCard).toHaveClass(/active/);

    const [respOff] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/expiry/monitor') && r.url().includes('alertLevel=ALL')),
      safeCard.click(),
    ]);
    expect(respOff.status()).toBe(200);
    await expect(safeCard).not.toHaveClass(/active/);
  });

  test('TC-WMS-E2E-045: Mở deep-link /inventory/expiry?alertLevel=EXPIRED tự động active thẻ Đã hết hạn', async () => {
    await page.goto('/inventory/expiry?alertLevel=EXPIRED', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.exp-kpi.red')).toHaveClass(/active/, { timeout: 15_000 });
    await page.goto('/inventory/expiry', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.exp-empty', { hasText: 'Đang tải' })).toHaveCount(0, { timeout: 15_000 });
  });

  test('TC-WMS-E2E-046: Hiển thị chính xác 4 mức badge FEFO (Quá hạn / ≤30d / 31-60d / An toàn) & tiền tệ đ', async () => {
    await page.route('**/api/inventory/expiry/monitor**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_EXPIRY_MULTI_TIER) }),
    );
    await page.goto('/inventory/expiry', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('table.dms-ledger-table tbody tr')).toHaveCount(5, { timeout: 15_000 });

    await expect(page.locator('.exp-badge.red')).toContainText('Quá hạn 8 ngày');
    await expect(page.locator('.exp-badge.orange')).toContainText('Còn 15 ngày');
    await expect(page.locator('.exp-badge.amber')).toContainText('Còn 45 ngày');
    await expect(page.locator('.exp-badge.green').first()).toContainText('Còn 200 ngày');
    await expect(page.locator('.exp-kpi.red strong')).toHaveText('1 lô');
    await saveEvidenceScreenshot(page, 'b4-e2e-expiry-4tiers.png');
  });

  test('TC-WMS-E2E-047: Lọc theo dropdown Kho hàng', async () => {
    await page.goto('/inventory/expiry', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.exp-empty', { hasText: 'Đang tải' })).toHaveCount(0, { timeout: 15_000 });
    const whSelect = page.locator('.exp-filter-bar select');
    const [resp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/expiry/monitor') && r.url().includes('warehouseId=1')),
      whSelect.selectOption('1'),
    ]);
    expect(resp.status()).toBe(200);
    await whSelect.selectOption('');
  });

  test('TC-WMS-E2E-048: Tìm kiếm theo SKU (có khoảng trắng thừa) & trạng thái không tìm thấy', async () => {
    const searchInput = page.locator('.exp-search-box input');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/expiry/monitor')),
      searchInput.fill('  SKU-NUOC  '),
    ]);
    await expect(page.locator('table.dms-ledger-table tbody tr').first()).toBeVisible({ timeout: 10_000 });

    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/expiry/monitor')),
      searchInput.fill('KHONG-TON-TAI-99999'),
    ]);
    await expect(page.locator('.exp-empty')).toContainText('Không có lô hàng nào phù hợp');
    await searchInput.fill('');
  });

  test('TC-WMS-E2E-049: Chống XSS trong ô tìm kiếm FEFO', async () => {
    let dialogFired = false;
    const onDialog = () => {
      dialogFired = true;
    };
    page.on('dialog', onDialog);
    try {
      const searchInput = page.locator('.exp-search-box input');
      await searchInput.fill(XSS_PAYLOAD);
      await page.waitForTimeout(400);
      expect(dialogFired).toBe(false);
      await searchInput.fill('');
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-WMS-E2E-050: Click Quét Hết Hạn Ngay — nhánh 0 lô quá hạn + Double-Click / Loading Guard', async () => {
    let scanCalls = 0;
    await page.route('**/api/inventory/expiry/scan', async (route) => {
      scanCalls++;
      await new Promise((r) => setTimeout(r, 500));
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ transitionedLotsCount: 0, nearExpiry30Count: 2 }),
      });
    });

    const scanBtn = page.locator('.exp-head-actions button');
    await scanBtn.click();
    await expect(scanBtn).toBeDisabled();
    await expect(scanBtn).toContainText('Đang quét...');
    await scanBtn.click({ force: true }).catch(() => {});
    await expect(page.getByText(/không có lô GOOD mới bị quá hạn/)).toBeVisible({ timeout: 8_000 });
    expect(scanCalls).toBe(1);
  });

  test('TC-WMS-E2E-051: Click Quét Hết Hạn Ngay — nhánh phát hiện lô quá hạn (transitionedLotsCount > 0)', async () => {
    await page.route('**/api/inventory/expiry/scan', (route) =>
      route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          transitionedLotsCount: 2,
          createdAdjustmentCodes: ['ADJ-EXP-20261209-9999'],
        }),
      }),
    );

    const scanBtn = page.locator('.exp-head-actions button');
    await scanBtn.click();
    await expect(page.getByText('Đã chuyển 2 lô quá hạn sang EXPIRED (ADJ-EXP-20261209-9999)')).toBeVisible({
      timeout: 8_000,
    });
  });

  test('TC-WMS-E2E-052: Click Quét Hết Hạn Ngay gặp HTTP 500 -> hiện toast lỗi & mở khóa nút', async () => {
    await page.route('**/api/inventory/expiry/scan', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Scan cron failed (QA Mock)' }),
      }),
    );

    const scanBtn = page.locator('.exp-head-actions button');
    await scanBtn.click();
    await expect(page.getByText('Scan cron failed (QA Mock)')).toBeVisible({ timeout: 8_000 });
    await expect(scanBtn).toBeEnabled();
  });

  test('TC-WMS-E2E-053: Nút Tạo KM Đẩy Hàng điều hướng sang /promotions', async () => {
    await page.locator('a[href="/promotions"]').click();
    await expect(page).toHaveURL(/\/promotions/);
    await page.goto('/inventory/expiry', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.exp-empty', { hasText: 'Đang tải' })).toHaveCount(0, { timeout: 15_000 });
  });

  test('TC-WMS-E2E-054: Luồng tích hợp (Combined E2E) — Từ FEFO bấm Điều chỉnh mở sẵn Modal Điều chỉnh đúng lô', async () => {
    await page.locator('.exp-row-actions a', { hasText: 'Điều chỉnh' }).first().click();
    await expect(page).toHaveURL(/\/inventory\/adjustments\?warehouseId=.*&lotId=/);
    await expect(page.locator('.adj-modal')).toBeVisible({ timeout: 15_000 });
    await page.goto('/inventory/expiry', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.exp-empty', { hasText: 'Đang tải' })).toHaveCount(0, { timeout: 15_000 });
  });

  test('TC-WMS-E2E-055: Luồng tích hợp (Combined E2E) — Từ FEFO bấm Chuyển kho mở sẵn Modal Điều chuyển đúng lô', async () => {
    await page.locator('.exp-row-actions a', { hasText: 'Chuyển kho' }).first().click();
    await expect(page).toHaveURL(/\/inventory\/transfers\?fromWarehouseId=.*&lotId=/);
    await expect(page.locator('.trf-modal')).toBeVisible({ timeout: 15_000 });
    await page.goto('/inventory/expiry', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.exp-empty', { hasText: 'Đang tải' })).toHaveCount(0, { timeout: 15_000 });
  });

  test('TC-WMS-E2E-056: F5 reload & xử lý HTTP 500 khi tải màn hình FEFO', async () => {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.exp-page h2')).toBeVisible({ timeout: 30_000 });

    await page.route('**/api/inventory/expiry/monitor**', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Expiry API 500 (QA Mock)' }),
      }),
    );
    await page.locator('.exp-kpi.red').click();
    await expect(page.getByText('Expiry API 500 (QA Mock)').first()).toBeVisible({ timeout: 8_000 });
  });
});

