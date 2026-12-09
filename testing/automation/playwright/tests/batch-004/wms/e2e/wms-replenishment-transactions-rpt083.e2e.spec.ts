import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import {
  XSS_PAYLOAD,
  saveEvidenceScreenshot,
  uiLogin,
} from '../helpers/wms-env';
import {
  MOCK_REPLENISHMENT_DATA,
  MOCK_TRANSACTIONS_PAGE1,
} from '../helpers/wms-mocks';

test.describe('BATCH-004 E2E — Auto-Replenishment, Inventory Transactions & RPT-083', () => {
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

  // ==================== AUTO-REPLENISHMENT ====================

  test('TC-WMS-E2E-095: /inventory/replenishment — Staging thực tế bỏ tick "Chỉ hiện mã cần đặt thêm" phải thấy > 0 sản phẩm', async () => {
    await page.goto('/inventory/replenishment', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.rep-page h2')).toContainText('Đề Xuất Đặt Hàng Tự Động', { timeout: 20_000 });
    await expect(page.locator('.rep-empty', { hasText: 'Đang phân tích' })).toHaveCount(0, { timeout: 15_000 });

    const onlyChk = page.locator('.rep-chk input[type="checkbox"]');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/replenishment') && r.url().includes('onlySuggested=false')),
      onlyChk.uncheck(),
    ]);
    await saveEvidenceScreenshot(page, 'b4-e2e-replenishment-staging-empty-bug.png');
    const rowCount = await page.locator('table.dms-ledger-table tbody tr').count();
    expect(rowCount, 'Bug backend NOT productType=REJECTED khiến bảng Auto-Replenishment trả 0 sản phẩm trên Staging!').toBeGreaterThan(0);
  });

  test('TC-WMS-E2E-096: /inventory/replenishment — Bảng gợi ý đủ 3 mức (CRITICAL/WARNING/OK) & disable checkbox dòng OK', async () => {
    await page.route('**/api/inventory/replenishment**', (route) => {
      if (route.request().method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_REPLENISHMENT_DATA) });
      }
      return route.continue();
    });
    await page.goto('/inventory/replenishment', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('table.dms-ledger-table tbody tr')).toHaveCount(3, { timeout: 15_000 });
    await expect(page.locator('.rep-urg.red')).toContainText('Khẩn cấp');
    await expect(page.locator('.rep-urg.amber')).toContainText('Cần đặt');
    await expect(page.locator('.rep-urg.green')).toContainText('Đủ hàng');

    const rowCheckboxes = page.locator('table.dms-ledger-table tbody input[type="checkbox"]');
    await expect(rowCheckboxes.nth(0)).toBeChecked();
    await expect(rowCheckboxes.nth(1)).toBeChecked();
    await expect(rowCheckboxes.nth(2)).toBeDisabled();
    await expect(page.locator('.rep-actions button.dms-btn-steel')).toContainText('Tạo PO Nháp (2 SKU)');
    await saveEvidenceScreenshot(page, 'b4-e2e-replenishment-mock.png');
  });

  test('TC-WMS-E2E-097: /inventory/replenishment — Bỏ chọn hết checkbox disable nút Tạo PO Nháp', async () => {
    await page.route('**/api/inventory/replenishment**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_REPLENISHMENT_DATA) }),
    );
    await page.goto('/inventory/replenishment', { waitUntil: 'domcontentloaded' });
    const rowCheckboxes = page.locator('table.dms-ledger-table tbody input[type="checkbox"]');
    await expect(rowCheckboxes).toHaveCount(3, { timeout: 15_000 });

    await rowCheckboxes.nth(0).uncheck();
    await rowCheckboxes.nth(1).uncheck();
    const createPoBtn = page.locator('.rep-actions button.dms-btn-steel');
    await expect(createPoBtn).toContainText('Tạo PO Nháp (0 SKU)');
    await expect(createPoBtn).toBeDisabled();

    await rowCheckboxes.nth(0).check();
    await expect(createPoBtn).toContainText('Tạo PO Nháp (1 SKU)');
    await expect(createPoBtn).toBeEnabled();
  });

  test('TC-WMS-E2E-098: /inventory/replenishment — Tìm mã SKU & kiểm tra đồng bộ số SKU trên nút Tạo PO Nháp', async () => {
    await page.route('**/api/inventory/replenishment**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_REPLENISHMENT_DATA) }),
    );
    await page.goto('/inventory/replenishment', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('table.dms-ledger-table tbody tr')).toHaveCount(3, { timeout: 15_000 });

    await page.locator('.rep-params-bar input[type="text"]').fill('SKU-CRIT-01');
    await expect(page.locator('table.dms-ledger-table tbody tr')).toHaveCount(1);
    await expect(
      page.locator('.rep-actions button.dms-btn-steel'),
      'Nút Tạo PO Nháp phải phản ánh đúng số SKU đang khớp bộ lọc sẽ được tạo PO (1 SKU) thay vì đếm cả SKU bị ẩn (2 SKU)!',
    ).toContainText('Tạo PO Nháp (1 SKU)');
  });

  test('TC-WMS-E2E-099: /inventory/replenishment — Đổi Lead time, Tồn an toàn (biên 0) & click <label> Chỉ hiện mã cần đặt thêm', async () => {
    const urls: string[] = [];
    await page.route('**/api/inventory/replenishment**', (route) => {
      urls.push(route.request().url());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_REPLENISHMENT_DATA) });
    });
    await page.goto('/inventory/replenishment', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('table.dms-ledger-table tbody tr')).toHaveCount(3, { timeout: 15_000 });

    const numInputs = page.locator('.rep-params-bar input[type="number"]');
    await numInputs.nth(0).fill('5');
    await numInputs.nth(1).fill('0');
    await page.locator('.rep-chk span', { hasText: 'Chỉ hiện mã cần đặt thêm' }).click();
    await page.waitForTimeout(300);

    expect(urls.some((u) => u.includes('leadTimeDays=5'))).toBe(true);
    expect(urls.some((u) => u.includes('safetyStockDays=0'))).toBe(true);
    expect(urls.some((u) => u.includes('onlySuggested=false'))).toBe(true);
  });

  test('TC-WMS-E2E-100: /inventory/replenishment — Combined E2E bấm Tạo PO Nháp (mock POST) + Double-Click Guard -> /purchase/purchase-orders', async () => {
    let poCalls = 0;
    await page.route('**/api/inventory/replenishment**', (route) => {
      if (route.request().method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_REPLENISHMENT_DATA) });
      }
      return route.continue();
    });
    await page.route('**/api/inventory/replenishment/create-po', async (route) => {
      poCalls++;
      await new Promise((r) => setTimeout(r, 500));
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ id: '777', poCode: 'PO-AUTO-20261209-7777', message: 'Đã tạo PO nháp PO-AUTO-20261209-7777' }),
      });
    });

    await page.goto('/inventory/replenishment', { waitUntil: 'domcontentloaded' });
    const createPoBtn = page.locator('.rep-actions button.dms-btn-steel');
    await expect(createPoBtn).toBeEnabled({ timeout: 15_000 });

    await createPoBtn.click();
    await expect(createPoBtn).toBeDisabled();
    await expect(createPoBtn).toContainText('Đang tạo PO...');
    await createPoBtn.click({ force: true }).catch(() => {});
    await expect(page).toHaveURL(/\/purchase\/purchase-orders/, { timeout: 10_000 });
    expect(poCalls).toBe(1);
  });

  test('TC-WMS-E2E-101: /inventory/replenishment — Chống XSS trong Tìm mã SKU & lỗi HTTP 500', async () => {
    let dialogFired = false;
    const onDialog = () => {
      dialogFired = true;
    };
    page.on('dialog', onDialog);
    try {
      await page.route('**/api/inventory/replenishment**', (route) =>
        route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Replenishment 500 Mock' }) }),
      );
      await page.goto('/inventory/replenishment', { waitUntil: 'domcontentloaded' });
      await expect(page.getByText('Replenishment 500 Mock').first()).toBeVisible({ timeout: 10_000 });
      await page.locator('.rep-params-bar input[type="text"]').fill(XSS_PAYLOAD);
      expect(dialogFired).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-WMS-E2E-102: /inventory/replenishment — F5 reload ổn định', async () => {
    await page.goto('/inventory/replenishment', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.rep-page h2')).toBeVisible({ timeout: 25_000 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.rep-page h2')).toBeVisible({ timeout: 30_000 });
  });

  // ==================== INVENTORY TRANSACTIONS ====================

  test('TC-WMS-E2E-103: /inventory/transactions — Summary Strip 4 chỉ số, Biến động ròng & bảng IN/OUT (mock)', async () => {
    await page.route('**/api/inventory/transactions**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_TRANSACTIONS_PAGE1) }),
    );
    await page.goto('/inventory/transactions', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.inventory-transactions-page h2')).toContainText('Nhật Ký Giao Dịch Kho', { timeout: 20_000 });
    await expect(page.locator('.it-summary-item')).toHaveCount(4);
    await expect(page.locator('.it-summary-item').nth(0)).toContainText('60');
    await expect(page.locator('.it-summary-item').nth(1)).toContainText('+500');
    await expect(page.locator('.it-summary-item').nth(2)).toContainText('-150');
    await expect(page.locator('.it-summary-item').nth(3)).toContainText('+350');
    await expect(page.locator('table.it-table tbody tr')).toHaveCount(2);
    await saveEvidenceScreenshot(page, 'b4-e2e-transactions-table.png');
  });

  test('TC-WMS-E2E-104: /inventory/transactions — Tìm kiếm debounce 350ms + nút xóa X', async () => {
    const urls: string[] = [];
    await page.route('**/api/inventory/transactions**', (route) => {
      urls.push(route.request().url());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_TRANSACTIONS_PAGE1) });
    });
    await page.goto('/inventory/transactions', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('table.it-table tbody tr')).toHaveCount(2, { timeout: 15_000 });

    const searchInput = page.locator('.it-search-box input');
    await searchInput.fill('TXN-IN-20261209-01');
    await page.waitForTimeout(500);
    expect(urls.some((u) => u.includes('search=TXN-IN-20261209-01'))).toBe(true);

    await page.locator('.it-search-clear').click();
    await expect(searchInput).toHaveValue('');
  });

  test('TC-WMS-E2E-105: /inventory/transactions — Lọc Kho, Chiều GD (IN/OUT) & kiểm tra dropdown Nghiệp vụ có đủ SALES_RETURN', async () => {
    await page.goto('/inventory/transactions', { waitUntil: 'domcontentloaded' });
    const selects = page.locator('.it-filter-dropdowns select');
    await expect(selects).toHaveCount(3, { timeout: 15_000 });

    const [rDir] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/transactions') && r.url().includes('direction=IN')),
      selects.nth(1).selectOption('IN'),
    ]);
    expect(rDir.status()).toBe(200);

    const refOptions = await selects.nth(2).locator('option').evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));
    expect(
      refOptions,
      'Dropdown Nghiệp vụ thiếu loại SALES_RETURN (Đổi trả điểm bán) dù backend SalesReturnService ghi referenceType=SALES_RETURN!',
    ).toContain('SALES_RETURN');
  });

  test('TC-WMS-E2E-106: /inventory/transactions — 5 chip thời gian (ALL/TODAY/7DAYS/THIS_MONTH/CUSTOM) & nút Đặt lại', async () => {
    await page.goto('/inventory/transactions', { waitUntil: 'domcontentloaded' });
    const chips = page.locator('.it-date-chip');
    await expect(chips).toHaveCount(5, { timeout: 15_000 });

    await chips.nth(1).click();
    await expect(chips.nth(1)).toHaveClass(/active/);
    await expect(page.locator('.it-reset-btn')).toBeVisible();

    await chips.nth(4).click();
    await expect(page.locator('.it-custom-date-inputs input[type="date"]')).toHaveCount(2);

    await page.locator('.it-reset-btn').click();
    await expect(chips.nth(0)).toHaveClass(/active/);
    await expect(page.locator('.it-reset-btn')).toBeHidden();
  });

  test('TC-WMS-E2E-107: /inventory/transactions — BVA fromDate > toDate trong chế độ Tuỳ chọn không crash UI', async () => {
    await page.goto('/inventory/transactions', { waitUntil: 'domcontentloaded' });
    await page.locator('.it-date-chip', { hasText: 'Tuỳ chọn' }).click();
    const dates = page.locator('.it-custom-date-inputs input[type="date"]');
    await dates.nth(0).fill('2026-12-31');
    await dates.nth(1).fill('2026-01-01');
    await page.waitForTimeout(300);
    await expect(page.locator('.inventory-transactions-page h2')).toBeVisible();
  });

  test('TC-WMS-E2E-108: /inventory/transactions — Mở Modal Chi tiết giao dịch, đóng bằng Đóng/X/overlay & phím Esc', async () => {
    await page.route('**/api/inventory/transactions**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_TRANSACTIONS_PAGE1) }),
    );
    await page.goto('/inventory/transactions', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('table.it-table tbody tr')).toHaveCount(2, { timeout: 15_000 });

    // Click row
    await page.locator('table.it-table tbody tr').first().click();
    const modal = page.locator('.it-modal-card');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('TXN-IN-20261209-01');
    await expect(modal).toContainText('PO-2026-0010');
    await page.locator('.it-modal-footer button', { hasText: 'Đóng' }).click();
    await expect(modal).toBeHidden();

    // Click Eye icon & try Esc
    await page.locator('.it-action-btn').first().click();
    await expect(modal).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(modal, 'Nhấn Esc phải đóng Modal Chi tiết giao dịch').toBeHidden({ timeout: 2_500 });
  });

  test('TC-WMS-E2E-109: /inventory/transactions — Phân trang (Trước/Sau disabled ở biên & đổi limit reset về trang 1)', async () => {
    const urls: string[] = [];
    await page.route('**/api/inventory/transactions**', (route) => {
      urls.push(route.request().url());
      const u = new URL(route.request().url());
      const pg = Number(u.searchParams.get('page') || 1);
      const lim = Number(u.searchParams.get('limit') || 25);
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...MOCK_TRANSACTIONS_PAGE1,
          pagination: { total: 60, page: pg, limit: lim, totalPages: Math.ceil(60 / lim) },
        }),
      });
    });

    await page.goto('/inventory/transactions', { waitUntil: 'domcontentloaded' });
    const prevBtn = page.locator('.it-pagination-controls button', { hasText: 'Trước' });
    const nextBtn = page.locator('.it-pagination-controls button', { hasText: 'Sau' });
    await expect(prevBtn).toBeDisabled({ timeout: 15_000 });
    await expect(nextBtn).toBeEnabled();

    await nextBtn.click();
    await expect(page.locator('.it-page-display')).toContainText('Trang 2 / 3');
    await expect(prevBtn).toBeEnabled();

    await nextBtn.click();
    await expect(page.locator('.it-page-display')).toContainText('Trang 3 / 3');
    await expect(nextBtn).toBeDisabled();

    await page.locator('.it-limit-selector select').selectOption('50');
    await expect(page.locator('.it-page-display')).toContainText('Trang 1 / 2');
    expect(urls.some((u) => u.includes('limit=50'))).toBe(true);
  });

  test('TC-WMS-E2E-110: /inventory/transactions — Nút Xuất Excel gọi đúng /api/inventory/transactions/export kèm bộ lọc', async () => {
    await page.goto('/inventory/transactions', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.it-filter-dropdowns select').nth(1)).toBeVisible({ timeout: 15_000 });
    await page.locator('.it-filter-dropdowns select').nth(1).selectOption('IN');

    const [exportResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/transactions/export') && r.url().includes('direction=IN')),
      page.getByRole('button', { name: 'Xuất Excel' }).click(),
    ]);
    expect(exportResp.status()).toBe(200);
    expect(exportResp.headers()['content-type'] || '').toContain('spreadsheetml.sheet');
  });

  test('TC-WMS-E2E-111: /inventory/transactions — HTTP 500 hiển thị .it-error-banner & chống XSS trong search', async () => {
    let dialogFired = false;
    const onDialog = () => {
      dialogFired = true;
    };
    page.on('dialog', onDialog);
    try {
      await page.route('**/api/inventory/transactions**', (route) =>
        route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Txn 500 Mock' }) }),
      );
      await page.goto('/inventory/transactions', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.it-error-banner')).toContainText('Txn 500 Mock', { timeout: 10_000 });
      await page.locator('.it-search-box input').fill(XSS_PAYLOAD);
      expect(dialogFired).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  // ==================== RPT-083 ====================

  test('TC-WMS-E2E-112: /inventory/rpt083 — Trạng thái mặc định, 18 cột & Thu gọn/Mở bộ lọc', async () => {
    await page.goto('/inventory/rpt083', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.rpt083-container h2')).toContainText('Báo cáo Tồn kho NPP (RPT083)', { timeout: 20_000 });
    await expect(page.locator('table.rpt-table tbody tr').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('table.rpt-table thead th')).toHaveCount(18);

    await page.getByRole('button', { name: 'Thu gọn bộ lọc' }).click();
    await expect(page.locator('.rpt083-filter-grid')).toBeHidden();
    await page.getByRole('button', { name: 'Mở bộ lọc' }).click();
    await expect(page.locator('.rpt083-filter-grid')).toBeVisible();
    await saveEvidenceScreenshot(page, 'b4-e2e-rpt083-default.png');
  });

  test('TC-WMS-E2E-113: /inventory/rpt083 — Công tắc Hiện số lô ẩn/hiện đúng 4 cột lô (18 <-> 14 cột)', async () => {
    await page.goto('/inventory/rpt083', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('table.rpt-table thead th')).toHaveCount(18, { timeout: 15_000 });

    await page.locator('.rpt083-toggle-switch').click();
    await expect(page.locator('table.rpt-table thead th')).toHaveCount(14);
    await expect(page.locator('table.rpt-table thead')).not.toContainText('Số lô');

    await page.locator('.rpt083-toggle-switch').click();
    await expect(page.locator('table.rpt-table thead th')).toHaveCount(18);
    await expect(page.locator('table.rpt-table thead')).toContainText('Số lô');
  });

  test('TC-WMS-E2E-114: /inventory/rpt083 — Lọc theo Trạng thái, Tồn kho, Loại SP + bấm Tìm kiếm', async () => {
    await page.goto('/inventory/rpt083', { waitUntil: 'domcontentloaded' });
    const selects = page.locator('.rpt083-filter-grid select');
    await expect(selects).toHaveCount(6, { timeout: 15_000 });

    await selects.nth(2).selectOption('GOOD');
    await selects.nth(3).selectOption('POSITIVE');
    const [resp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/rpt083') && r.url().includes('status=GOOD') && r.url().includes('stockFilter=POSITIVE')),
      page.getByRole('button', { name: 'Tìm kiếm' }).click(),
    ]);
    expect(resp.status()).toBe(200);
  });

  test('TC-WMS-E2E-115: /inventory/rpt083 — Lọc theo Loại thời gian (EXP) & phím Enter trong ô Mã/Tên SP tự tìm kiếm', async () => {
    await page.goto('/inventory/rpt083', { waitUntil: 'domcontentloaded' });
    const searchProd = page.locator('input[placeholder="Mã hoặc tên sản phẩm"]');
    await expect(searchProd).toBeVisible({ timeout: 15_000 });
    await searchProd.fill('SKU-NUOC-001');

    const [resp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/rpt083') && r.url().includes('searchProduct=SKU-NUOC-001')),
      searchProd.press('Enter'),
    ]);
    expect(resp.status()).toBe(200);
    await expect(page.locator('table.rpt-table tbody')).toContainText('SKU-NUOC-001');
  });

  test('TC-WMS-E2E-116: /inventory/rpt083 — Nút Xoá lọc reset sạch toàn bộ 10 trường & gọi lại API', async () => {
    await page.goto('/inventory/rpt083', { waitUntil: 'domcontentloaded' });
    const searchProd = page.locator('input[placeholder="Mã hoặc tên sản phẩm"]');
    const lotInput = page.locator('input[placeholder="Số lô"]');
    await searchProd.fill('ABC');
    await lotInput.fill('LOT-XYZ');
    await page.locator('.rpt083-filter-grid select').nth(2).selectOption('EXPIRED');

    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/rpt083')),
      page.getByRole('button', { name: 'Xoá lọc' }).click(),
    ]);
    await expect(searchProd).toHaveValue('');
    await expect(lotInput).toHaveValue('');
    await expect(page.locator('.rpt083-filter-grid select').nth(2)).toHaveValue('');
  });

  test('TC-WMS-E2E-117: /inventory/rpt083 — Thao tác Copy/Paste (Ctrl+C/Ctrl+V) & chống XSS trong ô tìm kiếm', async () => {
    let dialogFired = false;
    const onDialog = () => {
      dialogFired = true;
    };
    page.on('dialog', onDialog);
    try {
      await page.goto('/inventory/rpt083', { waitUntil: 'domcontentloaded' });
      const lotInput = page.locator('input[placeholder="Số lô"]');
      const searchProd = page.locator('input[placeholder="Mã hoặc tên sản phẩm"]');
      await lotInput.fill('SKU-NUOC-001');
      await lotInput.click();
      await page.keyboard.press('Control+A');
      await page.keyboard.press('Control+C');
      await searchProd.click();
      await page.keyboard.press('Control+V');
      await expect(searchProd).toHaveValue('SKU-NUOC-001');

      await searchProd.fill(XSS_PAYLOAD);
      await searchProd.press('Enter');
      await page.waitForTimeout(400);
      expect(dialogFired).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-WMS-E2E-118: /inventory/rpt083 — Phân trang 4 nút (Đầu/Trước/Sau/Cuối) & đổi limit 10/20/50/100', async () => {
    await page.route('**/api/inventory/rpt083**', (route) => {
      const u = new URL(route.request().url());
      const pg = Number(u.searchParams.get('page') || 1);
      const lim = Number(u.searchParams.get('limit') || 50);
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [
            {
              id: `row-${pg}`,
              index: (pg - 1) * lim + 1,
              productCode: 'SKU-PAG-01',
              productName: `Sản phẩm trang ${pg}`,
              type: 'FG',
              qtyBig: 2,
              qtySmall: 0,
              unitBig: 'Thùng',
              unitSmall: 'Chai',
              totalSmall: 24,
              price: 10000,
              amount: 240000,
              actualBig: null,
              actualSmall: null,
              status: 'GOOD',
              lotNumber: 'LOT-P1',
              mfgDate: '01/01/2026',
              expDate: '01/01/2027',
              expiryAlertLevel: 'SAFE',
              locationCode: 'A-H1-P01',
            },
          ],
          pagination: { total: 45, page: pg, limit: lim },
        }),
      });
    });

    await page.goto('/inventory/rpt083', { waitUntil: 'domcontentloaded' });
    await page.locator('.rpt083-pagination-info select').selectOption('20');
    await expect(page.locator('.rpt083-pagination-controls')).toContainText('1 - 20 / 45', { timeout: 10_000 });
    const btns = page.locator('.rpt083-pagination-buttons button');
    await expect(btns.nth(0)).toBeDisabled();
    await expect(btns.nth(1)).toBeDisabled();
    await expect(btns.nth(2)).toBeEnabled();

    await btns.nth(3).click(); // Last page (3)
    await expect(page.locator('.rpt083-pagination-controls')).toContainText('41 - 45 / 45');
    await expect(btns.nth(2)).toBeDisabled();
    await expect(btns.nth(3)).toBeDisabled();
  });

  test('TC-WMS-E2E-119: /inventory/rpt083 — Nút Xuất Excel gọi đúng /api/inventory/rpt083/export kèm bộ lọc', async () => {
    await page.goto('/inventory/rpt083', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.rpt083-filter-grid select').nth(2)).toBeVisible({ timeout: 15_000 });
    await page.locator('.rpt083-filter-grid select').nth(2).selectOption('GOOD');

    const [exportResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/rpt083/export') && r.url().includes('status=GOOD')),
      page.getByRole('button', { name: 'Xuất Excel' }).click(),
    ]);
    expect(exportResp.status()).toBe(200);
    expect(exportResp.headers()['content-type'] || '').toContain('spreadsheetml.sheet');
  });

  test('TC-WMS-E2E-120: /inventory/rpt083 — HTTP 500 hiện .rpt083-error-box & F5 Reload', async () => {
    await page.route('**/api/inventory/rpt083**', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'RPT083 500 Mock' }) }),
    );
    await page.goto('/inventory/rpt083', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.rpt083-error-box')).toContainText('RPT083 500 Mock', { timeout: 10_000 });

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('table.rpt-table tbody tr').first()).toBeVisible({ timeout: 15_000 });
  });
});

