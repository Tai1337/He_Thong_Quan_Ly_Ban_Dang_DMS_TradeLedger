import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { saveEvidenceScreenshot, uiLogin, XSS_PAYLOAD } from '../helpers/po-env';
import { MOCK_INBOUND_TRIPS_LIST, makeInboundTripDetail, makePo } from '../helpers/po-mocks';

test.describe('BATCH-006 E2E — Nhận Hàng PO (/purchase/purchase-orders/:id/receive) & Nhập Kho Chuyến Xe (/purchase/receiving)', () => {
  let ctx: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    ctx = await browser.newContext();
    page = await ctx.newPage();
    await uiLogin(page, 'warehouse');
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test.afterAll(async () => {
    await ctx.close();
  });

  async function openPoReceive(poData: Record<string, unknown>, id = '903') {
    await page.route(new RegExp(`/api/purchase-orders/${id}(\\?|$)`), (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(poData) }),
    );
    await page.goto(`/purchase/purchase-orders/${id}/receive`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.po-receive-page')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.po-receive-state-box')).toHaveCount(0, { timeout: 15_000 });
  }

  async function openTripReceive(tripData: Record<string, unknown>, tripId = '701') {
    await page.route(new RegExp(`/api/purchase/receiving/trips/${tripId}(\\?|$)`), (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(tripData) }),
    );
    await page.goto(`/purchase/receiving/${tripId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.po-receive-page')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.po-receive-state-box')).toHaveCount(0, { timeout: 15_000 });
  }

  // --- PART 1: PO RECEIVE PAGE ---

  test('TC-PO-E2E-071: /purchase-orders/:id/receive (WAITING_RECEIVE) — Default prefill SL còn lại, mã lô, NSX/HSD, KHO-A1 & badge Đủ', async () => {
    await openPoReceive(makePo({ id: '903', poCode: 'PO-202612-WAIT', status: 'WAITING_RECEIVE' }));
    await expect(page.locator('.po-receive-meta-card')).toHaveCount(4);
    await expect(page.locator('table.po-receive-table tbody tr')).toHaveCount(2);
    await expect(page.locator('.po-receive-input.is-qty').nth(0)).toHaveValue('20');
    await expect(page.locator('.po-receive-input.is-qty').nth(1)).toHaveValue('10');
    await expect(page.locator('.po-diff-badge.is-exact')).toHaveCount(2);
  });

  test('TC-PO-E2E-072: /purchase-orders/:id/receive — Tách lô (+) thêm dòng Lô tách -B, cộng gộp đối chiếu & xóa dòng tách', async () => {
    await openPoReceive(makePo({ id: '903', status: 'WAITING_RECEIVE' }));
    await page.locator('.po-receive-lot-btn.is-add').first().click();
    await expect(page.locator('table.po-receive-table tbody tr')).toHaveCount(3);
    await expect(page.locator('.po-receive-split-tag')).toHaveCount(1);

    // Split 20 into 12 + 8 => exact 20
    await page.locator('.po-receive-input.is-qty').nth(0).fill('12');
    await page.locator('.po-receive-input.is-qty').nth(1).fill('8');
    await expect(page.locator('.po-diff-badge.is-exact').first()).toContainText('Đủ (20)');

    await page.locator('.po-receive-lot-btn.is-remove').first().click();
    await expect(page.locator('table.po-receive-table tbody tr')).toHaveCount(2);
  });

  test('TC-PO-E2E-073: /purchase-orders/:id/receive — Đối chiếu realtime Thiếu / Thừa +X & banner vàng cảnh báo chênh lệch', async () => {
    await openPoReceive(makePo({ id: '903', status: 'WAITING_RECEIVE' }));
    await page.locator('.po-receive-input.is-qty').nth(0).fill('15');
    await expect(page.locator('.po-diff-badge.is-shortage').first()).toContainText('Thiếu 5');
    await expect(page.locator('.po-receive-warning-banner')).toBeVisible();

    await page.locator('.po-receive-input.is-qty').nth(0).fill('25');
    await expect(page.locator('.po-diff-badge.is-excess').first()).toContainText('Thừa +5');
    await expect(page.locator('.po-receive-warning-banner')).toBeVisible();
  });

  test('TC-PO-E2E-074: /purchase-orders/:id/receive — Nút Nhận đủ phần còn lại reset sạch dòng tách & số lượng', async () => {
    await openPoReceive(makePo({ id: '903', status: 'WAITING_RECEIVE' }));
    await page.locator('.po-receive-lot-btn.is-add').first().click();
    await page.locator('.po-receive-input.is-qty').nth(0).fill('3');
    await page.getByRole('button', { name: /Nhận đủ phần còn lại/ }).click();
    await expect(page.locator('table.po-receive-table tbody tr')).toHaveCount(2);
    await expect(page.locator('.po-receive-input.is-qty').nth(0)).toHaveValue('20');
  });

  test('TC-PO-E2E-075: Decision Table PO Receive #1 — tất cả SL=0 báo lỗi; bỏ trống Số lô báo lỗi, 0 POST', async () => {
    let postCalls = 0;
    await openPoReceive(makePo({ id: '903', status: 'WAITING_RECEIVE' }));
    await page.route('**/api/purchase-orders/903/receive**', (r) => {
      postCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });

    await page.locator('.po-receive-input.is-qty').nth(0).fill('0');
    await page.locator('.po-receive-input.is-qty').nth(1).fill('0');
    await page.locator('.po-receive-footer button[type="submit"]').click();
    await expect(page.locator('.po-receive-error-banner')).toContainText('Vui lòng nhập số lượng nhận > 0');

    await page.locator('.po-receive-input.is-qty').nth(0).fill('10');
    await page.locator('table.po-receive-table tbody tr').nth(0).locator('input[placeholder="Số lô..."]').fill('   ');
    await page.locator('.po-receive-footer button[type="submit"]').click();
    await expect(page.locator('.po-receive-error-banner')).toContainText('thiếu thông tin số lô');
    expect(postCalls).toBe(0);
  });

  test('TC-PO-E2E-076: Decision Table PO Receive #2 — HSD <= NSX bị chặn lỗi client, 0 POST', async () => {
    let postCalls = 0;
    await openPoReceive(makePo({ id: '903', status: 'WAITING_RECEIVE' }));
    await page.route('**/api/purchase-orders/903/receive**', (r) => {
      postCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });

    const firstRow = page.locator('table.po-receive-table tbody tr').first();
    const dateInputs = firstRow.locator('input[type="date"]');
    await dateInputs.nth(0).fill('2026-12-10');
    await dateInputs.nth(1).fill('2026-12-09');
    await page.locator('.po-receive-footer button[type="submit"]').click();
    await expect(page.locator('.po-receive-error-banner')).toContainText('Hạn sử dụng phải lớn hơn Ngày sản xuất');
    expect(postCalls).toBe(0);
  });

  test('TC-PO-E2E-077: Decision Table PO Receive #3 — Nhập SL âm (-5) trên dòng 2 phải bị chặn cảnh báo rõ ràng (không âm thầm bỏ qua)', async () => {
    let postCalls = 0;
    await openPoReceive(makePo({ id: '903', status: 'WAITING_RECEIVE' }));
    await page.route('**/api/purchase-orders/903/receive**', (r) => {
      postCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '903', status: 'PARTIALLY_RECEIVED' })) });
    });

    await page.locator('.po-receive-input.is-qty').nth(0).fill('10');
    await page.locator('.po-receive-input.is-qty').nth(1).fill('-5');
    // Click topbar button (bypasses native form min="0" validation!)
    await page.locator('.po-receive-topbar button', { hasText: /Xác nhận Nhập kho/ }).click();
    await page.waitForTimeout(400);
    expect(
      postCalls,
      'PurchaseOrderReceivePage.jsx cho phép submit bỏ qua dòng SL âm (-5) khi bấm nút topbar thay vì báo lỗi validation!',
    ).toBe(0);
  });

  test('TC-PO-E2E-078: Decision Table PO Receive #4 — Submit hợp lệ (có 2 lô tách) mock POST + Double-Click Guard -> redirect detail', async () => {
    let postCalls = 0;
    let bodySent: Record<string, unknown> | null = null;
    await openPoReceive(makePo({ id: '903', status: 'WAITING_RECEIVE' }));
    await page.route('**/api/purchase-orders/903/receive**', async (r) => {
      postCalls++;
      bodySent = r.request().postDataJSON();
      await new Promise((res) => setTimeout(res, 400));
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '903', status: 'COMPLETED' })) });
    });

    await page.locator('.po-receive-lot-btn.is-add').first().click();
    await page.locator('.po-receive-input.is-qty').nth(0).fill('12');
    await page.locator('.po-receive-input.is-qty').nth(1).fill('8');
    await page.locator('#po-receive-notes').fill('Giao đủ 2 lô');

    const submitBtn = page.locator('.po-receive-footer button[type="submit"]');
    await submitBtn.click();
    await expect(submitBtn).toBeDisabled();
    await submitBtn.click({ force: true }).catch(() => {});
    await expect(page).toHaveURL(/\/purchase\/purchase-orders\/903$/, { timeout: 10_000 });
    expect(postCalls).toBe(1);
    expect((bodySent as { items?: unknown[] })?.items?.length).toBe(3);
  });

  test('TC-PO-E2E-079: Trạng thái không cho nhận (COMPLETED & DRAFT) khóa input + kiểm tra badge DRAFT KHÔNG hiển thị raw English', async () => {
    await openPoReceive(makePo({ id: '905', status: 'COMPLETED' }), '905');
    await expect(page.locator('.po-receive-blocked-banner')).toBeVisible();
    await expect(page.locator('.po-receive-input.is-qty').first()).toBeDisabled();
    await expect(page.locator('.po-receive-footer button[type="submit"]')).toHaveCount(0);

    await openPoReceive(makePo({ id: '901', status: 'DRAFT' }), '901');
    const bannerLabel = (await page.locator('.po-receive-blocked-banner strong').textContent()) || '';
    await saveEvidenceScreenshot(page, 'b6-e2e-po-receive-raw-draft-enum-bug.png');
    expect(
      bannerLabel.trim(),
      'PurchaseOrderReceivePage.jsx thiếu STATUS_META cho DRAFT/PENDING_APPROVAL/REJECTED nên hiển thị raw enum "DRAFT"!',
    ).not.toBe('DRAFT');
  });

  test('TC-PO-E2E-080: /purchase-orders/999999999/receive (404) hiện .po-receive-state-box.is-error & link quay lại', async () => {
    await page.route(/\/api\/purchase-orders\/999999999/, (r) =>
      r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Không tìm thấy đơn đặt hàng mua' }) }),
    );
    await page.goto('/purchase/purchase-orders/999999999/receive', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.po-receive-state-box.is-error')).toContainText('Không tìm thấy đơn đặt hàng mua', { timeout: 15_000 });
  });

  test('TC-PO-E2E-081: Chống XSS trong ô Số lô, Vị trí kho & Ghi chú đợt nhận hàng PO', async () => {
    await openPoReceive(makePo({ id: '903', status: 'WAITING_RECEIVE' }));
    let xssFired = false;
    const onDialog = () => { xssFired = true; };
    page.on('dialog', onDialog);
    try {
      await page.locator('input[placeholder="Số lô..."]').first().fill(XSS_PAYLOAD);
      await page.locator('input[placeholder="KHO-A1"]').first().fill(XSS_PAYLOAD);
      await page.locator('#po-receive-notes').fill(XSS_PAYLOAD);
      await page.waitForTimeout(250);
      expect(xssFired).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  // --- PART 2: INBOUND RECEIVING TRIPS LIST & TRIP RECEIVE PAGE ---

  test('TC-PO-E2E-082: /purchase/receiving — Default State (banner D+3, 3 KPI cards, bộ lọc, bảng 8 cột)', async () => {
    await page.route(/\/api\/purchase\/receiving\/trips(\?|$)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_INBOUND_TRIPS_LIST) }),
    );
    await page.goto('/purchase/receiving', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.receiving-page-container')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.receiving-workflow-banner')).toBeVisible();
    await expect(page.locator('.receiving-kpi-grid .kpi-card')).toHaveCount(3);
    await expect(page.locator('table.receiving-table thead th')).toHaveCount(8);
  });

  test('TC-PO-E2E-083: /purchase/receiving — Bộ lọc search, dateFilter, status & nút Đặt lại', async () => {
    const urls: string[] = [];
    await page.route(/\/api\/purchase\/receiving\/trips(\?|$)/, (r) => {
      urls.push(r.request().url());
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_INBOUND_TRIPS_LIST) });
    });
    await page.goto('/purchase/receiving', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('table.receiving-table tbody tr')).toHaveCount(2, { timeout: 15_000 });

    await page.locator('.filter-input-search input').fill('TRIP-IN-20261209');
    const selects = page.locator('.filter-select-group select');
    await selects.nth(0).selectOption('TODAY_AND_PAST');
    await selects.nth(1).selectOption('SHIPPING');
    await page.waitForTimeout(350);
    expect(urls.some((u) => u.includes('search=TRIP-IN-20261209') && u.includes('dateFilter=TODAY_AND_PAST') && u.includes('status=SHIPPING'))).toBe(true);

    await page.getByRole('button', { name: /Đặt lại/ }).click();
    await expect(page.locator('.filter-input-search input')).toHaveValue('');
    await expect(selects.nth(0)).toHaveValue('ALL');
    await expect(selects.nth(1)).toHaveValue('ALL');
  });

  test('TC-PO-E2E-084: /purchase/receiving — Chuyến đến hạn (.row-due, Tiến hành nhập kho) vs COMPLETED (Xem phiếu nhập)', async () => {
    await page.route(/\/api\/purchase\/receiving\/trips(\?|$)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_INBOUND_TRIPS_LIST) }),
    );
    await page.goto('/purchase/receiving', { waitUntil: 'domcontentloaded' });
    const row1 = page.locator('table.receiving-table tbody tr').nth(0);
    const row2 = page.locator('table.receiving-table tbody tr').nth(1);
    await expect(row1).toHaveClass(/row-due/);
    await expect(row1).toContainText('Đến hạn nhận (D+3)');
    await expect(row1.getByRole('button', { name: /Tiến hành nhập kho/ })).toBeVisible();
    await expect(row2.getByRole('button', { name: /Xem phiếu nhập/ })).toBeVisible();
  });

  test('TC-PO-E2E-085: /purchase/receiving — KPI cards phải giữ số liệu toàn cục khi lọc sang Đã hoàn tất nhập kho', async () => {
    await page.route(/\/api\/purchase\/receiving\/trips(\?|$)/, (r) => {
      const url = r.request().url();
      if (url.includes('status=COMPLETED')) {
        return r.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: [MOCK_INBOUND_TRIPS_LIST.data[1]], total: 1, page: 1, limit: 15 }),
        });
      }
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_INBOUND_TRIPS_LIST) });
    });
    await page.goto('/purchase/receiving', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.receiving-kpi-grid .kpi-card').nth(1).locator('.kpi-val')).toHaveText('1', { timeout: 15_000 });

    await page.locator('.receiving-kpi-grid .kpi-card').nth(2).click();
    await page.waitForTimeout(400);
    await saveEvidenceScreenshot(page, 'b6-e2e-receiving-kpi-filtered-drop-bug.png');
    await expect(
      page.locator('.receiving-kpi-grid .kpi-card').nth(1).locator('.kpi-val'),
      'PurchaseReceivingList.jsx tính dueCount từ trang đang lọc nên khi bấm card Đã hoàn tất, số chuyến đến hạn tụt sai về 0!',
    ).toHaveText('1');
  });

  test('TC-PO-E2E-086: /purchase/receiving — Empty State, Error HTTP 500 & Phân trang (total=30)', async () => {
    await page.route(/\/api\/purchase\/receiving\/trips(\?|$)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [], total: 0, page: 1, limit: 15 }) }),
    );
    await page.goto('/purchase/receiving', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.empty-state')).toContainText('Không có chuyến xe hàng về nào phù hợp', { timeout: 15_000 });

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.route(/\/api\/purchase\/receiving\/trips(\?|$)/, (r) =>
      r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Lỗi hệ thống kho (Mock 500)' }) }),
    );
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.error-state')).toContainText('Lỗi hệ thống kho (Mock 500)', { timeout: 15_000 });
  });

  test('TC-PO-E2E-087: /purchase/receiving/:tripId — Default State & tính Giá trị nhập đợt này realtime', async () => {
    await openTripReceive(makeInboundTripDetail());
    // 15 x 360,000 + 10 x 220,000 = 5,400,000 + 2,200,000 = 7,600,000 đ
    await expect(page.locator('.po-receive-meta-grid')).toContainText('7.600.000 đ');
    await expect(page.locator('table.po-receive-table tbody tr')).toHaveCount(2);
  });

  test('TC-PO-E2E-088: /purchase/receiving/:tripId — Tách lô, cảnh báo vượt SL đặt & nút Điền đủ phần còn lại', async () => {
    await openTripReceive(makeInboundTripDetail());
    await page.locator('.po-receive-lot-btn.is-add').first().click();
    await expect(page.locator('table.po-receive-table tbody tr')).toHaveCount(3);
    await page.locator('.po-receive-lot-btn.is-remove').first().click();
    await expect(page.locator('table.po-receive-table tbody tr')).toHaveCount(2);

    await page.locator('.po-receive-input.is-qty').nth(0).fill('20'); // 5 old + 20 now = 25 > 20 ordered
    await expect(page.locator('.po-receive-warning-banner')).toContainText('Cảnh báo vượt số lượng đặt');

    await page.getByRole('button', { name: /Điền đủ phần còn lại/ }).click();
    await expect(page.locator('.po-receive-input.is-qty').nth(0)).toHaveValue('15');
    await expect(page.locator('.po-receive-warning-banner')).toHaveCount(0);
  });

  test('TC-PO-E2E-089: /purchase/receiving/:tripId — Decision Table: SL=0 disable nút; thiếu Số lô & HSD<=NSX báo lỗi', async () => {
    let postCalls = 0;
    await openTripReceive(makeInboundTripDetail());
    await page.route('**/api/purchase/receiving/trips/701/receive**', (r) => {
      postCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });

    await page.locator('.po-receive-input.is-qty').nth(0).fill('0');
    await page.locator('.po-receive-input.is-qty').nth(1).fill('0');
    await expect(page.locator('.po-receive-footer button[type="submit"]')).toBeDisabled();

    await page.locator('.po-receive-input.is-qty').nth(0).fill('10');
    await page.locator('input[placeholder="Số lô..."]').first().fill('   ');
    await page.locator('.po-receive-footer button[type="submit"]').click();
    await expect(page.locator('.po-receive-error-banner')).toContainText('thiếu Số lô');

    await page.locator('input[placeholder="Số lô..."]').first().fill('LOT-OK-01');
    const dates = page.locator('table.po-receive-table tbody tr').first().locator('input[type="date"]');
    await dates.nth(0).fill('2026-12-10');
    await dates.nth(1).fill('2026-12-10');
    await page.locator('.po-receive-footer button[type="submit"]').click();
    await expect(page.locator('.po-receive-error-banner')).toContainText('Hạn sử dụng phải lớn hơn Ngày sản xuất');
    expect(postCalls).toBe(0);
  });

  test('TC-PO-E2E-090: /purchase/receiving/:tripId — Cột Hạn dùng * bắt buộc phải chặn khi để trống expDate', async () => {
    let postCalls = 0;
    await openTripReceive(makeInboundTripDetail());
    await page.route('**/api/purchase/receiving/trips/701/receive**', (r) => {
      postCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: 'OK' }) });
    });
    await page.route(/\/api\/purchase\/receiving\/trips(\?|$)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_INBOUND_TRIPS_LIST) }),
    );

    const dates = page.locator('table.po-receive-table tbody tr').first().locator('input[type="date"]');
    await dates.nth(1).fill('');
    await page.locator('.po-receive-footer button[type="submit"]').click();
    await page.waitForTimeout(400);
    expect(
      postCalls,
      'PurchaseTripReceivePage.jsx gắn dấu bắt buộc "Hạn dùng *" ở header nhưng handleSubmit không chặn khi để trống expDate!',
    ).toBe(0);
  });

  test('TC-PO-E2E-091: /purchase/receiving/:tripId — Submit nhập kho hợp lệ (mock POST) + Double-Click Guard -> redirect /purchase/receiving', async () => {
    let postCalls = 0;
    await openTripReceive(makeInboundTripDetail());
    await page.route('**/api/purchase/receiving/trips/701/receive**', async (r) => {
      postCalls++;
      await new Promise((res) => setTimeout(res, 400));
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: 'Nhập kho thành công!' }) });
    });
    await page.route(/\/api\/purchase\/receiving\/trips(\?|$)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_INBOUND_TRIPS_LIST) }),
    );

    await page.locator('#trip-receive-notes').fill('Giao đủ hàng chuyến xe');
    const btn = page.locator('.po-receive-footer button[type="submit"]');
    await btn.click();
    await expect(btn).toBeDisabled();
    await btn.click({ force: true }).catch(() => {});
    await expect(page).toHaveURL(/\/purchase\/receiving$/, { timeout: 10_000 });
    expect(postCalls).toBe(1);
  });

  test('TC-PO-E2E-092: /purchase/receiving/:tripId — Chuyến COMPLETED khóa toàn bộ input & tripId 999999999 (404) hiện lỗi', async () => {
    await openTripReceive(makeInboundTripDetail({ id: '702', status: 'COMPLETED' }), '702');
    await expect(page.locator('.po-receive-input.is-qty').first()).toBeDisabled();
    await expect(page.locator('.po-receive-footer button[type="submit"]')).toHaveCount(0);
    await expect(page.locator('table.po-receive-table thead th')).toHaveCount(12);

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.route(/\/api\/purchase\/receiving\/trips\/999999999/, (r) =>
      r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Không tìm thấy chuyến xe hàng về' }) }),
    );
    await page.goto('/purchase/receiving/999999999', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.po-receive-state-box.is-error')).toContainText('Không tìm thấy chuyến xe hàng về', { timeout: 15_000 });
  });
});

