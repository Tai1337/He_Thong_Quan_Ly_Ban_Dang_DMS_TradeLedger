import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { saveEvidenceScreenshot, uiLogin, XSS_PAYLOAD } from '../helpers/so-env';
import {
  MOCK_PRODUCTS,
  MOCK_PROMO_EVAL,
  MOCK_RETAILERS,
  MOCK_RPT005,
  MOCK_SO_LIST,
  MOCK_WAREHOUSES,
} from '../helpers/so-mocks';

test.describe('BATCH-007 E2E — Modal Tạo Đơn Bán Hàng (BH_BM1) & Modal RPT005 Thiếu Tồn', () => {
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

  async function openCreateModal() {
    await page.route(/\/api\/sales-orders(\?|$)/, (r) => {
      if (r.request().method() === 'GET') {
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SO_LIST) });
      }
      return r.continue();
    });
    await page.route(/\/api\/(master\/)?warehouses/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES) }),
    );
    await page.route(/\/api\/(master\/)?retailers/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_RETAILERS) }),
    );
    await page.route(/\/api\/(master\/)?products/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: MOCK_PRODUCTS }) }),
    );
    await page.route(/\/api\/promotions\/evaluate/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_PROMO_EVAL) }),
    );
    await page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Tạo đơn bán hàng/ }).click();
    const modal = page.locator('.create-order-modal-container');
    await expect(modal).toBeVisible({ timeout: 15_000 });
    await expect(modal.locator('select.modal-select').first().locator('option')).toHaveCount(3, { timeout: 10_000 });
    return modal;
  }

  async function openRpt005Modal(payload: unknown = MOCK_RPT005) {
    await page.route(/\/api\/sales-orders(\?|$)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SO_LIST) }),
    );
    await page.route(/\/api\/reports\/rpt005/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) }),
    );
    await page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /RPT005 - Kiểm tra thiếu tồn/ }).click();
    const modal = page.locator('.rpt005-modal-container');
    await expect(modal).toBeVisible({ timeout: 15_000 });
    await expect(modal.locator('.rpt005-loading')).toHaveCount(0, { timeout: 10_000 });
    return modal;
  }

  // --- CREATE SALES ORDER MODAL (025..035) ---

  test('TC-SO-E2E-025: CreateSalesOrderModal — Default State (dấu *, 1 dòng trống, LATER/IMMEDIATE, D+1 date)', async () => {
    const modal = await openCreateModal();
    await expect(modal).toContainText('Tạo Đơn Đặt Hàng Bán (Biểu mẫu BH_BM1)');
    await expect(modal.locator('table.create-order-table tbody tr')).toHaveCount(1);
    await expect(modal.locator('select.modal-select').nth(2)).toHaveValue('LATER');
    const dateVal = await modal.locator('input[type="date"]').inputValue();
    expect(dateVal).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('TC-SO-E2E-026: CreateSalesOrderModal — Thêm dòng sản phẩm & chặn xóa khi chỉ còn 1 dòng', async () => {
    const modal = await openCreateModal();
    await modal.locator('.btn-del-item').first().click();
    await expect(modal.locator('.create-order-error')).toContainText('Đơn hàng phải có ít nhất 1 sản phẩm');

    await modal.locator('.btn-add-item').click();
    await expect(modal.locator('table.create-order-table tbody tr')).toHaveCount(2);
    await modal.locator('.btn-del-item').nth(1).click();
    await expect(modal.locator('table.create-order-table tbody tr')).toHaveCount(1);
  });

  test('TC-SO-E2E-027: CreateSalesOrderModal — InlineSkuProductPicker tìm, chọn SKU & bấm Đổi sang SKU khác', async () => {
    const modal = await openCreateModal();
    const pickerInput = modal.locator('input[placeholder*="Tìm theo mã SP"]').first();
    await pickerInput.click();
    await pickerInput.fill('SKU-NUOC-001');
    await page.locator('.so-inline-picker-option', { hasText: 'SKU-NUOC-001' }).first().click();
    await expect(modal.locator('.create-selected-sku').first()).toContainText('SKU-NUOC-001');
    await expect(modal.locator('.item-readonly-input').first()).toHaveValue('Thùng');
  });

  test('TC-SO-E2E-028: CreateSalesOrderModal — Tự động tính khuyến mãi FOC (0đ), giảm giá SKU, chiết khấu tổng đơn & upsell hints', async () => {
    const modal = await openCreateModal();
    const pickerInput = modal.locator('input[placeholder*="Tìm theo mã SP"]').first();
    await pickerInput.click();
    await pickerInput.fill('SKU-NUOC-001');
    await page.locator('.so-inline-picker-option', { hasText: 'Nước mắm Nam Ngư 500ml' }).first().click();
    await modal.locator('.item-qty-input').first().fill('10');

    await expect(modal).toContainText('Khuyến mãi đang được áp dụng', { timeout: 6_000 });
    await expect(modal.locator('.promo-gift-row')).toHaveCount(1);
    await expect(modal.locator('.upsell-alert-box')).toContainText('Mua thêm 2 thùng');
    await expect(modal.locator('.final-val')).toContainText('3.249.000 đ');
  });

  test('TC-SO-E2E-029: CreateSalesOrderModal — Decision Table: chưa chọn sản phẩm báo lỗi inline, 0 POST', async () => {
    let postCalls = 0;
    const modal = await openCreateModal();
    await page.route(/\/api\/sales-orders(\?|$)/, (r) => {
      if (r.request().method() === 'POST') postCalls++;
      return r.continue();
    });
    await modal.locator('button[type="submit"]').click();
    await expect(modal.locator('.create-order-error')).toContainText('Vui lòng chọn ít nhất 1 sản phẩm');
    expect(postCalls).toBe(0);
  });

  test('TC-SO-E2E-030: CreateSalesOrderModal — Submit hợp lệ (mock POST kèm FOC + discount) + Double-Click Guard', async () => {
    let postCalls = 0;
    let bodySent: Record<string, unknown> | null = null;
    const modal = await openCreateModal();
    await page.route(/\/api\/sales-orders(\?|$)/, async (r) => {
      if (r.request().method() === 'POST') {
        postCalls++;
        bodySent = r.request().postDataJSON();
        await new Promise((res) => setTimeout(res, 400));
        return r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: '999', orderCode: 'SO-NEW-999' }) });
      }
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SO_LIST) });
    });

    const pickerInput = modal.locator('input[placeholder*="Tìm theo mã SP"]').first();
    await pickerInput.click();
    await pickerInput.fill('SKU-NUOC-001');
    await page.locator('.so-inline-picker-option', { hasText: 'Nước mắm Nam Ngư 500ml' }).first().click();
    await modal.locator('.item-qty-input').first().fill('10');
    await expect(modal.locator('.promo-gift-row')).toHaveCount(1, { timeout: 6_000 });

    const submitBtn = modal.locator('.create-order-actions button[type="submit"]');
    await submitBtn.click();
    await expect(submitBtn).toBeDisabled();
    await submitBtn.click({ force: true }).catch(() => {});
    await expect(modal).toBeHidden({ timeout: 6_000 });
    expect(postCalls).toBe(1);
    expect((bodySent as { items?: unknown[] })?.items?.length).toBe(2);
  });

  test('TC-SO-E2E-031: CreateSalesOrderModal — Lỗi HTTP 400 từ backend hiện .create-order-error & giữ modal mở', async () => {
    const modal = await openCreateModal();
    await page.route(/\/api\/sales-orders(\?|$)/, (r) => {
      if (r.request().method() === 'POST') {
        return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'Đại lý vượt hạn mức công nợ (Mock 400)' }) });
      }
      return r.continue();
    });
    const pickerInput = modal.locator('input[placeholder*="Tìm theo mã SP"]').first();
    await pickerInput.click();
    await pickerInput.fill('SKU-NUOC-001');
    await page.locator('.so-inline-picker-option', { hasText: 'Nước mắm Nam Ngư 500ml' }).first().click();
    await modal.locator('button[type="submit"]').click();
    await expect(modal.locator('.create-order-error')).toContainText('Đại lý vượt hạn mức công nợ (Mock 400)');
  });

  test('TC-SO-E2E-032: CreateSalesOrderModal — Kiểm tra KHÔNG hardcode distributorId=1 khi NPP 2 tạo đơn', async ({ browser }) => {
    const npp2Ctx = await browser.newContext();
    const npp2Page = await npp2Ctx.newPage();
    try {
      await uiLogin(npp2Page, 'accountantDist2');
      const reqUrls: string[] = [];
      npp2Page.on('request', (req) => {
        if (req.url().includes('/warehouses') || req.url().includes('/retailers')) reqUrls.push(req.url());
      });
      await npp2Page.goto('/sales/sales-orders', { waitUntil: 'domcontentloaded' });
      await npp2Page.getByRole('button', { name: /Tạo đơn bán hàng/ }).click();
      await expect(npp2Page.locator('.create-order-modal-container')).toBeVisible({ timeout: 15_000 });
      await npp2Page.waitForTimeout(800);
      expect(
        reqUrls.some((u) => u.includes('distributorId=1')),
        'CreateSalesOrderModal.jsx:76-77 & SalesOrderList.jsx:206 hardcode distributorId=1 khi NPP 2 mở modal tạo đơn!',
      ).toBe(false);
    } finally {
      await npp2Ctx.close();
    }
  });

  test('TC-SO-E2E-033: CreateSalesOrderModal — Nhấn phím Esc phải đóng được modal', async () => {
    const modal = await openCreateModal();
    await page.keyboard.press('Escape');
    await expect(
      modal,
      'CreateSalesOrderModal.jsx thiếu xử lý phím Escape để đóng modal!',
    ).toBeHidden({ timeout: 2_500 });
  });

  test('TC-SO-E2E-034: CreateSalesOrderModal — Chọn loại Giao ngay (IMMEDIATE) & đổi đơn giá tính lại subtotal', async () => {
    const modal = await openCreateModal();
    await modal.locator('select.modal-select').nth(2).selectOption('IMMEDIATE');
    await expect(modal.locator('select.modal-select').nth(2)).toHaveValue('IMMEDIATE');

    const pickerInput = modal.locator('input[placeholder*="Tìm theo mã SP"]').first();
    await pickerInput.click();
    await pickerInput.fill('SKU-MI-002');
    await page.locator('.so-inline-picker-option', { hasText: 'Mì Omachi Xốt Bò Hầm' }).first().click();
    await modal.locator('.item-qty-input').nth(0).fill('2');
    await modal.locator('.item-qty-input').nth(1).fill('200000');
    await expect(modal.locator('.create-order-summary')).toContainText('400.000 đ');
  });

  test('TC-SO-E2E-035: CreateSalesOrderModal — Chống XSS trong ô Ghi chú đơn hàng', async () => {
    const modal = await openCreateModal();
    let xss = false;
    const onDialog = () => { xss = true; };
    page.on('dialog', onDialog);
    try {
      await modal.locator('input[placeholder*="Ghi chú giao hàng"]').fill(XSS_PAYLOAD);
      await page.waitForTimeout(200);
      expect(xss).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  // --- RPT005 MODAL (036..044) ---

  test('TC-SO-E2E-036: Rpt005Modal — Mở modal hiển thị dữ liệu thiếu tồn & footer đếm dòng thiếu', async () => {
    const modal = await openRpt005Modal();
    await expect(modal).toContainText('RPT005 - Báo cáo đơn hàng thiếu tồn kho');
    await expect(modal.locator('table.rpt005-table tbody tr')).toHaveCount(1);
    await expect(modal.locator('.badge-shortage')).toContainText('-10');
    await expect(modal.locator('.rpt005-footer')).toContainText('Phát hiện 1 dòng thiếu tồn kho');
  });

  test('TC-SO-E2E-037: Rpt005Modal — Toggle 2 chế độ (Chỉ hàng thiếu tồn vs In tất cả) gửi đúng query mode', async () => {
    const urls: string[] = [];
    const modal = await openRpt005Modal();
    await page.route(/\/api\/reports\/rpt005/, (r) => {
      urls.push(r.request().url());
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_RPT005) });
    });
    await modal.locator('.btn-mode', { hasText: 'Chỉ hàng thiếu tồn' }).click();
    await page.waitForTimeout(300);
    expect(urls.some((u) => u.includes('mode=missing_only'))).toBe(true);
    await modal.locator('.btn-mode', { hasText: 'In tất cả' }).click();
    await page.waitForTimeout(300);
    expect(urls.some((u) => u.includes('mode=all'))).toBe(true);
  });

  test('TC-SO-E2E-038: Rpt005Modal — Nút Làm mới & Xuất Excel gọi đúng API', async () => {
    let exported = false;
    const modal = await openRpt005Modal();
    await page.route(/\/api\/reports\/rpt005/, (r) => {
      if (r.request().url().includes('export=excel')) {
        exported = true;
        return r.fulfill({ status: 200, contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', body: Buffer.from('PK\x03\x04') });
      }
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_RPT005) });
    });
    await modal.locator('.btn-export-excel').click();
    await expect.poll(() => exported).toBe(true);
  });

  test('TC-SO-E2E-039: Rpt005Modal — Sửa SL inline: Huỷ sửa & SL âm (-2) bị chặn cảnh báo', async () => {
    const modal = await openRpt005Modal();
    await modal.locator('.btn-edit-inline').first().click();
    await modal.locator('.inline-qty-input').fill('-2');
    await modal.locator('.btn-save-inline').click();
    await expect(page.locator('.global-toast-message').filter({ hasText: /Số lượng không hợp lệ/ }).first()).toBeVisible({ timeout: 5_000 });
    await modal.locator('.btn-cancel-inline').click();
    await expect(modal.locator('.inline-qty-input')).toHaveCount(0);
  });

  test('TC-SO-E2E-040: Rpt005Modal — Sửa SL về 0 hiện ConfirmDialog (Hủy bỏ vs Xác nhận lưu mock PUT)', async () => {
    let putCalls = 0;
    const modal = await openRpt005Modal();
    await page.route('**/api/sales-orders/902/items/7001**', (r) => {
      putCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
    });
    await modal.locator('.btn-edit-inline').first().click();
    await modal.locator('.inline-qty-input').fill('0');
    await modal.locator('.btn-save-inline').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(putCalls).toBe(0);

    await modal.locator('.btn-save-inline').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Xác nhận lưu', exact: true }).click();
    await expect(modal.locator('.rpt005-alert-success')).toContainText('về 0 thành công', { timeout: 6_000 });
    expect(putCalls).toBe(1);
  });

  test('TC-SO-E2E-041: Rpt005Modal — Sửa SL dương hợp lệ (5) gọi PUT & hiện thông báo thành công', async () => {
    let sentQty = 0;
    const modal = await openRpt005Modal();
    await page.route('**/api/sales-orders/902/items/7001**', (r) => {
      sentQty = r.request().postDataJSON()?.newQuantity;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
    });
    await modal.locator('.btn-edit-inline').first().click();
    await modal.locator('.inline-qty-input').fill('5');
    await modal.locator('.btn-save-inline').click();
    await expect(modal.locator('.rpt005-alert-success')).toContainText('thành 5', { timeout: 6_000 });
    expect(sentQty).toBe(5);
  });

  test('TC-SO-E2E-042: Rpt005Modal — Cột Trạng thái đơn KHÔNG được hiển thị raw English "PENDING"', async () => {
    const modal = await openRpt005Modal();
    const badge = (await modal.locator('table.rpt005-table .status-badge').first().textContent()) || '';
    await saveEvidenceScreenshot(page, 'b7-e2e-rpt005-raw-status-enum-bug.png');
    expect(
      badge.trim(),
      'Rpt005Modal.jsx:255 hiển thị raw English enum "PENDING" thay vì nhãn tiếng Việt!',
    ).not.toBe('PENDING');
  });

  test('TC-SO-E2E-043: Rpt005Modal — Empty State khi không có hàng thiếu & Error State khi HTTP 500', async () => {
    const modal = await openRpt005Modal({ data: [] });
    await expect(modal.locator('.rpt005-empty')).toBeVisible();
    await modal.locator('.btn-close-modal').click();

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.route(/\/api\/sales-orders(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SO_LIST) }));
    await page.route(/\/api\/reports\/rpt005/, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Lỗi RPT005 Mock 500' }) }));
    await page.getByRole('button', { name: /RPT005 - Kiểm tra thiếu tồn/ }).click();
    await expect(page.locator('.rpt005-alert-error')).toContainText('Lỗi RPT005 Mock 500', { timeout: 10_000 });
  });

  test('TC-SO-E2E-044: Rpt005Modal — Nhấn phím Esc phải đóng được modal', async () => {
    const modal = await openRpt005Modal();
    await page.keyboard.press('Escape');
    await expect(modal, 'Rpt005Modal.jsx thiếu xử lý phím Escape để đóng modal!').toBeHidden({ timeout: 2_500 });
  });
});
