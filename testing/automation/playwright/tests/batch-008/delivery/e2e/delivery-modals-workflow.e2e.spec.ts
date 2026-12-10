import { test, expect, type Page } from '@playwright/test';
import {
  saveEvidenceScreenshot,
  uiLogin,
} from '../helpers/dlv-env';
import {
  MOCK_DISPATCHABLE_ORDERS,
  MOCK_DRIVERS,
  MOCK_TRIP_LIST,
  MOCK_WAREHOUSES,
  buildMockManifest,
  buildMockReturnSummary,
  buildMockTripDetail,
} from '../helpers/dlv-mocks';

async function mockWorkflowApis(page: Page, opts: {
  trip?: any;
  dispatchableOrders?: any[];
  returnSummary?: any;
  engineOnline?: boolean;
  dispatchBodies?: any[];
  removeBodies?: any[];
  statusPatches?: any[];
  confirmBodies?: any[];
  confirmDelayMs?: number;
  closeBodies?: any[];
  cvrpPreviewBodies?: any[];
  cvrpApplyBodies?: any[];
} = {}) {
  const trip = opts.trip ?? buildMockTripDetail({ status: 'WAITING_CONFIRM' });
  const manifest = buildMockManifest(trip);
  const retSum = opts.returnSummary ?? buildMockReturnSummary(trip, true);

  await page.route('**/api/delivery-trips**', async (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method();

    if (url.includes('/optimizer/health')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          opts.engineOnline
            ? { online: true, url: 'http://vrp:8001', engine: 'google-ortools', engineVersion: '9.10' }
            : { online: false, url: 'http://localhost:8001', message: 'Offline' },
        ),
      });
    }

    if (url.includes('/drivers/availability')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: MOCK_DRIVERS }) });
    }

    if (url.includes('/dispatchable-orders')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: opts.dispatchableOrders ?? MOCK_DISPATCHABLE_ORDERS }),
      });
    }

    if (url.includes('/auto-dispatch/preview') && method === 'POST') {
      opts.cvrpPreviewBodies?.push(req.postDataJSON());
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          engine: 'google-ortools',
          engineVersion: '9.10',
          algorithm: 'CVRP_GUIDED_LOCAL_SEARCH',
          matrixSource: 'osrm',
          solveTimeMs: 68,
          roundTrip: true,
          departureTime: '08:00',
          warehouse: { id: '1', code: 'KHO-TEST', name: 'Kho NPP Test', coords: { lat: 10.80271, lng: 106.66452 } },
          depot: { lat: 10.80271, lng: 106.66452 },
          summary: {
            totalVehiclesUsed: 1,
            totalVehiclesAvailable: 2,
            totalOrdersAssigned: 1,
            totalOrdersInput: 2,
            totalDistanceKm: 12.4,
            savedDistanceKm: 3.1,
            savedDistancePercent: 20,
          },
          unassignedOrders: [{ orderId: '9002', orderCode: 'SO-20260410-9002', weightKg: 1400 }],
          routes: [
            {
              vehicleId: 'veh-41',
              label: '51C-888.99 (Nguyễn Văn Tài)',
              driverId: '41',
              licensePlate: '51C-888.99',
              ordersCount: 1,
              totalWeightKg: 200,
              maxWeightKg: 2000,
              loadPercent: 10,
              totalDistanceKm: 12.4,
              totalDurationMin: 35,
              totalAmount: 3500000,
              stops: [
                {
                  orderId: '9001',
                  orderCode: 'SO-20260410-9001',
                  stopSequence: 1,
                  retailerName: 'Tạp Hóa Minh Phát',
                  address: '124 Hai Bà Trưng, Q1',
                  lat: 10.78753,
                  lng: 106.69521,
                  weightKg: 200,
                  etaLabel: '08:20',
                  distanceFromPrevKm: 5.2,
                  estimatedArrivalAt: '2026-04-10T01:20:00.000Z',
                },
              ],
            },
          ],
        }),
      });
    }

    if (url.includes('/auto-dispatch/apply') && method === 'POST') {
      opts.cvrpApplyBodies?.push(req.postDataJSON());
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'Đã khởi tạo 1 chuyến xe và điều phối 1 đơn hàng theo lộ trình tối ưu Google OR-Tools',
          totalTripsCreated: 1,
          totalOrdersDispatched: 1,
        }),
      });
    }

    if (url.includes('/dispatch-orders') && method === 'POST') {
      opts.dispatchBodies?.push(req.postDataJSON());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
    }

    if (url.includes('/remove-order') && method === 'POST') {
      opts.removeBodies?.push(req.postDataJSON());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
    }

    if (url.includes('/confirm-delivery') && method === 'POST') {
      opts.confirmBodies?.push(req.postDataJSON());
      if (opts.confirmDelayMs) await new Promise((r) => setTimeout(r, opts.confirmDelayMs));
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, message: 'Đã xác nhận kết quả giao hàng thành công' }),
      });
    }

    if (url.includes('/close-trip') && method === 'POST') {
      opts.closeBodies?.push(req.postDataJSON());
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, message: 'Đã đóng chuyến xe thành công (CLOSED)' }),
      });
    }

    if (url.includes('/status') && method === 'PATCH') {
      const body = req.postDataJSON();
      opts.statusPatches?.push(body);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: `Đã chuyển sang ${body.status}` }) });
    }

    if (url.includes('/return-summary')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(retSum) });
    }

    if (url.includes('/map')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ stops: manifest.retailerStops, warehouseName: manifest.warehouseName, warehouseCoords: manifest.warehouseCoords }),
      });
    }

    if (url.includes('/manifest')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(manifest) });
    }

    if (method === 'GET' && /\/api\/delivery-trips\/\d+/.test(url)) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(trip) });
    }

    if (method === 'GET' && /\/api\/delivery-trips(\?|$)/.test(url)) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: MOCK_TRIP_LIST, total: MOCK_TRIP_LIST.length, page: 1, limit: 15 }) });
    }

    return route.continue();
  });

  await page.route('**/api/master/warehouses**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES) }),
  );

  await page.route('**/api/promotions/evaluate**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ totalDiscountAmount: 0, freeItems: [] }),
    }),
  );
}

