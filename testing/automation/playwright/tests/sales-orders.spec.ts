import { test, expect } from '../fixtures/auth.fixture';
import { SalesOrdersPage } from '../pages/SalesOrdersPage';
import { SALES_ORDER_DATA } from '../utils/test-data';

test.describe('Sales Orders Module', () => {
  let soPage: SalesOrdersPage;

  test.beforeEach(async ({ authenticatedPage }) => {
    soPage = new SalesOrdersPage(authenticatedPage);
  });

  test.afterEach(async ({ shellPage }) => {
    await shellPage.closeModalIfOpen();
  });

  test('[TC-SO-001] Hiển thị danh sách Đơn bán hàng và các thẻ KPI', async ({ authenticatedPage }) => {
    await soPage.goto();
    await expect(soPage.heading).toBeVisible();
    await expect(authenticatedPage.getByText('Tổng đơn')).toBeVisible();
    const count = await soPage.tableRows.count();
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(10);
  });

  test('[TC-SO-002] Lọc theo tab Đủ tồn / Thiếu tồn và tìm kiếm theo mã SO', async ({ authenticatedPage }) => {
    await soPage.goto();
    await authenticatedPage.getByRole('button', { name: 'Đủ tồn', exact: true }).click();
    await authenticatedPage.waitForTimeout(400);
    await authenticatedPage.getByRole('button', { name: 'Thiếu tồn', exact: true }).click();
    await authenticatedPage.waitForTimeout(400);
    await authenticatedPage.getByRole('button', { name: /^Tất cả \(/i }).click();

    await soPage.searchCodeInput.fill(SALES_ORDER_DATA.searchKeywordExisting);
    const searchResp = authenticatedPage.waitForResponse((res) => res.url().includes('/api/sales-orders') && res.status() === 200);
    await soPage.searchButton.click();
    await searchResp;
    await expect(soPage.tableRows.first()).toBeVisible({ timeout: 15_000 });
    const filteredCount = await soPage.tableRows.count();
    expect(filteredCount).toBeGreaterThan(0);

    const clearResp = authenticatedPage.waitForResponse((res) => res.url().includes('/api/sales-orders') && res.status() === 200);
    await soPage.clearFilterButton.click();
    await clearResp;
    expect(await soPage.tableRows.count()).toBeGreaterThan(0);
  });

  test('[TC-SO-003] Tìm kiếm mã đơn SO không tồn tại hiển thị Empty State an toàn', async ({ authenticatedPage }) => {
    await soPage.goto();
    await soPage.searchCodeInput.fill(SALES_ORDER_DATA.searchKeywordNonExistent);
    await soPage.searchButton.click();
    await authenticatedPage.waitForLoadState('networkidle');
    await authenticatedPage.waitForTimeout(500);
    await expect(soPage.heading).toBeVisible();
    const rowCount = await soPage.tableRows.count();
    const emptyTextVisible = await authenticatedPage.getByText(/Không có|Không tìm thấy|0 đơn/i).first().isVisible().catch(() => false);
    expect(rowCount === 0 || emptyTextVisible).toBe(true);
  });

  test('[TC-SO-004] Phân trang và thay đổi số dòng hiển thị trên danh sách SO', async ({ authenticatedPage }) => {
    await soPage.goto();
    await expect(authenticatedPage.getByText(/Trang 1 \//i)).toBeVisible();
    await soPage.nextPageButton.click();
    await expect(authenticatedPage.getByText(/Trang 2 \//i)).toBeVisible();
    await soPage.prevPageButton.click();
    await expect(authenticatedPage.getByText(/Trang 1 \//i)).toBeVisible();

    await soPage.pageSizeSelect.selectOption('20');
    await expect(soPage.tableRows.nth(10)).toBeVisible({ timeout: 20_000 });
    expect(await soPage.tableRows.count()).toBeGreaterThan(10);
  });

  test('[TC-SO-005] Validation khi tạo đơn SO (BH_BM1) nhưng chưa chọn sản phẩm', async ({ authenticatedPage }) => {
    await soPage.goto(true);
    await expect(authenticatedPage.getByText(/Tạo Đơn Đặt Hàng Bán/i)).toBeVisible();
    await authenticatedPage.getByRole('button', { name: /Lưu Đơn Hàng \(BH_BM1\)/i }).click();
    await expect(authenticatedPage.getByText(SALES_ORDER_DATA.emptyProductError)).toBeVisible();
  });

  test('[TC-SO-006] Boundary: Kiểm tra nhập số lượng 0 và -1 khi tạo đơn SO (BH_BM1)', async ({ authenticatedPage }) => {
    await soPage.goto(true);
    const modal = authenticatedPage.locator('.create-order-modal-container');
    await expect(modal).toBeVisible();
    const qtyInput = modal.locator('input[type="number"]').first();

    await qtyInput.fill('0');
    await authenticatedPage.getByRole('button', { name: /Lưu Đơn Hàng \(BH_BM1\)/i }).click();
    const zeroInvalid = await qtyInput.evaluate((el: HTMLInputElement) => !el.checkValidity());
    expect(zeroInvalid).toBe(true);

    await qtyInput.fill('-1');
    await authenticatedPage.getByRole('button', { name: /Lưu Đơn Hàng \(BH_BM1\)/i }).click();
    const negInvalid = await qtyInput.evaluate((el: HTMLInputElement) => !el.checkValidity());
    expect(negInvalid).toBe(true);
  });

  test('[TC-SO-007] UI: Kiểm tra thêm dòng sản phẩm và cột "Thành tiền" không bị cắt chữ trong modal BH_BM1', async ({ authenticatedPage }) => {
    await soPage.goto(true);
    const modal = authenticatedPage.locator('.create-order-modal-container');
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: /Thêm sản phẩm/i }).click();
    expect(await modal.locator('input[type="number"]').count()).toBeGreaterThanOrEqual(4);

    // Check horizontal overflow inside modal table container
    const hasOverflow = await modal.evaluate((m) => {
      const th = Array.from(m.querySelectorAll('th, div')).find((el) => el.textContent?.trim() === 'Thành tiền');
      if (!th) return true;
      const rect = th.getBoundingClientRect();
      const modalRect = m.getBoundingClientRect();
      return rect.right > modalRect.right + 1 || th.scrollWidth > th.clientWidth + 1;
    });
    expect(hasOverflow, 'Cột "Thành tiền" trong modal Tạo SO bị tràn/cắt khỏi khung hiển thị').toBe(false);
  });

  test('[TC-SO-008] Business Logic: Mở chi tiết SO khi Header đang chọn "Toàn hệ thống (Tất cả NPP)"', async ({ authenticatedPage, shellPage }) => {
    await shellPage.selectDistributor(SALES_ORDER_DATA.nppAllValue);
    await soPage.goto();
    await soPage.openFirstOrderDetail();
    const errorVisible = await authenticatedPage.getByText(/Cannot convert ALL to a BigInt/i).isVisible().catch(() => false);
    expect(errorVisible, 'Lỗi "Cannot convert ALL to a BigInt" khi xem chi tiết SO ở chế độ Tất cả NPP').toBe(false);
    await expect(authenticatedPage.getByText(/CHI TIẾT ĐƠN BÁN HÀNG/i)).toBeVisible();
  });

  test('[TC-SO-009] Chi tiết SO theo NPP-TEST và kiểm tra bảng sản phẩm không bị tràn ngang', async ({ authenticatedPage, shellPage }) => {
    await shellPage.selectDistributor(SALES_ORDER_DATA.nppTestValue);
    await soPage.goto();
    await soPage.openFirstOrderDetail();
    await expect(authenticatedPage.getByText(/CHI TIẾT ĐƠN BÁN HÀNG/i)).toBeVisible();

    const tableClipped = await authenticatedPage.evaluate(() => {
      const tbl = document.querySelector('table');
      if (!tbl || !tbl.parentElement) return false;
      return tbl.scrollWidth > tbl.parentElement.clientWidth + 2;
    });
    expect(tableClipped, 'Bảng danh sách sản phẩm trong Chi tiết SO bị tràn ngang và cắt mất cột phải').toBe(false);
  });
});

