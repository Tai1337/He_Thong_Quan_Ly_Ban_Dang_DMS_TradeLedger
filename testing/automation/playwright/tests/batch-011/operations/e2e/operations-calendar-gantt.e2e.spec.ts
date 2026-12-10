import { test, expect, type Page } from '@playwright/test';
import { uiLogin, uiClearSession, saveEvidenceScreenshot, XSS_PAYLOAD } from '../helpers/ops-env';
import { installOperationsMocks } from '../helpers/ops-mocks';

// =========================================================================
// GROUP A: LỊCH PHÂN LUỒNG BÁN HÀNG (/operations/calendar) — TC-OPS-E2E-001..014
// =========================================================================
test.describe('BATCH-011 E2E — Lịch Phân Luồng Bán Hàng (/operations/calendar)', () => {
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    page = await context.newPage();
    await uiLogin(page, 'accountant');
    await installOperationsMocks(page);
    await page.goto('/operations/calendar', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1.calendar-title')).toContainText('Phân Luồng Bán Hàng', { timeout: 20_000 });
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  test('TC-OPS-E2E-001: Default State — Hiển thị tiêu đề, cột lọc trái, lưới 7 ngày Thứ 2..Chủ nhật và thẻ tuyến NVBH', async () => {
    await expect(page.locator('aside.calendar-left-filters')).toBeVisible();
    await expect(page.locator('.day-header-cell')).toHaveCount(7);
    await expect(page.locator('.cal-route-pill').first()).toBeVisible();
    await expect(page.locator('.cal-route-pill', { hasText: 'Tuyến Quận 1 - Thứ 2' })).toBeVisible();
    await saveEvidenceScreenshot(page, 'b11-calendar-default.png');
  });

  test('TC-OPS-E2E-002: Chuyển chế độ xem Lịch tuần <-> Theo nhân sự (SalesMatrixView) hiển thị ma trận NVBH x 7 ngày', async () => {
    await page.locator('.calendar-mode-btn', { hasText: 'Theo nhân sự' }).click();
    await expect(page.locator('table.cal-matrix-table')).toBeVisible();
    await expect(page.locator('table.cal-matrix-table tbody tr')).toHaveCount(2);
    await page.locator('.calendar-mode-btn', { hasText: 'Lịch tuần' }).click();
    await expect(page.locator('.cal-week-grid')).toBeVisible();
  });

  test('TC-OPS-E2E-003: Lọc theo Nhân viên bán hàng gửi đúng query salesRepId & chỉ hiện tuyến của NVBH đó', async () => {
    const repSelect = page.locator('aside.calendar-left-filters select.filter-block-select').nth(0);
    await repSelect.selectOption('10');
    await expect(page.locator('.cal-route-pill', { hasText: 'Tuyến Quận 1 - Thứ 2' })).toBeVisible();
    await expect(page.locator('.cal-route-pill', { hasText: 'Tuyến Quận 3 - Thứ 4' })).toHaveCount(0);
    await repSelect.selectOption('');
    await expect(page.locator('.cal-route-pill', { hasText: 'Tuyến Quận 3 - Thứ 4' })).toBeVisible();
  });

  test('TC-OPS-E2E-004: Điều hướng Tuần trước / Tuần sau / Hôm nay cập nhật nhãn tuần chính xác', async () => {
    const periodEl = page.locator('.calendar-current-period');
    const initialText = (await periodEl.textContent())?.trim();
    await page.locator('.calendar-nav-arrow-btn').nth(1).click();
    await expect(periodEl).not.toHaveText(initialText || '');
    await page.locator('.calendar-today-btn').click();
    await expect(periodEl).toHaveText(initialText || '');
    await page.locator('.calendar-nav-arrow-btn').nth(0).click();
    await expect(periodEl).not.toHaveText(initialText || '');
    await page.locator('.calendar-today-btn').click();
  });

  test('TC-OPS-E2E-005: Nút Làm mới gọi lại API /sales-routes/weekly thành công', async () => {
    let calls = 0;
    await page.unroute('**/api/sales-routes/weekly**');
    await installOperationsMocks(page, { onWeeklyQuery: () => { calls++; } });
    await page.locator('button.calendar-icon-btn[title="Làm mới"]').click();
    await expect.poll(() => calls).toBeGreaterThanOrEqual(1);
  });

  test('TC-OPS-E2E-006: Click thẻ tuyến mở DetailPanel hiển thị đúng thứ tự điểm ghé cửa hàng & nút đóng', async () => {
    await page.locator('.cal-route-pill', { hasText: 'Tuyến Quận 1 - Thứ 2' }).click();
    await expect(page.locator('.cal-detail-panel')).toBeVisible();
    await expect(page.locator('.cal-stop-list li')).toHaveCount(2);
    await expect(page.locator('.cal-stop-list')).toContainText('Tạp hóa Minh Anh');
    await expect(page.locator('.cal-stop-list')).toContainText('Siêu thị Mini Lan Chi');
  });

  test('TC-OPS-E2E-007: Confirm Dialog Xóa tuyến — Nhánh Hủy bỏ đóng popup, 0 DELETE, giữ nguyên panel', async () => {
    let deleteCount = 0;
    await page.unroute(/\/api\/sales-routes\/[^/?]+(\?.*)?$/);
    await installOperationsMocks(page, { onDeleteRoute: () => { deleteCount++; } });

    await page.locator('button.cal-delete-btn').click();
    await expect(page.locator('.global-confirm-footer')).toBeVisible();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    await expect(page.locator('.global-confirm-footer')).toHaveCount(0);
    expect(deleteCount).toBe(0);
    await expect(page.locator('.cal-detail-panel')).toBeVisible();
  });

  test('TC-OPS-E2E-008: Confirm Dialog Xóa tuyến — Nhánh Xác nhận gọi DELETE /sales-routes/301 (mock) & hiện toast', async () => {
    let deletedUrl = '';
    await page.unroute(/\/api\/sales-routes\/[^/?]+(\?.*)?$/);
    await installOperationsMocks(page, { onDeleteRoute: (u) => { deletedUrl = u; } });

    await page.locator('button.cal-delete-btn').click();
    await expect(page.locator('.global-confirm-footer')).toBeVisible();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Xóa tuyến', exact: true }).click();
    await expect.poll(() => deletedUrl).toContain('/api/sales-routes/301');
    await expect(page.locator('.cal-detail-panel')).toHaveCount(0);
  });

  test('TC-OPS-E2E-009: Form Thêm tuyến bán hàng — Decision Table validate thiếu tên tuyến, chỉ khoảng trắng, thiếu NVBH (0 POST)', async () => {
    let postCount = 0;
    await page.unroute(/\/api\/sales-routes(\?.*)?$/);
    await installOperationsMocks(page, { onPostRoute: () => { postCount++; } });

    await page.locator('button.filter-block-add-btn', { hasText: 'Thêm tuyến bán hàng' }).click();
    await expect(page.locator('form.cal-form-panel')).toBeVisible();

    // Case 1: Empty name & empty salesRep
    await page.locator('button.cal-save-btn').click();
    await expect(page.locator('.cal-form-error')).toContainText('Cần nhập tên tuyến và chọn nhân viên bán hàng');

    // Case 2: Whitespace name + valid salesRep
    await page.locator('form.cal-form-panel input.cal-form-input').fill('    ');
    await page.locator('form.cal-form-panel select.cal-form-input').first().selectOption('10');
    await page.locator('button.cal-save-btn').click();
    await expect(page.locator('.cal-form-error')).toBeVisible();

    // Case 3: Valid name + empty salesRep
    await page.locator('form.cal-form-panel input.cal-form-input').fill('Tuyến Quận 7');
    await page.locator('form.cal-form-panel select.cal-form-input').first().selectOption('');
    await page.locator('button.cal-save-btn').click();
    await expect(page.locator('.cal-form-error')).toBeVisible();

    expect(postCount).toBe(0);
  });

  test('TC-OPS-E2E-010: Form Thêm tuyến — Thêm/Xóa điểm ghé, Submit hợp lệ (mock POST) & Double-Click Guard', async () => {
    let postCalls = 0;
    let lastPayload: any = null;
    await page.unroute(/\/api\/sales-routes(\?.*)?$/);
    await installOperationsMocks(page, {
      postDelayMs: 350,
      onPostRoute: (body) => { postCalls++; lastPayload = body; },
    });

    await page.locator('form.cal-form-panel input.cal-form-input').fill('  Tuyến Quận 7 - Thứ 6  ');
    await page.locator('form.cal-form-panel select.cal-form-input').first().selectOption('10');
    await page.locator('button.cal-add-stop-btn').click();
    await page.locator('button.cal-add-stop-btn').click();
    await expect(page.locator('.cal-stop-row')).toHaveCount(2);
    await page.locator('button.cal-remove-stop-btn').last().click();
    await expect(page.locator('.cal-stop-row')).toHaveCount(1);

    const saveBtn = page.locator('button.cal-save-btn');
    await saveBtn.click();
    await expect(saveBtn).toBeDisabled();
    await expect(page.locator('form.cal-form-panel')).toHaveCount(0, { timeout: 10_000 });
    expect(postCalls).toBe(1);
    expect(lastPayload?.name).toBe('Tuyến Quận 7 - Thứ 6');
    expect(lastPayload?.stops?.length).toBe(1);
  });

  test('TC-OPS-E2E-011: Sửa tuyến hiện có (__pick list -> form sửa -> mock PUT /sales-routes/301)', async () => {
    let putUrl = '';
    let putBody: any = null;
    await page.unroute(/\/api\/sales-routes\/[^/?]+(\?.*)?$/);
    await installOperationsMocks(page, {
      onPutRoute: (body, url) => { putBody = body; putUrl = url; },
    });

    await page.locator('button.filter-block-add-btn', { hasText: 'Sửa tuyến hiện có' }).click();
    await expect(page.locator('.cal-pick-list .cal-pick-item')).toHaveCount(2);
    await page.locator('.cal-pick-item', { hasText: 'Tuyến Quận 1 - Thứ 2' }).click();

    await expect(page.locator('form.cal-form-panel h3')).toContainText('Sửa tuyến bán hàng');
    await page.locator('form.cal-form-panel input.cal-form-input').fill('Tuyến Q1 Cập Nhật');
    await page.locator('button.cal-save-btn').click();

    await expect.poll(() => putUrl).toContain('/api/sales-routes/301');
    expect(putBody?.name).toBe('Tuyến Q1 Cập Nhật');
    await expect(page.locator('form.cal-form-panel')).toHaveCount(0);
  });

  test('TC-OPS-E2E-012: Chống XSS trên ô Tên tuyến (không thực thi script khi nhập payload)', async () => {
    let xssTriggered = false;
    page.once('dialog', async (d) => { xssTriggered = true; await d.dismiss(); });

    await page.locator('button.filter-block-add-btn', { hasText: 'Thêm tuyến bán hàng' }).click();
    await page.locator('form.cal-form-panel input.cal-form-input').fill(XSS_PAYLOAD);
    expect(xssTriggered).toBe(false);
    await page.locator('button.cal-cancel-btn').click();
  });

  test('TC-OPS-E2E-013: Phím Esc phải đóng được panel Chi tiết/Form tuyến (kiểm tra BUG thiếu phím Esc)', async () => {
    await page.locator('button.filter-block-add-btn', { hasText: 'Thêm tuyến bán hàng' }).click();
    await expect(page.locator('form.cal-form-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    const stillVisible = await page.locator('form.cal-form-panel').isVisible();
    if (stillVisible) {
      await page.locator('button.cal-cancel-btn').click();
    }
    expect(stillVisible, 'BUG: JobCardCalendar thiếu xử lý phím Esc đóng panel').toBe(false);
  });

  test('TC-OPS-E2E-014: Lỗi API 500 trên /sales-routes/weekly hiển thị thông báo lỗi sạch + F5 tải lại ổn định', async () => {
    await page.unroute('**/api/sales-routes/weekly**');
    await installOperationsMocks(page, { forceCalendar500: true });
    await page.locator('button.calendar-icon-btn[title="Làm mới"]').click();
    await expect(page.locator('.cal-empty-state')).toBeVisible();

    await page.unroute('**/api/sales-routes/weekly**');
    await installOperationsMocks(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1.calendar-title')).toContainText('Phân Luồng Bán Hàng', { timeout: 20_000 });
  });
});

// =========================================================================
// GROUP B: BIỂU ĐỒ TIẾN ĐỘ VẬN HÀNH GANTT (/operations/gantt) — TC-OPS-E2E-015..025
// =========================================================================
test.describe('BATCH-011 E2E — Biểu Đồ Tiến Độ Vận Hành Gantt (/operations/gantt)', () => {
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    page = await context.newPage();
    await uiLogin(page, 'accountant');
    await installOperationsMocks(page);
    await page.goto('/operations/gantt', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toContainText('Biểu đồ Tiến độ Vận hành (Gantt)', { timeout: 20_000 });
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  test('TC-OPS-E2E-015: Default State — Hiển thị đủ tiêu đề, 3 nút hành động, 5 thẻ KPI & các thanh tiến độ Gantt', async () => {
    await expect(page.locator('.gantt-head-actions button')).toHaveCount(3);
    await expect(page.locator('.gantt-kpi-card')).toHaveCount(5);
    await expect(page.locator('.gantt-left-row')).toHaveCount(4);
    await expect(page.locator('.gantt-bar-item')).toHaveCount(4);
    await saveEvidenceScreenshot(page, 'b11-gantt-default.png');
  });

  test('TC-OPS-E2E-016: Lọc theo từng thẻ KPI (PO_INBOUND, DELIVERY_OUTBOUND, SALES_UNASSIGNED, INVENTORY_COUNT, ALL)', async () => {
    await page.locator('.gantt-kpi-card', { hasText: 'Nhập hàng NCC (PO)' }).click();
    await expect(page.locator('.gantt-left-row')).toHaveCount(1);
    await expect(page.locator('.gantt-left-row').first()).toContainText('PO-2026-501');

    await page.locator('.gantt-kpi-card', { hasText: 'Chuyến xe giao (D+1)' }).click();
    await expect(page.locator('.gantt-left-row')).toHaveCount(1);
    await expect(page.locator('.gantt-left-row').first()).toContainText('TRIP-2026-601');

    await page.locator('.gantt-kpi-card', { hasText: 'Đơn chờ xếp chuyến' }).click();
    await expect(page.locator('.gantt-left-row')).toHaveCount(1);

    await page.locator('.gantt-kpi-card', { hasText: 'Kiểm kê đầu tháng' }).click();
    await expect(page.locator('.gantt-left-row')).toHaveCount(1);

    await page.locator('.gantt-kpi-card', { hasText: 'Tổng hạng mục tháng' }).click();
    await expect(page.locator('.gantt-left-row')).toHaveCount(4);
  });

  test('TC-OPS-E2E-017: Điều hướng Tháng trước / Tháng sau / Tháng hiện tại cập nhật input month và tải lại API', async () => {
    const monthInput = page.locator('input.gantt-month-input');
    const curVal = await monthInput.inputValue();
    await page.locator('button.gantt-nav-btn[title="Tháng trước"]').click();
    await expect(monthInput).not.toHaveValue(curVal);
    await page.locator('button.gantt-today-btn').click();
    await expect(monthInput).toHaveValue(curVal);
    await page.locator('button.gantt-nav-btn[title="Tháng sau"]').click();
    await expect(monthInput).not.toHaveValue(curVal);
    await page.locator('button.gantt-today-btn').click();
  });

  test('TC-OPS-E2E-018: Tìm kiếm theo mã chứng từ, tên đại lý (Tạp hóa Minh Anh) và nút Xóa tìm kiếm', async () => {
    const searchInput = page.locator('input.gantt-search-input');
    await searchInput.fill('Minh Anh');
    await expect(page.locator('.gantt-left-row')).toHaveCount(1);
    await expect(page.locator('.gantt-left-row').first()).toContainText('SO-WAIT-10');

    await page.locator('button.gantt-clear-search').click();
    await expect(searchInput).toHaveValue('');
    await expect(page.locator('.gantt-left-row')).toHaveCount(4);
  });

  test('TC-OPS-E2E-019: Chống XSS trên ô tìm kiếm Gantt (không thực thi script, hiện trạng thái rỗng an toàn)', async () => {
    let xssTriggered = false;
    page.once('dialog', async (d) => { xssTriggered = true; await d.dismiss(); });

    const searchInput = page.locator('input.gantt-search-input');
    await searchInput.fill(XSS_PAYLOAD);
    await expect(page.locator('.gantt-left-empty')).toContainText('Không có lịch trình phù hợp');
    expect(xssTriggered).toBe(false);
    await page.locator('button.gantt-clear-search').click();
  });

  test('TC-OPS-E2E-020: Click thanh Gantt mở Modal chi tiết chứng từ, hiển thị nhóm đơn SO & nút Đóng hoạt động', async () => {
    await page.locator('.gantt-left-row', { hasText: 'SO-WAIT-10' }).click();
    await expect(page.locator('.gantt-detail-modal')).toBeVisible();
    await expect(page.locator('.gantt-grouped-so-row')).toHaveCount(2);
    await page.locator('.gantt-detail-foot button', { hasText: 'Đóng' }).click();
    await expect(page.locator('.gantt-detail-modal')).toHaveCount(0);
  });

  test('TC-OPS-E2E-021: Phím Esc phải đóng được Gantt Detail Modal (kiểm tra BUG thiếu phím Esc)', async () => {
    await page.locator('.gantt-left-row', { hasText: 'PO-2026-501' }).click();
    await expect(page.locator('.gantt-detail-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    const stillVisible = await page.locator('.gantt-detail-modal').isVisible();
    if (stillVisible) {
      await page.locator('.gantt-close-btn').click();
    }
    expect(stillVisible, 'BUG: TaskGantt Detail Modal thiếu xử lý phím Esc').toBe(false);
  });

  test('TC-OPS-E2E-022: HIGH BUG — Tạo nhanh phiếu kiểm kê đầu tháng trên Gantt không được crash TypeError "notify is not a function"', async () => {
    const pageErrors: string[] = [];
    const onPageErr = (err: Error) => pageErrors.push(String(err.message || err));
    page.on('pageerror', onPageErr);

    let capturedUrl = '';
    await page.unroute('**/api/inventory/counts**');
    await installOperationsMocks(page, { onCreateCount: (_b, u) => { capturedUrl = u; } });

    await page.locator('.gantt-left-row', { hasText: 'KK-AUTO-01' }).click();
    await expect(page.locator('.gantt-detail-modal')).toBeVisible();
    await page.locator('.gantt-detail-foot button', { hasText: 'Khởi tạo phiếu kiểm kê đầu tháng' }).click();
    await expect.poll(() => capturedUrl).toContain('/api/inventory/counts');
    await page.waitForTimeout(400);
    page.off('pageerror', onPageErr);

    if (await page.locator('.gantt-detail-modal').isVisible()) {
      await page.locator('.gantt-close-btn').click();
    }
    expect(
      pageErrors.some((e) => /notify is not a function/i.test(e)),
      `BUG HIGH TaskGantt.jsx:193 — Runtime crash: ${pageErrors.join('; ')}`,
    ).toBe(false);
  });

  test('TC-OPS-E2E-023: Dropdown loại kế hoạch đồng bộ với thẻ KPI đang active', async () => {
    await page.locator('.gantt-search-filters select.dms-select').selectOption('PO_INBOUND');
    await expect(page.locator('.gantt-kpi-card', { hasText: 'Nhập hàng NCC (PO)' })).toHaveClass(/is-active/);
    await page.locator('.gantt-search-filters select.dms-select').selectOption('ALL');
  });

  test('TC-OPS-E2E-024: Lỗi API 500 trên /reports/operations-gantt hiển thị banner lỗi rõ ràng', async () => {
    await page.unroute('**/api/reports/operations-gantt**');
    await installOperationsMocks(page, { forceGantt500: true });
    await page.locator('.gantt-head-actions button', { hasText: 'Làm mới' }).click();
    await expect(page.locator('.gantt-error-banner')).toBeVisible();

    await page.unroute('**/api/reports/operations-gantt**');
    await installOperationsMocks(page);
    await page.locator('.gantt-head-actions button', { hasText: 'Làm mới' }).click();
    await expect(page.locator('.gantt-error-banner')).toHaveCount(0);
  });

  test('TC-OPS-E2E-025: F5 Refresh & Responsive 1280px không vỡ layout toàn trang', async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toContainText('Biểu đồ Tiến độ Vận hành (Gantt)', { timeout: 20_000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 10);
    expect(overflow).toBe(false);
  });
});

// =========================================================================
// GROUP C: RBAC MATRIX & MULTI-NPP ISOLATION — TC-OPS-E2E-026..032
// =========================================================================
test.describe('BATCH-011 E2E — RBAC Matrix & Multi-NPP Isolation', () => {
  test('TC-OPS-E2E-026: ADMIN truy cập thành công cả /operations/calendar và /operations/gantt', async ({ page }) => {
    await uiLogin(page, 'admin');
    await installOperationsMocks(page);
    await page.goto('/operations/calendar', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1.calendar-title')).toContainText('Phân Luồng Bán Hàng', { timeout: 20_000 });
    await page.goto('/operations/gantt', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toContainText('Biểu đồ Tiến độ Vận hành (Gantt)', { timeout: 20_000 });
  });

  test('TC-OPS-E2E-027: RBAC UI LEAK — SALES vào /operations/calendar không được thấy nút Thêm/Sửa tuyến bán hàng', async ({ page }) => {
    await uiLogin(page, 'sales');
    await installOperationsMocks(page);
    await page.goto('/operations/calendar', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1.calendar-title')).toContainText('Phân Luồng Bán Hàng', { timeout: 20_000 });
    const addBtnVisible = await page.locator('button.filter-block-add-btn', { hasText: 'Thêm tuyến bán hàng' }).isVisible();
    expect(addBtnVisible, 'BUG RBAC UI LEAK: SALES thấy nút Thêm tuyến bán hàng trên JobCardCalendar').toBe(false);
  });

  test('TC-OPS-E2E-028: RBAC UI LEAK — SALES vào /operations/gantt không được thấy nút Đặt hàng PO & Điều phối chuyến xe', async ({ page }) => {
    await uiLogin(page, 'sales');
    await installOperationsMocks(page);
    await page.goto('/operations/gantt', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toContainText('Biểu đồ Tiến độ Vận hành (Gantt)', { timeout: 20_000 });
    const poBtnVisible = await page.locator('.gantt-head-actions button', { hasText: 'Đặt hàng PO' }).isVisible();
    const tripBtnVisible = await page.locator('.gantt-head-actions button', { hasText: 'Điều phối chuyến xe' }).isVisible();
    expect(poBtnVisible || tripBtnVisible, 'BUG RBAC UI LEAK: SALES thấy nút Đặt hàng PO / Điều phối chuyến xe trên Gantt').toBe(false);
  });

  test('TC-OPS-E2E-029: WAREHOUSE_KEEPER bị chặn khỏi /operations/calendar và /operations/gantt', async ({ page }) => {
    await uiLogin(page, 'warehouse');
    await page.goto('/operations/calendar', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1.calendar-title')).toHaveCount(0);
    await page.goto('/operations/gantt', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1', { hasText: 'Biểu đồ Tiến độ Vận hành (Gantt)' })).toHaveCount(0);
  });

  test('TC-OPS-E2E-030: DRIVER bị chặn khỏi /operations/calendar và /operations/gantt', async ({ page }) => {
    await uiLogin(page, 'driver');
    await page.goto('/operations/calendar', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1.calendar-title')).toHaveCount(0);
    await page.goto('/operations/gantt', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1', { hasText: 'Biểu đồ Tiến độ Vận hành (Gantt)' })).toHaveCount(0);
  });

  test('TC-OPS-E2E-031: Multi-NPP Isolation — kt_kf1292 (NPP 2) tải Gantt & tạo nhanh kiểm kê phải truyền distributorId=2 (phát hiện BUG hardcode =1)', async ({ page }) => {
    await uiLogin(page, 'accountantDist2');
    let ganttUrl = '';
    let countUrl = '';
    await installOperationsMocks(page, {
      onGanttQuery: (u) => { ganttUrl = u; },
      onCreateCount: (_b, u) => { countUrl = u; },
    });
    await page.goto('/operations/gantt', { waitUntil: 'domcontentloaded' });
    await expect.poll(() => ganttUrl).toContain('distributorId=2');

    // Suppress pageerror from TaskGantt notify bug so we isolate distributorId=1 bug assertion
    page.on('pageerror', () => {});
    await page.locator('.gantt-left-row', { hasText: 'KK-AUTO-01' }).click();
    await page.locator('.gantt-detail-foot button', { hasText: 'Khởi tạo phiếu kiểm kê đầu tháng' }).click();
    await expect.poll(() => countUrl).toContain('/api/inventory/counts');
    expect(countUrl, 'BUG HIGH: TaskGantt.jsx:191 hardcode distributorId=1 khi NPP 2 tạo phiếu kiểm kê').toContain('distributorId=2');
  });

  test('TC-OPS-E2E-032: Chưa đăng nhập truy cập /operations/calendar & /operations/gantt bị chuyển hướng /login', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await uiClearSession(page);
    await page.goto('/operations/calendar', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/operations/gantt', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/login/);
  });
});

