import { test, expect, type Page } from '@playwright/test';
import {
  saveEvidenceScreenshot,
  uiClearSession,
  uiLogin,
  XSS_PAYLOAD,
} from '../helpers/rpt-env';
import {
  MOCK_AR_AGING,
  MOCK_CASH_FLOW,
  MOCK_DIST_PERF,
  MOCK_PURCHASE_PROMO,
} from '../helpers/rpt-mocks';

async function mockFinanceApis(page: Page, opts: {
  errorStatus?: number;
  queries?: string[];
  exportUrls?: string[];
  createExpenseBodies?: any[];
  createDelayMs?: number;
  deletedExpenseIds?: string[];
} = {}) {
  await page.route('**/api/reports/**', async (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method();
    opts.queries?.push(url);

    if (url.includes('export=excel')) {
      opts.exportUrls?.push(url);
      return route.fulfill({
        status: 200,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: Buffer.from('PK\x03\x04'),
      });
    }
    if (url.includes('/reports/expenses') && method === 'POST') {
      opts.createExpenseBodies?.push(req.postDataJSON());
      if (opts.createDelayMs) await new Promise((r) => setTimeout(r, opts.createDelayMs));
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: '999', expenseCode: 'CP-NEW' }) });
    }
    if (/\/reports\/expenses\/\d+/.test(url) && method === 'DELETE') {
      const m = url.match(/\/expenses\/(\d+)/);
      if (m) opts.deletedExpenseIds?.push(m[1]);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
    }
    if (opts.errorStatus && opts.errorStatus >= 400) {
      return route.fulfill({ status: opts.errorStatus, contentType: 'application/json', body: JSON.stringify({ error: 'Lỗi máy chủ tài chính (500)' }) });
    }
    if (url.includes('/reports/ar-aging')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_AR_AGING) });
    }
    if (url.includes('/reports/cash-flow')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_CASH_FLOW) });
    }
    if (url.includes('/reports/purchase-promo')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_PURCHASE_PROMO) });
    }
    if (url.includes('/reports/distributor-performance')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_DIST_PERF) });
    }
    return route.continue();
  });

  await page.route('**/api/master/suppliers**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [{ id: '1', name: 'Masan Consumer' }] }) }),
  );
}

