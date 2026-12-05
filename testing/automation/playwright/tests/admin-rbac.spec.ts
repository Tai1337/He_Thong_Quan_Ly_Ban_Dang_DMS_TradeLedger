import { test, expect } from '../fixtures/auth.fixture';
import { AdminPage } from '../pages/AdminPage';
import { ADMIN_DATA } from '../utils/test-data';

test.describe('Admin, Users, Distributors & RBAC Module', () => {
  let adminPage: AdminPage;

  test.beforeEach(async ({ authenticatedPage }) => {
    adminPage = new AdminPage(authenticatedPage);
  });

  test.afterEach(async ({ shellPage }) => {
    await shellPage.closeModalIfOpen();
  });

  test('[TC-ADM-001] Hiển thị danh sách người dùng và tìm kiếm theo username', async ({ authenticatedPage }) => {
    await adminPage.gotoUsers();
    await expect(authenticatedPage.getByRole('heading', { name: /Quản lý Người dùng/i })).toBeVisible();
    expect(await authenticatedPage.locator('table tbody tr').count()).toBeGreaterThanOrEqual(10);

    const searchInput = authenticatedPage.locator('main input[type="text"], main input[type="search"]').first();
    await searchInput.fill(ADMIN_DATA.sampleSearchUser);
    await authenticatedPage.waitForTimeout(400);
    await expect(authenticatedPage.getByText(ADMIN_DATA.sampleSearchUserName)).toBeVisible();
  });

  test('[TC-ADM-002] Validation khi Cấp tài khoản mới bỏ trống trường bắt buộc', async ({ authenticatedPage, shellPage }) => {
    await adminPage.gotoUsers();
    await authenticatedPage.getByRole('button', { name: /Cấp tài khoản mới/i }).click();
    const modal = shellPage.activeModal;
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: 'Cấp tài khoản', exact: true }).click();
    await authenticatedPage.waitForTimeout(300);
    await expect(modal).toBeVisible();
  });

  test('[TC-ADM-003] Ma trận Phân quyền hiển thị đủ 5 vai trò và chuyển xem chi tiết quyền', async ({ authenticatedPage }) => {
    await adminPage.gotoRoles();
    await expect(authenticatedPage.getByRole('heading', { name: /Quản lý Vai trò & Ma trận Phân quyền/i })).toBeVisible();
    for (const role of ADMIN_DATA.expectedRoles) {
      await expect(authenticatedPage.getByText(role, { exact: true }).first()).toBeVisible();
    }
    await authenticatedPage.getByText('ACCOUNTANT', { exact: true }).first().click();
    await authenticatedPage.waitForTimeout(300);
    await authenticatedPage.getByText('SALES', { exact: true }).first().click();
    await authenticatedPage.waitForTimeout(300);
  });

  test('[TC-ADM-004] Quản lý NPP hiển thị 3 NPP và kiểm tra validation Thêm Đại lý NPP mới', async ({ authenticatedPage, shellPage }) => {
    await adminPage.gotoDistributors();
    await expect(authenticatedPage.getByRole('heading', { name: /Quản trị Hệ thống Đại lý Nhà Phân Phối/i })).toBeVisible();
    expect(await authenticatedPage.locator('table tbody tr').count()).toBe(ADMIN_DATA.expectedDistributorCount);

    await authenticatedPage.getByRole('button', { name: /Thêm Đại lý NPP mới/i }).click();
    const modal = shellPage.activeModal;
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: /Lưu|Tạo|Thêm/i }).last().click();
    await authenticatedPage.waitForTimeout(300);
    await expect(modal).toBeVisible();
  });

  test('[TC-ADM-005] Quản trị Web Bán Hàng chuyển đổi qua 4 tabs thành công', async ({ authenticatedPage }) => {
    await adminPage.gotoCustomerApprovals();
    await expect(authenticatedPage.getByRole('heading', { name: /Quản trị Web Bán Hàng/i })).toBeVisible();
    await authenticatedPage.getByRole('button', { name: /Quảng Cáo & Chiến Dịch/i }).click();
    await expect(authenticatedPage.getByText(/Danh sách Ảnh Quảng Cáo/i)).toBeVisible();
    await authenticatedPage.getByRole('button', { name: /Ảnh Danh Mục, SP & Bank/i }).click();
    await expect(authenticatedPage.getByText(/Cấu hình Tài khoản Ngân hàng/i)).toBeVisible();
    await authenticatedPage.getByRole('button', { name: /Duyệt Đăng Ký/i }).click();
  });
});

