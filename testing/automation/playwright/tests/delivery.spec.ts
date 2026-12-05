import { test, expect } from '../fixtures/auth.fixture';
import { DeliveryTripsPage } from '../pages/DeliveryTripsPage';
import { DELIVERY_DATA } from '../utils/test-data';

test.describe('Delivery & Logistics Module', () => {
  let tripsPage: DeliveryTripsPage;

  test.beforeEach(async ({ authenticatedPage }) => {
    tripsPage = new DeliveryTripsPage(authenticatedPage);
  });

  test.afterEach(async ({ shellPage }) => {
    await shellPage.closeModalIfOpen();
  });

  test('[TC-DEL-001] Hiển thị danh sách chuyến xe giao hàng', async () => {
    await tripsPage.goto();
    await expect(tripsPage.heading).toBeVisible();
    expect(await tripsPage.tableRows.count()).toBeGreaterThan(0);
  });

  test('[TC-DEL-002] Mở chi tiết chuyến xe và kiểm tra bản đồ + chứng từ', async ({ authenticatedPage }) => {
    await tripsPage.goto();
    const targetRow = tripsPage.tableRows.filter({ hasText: DELIVERY_DATA.sampleTripCode }).first();
    await targetRow.locator('a, button').first().click();
    await authenticatedPage.waitForLoadState('domcontentloaded');
    await expect(authenticatedPage.getByText(new RegExp(DELIVERY_DATA.sampleTripCode)).first()).toBeVisible({ timeout: 30_000 });
    await expect(authenticatedPage.getByText(new RegExp(DELIVERY_DATA.sampleDriverName)).first()).toBeVisible({ timeout: 20_000 });
    await expect(authenticatedPage.getByRole('button', { name: /In Phiếu Xuất Kho \(RPT002\)/i })).toBeVisible();
    await expect(authenticatedPage.getByRole('button', { name: /In Phiếu Giao Nhận \(RPT004\)/i })).toBeVisible();
    await expect(authenticatedPage.getByRole('button', { name: /In Bảng Kê Thu Tiền \(RPT006\)/i })).toBeVisible();
  });

  test('[TC-DEL-003] Validation khi Khởi Tạo Chuyến Xe bỏ trống trường bắt buộc', async ({ authenticatedPage, shellPage }) => {
    await tripsPage.goto();
    await tripsPage.createTripButton.click();
    const modal = shellPage.activeModal;
    await expect(modal).toBeVisible();

    const saveBtn = modal.getByRole('button', { name: /Lưu|Tạo|Khởi tạo/i }).last();
    await saveBtn.click();
    await authenticatedPage.waitForTimeout(300);
    await expect(modal).toBeVisible();
  });

  test('[TC-DEL-004] Kiểm tra hiển thị trạng thái VRP Engine trên trang chi tiết chuyến xe', async ({ authenticatedPage }) => {
    await authenticatedPage.goto('/logistics/delivery-trips/2', { waitUntil: 'networkidle' });
    await expect(authenticatedPage.getByText(/Bản đồ lộ trình giao hàng/i)).toBeVisible();
    const hasVrpBadge = await authenticatedPage.getByText(/VRP Engine/i).isVisible();
    expect(hasVrpBadge).toBe(true);
  });
});

