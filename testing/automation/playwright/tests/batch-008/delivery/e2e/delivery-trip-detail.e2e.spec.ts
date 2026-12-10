import { test, expect, type Page } from '@playwright/test';
import {
  saveEvidenceScreenshot,
  uiLogin,
  XSS_PAYLOAD,
} from '../helpers/dlv-env';
import {
  buildMockManifest,
  buildMockReturnSummary,
  buildMockTripDetail,
} from '../helpers/dlv-mocks';

async function mockTripDetailApis(page: Page, opts: {
  trip?: any;
  mapData?: any;
  returnSummary?: any;
  engineOnline?: boolean;
  detailStatus?: number;
  statusPatches?: any[];
  optimizeBodies?: any[];
  optimizeStatus?: number;
} = {}) {
  const trip = opts.trip ?? buildMockTripDetail({ status: 'SHIPPING' });
  const manifest = buildMockManifest(trip);
  const mapData =
    opts.mapData !== undefined
      ? opts.mapData
      : {
          tripCode: manifest.tripCode,
          licensePlate: manifest.licensePlate,
          driverName: manifest.driverName,
          warehouseName: manifest.warehouseName,
          warehouseCoords: manifest.warehouseCoords,
          stops: manifest.retailerStops,
        };
  const retSum = opts.returnSummary !== undefined ? opts.returnSummary : buildMockReturnSummary(trip, true);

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

    if (url.includes('/optimize-route') && method === 'POST') {
      opts.optimizeBodies?.push(req.postDataJSON());
      if (opts.optimizeStatus && opts.optimizeStatus >= 400) {
        return route.fulfill({
          status: opts.optimizeStatus,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'VRP Engine không phản hồi (503)' }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tripId: trip.id,
          tripCode: trip.tripCode,
          applied: true,
          engine: 'google-ortools',
          engineVersion: '9.10',
          matrixSource: 'osrm',
          solveTimeMs: 42,
          before: { totalDistanceKm: 18.5 },
          after: { totalDistanceKm: 14.2, totalDurationMin: 38, stops: [] },
          savings: { distanceKm: 4.3, distancePercent: 23.2 },
        }),
      });
    }

    if (url.includes('/status') && method === 'PATCH') {
      const body = req.postDataJSON();
      opts.statusPatches?.push(body);
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, message: `Đã chuyển trạng thái sang ${body.status}`, tripStatus: body.status }),
      });
    }

    if (url.includes('/return-summary')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(retSum) });
    }

    if (url.includes('/map')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mapData) });
    }

    if (url.includes('/manifest')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(manifest) });
    }

    if (method === 'GET' && /\/api\/delivery-trips\/\d+/.test(url)) {
      if (opts.detailStatus && opts.detailStatus >= 400) {
        return route.fulfill({
          status: opts.detailStatus,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Không tìm thấy chuyến xe (404)' }),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(trip) });
    }

    return route.continue();
  });
}

