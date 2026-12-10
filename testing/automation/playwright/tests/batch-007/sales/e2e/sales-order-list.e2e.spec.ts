import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { saveEvidenceScreenshot, uiLogin, XSS_PAYLOAD } from '../helpers/so-env';
import { MOCK_RETAILERS, MOCK_SALES_REPS, MOCK_SO_LIST, MOCK_WAREHOUSES } from '../helpers/so-mocks';

test.describe('BATCH-007 E2E — Danh Sách Đơn Bán Hàng (/sales/sales-orders)', () => {
  let ctx: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    ctx = await browser.newContext();
    page = await ctx.newPage();
    await uiLogin(page, 'accountant');
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.evaluate(() => sessionStorage.removeItem('dms_sales_order_filters')).catch(() => {});
  });

  test.afterAll(async () => {
    await ctx.close();
  });

  async function openMockList(payload: unknown = MOCK_SO_LIST) {
    await page.route(/\/api\/sales-orders(\?|$)/, (r) => {
      if (r.request().method() === 'GET') {
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
      }
      return r.continue();
    });
    await page.route(/\/api\/(master\/)?warehouses/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES) }),
    );
    await page.route(/\/api\/(master\/)?(sales-reps|users)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SALES_REPS) }),
    );
    await page.route(/\/api\/(master\/)?retailers/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_RETAILERS) }),
    );
    await page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sales-order-list-container')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.table-loading')).toHaveCount(0, { timeout: 15_000 });
  }

  test('TC-SO-E2E-001: Trạng thái mặc định /sales/sales-orders (7 KPI cards, 3 stock tabs, 5 nút báo cáo, bảng 10 cột)', async () => {
    await openMockList();
    await expect(page.locator('h2', { hasText: 'Danh sách Đơn bán hàng' })).toBeVisible();
    await expect(page.locator('.kpi-cards-row .kpi-card')).toHaveCount(7);
    await expect(page.locator('.stock-tabs .stock-tab')).toHaveCount(3);
    await expect(page.locator('.quick-reports .btn-report')).toHaveCount(5);
    await expect(page.locator('table.so-table thead th')).toHaveCount(10);
  });

  test('TC-SO-E2E-002: Nút Thu gọn bộ lọc / Mở rộng bộ lọc ẩn hiện đúng DmsSectionPanel Tìm kiếm', async () => {
    await openMockList();
    await page.getByRole('button', { name: /Thu gọn bộ lọc/ }).click();
    await expect(page.locator('.filter-grid')).toHaveCount(0);
    await page.getByRole('button', { name: /Mở rộng bộ lọc/ }).click();
    await expect(page.locator('.filter-grid')).toBeVisible();
  });

  test('TC-SO-E2E-003: Tìm kiếm theo Mã đơn hàng + nhấn Enter kích hoạt gọi API', async () => {
    const urls: string[] = [];
    await openMockList();
    await page.route(/\/api\/sales-orders(\?|$)/, (r) => {
      urls.push(r.request().url());
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SO_LIST) });
    });
    const input = page.locator('input[placeholder*="Mã đơn hàng"]');
    await input.fill('SO-202612-001');
    await input.press('Enter');
    await page.waitForTimeout(350);
    expect(urls.some((u) => u.includes('orderCode=SO-202612-001'))).toBe(true);
  });

  test('TC-SO-E2E-004: Lọc theo dateType (created/expected), startDate/endDate & Kho NPP', async () => {
    const urls: string[] = [];
    await openMockList();
    await page.route(/\/api\/sales-orders(\?|$)/, (r) => {
      urls.push(r.request().url());
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SO_LIST) });
    });
    const selects = page.locator('.filter-grid select');
    await selects.nth(0).selectOption('created');
    await selects.nth(2).selectOption('1');
    const dates = page.locator('.date-range-inputs input[type="date"]');
    await dates.nth(0).fill('2026-12-01');
    await dates.nth(1).fill('2026-12-31');
    await page.getByRole('button', { name: 'Tìm kiếm' }).click();
    await page.waitForTimeout(350);
    expect(urls.some((u) => u.includes('dateType=created') && u.includes('warehouseId=1'))).toBe(true);
  });

  test('TC-SO-E2E-005: Kiểm tra chính tả cột & ô lọc Nhân viên bán hàng — KHÔNG được viết sai "VNBH"', async () => {
    await openMockList();
    await saveEvidenceScreenshot(page, 'b7-e2e-so-list-typo-vnbh-bug.png');
    const thText = (await page.locator('table.so-table thead').textContent()) || '';
    expect(
      thText,
      'SalesOrderList.jsx:392,410,747 vẫn viết sai chính tả "VNBH" thay vì "NVBH" (Nhân viên bán hàng)!',
    ).not.toContain('VNBH');
  });

  test('TC-SO-E2E-006: Autocomplete Nhân viên bán hàng & Autocomplete Cửa hàng / Đại lý', async () => {
    await openMockList();
    const repInput = page.locator('input[placeholder*="VNBH"], input[placeholder*="NVBH"]').first();
    await repInput.click();
    await expect(page.locator('.autocomplete-dropdown').first()).toBeVisible();
    await page.locator('.autocomplete-item', { hasText: 'NVBH001' }).click();
    await expect(repInput).toHaveValue('Lê Văn Bán Hàng');

    const retInput = page.locator('input[placeholder*="Cửa hàng / Đại lý"]');
    await retInput.fill('Minh');
    await expect(page.locator('.autocomplete-item', { hasText: 'Tạp hóa Minh Tâm' })).toBeVisible({ timeout: 5_000 });
    await page.locator('.autocomplete-item', { hasText: 'Tạp hóa Minh Tâm' }).click();
    await expect(retInput).toHaveValue('Tạp hóa Minh Tâm');
  });

  test('TC-SO-E2E-007: Dropdown Multi-select trạng thái — chọn nhiều trạng thái, hiển thị tag lọc & bỏ chọn từng tag', async () => {
    await openMockList();
    await page.locator('.btn-status-multiselect').click();
    await expect(page.locator('.status-dropdown-menu')).toBeVisible();
    await page.locator('.status-checkbox-item', { hasText: 'Chờ duyệt' }).click();
    await page.locator('.status-checkbox-item', { hasText: 'Chờ giao' }).click();
    await expect(page.locator('.active-status-tags .active-tag')).toHaveCount(2);
    await page.locator('.active-status-tags .active-tag svg').first().click();
    await expect(page.locator('.active-status-tags .active-tag')).toHaveCount(1);
  });

  test('TC-SO-E2E-008: Dropdown trạng thái phải có đủ DELIVERY_FAILED ("Giao thất bại") khớp Backend', async () => {
    await openMockList();
    await page.locator('.btn-status-multiselect').click();
    const menuText = (await page.locator('.status-dropdown-menu').textContent()) || '';
    expect(
      menuText,
      'SalesOrderList.jsx:41-50 thiếu trạng thái DELIVERY_FAILED ("Giao thất bại") trong bộ lọc trạng thái!',
    ).toContain('Giao thất bại');
  });

  test('TC-SO-E2E-009: Nút Xoá lọc reset toàn bộ bộ lọc & xóa sessionStorage', async () => {
    await openMockList();
    await page.locator('input[placeholder*="Mã đơn hàng"]').fill('SO-999');
    await page.locator('.btn-status-multiselect').click();
    await page.locator('.status-checkbox-item', { hasText: 'Chờ duyệt' }).click();
    await page.getByRole('button', { name: /Xoá lọc/ }).click();
    await expect(page.locator('input[placeholder*="Mã đơn hàng"]')).toHaveValue('');
    await expect(page.locator('.active-status-tags')).toHaveCount(0);
  });

  test('TC-SO-E2E-010: Chuyển 3 tab tồn kho (Tất cả / Đủ tồn / Thiếu tồn) gửi đúng stockFilter', async () => {
    const urls: string[] = [];
    await openMockList();
    await page.route(/\/api\/sales-orders(\?|$)/, (r) => {
      urls.push(r.request().url());
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SO_LIST) });
    });
    await page.locator('.stock-tab', { hasText: 'Thiếu tồn' }).click();
    await page.waitForTimeout(300);
    expect(urls.some((u) => u.includes('stockFilter=shortage'))).toBe(true);
    await page.locator('.stock-tab', { hasText: 'Đủ tồn' }).click();
    await page.waitForTimeout(300);
    expect(urls.some((u) => u.includes('stockFilter=enough'))).toBe(true);
  });

  test('TC-SO-E2E-011: Click KPI Card "Đơn chưa đóng" tự động lọc status=DELIVERED,INVOICED', async () => {
    const urls: string[] = [];
    await openMockList();
    await page.route(/\/api\/sales-orders(\?|$)/, (r) => {
      urls.push(r.request().url());
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SO_LIST) });
    });
    await page.locator('.kpi-card.amber').click();
    await page.waitForTimeout(350);
    expect(urls.some((u) => decodeURIComponent(u).includes('status=DELIVERED,INVOICED'))).toBe(true);
    await expect(page.locator('.active-status-tags .active-tag')).toHaveCount(2);
  });

  test('TC-SO-E2E-012: Hiển thị bảng — Tag Web (R-), Tag KM, Tag CK, Badge Thiếu tồn / Đủ tồn & tfoot tổng trang', async () => {
    await openMockList();
    await expect(page.locator('table.so-table tbody tr')).toHaveCount(3);
    await expect(page.locator('table.so-table tbody')).toContainText('Web');
    await expect(page.locator('table.so-table tbody')).toContainText('KM');
    await expect(page.locator('table.so-table tbody')).toContainText('CK -180.000đ');
    await expect(page.locator('.stock-badge.shortage')).toHaveCount(1);
    await expect(page.locator('table.so-table tfoot')).toContainText('Tổng trang (3 đơn):');
  });

  test('TC-SO-E2E-013: Sắp xếp bảng (Sort) theo Mã đơn hàng, Ngày đặt & Trạng thái', async () => {
    const urls: string[] = [];
    await openMockList();
    await page.route(/\/api\/sales-orders(\?|$)/, (r) => {
      urls.push(r.request().url());
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SO_LIST) });
    });
    await page.locator('table.so-table thead th', { hasText: 'Mã đơn hàng' }).click();
    await page.waitForTimeout(300);
    expect(urls.some((u) => u.includes('sortBy=orderCode'))).toBe(true);
  });

  test('TC-SO-E2E-014: Chọn tất cả & Bulk Action Bar — vô hiệu hóa Xác nhận hàng loạt khi có đơn Thiếu tồn', async () => {
    await openMockList();
    await page.locator('table.so-table thead input[type="checkbox"]').check();
    await expect(page.locator('.bulk-action-bar')).toBeVisible();
    await expect(page.locator('.bulk-action-bar')).toContainText('Đã chọn 3 đơn hàng');
    await expect(page.locator('.bulk-action-bar')).toContainText('thiếu tồn — không thể xác nhận');
    await expect(page.locator('.btn-bulk-confirm')).toBeDisabled();
    await page.locator('.btn-bulk-cancel').click();
    await expect(page.locator('.bulk-action-bar')).toHaveCount(0);
  });

  test('TC-SO-E2E-015: Bulk Confirm — chọn đơn ALLOCATED (không ở PENDING) báo lỗi validation không gọi POST', async () => {
    let bulkCalls = 0;
    await openMockList();
    await page.route('**/api/sales-orders/bulk-confirm**', (r) => {
      bulkCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    // Row 3 is ALLOCATED (enough stock)
    await page.locator('table.so-table tbody tr').nth(2).locator('input[type="checkbox"]').check();
    await page.locator('.btn-bulk-confirm').click();
    await expect(page.locator('.toast-banner.error')).toContainText('Chỉ có thể xác nhận đơn ở trạng thái Chờ duyệt');
    expect(bulkCalls).toBe(0);
  });

  test('TC-SO-E2E-016: Bulk Confirm — chọn đơn PENDING đủ tồn gọi POST /bulk-confirm (mock) & hiện thông báo thành công', async () => {
    let bulkCalls = 0;
    await openMockList();
    await page.route('**/api/sales-orders/bulk-confirm**', (r) => {
      bulkCalls++;
      return r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ total: 1, successCount: 1, failedCount: 0, results: { success: [{ id: '901' }], failed: [] } }),
      });
    });
    await page.locator('table.so-table tbody tr').nth(0).locator('input[type="checkbox"]').check();
    await page.locator('.btn-bulk-confirm').click();
    await expect(page.locator('.toast-banner.success')).toContainText('Đã xác nhận thành công 1/1 đơn hàng', { timeout: 6_000 });
    expect(bulkCalls).toBe(1);
  });

  test('TC-SO-E2E-017: Menu Thao tác -> Tạo chuyến xe (0 đơn cảnh báo; chọn PENDING cảnh báo; chọn ALLOCATED chuyển sang /logistics/delivery-trips)', async () => {
    await openMockList();
    // 0 selected
    await page.locator('.btn-list-actions').click();
    await page.getByRole('menuitem', { name: /Tạo chuyến xe/ }).click();
    await expect(page.locator('.global-toast-message').filter({ hasText: /Vui lòng chọn ít nhất 1 đơn hàng/ }).first()).toBeVisible({ timeout: 5_000 });

    // PENDING selected
    await page.locator('table.so-table tbody tr').nth(0).locator('input[type="checkbox"]').check();
    await page.locator('.btn-list-actions').click();
    await page.getByRole('menuitem', { name: /Tạo chuyến xe/ }).click();
    await expect(page.locator('.global-toast-message').filter({ hasText: /chưa ở trạng thái "Chờ giao"/ }).first()).toBeVisible({ timeout: 5_000 });

    // ALLOCATED selected
    await page.locator('.btn-bulk-cancel').click();
    await page.locator('table.so-table tbody tr').nth(2).locator('input[type="checkbox"]').check();
    await page.locator('.btn-list-actions').click();
    await page.getByRole('menuitem', { name: /Tạo chuyến xe/ }).click();
    await expect(page).toHaveURL(/\/logistics\/delivery-trips/, { timeout: 10_000 });
  });

  test('TC-SO-E2E-018: Phân trang & đổi số dòng mỗi trang (10/20/50) với mock total=25', async () => {
    const urls: string[] = [];
    await openMockList({ ...MOCK_SO_LIST, pagination: { page: 1, limit: 10, total: 25 } });
    await page.route(/\/api\/sales-orders(\?|$)/, (r) => {
      urls.push(r.request().url());
      return r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...MOCK_SO_LIST, pagination: { page: 1, limit: 20, total: 25 } }),
      });
    });
    await expect(page.locator('.table-pagination')).toContainText('Trang 1 / 3');
    await page.locator('.select-limit').selectOption('20');
    await page.waitForTimeout(300);
    expect(urls.some((u) => u.includes('limit=20'))).toBe(true);
  });

  test('TC-SO-E2E-019: Nút Xuất Excel danh sách gọi GET /api/sales-orders/export', async () => {
    let exported = false;
    await openMockList();
    await page.route('**/api/sales-orders/export**', (r) => {
      exported = true;
      return r.fulfill({
        status: 200,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: Buffer.from('PK\x03\x04mock'),
      });
    });
    await page.getByRole('button', { name: /Xuất Excel danh sách/ }).click();
    await page.waitForTimeout(400);
    expect(exported).toBe(true);
  });

  test('TC-SO-E2E-020: Empty State khi 0 đơn hàng khớp bộ lọc', async () => {
    await openMockList({ data: [], kpis: {}, pagination: { page: 1, limit: 10, total: 0 } });
    await expect(page.locator('.table-empty')).toContainText('Không tìm thấy đơn hàng nào phù hợp');
  });

  test('TC-SO-E2E-021: Error Banner khi API GET /sales-orders trả HTTP 500', async () => {
    await page.route(/\/api\/sales-orders(\?|$)/, (r) =>
      r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Lỗi tải đơn hàng (Mock 500)' }) }),
    );
    await page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.toast-banner.error')).toBeVisible({ timeout: 15_000 });
  });

  test('TC-SO-E2E-022: Deep-link ?create=true mở sẵn Modal Tạo đơn & ?rpt005=true mở sẵn Modal RPT005', async () => {
    await page.route(/\/api\/sales-orders(\?|$)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SO_LIST) }),
    );
    await page.route(/\/api\/reports\/rpt005/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) }),
    );
    await page.goto('/sales/sales-orders?create=true', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.create-order-modal-container')).toBeVisible({ timeout: 15_000 });
    await page.locator('.create-order-modal-container .btn-close-modal').click();

    await page.goto('/sales/sales-orders?rpt005=true', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.rpt005-modal-container')).toBeVisible({ timeout: 15_000 });
  });

  test('TC-SO-E2E-023: Chống XSS trong ô tìm kiếm Mã đơn hàng & Cửa hàng', async () => {
    await openMockList();
    let xss = false;
    const onDialog = () => { xss = true; };
    page.on('dialog', onDialog);
    try {
      await page.locator('input[placeholder*="Mã đơn hàng"]').fill(XSS_PAYLOAD);
      await page.locator('input[placeholder*="Cửa hàng / Đại lý"]').fill(XSS_PAYLOAD);
      await page.waitForTimeout(300);
      expect(xss).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-SO-E2E-024: Click mã đơn hàng trên bảng điều hướng sang /sales/sales-orders/:id', async () => {
    await openMockList();
    await page.locator('a.order-link', { hasText: 'SO-202612-001' }).click();
    await expect(page).toHaveURL(/\/sales\/sales-orders\/901$/);
  });
});

