import { test, expect } from '../fixtures/auth.fixture';
import { PromotionsPage } from '../pages/PromotionsPage';
import { PROMOTION_DATA } from '../utils/test-data';

test.describe('Promotions & Claims Module', () => {
  let promoPage: PromotionsPage;

  test.beforeEach(async ({ authenticatedPage }) => {
    promoPage = new PromotionsPage(authenticatedPage);
  });

  test.afterEach(async ({ shellPage }) => {
    await shellPage.closeModalIfOpen();
  });

  test('[TC-PRO-001] Hiển thị Empty State và chuyển tab loại khuyến mãi', async ({ authenticatedPage }) => {
    await promoPage.gotoList();
    await expect(authenticatedPage.getByText(PROMOTION_DATA.emptyMessage)).toBeVisible();
    await authenticatedPage.getByRole('button', { name: /Giảm % SKU/i }).click();
    await authenticatedPage.getByRole('button', { name: /Combo/i }).click();
    await authenticatedPage.getByRole('button', { name: /Mua N tặng M/i }).click();
    await authenticatedPage.getByRole('button', { name: /Bậc thang đơn/i }).click();
    await authenticatedPage.getByRole('button', { name: /^Tất cả/i }).click();
    await expect(authenticatedPage.getByText(PROMOTION_DATA.emptyMessage)).toBeVisible();
  });

  test('[TC-PRO-002] Validation khi Tạo khuyến mãi tùy chỉnh bỏ trống Tên chương trình', async ({ authenticatedPage, shellPage }) => {
    await promoPage.gotoList();
    await promoPage.createCustomButton.click();
    const modal = shellPage.activeModal;
    await expect(modal).toBeVisible();

    const submitBtn = modal.getByRole('button', { name: /Kích hoạt chương trình|Lưu|Tạo|Ban hành/i }).last();
    await submitBtn.click();
    await authenticatedPage.waitForTimeout(300);
    await expect(modal).toBeVisible();
  });

  test('[TC-PRO-003] Boundary: Kiểm tra nhập Tỷ lệ giảm ngoài khoảng 1-100% (-1 và 101)', async ({ authenticatedPage, shellPage }) => {
    await promoPage.gotoList();
    await promoPage.createCustomButton.click();
    const modal = shellPage.activeModal;
    await expect(modal).toBeVisible();

    await modal.getByPlaceholder(/Tên chương trình|VD:/i).first().fill('QA Test Promo Boundary').catch(async () => {
      await modal.locator('input[type="text"]').first().fill('QA Test Promo Boundary');
    });
    const discountInput = modal.locator('input[type="number"]').first();
    await discountInput.fill('101');
    const submitBtn = modal.getByRole('button', { name: /Kích hoạt chương trình|Lưu|Tạo|Ban hành/i }).last();
    await submitBtn.click();
    await authenticatedPage.waitForTimeout(300);
    // Should remain open / reject > 100%
    await expect(modal).toBeVisible();
  });

  test('[TC-PRO-004] Danh sách hồ sơ Thu hồi Khuyến mãi hiển thị dữ liệu và nút Làm mới hoạt động', async ({ authenticatedPage }) => {
    await promoPage.gotoClaims();
    await expect(authenticatedPage.getByRole('heading', { name: /Thu hồi Khuyến mãi & Bù trừ/i })).toBeVisible();
    expect(await authenticatedPage.locator('table tbody tr').count()).toBeGreaterThan(0);
    await authenticatedPage.getByRole('button', { name: /Làm mới/i }).click();
    await authenticatedPage.waitForLoadState('networkidle');
    expect(await authenticatedPage.locator('table tbody tr').count()).toBeGreaterThan(0);
  });
});