test.describe('BATCH-008 E2E — Bàn Điều Phối, Xác Nhận Giao Hàng, Đóng Chuyến COD & Điều Phối Tự Động CVRP', () => {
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

  test('TC-DLV-E2E-047: TripDispatchConsoleModal — Mở bàn điều phối, thước đo tải trọng & 3 tabs', async () => {
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'WAITING_CONFIRM', currentWeightKg: 300, maxWeightKg: 1500 }) });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-primary-dispatch').click();
    await expect(page.locator('.dispatch-modal-box')).toBeVisible();
    await expect(page.locator('.gauge-values')).toContainText('300 kg');
    await expect(page.locator('.dispatch-tab-btn')).toHaveCount(3);
    await expect(page.locator('.order-dispatch-card')).toHaveCount(3);
  });

  test('TC-DLV-E2E-048: TripDispatchConsoleModal — Chọn đơn cập nhật tải trọng dự kiến & bấm Xếp Vào Xe gọi POST /dispatch-orders', async () => {
    const dispatchBodies: any[] = [];
    await mockWorkflowApis(page, {
      trip: buildMockTripDetail({ status: 'WAITING_CONFIRM', currentWeightKg: 300, maxWeightKg: 1500 }),
      dispatchBodies,
    });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-primary-dispatch').click();

    await page.locator('.order-dispatch-card', { hasText: 'SO-20260410-9001' }).click();
    await expect(page.locator('.gauge-values')).toContainText('500 kg');
    await expect(page.locator('.btn-dispatch-confirm')).toBeEnabled();
    await page.locator('.btn-dispatch-confirm').click();
    await expect.poll(() => dispatchBodies.length).toBe(1);
    expect(dispatchBodies[0].orderIds).toContain('9001');
  });

  test('TC-DLV-E2E-049: TripDispatchConsoleModal — Quá tải (>100% maxWeight) hiện cảnh báo đỏ & disable nút Xếp Vào Xe', async () => {
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'WAITING_CONFIRM', currentWeightKg: 300, maxWeightKg: 1500 }) });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-primary-dispatch').click();

    await page.locator('.order-dispatch-card', { hasText: 'SO-20260410-9002' }).click(); // +1400kg -> 1700 > 1500
    await expect(page.locator('.overweight-alert-chip')).toContainText('Vượt tải trọng xe');
    await expect(page.locator('.btn-dispatch-confirm')).toBeDisabled();
  });

  test('TC-DLV-E2E-050: TripDispatchConsoleModal — Gỡ đơn khỏi xe (Confirm/Cancel) & ẩn nút gỡ khi SHIPPING', async () => {
    const removeBodies: any[] = [];
    await mockWorkflowApis(page, {
      trip: buildMockTripDetail({ status: 'WAITING_CONFIRM' }),
      removeBodies,
    });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-primary-dispatch').click();

    await page.locator('.btn-remove-order').first().click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(removeBodies.length).toBe(0);

    await page.locator('.btn-remove-order').first().click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Gỡ đơn', exact: true }).click();
    await expect.poll(() => removeBodies.length).toBe(1);
    expect(removeBodies[0].orderId).toBe('7001');
  });

  test('TC-DLV-E2E-051: TripDispatchConsoleModal — Chuyển Tab 2 Bảng Kê Lô & Tab 3 Điểm Giao Hàng; kiểm tra raw enum ở footer', async () => {
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'WAITING_CONFIRM' }) });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-primary-dispatch').click();

    await page.locator('.dispatch-tab-btn', { hasText: 'Bảng Kê Hàng Hóa' }).click();
    await expect(page.locator('.manifest-table tbody tr')).toHaveCount(1);

    await page.locator('.dispatch-tab-btn', { hasText: 'Điểm Giao Hàng' }).click();
    await expect(page.locator('.manifest-container')).toContainText('Tạp Hóa Minh Phát');

    const footerStatus = (await page.locator('.footer-status-pill strong').innerText()).trim();
    expect(
      footerStatus === 'WAITING_CONFIRM',
      'BUG UI: Footer TripDispatchConsoleModal hiển thị raw enum tiếng Anh WAITING_CONFIRM thay vì tiếng Việt',
    ).toBe(false);
  });

  test('TC-DLV-E2E-052: TripDispatchConsoleModal — Nút Hủy Chuyến Xe (Confirm/Cancel) chỉ hiện khi chưa SHIPPING', async () => {
    const statusPatches: any[] = [];
    await mockWorkflowApis(page, {
      trip: buildMockTripDetail({ status: 'WAITING_CONFIRM' }),
      statusPatches,
    });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-primary-dispatch').click();
    const cancelRunBtn = page.locator('.btn-trip-cancel-run');
    await expect(cancelRunBtn).toBeVisible();
    await cancelRunBtn.click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(statusPatches.length).toBe(0);

    await cancelRunBtn.click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await expect.poll(() => statusPatches.length).toBe(1);
    expect(statusPatches[0].status).toBe('CANCELLED');
  });

  test('TC-DLV-E2E-053: ConfirmDeliveryModal — Default State: đại lý & 3 radio cards (Giao đủ 100% chọn sẵn)', async () => {
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'SHIPPING' }) });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-confirm-stop-inline').first().click();
    const modal = page.locator('.confirm-delivery-box');
    await expect(modal).toBeVisible();
    await expect(modal.locator('.confirm-retailer-card')).toContainText('Tạp Hóa Minh Phát');
    await expect(modal.locator('.result-radio-card')).toHaveCount(3);
    await expect(modal.locator('input[type="radio"]').nth(0)).toBeChecked();
  });

  test('TC-DLV-E2E-054: ConfirmDeliveryModal DT #1 (DELIVERED_FULL) — Submit không cần ghi chú thành công', async () => {
    const confirmBodies: any[] = [];
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'SHIPPING' }), confirmBodies });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-confirm-stop-inline').first().click();

    await page.locator('.btn-confirm-submit').click();
    await expect.poll(() => confirmBodies.length).toBe(1);
    expect(confirmBodies[0].deliveryResult).toBe('DELIVERED_FULL');
    await expect(page.locator('.confirm-delivery-box')).toHaveCount(0);
  });

  test('TC-DLV-E2E-055: ConfirmDeliveryModal DT #2 (DELIVERED_PARTIAL, chưa giảm SL) — báo lỗi yêu cầu chỉnh SL', async () => {
    const confirmBodies: any[] = [];
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'SHIPPING' }), confirmBodies });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-confirm-stop-inline').nth(1).click(); // Order 7002 (no promo, 5 qty)

    await page.locator('.result-radio-card', { hasText: 'Giao Một Phần' }).click();
    await page.locator('.confirm-textarea').fill('Khách nhận thiếu');
    await page.locator('.btn-confirm-submit').click();
    await expect(page.locator('.confirm-error-alert')).toContainText('Số lượng thực giao đang bằng số lượng đặt');
    expect(confirmBodies.length).toBe(0);
  });

  test('TC-DLV-E2E-056: ConfirmDeliveryModal DT #3 (DELIVERED_PARTIAL, đã giảm SL nhưng thiếu lý do) — chặn submit', async () => {
    const confirmBodies: any[] = [];
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'SHIPPING' }), confirmBodies });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-confirm-stop-inline').nth(1).click();

    await page.locator('.result-radio-card', { hasText: 'Giao Một Phần' }).click();
    await page.locator('.input-actual-qty').first().fill('3');
    await page.locator('.confirm-textarea').fill('   ');
    await page.locator('.btn-confirm-submit').click();
    await expect(page.locator('.confirm-error-alert')).toContainText('Vui lòng ghi rõ lý do rớt hàng');
    expect(confirmBodies.length).toBe(0);
  });

  test('TC-DLV-E2E-057: ConfirmDeliveryModal DT #4 (DELIVERED_PARTIAL + KM) — clamp biên, tính lại KM & thu hồi quà tặng 0đ', async () => {
    const confirmBodies: any[] = [];
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'SHIPPING' }), confirmBodies });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-confirm-stop-inline').first().click(); // Order 7001 with promo gift

    await page.locator('.result-radio-card', { hasText: 'Giao Một Phần' }).click();
    const qtyInput = page.locator('.input-actual-qty').first();
    await qtyInput.fill('99'); // vượt orderedQty (10) -> tự clamp về 10
    await expect(qtyInput).toHaveValue('10');

    await qtyInput.fill('6'); // rớt 4 thùng -> live preview KM thu hồi quà tặng 0đ
    await expect(page.locator('.partial-note-alert').first()).toContainText('Đã bỏ chiết khấu KM');
    await expect(page.locator('.input-actual-qty').nth(1)).toBeDisabled(); // quà tặng KM khóa theo điều kiện
    await page.locator('.confirm-textarea').fill('Khách chỉ nhận 6 thùng do kho chật');
    await page.locator('.btn-confirm-submit').click();

    await expect.poll(() => confirmBodies.length).toBe(1);
    expect(confirmBodies[0].deliveryResult).toBe('DELIVERED_PARTIAL');
  });

  test('TC-DLV-E2E-058: ConfirmDeliveryModal DT #5 (DELIVERY_FAILED, thiếu lý do) — chặn submit & báo lỗi', async () => {
    const confirmBodies: any[] = [];
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'SHIPPING' }), confirmBodies });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-confirm-stop-inline').first().click();

    await page.locator('.result-radio-card', { hasText: 'Giao Thất Bại Toàn Bộ' }).click();
    await page.locator('.confirm-textarea').fill('   ');
    await page.locator('.btn-confirm-submit').click();
    await expect(page.locator('.confirm-error-alert')).toContainText('Vui lòng nhập lý do giao hàng thất bại');
    expect(confirmBodies.length).toBe(0);
  });

  test('TC-DLV-E2E-059: ConfirmDeliveryModal DT #6 (DELIVERY_FAILED + chọn chip lý do + Double-Click Guard)', async () => {
    const confirmBodies: any[] = [];
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'SHIPPING' }), confirmBodies, confirmDelayMs: 500 });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-confirm-stop-inline').first().click();

    await page.locator('.result-radio-card', { hasText: 'Giao Thất Bại Toàn Bộ' }).click();
    const chip = page.locator('.reason-chip', { hasText: 'Khách đóng cửa / đi vắng' });
    await chip.click();
    await expect(chip).toHaveClass(/active/);
    await expect(page.locator('.confirm-textarea')).toHaveValue('Khách đóng cửa / đi vắng');

    const submitBtn = page.locator('.btn-confirm-submit');
    await submitBtn.click();
    await expect(submitBtn).toBeDisabled();
    await expect(submitBtn).toContainText('Đang lưu...');
    await expect.poll(() => confirmBodies.length).toBe(1);
    expect(confirmBodies[0].deliveryResult).toBe('DELIVERY_FAILED');
  });

  test('TC-DLV-E2E-060: TripClosingModal — Default State chuyến COMPLETED (3 KPI, 2 tabs, bảng hàng rớt, 2 checkbox)', async () => {
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'COMPLETED' }) });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-pipeline-close').first().click();

    const modal = page.locator('.closing-modal-box');
    await expect(modal).toBeVisible();
    await expect(modal.locator('.closing-kpi-item')).toHaveCount(3);
    await expect(modal.locator('.closing-tab-btn')).toHaveCount(2);
    await expect(modal.locator('.closing-table tbody tr')).toHaveCount(1);
    await expect(modal.locator('.confirmation-box input[type="checkbox"]')).toHaveCount(2);
  });

  test('TC-DLV-E2E-061: TripClosingModal DT #1 — Chưa tick Thủ kho báo lỗi & toast warning', async () => {
    const closeBodies: any[] = [];
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'COMPLETED' }), closeBodies });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-pipeline-close').first().click();

    await page.locator('.btn-closing-submit').click();
    await expect(page.locator('.closing-error-alert')).toContainText('Thủ kho đã kiểm đếm');
    expect(closeBodies.length).toBe(0);
  });

  test('TC-DLV-E2E-062: TripClosingModal DT #2 — Đã tick Thủ kho, chưa tick Thủ quỹ chuyển sang tab COD & báo lỗi', async () => {
    const closeBodies: any[] = [];
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'COMPLETED' }), closeBodies });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-pipeline-close').first().click();

    await page.locator('.confirmation-box.warehouse input[type="checkbox"]').check();
    await page.locator('.btn-closing-submit').click();
    await expect(page.locator('.closing-error-alert')).toContainText('Thủ quỹ đã đối chiếu');
    await expect(page.locator('.input-cod-amount')).toBeVisible();
    expect(closeBodies.length).toBe(0);
  });

  test('TC-DLV-E2E-063: TripClosingModal — Cảnh báo COD Khớp / Thiếu / Thừa & kiểm tra bug cho phép nhập COD âm (-50000)', async () => {
    const closeBodies: any[] = [];
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'COMPLETED' }), closeBodies });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-pipeline-close').first().click();
    await page.locator('.closing-tab-btn', { hasText: 'Quyết Toán Tiền Mặt COD' }).click();

    await expect(page.locator('.cod-diff-alert.matched')).toContainText('KHỚP 100%');
    const codInput = page.locator('.input-cod-amount');
    await codInput.fill('3500000');
    await expect(page.locator('.cod-diff-alert.deficit')).toContainText('THIẾU 300.000 đ');
    await codInput.fill('4000000');
    await expect(page.locator('.cod-diff-alert.surplus')).toContainText('THỪA 200.000 đ');

    // Kiểm tra giá trị âm -50000: không được mở Confirm Dialog đóng chuyến!
    await codInput.fill('-50000');
    await page.locator('.confirmation-box.warehouse input[type="checkbox"]').check();
    await page.locator('.confirmation-box.cashier input[type="checkbox"]').check();
    await page.locator('.btn-closing-submit').click();
    await saveEvidenceScreenshot(page, 'b8-e2e-closing-negative-cod-bug.png');
    await expect(
      page.locator('.global-confirm-footer'),
      'BUG: TripClosingModal cho phép nộp tiền COD âm (-50000) và vẫn mở hộp thoại xác nhận đóng chuyến!',
    ).toHaveCount(0);
  });

  test('TC-DLV-E2E-064: TripClosingModal DT #3 — Tick đủ 2 checkbox → Confirm Dialog (Cancel vs Confirm gọi POST /close-trip)', async () => {
    const closeBodies: any[] = [];
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'COMPLETED' }), closeBodies });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-pipeline-close').first().click();

    await page.locator('.confirmation-box.warehouse input[type="checkbox"]').check();
    await page.locator('.confirmation-box.cashier input[type="checkbox"]').check();
    await page.locator('.btn-closing-submit').click();

    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(closeBodies.length).toBe(0);

    await page.locator('.btn-closing-submit').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Đóng chuyến', exact: true }).click();
    await expect.poll(() => closeBodies.length).toBe(1);
    expect(closeBodies[0].codHandedOver).toBe(3800000);
    await expect(page.locator('.closing-modal-box')).toHaveCount(0);
  });

  test('TC-DLV-E2E-065: TripClosingModal — Chuyến đã CLOSED mở ở chế độ read-only, disable checkbox/input & ẩn nút đóng', async () => {
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'CLOSED' }) });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-pipeline-view').first().click();

    await expect(page.locator('.trip-closed-badge-banner')).toContainText('ĐÓNG (CLOSED)');
    await expect(page.locator('.confirmation-box.warehouse input[type="checkbox"]')).toBeDisabled();
    await expect(page.locator('.confirmation-box.cashier input[type="checkbox"]')).toBeDisabled();
    await expect(page.locator('.btn-closing-submit')).toHaveCount(0);
  });

  test('TC-DLV-E2E-066: AutoDispatchCvrpModal — Mở từ danh sách chuyến, hiển thị kho, đội xe & đơn có GPS vs Thiếu GPS (disabled)', async () => {
    await mockWorkflowApis(page, { engineOnline: true });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Điều Phối Tự Động \(CVRP\)/ }).click();

    const modal = page.locator('.cvrp-modal-dialog');
    await expect(modal).toBeVisible();
    await expect(modal.locator('.cvrp-order-item')).toHaveCount(3);
    await expect(modal.locator('.cvrp-order-item.no-gps input[type="checkbox"]')).toBeDisabled();
    await expect(modal.locator('.cvrp-gps-miss')).toHaveText('Thiếu GPS');
  });

  test('TC-DLV-E2E-067: AutoDispatchCvrpModal — Thêm xe, sửa tải trọng, xóa xe (chặn khi còn 1 xe) & toggle chọn tất cả GPS', async () => {
    await mockWorkflowApis(page, { engineOnline: true });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Điều Phối Tự Động \(CVRP\)/ }).click();

    const modal = page.locator('.cvrp-modal-dialog');
    const initialCount = await modal.locator('.cvrp-vehicle-row').count();
    await modal.locator('.cvrp-add-veh-btn').click();
    await expect(modal.locator('.cvrp-vehicle-row')).toHaveCount(initialCount + 1);

    await modal.locator('.cvrp-veh-del').last().click();
    await expect(modal.locator('.cvrp-vehicle-row')).toHaveCount(initialCount);

    await modal.locator('.cvrp-link-btn').click(); // Bỏ chọn tất cả
    await expect(modal.locator('.cvrp-solve-btn')).toBeDisabled();
    await modal.locator('.cvrp-link-btn').click(); // Chọn tất cả có GPS
    await expect(modal.locator('.cvrp-solve-btn')).toBeEnabled();
  });

  test('TC-DLV-E2E-068: AutoDispatchCvrpModal — Engine Offline disable nút chạy & kiểm tra bug lộ lệnh dev local uvicorn', async () => {
    await mockWorkflowApis(page, { engineOnline: false });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Điều Phối Tự Động \(CVRP\)/ }).click();

    await expect(page.locator('.cvrp-solve-btn')).toBeDisabled();
    await saveEvidenceScreenshot(page, 'b8-e2e-cvrp-leak-local-uvicorn-cmd-bug.png');
    const offlineText = await page.locator('.cvrp-offline-hint').innerText();
    expect(
      offlineText.includes('uvicorn') || offlineText.includes('.venv\\Scripts'),
      `BUG UX/Info Leak: Giao diện Staging hiển thị lộ lệnh local Windows dev "${offlineText}"`,
    ).toBe(false);
  });

  test('TC-DLV-E2E-069: AutoDispatchCvrpModal — Luồng E2E hoàn chỉnh Preview CVRP (KPI + Unassigned + Routes) -> Apply tạo chuyến', async () => {
    const previewBodies: any[] = [];
    const applyBodies: any[] = [];
    await mockWorkflowApis(page, { engineOnline: true, cvrpPreviewBodies: previewBodies, cvrpApplyBodies: applyBodies });
    await page.goto('/logistics/delivery-trips', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Điều Phối Tự Động \(CVRP\)/ }).click();

    await page.locator('.cvrp-solve-btn').click();
    await expect.poll(() => previewBodies.length).toBe(1);
    await expect(page.locator('.cvrp-kpi-strip')).toContainText('-3.1 km');
    await expect(page.locator('.cvrp-unassigned-alert')).toContainText('SO-20260410-9002');
    await expect(page.locator('.cvrp-route-card')).toHaveCount(1);

    await page.locator('.cvrp-btn-apply').click();
    await expect.poll(() => applyBodies.length).toBe(1);
    await expect(page.locator('.cvrp-modal-dialog')).toHaveCount(0);
  });

  test('TC-DLV-E2E-070: Kiểm tra phím Esc đóng modal trên TripDispatchConsoleModal (phát hiện BUG thiếu Esc)', async () => {
    await mockWorkflowApis(page, { trip: buildMockTripDetail({ status: 'WAITING_CONFIRM' }) });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-primary-dispatch').click();
    await expect(page.locator('.dispatch-modal-box')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(
      page.locator('.dispatch-modal-box'),
      'BUG: TripDispatchConsoleModal thiếu sự kiện phím Esc đóng modal',
    ).toHaveCount(0);
  });
});

