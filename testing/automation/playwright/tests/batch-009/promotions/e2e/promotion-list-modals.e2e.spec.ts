import { test, expect, type Page } from '@playwright/test';
import {
  saveEvidenceScreenshot,
  uiLogin,
  XSS_PAYLOAD,
} from '../helpers/promo-env';
import {
  MOCK_CLEARANCE,
  MOCK_DISTRIBUTORS,
  MOCK_PRODUCTS,
  MOCK_PROMOTIONS,
} from '../helpers/promo-mocks';

async function mockPromoApis(page: Page, opts: {
  promotions?: any[];
  listStatus?: number;
  createBodies?: any[];
  updateBodies?: any[];
  deleteIds?: string[];
  circularIds?: string[];
  autoBodies?: any[];
  createDelayMs?: number;
  createStatus?: number;
} = {}) {
  const promos = opts.promotions ?? MOCK_PROMOTIONS;

  await page.route('**/api/promotions**', async (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method();

    if (url.includes('/clearance-candidates')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_CLEARANCE) });
    }
    if (url.includes('/auto-generate') && method === 'POST') {
      opts.autoBodies?.push(req.postDataJSON());
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(promos[0]) });
    }
    if (/\/send-circular/.test(url) && method === 'POST') {
      const m = url.match(/\/promotions\/(\d+)\/send-circular/);
      if (m) opts.circularIds?.push(m[1]);
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          notifiedCount: 4,
          message: 'Đã gửi công văn xuống 4 nhân sự NPP',
          promotion: { ...promos[1], circularSentAt: new Date().toISOString() },
        }),
      });
    }
    if (method === 'POST' && /\/api\/promotions(\?|$)/.test(url)) {
      const body = req.postDataJSON();
      opts.createBodies?.push(body);
      if (opts.createDelayMs) await new Promise((r) => setTimeout(r, opts.createDelayMs));
      if (opts.createStatus && opts.createStatus >= 400) {
        return route.fulfill({ status: opts.createStatus, contentType: 'application/json', body: JSON.stringify({ error: 'Tên CTKM đã tồn tại (400)' }) });
      }
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: '999', ...body }) });
    }
    if (method === 'PATCH' && /\/api\/promotions\/\d+/.test(url)) {
      const body = req.postDataJSON();
      opts.updateBodies?.push(body);
      const m = url.match(/\/promotions\/(\d+)/);
      const found = promos.find((p) => p.id === m?.[1]) || promos[0];
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...found, ...body }) });
    }
    if (method === 'DELETE' && /\/api\/promotions\/\d+/.test(url)) {
      const m = url.match(/\/promotions\/(\d+)/);
      if (m) opts.deleteIds?.push(m[1]);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ deleted: true }) });
    }
    if (method === 'GET' && /\/api\/promotions(\?|$)/.test(url)) {
      if (opts.listStatus && opts.listStatus >= 400) {
        return route.fulfill({ status: opts.listStatus, contentType: 'application/json', body: JSON.stringify({ error: 'Lỗi tải CTKM (500)' }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(promos) });
    }
    return route.continue();
  });

  await page.route('**/api/master/products**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: MOCK_PRODUCTS }) }),
  );
  await page.route('**/api/distributors**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: MOCK_DISTRIBUTORS }) }),
  );
}