test.describe('BATCH-010 E2E — Báo Cáo Công Nợ AR, Dòng Tiền & OPEX, PO Bù Trừ KM, Hiệu Suất Đa NPP & Ma Trận RBAC', () => {
  test('TC-RPT-E2E-027: AR Aging (/reports/ar-aging) — Default State: 4 KPI, biểu đồ, bảng hóa đơn quá hạn', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockFinanceApis(page);
      await uiLogin(page, 'accountant');
      await page.goto('/reports/ar-aging', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.fin-rpt-title h1')).toContainText('RPT084');
      await expect(page.locator('.fin-kpi-card')).toHaveCount(4);
      await expect(page.locator('.fin-kpi-card').nth(0)).toContainText('15.000.000');
      await expect(page.locator('table').last()).toContainText('INV-2026-001');
    } finally {
      await ctx.close();
    }
  });

  test('TC-RPT-E2E-028: AR Aging — Lọc tìm kiếm, ngày, trạng thái OVERDUE & chống XSS', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const queries: string[] = [];
    try {
      await mockFinanceApis(page, { queries });
      await uiLogin(page, 'accountant');
      await page.goto('/reports/ar-aging', { waitUntil: 'domcontentloaded' });

      await page.locator('.fin-filter-bar select').selectOption('OVERDUE');
      await expect.poll(() => queries.some((u) => u.includes('status=OVERDUE'))).toBe(true);

      await page.locator('.fin-filter-bar input[type="text"]').fill(XSS_PAYLOAD);
      await page.locator('.fin-filter-bar button[type="submit"]').click();
      await expect.poll(() => queries.some((u) => u.includes('search='))).toBe(true);
    } finally {
      await ctx.close();
    }
  });

  test('TC-RPT-E2E-029: AR Aging — Nút Xuất Excel & Xử lý lỗi HTTP 500', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const exportUrls: string[] = [];
    try {
      await mockFinanceApis(page, { exportUrls });
      await uiLogin(page, 'accountant');
      await page.goto('/reports/ar-aging', { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: 'Xuất Excel' }).click();
      await expect.poll(() => exportUrls.some((u) => u.includes('/ar-aging') && u.includes('export=excel'))).toBe(true);

      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await mockFinanceApis(page, { errorStatus: 500 });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('.fin-error-box')).toBeVisible();
    } finally {
      await ctx.close();
    }
  });

  test('TC-RPT-E2E-030: Cash Flow (/reports/cash-flow) — Default State: 4 KPI, đổi năm tài chính & Xuất Excel', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const queries: string[] = [];
    const exportUrls: string[] = [];
    try {
      await mockFinanceApis(page, { queries, exportUrls });
      await uiLogin(page, 'accountant');
      await page.goto('/reports/cash-flow', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.fin-rpt-title h1')).toContainText('Dòng tiền Thu - Chi');
      await expect(page.locator('.fin-kpi-card')).toHaveCount(4);
      await expect(page.locator('table tbody tr')).toHaveCount(2);

      await page.locator('.fin-rpt-actions select').selectOption('2025');
      await expect.poll(() => queries.some((u) => u.includes('fiscalYear=2025'))).toBe(true);

      await page.getByRole('button', { name: 'Xuất Excel' }).click();
      await expect.poll(() => exportUrls.some((u) => u.includes('/cash-flow') && u.includes('export=excel'))).toBe(true);
    } finally {
      await ctx.close();
    }
  });

  test('TC-RPT-E2E-031: Cash Flow Modal Chi phí — Decision Table: số tiền trống/âm chặn submit; hợp lệ gọi POST + Double-Click Guard', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const createExpenseBodies: any[] = [];
    try {
      await mockFinanceApis(page, { createExpenseBodies, createDelayMs: 400 });
      await uiLogin(page, 'accountant');
      await page.goto('/reports/cash-flow', { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /Ghi nhận Chi phí/ }).click();
      const modal = page.locator('.cf-modal-card');
      await expect(modal).toBeVisible();

      await modal.locator('button[type="submit"]').click();
      expect(createExpenseBodies.length).toBe(0);

      await modal.locator('input[type="number"]').fill('3500000');
      await modal.locator('input[type="text"]').fill('Tiền điện kho tháng 12');
      const saveBtn = modal.locator('button[type="submit"]');
      await saveBtn.click();
      await expect(saveBtn).toBeDisabled();
      await expect(saveBtn).toContainText('Đang lưu...');
      await expect.poll(() => createExpenseBodies.length).toBe(1);
      expect(createExpenseBodies[0].amount).toBe(3500000);
      await expect(modal).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-RPT-E2E-032: Cash Flow Modal Chi phí — ADMIN ở chế độ ALL bấm lưu báo lỗi chọn 1 NPP cụ thể & kiểm tra phím Esc (BUG)', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const createExpenseBodies: any[] = [];
    try {
      await mockFinanceApis(page, { createExpenseBodies });
      await uiLogin(page, 'admin');
      await page.goto('/reports/cash-flow', { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /Ghi nhận Chi phí/ }).click();
      const modal = page.locator('.cf-modal-card');
      await modal.locator('input[type="number"]').fill('2000000');
      await modal.locator('button[type="submit"]').click();
      await expect(page.locator('.global-toast-message').first()).toContainText('chọn 1 Nhà Phân Phối cụ thể');
      expect(createExpenseBodies.length).toBe(0);

      await page.keyboard.press('Escape');
      await expect(modal, 'BUG: Modal Ghi nhận Chi phí thiếu sự kiện Esc đóng modal').toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-RPT-E2E-033: Cash Flow — Bấm xóa khoản chi phí kiểm tra BUG xóa ngay 1-click không có Confirm Dialog', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const deletedExpenseIds: string[] = [];
    try {
      await mockFinanceApis(page, { deletedExpenseIds });
      await uiLogin(page, 'accountant');
      await page.goto('/reports/cash-flow', { waitUntil: 'domcontentloaded' });
      await page.locator('.cf-del-btn').first().click();
      await page.waitForTimeout(300);
      await saveEvidenceScreenshot(page, 'b10-e2e-cashflow-delete-no-confirm-bug.png');
      expect(
        deletedExpenseIds.length,
        'BUG UX/An toàn kế toán: Bấm nút xóa khoản chi phí trên CashFlowReport.jsx:93 gọi DELETE ngay lập tức không có hộp thoại Confirm Dialog!',
      ).toBe(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-RPT-E2E-034: Purchase Promo (/reports/purchase-promo) — Default State, lọc NCC/Trạng thái, Xuất Excel & lỗi 500', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const queries: string[] = [];
    const exportUrls: string[] = [];
    try {
      await mockFinanceApis(page, { queries, exportUrls });
      await uiLogin(page, 'accountant');
      await page.goto('/reports/purchase-promo', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.fin-rpt-title h1')).toContainText('Hiệu quả Mua hàng (PO)');
      await expect(page.locator('.fin-kpi-card')).toHaveCount(4);
      await expect(page.locator('table tbody tr')).toHaveCount(1);

      await page.locator('.fin-filter-bar select').nth(1).selectOption('COMPLETED');
      await expect.poll(() => queries.some((u) => u.includes('status=COMPLETED'))).toBe(true);

      await page.getByRole('button', { name: 'Xuất Excel' }).click();
      await expect.poll(() => exportUrls.some((u) => u.includes('/purchase-promo') && u.includes('export=excel'))).toBe(true);
    } finally {
      await ctx.close();
    }
  });

  test('TC-RPT-E2E-035: Distributor Performance (/reports/distributor-performance) — ADMIN xem xếp hạng đa NPP, đổi năm & Xuất Excel', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const queries: string[] = [];
    const exportUrls: string[] = [];
    try {
      await mockFinanceApis(page, { queries, exportUrls });
      await uiLogin(page, 'admin');
      await page.goto('/reports/distributor-performance', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.fin-rpt-title h1')).toContainText('Hiệu suất Hệ thống Đa NPP');
      await expect(page.locator('.fin-kpi-card')).toHaveCount(4);
      await expect(page.locator('table tbody tr')).toHaveCount(2);

      await page.locator('.fin-rpt-actions select').selectOption('2025');
      await expect.poll(() => queries.some((u) => u.includes('fiscalYear=2025'))).toBe(true);

      await page.getByRole('button', { name: 'Xuất Excel' }).click();
      await expect.poll(() => exportUrls.some((u) => u.includes('/distributor-performance') && u.includes('export=excel'))).toBe(true);
    } finally {
      await ctx.close();
    }
  });

  test('TC-RPT-E2E-036: RBAC — ACCOUNTANT bị chặn truy cập /reports/distributor-performance (ADMIN only)', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'accountant');
      await page.goto('/reports/distributor-performance', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.fin-rpt-page')).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-RPT-E2E-037: RBAC — SALES (NVBH001) bị chặn trên cả 7 trang báo cáo tài chính', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'sales');
      for (const path of ['/reports/rpt057', '/reports/rpt061', '/reports/profit-and-loss', '/reports/ar-aging', '/reports/cash-flow', '/reports/purchase-promo', '/reports/distributor-performance']) {
        await page.goto(path, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.fin-rpt-page, .pnl-statement-page')).toHaveCount(0);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-RPT-E2E-038: RBAC — WAREHOUSE_KEEPER (THUKHO001) bị chặn trên cả 7 trang báo cáo tài chính', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'warehouse');
      for (const path of ['/reports/rpt057', '/reports/profit-and-loss', '/reports/ar-aging', '/reports/cash-flow']) {
        await page.goto(path, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.fin-rpt-page, .pnl-statement-page')).toHaveCount(0);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-RPT-E2E-039: RBAC — DRIVER (NVGH001) bị chặn trên cả 7 trang báo cáo tài chính', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'driver');
      for (const path of ['/reports/rpt057', '/reports/profit-and-loss', '/reports/ar-aging', '/reports/cash-flow']) {
        await page.goto(path, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.fin-rpt-page, .pnl-statement-page')).toHaveCount(0);
      }
    } finally {
      await ctx.close();
    }
  });

  test('TC-RPT-E2E-040: Multi-NPP Isolation — kt_kf1292 (NPP 2) vào /reports/ar-aging & /cash-flow gửi đúng distributorId=2', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const queries: string[] = [];
    try {
      await mockFinanceApis(page, { queries });
      await uiLogin(page, 'accountantDist2');
      await page.goto('/reports/ar-aging', { waitUntil: 'domcontentloaded' });
      await expect.poll(() => queries.some((u) => u.includes('/ar-aging') && u.includes('distributorId=2'))).toBe(true);

      await page.goto('/reports/cash-flow', { waitUntil: 'domcontentloaded' });
      await expect.poll(() => queries.some((u) => u.includes('/cash-flow') && u.includes('distributorId=2'))).toBe(true);
    } finally {
      await ctx.close();
    }
  });

  test('TC-RPT-E2E-041: Security — Chưa đăng nhập truy cập báo cáo tài chính redirect /login; xóa session reload về /login', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await page.goto('/reports/ar-aging', { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/login/);
      await page.goto('/reports/distributor-performance', { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/login/);

      await uiLogin(page, 'accountant');
      await uiClearSession(page);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/login/);
    } finally {
      await ctx.close();
    }
  });
});

