import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import {
  XSS_PAYLOAD,
  saveEvidenceScreenshot,
  uiLogin,
} from '../helpers/st-env';
import { makeCountDetail } from '../helpers/st-mocks';

test.describe('BATCH-005 E2E — Chi Tiết Phiếu Kiểm Kê Kế Toán / Admin (/inventory/counts/:id)', () => {
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    await uiLogin(page, 'accountant');
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  async function openMockDetail(targetPage: Page, detailObj: Record<string, unknown>, id = '901') {
    await targetPage.route(new RegExp(`/api/inventory/counts/${id}(\\?|$)`), (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detailObj) }),
    );
    await targetPage.goto(`/inventory/counts/${id}`, { waitUntil: 'domcontentloaded' });
    await expect(targetPage.locator('.count-detail-container h1.doc-code')).toBeVisible({ timeout: 20_000 });
  }

  test('TC-ST-E2E-025: Trạng thái DRAFT — kiểm tra nút thao tác & KHÔNG còn nút debug "Test nhanh"', async () => {
    await openMockDetail(page, makeCountDetail());
    await expect(page.locator('.btn-action-save')).toBeVisible();
    await expect(page.locator('.btn-action-submit')).toBeVisible();
    await expect(page.locator('.btn-action-cancel-top')).toBeVisible();
    await expect(page.locator('.btn-action-upload')).toBeVisible();
    await saveEvidenceScreenshot(page, 'b5-e2e-detail-draft-debug-btn-bug.png');
    await expect(
      page.locator('.count-detail-container button', { hasText: 'Test nhanh' }),
      'Nút debug "Test nhanh" vẫn còn sót lại trên giao diện Production của InventoryCountDetail.jsx!',
    ).toHaveCount(0);
  });

  test('TC-ST-E2E-026: Nhập Thực tế đếm cập nhật realtime Chênh lệch (+Thừa/-Thiếu/Khớp), thống kê & ô lý do inline', async () => {
    await openMockDetail(page, makeCountDetail());
    const qtyInputs = page.locator('.input-actual-qty');
    await expect(qtyInputs).toHaveCount(2);

    // Row 1: system=100, enter 105 -> +5 (Thừa)
    await qtyInputs.nth(0).fill('105');
    await expect(page.locator('.var-badge.surplus')).toContainText('+5 (Thừa)');
    await expect(page.locator('.input-reason-inline')).toHaveCount(1);

    // Row 2: system=50, enter 50 -> 0 (Khớp)
    await qtyInputs.nth(1).fill('50');
    await expect(page.locator('.var-badge.match')).toContainText('0 (Khớp)');
    await expect(page.locator('.header-stats-strip')).toContainText('2 / 2');

    // Row 1: change to 97 -> -3 (Thiếu)
    await qtyInputs.nth(0).fill('97');
    await expect(page.locator('.var-badge.deficit')).toContainText('-3 (Thiếu)');
  });

  test('TC-ST-E2E-027: Nhập số âm (-5) vào ô Thực tế đếm phải bị chặn không nhận giá trị âm', async () => {
    await openMockDetail(page, makeCountDetail());
    const qtyInput = page.locator('.input-actual-qty').first();
    await qtyInput.fill('-5');
    const val = await qtyInput.inputValue();
    expect(
      Number(val) < 0,
      'InventoryCountDetail.jsx đang cho phép nhập số lượng thực tế âm (-5) vào state!',
    ).toBe(false);
  });

  test('TC-ST-E2E-028: Chọn lý do mẫu từ dropdown inline tự điền vào input lý do', async () => {
    await openMockDetail(page, makeCountDetail());
    await page.locator('.input-actual-qty').first().fill('95');
    await page.locator('.select-preset-inline').first().selectOption('Hư hỏng / Bể vỡ trong kho');
    await expect(page.locator('.input-reason-inline').first()).toHaveValue('Hư hỏng / Bể vỡ trong kho');
  });

  test('TC-ST-E2E-029: Tự động điền khớp tồn hệ thống — ConfirmDialog nhánh Hủy vs Điền tự động', async () => {
    await openMockDetail(page, makeCountDetail());
    const autoBtn = page.locator('.toolbar-right .btn-secondary');

    // Cancel
    await autoBtn.click();
    await page.getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    await expect(page.locator('.input-actual-qty').first()).toHaveValue('');

    // Confirm
    await autoBtn.click();
    await page.getByRole('button', { name: 'Điền tự động' }).click();
    await expect(page.locator('.input-actual-qty').nth(0)).toHaveValue('100');
    await expect(page.locator('.input-actual-qty').nth(1)).toHaveValue('50');
  });

  test('TC-ST-E2E-030: Lọc Chỉ xem dòng chênh lệch & tìm kiếm theo SKU/lô trong bảng', async () => {
    await openMockDetail(page, makeCountDetail());
    await page.locator('.input-actual-qty').nth(0).fill('95');
    await page.locator('.input-actual-qty').nth(1).fill('50');

    await page.locator('.btn-filter-pill').click();
    await expect(page.locator('table.inventory-detail-table tbody tr')).toHaveCount(1);
    await page.locator('.btn-filter-pill').click();
    await expect(page.locator('table.inventory-detail-table tbody tr')).toHaveCount(2);

    await page.locator('.search-in-table input').fill('LOT-002');
    await expect(page.locator('table.inventory-detail-table tbody tr')).toHaveCount(1);
    await expect(page.locator('table.inventory-detail-table tbody')).toContainText('SKU-MI-002');
  });

  test('TC-ST-E2E-031: Modal Upload lý do chênh lệch — Áp dụng lý do hàng loạt cho toàn bộ dòng lệch', async () => {
    await openMockDetail(page, makeCountDetail());
    await page.locator('.input-actual-qty').nth(0).fill('95');
    await page.locator('.input-actual-qty').nth(1).fill('55');

    await page.locator('.btn-action-upload').click();
    const modal = page.locator('.upload-reason-modal');
    await expect(modal).toBeVisible();
    await expect(modal.locator('.btn-apply-bulk')).toBeDisabled();

    await modal.locator('.chip', { hasText: 'Thất thoát / Hao hụt bảo quản' }).click();
    await expect(modal.locator('.btn-apply-bulk')).toBeEnabled();

    page.once('dialog', (d) => d.accept());
    await modal.locator('.btn-apply-bulk').click();
    await expect(modal).toBeHidden();
    await expect(page.locator('.input-reason-inline').nth(0)).toHaveValue('Thất thoát / Hao hụt bảo quản');
    await expect(page.locator('.input-reason-inline').nth(1)).toHaveValue('Thất thoát / Hao hụt bảo quản');
  });

  test('TC-ST-E2E-032: Modal Upload lý do chênh lệch — Upload file .csv hợp lệ nạp đúng lý do từng dòng', async () => {
    await openMockDetail(page, makeCountDetail());
    await page.locator('.input-actual-qty').nth(0).fill('95');
    await page.locator('.input-actual-qty').nth(1).fill('55');

    await page.locator('.btn-action-upload').click();
    await page.locator('.upload-reason-modal input[type="file"]').setInputFiles({
      name: 'reasons.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('SKU-NUOC-001,Vỡ 5 thùng khi xếp pallet\nLOT-002,Thừa 5 thùng kiểm kê\n', 'utf8'),
    });
    await expect(page.locator('.global-toast-message').filter({ hasText: /Đã nạp file thành công/ }).first()).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('.input-reason-inline').nth(0)).toHaveValue('Vỡ 5 thùng khi xếp pallet');
    await expect(page.locator('.input-reason-inline').nth(1)).toHaveValue('Thừa 5 thùng kiểm kê');
  });

  test('TC-ST-E2E-082: Modal Upload lý do chênh lệch — Upload file .txt rỗng / sai cấu trúc không crash', async () => {
    await openMockDetail(page, makeCountDetail());
    await page.locator('.input-actual-qty').nth(0).fill('95');
    await page.locator('.btn-action-upload').click();

    await page.locator('.upload-reason-modal input[type="file"]').setInputFiles({
      name: 'invalid.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('khong-co-dau-phay-nao\n', 'utf8'),
    });
    await expect(page.locator('.global-toast-message').filter({ hasText: /0 dòng chênh lệch/ }).first()).toBeVisible({ timeout: 5_000 });
  });

  test('TC-ST-E2E-033: Nhấn Esc phải đóng được Modal Upload lý do chênh lệch', async () => {
    await openMockDetail(page, makeCountDetail());
    await page.locator('.btn-action-upload').click();
    await expect(page.locator('.upload-reason-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(
      page.locator('.upload-reason-modal'),
      'Nhấn phím Esc phải đóng được Modal Upload lý do chênh lệch!',
    ).toBeHidden({ timeout: 2_500 });
  });

  test('TC-ST-E2E-034: Lưu tạm (Lưu số liệu — mock PUT) + Double-Click Guard', async () => {
    let putCalls = 0;
    await page.route('**/api/inventory/counts/901/items**', async (route) => {
      putCalls++;
      await new Promise((r) => setTimeout(r, 400));
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeCountDetail()) });
    });
    await openMockDetail(page, makeCountDetail());
    await page.locator('.input-actual-qty').nth(0).fill('100');

    page.once('dialog', (d) => d.accept());
    const saveBtn = page.locator('.btn-action-save');
    await saveBtn.click();
    await expect(saveBtn).toBeDisabled();
    await saveBtn.click({ force: true }).catch(() => {});
    await page.waitForTimeout(700);
    expect(putCalls).toBe(1);
  });

  test('TC-ST-E2E-035: Decision Table Gửi duyệt #1 — Còn dòng chưa đếm bị chặn cảnh báo', async () => {
    await openMockDetail(page, makeCountDetail());
    await page.locator('.btn-action-submit').click();
    await expect(page.locator('.global-toast-message').filter({ hasText: /chưa được nhập số lượng thực tế/ }).first()).toBeVisible({ timeout: 5_000 });
  });

  test('TC-ST-E2E-036: Decision Table Gửi duyệt #2 — Đã đếm đủ nhưng dòng lệch thiếu lý do bị chặn', async () => {
    await openMockDetail(page, makeCountDetail());
    await page.locator('.input-actual-qty').nth(0).fill('95');
    await page.locator('.input-actual-qty').nth(1).fill('50');
    await page.locator('.input-reason-inline').first().fill('   ');

    await page.locator('.btn-action-submit').click();
    await expect(page.locator('.global-toast-message').filter({ hasText: /chưa có lý do giải trình/ }).first()).toBeVisible({ timeout: 5_000 });
  });

  test('TC-ST-E2E-037: Decision Table Gửi duyệt #3 — Đủ số liệu & lý do -> ConfirmDialog Hủy vs Gửi duyệt (PUT + PATCH)', async () => {
    let putCalls = 0;
    let submitCalls = 0;
    await page.route('**/api/inventory/counts/901/items**', (route) => {
      putCalls++;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeCountDetail()) });
    });
    await page.route('**/api/inventory/counts/901/submit**', (route) => {
      submitCalls++;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'WAITING_APPROVAL' }) });
    });

    await openMockDetail(page, makeCountDetail());
    await page.locator('.input-actual-qty').nth(0).fill('95');
    await page.locator('.input-actual-qty').nth(1).fill('50');
    await page.locator('.input-reason-inline').first().fill('Vỡ 5 thùng');

    // Cancel
    await page.locator('.btn-action-submit').click();
    await page.getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(submitCalls).toBe(0);

    // Confirm
    await page.locator('.btn-action-submit').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Gửi duyệt', exact: true }).click();
    await expect(page.getByText('Đã gửi duyệt phiếu kiểm kê thành công!').first()).toBeVisible({ timeout: 6_000 });
    expect(putCalls).toBe(1);
    expect(submitCalls).toBe(1);
  });

  test('TC-ST-E2E-038: Nút Hủy phiếu trên trang chi tiết — ConfirmDialog Hủy vs Hủy phiếu', async () => {
    let cancelCalls = 0;
    await page.route('**/api/inventory/counts/901/cancel**', (route) => {
      cancelCalls++;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'CANCELLED' }) });
    });
    await openMockDetail(page, makeCountDetail());

    await page.locator('.btn-action-cancel-top').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(cancelCalls).toBe(0);

    await page.locator('.btn-action-cancel-top').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy phiếu', exact: true }).click();
    await expect(page.getByText('Đã hủy phiếu kiểm kê').first()).toBeVisible({ timeout: 6_000 });
    expect(cancelCalls).toBe(1);
  });

  test('TC-ST-E2E-039: Trạng thái WAITING_APPROVAL trên Staging thật (KK-202611-9001) — khóa input & ACCOUNTANT ẩn thanh duyệt Admin', async () => {
    await page.goto('/inventory/counts/1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1.doc-code')).toContainText('KK-202611-9001', { timeout: 20_000 });
    await expect(page.locator('.input-actual-qty')).toHaveCount(0);
    await expect(page.locator('.approval-action-bar')).toHaveCount(0);
  });

  test('TC-ST-E2E-040: ADMIN duyệt cân kho trên WAITING_APPROVAL — ConfirmDialog Hủy vs Phê duyệt (mock PATCH)', async ({ browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await uiLogin(adminPage, 'admin');
      let approveCalls = 0;
      await adminPage.route('**/api/inventory/counts/902/approve**', (route) => {
        approveCalls++;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ adjustmentCode: 'ADJ-20261209-88888', adjustedItemsCount: 1 }),
        });
      });
      await openMockDetail(adminPage, makeCountDetail({ id: '902', countCode: 'KK000902', status: 'WAITING_APPROVAL' }), '902');
      await expect(adminPage.locator('.approval-action-bar')).toBeVisible();

      await adminPage.locator('.btn-action-approve').click();
      await adminPage.getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
      expect(approveCalls).toBe(0);

      await adminPage.locator('.btn-action-approve').click();
      await adminPage.getByRole('button', { name: 'Phê duyệt & Cân kho', exact: true }).click();
      await expect(adminPage.getByText(/ADJ-20261209-88888/).first()).toBeVisible({ timeout: 6_000 });
      expect(approveCalls).toBe(1);
    } finally {
      await adminCtx.close();
    }
  });

  test('TC-ST-E2E-041: ADMIN từ chối duyệt — lý do khoảng trắng báo cảnh báo; lý do hợp lệ gọi PATCH reject', async ({ browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await uiLogin(adminPage, 'admin');
      let rejectReasonSent = '';
      await adminPage.route('**/api/inventory/counts/902/reject**', (route) => {
        rejectReasonSent = route.request().postDataJSON()?.reason || '';
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'REJECTED' }) });
      });
      await openMockDetail(adminPage, makeCountDetail({ id: '902', countCode: 'KK000902', status: 'WAITING_APPROVAL' }), '902');

      await adminPage.locator('.btn-action-reject').click();
      const modal = adminPage.locator('.reject-modal-card');
      await expect(modal).toBeVisible();

      await modal.locator('textarea').fill('    ');
      await modal.locator('.btn-confirm-reject').click();
      await expect(adminPage.getByText('Vui lòng nhập lý do từ chối duyệt phiếu kiểm kê').first()).toBeVisible({ timeout: 5_000 });
      expect(rejectReasonSent).toBe('');

      await modal.locator('textarea').fill('  Đếm lại lô LOT-001  ');
      await modal.locator('.btn-confirm-reject').click();
      await expect(adminPage.getByText('Đã từ chối duyệt phiếu kiểm kê').first()).toBeVisible({ timeout: 6_000 });
      expect(rejectReasonSent).toBe('Đếm lại lô LOT-001');
    } finally {
      await adminCtx.close();
    }
  });

  test('TC-ST-E2E-042: Trạng thái COMPLETED hiện nút Xuất Biên Bản Excel & gọi /export', async () => {
    let exportHit = false;
    await page.route('**/api/inventory/counts/903/export**', (route) => {
      exportHit = true;
      return route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
        body: Buffer.from('PK\x03\x04mock-xlsx'),
      });
    });
    await openMockDetail(page, makeCountDetail({ id: '903', countCode: 'KK000903', status: 'COMPLETED' }), '903');
    await expect(page.locator('.btn-action-excel')).toBeVisible();
    await page.locator('.btn-action-excel').click();
    await page.waitForTimeout(400);
    expect(exportHit).toBe(true);
  });

  test('TC-ST-E2E-043: Trạng thái REJECTED hiện banner từ chối & PHẢI cho phép sửa lại số liệu (bắt bug isReadOnly = !isDraft)', async () => {
    await openMockDetail(
      page,
      makeCountDetail({ id: '904', countCode: 'KK000904', status: 'REJECTED', notes: '[Lý do: Đếm lại lô 1]' }),
      '904',
    );
    await expect(page.getByText('Phiếu kiểm kê đã bị Admin từ chối duyệt.')).toBeVisible();
    await expect(
      page.locator('.input-actual-qty').first(),
      'InventoryCountDetail.jsx đang đặt isReadOnly = !isDraft khiến phiếu REJECTED không thể chỉnh sửa lại!',
    ).toBeVisible({ timeout: 3_000 });
  });

  test('TC-ST-E2E-044: Nút In Phiếu không gây lỗi runtime JS', async () => {
    const errors: string[] = [];
    const onErr = (e: Error) => errors.push(e.message);
    page.on('pageerror', onErr);
    try {
      await openMockDetail(page, makeCountDetail());
      await page.evaluate(() => { window.open = () => null; });
      await page.locator('.btn-action-print').click();
      await page.waitForTimeout(200);
      expect(errors).toEqual([]);
    } finally {
      page.off('pageerror', onErr);
    }
  });

  test('TC-ST-E2E-045: Lỗi 404 (ID 999999999) hiển thị trạng thái lỗi & nút Quay lại danh sách', async () => {
    await page.goto('/inventory/counts/999999999', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.count-detail-error')).toBeVisible({ timeout: 20_000 });
    await page.locator('.count-detail-error .btn-back').click();
    await expect(page).toHaveURL(/\/inventory\/counts$/);
  });

  test('TC-ST-E2E-046: Chống XSS trong Ghi chú & Lý do giải trình', async () => {
    let dialogFired = false;
    const onDialog = () => { dialogFired = true; };
    page.on('dialog', onDialog);
    try {
      await openMockDetail(page, makeCountDetail({ notes: XSS_PAYLOAD }));
      await expect(page.locator('.doc-notes-banner')).toContainText(XSS_PAYLOAD);
      expect(dialogFired).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-ST-E2E-047: Nút Danh sách kiểm kê (Back) & F5 reload trên /inventory/counts/1 ổn định', async () => {
    await page.goto('/inventory/counts/1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1.doc-code')).toBeVisible({ timeout: 20_000 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1.doc-code')).toBeVisible({ timeout: 25_000 });
    await page.locator('.btn-back-nav').click();
    await expect(page).toHaveURL(/\/inventory\/counts$/);
  });

  test('TC-ST-E2E-048: Kiểm tra hardcode distributorId=1 — ACCOUNTANT NPP 2 gọi /inventory/counts/1 phải gửi distributorId=2', async ({ browser }) => {
    const ctx2 = await browser.newContext();
    const p2 = await ctx2.newPage();
    let requestedUrl = '';
    try {
      await uiLogin(p2, 'accountantDist2');
      p2.on('request', (req) => {
        if (req.url().includes('/api/inventory/counts/1')) requestedUrl = req.url();
      });
      await p2.goto('/inventory/counts/1', { waitUntil: 'domcontentloaded' });
      await p2.waitForTimeout(1500);
      expect(
        requestedUrl,
        'InventoryCountDetail.jsx đang hardcode getInventoryCountById(id, 1) thay vì lấy distributorId của NPP 2!',
      ).not.toContain('distributorId=1');
    } finally {
      await ctx2.close();
    }
  });
});

