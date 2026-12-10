import { test, expect, type Page } from '@playwright/test';
import {
  saveEvidenceScreenshot,
  uiLogin,
  XSS_PAYLOAD,
} from '../helpers/dlv-env';
import {
  MOCK_DRIVERS,
  MOCK_TRIP_LIST,
  MOCK_WAREHOUSES,
  buildMockTripDetail,
} from '../helpers/dlv-mocks';

async function mockTripListApis(page: Page, opts: {
  trips?: any[];
  total?: number;
  drivers?: any[];
  listQueries?: string[];
  driverQueries?: string[];
  createBodies?: any[];
  createDelayMs?: number;
  createStatus?: number;
  batchStatus?: number;
  listStatus?: number;
} = {}) {
  const trips = opts.trips ?? MOCK_TRIP_LIST;
  const total = opts.total ?? trips.length;

  await page.route('**/api/delivery-trips**', async (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method();

    if (url.includes('/drivers/availability')) {
      opts.driverQueries?.push(url);
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: opts.drivers ?? MOCK_DRIVERS }),
      });
    }

    if (url.includes('/batch')) {
      if (opts.batchStatus && opts.batchStatus >= 400) {
        return route.fulfill({
          status: opts.batchStatus,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Lỗi tải batch RPT002' }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [buildMockTripDetail({ id: '801', tripCode: 'TRIP-20260410-801', status: 'WAITING_CONFIRM' })],
        }),
      });
    }

    if (method === 'POST' && /\/api\/delivery-trips(\?|$)/.test(url)) {
      const body = req.postDataJSON();
      opts.createBodies?.push(body);
      if (opts.createDelayMs) await new Promise((r) => setTimeout(r, opts.createDelayMs));
      if (opts.createStatus && opts.createStatus >= 400) {
        return route.fulfill({
          status: opts.createStatus,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Biển số xe không hợp lệ từ server', message: 'Biển số xe không hợp lệ từ server' }),
        });
      }
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ id: '999', tripCode: 'TRIP-20260410-9999', message: 'Đã khởi tạo chuyến xe thành công' }),
      });
    }

    if (method === 'GET' && /\/api\/delivery-trips(\?|$)/.test(url)) {
      opts.listQueries?.push(url);
      if (opts.listStatus && opts.listStatus >= 400) {
        return route.fulfill({
          status: opts.listStatus,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Lỗi máy chủ 500 danh sách chuyến xe' }),
        });
      }
      const u = new URL(url);
      const st = u.searchParams.get('status');
      const tt = u.searchParams.get('tripType');
      const q = (u.searchParams.get('search') || '').trim().toLowerCase();
      let filtered = [...trips];
      if (st && st !== 'ALL') filtered = filtered.filter((t) => t.status === st);
      if (tt && tt !== 'ALL') filtered = filtered.filter((t) => t.tripType === tt);
      if (q) {
        filtered = filtered.filter(
          (t) =>
            t.tripCode.toLowerCase().includes(q) ||
            t.licensePlate.toLowerCase().includes(q) ||
            (t.driver?.fullName || '').toLowerCase().includes(q),
        );
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: filtered,
          total: st && st !== 'ALL' ? filtered.length : total,
          page: Number(u.searchParams.get('page') || 1),
          limit: Number(u.searchParams.get('limit') || 15),
        }),
      });
    }

    return route.continue();
  });

  await page.route('**/api/master/warehouses**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_WAREHOUSES),
    }),
  );
}

