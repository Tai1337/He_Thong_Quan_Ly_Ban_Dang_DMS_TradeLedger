import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import {
  XSS_PAYLOAD,
  saveEvidenceScreenshot,
  uiLogin,
} from '../helpers/wms-env';
import {
  MOCK_FLOOR_MAP_RICH,
  MOCK_PICK_LIST,
  MOCK_WAREHOUSES_TWO,
} from '../helpers/wms-mocks';

test.describe('BATCH-004 E2E — Sơ Đồ Mặt Bằng Kho 2D (/inventory/floor-map)', () => {
  let context: BrowserContext;
  let page: Page;

  async function installRichFloorMapMocks(targetPage: Page) {
    await targetPage.route('**/api/inventory/warehouses?**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES_TWO) }),
    );
    await targetPage.route('**/api/inventory/warehouses', (route) => {
      if (route.request().method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES_TWO) });
      }
      return route.continue();
    });
    await targetPage.route('**/api/inventory/warehouses/*/floor-map', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_FLOOR_MAP_RICH) }),
    );
    await targetPage.route('**/api/inventory/warehouses/*/floor-map/pick-list**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_PICK_LIST) }),
    );
  }

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    await uiLogin(page, 'accountant');
    await page.goto('/inventory/floor-map', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-page h2')).toBeVisible({ timeout: 25_000 });
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    const modalClose = page.locator('.wfm-modal .wfm-modal-head button');
    if (await modalClose.isVisible().catch(() => false)) {
      await modalClose.click().catch(() => {});
    }
    const cancelMove = page.locator('.wfm-cancel-move');
    if (await cancelMove.isVisible().catch(() => false)) {
      await cancelMove.click().catch(() => {});
    }
  });

  test('TC-WMS-E2E-019: Trạng thái thực tế Staging (chưa có sơ đồ) hiện Empty CTA & danh sách lô Chờ xếp Pallet', async () => {
    await expect(page.locator('.wfm-empty-box')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.wfm-empty-box')).toContainText('Kho này chưa được thiết lập sơ đồ');
    await expect(page.getByRole('button', { name: /Khởi tạo Mặt bằng Chuẩn/ })).toBeVisible();
    await expect(page.locator('.wfm-unplaced-item').first()).toBeVisible();
    await saveEvidenceScreenshot(page, 'b4-e2e-floormap-staging-empty.png');
  });

  test('TC-WMS-E2E-020: Click Khởi tạo Mặt bằng Chuẩn (mock POST 200) gọi API & có loading guard', async () => {
    let initCalled = 0;
    await page.route('**/api/inventory/warehouses/*/init-standard-zones', async (route) => {
      initCalled++;
      await new Promise((r) => setTimeout(r, 400));
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Đã khởi tạo mặt bằng chuẩn 5 khu (Mock)', zonesCreated: 5, slotsCreated: 58 }),
      });
    });

    const btn = page.getByRole('button', { name: /Khởi tạo Mặt bằng Chuẩn/ });
    await btn.click();
    await expect(btn).toBeDisabled();
    await expect(page.getByText('Đã khởi tạo mặt bằng chuẩn 5 khu (Mock)')).toBeVisible({ timeout: 8_000 });
    expect(initCalled).toBe(1);
  });

  test('TC-WMS-E2E-021: Trạng thái Sơ đồ 2D đầy đủ (mock 4 khu A, KM, CL, XB) — KPI bar, Dock & Lối đi xe nâng', async () => {
    await installRichFloorMapMocks(page);
    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await expect(page.locator('.wfm-kpis')).toContainText('4/8');
    await expect(page.locator('.wfm-kpis')).toContainText('58%');
    await expect(page.locator('.wfm-dock-strip.inbound')).toBeVisible();
    await expect(page.locator('.wfm-dock-strip.outbound')).toBeVisible();
    await expect(page.locator('.wfm-aisle-divider')).toContainText('Lối đi xe nâng');
    await saveEvidenceScreenshot(page, 'b4-e2e-floormap-2d-rich.png');
  });

  test('TC-WMS-E2E-022: Chuyển chế độ Bản đồ nhiệt FEFO — hiện chú giải 4 màu & nhãn Quá Xd / Còn Xd', async () => {
    await installRichFloorMapMocks(page);
    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.getByRole('button', { name: /Bản đồ nhiệt FEFO/ }).click();
    await expect(page.locator('.wfm-legend')).toBeVisible();
    await expect(page.locator('.wfm-pallet-cell.fefo-expired')).toHaveCount(1);
    await expect(page.locator('.wfm-pallet-cell.fefo-critical_30')).toHaveCount(1);
    await expect(page.locator('.wfm-pallet-cell.fefo-warning_60')).toHaveCount(1);
    await expect(page.locator('.wfm-pallet-cell.fefo-safe')).toHaveCount(1);
    await expect(page.locator('.wfm-pallet-cell.fefo-expired')).toContainText('Quá 5d');
    await expect(page.locator('.wfm-pallet-cell.fefo-critical_30')).toContainText('Còn 12d');
  });

  test('TC-WMS-E2E-023: Chuyển chế độ Bản đồ Soạn hàng (PICK_LIST) — hiện lộ trình #1 #2 & cảnh báo dòng chưa xếp', async () => {
    await installRichFloorMapMocks(page);
    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.getByRole('button', { name: /Bản đồ Soạn hàng/ }).click();
    await expect(page.locator('.wfm-pick-card')).toBeVisible();
    await expect(page.locator('.wfm-pick-stop')).toHaveCount(2);
    await expect(page.locator('.wfm-pallet-cell.pick-active')).toHaveCount(2);
    await expect(page.locator('.wfm-pallet-cell.pick-dimmed').first()).toBeVisible();
    await expect(page.locator('.wfm-pick-warn')).toContainText('1 dòng chưa xếp lên pallet');
  });

  test('TC-WMS-E2E-024: Đổi nguồn soạn hàng theo Chuyến Xe (TRIP:) và Đơn Hàng (ORDER:) gọi đúng query API', async () => {
    const pickUrls: string[] = [];
    await installRichFloorMapMocks(page);
    await page.unroute('**/api/inventory/warehouses/*/floor-map/pick-list**');
    await page.route('**/api/inventory/warehouses/*/floor-map/pick-list**', (route) => {
      pickUrls.push(route.request().url());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_PICK_LIST) });
    });

    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });
    await page.getByRole('button', { name: /Bản đồ Soạn hàng/ }).click();
    await expect(page.locator('.wfm-pick-selector select')).toBeVisible();

    await page.locator('.wfm-pick-selector select').selectOption('TRIP:701');
    await page.waitForTimeout(250);
    await page.locator('.wfm-pick-selector select').selectOption('ORDER:55');
    await page.waitForTimeout(250);

    expect(pickUrls.some((u) => u.includes('tripId=701'))).toBe(true);
    expect(pickUrls.some((u) => u.includes('salesOrderId=55'))).toBe(true);
  });

  test('TC-WMS-E2E-025: Đánh dấu đã nhặt trên Lộ Trình Nhặt Hàng cập nhật tiến độ 1/2 & nhãn ✓ ĐÃ NHẶT', async () => {
    await installRichFloorMapMocks(page);
    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.getByRole('button', { name: /Bản đồ Soạn hàng/ }).click();
    await expect(page.locator('.wfm-pick-progress')).toHaveText('0/2');
    await page.locator('.wfm-pick-stop').first().click();
    await expect(page.locator('.wfm-pick-progress')).toHaveText('1/2');
    await expect(page.locator('.wfm-pallet-cell.pick-done')).toContainText('✓ ĐÃ NHẶT');

    await page.locator('.wfm-pick-stop').first().click();
    await expect(page.locator('.wfm-pick-progress')).toHaveText('0/2');
  });

  test('TC-WMS-E2E-026: Lọc phân khu bằng 5 nút pill (AVAILABLE / PROMO_POSM / QUARANTINE / STAGING / ALL)', async () => {
    await installRichFloorMapMocks(page);
    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.locator('.wfm-zfilter-pill', { hasText: 'Khu Hàng Bán' }).click();
    await expect(page.locator('.wfm-zone-card')).toHaveCount(1);
    await expect(page.locator('.wfm-zone-card').first()).toContainText('Khu A');

    await page.locator('.wfm-zfilter-pill', { hasText: 'Khu Cách Ly' }).click();
    await expect(page.locator('.wfm-zone-card')).toHaveCount(1);
    await expect(page.locator('.wfm-zone-card').first()).toContainText('Khu Cách Ly');

    await page.locator('.wfm-zfilter-pill', { hasText: 'Tất cả phân khu' }).click();
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4);
  });

  test('TC-WMS-E2E-027: Tìm kiếm nhanh theo SKU, số lô, mã đơn SO, mã pallet & nút xóa X', async () => {
    await installRichFloorMapMocks(page);
    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    const searchInput = page.locator('.wfm-search-wrap input');
    for (const q of ['SKU-NUOC-001', 'LOT-A01', 'SO-2026-0055', 'A-H1-P01']) {
      await searchInput.fill(q);
      await expect(page.locator('.wfm-pallet-cell.highlighted')).toHaveCount(1);
      await expect(page.locator('.wfm-pallet-cell.highlighted')).toContainText('A-H1-P01');
    }

    await page.locator('.wfm-search-clear').click();
    await expect(searchInput).toHaveValue('');
    await expect(page.locator('.wfm-pallet-cell.highlighted')).toHaveCount(0);
  });

  test('TC-WMS-E2E-028: Click ô Pallet có hàng -> Inspector hiện chi tiết lô, link đơn SO, nút thao tác', async () => {
    await installRichFloorMapMocks(page);
    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.locator('.wfm-pallet-cell', { hasText: 'A-H1-P01' }).click();
    await expect(page.locator('.wfm-sidebar')).toContainText('Pallet A-H1-P01');
    await expect(page.locator('.wfm-sidebar')).toContainText('LOT-A01');
    await expect(page.locator('.wfm-alloc-chip[href="/sales/sales-orders/55"]')).toBeVisible();
    await expect(page.locator('.wfm-move-lot-btn')).toBeVisible();
    await expect(page.locator('.wfm-unplace-btn')).toBeVisible();
  });

  test('TC-WMS-E2E-029: Click ô Pallet trống -> Inspector hiện hướng dẫn xếp hàng & sức chứa tối đa', async () => {
    await installRichFloorMapMocks(page);
    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.locator('.wfm-pallet-cell', { hasText: 'A-H1-P02' }).click();
    await expect(page.locator('.wfm-sidebar')).toContainText('Pallet A-H1-P02');
    await expect(page.locator('.wfm-sidebar')).toContainText('Khối pallet đang trống (60 thùng)');
  });

  test('TC-WMS-E2E-030: Cập nhật sức chứa maxCartons trên Inspector (mock PATCH) & biên 0', async () => {
    const patchPayloads: Array<Record<string, unknown>> = [];
    await installRichFloorMapMocks(page);
    await page.route('**/api/inventory/pallet-slots/*', (route) => {
      if (route.request().method() === 'PATCH') {
        patchPayloads.push(route.request().postDataJSON());
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: '101' }) });
      }
      return route.continue();
    });

    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });
    await page.locator('.wfm-pallet-cell', { hasText: 'A-H1-P01' }).click();

    await page.locator('.wfm-cap-editor input').fill('80');
    await page.locator('.wfm-cap-editor button').click();
    await expect(page.getByText('Đã cập nhật sức chứa pallet A-H1-P01 = 80 thùng')).toBeVisible({ timeout: 6_000 });
    expect(patchPayloads[0]).toMatchObject({ maxCartons: 80 });
  });

  test('TC-WMS-E2E-031: Khóa/Mở khóa khối Pallet & đổi quy tắc Pure/Mixed Pallet của Khu (mock PATCH)', async () => {
    let lockPayload: Record<string, unknown> | null = null;
    let zonePayload: Record<string, unknown> | null = null;
    await installRichFloorMapMocks(page);
    await page.route('**/api/inventory/pallet-slots/*', (route) => {
      lockPayload = route.request().postDataJSON();
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await page.route('**/api/inventory/zones/*', (route) => {
      if (route.request().method() === 'PATCH') {
        zonePayload = route.request().postDataJSON();
        return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      }
      return route.continue();
    });

    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.locator('.wfm-pallet-cell', { hasText: 'A-H1-P01' }).click();
    await page.locator('.wfm-lock-btn').click();
    await expect(page.getByText('Đã khóa pallet A-H1-P01')).toBeVisible({ timeout: 6_000 });
    expect(lockPayload).toMatchObject({ isLocked: true });

    await page.locator('.wfm-rule-pill').first().click();
    await expect(page.getByText(/Cho phép xếp Mixed Pallet/)).toBeVisible({ timeout: 6_000 });
    expect(zonePayload).toMatchObject({ allowMixedSku: true });
  });

  test('TC-WMS-E2E-032: Rút lô hàng về Dock — Confirm Dialog nhánh Hủy (0 API) vs Rút khỏi pallet (mock POST)', async () => {
    let unplaceCount = 0;
    await installRichFloorMapMocks(page);
    await page.route('**/api/inventory/floor-map/unplace-lot', (route) => {
      unplaceCount++;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Đã rút lô LOT-A01 khỏi pallet A-H1-P01' }),
      });
    });

    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });
    await page.locator('.wfm-pallet-cell', { hasText: 'A-H1-P01' }).click();

    // Cancel branch
    await page.locator('.wfm-unplace-btn').click();
    await page.getByRole('button', { name: 'Hủy', exact: true }).click();
    await page.waitForTimeout(250);
    expect(unplaceCount).toBe(0);

    // Confirm branch
    await page.locator('.wfm-unplace-btn').click();
    await page.getByRole('button', { name: 'Rút khỏi pallet' }).click();
    await expect(page.getByText('Đã rút lô LOT-A01 khỏi pallet A-H1-P01')).toBeVisible({ timeout: 6_000 });
    expect(unplaceCount).toBe(1);
  });

  test('TC-WMS-E2E-033: Xóa Khu vực — Confirm Dialog nhánh Hủy, nhánh Xóa thành công (200) & lỗi 400 khu còn hàng', async () => {
    let delCount = 0;
    let delStatus = 200;
    await installRichFloorMapMocks(page);
    await page.route('**/api/inventory/zones/*', (route) => {
      if (route.request().method() === 'DELETE') {
        delCount++;
        return route.fulfill({
          status: delStatus,
          contentType: 'application/json',
          body: JSON.stringify(
            delStatus === 200
              ? { message: 'Đã xóa khu vực' }
              : { message: 'Không thể xóa khu vực vì đang có vị trí pallet chứa hàng' },
          ),
        });
      }
      return route.continue();
    });

    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    // Cancel
    await page.locator('.wfm-zone-del-btn').first().click();
    await page.getByRole('button', { name: 'Hủy', exact: true }).click();
    expect(delCount).toBe(0);

    // Confirm 400 error
    delStatus = 400;
    await page.locator('.wfm-zone-del-btn').first().click();
    await page.getByRole('button', { name: 'Xóa khu vực', exact: true }).click();
    await expect(page.getByText(/Không thể xóa khu vực vì đang có vị trí pallet chứa hàng/)).toBeVisible({ timeout: 6_000 });
    expect(delCount).toBe(1);

    // Confirm 200 success
    delStatus = 200;
    await page.locator('.wfm-zone-del-btn').last().click();
    await page.getByRole('button', { name: 'Xóa khu vực', exact: true }).click();
    await expect(page.getByText(/Đã xóa khu vực/)).toBeVisible({ timeout: 6_000 });
    expect(delCount).toBe(2);
  });

  test('TC-WMS-E2E-034: Chế độ Xếp vào từ hàng chờ Dock — hiện banner move & nút Hủy chọn', async () => {
    await installRichFloorMapMocks(page);
    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.locator('.wfm-putaway-btn').first().click();
    await expect(page.locator('.wfm-move-banner')).toBeVisible();
    await expect(page.locator('.wfm-move-banner')).toContainText('LOT-DOCK-01');
    await expect(page.locator('.wfm-pallet-cell.drop-ready').first()).toBeVisible();

    await page.locator('.wfm-cancel-move').click();
    await expect(page.locator('.wfm-move-banner')).toBeHidden();
  });

  test('TC-WMS-E2E-035: Chặn xếp hàng vào khối Pallet đang bị khóa ngay ở client', async () => {
    await installRichFloorMapMocks(page);
    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.locator('.wfm-putaway-btn').first().click();
    await page.locator('.wfm-pallet-cell.locked').first().click();
    await expect(page.getByText('Khối pallet A-H2-P02 đang bị khóa')).toBeVisible({ timeout: 6_000 });
    await expect(page.locator('.wfm-modal')).toBeHidden();
  });

  test('TC-WMS-E2E-036: Chặn di chuyển lô sang chính Pallet nguồn (fromPalletSlotId === toPalletSlotId)', async () => {
    await installRichFloorMapMocks(page);
    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.locator('.wfm-pallet-cell', { hasText: 'A-H1-P01' }).click();
    await page.locator('.wfm-move-lot-btn').click();
    await page.locator('.wfm-pallet-cell', { hasText: 'A-H1-P01' }).click();
    await expect(page.getByText('Khối pallet đích trùng với khối pallet nguồn')).toBeVisible({ timeout: 6_000 });
    await expect(page.locator('.wfm-modal')).toBeHidden();
  });

  test('TC-WMS-E2E-037: Modal Xếp/Tách SL lên Pallet — điền sẵn SL gợi ý, submit (mock POST) + Double-Click Guard', async () => {
    let placeCalls = 0;
    await installRichFloorMapMocks(page);
    await page.route('**/api/inventory/floor-map/place-lot', async (route) => {
      placeCalls++;
      await new Promise((r) => setTimeout(r, 500));
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Đã xếp 10 Thùng (lô LOT-DOCK-01) vào pallet A-H1-P02' }),
      });
    });

    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.locator('.wfm-putaway-btn').first().click();
    await page.locator('.wfm-pallet-cell', { hasText: 'A-H1-P02' }).click();

    const modal = page.locator('.wfm-modal');
    await expect(modal).toBeVisible();
    await expect(modal.locator('input[type="number"]').first()).toHaveValue('10');

    const submitBtn = modal.locator('button[type="submit"]');
    await submitBtn.click();
    await expect(submitBtn).toBeDisabled();
    await submitBtn.click({ force: true }).catch(() => {});
    await expect(page.getByText('Đã xếp 10 Thùng (lô LOT-DOCK-01) vào pallet A-H1-P02')).toBeVisible({ timeout: 8_000 });
    expect(placeCalls).toBe(1);
  });

  test('TC-WMS-E2E-038: Xử lý lỗi nghiệp vụ từ backend (Pure Pallet / sai ZonePurpose) trong Move Modal', async () => {
    await installRichFloorMapMocks(page);
    await page.route('**/api/inventory/floor-map/place-lot', (route) =>
      route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'Khu "Khu A" áp dụng chuẩn Pure Pallet (1 Pallet = 1 SKU × 1 Lô). Hãy chọn pallet trống.',
        }),
      }),
    );

    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.locator('.wfm-putaway-btn').first().click();
    await page.locator('.wfm-pallet-cell', { hasText: 'A-H1-P01' }).click();
    await page.locator('.wfm-modal button[type="submit"]').click();

    await expect(page.getByText(/áp dụng chuẩn Pure Pallet/)).toBeVisible({ timeout: 6_000 });
    await expect(page.locator('.wfm-modal')).toBeVisible();
  });

  test('TC-WMS-E2E-039: Nút Xếp tự động (toàn bộ Dock & 1 lô đơn lẻ) gọi đúng POST auto-putaway', async () => {
    const bodies: Array<Record<string, unknown>> = [];
    await installRichFloorMapMocks(page);
    await page.route('**/api/inventory/warehouses/*/floor-map/auto-putaway', (route) => {
      bodies.push(route.request().postDataJSON());
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Đã tự động xếp hàng thành công' }),
      });
    });

    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.locator('.wfm-auto-all-btn').click();
    await expect(page.getByText('Đã tự động xếp hàng thành công').first()).toBeVisible({ timeout: 6_000 });
    await page.locator('.wfm-auto-one-btn').first().click();
    await page.waitForTimeout(300);

    expect(bodies[0]).toEqual({});
    expect(bodies[1]).toEqual({ lotId: '9010' });
  });

  test('TC-WMS-E2E-040: Modal Thêm Khu Vực — đổi Mục đích khu tự toggle Mixed Pallet & live preview số pallet', async () => {
    await installRichFloorMapMocks(page);
    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.getByRole('button', { name: 'Thêm Khu Vực' }).click();
    const modal = page.locator('.wfm-modal');
    await expect(modal).toBeVisible();

    const mixedChk = modal.locator('input[type="checkbox"]');
    await expect(mixedChk).not.toBeChecked();

    await modal.locator('select').selectOption('QUARANTINE');
    await expect(mixedChk).toBeChecked();

    await modal.locator('input[placeholder="C"]').fill('z1');
    await expect(modal.locator('input[placeholder="C"]')).toHaveValue('Z1');

    const numInputs = modal.locator('input[type="number"]');
    await numInputs.nth(0).fill('3');
    await numInputs.nth(1).fill('4');
    await expect(modal.locator('.wfm-preview-note')).toContainText('12');
    await expect(modal.locator('.wfm-preview-note')).toContainText('Z1-H1-P01');
    await expect(modal.locator('.wfm-preview-note')).toContainText('Z1-H3-P04');
  });

  test('TC-WMS-E2E-041: Modal Thêm Khu Vực — validate khoảng trắng, XSS trong tên khu & đóng bằng phím Esc', async () => {
    await installRichFloorMapMocks(page);
    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.getByRole('button', { name: 'Thêm Khu Vực' }).click();
    const modal = page.locator('.wfm-modal');
    await modal.locator('input[placeholder="C"]').fill('   ');
    await modal.locator('input[placeholder*="Khu C"]').fill('   ');
    await modal.locator('button[type="submit"]').click();
    await expect(page.getByText('Vui lòng nhập Mã khu và Tên khu vực')).toBeVisible({ timeout: 5_000 });

    await modal.locator('input[placeholder*="Khu C"]').fill(XSS_PAYLOAD);
    await page.keyboard.press('Escape');
    await expect(modal, 'Nhấn Esc phải đóng Modal Thêm Khu Vực').toBeHidden({ timeout: 2_500 });
  });

  test('TC-WMS-E2E-042: Modal Thêm Khu Vực Stale State sau khi Hủy & F5 giữ nguyên ?warehouseId= trên URL', async () => {
    await installRichFloorMapMocks(page);
    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });

    await page.getByRole('button', { name: 'Thêm Khu Vực' }).click();
    await page.locator('.wfm-modal input[placeholder="C"]').fill('Z9');
    await page.locator('.wfm-modal-foot button', { hasText: 'Hủy' }).click();

    await page.getByRole('button', { name: 'Thêm Khu Vực' }).click();
    await expect(
      page.locator('.wfm-modal input[placeholder="C"]'),
      'Mở lại Modal Thêm Khu Vực sau khi Hủy phải reset trống mã khu cũ',
    ).toHaveValue('');
    await page.locator('.wfm-modal-foot button', { hasText: 'Hủy' }).click();

    await page.reload({ waitUntil: 'domcontentloaded' });
    expect(page.url()).toContain('warehouseId=1');
  });

  test('TC-WMS-E2E-137: Đổi kho trên dropdown .wfm-wh-select cập nhật URL, xóa selectedSlot & gọi lại floor-map', async () => {
    const fetchedWhs: string[] = [];
    await installRichFloorMapMocks(page);
    await page.unroute('**/api/inventory/warehouses/*/floor-map');
    await page.route('**/api/inventory/warehouses/*/floor-map', (route) => {
      fetchedWhs.push(route.request().url());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_FLOOR_MAP_RICH) });
    });

    await page.goto('/inventory/floor-map?warehouseId=1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wfm-zone-card')).toHaveCount(4, { timeout: 15_000 });
    await page.locator('.wfm-pallet-cell', { hasText: 'A-H1-P01' }).click();
    await expect(page.locator('.wfm-sidebar')).toContainText('Pallet A-H1-P01');

    await page.locator('.wfm-wh-select').selectOption('102');
    await expect(page).toHaveURL(/warehouseId=102/);
    await expect(page.locator('.wfm-sidebar')).toContainText('Chọn 1 khối Pallet trên sơ đồ');
    expect(fetchedWhs.some((u) => u.includes('/warehouses/102/floor-map'))).toBe(true);
  });
});

