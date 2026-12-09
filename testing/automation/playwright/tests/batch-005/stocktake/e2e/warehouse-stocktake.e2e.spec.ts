import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import {
  XSS_PAYLOAD,
  saveEvidenceScreenshot,
  uiLogin,
} from '../helpers/st-env';
import {
  MOCK_COUNTS_LIST_MULTI,
  makeBlindCountDetail,
  makeCountDetail,
} from '../helpers/st-mocks';

test.describe('BATCH-005 E2E — Không Gian Kiểm Kê Thủ Kho (/warehouse/stocktake & /:id)', () => {
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    await uiLogin(page, 'warehouse');
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  async function openMockWhDetail(detailObj: Record<string, unknown>, id = '901') {
    await page.route(new RegExp(`/api/inventory/counts/${id}(\\?|$)`), (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detailObj) }),
    );
    await page.goto(`/warehouse/stocktake/${id}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wh-stocktake-detail .wh-meta-title h2')).toBeVisible({ timeout: 20_000 });
  }

  test('TC-ST-E2E-049: /warehouse/stocktake — Trạng thái mặc định Thủ kho (4 KPI, 5 tabs, 0 nút tạo phiếu, hiện KK-202611-9001)', async () => {
    await page.goto('/warehouse/stocktake', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.erp-kpi-card')).toHaveCount(4, { timeout: 20_000 });
    await expect(page.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/ })).toHaveCount(0);
    await expect(page.locator('.inventory-count-erp-page')).toContainText('KK-202611-9001');
    await saveEvidenceScreenshot(page, 'b5-e2e-wh-stocktake-list.png');
  });

  test('TC-ST-E2E-050: /warehouse/stocktake — Chuyển 5 tab & deep-link ?status=REJECTED', async () => {
    await page.goto('/warehouse/stocktake?status=REJECTED', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.erp-kpi-card')).toHaveCount(4, { timeout: 20_000 });

    const [rWait] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/counts') && r.url().includes('status=WAITING_APPROVAL')),
      page.getByRole('button', { name: /Chờ duyệt/ }).click(),
    ]);
    expect(rWait.status()).toBe(200);
    await page.getByRole('button', { name: /Tất cả phiếu/ }).click();
  });

  test('TC-ST-E2E-051: /warehouse/stocktake — Gõ từ khóa ô tìm kiếm phải tự động gọi API', async () => {
    let searchFired = false;
    const onReq = (req: { url: () => string }) => {
      if (req.url().includes('/api/inventory/counts') && req.url().includes('search=KK-WH-SEARCH')) {
        searchFired = true;
      }
    };
    page.on('request', onReq);
    try {
      await page.goto('/warehouse/stocktake', { waitUntil: 'domcontentloaded' });
      const searchInput = page.locator('input[placeholder*="Tìm mã phiếu"]');
      await expect(searchInput).toBeVisible({ timeout: 20_000 });
      await searchInput.fill('KK-WH-SEARCH');
      await page.waitForTimeout(1000);
      expect(
        searchFired,
        'WarehouseStocktakeList.jsx không gọi API khi nhập ô tìm kiếm (thiếu filters.search trong deps)!',
      ).toBe(true);
    } finally {
      page.off('request', onReq);
    }
  });

  test('TC-ST-E2E-052: /warehouse/stocktake — Bộ lọc Kho, Trạng thái, Hình thức, Tháng này & Đặt lại', async () => {
    await page.goto('/warehouse/stocktake', { waitUntil: 'domcontentloaded' });
    const selects = page.locator('.erp-filter-select');
    await expect(selects).toHaveCount(3, { timeout: 20_000 });
    const [r] = await Promise.all([
      page.waitForResponse((resp) => resp.url().includes('/api/inventory/counts') && resp.url().includes('countType=MONTHLY')),
      selects.nth(2).selectOption('MONTHLY'),
    ]);
    expect(r.status()).toBe(200);
    const dateBtn = page.locator('.erp-date-filter-btn');
    await dateBtn.click();
    await expect(dateBtn).toContainText('Đang lọc tháng');
    const resetBtn = page.getByRole('button', { name: /Đặt lại/ });
    if (await resetBtn.isVisible().catch(() => false)) {
      await resetBtn.click();
    } else {
      await dateBtn.click();
    }
  });

  test('TC-ST-E2E-053: /warehouse/stocktake — Nhãn nút đổi "Thực hiện kiểm kê" (DRAFT/REJECTED) vs "Xem chi tiết" (WAITING/COMPLETED)', async () => {
    await page.route(/\/api\/inventory\/counts(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_COUNTS_LIST_MULTI) }),
    );
    await page.goto('/warehouse/stocktake', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('tbody tr')).toHaveCount(4, { timeout: 15_000 });
    await expect(page.locator('tbody tr', { hasText: 'KK000901' })).toContainText('Thực hiện kiểm kê');
    await expect(page.locator('tbody tr', { hasText: 'KK000904' })).toContainText('Thực hiện kiểm kê');
    await expect(page.locator('tbody tr', { hasText: 'KK000902' })).toContainText('Xem chi tiết');
    await expect(page.locator('tbody tr', { hasText: 'KK000903' })).toContainText('Xem chi tiết');
  });

  test('TC-ST-E2E-054: Combined E2E — Từ /warehouse/stocktake click KK-202611-9001 -> sang /warehouse/stocktake/1 hiện banner khóa', async () => {
    await page.goto('/warehouse/stocktake', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.erp-count-code', { hasText: 'KK-202611-9001' })).toBeVisible({ timeout: 20_000 });
    await page.locator('.erp-count-code', { hasText: 'KK-202611-9001' }).click();
    await expect(page).toHaveURL(/\/warehouse\/stocktake\/1/);
    await expect(page.locator('.wh-waiting-alert')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.wh-qty-input')).toHaveCount(0);
  });

  test('TC-ST-E2E-055: /warehouse/stocktake/:id (DRAFT) — nhập SL thực tế realtime tiến độ/lệch & chặn số âm -3', async () => {
    await openMockWhDetail(makeCountDetail());
    const inputs = page.locator('.wh-qty-input');
    await expect(inputs).toHaveCount(2);

    await inputs.nth(0).fill('-3');
    await expect(inputs.nth(0)).toHaveValue('');

    await inputs.nth(0).fill('95');
    await expect(page.locator('.wh-var-minus')).toHaveText('-5');
    await inputs.nth(1).fill('55');
    await expect(page.locator('.wh-var-plus')).toHaveText('+5');
    await expect(page.locator('.wh-meta-grid')).toContainText('2/2 dòng (2 dòng lệch)');
  });

  test('TC-ST-E2E-056: /warehouse/stocktake/:id (DRAFT) — Chọn lý do mẫu preset & Điền khớp tồn HT (Confirm Hủy vs Điền)', async () => {
    await openMockWhDetail(makeCountDetail());
    await page.locator('.wh-qty-input').nth(0).fill('95');
    await page.locator('.wh-reason-box select').first().selectOption('Hư hỏng / Bể vỡ trong kho');
    await expect(page.locator('.wh-reason-input').first()).toHaveValue('Hư hỏng / Bể vỡ trong kho');

    await page.locator('.wh-btn-autofill').click();
    await page.getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    await expect(page.locator('.wh-qty-input').nth(1)).toHaveValue('');

    await page.locator('.wh-btn-autofill').click();
    await page.getByRole('button', { name: 'Điền tự động' }).click();
    await expect(page.locator('.wh-qty-input').nth(1)).toHaveValue('50');
  });

  test('TC-ST-E2E-057: /warehouse/stocktake/:id — Click <label> Chỉ hiện dòng có chênh lệch & tìm kiếm SKU/lô', async () => {
    await openMockWhDetail(makeCountDetail());
    await page.locator('.wh-qty-input').nth(0).fill('95');
    await page.locator('.wh-qty-input').nth(1).fill('50');

    await page.locator('.wh-checkbox span', { hasText: 'Chỉ hiện dòng có chênh lệch' }).click();
    await expect(page.locator('table.wh-detail-table tbody tr')).toHaveCount(1);
    await page.locator('.wh-checkbox span', { hasText: 'Chỉ hiện dòng có chênh lệch' }).click();
    await expect(page.locator('table.wh-detail-table tbody tr')).toHaveCount(2);

    await page.locator('.wh-search-inline input').fill('SKU-MI-002');
    await expect(page.locator('table.wh-detail-table tbody tr')).toHaveCount(1);
  });

  test('TC-ST-E2E-058: /warehouse/stocktake/:id — Lưu tạm (mock PUT) + Double-Click Guard', async () => {
    let putCalls = 0;
    await page.route('**/api/inventory/counts/901/items**', async (route) => {
      putCalls++;
      await new Promise((r) => setTimeout(r, 400));
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeCountDetail()) });
    });
    await openMockWhDetail(makeCountDetail());
    const saveBtn = page.locator('.wh-btn-save');
    await saveBtn.click();
    await expect(saveBtn).toBeDisabled();
    await saveBtn.click({ force: true }).catch(() => {});
    await expect(page.getByText('Đã lưu nháp số liệu kiểm kê.').first()).toBeVisible({ timeout: 6_000 });
    expect(putCalls).toBe(1);
  });

  test('TC-ST-E2E-059: /warehouse/stocktake/:id — Decision Table Gửi kết quả (thiếu SL, lệch thiếu lý do, hợp lệ Hủy vs Gửi)', async () => {
    let submitCalls = 0;
    await page.route('**/api/inventory/counts/901/items**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeCountDetail()) }),
    );
    await page.route('**/api/inventory/counts/901/submit**', (route) => {
      submitCalls++;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'WAITING_APPROVAL' }) });
    });

    await openMockWhDetail(makeCountDetail());
    // 1. Uncounted
    await page.locator('.wh-btn-submit').click();
    await expect(page.getByText(/chưa nhập số lượng thực tế/).first()).toBeVisible({ timeout: 5_000 });

    // 2. Variance missing reason
    await page.locator('.wh-qty-input').nth(0).fill('95');
    await page.locator('.wh-qty-input').nth(1).fill('50');
    await page.locator('.wh-btn-submit').click();
    await expect(page.getByText(/chưa có lý do giải trình/).first()).toBeVisible({ timeout: 5_000 });

    // 3. Valid -> Cancel vs Confirm
    await page.locator('.wh-reason-input').first().fill('Vỡ khi xếp');
    await page.locator('.wh-btn-submit').click();
    await page.getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(submitCalls).toBe(0);

    await page.locator('.wh-btn-submit').click();
    await page.getByRole('button', { name: 'Gửi kết quả', exact: true }).click();
    await expect(page.getByText('Đã gửi kết quả kiểm kê cho Admin phê duyệt!').first()).toBeVisible({ timeout: 6_000 });
    expect(submitCalls).toBe(1);
  });

  test('TC-ST-E2E-060: /warehouse/stocktake/:id (REJECTED) — hiện banner tách lý do từ chối, mở sửa & nút "Gửi lại kết quả"', async () => {
    await openMockWhDetail(
      makeCountDetail({
        id: '904',
        countCode: 'KK000904',
        status: 'REJECTED',
        notes: 'Phiếu tháng 12\n[Lý do: Đếm lại lô LOT-001 vì chênh lớn]',
      }),
      '904',
    );
    await expect(page.locator('.wh-reject-alert')).toContainText('Đếm lại lô LOT-001 vì chênh lớn');
    await expect(page.locator('.wh-btn-submit')).toContainText('Gửi lại kết quả');
    await expect(page.locator('.wh-qty-input').first()).toBeVisible();
  });

  test('TC-ST-E2E-061: /warehouse/stocktake/:id (COMPLETED) — hiện banner hoàn tất, khóa input & hiện nút Xuất Excel', async () => {
    await openMockWhDetail(makeCountDetail({ id: '903', countCode: 'KK000903', status: 'COMPLETED' }), '903');
    await expect(page.locator('.wh-completed-alert')).toBeVisible();
    await expect(page.locator('.wh-btn-excel')).toBeVisible();
    await expect(page.locator('.wh-qty-input')).toHaveCount(0);
  });

  test('TC-ST-E2E-062: Kiểm kê mù (Blind Count) — Ẩn cột Tồn hệ thống, ẩn nút Điền khớp & hiện badge Kiểm kê mù', async () => {
    await openMockWhDetail(makeBlindCountDetail(), '909');
    await expect(page.getByText('Chế độ Kiểm kê mù (Ẩn tồn sổ sách)')).toBeVisible();
    await expect(page.getByText('Ẩn (Kiểm mù)')).toBeVisible();
    await expect(page.locator('.wh-btn-autofill')).toHaveCount(0);
    await saveEvidenceScreenshot(page, 'b5-e2e-wh-blind-count.png');
  });

  test('TC-ST-E2E-063: Kiểm kê mù (Blind Count) — Nhập SL thực tế 50 KHÔNG được tính giả variance=+50 và chặn gửi duyệt', async () => {
    await openMockWhDetail(makeBlindCountDetail(), '909');
    await page.locator('.wh-qty-input').first().fill('50');
    await saveEvidenceScreenshot(page, 'b5-e2e-wh-blind-count-variance-bug.png');
    await expect(
      page.locator('.wh-var-plus'),
      'BUG: WarehouseStocktakeDetail.jsx dùng parseQty(null)===0 nên tính giả chênh lệch +50 khi Kiểm kê mù và chặn Thủ kho gửi duyệt!',
    ).toHaveCount(0);
  });

  test('TC-ST-E2E-064: /warehouse/stocktake/:id — Ghi chú Thủ kho (textarea khi DRAFT vs <p> khi COMPLETED)', async () => {
    await openMockWhDetail(makeCountDetail());
    await expect(page.locator('.wh-notes-section textarea')).toBeVisible();
    await openMockWhDetail(makeCountDetail({ id: '903', status: 'COMPLETED' }), '903');
    await expect(page.locator('.wh-readonly-notes')).toBeVisible();
  });

  test('TC-ST-E2E-065: /warehouse/stocktake/:id — Chống XSS trong ghi chú', async () => {
    let dialogFired = false;
    const onDialog = () => { dialogFired = true; };
    page.on('dialog', onDialog);
    try {
      await openMockWhDetail(makeCountDetail({ id: '903', status: 'COMPLETED', notes: XSS_PAYLOAD }), '903');
      await expect(page.locator('.wh-readonly-notes')).toContainText(XSS_PAYLOAD);
      expect(dialogFired).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-ST-E2E-066: /warehouse/stocktake/999999999 — Lỗi 404 hiện .wh-detail-error & nút Quay lại', async () => {
    await page.goto('/warehouse/stocktake/999999999', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wh-detail-error')).toBeVisible({ timeout: 20_000 });
    await page.locator('.wh-detail-error button').click();
    await expect(page).toHaveURL(/\/warehouse\/stocktake$/);
  });

  test('TC-ST-E2E-067: /warehouse/stocktake — Lỗi HTTP 500 & F5 reload giữ ổn định', async () => {
    await page.route(/\/api\/inventory\/counts(\?|$)/, (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'WH Stocktake 500' }) }),
    );
    await page.goto('/warehouse/stocktake', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.create-modal-error')).toContainText('WH Stocktake 500', { timeout: 15_000 });
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.erp-kpi-card')).toHaveCount(4, { timeout: 25_000 });
  });

  test('TC-ST-E2E-068: /warehouse/stocktake/:id — Nút Danh sách kiểm kê (Back) & In Phiếu 0 lỗi JS', async () => {
    const errors: string[] = [];
    const onErr = (e: Error) => errors.push(e.message);
    page.on('pageerror', onErr);
    try {
      await openMockWhDetail(makeCountDetail());
      await page.evaluate(() => { window.open = () => null; });
      await page.locator('.wh-btn-print').click();
      await page.locator('.wh-btn-back').click();
      await expect(page).toHaveURL(/\/warehouse\/stocktake$/);
      expect(errors).toEqual([]);
    } finally {
      page.off('pageerror', onErr);
    }
  });
});

