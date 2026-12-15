import { test, expect } from '../fixtures/auth.fixture';
import { InventoryPage } from '../pages/InventoryPage';
import { INVENTORY_DATA } from '../utils/test-data';

test.describe('Inventory Module', () => {
  let invPage: InventoryPage;

  test.beforeEach(async ({ authenticatedPage }) => {
    invPage = new InventoryPage(authenticatedPage);
  });

  test.afterEach(async ({ shellPage }) => {
    await shellPage.closeModalIfOpen();
  });

  test('[TC-INV-001] Hiển thị 4 Kho Logic và chuyển đổi lọc theo từng Kho Logic', async ({ authenticatedPage }) => {
    await invPage.gotoWarehouses();
    await expect(authenticatedPage.getByRole('heading', { name: /Quản Lý Kho Vật Lý & Phân Khu 4 Kho Logic/i })).toBeVisible();
    await expect(authenticatedPage.getByText('1. Kho Hàng Bán')).toBeVisible();
    await expect(authenticatedPage.getByText('2. Kho KM & POSM')).toBeVisible();
    await expect(authenticatedPage.getByText('3. Kho Lỗi & Hết Hạn')).toBeVisible();
    await expect(authenticatedPage.getByText('4. Kho Giữ Chỗ')).toBeVisible();

    await authenticatedPage.getByRole('button', { name: /2\. Kho KM & POSM/i }).click();
    await authenticatedPage.waitForTimeout(400);
    await authenticatedPage.getByRole('button', { name: /1\. Kho Hàng Bán/i }).click();
    await expect(authenticatedPage.locator('table').first().locator('tbody tr').first()).toBeVisible();
  });

  test('[TC-INV-002] Validation khi Thêm Kho Mới bỏ trống trường bắt buộc', async ({ authenticatedPage, shellPage }) => {
    await invPage.gotoWarehouses();
    await authenticatedPage.getByRole('button', { name: /Thêm Kho Mới/i }).click();
    const modal = shellPage.activeModal;
    await expect(modal).toBeVisible();

    const saveBtn = modal.getByRole('button', { name: /Lưu|Tạo|Thêm/i }).last();
    await saveBtn.click();
    await authenticatedPage.waitForTimeout(300);
    // Modal must stay open (blocked by validation, not created empty warehouse)
    await expect(modal).toBeVisible();
  });

  test('[TC-INV-003] Sơ đồ Vị trí Kho 2D: chuyển chế độ hiển thị và tìm kiếm SKU', async ({ authenticatedPage }) => {
    await invPage.gotoFloorMap();
    await expect(authenticatedPage.getByRole('heading', { name: /Sơ Đồ Mặt Bằng Kho Vật Lý 2D/i })).toBeVisible();
    await authenticatedPage.getByRole('button', { name: /Bản đồ nhiệt FEFO/i }).click();
    await authenticatedPage.getByRole('button', { name: /Bản đồ Soạn hàng/i }).click();
    await authenticatedPage.getByRole('button', { name: /Mật độ & Vị trí/i }).click();
    await authenticatedPage.getByPlaceholder(/Tìm nhanh SKU/i).fill(INVENTORY_DATA.sampleSku);
    await authenticatedPage.waitForTimeout(400);
  });

  test('[TC-INV-004] Cảnh báo FEFO: kiểm tra phân loại 5 nhóm hạn sử dụng', async ({ authenticatedPage }) => {
    await invPage.gotoExpiry();
    await expect(authenticatedPage.getByRole('heading', { name: /Kiểm Soát Lô – Hạn Sử Dụng/i })).toBeVisible();
    await expect(authenticatedPage.getByText(/An toàn \(> 60 ngày\)/i)).toBeVisible();
    await expect(authenticatedPage.locator('table tbody tr').first()).toBeVisible({ timeout: 20_000 });
    await authenticatedPage.getByRole('button', { name: /An toàn \(> 60 ngày\)/i }).click();
    await expect(authenticatedPage.locator('table tbody tr').first()).toBeVisible({ timeout: 15_000 });
    expect(await authenticatedPage.locator('table tbody tr').count()).toBeGreaterThan(0);
  });

  test('[TC-INV-005] Kiểm kê kho hàng: lọc tab trạng thái và xem chi tiết phiếu', async ({ authenticatedPage }) => {
    await invPage.gotoCounts();
    await expect(authenticatedPage.getByRole('heading', { name: /Kiểm Kê Kho Hàng/i })).toBeVisible();
    await authenticatedPage.getByRole('button', { name: /Chờ cân kho/i }).click();
    await expect(authenticatedPage.getByText(INVENTORY_DATA.sampleCountCode)).toBeVisible();
    await authenticatedPage.getByRole('button', { name: /Xem chi tiết/i }).first().click();
    await authenticatedPage.waitForTimeout(600);
    await expect(authenticatedPage.getByText(INVENTORY_DATA.sampleCountCode).first()).toBeVisible();
  });

  test('[TC-INV-006] Validation khi Mở Phiếu Kiểm Kê Mới bỏ trống dữ liệu', async ({ authenticatedPage, shellPage }) => {
    await invPage.gotoCounts();
    await authenticatedPage.getByRole('button', { name: /Mở Phiếu Kiểm Kê Mới/i }).click();
    const modal = shellPage.activeModal;
    await expect(modal).toBeVisible();
    const submitBtn = modal.getByRole('button', { name: /Tạo|Mở phiếu|Lưu/i }).last();
    await submitBtn.click();
    await authenticatedPage.waitForTimeout(300);
    await expect(modal).toBeVisible();
  });

  test('[TC-INV-007] Boundary: Lập Phiếu Điều Chỉnh với số lượng 0 không cho lưu', async ({ authenticatedPage, shellPage }) => {
    await invPage.gotoAdjustments();
    await authenticatedPage.getByRole('button', { name: /Lập Phiếu Điều Chỉnh/i }).click();
    const modal = shellPage.activeModal;
    await expect(modal).toBeVisible();
    const numInput = modal.locator('input[type="number"]').first();
    if (await numInput.count()) {
      await numInput.fill('0');
    }
    const submitBtn = modal.getByRole('button', { name: /Lưu|Tạo|Gửi/i }).last();
    await submitBtn.click();
    await authenticatedPage.waitForTimeout(300);
    await expect(modal).toBeVisible();
  });

  test('[TC-INV-008] Nhật ký giao dịch kho và Báo cáo Tồn kho RPT083 tải thành công', async ({ authenticatedPage }) => {
    await invPage.gotoTransactions();
    await expect(authenticatedPage.getByRole('heading', { name: /Nhật Ký Giao Dịch Kho/i })).toBeVisible();
    await authenticatedPage.getByRole('button', { name: 'Tháng này', exact: true }).click();
    await authenticatedPage.getByRole('button', { name: 'Tất cả', exact: true }).click();

    await invPage.gotoRpt083();
    await expect(authenticatedPage.getByRole('heading', { name: /Báo cáo Tồn kho NPP \(RPT083\)/i })).toBeVisible();
    expect(await authenticatedPage.locator('table tbody tr').count()).toBeGreaterThan(0);
  });
});