test.describe('BATCH-008 E2E — Danh Sách Chuyến Xe (/logistics/delivery-trips) & Modal Khởi Tạo Chuyến Xe', () => {
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    page = await context.newPage();
    await uiLogin(page, 'accountant');
  });

  test.afterAll(async () => {
    await page?.context()?.close();
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test.beforeEach(async () => {
    if (page.url().includes('/login')) {
      await uiLogin(page, 'accountant');
    }
  });

  test('TC-DLV-E2E-001: Default State /logistics/delivery-trips — Header, 2 nút action, Fleet Strip, 4 KPI, bảng 9 cột', async () => {
    await mockTripListApis(page);
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trips-page-container h2')).toContainText('Quản Lý Chuyến Xe Vận Chuyển');
    await expect(page.getByRole('button', { name: /Điều Phối Tự Động \(CVRP\)/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Khởi Tạo Chuyến Xe/ })).toBeVisible();
    await expect(page.locator('.fleet-availability-strip')).toBeVisible();
    await expect(page.locator('.trips-kpi-card')).toHaveCount(4);
    await expect(page.locator('.trips-table thead th')).toHaveCount(9);
    await expect(page.locator('.trips-table tbody tr')).toHaveCount(4);
  });

  test('TC-DLV-E2E-002: Alias /logistics/trips & redirect /sales/delivery-trips -> /logistics/delivery-trips', async () => {
    await mockTripListApis(page);
    await page.goto('/logistics/trips', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trips-page-container h2')).toContainText('Quản Lý Chuyến Xe');

    await page.goto('/sales/delivery-trips', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/logistics\/delivery-trips/);
    await expect(page.locator('.trips-page-container h2')).toContainText('Quản Lý Chuyến Xe');
  });

  test('TC-DLV-E2E-003: Fleet Availability Strip hiển thị đúng tổng tài xế, Rảnh / Đang giao / Chờ xuất bến', async () => {
    await mockTripListApis(page);
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.fleet-strip-desc')).toContainText('3 tài xế');
    await expect(page.locator('.fleet-badge-chip.available')).toContainText('1');
    await expect(page.locator('.fleet-badge-chip.shipping')).toContainText('1');
    await expect(page.locator('.fleet-badge-chip.waiting')).toContainText('1');
  });

  test('TC-DLV-E2E-004: Bộ lọc Search textbox — nhập biển số / mã chuyến / khoảng trắng & reset page=1', async () => {
    const queries: string[] = [];
    await mockTripListApis(page, { listQueries: queries });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    const searchInput = page.locator('.trips-search-box input');
    await searchInput.fill('  59C-456.78  ');
    await expect(page.locator('.trips-table tbody tr')).toHaveCount(1);
    await expect(page.locator('.trips-table tbody')).toContainText('TRIP-20260410-802');
    expect(queries.some((u) => u.includes('search=') && u.includes('page=1'))).toBe(true);
  });

  test('TC-DLV-E2E-005: Bộ lọc Trạng thái (6 trạng thái) & Loại chuyến (OUTBOUND/INBOUND) gửi đúng query params', async () => {
    const queries: string[] = [];
    await mockTripListApis(page, { listQueries: queries });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });

    const selects = page.locator('.trips-filter-select');
    await expect(selects.nth(0).locator('option')).toHaveCount(7);
    await selects.nth(0).selectOption('SHIPPING');
    await expect(page.locator('.trips-table tbody tr')).toHaveCount(1);
    expect(queries.some((u) => u.includes('status=SHIPPING'))).toBe(true);

    await selects.nth(0).selectOption('ALL');
    await selects.nth(1).selectOption('INBOUND');
    await expect(page.locator('.dms-ledger-table-wrap')).toContainText('Không tìm thấy chuyến xe nào');
    expect(queries.some((u) => u.includes('tripType=INBOUND'))).toBe(true);
  });

  test('TC-DLV-E2E-006: Click KPI cards — kiểm tra tính nhất quán giữa KPI Chờ xếp hàng (WAITING_CONFIRM + WAITING_SHIP) và bộ lọc WAITING_SHIP', async () => {
    await mockTripListApis(page);
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    const waitingCard = page.locator('.trips-kpi-card').nth(1);
    // Card đếm cả WAITING_CONFIRM (801) + WAITING_SHIP (803) = 2
    await expect(waitingCard.locator('.kpi-count')).toHaveText('2');
    await waitingCard.click();
    // Nhưng click card chỉ lọc status=WAITING_SHIP nên bảng chỉ còn 1 dòng (803), mất 801 -> BUG KPI inconsistency!
    await saveEvidenceScreenshot(page, 'b8-e2e-kpi-waiting-ship-mismatch-bug.png');
    await expect(
      page.locator('.trips-table tbody tr'),
      'BUG: KPI "Chờ xếp hàng / Đợi xuất" hiển thị 2 (WAITING_CONFIRM+WAITING_SHIP) nhưng click card chỉ lọc WAITING_SHIP trả về 1 dòng!',
    ).toHaveCount(2);
  });

  test('TC-DLV-E2E-007: Chọn từng dòng & Chọn tất cả checkbox — bật/ẩn nút In Tổng Hợp RPT002 (N chuyến)', async () => {
    await mockTripListApis(page);
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    const batchBtn = page.locator('.btn-batch-print-action');
    await expect(batchBtn).toHaveCount(0);

    await page.locator('.trips-table tbody input[type="checkbox"]').first().check();
    await expect(batchBtn).toContainText('In Tổng Hợp RPT002 (1 chuyến)');

    await page.locator('.trips-table thead input[type="checkbox"]').check();
    await expect(batchBtn).toContainText('In Tổng Hợp RPT002 (4 chuyến)');

    await page.locator('.trips-table thead input[type="checkbox"]').uncheck();
    await expect(batchBtn).toHaveCount(0);
  });

  test('TC-DLV-E2E-008: Mở BatchPrintRPT002Modal từ nút dòng In RPT002 & In Tổng Hợp RPT002 hiển thị phiếu A4', async () => {
    await mockTripListApis(page);
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-table-action-dispatch').first().click();
    await expect(page.locator('.batch-modal-container')).toBeVisible();
    await expect(page.locator('.batch-modal-header h3')).toContainText('In Tổng Hợp Phiếu Xuất Kho (RPT002)');
    await expect(page.locator('.batch-print-content')).toBeVisible();
    await page.locator('.btn-batch-close').click();
    await expect(page.locator('.batch-modal-container')).toHaveCount(0);
  });

  test('TC-DLV-E2E-009: BatchPrintRPT002Modal — hiển thị lỗi khi API fail & kiểm tra phím Esc đóng modal', async () => {
    await mockTripListApis(page, { batchStatus: 500 });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-table-action-dispatch').first().click();
    await expect(page.locator('.batch-error-state')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(
      page.locator('.batch-modal-container'),
      'BUG: BatchPrintRPT002Modal thiếu sự kiện đóng bằng phím Esc',
    ).toHaveCount(0);
  });

  test('TC-DLV-E2E-010: Chống XSS trong ô tìm kiếm & nút Làm mới gọi lại API', async () => {
    const queries: string[] = [];
    await mockTripListApis(page, { listQueries: queries });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    let alertFired = false;
    page.once('dialog', async (d) => {
      alertFired = true;
      await d.dismiss();
    });
    await page.locator('.trips-search-box input').fill(XSS_PAYLOAD);
    await page.waitForTimeout(300);
    expect(alertFired).toBe(false);

    const before = queries.length;
    await page.locator('.trips-search-box input').fill('');
    await page.getByRole('button', { name: /Làm mới/ }).click();
    await expect.poll(() => queries.length).toBeGreaterThan(before);
  });

  test('TC-DLV-E2E-011: Phân trang (Prev disabled ở trang 1, Next sang page 2) & xử lý lỗi API 500', async () => {
    const queries: string[] = [];
    await mockTripListApis(page, { total: 35, listQueries: queries });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trips-pagination-bar')).toContainText('Trang 1 / 3');
    const prevBtn = page.locator('.trips-pagination-bar .pagination-btn').nth(0);
    const nextBtn = page.locator('.trips-pagination-bar .pagination-btn').nth(1);
    await expect(prevBtn).toBeDisabled();
    await expect(nextBtn).toBeEnabled();
    await nextBtn.click();
    await expect(page.locator('.trips-pagination-bar')).toContainText('Trang 2 / 3');
    expect(queries.some((u) => u.includes('page=2'))).toBe(true);

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await mockTripListApis(page, { listStatus: 500 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.dms-ledger-table-wrap')).toContainText('Lỗi máy chủ 500');
  });

  test('TC-DLV-E2E-012: CreateTripModal — Default State (dấu *, tự chọn kho đầu tiên, ngày D+1, 1500kg, 6 preset)', async () => {
    await mockTripListApis(page);
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Khởi Tạo Chuyến Xe/ }).click();
    const modal = page.locator('.modal-trip-box');
    await expect(modal).toBeVisible();
    await expect(modal.locator('.required')).toHaveCount(4);
    await expect(modal.locator('select.trip-form-select')).toHaveValue('1');
    await expect(modal.locator('input[type="number"]')).toHaveValue('1500');
    await expect(modal.locator('.weight-preset-btn')).toHaveCount(6);
    await modal.locator('.btn-trip-cancel').click();
  });

  test('TC-DLV-E2E-013: CreateTripModal — Driver Custom Picker: tìm kiếm tên/SĐT, 3 tab lọc (Tất cả/Rảnh/Đang bận) & click outside', async () => {
    await mockTripListApis(page);
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Khởi Tạo Chuyến Xe/ }).click();

    await page.locator('.driver-custom-picker').click();
    await expect(page.locator('.driver-dropdown-panel')).toBeVisible();
    await page.locator('.driver-tab-btn.available').click();
    await expect(page.locator('.driver-dropdown-list .driver-dropdown-item')).toHaveCount(2); // Unassigned + 1 available

    await page.locator('.driver-tab-btn.busy').click();
    await expect(page.locator('.driver-dropdown-list .driver-dropdown-item')).toHaveCount(3); // Unassigned + 2 busy

    await page.locator('.driver-search-wrap input').fill('Phước');
    await expect(page.locator('.driver-dropdown-list')).toContainText('Trần Hữu Phước');

    await page.locator('.modal-trip-header h3').click();
    await expect(page.locator('.driver-dropdown-panel')).toHaveCount(0);
  });

  test('TC-DLV-E2E-014: CreateTripModal — Chọn tài xế rảnh auto-fill biển số & tải trọng; chọn tài xế bận hiện cảnh báo trùng lịch', async () => {
    await mockTripListApis(page);
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Khởi Tạo Chuyến Xe/ }).click();

    await page.locator('.driver-custom-picker').click();
    await page.locator('.driver-dropdown-item', { hasText: 'Nguyễn Văn Tài' }).click();
    await expect(page.locator('input[placeholder*="59C"]')).toHaveValue('51C-888.99');
    await expect(page.locator('input[type="number"]')).toHaveValue('2000');
    await expect(page.locator('.auto-fill-hint')).toBeVisible();

    await page.locator('.driver-custom-picker').click();
    await page.locator('.driver-dropdown-item', { hasText: 'Trần Hữu Phước' }).click();
    await expect(page.locator('.driver-collision-warning')).toContainText('TRIP-20260410-802');
  });

  test('TC-DLV-E2E-015: CreateTripModal — Click các Preset tải trọng (1 Tấn, 2.5 Tấn, 5 Tấn) cập nhật input & active', async () => {
    await mockTripListApis(page);
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Khởi Tạo Chuyến Xe/ }).click();

    const btn25 = page.locator('.weight-preset-btn', { hasText: '2.5 Tấn' });
    await btn25.click();
    await expect(btn25).toHaveClass(/active/);
    await expect(page.locator('input[type="number"]')).toHaveValue('2500');

    const btn5 = page.locator('.weight-preset-btn', { hasText: /^5 Tấn$/ });
    await btn5.click();
    await expect(page.locator('input[type="number"]')).toHaveValue('5000');
  });

  test('TC-DLV-E2E-016: CreateTripModal Decision Table #1 — Bỏ trống Kho xuất hàng bị chặn submit', async () => {
    const createBodies: any[] = [];
    await mockTripListApis(page, { createBodies });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Khởi Tạo Chuyến Xe/ }).click();

    await page.locator('select.trip-form-select').selectOption('');
    await page.locator('input[placeholder*="59C"]').fill('51C-777.77');
    await page.locator('.btn-trip-submit').click();
    expect(createBodies.length).toBe(0);
  });

  test('TC-DLV-E2E-017: CreateTripModal Decision Table #2 — Biển số chỉ khoảng trắng "   " báo lỗi inline', async () => {
    const createBodies: any[] = [];
    await mockTripListApis(page, { createBodies });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Khởi Tạo Chuyến Xe/ }).click();

    await page.locator('input[placeholder*="59C"]').fill('   ');
    await page.locator('.btn-trip-submit').click();
    await expect(page.locator('.trip-error-alert')).toContainText('Vui lòng nhập Biển số xe tải');
    expect(createBodies.length).toBe(0);
  });

  test('TC-DLV-E2E-018: CreateTripModal Decision Table #3 — Tải trọng 0 hoặc âm (-100) bị chặn submit', async () => {
    const createBodies: any[] = [];
    await mockTripListApis(page, { createBodies });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Khởi Tạo Chuyến Xe/ }).click();

    await page.locator('input[placeholder*="59C"]').fill('51C-777.77');
    await page.locator('input[type="number"]').fill('-100');
    await page.locator('.btn-trip-submit').click();
    expect(createBodies.length).toBe(0);
  });

  test('TC-DLV-E2E-019: CreateTripModal — Đổi Ngày hẹn giao gọi lại API /drivers/availability theo ngày mới', async () => {
    const driverQueries: string[] = [];
    await mockTripListApis(page, { driverQueries });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Khởi Tạo Chuyến Xe/ }).click();

    await page.locator('.modal-trip-box input[type="date"]').fill('2026-05-15');
    await expect.poll(() => driverQueries.some((u) => u.includes('date=2026-05-15'))).toBe(true);
  });

  test('TC-DLV-E2E-020: CreateTripModal — Submit hợp lệ (mock POST) đóng modal & gọi refetch danh sách', async () => {
    const createBodies: any[] = [];
    const listQueries: string[] = [];
    await mockTripListApis(page, { createBodies, listQueries });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    const initialFetches = listQueries.length;

    await page.getByRole('button', { name: /Khởi Tạo Chuyến Xe/ }).click();
    await page.locator('input[placeholder*="59C"]').fill('51C-555.66');
    await page.locator('.trip-form-textarea').fill('Tuyến thử nghiệm Q1');
    await page.locator('.btn-trip-submit').click();

    await expect(page.locator('.modal-trip-box')).toHaveCount(0);
    expect(createBodies.length).toBe(1);
    expect(createBodies[0].licensePlate).toBe('51C-555.66');
    await expect.poll(() => listQueries.length).toBeGreaterThan(initialFetches);
  });

  test('TC-DLV-E2E-021: CreateTripModal — Double-Click Guard khi API chậm & hiển thị lỗi khi API trả 400', async () => {
    await mockTripListApis(page, { createDelayMs: 600, createStatus: 400 });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Khởi Tạo Chuyến Xe/ }).click();

    await page.locator('input[placeholder*="59C"]').fill('51C-111.22');
    const submitBtn = page.locator('.btn-trip-submit');
    await submitBtn.click();
    await expect(submitBtn).toBeDisabled();
    await expect(submitBtn).toContainText('Đang tạo...');
    await expect(page.locator('.trip-error-alert')).toContainText('Biển số xe không hợp lệ');
  });

  test('TC-DLV-E2E-022: CreateTripModal — Chống XSS & kiểm tra phím Esc đóng modal', async () => {
    await mockTripListApis(page);
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Khởi Tạo Chuyến Xe/ }).click();
    await page.locator('.trip-form-textarea').fill(XSS_PAYLOAD);
    await page.keyboard.press('Escape');
    await expect(
      page.locator('.modal-trip-box'),
      'BUG: CreateTripModal thiếu sự kiện phím Esc đóng modal',
    ).toHaveCount(0);
  });

  test('TC-DLV-E2E-023: Browser F5 Refresh & Responsive 375px trên /logistics/delivery-trips', async () => {
    await mockTripListApis(page);
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trips-table tbody tr')).toHaveCount(4);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trips-table tbody tr')).toHaveCount(4);

    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.locator('.trips-page-container h2')).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test('TC-DLV-E2E-024: Kiểm tra DeliveryTripList không hardcode getDriverAvailability(1) khi activeDistributorId=2', async () => {
    const driverQueries: string[] = [];
    await mockTripListApis(page, { driverQueries });
    await page.evaluate(() => localStorage.setItem('selected_distributor_id', '2'));
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await expect.poll(() => driverQueries.length).toBeGreaterThan(0);
    await page.evaluate(() => localStorage.removeItem('selected_distributor_id'));
    expect(
      driverQueries.some((u) => u.includes('distributorId=2')),
      `BUG Hardcode: DeliveryTripList gọi ${driverQueries[0]} thay vì distributorId đang chọn (2)`,
    ).toBe(true);
  });
});

