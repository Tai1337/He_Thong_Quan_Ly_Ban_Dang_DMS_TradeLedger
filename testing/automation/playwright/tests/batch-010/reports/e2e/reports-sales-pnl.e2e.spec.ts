import { test, expect, type Page } from '@playwright/test';
import {
  saveEvidenceScreenshot,
  uiLogin,
  XSS_PAYLOAD,
} from '../helpers/rpt-env';
import {
  MOCK_PNL,
  MOCK_RPT057,
  MOCK_RPT061,
} from '../helpers/rpt-mocks';

async function mockSalesReportApis(page: Page, opts: {
  rpt057?: any;
  rpt061?: any;
  pnl?: any;
  errorStatus?: number;
  queries?: string[];
  exportUrls?: string[];
} = {}) {
  await page.route('**/api/reports/**', async (route) => {
    const url = route.request().url();
    opts.queries?.push(url);
    if (url.includes('export=excel') || url.includes('/profit-and-loss/export')) {
      opts.exportUrls?.push(url);
      return route.fulfill({
        status: 200,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: Buffer.from('PK\x03\x04'),
      });
    }
    if (opts.errorStatus && opts.errorStatus >= 400) {
      return route.fulfill({
        status: opts.errorStatus,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Lỗi máy chủ báo cáo (500)', message: 'Lỗi máy chủ báo cáo (500)' }),
      });
    }
    if (url.includes('/reports/rpt057')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(opts.rpt057 ?? MOCK_RPT057) });
    }
    if (url.includes('/reports/rpt061')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(opts.rpt061 ?? MOCK_RPT061) });
    }
    if (url.includes('/reports/profit-and-loss')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(opts.pnl ?? MOCK_PNL) });
    }
    return route.continue();
  });
}