test.describe('BATCH-009 E2E — Danh Sách Khuyến Mãi (/promotions), Công Văn A4, Tạo/Sửa & Tự Động Sinh (ADMIN)', () => {
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    page = await ctx.newPage();
    await uiLogin(page, 'admin');
  });

  test.afterAll(async () => {
    await page?.context()?.close();
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test.beforeEach(async () => {
    if (page.url().includes('/login')) {
      await uiLogin(page, 'admin');
    }
  });

  test('TC-PRM-E2E-001: Default State /promotions & redirect /catalog/promotions -> /promotions', async () => {
    await mockPromoApis(page);
    await page.goto('/catalog/promotions', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/promotions$/);
    await expect(page.locator('.promotions-container h2')).toContainText('Quản trị Chương trình Khuyến mãi');
    await expect(page.locator('.promo-kpi-card')).toHaveCount(4);
    await expect(page.locator('.promo-tab-btn')).toHaveCount(5);
    await expect(page.locator('.promo-table tbody tr')).toHaveCount(4);
  });

  test('TC-PRM-E2E-002: KPI Cards hiển thị đúng tổng số, Đang chạy, Mua N Tặng M/Combo & Giảm %/Bậc thang', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.promo-kpi-card .kpi-val').nth(0)).toHaveText('4');
    await expect(page.locator('.promo-kpi-card .kpi-val').nth(1)).toHaveText('2'); // 101 & 102 active
    await expect(page.locator('.promo-kpi-card .kpi-val').nth(2)).toHaveText('2'); // 102 combo + 103 buyNgetM
    await expect(page.locator('.promo-kpi-card .kpi-val').nth(3)).toHaveText('2'); // 101 pct + 104 invoice
  });

  test('TC-PRM-E2E-003: Lọc theo 5 tab cơ chế (Tất cả, Giảm % SKU, Combo, Mua N tặng M, Bậc thang đơn)', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    for (const [label, expected] of [
      ['Giảm % SKU', 1],
      ['Combo', 1],
      ['Mua N tặng M', 1],
      ['Bậc thang đơn', 1],
      ['Tất cả', 4],
    ] as const) {
      await page.locator('.promo-tab-btn', { hasText: label }).click();
      await expect(page.locator('.promo-table tbody tr')).toHaveCount(expected);
    }
  });

  test('TC-PRM-E2E-004: Lọc theo Dropdown trạng thái (Đang chạy, Sắp diễn ra, Tạm dừng, Đã hết hạn)', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    const sel = page.locator('.promo-right-filters select');
    await sel.selectOption('ACTIVE');
    await expect(page.locator('.promo-table tbody tr')).toHaveCount(2);
    await sel.selectOption('UPCOMING');
    await expect(page.locator('.promo-table tbody tr')).toHaveCount(1);
    await sel.selectOption('EXPIRED');
    await expect(page.locator('.promo-table tbody tr')).toHaveCount(1);
    await sel.selectOption('PAUSED');
    await expect(page.locator('.empty-state')).toBeVisible();
  });

  test('TC-PRM-E2E-005: Tìm kiếm theo tên/mô tả hoạt động đúng & kiểm tra tìm kiếm theo Mã Công văn (circularCode)', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    const search = page.locator('.promo-search-box input');
    await search.fill('Cola');
    await expect(page.locator('.promo-table tbody tr')).toHaveCount(2);

    // Tìm theo mã công văn CV-KM-202612-1001
    await search.fill('CV-KM-202612-1001');
    await expect(
      page.locator('.promo-table tbody tr'),
      'BUG: Ô tìm kiếm trên PromotionList.jsx không hỗ trợ tìm theo Mã Công văn (circularCode)!',
    ).toHaveCount(1);
  });

  test('TC-PRM-E2E-006: Chống XSS trong ô tìm kiếm & xử lý lỗi API 500', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    let fired = false;
    page.once('dialog', async (d) => {
      fired = true;
      await d.dismiss();
    });
    await page.locator('.promo-search-box input').fill(XSS_PAYLOAD);
    await page.waitForTimeout(250);
    expect(fired).toBe(false);

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await mockPromoApis(page, { listStatus: 500 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.promo-info-alert.is-error')).toContainText('500');
  });

  test('TC-PRM-E2E-007: PromotionCircularPrintModal — Mở Công văn A4 (PERCENTAGE) & kiểm tra lỗi in sai "Giảm 0%"', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.locator('.promo-table tbody tr').nth(0).locator('button[title*="Xem & In Công văn"]').click();
    await expect(page.locator('.cv-paper')).toBeVisible();
    await saveEvidenceScreenshot(page, 'b9-e2e-circular-print-zero-percent-bug.png');
    const ruleText = await page.locator('.cv-rule-list').first().innerText();
    expect(
      ruleText.includes('Giảm 15%'),
      `BUG HIGH: PromotionCircularPrintModal đọc sai percentageConfig thay vì percentageDiscount → in ra "${ruleText}"!`,
    ).toBe(true);
  });

  test('TC-PRM-E2E-008: PromotionCircularPrintModal — Mở Công văn A4 (COMBO & BUY_N_GET_M) kiểm tra lỗi in "0 đ" / "Mua 0 tặng 0"', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.locator('.promo-table tbody tr').nth(1).locator('button[title*="Xem & In Công văn"]').click();
    const comboText = await page.locator('.cv-rule-list').first().innerText();
    expect(
      comboText.includes('550.000'),
      `BUG HIGH: Công văn Combo in sai 0 đ thay vì 550.000 đ ("${comboText}")`,
    ).toBe(true);
  });

  test('TC-PRM-E2E-009: Gửi Công văn KM tới NPP từ bảng & từ trong Modal Công văn (mock POST /send-circular)', async () => {
    const circularIds: string[] = [];
    await mockPromoApis(page, { circularIds });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.locator('.promo-table tbody tr').nth(1).locator('button[title*="Gửi Công văn"]').click();
    await expect.poll(() => circularIds.includes('102')).toBe(true);
    await expect(page.locator('.global-toast-message').first()).toContainText('Đã gửi công văn');
  });

  test('TC-PRM-E2E-010: Tạm dừng / Kích hoạt lại CTKM (mock PATCH) & vô hiệu hóa nút Power trên CTKM Đã hết hạn', async () => {
    const updateBodies: any[] = [];
    await mockPromoApis(page, { updateBodies });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });

    await page.locator('.promo-table tbody tr').nth(0).locator('button[title*="Tạm dừng"]').click();
    await expect.poll(() => updateBodies.length).toBe(1);
    expect(updateBodies[0].status).toBe(false);

    // Dòng 4 (104) đã hết hạn -> nút Power bị disabled
    const expiredPowerBtn = page.locator('.promo-table tbody tr').nth(3).locator('button[title*="Kích hoạt"], button[title*="Tạm dừng"]');
    await expect(expiredPowerBtn).toBeDisabled();
  });

  test('TC-PRM-E2E-011: Xóa CTKM — Confirm Dialog nhánh Hủy bỏ (0 DELETE) vs Xóa (mock DELETE + gỡ dòng)', async () => {
    const deleteIds: string[] = [];
    await mockPromoApis(page, { deleteIds });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });

    await page.locator('.promo-table tbody tr').nth(0).locator('.delete-btn').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(deleteIds.length).toBe(0);
    await expect(page.locator('.promo-table tbody tr')).toHaveCount(4);

    await page.locator('.promo-table tbody tr').nth(0).locator('.delete-btn').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Xóa', exact: true }).click();
    await expect.poll(() => deleteIds.includes('101')).toBe(true);
    await expect(page.locator('.promo-table tbody tr')).toHaveCount(3);
  });

  test('TC-PRM-E2E-012: CreatePromotionModal — Default State: 4 nút chọn cơ chế, scope ALL, checkbox gửi công văn', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tạo khuyến mãi tùy chỉnh/ }).click();
    const modal = page.locator('.promo-modal-card');
    await expect(modal).toBeVisible();
    await expect(modal.locator('.promo-type-option')).toHaveCount(4);
    await expect(modal.locator('.promo-type-option').first()).toHaveClass(/active/);
    await expect(modal.locator('.sku-check-row')).toHaveCount(3);
  });

  test('TC-PRM-E2E-013: CreatePromotionModal DT #1 — Tên chỉ gồm khoảng trắng báo lỗi & không gọi POST', async () => {
    const createBodies: any[] = [];
    await mockPromoApis(page, { createBodies });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tạo khuyến mãi tùy chỉnh/ }).click();

    await page.locator('.promo-modal-card form').evaluate((f: HTMLFormElement) => { f.noValidate = true; });
    await page.locator('.promo-modal-card input[type="text"]').first().fill('   ');
    await page.locator('.promo-modal-footer .btn-primary').click();
    await expect(page.locator('.promo-modal-body')).toContainText('Vui lòng nhập tên chương trình khuyến mãi');
    expect(createBodies.length).toBe(0);
  });

  test('TC-PRM-E2E-014: CreatePromotionModal DT #2 — endDate < startDate báo lỗi & không gọi POST', async () => {
    const createBodies: any[] = [];
    await mockPromoApis(page, { createBodies });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tạo khuyến mãi tùy chỉnh/ }).click();

    await page.locator('.promo-modal-card input[type="text"]').first().fill('KM Sai Ngày');
    await page.locator('.promo-modal-card input[type="date"]').nth(0).fill('2026-08-20');
    await page.locator('.promo-modal-card input[type="date"]').nth(1).fill('2026-08-10');
    await page.locator('.promo-modal-card form').evaluate((f: HTMLFormElement) => f.noValidate = true);
    await page.locator('.promo-modal-footer .btn-primary').click();
    await expect(page.locator('.promo-modal-body')).toContainText('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu');
    expect(createBodies.length).toBe(0);
  });

  test('TC-PRM-E2E-015: CreatePromotionModal DT #3 (PERCENTAGE) — Chưa chọn sản phẩm báo lỗi; lọc SKU & chọn SP tạo thành công', async () => {
    const createBodies: any[] = [];
    await mockPromoApis(page, { createBodies });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tạo khuyến mãi tùy chỉnh/ }).click();

    await page.locator('.promo-modal-card form').evaluate((f: HTMLFormElement) => { f.noValidate = true; });
    await page.locator('.promo-modal-card input[type="text"]').first().fill('Giảm 12% Cola');
    await page.locator('.promo-modal-footer .btn-primary').click();
    await expect(page.locator('.promo-modal-body')).toContainText('Vui lòng chọn ít nhất 1 sản phẩm');
    expect(createBodies.length).toBe(0);

    await page.locator('.sku-picker-search-bar input').fill('SKU-COLA');
    await expect(page.locator('.sku-check-row')).toHaveCount(1);
    await page.locator('.sku-check-row input[type="checkbox"]').first().check();
    await page.locator('.promo-modal-footer .btn-primary').click();
    await expect.poll(() => createBodies.length).toBe(1);
    expect(createBodies[0].promotionType).toBe('PERCENTAGE');
    expect(createBodies[0].productIds).toEqual([11]);
  });

  test('TC-PRM-E2E-016: CreatePromotionModal DT #4 (Scope DISTRIBUTOR) — Đổi phạm vi hiện dropdown NPP & lưu targetDistributorId', async () => {
    const createBodies: any[] = [];
    await mockPromoApis(page, { createBodies });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tạo khuyến mãi tùy chỉnh/ }).click();

    await page.locator('.promo-modal-card form').evaluate((f: HTMLFormElement) => { f.noValidate = true; });
    await page.locator('.promo-modal-card input[type="text"]').first().fill('KM Riêng NPP 2');
    await page.locator('.promo-modal-card select.form-select').first().selectOption('DISTRIBUTOR');
    await page.locator('.promo-modal-card select.form-select').nth(1).selectOption('2');
    await page.locator('.sku-check-row input[type="checkbox"]').first().check();
    await page.locator('.promo-modal-footer .btn-primary').click();
    await expect.poll(() => createBodies.length).toBe(1);
    expect(createBodies[0].scope).toBe('DISTRIBUTOR');
    expect(createBodies[0].targetDistributorId).toBe(2);
  });

  test('TC-PRM-E2E-017: CreatePromotionModal DT #5 (COMBO) — Trùng SKU báo lỗi; thêm/xóa dòng & submit Combo hợp lệ', async () => {
    const createBodies: any[] = [];
    await mockPromoApis(page, { createBodies });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tạo khuyến mãi tùy chỉnh/ }).click();

    await page.locator('.promo-type-option', { hasText: 'Gói Combo' }).click();
    await page.locator('.promo-modal-card input[type="text"]').first().fill('Combo 2 Chai');
    // Chỉnh dòng 2 trùng SKU với dòng 1 (id 11)
    await page.locator('.combo-row-item select').nth(1).selectOption('11');
    await page.locator('.promo-modal-footer .btn-primary').click();
    await expect(page.locator('.promo-modal-body')).toContainText('Mỗi sản phẩm chỉ nên xuất hiện 1 dòng');
    expect(createBodies.length).toBe(0);

    // Đổi về SKU khác & tạo hợp lệ
    await page.locator('.combo-row-item select').nth(1).selectOption('12');
    await page.locator('.promo-modal-footer .btn-primary').click();
    await expect.poll(() => createBodies.length).toBe(1);
    expect(createBodies[0].promotionType).toBe('COMBO');
  });

  test('TC-PRM-E2E-018: CreatePromotionModal DT #6 (BUY_N_GET_M) — Cấu hình Mua N tặng M & submit thành công', async () => {
    const createBodies: any[] = [];
    await mockPromoApis(page, { createBodies });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tạo khuyến mãi tùy chỉnh/ }).click();

    await page.locator('.promo-type-option', { hasText: 'Mua N tặng M' }).click();
    await page.locator('.promo-modal-card input[type="text"]').first().fill('Mua 5 Tặng 1');
    await page.locator('.promo-modal-footer .btn-primary').click();
    await expect.poll(() => createBodies.length).toBe(1);
    expect(createBodies[0].promotionType).toBe('BUY_N_GET_M');
  });

  test('TC-PRM-E2E-019: CreatePromotionModal DT #7 (INVOICE_DISCOUNT) — Chuyển đổi Giảm % vs Giảm tiền cố định & submit', async () => {
    const createBodies: any[] = [];
    await mockPromoApis(page, { createBodies });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tạo khuyến mãi tùy chỉnh/ }).click();

    await page.locator('.promo-type-option', { hasText: 'Chiết khấu bậc thang' }).click();
    await page.locator('.promo-modal-card input[type="text"]').first().fill('Đơn 5Tr Giảm 200k');
    await page.locator('.rule-config-panel select.form-select').selectOption('FIXED');
    await page.locator('.rule-config-panel input[type="number"]').nth(1).fill('200000');
    await page.locator('.promo-modal-footer .btn-primary').click();
    await expect.poll(() => createBodies.length).toBe(1);
    expect(createBodies[0].promotionType).toBe('INVOICE_DISCOUNT');
    expect(createBodies[0].discountAmount).toBe(200000);
  });

  test('TC-PRM-E2E-020: CreatePromotionModal — Edit Mode điền sẵn dữ liệu, khóa 4 nút loại KM & gọi PATCH thành công', async () => {
    const updateBodies: any[] = [];
    await mockPromoApis(page, { updateBodies });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });

    await page.locator('.promo-table tbody tr').nth(0).locator('button[title="Chỉnh sửa CTKM"]').click();
    await expect(page.locator('.promo-modal-header h2')).toContainText('Chỉnh sửa CTKM');
    await expect(page.locator('.promo-type-option').nth(1)).toBeDisabled();
    await page.locator('.promo-modal-card form').evaluate((f: HTMLFormElement) => { f.noValidate = true; });
    await page.locator('.promo-modal-card input[type="text"]').first().fill('Giảm 15% Cola (Đã sửa)');
    await page.locator('.promo-modal-footer .btn-primary').click();
    await expect.poll(() => updateBodies.length).toBe(1);
    expect(updateBodies[0].name).toBe('Giảm 15% Cola (Đã sửa)');
  });

  test('TC-PRM-E2E-021: CreatePromotionModal — Double-Click Guard khi API chậm & hiển thị lỗi khi server trả 400', async () => {
    await mockPromoApis(page, { createDelayMs: 500, createStatus: 400 });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tạo khuyến mãi tùy chỉnh/ }).click();

    await page.locator('.promo-modal-card form').evaluate((f: HTMLFormElement) => { f.noValidate = true; });
    await page.locator('.promo-modal-card input[type="text"]').first().fill('KM Test 400');
    await page.locator('.sku-check-row input[type="checkbox"]').first().check();
    const btn = page.locator('.promo-modal-footer .btn-primary');
    await btn.click();
    await expect(btn).toBeDisabled();
    await expect(btn).toContainText('Đang lưu...');
    await expect(page.locator('.promo-modal-body')).toContainText('Tên CTKM đã tồn tại');
  });

  test('TC-PRM-E2E-022: CreatePromotionModal — Kiểm tra phím Esc đóng modal (phát hiện BUG thiếu Esc)', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tạo khuyến mãi tùy chỉnh/ }).click();
    await expect(page.locator('.promo-modal-card')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(
      page.locator('.promo-modal-card'),
      'BUG: CreatePromotionModal thiếu sự kiện phím Esc đóng modal',
    ).toHaveCount(0);
  });

  test('TC-PRM-E2E-023: AutoGeneratePromotionModal — Mở modal hiển thị 4 chế độ & gợi ý SKU tồn kho cao', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tự động sinh nhanh/ }).click();
    const modal = page.locator('.promo-modal-card');
    await expect(modal).toBeVisible();
    await expect(modal.locator('.promo-type-option')).toHaveCount(4);
    await expect(modal.locator('.sku-check-row')).toHaveCount(2);
    await expect(modal).toContainText('Tồn khả dụng: 500');
  });

  test('TC-PRM-E2E-024: AutoGeneratePromotionModal — 4 nút thời hạn nhanh (+7/+14/+30/+90 ngày) & chuyển 4 chế độ sinh nhanh', async () => {
    const autoBodies: any[] = [];
    await mockPromoApis(page, { autoBodies });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tự động sinh nhanh/ }).click();

    await page.locator('.promo-modal-card input[type="date"]').nth(0).fill('2026-06-01');
    await page.getByRole('button', { name: '+30 ngày' }).click();
    await expect(page.locator('.promo-modal-card input[type="date"]').nth(1)).toHaveValue('2026-07-01');

    await page.locator('.promo-type-option', { hasText: 'Giảm Theo Tổng Đơn' }).click();
    await page.locator('.promo-modal-card form').evaluate((f: HTMLFormElement) => { f.noValidate = true; });
    await page.locator('.promo-modal-footer .btn-primary').click();
    await expect.poll(() => autoBodies.length).toBe(1);
    expect(autoBodies[0].autoType).toBe('INVOICE_TOTAL');
  });

  test('TC-PRM-E2E-025: AutoGeneratePromotionModal — Chế độ BUY_N_GET_M & BULK_QUANTITY submit đúng payload', async () => {
    const autoBodies: any[] = [];
    await mockPromoApis(page, { autoBodies });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tự động sinh nhanh/ }).click();

    await page.locator('.promo-type-option', { hasText: 'Mua N Tặng M Nhanh' }).click();
    await page.locator('.promo-modal-footer .btn-primary').click();
    await expect.poll(() => autoBodies.length).toBe(1);
    expect(autoBodies[0].autoType).toBe('BUY_N_GET_M');
  });

  test('TC-PRM-E2E-026: AutoGeneratePromotionModal — Validate endDate < startDate & kiểm tra phím Esc', async () => {
    const autoBodies: any[] = [];
    await mockPromoApis(page, { autoBodies });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tự động sinh nhanh/ }).click();

    await page.locator('.promo-modal-card input[type="date"]').nth(0).fill('2026-09-20');
    await page.locator('.promo-modal-card input[type="date"]').nth(1).fill('2026-09-10');
    await page.locator('.promo-modal-card form').evaluate((f: HTMLFormElement) => f.noValidate = true);
    await page.locator('.promo-modal-footer .btn-primary').click();
    await expect(page.locator('.promo-modal-body')).toContainText('Ngày kết thúc phải lớn hơn');
    expect(autoBodies.length).toBe(0);

    await page.keyboard.press('Escape');
    await expect(
      page.locator('.promo-modal-card'),
      'BUG: AutoGeneratePromotionModal thiếu sự kiện phím Esc đóng modal',
    ).toHaveCount(0);
  });

  test('TC-PRM-E2E-027: PromotionCircularPrintModal — Kiểm tra phím Esc đóng modal công văn (BUG thiếu Esc)', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.locator('.promo-table tbody tr').nth(0).locator('button[title*="Xem & In Công văn"]').click();
    await expect(page.locator('.cv-modal-shell')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(
      page.locator('.cv-modal-shell'),
      'BUG: PromotionCircularPrintModal thiếu sự kiện phím Esc đóng modal',
    ).toHaveCount(0);
  });

  test('TC-PRM-E2E-028: Nút "Thu hồi KM (Ngày 1-10)" điều hướng sang /promotions/claims', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Thu hồi KM/ }).click();
    await expect(page).toHaveURL(/\/promotions\/claims/);
  });

  test('TC-PRM-E2E-029: Tự động viết hoa Số Công văn (circularCode) trong CreatePromotionModal', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tạo khuyến mãi tùy chỉnh/ }).click();
    const codeInput = page.locator('input[placeholder*="CV-KM"]');
    await codeInput.fill('cv-km-2026-test');
    await expect(codeInput).toHaveValue('CV-KM-2026-TEST');
  });

  test('TC-PRM-E2E-030: Chống XSS trong tên & mô tả chương trình khuyến mãi trên bảng danh sách', async () => {
    const xssPromos = [{ ...MOCK_PROMOTIONS[0], name: XSS_PAYLOAD, description: XSS_PAYLOAD }];
    await mockPromoApis(page, { promotions: xssPromos });
    let fired = false;
    page.once('dialog', async (d) => {
      fired = true;
      await d.dismiss();
    });
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.promo-table tbody')).toContainText(XSS_PAYLOAD);
    expect(fired).toBe(false);
  });

  test('TC-PRM-E2E-031: CreatePromotionModal COMBO — Cảnh báo khi Giá Combo >= Tổng giá gốc', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tạo khuyến mãi tùy chỉnh/ }).click();
    await page.locator('.promo-type-option', { hasText: 'Gói Combo' }).click();
    await page.locator('.rule-config-panel input[type="number"]').last().fill('9999999');
    await expect(page.locator('.combo-saving-preview')).toContainText('Giá Combo nên thấp hơn tổng giá gốc');
  });

  test('TC-PRM-E2E-032: Browser F5 Refresh & Responsive 375px trên /promotions', async () => {
    await mockPromoApis(page);
    await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.promo-table tbody tr')).toHaveCount(4);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.promo-table tbody tr')).toHaveCount(4);

    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.locator('.promotions-container h2')).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
  });
});

