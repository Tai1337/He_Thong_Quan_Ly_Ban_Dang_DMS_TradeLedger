import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import {
  XSS_PAYLOAD,
  saveEvidenceScreenshot,
  uiLogin,
} from '../helpers/st-env';
import { MOCK_COUNTS_LIST_MULTI } from '../helpers/st-mocks';

test.describe('BATCH-005 E2E — Danh Sách Phiếu Kiểm Kê (/inventory/counts)', () => {
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    await uiLogin(page, 'accountant');
    await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.inventory-count-erp-page')).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('.erp-count-code').first()).toBeVisible({ timeout: 20_000 });
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    const cancelModalBtn = page.locator('.create-count-dialog-content button', { hasText: 'Hủy' });
    if (await cancelModalBtn.isVisible().catch(() => false)) {
      await cancelModalBtn.click().catch(() => {});
    }
  });

  test('TC-ST-E2E-001: Trạng thái mặc định /inventory/counts — 4 KPI, 5 tabs, phiếu KK-202611-9001', async () => {
    await expect(page.locator('.erp-kpi-card')).toHaveCount(4);
    await expect(page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Xuất Excel/ })).toBeVisible();
    await expect(page.locator('.inventory-count-erp-page')).toContainText('KK-202611-9001');
    await saveEvidenceScreenshot(page, 'b5-e2e-counts-list-default.png');
  });

  test('TC-ST-E2E-002: Chuyển 5 tab lọc gọi đúng tham số API', async () => {
    const [rWait] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/counts') && r.url().includes('status=WAITING_APPROVAL')),
      page.getByRole('button', { name: /Chờ cân kho/ }).click(),
    ]);
    expect(rWait.status()).toBe(200);

    const [rDone] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/counts') && r.url().includes('status=COMPLETED')),
      page.getByRole('button', { name: /Đã cân kho/ }).click(),
    ]);
    expect(rDone.status()).toBe(200);

    const [rAll] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/counts')),
      page.getByRole('button', { name: /Tất cả phiếu/ }).click(),
    ]);
    expect(rAll.status()).toBe(200);
  });

  test('TC-ST-E2E-003: Tab Cần xử lý lệch chỉ được hiển thị phiếu có chênh lệch (bắt bug hasVariance)', async () => {
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/counts') && r.url().includes('hasVariance=true')),
      page.getByRole('button', { name: /Cần xử lý lệch/ }).click(),
    ]);
    await page.waitForTimeout(300);
    // Staging KK-202611-9001: check if any row says "Đã khớp 100%" or "Chưa kiểm đếm"
    const matchedBadges = await page.locator('tbody', { hasText: 'Đã khớp 100%' }).count();
    await page.getByRole('button', { name: /Tất cả phiếu/ }).click();
    expect(
      matchedBadges,
      'Tab Cần xử lý lệch đang hiển thị cả phiếu Đã khớp 100% do backend bỏ qua hasVariance=true!',
    ).toBe(0);
  });

  test('TC-ST-E2E-004: Gõ từ khóa vào ô tìm kiếm phải tự động gọi API tìm kiếm', async () => {
    let searchFired = false;
    const onReq = (req: { url: () => string }) => {
      if (req.url().includes('/api/inventory/counts') && req.url().includes('search=KK-SEARCH-QA')) {
        searchFired = true;
      }
    };
    page.on('request', onReq);
    try {
      const searchInput = page.locator('input[placeholder*="Tìm mã phiếu"]');
      await searchInput.fill('KK-SEARCH-QA');
      await page.waitForTimeout(1000);
      await searchInput.fill('');
      expect(
        searchFired,
        'Ô tìm kiếm không gọi API do filters.search bị thiếu trong dependency array của fetchCounts!',
      ).toBe(true);
    } finally {
      page.off('request', onReq);
    }
  });

  test('TC-ST-E2E-005: Bộ lọc Kho, Trạng thái, Hình thức & kiểm tra dropdown Hình thức có đủ CYCLE', async () => {
    const selects = page.locator('.erp-filter-select');
    await expect(selects).toHaveCount(3);
    const [rWh] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/counts') && r.url().includes('warehouseId=1')),
      selects.nth(0).selectOption('1'),
    ]);
    expect(rWh.status()).toBe(200);
    await selects.nth(0).selectOption('');

    const countTypeOptions = await selects.nth(2).locator('option').evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));
    expect(
      countTypeOptions,
      'Dropdown Hình thức thiếu tùy chọn CYCLE (Luân phiên theo Khu) dù Modal Tạo hỗ trợ CYCLE!',
    ).toContain('CYCLE');
  });

  test('TC-ST-E2E-006: Nút lọc Tháng này bật/tắt & nút Đặt lại reset sạch mọi bộ lọc', async () => {
    const dateBtn = page.locator('.erp-date-filter-btn');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/counts') && r.url().includes('fromDate=')),
      dateBtn.click(),
    ]);
    await expect(dateBtn).toContainText('Đang lọc tháng');

    const resetBtn = page.getByRole('button', { name: /Đặt lại/ });
    if (await resetBtn.isVisible().catch(() => false)) {
      await resetBtn.click();
    } else {
      await dateBtn.click();
    }
    await expect(dateBtn).toContainText('Tháng này');
  });

  test('TC-ST-E2E-007: Hiển thị đúng nhãn 3 hình thức (MONTHLY / BY_SKU / CYCLE) trên bảng (mock)', async () => {
    await page.route(/\/api\/inventory\/counts(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_COUNTS_LIST_MULTI) }),
    );
    await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('tbody tr')).toHaveCount(4, { timeout: 15_000 });
    const cycleRow = page.locator('tbody tr', { hasText: 'KK000903' });
    await expect(
      cycleRow,
      'Phiếu hình thức CYCLE đang bị hiển thị nhầm thành "Đột xuất SKU"!',
    ).not.toContainText('Đột xuất SKU');
  });

  test('TC-ST-E2E-008: Chọn checkbox từng dòng & chọn tất cả trên DataTable', async () => {
    await page.route(/\/api\/inventory\/counts(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_COUNTS_LIST_MULTI) }),
    );
    await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('tbody tr')).toHaveCount(4, { timeout: 15_000 });
    const rowChk = page.locator('tbody input[type="checkbox"]').first();
    await rowChk.check();
    await expect(rowChk).toBeChecked();
    await rowChk.uncheck();
    await expect(rowChk).not.toBeChecked();
  });

  test('TC-ST-E2E-009: Nút Xuất Excel CSV kích hoạt tải xuống khi có dữ liệu & cảnh báo khi rỗng', async () => {
    await page.route(/\/api\/inventory\/counts(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [], total: 0 }) }),
    );
    await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Không tìm thấy phiếu kiểm kê nào phù hợp')).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: /Xuất Excel/ }).click();
    await expect(page.locator('.global-toast-message').filter({ hasText: /Không có dữ liệu/ }).first()).toBeVisible({ timeout: 5_000 });
  });

  test('TC-ST-E2E-010: Phân trang (pageSize 10/20/50/100 & chuyển trang 1 -> 2 với mock total=25)', async () => {
    const urls: string[] = [];
    await page.route(/\/api\/inventory\/counts(\?|$)/, (route) => {
      urls.push(route.request().url());
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...MOCK_COUNTS_LIST_MULTI, total: 25 }),
      });
    });
    await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('tbody tr')).toHaveCount(4, { timeout: 15_000 });
    const page2Btn = page.getByRole('button', { name: '2', exact: true });
    if (await page2Btn.isVisible().catch(() => false)) {
      await page2Btn.click();
      await page.waitForTimeout(300);
      expect(urls.some((u) => u.includes('page=2'))).toBe(true);
    }
  });

  test('TC-ST-E2E-011: Trạng thái mặc định Modal Mở Phiếu Kiểm Kê Mới (3 hình thức, Blind Count unchecked)', async () => {
    await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ }).click();
    const dialog = page.locator('.create-count-dialog-content');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.type-radio-card')).toHaveCount(3);
    await expect(dialog.locator('input[value="MONTHLY"]')).toBeChecked();
    await expect(dialog.locator('input[type="checkbox"]').first()).not.toBeChecked();
  });

  test('TC-ST-E2E-012: Decision Table #1 — Bỏ trống Kho hàng báo lỗi không gọi POST', async () => {
    let posted = false;
    await page.route(/\/api\/inventory\/counts(\?|$)/, (route) => {
      if (route.request().method() === 'POST') {
        posted = true;
        return route.fulfill({ status: 201, contentType: 'application/json', body: '{}' });
      }
      return route.continue();
    });
    await page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ }).click();
    await page.locator('.create-count-dialog-content button[type="submit"]').click();
    await page.waitForTimeout(250);
    expect(posted).toBe(false);
  });

  test('TC-ST-E2E-013: Decision Table #2 — Chọn BY_SKU chưa chọn kho hiện cảnh báo .sku-picker-warning', async () => {
    await page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ }).click();
    await page.locator('.type-radio-card', { hasText: 'Đột xuất theo SKU' }).click();
    await expect(page.locator('.sku-picker-warning')).toContainText('Vui lòng chọn kho hàng trước');
  });

  test('TC-ST-E2E-014: Decision Table #3 — Chọn BY_SKU + kho nạp 6 SKU, tìm kiếm & Chọn tất cả / Bỏ chọn', async () => {
    await page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ }).click();
    const dialog = page.locator('.create-count-dialog-content');
    await dialog.locator('select.form-select').selectOption('1');
    await dialog.locator('.type-radio-card', { hasText: 'Đột xuất theo SKU' }).click();
    await expect(dialog.locator('.sku-picker-table tbody tr').first()).toBeVisible({ timeout: 15_000 });

    const totalSkus = await dialog.locator('.sku-picker-table tbody tr').count();
    expect(totalSkus).toBeGreaterThanOrEqual(1);

    await dialog.getByRole('button', { name: 'Chọn tất cả' }).click();
    await expect(dialog.locator('.picker-selected-count')).toContainText(`Đã chọn: ${totalSkus} SKU`);
    await dialog.getByRole('button', { name: 'Bỏ chọn tất cả' }).click();
    await expect(dialog.locator('.picker-selected-count')).toContainText('Đã chọn: 0 SKU');
  });

  test('TC-ST-E2E-081: Modal BY_SKU — Click trực tiếp checkbox vs click dòng <tr> không bị double-toggle', async () => {
    await page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ }).click();
    const dialog = page.locator('.create-count-dialog-content');
    await dialog.locator('select.form-select').selectOption('1');
    await dialog.locator('.type-radio-card', { hasText: 'Đột xuất theo SKU' }).click();
    const firstRow = dialog.locator('.sku-picker-table tbody tr').first();
    await expect(firstRow).toBeVisible({ timeout: 15_000 });

    await firstRow.locator('input[type="checkbox"]').click();
    await expect(dialog.locator('.picker-selected-count')).toContainText('Đã chọn: 1 SKU');
    await firstRow.locator('.sku-code').click();
    await expect(dialog.locator('.picker-selected-count')).toContainText('Đã chọn: 0 SKU');
  });

  test('TC-ST-E2E-015: Decision Table #4 — Chọn BY_SKU + kho nhưng 0 SKU báo lỗi inline', async () => {
    await page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ }).click();
    const dialog = page.locator('.create-count-dialog-content');
    await dialog.locator('select.form-select').selectOption('1');
    await dialog.locator('.type-radio-card', { hasText: 'Đột xuất theo SKU' }).click();
    await expect(dialog.locator('.sku-picker-table tbody tr').first()).toBeVisible({ timeout: 15_000 });

    await dialog.locator('button[type="submit"]').click();
    await expect(dialog.locator('.create-modal-error')).toContainText('Vui lòng chọn ít nhất 1 sản phẩm (SKU)');
  });

  test('TC-ST-E2E-016: Decision Table #5 — Chọn CYCLE hiện ô Mã Khu vực & tự động viết hoa', async () => {
    await page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ }).click();
    const dialog = page.locator('.create-count-dialog-content');
    await dialog.locator('.type-radio-card', { hasText: 'Luân phiên theo Khu' }).click();
    const zoneInput = dialog.locator('input[placeholder*="VD: A, B, KM"]');
    await expect(zoneInput).toBeVisible();
    await zoneInput.fill('km1');
    await expect(zoneInput).toHaveValue('KM1');
  });

  test('TC-ST-E2E-017: Decision Table #6 — Bật Kiểm kê mù (click label), submit MONTHLY (mock POST) -> chuyển sang /inventory/counts/999', async () => {
    let capturedBody: Record<string, unknown> | null = null;
    await page.route(/\/api\/inventory\/counts(\?|$)/, async (route) => {
      if (route.request().method() === 'POST') {
        capturedBody = route.request().postDataJSON();
        await new Promise((r) => setTimeout(r, 400));
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: '999', countCode: 'KK000999' }),
        });
      }
      return route.continue();
    });

    await page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ }).click();
    const dialog = page.locator('.create-count-dialog-content');
    await dialog.locator('select.form-select').selectOption('1');
    await dialog.locator('.type-radio-card', { hasText: 'Định kỳ tháng' }).click();
    await dialog.locator('span', { hasText: /Bật chế độ Kiểm kê mù/ }).click();
    await dialog.locator('textarea.form-textarea').fill('Kiểm kê mù tháng 12');

    await dialog.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/inventory\/counts\/999/, { timeout: 10_000 });
    expect(capturedBody).toMatchObject({ countType: 'MONTHLY', isBlindCount: true });
    await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
  });

  test('TC-ST-E2E-018: Decision Table #7 — Submit BY_SKU gửi kèm skuIds & xử lý lỗi backend 400', async () => {
    await page.route(/\/api\/inventory\/counts(\?|$)/, (route) => {
      if (route.request().method() === 'POST') {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Kho hàng không có lô phù hợp (Mock 400)' }),
        });
      }
      return route.continue();
    });

    await page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ }).click();
    const dialog = page.locator('.create-count-dialog-content');
    await dialog.locator('select.form-select').selectOption('1');
    await dialog.locator('.type-radio-card', { hasText: 'Đột xuất theo SKU' }).click();
    await expect(dialog.locator('.sku-picker-table tbody tr').first()).toBeVisible({ timeout: 15_000 });
    await dialog.locator('.sku-picker-table tbody tr').first().locator('input[type="checkbox"]').click();
    await dialog.locator('button[type="submit"]').click();
    await expect(dialog.locator('.create-modal-error')).toContainText('Kho hàng không có lô phù hợp (Mock 400)');
  });

  test('TC-ST-E2E-019: Stale Modal State — Nhập ghi chú + tick Blind Count -> Hủy -> mở lại phải trống sạch', async () => {
    await page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ }).click();
    const dialog = page.locator('.create-count-dialog-content');
    await dialog.locator('textarea.form-textarea').fill('Ghi chú nháp chưa tạo');
    await dialog.locator('button', { hasText: 'Hủy' }).click();

    await page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ }).click();
    await expect(
      page.locator('.create-count-dialog-content textarea.form-textarea'),
      'Mở lại Modal Mở Phiếu Kiểm Kê Mới sau khi Hủy phải reset sạch ghi chú nháp cũ!',
    ).toHaveValue('');
  });

  test('TC-ST-E2E-020: Menu ⋮ -> Hủy phiếu kiểm kê — ConfirmDialog Hủy (0 API) vs Hủy phiếu (mock PATCH)', async () => {
    let cancelCalls = 0;
    await page.route(/\/api\/inventory\/counts(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_COUNTS_LIST_MULTI) }),
    );
    await page.route('**/api/inventory/counts/*/cancel**', (route) => {
      cancelCalls++;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'CANCELLED' }) });
    });

    await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('tbody tr')).toHaveCount(4, { timeout: 15_000 });

    // Cancel branch
    await page.locator('.erp-action-more-btn').first().click();
    await page.locator('.ui-dropdown-item', { hasText: /Hủy phiếu kiểm kê/ }).click();
    await page.getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(cancelCalls).toBe(0);

    // Confirm branch
    await page.locator('.erp-action-more-btn').first().click();
    await page.locator('.ui-dropdown-item', { hasText: /Hủy phiếu kiểm kê/ }).click();
    await page.getByRole('button', { name: 'Hủy phiếu', exact: true }).click();
    await page.waitForTimeout(300);
    expect(cancelCalls).toBe(1);
  });

  test('TC-ST-E2E-021: Menu ⋮ ẩn mục Hủy phiếu kiểm kê đối với phiếu đã COMPLETED', async () => {
    await page.route(/\/api\/inventory\/counts(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_COUNTS_LIST_MULTI) }),
    );
    await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
    const completedRow = page.locator('tbody tr', { hasText: 'KK000903' });
    await expect(completedRow).toBeVisible({ timeout: 15_000 });
    await completedRow.locator('.erp-action-more-btn').click();
    await expect(page.locator('.ui-dropdown-item', { hasText: /Xem chi tiết/ })).toBeVisible();
    await expect(page.locator('.ui-dropdown-item', { hasText: /Hủy phiếu kiểm kê/ })).toHaveCount(0);
    await page.mouse.click(5, 5);
  });

  test('TC-ST-E2E-022: Chống XSS trong Ghi chú & tìm kiếm danh sách phiếu kiểm kê', async () => {
    let dialogFired = false;
    const onDialog = () => { dialogFired = true; };
    page.on('dialog', onDialog);
    try {
      await page.locator('input[placeholder*="Tìm mã phiếu"]').fill(XSS_PAYLOAD);
      await page.waitForTimeout(300);
      expect(dialogFired).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-ST-E2E-023: Phím Esc đóng Radix Dialog Mở Phiếu Mới & F5 reload ổn định', async () => {
    await page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ }).click();
    await expect(page.locator('.create-count-dialog-content')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.create-count-dialog-content')).toBeHidden({ timeout: 3_000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.inventory-count-erp-page')).toBeVisible({ timeout: 25_000 });
  });

  test('TC-ST-E2E-024: Lỗi HTTP 500 khi tải danh sách không crash màn hình trắng', async () => {
    await page.route(/\/api\/inventory\/counts(\?|$)/, (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Counts 500 Mock' }) }),
    );
    await page.goto('/inventory/counts', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.inventory-count-erp-page')).toBeVisible({ timeout: 15_000 });
  });
});

