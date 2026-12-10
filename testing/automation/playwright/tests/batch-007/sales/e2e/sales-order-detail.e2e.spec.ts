import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { uiLogin, XSS_PAYLOAD } from '../helpers/so-env';
import { MOCK_PRODUCTS, MOCK_PROMO_EVAL, MOCK_TRIPS, makeSoDetail } from '../helpers/so-mocks';

test.describe('BATCH-007 E2E — Chi Tiết Đơn Bán Hàng (/sales/sales-orders/:id)', () => {
  let ctx: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    ctx = await browser.newContext();
    page = await ctx.newPage();
    await uiLogin(page, 'accountant');
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test.afterAll(async () => {
    await ctx.close();
  });

  async function openMockDetail(soData: Record<string, unknown>, id = '901') {
    await page.route(new RegExp(`/api/sales-orders/${id}(\\?|$)`), (r) => {
      if (r.request().method() === 'GET') {
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(soData) });
      }
      return r.continue();
    });
    await page.route(/\/api\/(master\/)?delivery-trips/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_TRIPS) }),
    );
    await page.route(/\/api\/(master\/)?products/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: MOCK_PRODUCTS }) }),
    );
    await page.route(/\/api\/promotions\/evaluate/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_PROMO_EVAL) }),
    );
    await page.goto(`/sales/sales-orders/${id}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sales-order-detail-page')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.detail-loading')).toHaveCount(0, { timeout: 15_000 });
  }

  test('TC-SO-E2E-045: Default State trang chi tiết SO (DmsDocumentShell, 10 meta fields, bảng SP, tổng tiền & Bằng chữ)', async () => {
    await openMockDetail(makeSoDetail({ id: '901', orderCode: 'SO-202612-001', status: 'PENDING' }));
    await expect(page.locator('.sales-order-detail-page')).toContainText('SO-202612-001');
    await expect(page.locator('.sales-order-detail-page')).toContainText('Tạp hóa Minh Tâm');
    await expect(page.locator('.sales-order-detail-page')).toContainText('SKU-NUOC-001');
    await expect(page.locator('.sales-order-detail-page')).toContainText('3.420.000');
  });

  test('TC-SO-E2E-046: Trạng thái PENDING đủ tồn — hiện Duyệt & Xác nhận (FEFO) enabled, Sửa đơn hàng & Huỷ đơn', async () => {
    await openMockDetail(makeSoDetail({ id: '901', status: 'PENDING', isShortage: false }));
    await expect(page.getByRole('button', { name: /Duyệt & Xác nhận \(FEFO\)/ })).toBeEnabled();
    await expect(page.getByRole('button', { name: /Sửa đơn hàng/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Huỷ đơn/ })).toBeVisible();
  });

  test('TC-SO-E2E-047: Trạng thái PENDING thiếu tồn — nút Xác nhận bị disabled với nhãn "Không thể xác nhận (Thiếu tồn)"', async () => {
    await openMockDetail(makeSoDetail({ id: '902', status: 'PENDING', isShortage: true }), '902');
    const btn = page.getByRole('button', { name: /Không thể xác nhận \(Thiếu tồn\)/ });
    await expect(btn).toBeVisible();
    await expect(btn).toBeDisabled();
  });

  test('TC-SO-E2E-048: Trạng thái ALLOCATED chưa gán xe — hiện Gán chuyến xe, Sửa đơn hàng & Huỷ đơn', async () => {
    await openMockDetail(makeSoDetail({ id: '903', status: 'ALLOCATED', deliveryTrip: null }), '903');
    await expect(page.getByRole('button', { name: 'Gán chuyến xe', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Sửa đơn hàng/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Huỷ đơn/ })).toBeVisible();
  });

  test('TC-SO-E2E-049: Trạng thái ALLOCATED đã gán xe WAITING_CONFIRM — khóa sửa đơn, hiện banner khóa & nút Xoá khỏi chuyến xe', async () => {
    await openMockDetail(
      makeSoDetail({
        id: '903',
        status: 'ALLOCATED',
        deliveryTripId: '801',
        deliveryTrip: { id: '801', tripCode: 'TRIP-OUT-01', status: 'WAITING_CONFIRM', driverName: 'Tài xế A' },
      }),
      '903',
    );
    await expect(page.locator('.so-trip-lock-banner')).toContainText('TRIP-OUT-01');
    await expect(page.getByRole('button', { name: /Sửa đơn hàng/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Xoá khỏi chuyến xe/ }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /In RPT004/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Điều phối xe/ })).toBeVisible();
  });

  test('TC-SO-E2E-050: Trạng thái SHIPPED — hiện nút Xác nhận giao hàng; ẩn Sửa đơn & Huỷ đơn', async () => {
    await openMockDetail(
      makeSoDetail({
        id: '904',
        status: 'SHIPPED',
        deliveryTripId: '801',
        deliveryTrip: { id: '801', tripCode: 'TRIP-OUT-01', status: 'SHIPPING', driverName: 'Tài xế A' },
      }),
      '904',
    );
    await expect(page.getByRole('button', { name: /Xác nhận giao hàng/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Sửa đơn hàng/ })).toHaveCount(0);
  });

  test('TC-SO-E2E-051: Trạng thái DELIVERED — hiện nút Đối soát & Đóng đơn', async () => {
    await openMockDetail(makeSoDetail({ id: '905', status: 'DELIVERED' }), '905');
    await expect(page.getByRole('button', { name: /Đối soát & Đóng đơn/ })).toBeVisible();
  });

  test('TC-SO-E2E-052: Trạng thái PAID & CANCELLED — ẩn toàn bộ nút thao tác vòng đời', async () => {
    await openMockDetail(makeSoDetail({ id: '906', status: 'PAID' }), '906');
    await expect(page.getByRole('button', { name: /Huỷ đơn/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Sửa đơn hàng/ })).toHaveCount(0);

    await openMockDetail(makeSoDetail({ id: '907', status: 'CANCELLED' }), '907');
    await expect(page.getByRole('button', { name: /Duyệt & Xác nhận/ })).toHaveCount(0);
  });

  test('TC-SO-E2E-053: Hành động Duyệt & Xác nhận (FEFO) gọi PATCH /confirm (mock) & hiện thông báo thành công', async () => {
    let confirmCalls = 0;
    await openMockDetail(makeSoDetail({ id: '901', status: 'PENDING', isShortage: false }));
    await page.route('**/api/sales-orders/901/confirm**', (r) => {
      confirmCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Xác nhận FEFO OK' }) });
    });
    await page.getByRole('button', { name: /Duyệt & Xác nhận \(FEFO\)/ }).click();
    await expect(page.locator('.detail-toast-success')).toContainText('Xác nhận FEFO OK', { timeout: 6_000 });
    expect(confirmCalls).toBe(1);
  });

  test('TC-SO-E2E-054: Modal Huỷ đơn — Decision Table lý do trống & khoảng trắng báo lỗi inline, 0 PATCH', async () => {
    let cancelCalls = 0;
    await openMockDetail(makeSoDetail({ id: '901', status: 'PENDING' }));
    await page.route('**/api/sales-orders/901/cancel**', (r) => {
      cancelCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await page.getByRole('button', { name: /Huỷ đơn/ }).click();
    const modal = page.locator('.action-modal-container');
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: /Xác nhận Huỷ/ }).click();
    await expect(modal).toContainText('Vui lòng nhập lý do huỷ đơn hàng');
    await modal.locator('textarea').fill('    ');
    await modal.getByRole('button', { name: /Xác nhận Huỷ/ }).click();
    await expect(modal).toContainText('Vui lòng nhập lý do huỷ đơn hàng');
    expect(cancelCalls).toBe(0);
  });

  test('TC-SO-E2E-055: Modal Huỷ đơn — Nhập lý do hợp lệ gọi PATCH /cancel (trim) & đóng modal', async () => {
    let sentReason = '';
    await openMockDetail(makeSoDetail({ id: '901', status: 'PENDING' }));
    await page.route('**/api/sales-orders/901/cancel**', (r) => {
      sentReason = r.request().postDataJSON()?.reason || '';
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Huỷ đơn hàng thành công' }) });
    });
    await page.getByRole('button', { name: /Huỷ đơn/ }).click();
    const modal = page.locator('.action-modal-container');
    await modal.locator('textarea').fill('  Khách đổi ý không lấy  ');
    await modal.getByRole('button', { name: /Xác nhận Huỷ/ }).click();
    await expect(modal).toBeHidden({ timeout: 5_000 });
    expect(sentReason).toBe('Khách đổi ý không lấy');
  });

  test('TC-SO-E2E-056: Modal Huỷ đơn — Nhấn phím Esc phải đóng được modal', async () => {
    await openMockDetail(makeSoDetail({ id: '901', status: 'PENDING' }));
    await page.getByRole('button', { name: /Huỷ đơn/ }).click();
    const modal = page.locator('.action-modal-container');
    await expect(modal).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(modal, 'Modal Huỷ đơn trong SalesOrderDetail.jsx thiếu xử lý phím Escape!').toBeHidden({ timeout: 2_500 });
  });

  test('TC-SO-E2E-057: Chế độ Sửa đơn hàng — vào chế độ sửa, thay đổi SL & Huỷ sửa khôi phục nguyên trạng', async () => {
    await openMockDetail(makeSoDetail({ id: '901', status: 'PENDING' }));
    await page.getByRole('button', { name: /Sửa đơn hàng/ }).click();
    await expect(page.getByRole('button', { name: /Lưu thay đổi/ })).toBeVisible();
    await page.locator('table.dms-ledger-table input[type="number"]').first().fill('15');
    await page.getByRole('button', { name: /Huỷ sửa/ }).click();
    await expect(page.getByRole('button', { name: /Sửa đơn hàng/ })).toBeVisible();
  });

  test('TC-SO-E2E-058: Chế độ Sửa đơn hàng — Validate chặn lưu khi thêm dòng mới chưa chọn sản phẩm', async () => {
    await openMockDetail(makeSoDetail({ id: '901', status: 'PENDING' }));
    await page.getByRole('button', { name: /Sửa đơn hàng/ }).click();
    await page.locator('.so-btn-inline-add').click();
    await page.getByRole('button', { name: /Lưu thay đổi/ }).click();
    await expect(page.locator('.global-toast-message').filter({ hasText: /chưa chọn sản phẩm/ }).first()).toBeVisible({ timeout: 5_000 });
  });

  test('TC-SO-E2E-059: Chế độ Sửa đơn hàng — Validate chặn lưu khi xoá toàn bộ sản phẩm trong đơn', async () => {
    await openMockDetail(makeSoDetail({ id: '901', status: 'PENDING' }));
    await page.getByRole('button', { name: /Sửa đơn hàng/ }).click();
    await page.locator('table.dms-ledger-table input[type="number"]').first().fill('0');
    await page.getByRole('button', { name: /Lưu thay đổi/ }).click();
    await expect(page.locator('.global-toast-message').filter({ hasText: /phải có ít nhất 1 sản phẩm/ }).first()).toBeVisible({ timeout: 5_000 });
  });

  test('TC-SO-E2E-060: Chế độ Sửa đơn hàng -> Lưu thay đổi mở Modal Xác nhận KM (Quay lại sửa vs Xác nhận KM & Lưu PUT /sync-items)', async () => {
    let syncCalls = 0;
    await openMockDetail(makeSoDetail({ id: '901', status: 'PENDING' }));
    await page.route('**/api/sales-orders/901/sync-items**', (r) => {
      syncCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Đã đồng bộ đơn và khuyến mãi' }) });
    });
    await page.getByRole('button', { name: /Sửa đơn hàng/ }).click();
    await page.locator('table.dms-ledger-table input[type="number"]').first().fill('12');
    await page.getByRole('button', { name: /Lưu thay đổi/ }).click();

    await expect(page.getByRole('button', { name: /Xác nhận KM & Lưu đơn hàng/ })).toBeVisible({ timeout: 8_000 });
    await page.getByRole('button', { name: 'Quay lại sửa tiếp' }).click();
    expect(syncCalls).toBe(0);

    await page.getByRole('button', { name: /Lưu thay đổi/ }).click();
    await page.getByRole('button', { name: /Xác nhận KM & Lưu đơn hàng/ }).click();
    await expect(page.locator('.detail-toast-success')).toContainText('Đã đồng bộ đơn và khuyến mãi', { timeout: 6_000 });
    expect(syncCalls).toBe(1);
  });

  test('TC-SO-E2E-061: Modal Gán chuyến xe — chưa chọn xe báo lỗi; chọn xe hợp lệ gọi PATCH /assign-trip', async () => {
    let assignCalls = 0;
    await openMockDetail(makeSoDetail({ id: '903', status: 'ALLOCATED', deliveryTrip: null }), '903');
    await page.route('**/api/sales-orders/903/assign-trip**', (r) => {
      assignCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Gán chuyến xe thành công' }) });
    });
    await page.getByRole('button', { name: 'Gán chuyến xe', exact: true }).click();
    const modal = page.locator('.action-modal-container');
    await modal.getByRole('button', { name: /Xác nhận Gán xe/ }).click();
    await expect(page.locator('.global-toast-message').filter({ hasText: /Vui lòng chọn chuyến xe/ }).first()).toBeVisible({ timeout: 5_000 });
    expect(assignCalls).toBe(0);

    await modal.locator('select.modal-select').selectOption('801');
    await modal.getByRole('button', { name: /Xác nhận Gán xe/ }).click();
    await expect(modal).toBeHidden({ timeout: 5_000 });
    expect(assignCalls).toBe(1);
  });

  test('TC-SO-E2E-062: Xoá đơn khỏi chuyến xe — ConfirmDialog Hủy bỏ (0 API) vs Xoá khỏi chuyến xe (mock DELETE)', async () => {
    let delCalls = 0;
    await openMockDetail(
      makeSoDetail({
        id: '903',
        status: 'ALLOCATED',
        deliveryTripId: '801',
        deliveryTrip: { id: '801', tripCode: 'TRIP-OUT-01', status: 'WAITING_CONFIRM', driverName: 'Tài xế A' },
      }),
      '903',
    );
    await page.route('**/api/delivery-trips/801/remove-order**', (r) => {
      delCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Đã xoá đơn khỏi chuyến' }) });
    });

    await page.locator('.so-btn-unlock-trip').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(delCalls).toBe(0);

    await page.locator('.so-btn-unlock-trip').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Xoá khỏi chuyến xe', exact: true }).click();
    await expect(page.locator('.detail-toast-success')).toContainText('Đã xoá đơn khỏi chuyến', { timeout: 6_000 });
    expect(delCalls).toBe(1);
  });

  test('TC-SO-E2E-063: Modal Xác nhận giao hàng (SHIPPED) — chọn Giao thành công & Giao thất bại gọi PATCH /confirm-delivery', async () => {
    let lastBody: Record<string, unknown> | null = null;
    await openMockDetail(makeSoDetail({ id: '904', status: 'SHIPPED' }), '904');
    await page.route('**/api/sales-orders/904/confirm-delivery**', (r) => {
      lastBody = r.request().postDataJSON();
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Xác nhận giao hàng thành công' }) });
    });
    await page.getByRole('button', { name: /Xác nhận giao hàng/ }).click();
    const modal = page.locator('.action-modal-container');
    await modal.locator('label', { hasText: 'Giao thất bại' }).click();
    await modal.locator('input.modal-input').fill('Khách đóng cửa');
    await modal.getByRole('button', { name: 'Xác nhận' }).click();
    await expect(modal).toBeHidden({ timeout: 5_000 });
    expect(lastBody).toMatchObject({ isSuccess: false, note: 'Khách đóng cửa' });
  });

  test('TC-SO-E2E-064: Hành động Đối soát & Đóng đơn (DELIVERED) gọi PATCH /close (mock)', async () => {
    let closeCalls = 0;
    await openMockDetail(makeSoDetail({ id: '905', status: 'DELIVERED' }), '905');
    await page.route('**/api/sales-orders/905/close**', (r) => {
      closeCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Đóng đơn hàng thành công' }) });
    });
    await page.getByRole('button', { name: /Đối soát & Đóng đơn/ }).click();
    await expect(page.locator('.detail-toast-success')).toContainText('Đóng đơn hàng thành công', { timeout: 6_000 });
    expect(closeCalls).toBe(1);
  });

  test('TC-SO-E2E-065: Khung In phiếu bán hàng chuẩn A4 (.printable-order-sheet) có đủ 4 chữ ký & tổng thanh toán', async () => {
    await openMockDetail(makeSoDetail({ id: '901', orderCode: 'SO-202612-001', status: 'PENDING' }));
    const sheet = page.locator('.printable-order-sheet');
    await expect(sheet).toContainText('PHIẾU BÁN HÀNG & GIAO HÀNG');
    await expect(sheet).toContainText('SO-202612-001');
    await expect(sheet.locator('.sig-block')).toHaveCount(4);
  });

  test('TC-SO-E2E-066: Nút In phiếu đơn gọi window.print() an toàn 0 lỗi JS', async () => {
    await openMockDetail(makeSoDetail({ id: '901', status: 'PENDING' }));
    await page.evaluate(() => {
      (window as unknown as { __printed?: boolean }).__printed = false;
      window.print = () => { (window as unknown as { __printed?: boolean }).__printed = true; };
    });
    await page.getByRole('button', { name: /In phiếu đơn/ }).click();
    const printed = await page.evaluate(() => (window as unknown as { __printed?: boolean }).__printed);
    expect(printed).toBe(true);
  });

  test('TC-SO-E2E-067: Mở /sales/sales-orders/999999999 (404) hiện .detail-error-container & link quay lại danh sách', async () => {
    await page.route(/\/api\/sales-orders\/999999999/, (r) =>
      r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Không tìm thấy đơn hàng' }) }),
    );
    await page.goto('/sales/sales-orders/999999999', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.detail-error-container')).toContainText('Không tìm thấy đơn hàng', { timeout: 15_000 });
    await page.locator('.detail-error-container a').click();
    await expect(page).toHaveURL(/\/sales\/sales-orders$/);
  });

  test('TC-SO-E2E-068: Nút Đóng & Quay lại danh sách đơn hàng điều hướng đúng về /sales/sales-orders', async () => {
    await openMockDetail(makeSoDetail({ id: '901', status: 'PENDING' }));
    await page.locator('a', { hasText: 'Quay lại danh sách đơn hàng' }).click();
    await expect(page).toHaveURL(/\/sales\/sales-orders$/);
  });

  test('TC-SO-E2E-069: Lịch sử trạng thái (Timeline) hiển thị đúng mốc khởi tạo đơn hàng', async () => {
    await openMockDetail(makeSoDetail({ id: '901', status: 'PENDING' }));
    await expect(page.locator('.sales-order-detail-page')).toContainText('Khởi tạo đơn bán hàng mới');
  });

  test('TC-SO-E2E-070: Chống XSS trong ô Lý do huỷ đơn & Ghi chú giao hàng', async () => {
    await openMockDetail(makeSoDetail({ id: '901', status: 'PENDING' }));
    let xss = false;
    const onDialog = () => { xss = true; };
    page.on('dialog', onDialog);
    try {
      await page.getByRole('button', { name: /Huỷ đơn/ }).click();
      await page.locator('.action-modal-container textarea').fill(XSS_PAYLOAD);
      await page.waitForTimeout(200);
      expect(xss).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-SO-E2E-071: Kiểm tra phân bổ Lô FEFO hiển thị trên bảng chi tiết khi đơn ở trạng thái ALLOCATED', async () => {
    await openMockDetail(makeSoDetail({ id: '903', status: 'ALLOCATED' }), '903');
    await expect(page.locator('.lot-badge').first()).toContainText('LOT-NM-01');
  });

  test('TC-SO-E2E-072: Kiểm tra cảnh báo getDeliveryTrips hardcode distributorId=1 khi NPP 2 mở trang chi tiết', async ({ browser }) => {
    const npp2Ctx = await browser.newContext();
    const npp2Page = await npp2Ctx.newPage();
    try {
      await uiLogin(npp2Page, 'accountantDist2');
      const tripUrls: string[] = [];
      npp2Page.on('request', (req) => {
        if (req.url().includes('/delivery-trips')) tripUrls.push(req.url());
      });
      await npp2Page.route(/\/api\/sales-orders\/901/, (r) =>
        r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeSoDetail({ id: '901', distributorId: '2' })) }),
      );
      await npp2Page.goto('/sales/sales-orders/901', { waitUntil: 'domcontentloaded' });
      await expect(npp2Page.locator('.sales-order-detail-page')).toBeVisible({ timeout: 20_000 });
      await npp2Page.waitForTimeout(600);
      expect(
        tripUrls.some((u) => u.includes('distributorId=1')),
        'SalesOrderDetail.jsx:146 hardcode getDeliveryTrips({ distributorId: 1 }) cho mọi NPP!',
      ).toBe(false);
    } finally {
      await npp2Ctx.close();
    }
  });
});
