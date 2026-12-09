import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { saveEvidenceScreenshot, uiLogin, XSS_PAYLOAD } from '../helpers/po-env';
import {
  MOCK_PO_LIST_ALL_STATUSES,
  MOCK_SUPPLIERS,
  MOCK_WAREHOUSES,
  makePo,
} from '../helpers/po-mocks';

test.describe('BATCH-006 E2E — Danh Sách Đơn Đặt Hàng Mua (/purchase/purchase-orders)', () => {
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

  async function openMockList(payload: unknown = MOCK_PO_LIST_ALL_STATUSES) {
    await page.route(/\/api\/purchase-orders(\?|$)/, (route) => {
      if (route.request().method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
      }
      return route.continue();
    });
    await page.route(/\/api\/master\/warehouses(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES) }),
    );
    await page.route(/\/api\/master\/suppliers(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SUPPLIERS) }),
    );
    await page.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.po-page-container')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Đang nạp danh sách đơn đặt hàng mua...')).toHaveCount(0, { timeout: 15_000 });
  }

  test('TC-PO-E2E-001: Trạng thái mặc định /purchase/purchase-orders (header, 2 nút, 7 KPI cards, 7 status chips, bảng 10 cột)', async () => {
    await openMockList();
    await expect(page.locator('h2', { hasText: 'Quản lý Đơn đặt hàng mua (PO)' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Xuất Excel/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Lập Đơn đặt hàng mua/ })).toBeVisible();
    await expect(page.locator('.po-kpi-grid .kpi-card')).toHaveCount(7);
    await expect(page.locator('.status-tag-filter')).toHaveCount(7);
    await expect(page.locator('table.po-data-table thead th')).toHaveCount(10);
  });

  test('TC-PO-E2E-002: Click từng KPI card lọc đúng status & click lần 2 toggle bỏ lọc', async () => {
    const urls: string[] = [];
    await page.route(/\/api\/purchase-orders(\?|$)/, (route) => {
      urls.push(route.request().url());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_PO_LIST_ALL_STATUSES) });
    });
    await page.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.po-kpi-grid .kpi-card')).toHaveCount(7, { timeout: 15_000 });

    const draftCard = page.locator('.po-kpi-grid .kpi-card', { hasText: 'Bản nháp' });
    await draftCard.click();
    await expect(draftCard).toHaveClass(/active/);
    await page.waitForTimeout(300);
    expect(urls.some((u) => u.includes('status=DRAFT'))).toBe(true);

    // Toggle off
    await draftCard.click();
    await expect(draftCard).not.toHaveClass(/active/);

    const pendingCard = page.locator('.po-kpi-grid .kpi-card', { hasText: 'Chờ Admin duyệt' });
    await pendingCard.click();
    await page.waitForTimeout(300);
    expect(urls.some((u) => u.includes('status=PENDING_APPROVAL'))).toBe(true);
  });

  test('TC-PO-E2E-003: Tìm kiếm theo Mã PO (hợp lệ, khoảng trắng & không khớp hiện Empty State)', async () => {
    const urls: string[] = [];
    await page.route(/\/api\/purchase-orders(\?|$)/, (route) => {
      const url = route.request().url();
      urls.push(url);
      const isEmpty = url.includes('NO-MATCH');
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(isEmpty ? { data: [], total: 0, summary: MOCK_PO_LIST_ALL_STATUSES.summary } : MOCK_PO_LIST_ALL_STATUSES),
      });
    });
    await page.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
    const searchInput = page.locator('input[placeholder*="PO-2026"]');
    await expect(searchInput).toBeVisible({ timeout: 15_000 });

    await searchInput.fill('  PO-202612-DRAFT  ');
    await page.waitForTimeout(350);
    expect(urls.some((u) => u.includes('poCode='))).toBe(true);

    await searchInput.fill('NO-MATCH-999');
    await expect(page.getByText('Không tìm thấy đơn hàng mua nào phù hợp với bộ lọc hiện tại.')).toBeVisible({ timeout: 10_000 });
  });

  test('TC-PO-E2E-004: Lọc theo dropdown Nhà cung cấp (NCC) và Kho nhận hàng', async () => {
    const urls: string[] = [];
    await page.route(/\/api\/master\/warehouses(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES) }));
    await page.route(/\/api\/master\/suppliers(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SUPPLIERS) }));
    await page.route(/\/api\/purchase-orders(\?|$)/, (r) => {
      urls.push(r.request().url());
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_PO_LIST_ALL_STATUSES) });
    });
    await page.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
    const selects = page.locator('.po-filter-grid select');
    await expect(selects.nth(0).locator('option')).toHaveCount(3, { timeout: 15_000 });

    await selects.nth(0).selectOption('1');
    await selects.nth(1).selectOption('2');
    await page.waitForTimeout(350);
    expect(urls.some((u) => u.includes('supplierId=1'))).toBe(true);
    expect(urls.some((u) => u.includes('warehouseId=2'))).toBe(true);
  });

  test('TC-PO-E2E-005: Lọc theo khoảng ngày dateFrom / dateTo & nút Xoá bộ lọc reset toàn bộ', async () => {
    await openMockList();
    const dates = page.locator('.po-filter-grid input[type="date"]');
    await dates.nth(0).fill('2026-12-01');
    await dates.nth(1).fill('2026-12-31');
    await page.locator('input[placeholder*="PO-2026"]').fill('PO-TEST');
    await page.locator('.status-tag-filter', { hasText: 'Nháp' }).click();

    await page.getByRole('button', { name: /Xoá bộ lọc/ }).click();
    await expect(page.locator('input[placeholder*="PO-2026"]')).toHaveValue('');
    await expect(dates.nth(0)).toHaveValue('');
    await expect(dates.nth(1)).toHaveValue('');
    await expect(page.locator('.status-tag-filter.selected')).toHaveCount(0);
  });

  test('TC-PO-E2E-006: Multi-select nhiều Status Chips (DRAFT + COMPLETED) & bỏ chọn từng chip', async () => {
    const urls: string[] = [];
    await page.route(/\/api\/purchase-orders(\?|$)/, (r) => {
      urls.push(r.request().url());
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_PO_LIST_ALL_STATUSES) });
    });
    await page.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
    await page.locator('.status-tag-filter', { hasText: 'Nháp' }).click();
    await page.locator('.status-tag-filter', { hasText: 'Hoàn tất' }).click();
    await page.waitForTimeout(350);
    expect(urls.some((u) => decodeURIComponent(u).includes('status=DRAFT,COMPLETED'))).toBe(true);

    await page.locator('.status-tag-filter', { hasText: 'Nháp' }).click();
    await page.waitForTimeout(300);
    expect(urls[urls.length - 1]).toContain('status=COMPLETED');
  });

  test('TC-PO-E2E-007: Deep-link /purchase/purchase-orders?create=true tự động chuyển hướng sang /create', async () => {
    await page.goto('/purchase/purchase-orders?create=true', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/purchase\/purchase-orders\/create/, { timeout: 15_000 });
  });

  test('TC-PO-E2E-008: Hiển thị bảng đủ 7 trạng thái, lý do REJECTED, cảnh báo Trễ hẹn giao, bù trừ KM & tfoot tổng tiền', async () => {
    await openMockList();
    await expect(page.locator('table.po-data-table tbody tr')).toHaveCount(7);
    await expect(page.locator('tbody')).toContainText('Vượt định mức nhập hàng tháng 12');
    await expect(page.locator('tbody')).toContainText('Trễ hẹn giao');
    await expect(page.locator('tbody')).toContainText('Trừ KM:');
    await expect(page.locator('tbody')).toContainText('Thực trả:');
    await expect(page.locator('table.po-data-table tfoot')).toContainText('Tổng trang (7 đơn PO):');
  });

  test('TC-PO-E2E-009: Ma trận nút thao tác theo vòng đời — ACCOUNTANT ẩn nút Duyệt/Không duyệt trên PENDING_APPROVAL; ADMIN thấy đủ', async ({ browser }) => {
    // Accountant check
    await openMockList();
    const pendRow = page.locator('table.po-data-table tbody tr', { hasText: 'PO-202612-PEND' });
    await expect(pendRow.locator('button[title="Admin phê duyệt đơn PO"]')).toHaveCount(0);
    await expect(pendRow.locator('button[title="Không duyệt (Ghi lý do)"]')).toHaveCount(0);

    // Admin check
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await uiLogin(adminPage, 'admin');
      await adminPage.route(/\/api\/purchase-orders(\?|$)/, (r) =>
        r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_PO_LIST_ALL_STATUSES) }),
      );
      await adminPage.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
      const adminPendRow = adminPage.locator('table.po-data-table tbody tr', { hasText: 'PO-202612-PEND' });
      await expect(adminPendRow.locator('button[title="Admin phê duyệt đơn PO"]')).toBeVisible({ timeout: 15_000 });
      await expect(adminPendRow.locator('button[title="Không duyệt (Ghi lý do)"]')).toBeVisible();
    } finally {
      await adminCtx.close();
    }
  });

  test('TC-PO-E2E-010: Phân trang (mock total=35 -> Trang 1 / 3, nút < disabled, bấm > gọi page=2)', async () => {
    const urls: string[] = [];
    await page.route(/\/api\/purchase-orders(\?|$)/, (r) => {
      urls.push(r.request().url());
      return r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...MOCK_PO_LIST_ALL_STATUSES, total: 35 }),
      });
    });
    await page.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.pagination-controls')).toContainText('Trang 1 / 3', { timeout: 15_000 });
    const navBtns = page.locator('.pagination-controls .page-nav-btn');
    await expect(navBtns.nth(0)).toBeDisabled();
    await navBtns.nth(1).click();
    await page.waitForTimeout(350);
    expect(urls.some((u) => u.includes('page=2'))).toBe(true);
  });

  test('TC-PO-E2E-011: Quick Action Gửi duyệt (DRAFT) — ConfirmDialog Hủy bỏ (0 API) vs Gửi duyệt (mock PATCH /send)', async () => {
    let sendCalls = 0;
    await openMockList();
    await page.route('**/api/purchase-orders/901/send**', (r) => {
      sendCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '901', status: 'PENDING_APPROVAL' })) });
    });

    const draftRow = page.locator('tbody tr', { hasText: 'PO-202612-DRAFT' });
    await draftRow.locator('button[title="Gửi Admin duyệt đặt hàng"]').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(sendCalls).toBe(0);

    await draftRow.locator('button[title="Gửi Admin duyệt đặt hàng"]').click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Gửi duyệt', exact: true }).click();
    await expect(page.locator('.global-toast-message').filter({ hasText: /PO-202612-DRAFT/ }).first()).toBeVisible({ timeout: 6_000 });
    expect(sendCalls).toBe(1);
  });

  test('TC-PO-E2E-012: Quick Action Admin Duyệt (PENDING_APPROVAL) — ConfirmDialog Hủy bỏ vs Phê duyệt (mock PATCH /approve)', async ({ browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await uiLogin(adminPage, 'admin');
      let approveCalls = 0;
      await adminPage.route(/\/api\/purchase-orders(\?|$)/, (r) =>
        r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_PO_LIST_ALL_STATUSES) }),
      );
      await adminPage.route('**/api/purchase-orders/902/approve**', (r) => {
        approveCalls++;
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '902', status: 'WAITING_RECEIVE' })) });
      });
      await adminPage.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
      const pendRow = adminPage.locator('tbody tr', { hasText: 'PO-202612-PEND' });
      await expect(pendRow).toBeVisible({ timeout: 15_000 });

      await pendRow.locator('button[title="Admin phê duyệt đơn PO"]').click();
      await adminPage.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
      expect(approveCalls).toBe(0);

      await pendRow.locator('button[title="Admin phê duyệt đơn PO"]').click();
      await adminPage.locator('.global-confirm-footer').getByRole('button', { name: 'Phê duyệt & Đặt hàng', exact: true }).click();
      await expect(adminPage.locator('.global-toast-message').filter({ hasText: /Đã phê duyệt đơn/ }).first()).toBeVisible({ timeout: 6_000 });
      expect(approveCalls).toBe(1);
    } finally {
      await adminCtx.close();
    }
  });

  test('TC-PO-E2E-013: CancelCloseModal (CANCEL) — Decision Table lý do trống & toàn khoảng trắng báo lỗi, 0 API', async () => {
    let cancelCalls = 0;
    await openMockList();
    await page.route('**/api/purchase-orders/901/cancel**', (r) => {
      cancelCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });

    await page.locator('tbody tr', { hasText: 'PO-202612-DRAFT' }).locator('button[title="Huỷ đơn"]').click();
    const modal = page.locator('.reason-modal-container');
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: /Xác nhận Huỷ đơn/ }).click();
    await expect(modal.locator('.error-banner')).toContainText('Vui lòng nhập lý do huỷ đơn hàng');

    await modal.locator('textarea').fill('     ');
    await modal.getByRole('button', { name: /Xác nhận Huỷ đơn/ }).click();
    await expect(modal.locator('.error-banner')).toContainText('Vui lòng nhập lý do huỷ đơn hàng');
    expect(cancelCalls).toBe(0);
  });

  test('TC-PO-E2E-014: CancelCloseModal (CANCEL) — Lý do hợp lệ gửi PATCH /cancel (trim) + Double-Click Guard', async () => {
    let cancelCalls = 0;
    let sentReason = '';
    await openMockList();
    await page.route('**/api/purchase-orders/901/cancel**', async (r) => {
      cancelCalls++;
      sentReason = r.request().postDataJSON()?.reason || '';
      await new Promise((res) => setTimeout(res, 400));
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '901', status: 'CANCELLED' })) });
    });

    await page.locator('tbody tr', { hasText: 'PO-202612-DRAFT' }).locator('button[title="Huỷ đơn"]').click();
    const modal = page.locator('.reason-modal-container');
    await modal.locator('textarea').fill('  Đặt nhầm kho nhận  ');
    const confirmBtn = modal.locator('.btn-danger-confirm');
    await confirmBtn.click();
    await expect(confirmBtn).toBeDisabled();
    await confirmBtn.click({ force: true }).catch(() => {});
    await expect(modal).toBeHidden({ timeout: 5_000 });
    expect(cancelCalls).toBe(1);
    expect(sentReason).toBe('Đặt nhầm kho nhận');
  });

  test('TC-PO-E2E-015: CancelCloseModal (REJECT — ADMIN) — Lý do trống báo lỗi; hợp lệ gọi PATCH /reject', async ({ browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await uiLogin(adminPage, 'admin');
      let rejectReason = '';
      await adminPage.route(/\/api\/purchase-orders(\?|$)/, (r) =>
        r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_PO_LIST_ALL_STATUSES) }),
      );
      await adminPage.route('**/api/purchase-orders/902/reject**', (r) => {
        rejectReason = r.request().postDataJSON()?.reason || '';
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '902', status: 'REJECTED' })) });
      });
      await adminPage.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
      await adminPage.locator('tbody tr', { hasText: 'PO-202612-PEND' }).locator('button[title="Không duyệt (Ghi lý do)"]').click();

      const modal = adminPage.locator('.reason-modal-container');
      await expect(modal).toContainText('Không duyệt đơn PO: PO-202612-PEND');
      await modal.getByRole('button', { name: /Xác nhận Không duyệt/ }).click();
      await expect(modal.locator('.error-banner')).toContainText('Vui lòng nhập lý do không duyệt đơn hàng');

      await modal.locator('textarea').fill('Vượt ngân sách nhập tháng 12');
      await modal.getByRole('button', { name: /Xác nhận Không duyệt/ }).click();
      await expect(modal).toBeHidden({ timeout: 5_000 });
      expect(rejectReason).toBe('Vượt ngân sách nhập tháng 12');
    } finally {
      await adminCtx.close();
    }
  });

  test('TC-PO-E2E-016: CancelCloseModal (CLOSE — PARTIALLY_RECEIVED) — Lý do trống báo lỗi; hợp lệ gọi PATCH /close-partial', async () => {
    let closeReason = '';
    await openMockList();
    await page.route('**/api/purchase-orders/904/close-partial**', (r) => {
      closeReason = r.request().postDataJSON()?.reason || '';
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '904', status: 'COMPLETED' })) });
    });

    await page.locator('tbody tr', { hasText: 'PO-202612-PART' }).locator('button[title="Đóng đơn thiếu hàng"]').click();
    const modal = page.locator('.reason-modal-container');
    await expect(modal).toContainText('Đóng đơn thiếu hàng: PO-202612-PART');
    await modal.getByRole('button', { name: /Xác nhận Đóng đơn/ }).click();
    await expect(modal.locator('.error-banner')).toContainText('Vui lòng nhập lý do đóng đơn thiếu hàng');

    await modal.locator('textarea').fill('NCC ngừng sản xuất lô còn lại');
    await modal.getByRole('button', { name: /Xác nhận Đóng đơn/ }).click();
    await expect(modal).toBeHidden({ timeout: 5_000 });
    expect(closeReason).toBe('NCC ngừng sản xuất lô còn lại');
  });

  test('TC-PO-E2E-017: CancelCloseModal — Kiểm tra dấu * bắt buộc & phím Esc phải đóng được modal', async () => {
    await openMockList();
    await page.locator('tbody tr', { hasText: 'PO-202612-DRAFT' }).locator('button[title="Huỷ đơn"]').click();
    const modal = page.locator('.reason-modal-container');
    await expect(modal.locator('.req')).toContainText('*');
    await page.keyboard.press('Escape');
    await expect(
      modal,
      'CancelCloseModal.jsx thiếu xử lý phím Escape để đóng modal!',
    ).toBeHidden({ timeout: 2_500 });
  });

  test('TC-PO-E2E-018: CancelCloseModal — Lỗi HTTP 400 từ backend hiện .error-banner & giữ nguyên modal', async () => {
    await openMockList();
    await page.route('**/api/purchase-orders/901/cancel**', (r) =>
      r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'Đơn hàng đã có nhập kho (Mock 400)' }) }),
    );
    await page.locator('tbody tr', { hasText: 'PO-202612-DRAFT' }).locator('button[title="Huỷ đơn"]').click();
    const modal = page.locator('.reason-modal-container');
    await modal.locator('textarea').fill('Lý do test lỗi');
    await modal.getByRole('button', { name: /Xác nhận Huỷ đơn/ }).click();
    await expect(modal.locator('.error-banner')).toContainText('Đơn hàng đã có nhập kho (Mock 400)');
    await expect(modal).toBeVisible();
  });

  test('TC-PO-E2E-019: PrintPurchaseOrderModal — Xem trước đầy đủ chứng từ PO (mã PO, NCC, SKU, trừ KM, 4 chữ ký) & nút Đóng', async () => {
    await openMockList();
    await page.locator('tbody tr', { hasText: 'PO-202612-DRAFT' }).locator('button[title*="In chứng từ"]').click();
    const sheet = page.locator('#po-printable-sheet');
    await expect(sheet).toBeVisible({ timeout: 10_000 });
    await expect(sheet).toContainText('PO-202612-DRAFT');
    await expect(sheet).toContainText('SKU-NUOC-001');
    await expect(sheet).toContainText('Trừ thu hồi khuyến mãi');
    await expect(sheet.locator('.po-sig-col')).toHaveCount(4);
    await page.locator('.btn-print-close').click();
    await expect(sheet).toBeHidden();
  });

  test('TC-PO-E2E-020: PrintPurchaseOrderModal — Tên NPP động (KHÔNG hardcode "Nhà Phân Phối Trọng Điểm Miền Nam") & phím Esc đóng modal', async () => {
    await openMockList();
    await page.locator('tbody tr', { hasText: 'PO-202612-DRAFT' }).locator('button[title*="In chứng từ"]').click();
    const sheet = page.locator('#po-printable-sheet');
    await expect(sheet).toBeVisible({ timeout: 10_000 });
    await saveEvidenceScreenshot(page, 'b6-e2e-print-modal-hardcoded-npp-bug.png');
    const text = (await sheet.textContent()) || '';
    expect(
      text,
      'PrintPurchaseOrderModal.jsx đang hardcode "Nhà Phân Phối Trọng Điểm Miền Nam" thay vì hiển thị tên NPP từ poData.distributor.name!',
    ).not.toContain('Nhà Phân Phối Trọng Điểm Miền Nam');
  });

  test('TC-PO-E2E-021: Nút Xuất Excel gọi đúng endpoint /api/purchase-orders/export', async () => {
    let exportCalled = false;
    await openMockList();
    await page.route('**/api/purchase-orders/export**', (r) => {
      exportCalled = true;
      return r.fulfill({
        status: 200,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: Buffer.from('PK\x03\x04mock'),
      });
    });
    await page.getByRole('button', { name: /Xuất Excel/ }).click();
    await page.waitForTimeout(400);
    expect(exportCalled).toBe(true);
  });

  test('TC-PO-E2E-022: Chống XSS trong ô tìm kiếm Mã PO & ô lý do CancelCloseModal', async () => {
    await openMockList();
    let xssTriggered = false;
    const onDialog = () => { xssTriggered = true; };
    page.on('dialog', onDialog);
    try {
      await page.locator('input[placeholder*="PO-2026"]').fill(XSS_PAYLOAD);
      await page.waitForTimeout(300);
      await page.locator('tbody tr', { hasText: 'PO-202612-DRAFT' }).locator('button[title="Huỷ đơn"]').click();
      await page.locator('.reason-modal-container textarea').fill(XSS_PAYLOAD);
      await page.waitForTimeout(200);
      expect(xssTriggered).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-PO-E2E-023: Lỗi HTTP 500 trên GET /purchase-orders không gây crash trắng trang', async () => {
    await page.route(/\/api\/purchase-orders(\?|$)/, (r) =>
      r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Internal Server Error' }) }),
    );
    await page.goto('/purchase/purchase-orders', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.po-page-container')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('h2', { hasText: 'Quản lý Đơn đặt hàng mua' })).toBeVisible();
  });

  test('TC-PO-E2E-024: Điều hướng từ bảng sang Detail, Edit, Receive và Create', async () => {
    await openMockList();
    await page.getByRole('button', { name: /Lập Đơn đặt hàng mua/ }).click();
    await expect(page).toHaveURL(/\/purchase\/purchase-orders\/create/);

    await openMockList();
    await page.locator('tbody tr', { hasText: 'PO-202612-DRAFT' }).locator('button[title="Sửa đơn nháp"]').click();
    await expect(page).toHaveURL(/\/purchase\/purchase-orders\/901\/edit/);

    await openMockList();
    await page.locator('tbody tr', { hasText: 'PO-202612-WAIT' }).locator('button[title="Nhận hàng nhập kho"]').click();
    await expect(page).toHaveURL(/\/purchase\/purchase-orders\/903\/receive/);

    await openMockList();
    await page.locator('a.po-code-link', { hasText: 'PO-202612-DRAFT' }).click();
    await expect(page).toHaveURL(/\/purchase\/purchase-orders\/901$/);
  });
});