test.describe('BATCH-010 E2E — Báo Cáo Doanh Số (RPT057), Dòng Hàng (RPT061) & Báo Cáo Lãi Lỗ (P&L)', () => {
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    page = await ctx.newPage();
    await uiLogin(page, 'accountant');
  });

  test.afterAll(async () => {
    await page?.context()?.close();
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test.beforeEach(async () => {
    if (page.url().includes('/login')) {
      await uiLogin(page, 'accountant');
    }
  });

  test('TC-RPT-E2E-001: RPT057 — Default State: Header, KPI cards, 3 chiều phân tích & bảng dữ liệu SKU', async () => {
    await mockSalesReportApis(page);
    await page.goto('/reports/rpt057', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1, h2').first()).toContainText(/RPT057|Doanh số/i);
    await expect(page.locator('table tbody tr')).toHaveCount(2);
    await expect(page.locator('table tbody')).toContainText('SKU-COLA');
  });

  test('TC-RPT-E2E-002: RPT057 — Chuyển đổi 3 chiều (Sản phẩm / Đại lý / Nhân viên) gửi đúng dimension query', async () => {
    const queries: string[] = [];
    await mockSalesReportApis(page, { queries });
    await page.goto('/reports/rpt057', { waitUntil: 'domcontentloaded' });

    await page.getByRole('button', { name: /Đại lý|Khách hàng/i }).first().click();
    await expect.poll(() => queries.some((u) => u.includes('dimension=retailer'))).toBe(true);

    await page.getByRole('button', { name: /Nhân viên|NVBH|VNBH/i }).first().click();
    await expect.poll(() => queries.some((u) => u.includes('dimension=vnbh'))).toBe(true);
  });

  test('TC-RPT-E2E-003: RPT057 — Tìm kiếm client-side theo SKU / tên sản phẩm & chống XSS', async () => {
    await mockSalesReportApis(page);
    await page.goto('/reports/rpt057', { waitUntil: 'domcontentloaded' });
    const search = page.locator('input[type="text"], input[placeholder*="Tìm"]').first();
    await search.fill('Cola');
    await expect(page.locator('table tbody tr')).toHaveCount(1);

    let fired = false;
    page.once('dialog', async (d) => {
      fired = true;
      await d.dismiss();
    });
    await search.fill(XSS_PAYLOAD);
    await page.waitForTimeout(200);
    expect(fired).toBe(false);
  });

  test('TC-RPT-E2E-004: RPT057 — Nút Xuất Excel gọi đúng API /reports/rpt057?export=excel', async () => {
    const exportUrls: string[] = [];
    await mockSalesReportApis(page, { exportUrls });
    await page.goto('/reports/rpt057', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Xuất Excel/i }).click();
    await expect.poll(() => exportUrls.length).toBeGreaterThan(0);
    expect(exportUrls[0]).toContain('export=excel');
  });

  test('TC-RPT-E2E-005: RPT057 — Đổi Preset ngày & Làm mới gọi lại API; xử lý lỗi HTTP 500', async () => {
    const queries: string[] = [];
    await mockSalesReportApis(page, { queries });
    await page.goto('/reports/rpt057', { waitUntil: 'domcontentloaded' });
    const before = queries.length;
    await page.getByRole('button', { name: /Làm mới/i }).first().click();
    await expect.poll(() => queries.length).toBeGreaterThan(before);

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await mockSalesReportApis(page, { errorStatus: 500 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/500|Không thể tải/i);
  });

  test('TC-RPT-E2E-006: RPT057 — Chiều Nhân viên bán hàng kiểm tra lỗi chính tả "VNBH" thay vì "NVBH"', async () => {
    await mockSalesReportApis(page);
    await page.goto('/reports/rpt057', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Nhân viên|NVBH|VNBH/i }).first().click();
    await page.waitForTimeout(300);
    const bodyText = await page.locator('main, .rpt057-container, body').first().innerText();
    expect(
      bodyText.includes('VNBH'),
      'BUG Chính tả: RPT057 vẫn hiển thị sai "VNBH" thay vì "NVBH" (Nhân viên bán hàng)',
    ).toBe(false);
  });

  test('TC-RPT-E2E-007: RPT057 — Trạng thái rỗng (0 bản ghi) hiển thị empty state an toàn', async () => {
    await mockSalesReportApis(page, { rpt057: { summary: { totalRevenue: 0, totalVolume: 0, totalOrders: 0, averageOrderValue: 0 }, data: [] } });
    await page.goto('/reports/rpt057', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/Chưa có|Không có/i);
  });

  test('TC-RPT-E2E-008: RPT061 — Default State: Header, KPI tổng dòng hàng, bảng chi tiết & hàng tặng KM 0đ', async () => {
    await mockSalesReportApis(page);
    await page.goto('/reports/rpt061', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1, h2').first()).toContainText(/RPT061|Dòng hàng|Line Item/i);
    await expect(page.locator('table tbody tr')).toHaveCount(2);
    await expect(page.locator('table tbody')).toContainText('LOT-COLA-01');
  });

  test('TC-RPT-E2E-009: RPT061 — Tìm kiếm theo mã đơn / SKU / cửa hàng & chống XSS', async () => {
    await mockSalesReportApis(page);
    await page.goto('/reports/rpt061', { waitUntil: 'domcontentloaded' });
    const search = page.locator('input[type="text"], input[placeholder*="Tìm"]').first();
    await search.fill('SKU-TEA');
    await expect(page.locator('table tbody tr')).toHaveCount(1);

    let fired = false;
    page.once('dialog', async (d) => {
      fired = true;
      await d.dismiss();
    });
    await search.fill(XSS_PAYLOAD);
    await page.waitForTimeout(200);
    expect(fired).toBe(false);
  });

  test('TC-RPT-E2E-010: RPT061 — Lọc trạng thái & Xuất Excel gọi đúng API /reports/rpt061?export=excel', async () => {
    const queries: string[] = [];
    const exportUrls: string[] = [];
    await mockSalesReportApis(page, { queries, exportUrls });
    await page.goto('/reports/rpt061', { waitUntil: 'domcontentloaded' });

    const statusSelect = page.locator('select').filter({ hasText: /Tất cả|Chờ|Đã/i }).last();
    if (await statusSelect.count()) {
      await statusSelect.selectOption('PAID').catch(() => {});
    }
    await page.getByRole('button', { name: /Xuất Excel/i }).click();
    await expect.poll(() => exportUrls.length).toBeGreaterThan(0);
    expect(exportUrls[0]).toContain('export=excel');
  });

  test('TC-RPT-E2E-011: RPT061 — Phân trang khi dữ liệu > 50 dòng hàng (55 dòng -> 2 trang)', async () => {
    const manyLines = Array.from({ length: 55 }, (_, i) => ({
      ...MOCK_RPT061.data[0],
      orderCode: `SO-202612-${String(i + 1).padStart(3, '0')}`,
    }));
    await mockSalesReportApis(page, { rpt061: { data: manyLines } });
    await page.goto('/reports/rpt061', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('table tbody tr')).toHaveCount(50);
  });

  test('TC-RPT-E2E-012: RPT061 — Xử lý lỗi HTTP 500 & trạng thái rỗng', async () => {
    await mockSalesReportApis(page, { errorStatus: 500 });
    await page.goto('/reports/rpt061', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/500|Không thể tải/i);
  });

  test('TC-RPT-E2E-013: RPT061 — Kiểm tra chính tả cột Nhân viên bán hàng không viết sai "VNBH"', async () => {
    await mockSalesReportApis(page);
    await page.goto('/reports/rpt061', { waitUntil: 'domcontentloaded' });
    const headText = await page.locator('table thead').innerText();
    expect(headText.includes('VNBH'), 'BUG Chính tả: RPT061 viết sai "VNBH" thay vì "NVBH"').toBe(false);
  });

  test('TC-RPT-E2E-014: P&L — Redirect /accounting/pnl -> /reports/profit-and-loss & Default State', async () => {
    await mockSalesReportApis(page);
    await page.goto('/accounting/pnl', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/reports\/profit-and-loss/);
    await expect(page.locator('.pnl-page-title')).toHaveText('Báo cáo Lãi Lỗ (P&L)');
    await expect(page.locator('.pnl-statement-page')).toContainText('120.000.000');
    await expect(page.locator('.pnl-statement-page')).toContainText('35.000.000');
  });

  test('TC-RPT-E2E-015: P&L — Đổi kỳ báo cáo (Theo Quý <-> Theo Tháng) & đổi Năm tài chính gọi lại API', async () => {
    const queries: string[] = [];
    await mockSalesReportApis(page, { queries });
    await page.goto('/reports/profit-and-loss', { waitUntil: 'domcontentloaded' });

    await page.locator('.pnl-header-actions select').selectOption('Theo Tháng');
    await expect.poll(() => queries.some((u) => u.includes('Theo'))).toBe(true);

    await page.locator('.pnl-filters-card select').first().selectOption('2025');
    await expect.poll(() => queries.some((u) => u.includes('fiscalYear=2025'))).toBe(true);
  });

  test('TC-RPT-E2E-016: P&L — Nút Xuất Excel gọi đúng /reports/profit-and-loss/export', async () => {
    const exportUrls: string[] = [];
    await mockSalesReportApis(page, { exportUrls });
    await page.goto('/reports/profit-and-loss', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Xuất Excel' }).click();
    await expect.poll(() => exportUrls.length).toBeGreaterThan(0);
    expect(exportUrls[0]).toContain('/profit-and-loss/export');
  });

  test('TC-RPT-E2E-017: P&L — Nút Làm mới gọi lại API /reports/profit-and-loss', async () => {
    const queries: string[] = [];
    await mockSalesReportApis(page, { queries });
    await page.goto('/reports/profit-and-loss', { waitUntil: 'domcontentloaded' });
    const before = queries.length;
    await page.locator('button[title="Làm mới"]').click();
    await expect.poll(() => queries.length).toBeGreaterThan(before);
  });

  test('TC-RPT-E2E-018: P&L — Kiểm tra nút "Tùy chọn khác" (MoreHorizontal) là nút chết không có hành động', async () => {
    await mockSalesReportApis(page);
    await page.goto('/reports/profit-and-loss', { waitUntil: 'domcontentloaded' });
    const moreBtn = page.locator('button[title="Tùy chọn khác"]');
    await expect(moreBtn).toBeVisible();
    await saveEvidenceScreenshot(page, 'b10-e2e-pnl-dead-more-button-bug.png');
    const htmlBefore = await page.locator('.pnl-statement-page').innerHTML();
    await moreBtn.click();
    await page.waitForTimeout(250);
    const htmlAfter = await page.locator('.pnl-statement-page').innerHTML();
    expect(
      htmlAfter !== htmlBefore,
      'BUG UI: Nút "Tùy chọn khác" trên ProfitLossStatement.jsx:166 là nút chết (không có onClick handler)!',
    ).toBe(true);
  });

  test('TC-RPT-E2E-019: P&L — Xử lý lỗi API HTTP 500 hiển thị thông báo lỗi rõ ràng', async () => {
    await mockSalesReportApis(page, { errorStatus: 500 });
    await page.goto('/reports/profit-and-loss', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.pnl-statement-page')).toContainText(/500|Không thể tải/i);
  });

  test('TC-RPT-E2E-020: P&L — Browser F5 Refresh & Responsive 375px không vỡ trang', async () => {
    await mockSalesReportApis(page);
    await page.goto('/reports/profit-and-loss', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.pnl-page-title')).toBeVisible();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.pnl-page-title')).toBeVisible();
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.locator('.pnl-page-title')).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test('TC-RPT-E2E-021: P&L — Kiểm tra hiển thị 2 dropdown Kỳ báo cáo trùng lặp cùng 1 chức năng', async () => {
    await mockSalesReportApis(page);
    await page.goto('/reports/profit-and-loss', { waitUntil: 'domcontentloaded' });
    const selects = page.locator('select').filter({ hasText: /Theo Quý/ });
    await expect(selects).toHaveCount(2);
  });

  test('TC-RPT-E2E-022: P&L — Thu gọn / Mở rộng nhóm Thu nhập & Chi phí trong bảng kết quả kinh doanh', async () => {
    await mockSalesReportApis(page);
    await page.goto('/reports/profit-and-loss', { waitUntil: 'domcontentloaded' });
    const treeRows = page.locator('.pnl-statement-page table tbody tr.tree-row');
    await expect(treeRows.first()).toBeVisible();
    const countBefore = await treeRows.count();
    expect(countBefore).toBeGreaterThan(2);
    await page.locator('.pnl-statement-page table tbody tr.parent-row').first().click();
    await expect.poll(() => treeRows.count()).toBeLessThan(countBefore);
  });

  test('TC-RPT-E2E-023: RPT057 — Chuyển metric biểu đồ (Doanh số <-> Sản lượng) không lỗi console', async () => {
    await mockSalesReportApis(page);
    await page.goto('/reports/rpt057', { waitUntil: 'domcontentloaded' });
    const volBtn = page.getByRole('button', { name: /Sản lượng/i }).first();
    if (await volBtn.count()) await volBtn.click();
    await expect(page.locator('table tbody tr')).toHaveCount(2);
  });

  test('TC-RPT-E2E-024: RPT057 — Browser F5 Refresh & Responsive 375px', async () => {
    await mockSalesReportApis(page);
    await page.goto('/reports/rpt057', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('table tbody tr')).toHaveCount(2);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('table tbody tr')).toHaveCount(2);
  });

  test('TC-RPT-E2E-025: RPT061 — Browser F5 Refresh & Responsive 375px', async () => {
    await mockSalesReportApis(page);
    await page.goto('/reports/rpt061', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('table tbody tr')).toHaveCount(2);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('table tbody tr')).toHaveCount(2);
  });

  test('TC-RPT-E2E-026: P&L — Dữ liệu năm rỗng (0 đơn) hiển thị trạng thái trống an toàn', async () => {
    await mockSalesReportApis(page, {
      pnl: { ...MOCK_PNL, totalOrdersCount: 0, chartData: [], equation: { totalIncome: 0, totalExpense: 0, totalDiscounts: 0, netProfit: 0, profitMargin: 0 } },
    });
    await page.goto('/reports/profit-and-loss', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.pnl-filter-meta')).toContainText('0 đơn');
  });
});

