import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { saveEvidenceScreenshot, uiLogin, XSS_PAYLOAD } from '../helpers/po-env';
import {
  MOCK_PROMO_RECOVERY,
  MOCK_REPLENISHMENT,
  MOCK_SUPPLIERS,
  MOCK_WAREHOUSES,
  makePo,
} from '../helpers/po-mocks';

test.describe('BATCH-006 E2E — Lập / Chỉnh Sửa / Nhân Bản Đơn PO (/purchase/purchase-orders/create & /:id/edit)', () => {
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

  async function mockFormMaster(extraPo?: Record<string, unknown>) {
    await page.route(/\/api\/master\/warehouses(\?|$)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES) }),
    );
    await page.route(/\/api\/master\/suppliers(\?|$)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SUPPLIERS) }),
    );
    await page.route(/\/api\/purchase-orders\/replenishment-suggestions/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_REPLENISHMENT) }),
    );
    await page.route(/\/api\/promotions\/claims\/available-balance/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_PROMO_RECOVERY) }),
    );
    if (extraPo) {
      await page.route(/\/api\/purchase-orders\/\d+(\?|$)/, (r) => {
        if (r.request().method() === 'GET') {
          return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(extraPo) });
        }
        return r.continue();
      });
    }
  }

  async function openCreateForm() {
    await mockFormMaster();
    await page.goto('/purchase/purchase-orders/create', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.po-form-page')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.po-form-loading')).toHaveCount(0, { timeout: 15_000 });
  }

  async function addFirstSku(searchText = 'SKU-NUOC-001') {
    const input = page.locator('.po-sku-search-input');
    await input.click();
    await input.fill(searchText);
    await expect(page.locator('.po-sku-option').first()).toBeVisible({ timeout: 10_000 });
    await page.locator('.po-sku-option').first().click();
  }

  test('TC-PO-E2E-025: Trạng thái mặc định /create (dấu *, D+3 date, 0 SKU, 2 nút Lưu disabled)', async () => {
    await openCreateForm();
    await expect(page.locator('h1')).toContainText('Lập Đơn đặt hàng mua (PO)');
    await expect(page.locator('.req-star')).toHaveCount(2);
    await expect(page.locator('.po-lines-empty')).toBeVisible();
    await expect(page.getByRole('button', { name: /Lưu bản nháp/ })).toBeDisabled();
    await expect(page.getByRole('button', { name: /Lưu & Gửi Admin duyệt/ })).toBeDisabled();
    const expectedDateVal = await page.locator('.po-form-side-col input[type="date"]').inputValue();
    expect(expectedDateVal).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('TC-PO-E2E-026: Phím tắt F2 focus ô tìm SKU & mở dropdown danh mục kèm tồn khả dụng', async () => {
    await openCreateForm();
    await page.keyboard.press('F2');
    await expect(page.locator('.po-sku-search-input')).toBeFocused();
    await expect(page.locator('.po-sku-dropdown')).toBeVisible();
    await expect(page.locator('.po-sku-option')).toHaveCount(3);
  });

  test('TC-PO-E2E-027: Tìm SKU theo mã/tên + Enter thêm SKU đầu tiên; Esc đóng dropdown', async () => {
    await openCreateForm();
    const search = page.locator('.po-sku-search-input');
    await search.fill('Omachi');
    await expect(page.locator('.po-sku-option')).toHaveCount(1);
    await search.press('Enter');
    await expect(page.locator('table.po-lines-table tbody tr')).toHaveCount(1);
    await expect(page.locator('table.po-lines-table tbody')).toContainText('SKU-MI-002');

    await page.keyboard.press('F2');
    await expect(page.locator('.po-sku-dropdown')).toBeVisible();
    await search.press('Escape');
    await expect(page.locator('.po-sku-dropdown')).toBeHidden();
  });

  test('TC-PO-E2E-028: Chọn trùng SKU tự động cộng dồn số lượng + hiện toast info + chip Đã có', async () => {
    await openCreateForm();
    await addFirstSku('SKU-NUOC-001');
    await expect(page.locator('table.po-lines-table tbody tr')).toHaveCount(1);
    await expect(page.locator('.qty-stepper input').first()).toHaveValue('10');

    await page.locator('.po-sku-search-input').click();
    await expect(page.locator('.po-in-cart-chip')).toContainText('Đã có: 10 Thùng');
    await page.locator('.po-sku-option', { hasText: 'SKU-NUOC-001' }).click();

    await expect(page.locator('table.po-lines-table tbody tr')).toHaveCount(1);
    await expect(page.locator('.qty-stepper input').first()).toHaveValue('20');
  });

  test('TC-PO-E2E-029: Ô SL thêm (quickQty) — nhập 5 thêm đúng 5; nhập 0/-3 tự kẹp min=1', async () => {
    await openCreateForm();
    const quickInput = page.locator('.po-default-qty-box input');
    await quickInput.fill('5');
    await addFirstSku('SKU-NUOC-001');
    await expect(page.locator('.qty-stepper input').first()).toHaveValue('5');

    await quickInput.fill('0');
    await expect(quickInput).toHaveValue('1');
  });

  test('TC-PO-E2E-030: Drawer Gợi ý hàng sắp hết (< 20) — mở drawer, sửa SL đề xuất & đưa hàng loạt vào đơn', async () => {
    await openCreateForm();
    const toggleBtn = page.locator('.po-replenish-toggle');
    await expect(toggleBtn).toContainText('Gợi ý hàng sắp hết (2)');
    await toggleBtn.click();
    const drawer = page.locator('.po-replenish-drawer');
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('.po-replenish-row')).toHaveCount(2);

    await drawer.locator('.po-suggest-qty-wrap input').first().fill('15');
    await drawer.getByRole('button', { name: /Đưa 2 SKU vào đơn/ }).click();
    await expect(drawer).toBeHidden();
    await expect(page.locator('table.po-lines-table tbody tr')).toHaveCount(2);
  });

  test('TC-PO-E2E-031: Drawer Gợi ý hàng sắp hết — bỏ chọn hết rồi bấm đưa vào đơn hiện toast warning', async () => {
    await openCreateForm();
    await page.locator('.po-replenish-toggle').click();
    const checkboxes = page.locator('.po-replenish-drawer input[type="checkbox"]');
    await checkboxes.nth(0).uncheck();
    await checkboxes.nth(1).uncheck();
    await page.locator('.po-replenish-drawer').getByRole('button', { name: /Đưa 0 SKU vào đơn/ }).click();
    await expect(page.locator('.global-toast-message').filter({ hasText: /Vui lòng chọn ít nhất 1 SKU/ }).first()).toBeVisible({ timeout: 5_000 });
  });

  test('TC-PO-E2E-032: Stepper số lượng -/+ (không giảm dưới 1) & tính lại thành tiền/trọng lượng realtime', async () => {
    await openCreateForm();
    await addFirstSku('SKU-NUOC-001');
    await page.keyboard.press('Escape');
    const qtyInput = page.locator('.qty-stepper input').first();
    await qtyInput.fill('1');
    await page.locator('.qty-step-btn').nth(0).click({ force: true });
    await expect(qtyInput).toHaveValue('1');
    await page.locator('.qty-step-btn').nth(1).click({ force: true });
    await expect(qtyInput).toHaveValue('2');
    await expect(page.locator('.po-lines-grand-total')).toContainText('720.000');
    await expect(page.locator('.weight-stat')).toContainText('24 kg');
  });

  test('TC-PO-E2E-033: Nhập đơn giá lệch > 15% hiện cảnh báo Lệch giá chuẩn & bấm nút khôi phục giá chuẩn', async () => {
    await openCreateForm();
    await addFirstSku('SKU-NUOC-001');
    const priceInput = page.locator('.po-price-input').first();
    await priceInput.fill('500000');
    await expect(page.locator('.price-deviation-warn')).toBeVisible();
    await page.locator('.price-deviation-warn button[title="Khôi phục giá chuẩn"]').click();
    await expect(priceInput).toHaveValue('360000');
    await expect(page.locator('.price-deviation-warn')).toHaveCount(0);
  });

  test('TC-PO-E2E-034: Xóa dòng sản phẩm & xóa hết trả về empty state, khóa lại 2 nút Lưu', async () => {
    await openCreateForm();
    await addFirstSku('SKU-NUOC-001');
    await page.locator('.po-line-remove-btn').first().click();
    await expect(page.locator('.po-lines-empty')).toBeVisible();
    await expect(page.getByRole('button', { name: /Lưu bản nháp/ })).toBeDisabled();
  });

  test('TC-PO-E2E-035: 3 nút chọn nhanh ngày dự kiến (+1 ngày, D+3, +7 ngày) cập nhật input date', async () => {
    await openCreateForm();
    const dateInput = page.locator('.po-form-side-col input[type="date"]');
    const fmt = (offset: number) => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      return d.toISOString().slice(0, 10);
    };
    await page.getByRole('button', { name: '+1 ngày' }).click();
    await expect(dateInput).toHaveValue(fmt(1));
    await page.getByRole('button', { name: '+7 ngày' }).click();
    await expect(dateInput).toHaveValue(fmt(7));
    await page.getByRole('button', { name: 'D+3 (Chuẩn)' }).click();
    await expect(dateInput).toHaveValue(fmt(3));
  });

  test('TC-PO-E2E-036: Hiển thị hộp Tự động bù trừ Thu hồi KM & tính đúng Thực thanh toán NCC dự kiến', async () => {
    await openCreateForm();
    await addFirstSku('SKU-NUOC-001'); // 10 x 360,000 = 3,600,000; free 2 = -720,000; cash = -500,000 => payable = 2,380,000
    await expect(page.locator('.po-summary-rows')).toContainText('Tự động bù trừ Thu hồi Khuyến mãi');
    await expect(page.locator('.po-summary-rows')).toContainText('-720.000 đ');
    await expect(page.locator('.po-summary-rows')).toContainText('-500.000 đ');
    await expect(page.locator('.po-summary-rows')).toContainText('2.380.000 đ');
  });

  test('TC-PO-E2E-037: Decision Table Lưu nháp — bỏ trống Kho / SL=0 / Giá âm bị chặn, 0 API POST', async () => {
    let postCalls = 0;
    await openCreateForm();
    await page.route(/\/api\/purchase-orders(\?|$)/, (r) => {
      if (r.request().method() === 'POST') {
        postCalls++;
        return r.fulfill({ status: 201, contentType: 'application/json', body: '{}' });
      }
      return r.continue();
    });

    await addFirstSku('SKU-NUOC-001');
    // Case 1: SL = 0
    await page.locator('.qty-stepper input').first().fill('0');
    await page.getByRole('button', { name: /Lưu bản nháp/ }).click();
    await expect(page.locator('.po-form-alert.error')).toContainText('phải có số lượng đặt > 0');

    // Case 2: Giá âm
    await page.locator('.qty-stepper input').first().fill('5');
    await page.locator('.po-price-input').first().fill('-1000');
    await page.getByRole('button', { name: /Lưu bản nháp/ }).click();
    await expect(page.locator('.po-form-alert.error')).toContainText('có đơn giá không hợp lệ');

    // Case 3: Bỏ trống Kho
    await page.locator('.po-price-input').first().fill('360000');
    await page.locator('.po-form-side-col select').nth(1).selectOption('');
    await page.getByRole('button', { name: /Lưu bản nháp/ }).click();
    await expect(page.locator('.po-form-alert.error')).toContainText('Vui lòng chọn Kho nhận hàng');
    expect(postCalls).toBe(0);
  });

  test('TC-PO-E2E-038: Lưu bản nháp hợp lệ (mock POST submitImmediately=false) + Double-Click Guard -> redirect detail', async () => {
    let postCalls = 0;
    let bodySent: Record<string, unknown> | null = null;
    await openCreateForm();
    await page.route(/\/api\/purchase-orders(\?|$)/, async (r) => {
      if (r.request().method() === 'POST') {
        postCalls++;
        bodySent = r.request().postDataJSON();
        await new Promise((res) => setTimeout(res, 400));
        return r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(makePo({ id: '991', poCode: 'PO-NEW-991' })) });
      }
      return r.continue();
    });
    await page.route(/\/api\/purchase-orders\/991/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '991', poCode: 'PO-NEW-991' })) }),
    );

    await addFirstSku('SKU-NUOC-001');
    const saveBtn = page.locator('.po-form-topbar-actions .po-btn-secondary');
    await saveBtn.click();
    await expect(saveBtn).toBeDisabled();
    await saveBtn.click({ force: true }).catch(() => {});
    await expect(page).toHaveURL(/\/purchase\/purchase-orders\/991/, { timeout: 10_000 });
    expect(postCalls).toBe(1);
    expect(bodySent).toMatchObject({ submitImmediately: false });
  });

  test('TC-PO-E2E-039: Decision Table Lưu & Gửi duyệt #1 — bỏ trống NCC báo toast warning, 0 POST', async () => {
    let postCalls = 0;
    await openCreateForm();
    await page.route(/\/api\/purchase-orders(\?|$)/, (r) => {
      if (r.request().method() === 'POST') postCalls++;
      return r.continue();
    });
    await addFirstSku('SKU-NUOC-001');
    await page.locator('.po-form-side-col select').nth(0).selectOption('');
    await page.getByRole('button', { name: /Lưu & Gửi Admin duyệt/ }).click();
    await expect(page.locator('.global-toast-message').filter({ hasText: /Vui lòng chọn Nhà cung cấp/ }).first()).toBeVisible({ timeout: 5_000 });
    expect(postCalls).toBe(0);
  });

  test('TC-PO-E2E-040: Decision Table Lưu & Gửi duyệt #2 — ConfirmDialog Hủy bỏ (0 POST) vs Gửi Admin duyệt đặt (submitImmediately=true)', async () => {
    let postCalls = 0;
    let bodySent: Record<string, unknown> | null = null;
    await openCreateForm();
    await page.route(/\/api\/purchase-orders(\?|$)/, (r) => {
      if (r.request().method() === 'POST') {
        postCalls++;
        bodySent = r.request().postDataJSON();
        return r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(makePo({ id: '992', poCode: 'PO-NEW-992', status: 'PENDING_APPROVAL' })) });
      }
      return r.continue();
    });
    await page.route(/\/api\/purchase-orders\/992/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '992', poCode: 'PO-NEW-992', status: 'PENDING_APPROVAL' })) }),
    );

    await addFirstSku('SKU-NUOC-001');
    await page.getByRole('button', { name: /Lưu & Gửi Admin duyệt/ }).click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(postCalls).toBe(0);

    await page.getByRole('button', { name: /Lưu & Gửi Admin duyệt/ }).click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Gửi Admin duyệt đặt', exact: true }).click();
    await expect(page).toHaveURL(/\/purchase\/purchase-orders\/992/, { timeout: 10_000 });
    expect(postCalls).toBe(1);
    expect(bodySent).toMatchObject({ submitImmediately: true });
  });

  test('TC-PO-E2E-041: Rời trang khi đã có mặt hàng chưa lưu — ConfirmDialog ở lại vs quay lại danh sách', async () => {
    await openCreateForm();
    await addFirstSku('SKU-NUOC-001');
    await page.locator('.po-form-topbar-actions').getByRole('button', { name: 'Hủy bỏ' }).click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    await expect(page).toHaveURL(/\/purchase\/purchase-orders\/create/);

    await page.locator('.po-form-topbar-actions').getByRole('button', { name: 'Hủy bỏ' }).click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Quay lại danh sách', exact: true }).click();
    await expect(page).toHaveURL(/\/purchase\/purchase-orders$/);
  });

  test('TC-PO-E2E-042: Chế độ Chỉnh sửa PO DRAFT (/:id/edit) — nạp sẵn dữ liệu & bấm Lưu gọi PATCH', async () => {
    let patchCalls = 0;
    await mockFormMaster(makePo({ id: '901', poCode: 'PO-202612-DRAFT', status: 'DRAFT' }));
    await page.route(/\/api\/purchase-orders\/901(\?|$)/, (r) => {
      if (r.request().method() === 'PATCH') {
        patchCalls++;
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '901', poCode: 'PO-202612-DRAFT' })) });
      }
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '901', poCode: 'PO-202612-DRAFT' })) });
    });

    await page.goto('/purchase/purchase-orders/901/edit', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toContainText('Chỉnh sửa Đơn mua PO-202612-DRAFT', { timeout: 15_000 });
    await expect(page.locator('table.po-lines-table tbody tr')).toHaveCount(2);
    await page.getByRole('button', { name: /Lưu bản nháp/ }).click();
    await expect(page).toHaveURL(/\/purchase\/purchase-orders\/901$/, { timeout: 10_000 });
    expect(patchCalls).toBe(1);
  });

  test('TC-PO-E2E-043: Chế độ Chỉnh sửa PO REJECTED — mở cho sửa & nhãn trạng thái KHÔNG hiển thị raw English "REJECTED"', async () => {
    await mockFormMaster(makePo({ id: '906', poCode: 'PO-202612-REJ', status: 'REJECTED' }));
    await page.goto('/purchase/purchase-orders/906/edit', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toContainText('Chỉnh sửa Đơn mua PO-202612-REJ', { timeout: 15_000 });
    await expect(page.getByRole('button', { name: /Lưu & Gửi Admin duyệt/ })).toBeEnabled();
    const pillText = (await page.locator('.po-form-status-pill').textContent()) || '';
    expect(
      pillText.trim(),
      'PurchaseOrderFormPage.jsx:277 hiển thị raw enum "REJECTED" thay vì tiếng Việt "Không duyệt"!',
    ).not.toBe('REJECTED');
  });

  test('TC-PO-E2E-044: Chế độ Chỉnh sửa PO đã khóa (WAITING_RECEIVE) — hiện banner khóa, ẩn thanh thêm SKU & nút Lưu', async () => {
    await mockFormMaster(makePo({ id: '903', poCode: 'PO-202612-WAIT', status: 'WAITING_RECEIVE' }));
    await page.goto('/purchase/purchase-orders/903/edit', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.po-form-alert.error')).toContainText('chỉ cho phép chỉnh sửa khi còn Nháp', { timeout: 15_000 });
    await expect(page.locator('.po-picker-card')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Lưu bản nháp/ })).toHaveCount(0);
    await expect(page.locator('.po-form-side-col select').first()).toBeDisabled();
  });

  test('TC-PO-E2E-045: Chế độ Nhân bản (/create?duplicateFrom=901) — nạp sẵn dòng hàng & ghi chú nhân bản', async () => {
    await mockFormMaster(makePo({ id: '901', poCode: 'PO-202612-DRAFT', status: 'DRAFT' }));
    await page.goto('/purchase/purchase-orders/create?duplicateFrom=901', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toContainText('Lập Đơn mua mới (Nhân bản)', { timeout: 15_000 });
    await expect(page.locator('table.po-lines-table tbody tr')).toHaveCount(2);
    await expect(page.locator('.po-form-side-col textarea')).toHaveValue(/Nhân bản từ đơn PO-202612-DRAFT/);
  });

  test('TC-PO-E2E-046: Callout D+3 đồng nhất quy trình duyệt 2 cấp (KHÔNG ghi cũ "Khi bấm Lưu & Gửi NCC")', async () => {
    await openCreateForm();
    const calloutText = (await page.locator('.po-inbound-callout').textContent()) || '';
    expect(
      calloutText,
      'PurchaseOrderFormPage.jsx:832 vẫn ghi nội dung lỗi thời "Lưu & Gửi NCC" thay vì quy trình duyệt 2 cấp qua Admin!',
    ).not.toContain('Lưu & Gửi NCC');
  });

  test('TC-PO-E2E-047: Chống XSS trong ô Ghi chú & ô tìm kiếm SKU trên trang Lập PO', async () => {
    await openCreateForm();
    let xssTriggered = false;
    const onDialog = () => { xssTriggered = true; };
    page.on('dialog', onDialog);
    try {
      await page.locator('.po-sku-search-input').fill(XSS_PAYLOAD);
      await page.locator('.po-form-side-col textarea').fill(XSS_PAYLOAD);
      await page.waitForTimeout(300);
      expect(xssTriggered).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-PO-E2E-048: HQ Admin ở chế độ ALL mở /create — API replenishment-suggestions không được trả 500 BigInt("ALL")', async ({ browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await uiLogin(adminPage, 'admin');
      const statuses: number[] = [];
      adminPage.on('response', (res) => {
        if (res.url().includes('/purchase-orders/replenishment-suggestions')) {
          statuses.push(res.status());
        }
      });
      await adminPage.goto('/purchase/purchase-orders/create', { waitUntil: 'domcontentloaded' });
      await expect(adminPage.locator('.po-form-page')).toBeVisible({ timeout: 20_000 });
      await adminPage.waitForTimeout(2_000);
      await saveEvidenceScreenshot(adminPage, 'b6-e2e-admin-all-replenishment-500-bug.png');
      expect(
        statuses.every((s) => s < 500),
        `GET /purchase-orders/replenishment-suggestions?distributorId=ALL trả HTTP 500 (BigInt("ALL"))! Statuses: ${statuses.join(',')}`,
      ).toBe(true);
    } finally {
      await adminCtx.close();
    }
  });
});

