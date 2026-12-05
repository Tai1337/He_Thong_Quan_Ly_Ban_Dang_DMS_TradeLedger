import { test, expect } from '../fixtures/auth.fixture';
import { REPORT_ROUTES, SALES_ORDER_DATA } from '../utils/test-data';

test.describe('Dashboard, Operations & Financial Reports', () => {
  test('[TC-RPT-001] Tìm nhanh Ctrl+K điều hướng tới RPT057 và chuyển đổi NPP trên Header', async ({ authenticatedPage, shellPage }) => {
    await authenticatedPage.goto('/', { waitUntil: 'networkidle' });
    await shellPage.openQuickSearch('RPT057');
    await authenticatedPage.locator('.dms-search-modal-input').locator('..').locator('..').getByText(/RPT057/i).first().click();
    await authenticatedPage.waitForURL(/\/reports\/rpt057/, { timeout: 20_000 });
    await expect(authenticatedPage.getByRole('heading', { name: /RPT057/i }).first()).toBeVisible();

    await shellPage.selectDistributor(SALES_ORDER_DATA.nppTestValue);
    await expect(shellPage.distributorSelect).toHaveValue(SALES_ORDER_DATA.nppTestValue);
  });

  test('[TC-RPT-002] Lập tuyến bán hàng (MCP) và Biểu đồ tiến độ (Gantt) tải thành công', async ({ authenticatedPage }) => {
    await authenticatedPage.goto('/operations/calendar', { waitUntil: 'networkidle' });
    await expect(authenticatedPage.getByText(/Phân Luồng Bán Hàng/i)).toBeVisible();
    await authenticatedPage.getByRole('button', { name: /Theo nhân sự/i }).first().click();
    await authenticatedPage.getByRole('button', { name: /Lịch tuần/i }).first().click();

    await authenticatedPage.goto('/operations/gantt', { waitUntil: 'networkidle' });
    await expect(authenticatedPage.getByRole('heading', { name: /Biểu đồ Tiến độ Vận hành/i })).toBeVisible();
    await expect(authenticatedPage.getByText(/LỊCH TRÌNH VẬN HÀNH/i)).toBeVisible();
  });

  test('[TC-RPT-003] Báo cáo RPT057 và RPT061 tải bảng, biểu đồ và chuyển tab', async ({ authenticatedPage }) => {
    await authenticatedPage.goto('/reports/rpt057', { waitUntil: 'networkidle' });
    await expect(authenticatedPage.getByRole('heading', { name: /RPT057/i }).first()).toBeVisible();
    await authenticatedPage.getByRole('button', { name: /Theo Khách hàng \/ Đại lý/i }).click();
    await authenticatedPage.getByRole('button', { name: /Theo Nhân viên Bán hàng/i }).click();
    await authenticatedPage.getByRole('button', { name: /Theo Mặt hàng \(SKU\)/i }).click();

    await authenticatedPage.goto('/reports/rpt061', { waitUntil: 'networkidle' });
    await expect(authenticatedPage.getByRole('heading', { name: /RPT061/i }).first()).toBeVisible();
    expect(await authenticatedPage.locator('table tbody tr').count()).toBeGreaterThan(0);
  });

  test('[TC-RPT-004] Tất cả 5 báo cáo Tài chính tải thành công không có lỗi HTTP 4xx/5xx', async ({ authenticatedPage }) => {
    const failedApis: string[] = [];
    authenticatedPage.on('response', (res) => {
      if (res.url().includes('/api/') && res.status() >= 400) {
        failedApis.push(`${res.status()} ${res.url()}`);
      }
    });

    for (const rpt of REPORT_ROUTES) {
      await authenticatedPage.goto(rpt.path, { waitUntil: 'networkidle' });
      await expect(authenticatedPage.getByRole('heading', { name: rpt.heading }).first()).toBeVisible();
    }
    expect(failedApis).toEqual([]);
  });
});

