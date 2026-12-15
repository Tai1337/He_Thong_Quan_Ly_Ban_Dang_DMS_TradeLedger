import { test, expect } from '../fixtures/auth.fixture';
import { PurchaseOrdersPage } from '../pages/PurchaseOrdersPage';
import { SALES_ORDER_DATA } from '../utils/test-data';

test.describe('Purchase Orders & Receiving Module', () => {
  let poPage: PurchaseOrdersPage;

  test.beforeEach(async ({ authenticatedPage }) => {
    poPage = new PurchaseOrdersPage(authenticatedPage);
  });

  test('[TC-PO-001] Hiển thị danh sách PO và lọc theo trạng thái Chờ Admin duyệt', async ({ authenticatedPage }) => {
    await poPage.gotoList();
    await expect(poPage.heading).toBeVisible();
    const initialCount = await poPage.tableRows.count();
    expect(initialCount).toBeGreaterThan(0);

    await authenticatedPage.getByRole('button', { name: /Chờ Admin duyệt/i }).click();
    await authenticatedPage.waitForTimeout(400);
    expect(await poPage.tableRows.count()).toBeGreaterThan(0);

    await poPage.clearFilterButton.click();
    await authenticatedPage.waitForTimeout(400);
    expect(await poPage.tableRows.count()).toBe(initialCount);
  });

  test('[TC-PO-002] Mở chi tiết đơn PO và kiểm tra thông tin NCC, dòng hàng, lịch sử', async ({ authenticatedPage }) => {
    await poPage.gotoList();
    await poPage.tableRows.first().locator('a, button').first().click();
    await authenticatedPage.waitForLoadState('networkidle');
    await expect(authenticatedPage.getByText(/Danh sách mặt hàng đặt mua/i)).toBeVisible();
    await expect(authenticatedPage.getByText(/Lịch sử xử lý chứng từ/i)).toBeVisible();
  });

  test('[TC-PO-003] Business Logic: Lập PO khi Header chọn "Toàn hệ thống (ALL)" không được gây lỗi 500 BigInt', async ({ authenticatedPage, shellPage }) => {
    await shellPage.selectDistributor(SALES_ORDER_DATA.nppAllValue);
    const serverErrors: { status: number; url: string; body: string }[] = [];
    authenticatedPage.on('response', async (res) => {
      if (res.url().includes('/api/') && res.status() >= 500) {
        serverErrors.push({ status: res.status(), url: res.url(), body: await res.text().catch(() => '') });
      }
    });

    await poPage.gotoCreate();
    await authenticatedPage.waitForTimeout(1500);
    expect(serverErrors, `Phát hiện lỗi 500 từ API: ${JSON.stringify(serverErrors)}`).toHaveLength(0);
  });

  test('[TC-PO-004] Validation: Nút Lưu bản nháp và Lưu & Gửi Admin duyệt bị khóa khi 0 SKU', async ({ authenticatedPage, shellPage }) => {
    await shellPage.selectDistributor(SALES_ORDER_DATA.nppTestValue);
    await poPage.gotoCreate();
    await expect(poPage.saveDraftButton).toBeDisabled();
    await expect(poPage.submitApprovalButton).toBeDisabled();
  });

  test('[TC-PO-005] Nhập kho D+3 hiển thị danh sách chuyến xe INBOUND và bộ lọc', async ({ authenticatedPage }) => {
    await poPage.gotoReceiving();
    await expect(authenticatedPage.getByRole('heading', { name: /Nhập Kho Đặt Hàng/i })).toBeVisible();
    await expect(authenticatedPage.getByText(/INB-202611-9002/i)).toBeVisible();
    expect(await authenticatedPage.locator('table tbody tr').count()).toBeGreaterThan(0);
  });
});