test.describe('BATCH-008 E2E — Chi Tiết Chuyến Xe (/logistics/delivery-trips/:id), Stepper, Map, OR-Tools & In Chứng Từ', () => {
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

  test('TC-DLV-E2E-025: Default State /logistics/delivery-trips/:id — Breadcrumb, Hero Card, 4 Metrics, 5 Pipeline Steps, 3 nút In', async () => {
    await mockTripDetailApis(page);
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trip-code-box h1')).toHaveText('TRIP-20260410-802');
    await expect(page.locator('.trip-quick-meta-grid')).toContainText('59C-456.78');
    await expect(page.locator('.trip-quick-meta-grid')).toContainText('Trần Hữu Phước');
    await expect(page.locator('.metric-pill')).toHaveCount(4);
    await expect(page.locator('.pipeline-step-item')).toHaveCount(5);
    await expect(page.locator('.btn-report-quick')).toHaveCount(3);
  });

  test('TC-DLV-E2E-026: Status Stepper Pipeline hiển thị đúng cho các trạng thái WAITING_CONFIRM, COMPLETED, CLOSED, CANCELLED', async () => {
    for (const st of ['WAITING_CONFIRM', 'COMPLETED', 'CLOSED', 'CANCELLED']) {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await mockTripDetailApis(page, { trip: buildMockTripDetail({ status: st }) });
      await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
      if (st === 'CANCELLED') {
        await expect(page.locator('.pipeline-cancelled-banner')).toContainText('Chuyến xe này đã bị hủy');
      } else if (st === 'COMPLETED') {
        await expect(page.locator('.btn-pipeline-close').first()).toContainText('Hạ tải hàng rớt & Đóng chuyến');
      } else if (st === 'CLOSED') {
        await expect(page.locator('.btn-pipeline-view').first()).toContainText('Xem biên bản đóng chuyến');
      } else {
        await expect(page.locator('.btn-pipeline-next')).toContainText('Xác nhận sẵn sàng bốc');
      }
    }
  });

  test('TC-DLV-E2E-027: Chuyển trạng thái WAITING_CONFIRM -> WAITING_SHIP — Confirm Dialog nhánh Hủy bỏ & Xác nhận', async () => {
    const patches: any[] = [];
    await mockTripDetailApis(page, {
      trip: buildMockTripDetail({ status: 'WAITING_CONFIRM' }),
      statusPatches: patches,
    });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });

    await page.locator('.btn-pipeline-next').click();
    await expect(page.locator('.global-confirm-footer')).toBeVisible();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(patches.length).toBe(0);

    await page.locator('.btn-pipeline-next').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Xác nhận sẵn sàng' }).click();
    await expect.poll(() => patches.length).toBe(1);
    expect(patches[0].status).toBe('WAITING_SHIP');
    await expect(page.locator('.global-toast-message').first()).toContainText('WAITING_SHIP');
  });

  test('TC-DLV-E2E-028: Nút chuyển trạng thái WAITING_CONFIRM & WAITING_SHIP bị disabled khi chuyến chưa có đơn (orders=[])', async () => {
    await mockTripDetailApis(page, {
      trip: buildMockTripDetail({ status: 'WAITING_CONFIRM', orders: [] }),
    });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.btn-pipeline-next')).toBeDisabled();

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await mockTripDetailApis(page, {
      trip: buildMockTripDetail({ status: 'WAITING_SHIP', orders: [] }),
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.btn-pipeline-next')).toBeDisabled();
  });

  test('TC-DLV-E2E-029: Chuyển trạng thái WAITING_SHIP -> SHIPPING (Xuất bến giao hàng) qua Confirm Dialog', async () => {
    const patches: any[] = [];
    await mockTripDetailApis(page, {
      trip: buildMockTripDetail({ status: 'WAITING_SHIP' }),
      statusPatches: patches,
    });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });

    await page.locator('.btn-pipeline-next').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Xuất bến ngay' }).click();
    await expect.poll(() => patches.length).toBe(1);
    expect(patches[0].status).toBe('SHIPPING');
  });

  test('TC-DLV-E2E-030: Chuyển trạng thái SHIPPING -> COMPLETED khi còn đơn SHIPPED — hiện cảnh báo giao đủ 100%, test Cancel & Confirm', async () => {
    const patches: any[] = [];
    await mockTripDetailApis(page, {
      trip: buildMockTripDetail({ status: 'SHIPPING' }),
      statusPatches: patches,
    });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });

    await page.locator('.btn-pipeline-complete').click();
    await expect(page.locator('.global-confirm-dialog, .global-confirm-modal').first()).toContainText('còn 2 đơn đang ở trạng thái Đang giao');
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(patches.length).toBe(0);

    await page.locator('.btn-pipeline-complete').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hoàn tất chuyến' }).click();
    await expect.poll(() => patches.length).toBe(1);
    expect(patches[0].status).toBe('COMPLETED');
  });

  test('TC-DLV-E2E-031: Bản đồ lộ trình — Thu gọn / Hiển thị bản đồ & danh sách điểm giao kèm ETA/khoảng cách', async () => {
    await mockTripDetailApis(page);
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trip-map-body-grid')).toBeVisible();
    await expect(page.locator('.stop-order-row')).toHaveCount(2);
    await expect(page.locator('.stop-dist-chip').first()).toContainText('+4.2 km');

    await page.locator('.btn-toggle-map').click();
    await expect(page.locator('.trip-map-body-grid')).toHaveCount(0);
    await expect(page.locator('.btn-toggle-map')).toContainText('Hiển thị bản đồ');
    await page.locator('.btn-toggle-map').click();
    await expect(page.locator('.trip-map-body-grid')).toBeVisible();
  });

  test('TC-DLV-E2E-032: Bản đồ trạng thái không có tọa độ GPS hiển thị placeholder thông báo', async () => {
    await mockTripDetailApis(page, { mapData: { stops: [], warehouseName: 'Kho NPP Test' } });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trip-map-placeholder')).toContainText('Chưa có tọa độ GPS cho các điểm giao');
  });

  test('TC-DLV-E2E-033: Google OR-Tools TSP — khi VRP Engine Offline hiển thị badge Offline & disable nút tối ưu', async () => {
    await mockTripDetailApis(page, { engineOnline: false });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trip-engine-badge.offline')).toContainText('VRP Engine Offline');
    await expect(page.locator('.btn-optimize-route')).toBeDisabled();
  });

  test('TC-DLV-E2E-034: Google OR-Tools TSP — Engine Online: chỉnh giờ xuất bến, toggle Khứ hồi, bấm tối ưu → summary tiết kiệm km', async () => {
    const optBodies: any[] = [];
    await mockTripDetailApis(page, { engineOnline: true, optimizeBodies: optBodies });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });

    await expect(page.locator('.trip-engine-badge.online')).toContainText('OR-Tools v9.10');
    await page.locator('.trip-opt-time-input').fill('07:30');
    await page.locator('.trip-opt-roundtrip-chk input').uncheck();
    await page.locator('.btn-optimize-route').click();

    await expect.poll(() => optBodies.length).toBe(1);
    expect(optBodies[0].departureTime).toBe('07:30');
    expect(optBodies[0].roundTrip).toBe(false);
    await expect(page.locator('.trip-optimize-summary-bar')).toContainText('Tiết kiệm 4.3 km');
    await expect(page.locator('.global-toast-message').first()).toContainText('tiết kiệm 4.3 km');
  });

  test('TC-DLV-E2E-035: Google OR-Tools TSP — API lỗi 503 hiện toast lỗi & mở khóa lại nút', async () => {
    await mockTripDetailApis(page, { engineOnline: true, optimizeStatus: 503 });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-optimize-route').click();
    await expect(page.locator('.global-toast-message').first()).toContainText('503');
    await expect(page.locator('.btn-optimize-route')).toBeEnabled();
  });

  test('TC-DLV-E2E-036: Tab 1 Danh sách đơn hàng — kiểm tra bảng, tfoot & lỗi hiển thị raw enum tiếng Anh SHIPPED', async () => {
    await mockTripDetailApis(page);
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trip-orders-table tbody tr')).toHaveCount(2);
    await expect(page.locator('.table-total-row')).toContainText('16 Kiện');
    await saveEvidenceScreenshot(page, 'b8-e2e-detail-raw-enum-status-bug.png');
    const firstBadgeText = (await page.locator('.badge-order-status').first().innerText()).trim();
    expect(
      /^(ALLOCATED|SHIPPED|DELIVERED|DELIVERY_FAILED)$/.test(firstBadgeText),
      `BUG UI: Cột Trạng Thái Đơn hiển thị raw enum tiếng Anh "${firstBadgeText}" thay vì tiếng Việt`,
    ).toBe(false);
  });

  test('TC-DLV-E2E-037: Tab 2 Hàng hóa bốc xếp & Lô — phân biệt Hàng thương mại vs Quà tặng KM 0đ & hiển thị Lô FEFO', async () => {
    await mockTripDetailApis(page);
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.tab-item-btn', { hasText: 'Hàng hóa bốc xếp' }).click();
    await expect(page.locator('.trip-orders-table tbody tr')).toHaveCount(3);
    await expect(page.locator('.badge-promo-tag')).toContainText('Quà tặng (KM 0đ)');
    await expect(page.locator('.badge-commercial-tag').first()).toContainText('Hàng thương mại');
    await expect(page.locator('.lot-chip').first()).toContainText('LOT-COLA-01');
  });

  test('TC-DLV-E2E-038: Tab 3 Hàng rớt & Quyết toán COD — hiển thị 3 ô summary, danh sách hàng rớt & trạng thái rỗng', async () => {
    await mockTripDetailApis(page);
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    const retTab = page.locator('.tab-item-btn', { hasText: 'Hàng rớt & Quyết toán COD' });
    await expect(retTab.locator('.tab-dropped-badge')).toHaveText('1');
    await retTab.click();
    await expect(page.locator('.returns-summary-box')).toHaveCount(3);
    await expect(page.locator('.trip-orders-table tbody')).toContainText('2 thùng bị móp méo');

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    const trip = buildMockTripDetail({ status: 'COMPLETED' });
    await mockTripDetailApis(page, { trip, returnSummary: buildMockReturnSummary(trip, false) });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('.tab-item-btn', { hasText: 'Hàng rớt & Quyết toán COD' }).click();
    await expect(page.locator('.empty-tab-state')).toContainText('100% đơn hàng đã giao đủ');
  });

  test('TC-DLV-E2E-039: TripReportPrintModal — Mở xem trước RPT002, RPT004 và RPT006', async () => {
    await mockTripDetailApis(page);
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });

    for (const [btnLabel, code] of [
      ['In Phiếu Xuất Kho (RPT002)', '[RPT002]'],
      ['In Phiếu Giao Nhận (RPT004)', '[RPT004]'],
      ['In Bảng Kê Thu Tiền (RPT006)', '[RPT006]'],
    ]) {
      await page.locator('.btn-report-quick', { hasText: btnLabel }).click();
      await expect(page.locator('.batch-modal-header h3')).toContainText(code);
      await expect(page.locator('.batch-print-content')).toBeVisible();
      await page.locator('.btn-batch-close').click();
      await expect(page.locator('.batch-modal-container')).toHaveCount(0);
    }
  });

  test('TC-DLV-E2E-040: TripReportPrintModal RPT004 — Lọc chọn riêng 1 đơn cập nhật nút In A4 & mở từ dòng đơn hàng', async () => {
    await mockTripDetailApis(page);
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });

    await page.locator('.btn-report-quick', { hasText: 'RPT004' }).click();
    const sel = page.locator('.order-filter-dropdown');
    await expect(sel).toBeVisible();
    await sel.selectOption('7001');
    await expect(page.locator('.btn-batch-print')).toContainText('SO-20260410-7001');
    await page.locator('.btn-batch-close').click();

    await page.locator('.btn-print-single-rpt').nth(1).click();
    await expect(page.locator('.btn-batch-print')).toContainText('SO-20260410-7002');
    await page.locator('.btn-batch-close').click();
  });

  test('TC-DLV-E2E-041: TripReportPrintModal — Đóng bằng backdrop & kiểm tra phím Esc', async () => {
    await mockTripDetailApis(page);
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-report-quick').first().click();
    await expect(page.locator('.batch-modal-container')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(
      page.locator('.batch-modal-container'),
      'BUG: TripReportPrintModal thiếu sự kiện phím Esc đóng modal',
    ).toHaveCount(0);
  });

  test('TC-DLV-E2E-042: Nút Làm mới reload dữ liệu & nút Danh sách / Breadcrumb quay về /logistics/delivery-trips', async () => {
    await mockTripDetailApis(page);
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await page.locator('.btn-outline-refresh').click();
    await expect(page.locator('.trip-code-box h1')).toHaveText('TRIP-20260410-802');

    await page.locator('.btn-outline-back').click();
    await expect(page).toHaveURL(/\/logistics\/delivery-trips$/);
  });

  test('TC-DLV-E2E-043: Trang chi tiết xử lý lỗi 404 hiển thị màn hình Không thể hiển thị chuyến xe & nút Quay lại', async () => {
    await mockTripDetailApis(page, { detailStatus: 404 });
    await page.goto('/logistics/delivery-trips/999999', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.error-state h3')).toContainText('Không thể hiển thị chuyến xe');
    await expect(page.getByRole('button', { name: /Quay lại danh sách/ })).toBeVisible();
  });

  test('TC-DLV-E2E-044: Chống XSS trong ghi chú chuyến xe & tên đại lý hiển thị an toàn dưới dạng text', async () => {
    const xssTrip = buildMockTripDetail({ notes: XSS_PAYLOAD });
    await mockTripDetailApis(page, { trip: xssTrip });
    let fired = false;
    page.once('dialog', async (d) => {
      fired = true;
      await d.dismiss();
    });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trip-hero-notes')).toContainText(XSS_PAYLOAD);
    expect(fired).toBe(false);
  });

  test('TC-DLV-E2E-045: Nút Giao / Rớt hàng chỉ hiển thị khi trip.status=SHIPPING và order.status=SHIPPED', async () => {
    await mockTripDetailApis(page, { trip: buildMockTripDetail({ status: 'SHIPPING' }) });
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.btn-confirm-stop-inline')).toHaveCount(2);

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await mockTripDetailApis(page, { trip: buildMockTripDetail({ status: 'WAITING_SHIP' }) });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trip-code-box h1')).toHaveText('TRIP-20260410-802');
    await expect(page.locator('.btn-confirm-stop-inline')).toHaveCount(0);
  });

  test('TC-DLV-E2E-046: Browser F5 Refresh trên /logistics/delivery-trips/:id giữ nguyên trạng thái trang không lỗi', async () => {
    if (page.url().includes('/login')) {
      await uiLogin(page, 'accountant');
    }
    await mockTripDetailApis(page);
    await page.goto('/logistics/delivery-trips/802', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trip-code-box h1')).toHaveText('TRIP-20260410-802');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.trip-code-box h1')).toHaveText('TRIP-20260410-802');
  });
});

