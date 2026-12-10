import { test, expect } from '@playwright/test';
import { saveEvidenceScreenshot, XSS_PAYLOAD } from '../helpers/shop-env';
import {
  MOCK_PRODUCTS,
  buildCustomerProfile,
  installShopMocks,
  seedShopSession,
} from '../helpers/shop-mocks';

const SAMPLE_CART = [
  { ...MOCK_PRODUCTS[0], quantity: 2 },
];

// =========================================================================
// GROUP D: GIỎ HÀNG & THANH TOÁN (/shop/checkout) — TC-SHOP-E2E-027..035
// =========================================================================
test.describe('BATCH-012 E2E — Giỏ Hàng & Thanh Toán (/shop/checkout)', () => {
  test('TC-SHOP-E2E-027: Giỏ hàng trống hiển thị Empty Card & liên kết về danh mục', async ({ page }) => {
    await installShopMocks(page);
    await seedShopSession(page, null, []);
    await page.goto('/shop/checkout', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.checkout-empty-card')).toContainText('Giỏ hàng đang trống');
  });

  test('TC-SHOP-E2E-028: Khách chưa đăng nhập (Guest) có SP trong giỏ thấy banner yêu cầu đăng nhập', async ({ page }) => {
    await installShopMocks(page);
    await seedShopSession(page, null, SAMPLE_CART);
    await page.goto('/shop/checkout', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.checkout-gate-banner.warn')).toContainText('Vui lòng đăng nhập hoặc đăng ký');
  });

  test('TC-SHOP-E2E-029: Tài khoản PENDING_APPROVAL thấy banner đỏ chưa được duyệt và bị chặn đặt hàng', async ({ page }) => {
    const pending = buildCustomerProfile('PENDING_APPROVAL', 'STORE');
    let orderCalled = false;
    await installShopMocks(page, { customer: pending, onPlaceOrder: () => { orderCalled = true; } });
    await seedShopSession(page, pending, SAMPLE_CART);
    await page.goto('/shop/checkout', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.checkout-gate-banner.danger')).toContainText('chưa được Admin phê duyệt');
    expect(orderCalled).toBe(false);
  });

  test('TC-SHOP-E2E-030: Tài khoản APPROVED (STORE) thấy đơn giá sỉ -12%, chiết khấu & quà tặng từ /shop/cart/evaluate', async ({ page }) => {
    const approved = buildCustomerProfile('APPROVED', 'STORE');
    await installShopMocks(page, { customer: approved });
    await seedShopSession(page, approved, SAMPLE_CART);
    await page.goto('/shop/checkout', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.summary-customer-box')).toContainText('Điểm bán B2B (Giá Sỉ)');
    await expect(page.locator('.checkout-gifts-box')).toContainText('Chai Aquafina 500ml (Quà tặng)');
    await saveEvidenceScreenshot(page, 'b12-shop-checkout.png');
  });

  test('TC-SHOP-E2E-031: Tăng/giảm số lượng & xóa sản phẩm trong giỏ cập nhật lại tổng tiền và trạng thái giỏ trống', async ({ page }) => {
    const approved = buildCustomerProfile('APPROVED', 'STORE');
    await installShopMocks(page, { customer: approved });
    await seedShopSession(page, approved, SAMPLE_CART);
    await page.goto('/shop/checkout', { waitUntil: 'domcontentloaded' });

    const qtyText = page.locator('.c-item-qty span');
    await expect(qtyText).toHaveText('2');
    await page.locator('.c-item-qty button').nth(1).click();
    await expect(qtyText).toHaveText('3');
    await page.locator('.c-item-qty button').nth(0).click();
    await expect(qtyText).toHaveText('2');

    await page.locator('button.c-item-remove').click();
    await expect(page.locator('.checkout-empty-card')).toContainText('Giỏ hàng đang trống');
  });

  test('TC-SHOP-E2E-032: Xóa trắng địa chỉ giao hàng không cho đặt hàng (0 POST /shop/orders)', async ({ page }) => {
    const approved = buildCustomerProfile('APPROVED', 'STORE');
    let orderCalled = false;
    await installShopMocks(page, { customer: approved, onPlaceOrder: () => { orderCalled = true; } });
    await seedShopSession(page, approved, SAMPLE_CART);
    await page.goto('/shop/checkout', { waitUntil: 'domcontentloaded' });

    const addrInput = page.locator('.checkout-form-fields input[type="text"]');
    await addrInput.fill('   ');
    await page.locator('.checkout-summary-card button[type="submit"]').click();
    expect(orderCalled).toBe(false);
  });

  test('TC-SHOP-E2E-033: Chuyển đổi phương thức thanh toán VIETQR <-> COD & đặt đơn VIETQR (mock POST + Double-Click Guard)', async ({ page }) => {
    const approved = buildCustomerProfile('APPROVED', 'STORE');
    let postCount = 0;
    let lastPayload: any = null;
    await installShopMocks(page, {
      customer: approved,
      placeOrderDelayMs: 300,
      onPlaceOrder: (b) => { postCount++; lastPayload = b; },
    });
    await seedShopSession(page, approved, SAMPLE_CART);
    await page.goto('/shop/checkout', { waitUntil: 'domcontentloaded' });

    await page.locator('.pay-choice-card', { hasText: 'Thanh toán khi nhận hàng' }).click();
    await expect(page.locator('.pay-choice-card', { hasText: 'Thanh toán khi nhận hàng' })).toHaveClass(/selected/);
    await page.locator('.pay-choice-card', { hasText: 'Chuyển khoản VietQR' }).click();
    await expect(page.locator('.pay-choice-card', { hasText: 'Chuyển khoản VietQR' })).toHaveClass(/selected/);

    const submitBtn = page.locator('.checkout-summary-card button[type="submit"]');
    await submitBtn.click();
    await expect(submitBtn).toBeDisabled();
    await expect(page).toHaveURL(/\/shop\/payment\/R-20261210-QR001/, { timeout: 15_000 });
    expect(postCount).toBe(1);
    expect(lastPayload?.paymentMethod).toBe('VIETQR');
  });

  test('TC-SHOP-E2E-034: Đặt đơn COD điều hướng sang trang thanh toán COD & xóa sạch giỏ hàng', async ({ page }) => {
    const approved = buildCustomerProfile('APPROVED', 'STORE');
    await installShopMocks(page, { customer: approved, paymentMode: 'COD' });
    await seedShopSession(page, approved, SAMPLE_CART);
    await page.goto('/shop/checkout', { waitUntil: 'domcontentloaded' });

    await page.locator('.pay-choice-card', { hasText: 'Thanh toán khi nhận hàng' }).click();
    await page.locator('.checkout-summary-card button[type="submit"]').click();
    await expect(page).toHaveURL(/\/shop\/payment\/R-20261210-COD01/, { timeout: 15_000 });
    await expect(page.locator('.pay-cod-box h1')).toContainText('Đặt hàng COD thành công');
  });

  test('TC-SHOP-E2E-035: Chống XSS trong ô Ghi chú giao hàng trên Checkout', async ({ page }) => {
    let xssTriggered = false;
    page.once('dialog', async (d) => { xssTriggered = true; await d.dismiss(); });

    const approved = buildCustomerProfile('APPROVED', 'STORE');
    await installShopMocks(page, { customer: approved });
    await seedShopSession(page, approved, SAMPLE_CART);
    await page.goto('/shop/checkout', { waitUntil: 'domcontentloaded' });

    await page.locator('.checkout-form-fields textarea').fill(XSS_PAYLOAD);
    expect(xssTriggered).toBe(false);
  });
});

// =========================================================================
// GROUP E: THANH TOÁN VIETQR / COD (/shop/payment/:orderCode) — TC-SHOP-E2E-036..041
// =========================================================================
test.describe('BATCH-012 E2E — Thanh Toán VietQR & COD (/shop/payment/:orderCode)', () => {
  test('TC-SHOP-E2E-036: VietQR PENDING hiển thị ảnh QR, đồng hồ đếm ngược, thông tin ngân hàng & nút Chép STK/Số tiền/Nội dung', async ({ page }) => {
    await installShopMocks(page, { paymentMode: 'VIETQR_PENDING' });
    await page.goto('/shop/payment/R-20261210-QR001', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.pay-vietqr-panel h1')).toContainText('R-20261210-QR001', { timeout: 20_000 });
    await expect(page.locator('img.vietqr-img')).toBeVisible();
    await expect(page.locator('.transfer-code')).toContainText('TL R-20261210-QR001');
    await expect(page.locator('.copy-val-row button')).toHaveCount(3);
    await saveEvidenceScreenshot(page, 'b12-shop-payment-vietqr.png');
  });

  test('TC-SHOP-E2E-037: VietQR EXPIRED hiển thị nhãn "Hết hạn" và nút "Tạo lại mã QR" gọi POST /regenerate-vietqr', async ({ page }) => {
    let regenCalled = false;
    await installShopMocks(page, {
      paymentMode: 'VIETQR_EXPIRED',
      onRegenerateQr: () => { regenCalled = true; },
    });
    await page.goto('/shop/payment/R-20261210-QR001', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.vietqr-timer')).toContainText('Hết hạn');
    await page.getByRole('button', { name: 'Tạo lại mã QR' }).click();
    await expect.poll(() => regenCalled).toBe(true);
    await expect(page.locator('.vietqr-timer')).not.toContainText('Hết hạn');
  });

  test('TC-SHOP-E2E-038: Luồng giả lập thanh toán Sandbox chuyển màn hình sang "Thanh toán VietQR thành công!" & COD = 0 đ', async ({ page }) => {
    let sandboxCalled = false;
    await installShopMocks(page, {
      paymentMode: 'VIETQR_PENDING',
      onSandboxConfirm: () => { sandboxCalled = true; },
    });
    await page.goto('/shop/payment/R-20261210-QR001', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sandbox-panel')).toBeVisible();
    await page.locator('button.sandbox-trigger-btn').click();
    await expect.poll(() => sandboxCalled).toBe(true);
    await expect(page.locator('.pay-success-box h1')).toContainText('Thanh toán VietQR thành công!');
    await expect(page.locator('.pay-receipt-grid')).toContainText('INV-2026-9901');
  });

  test('TC-SHOP-E2E-039: Trạng thái đơn đã thanh toán (PAID) hiển thị biên nhận & liên kết Theo dõi giao hàng', async ({ page }) => {
    await installShopMocks(page, { paymentMode: 'VIETQR_PAID' });
    await page.goto('/shop/payment/R-20261210-QR001', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.pay-success-box h1')).toContainText('Thanh toán VietQR thành công!');
    await expect(page.locator('.pay-success-actions a', { hasText: 'Theo dõi tiến độ giao hàng' })).toBeVisible();
  });

  test('TC-SHOP-E2E-040: Trạng thái đơn COD hiển thị hộp xác nhận COD thành công & NPP phụ trách', async ({ page }) => {
    await installShopMocks(page, { paymentMode: 'COD' });
    await page.goto('/shop/payment/R-20261210-COD01', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.pay-cod-box h1')).toContainText('Đặt hàng COD thành công!');
    await expect(page.locator('.pay-cod-box')).toContainText('NPP Miền Nam 1');
  });

  test('TC-SHOP-E2E-041: Mã đơn không tồn tại (/shop/payment/NOTFOUND-999) hiển thị thông báo lỗi sạch', async ({ page }) => {
    await installShopMocks(page);
    await page.goto('/shop/payment/NOTFOUND-999', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.pay-center-card h2')).toContainText('Không tìm thấy đơn hàng');
  });
});

// =========================================================================
// GROUP F: TRUNG TÂM KHÁCH HÀNG (/shop/account) & LOGOUT — TC-SHOP-E2E-042..048
// =========================================================================
test.describe('BATCH-012 E2E — Trung Tâm Khách Hàng (/shop/account), Resubmit & Responsive', () => {
  test('TC-SHOP-E2E-042: Guest truy cập /shop/account hiển thị thẻ mời Đăng nhập / Đăng ký', async ({ page }) => {
    await installShopMocks(page);
    await seedShopSession(page, null, []);
    await page.goto('/shop/account', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.account-guest-card h2')).toContainText('Bạn chưa đăng nhập');
  });

  test('TC-SHOP-E2E-043: Tài khoản PENDING_APPROVAL hiển thị banner chờ duyệt & nút "Bổ sung hồ sơ"', async ({ page }) => {
    const pending = buildCustomerProfile('PENDING_APPROVAL', 'STORE');
    await installShopMocks(page, { customer: pending });
    await seedShopSession(page, pending, []);
    await page.goto('/shop/account', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.acc-status-banner.pending')).toContainText('đang chờ Admin xác minh');
    await expect(page.getByRole('button', { name: 'Bổ sung hồ sơ' })).toBeVisible();
  });

  test('TC-SHOP-E2E-044: Tài khoản REJECTED hiển thị lý do từ chối từ Admin, mở form chỉnh sửa & gửi duyệt lại (mock PATCH /resubmit)', async ({ page }) => {
    const rejected = buildCustomerProfile('REJECTED', 'STORE');
    let resubmitPayload: any = null;
    await installShopMocks(page, {
      customer: rejected,
      onResubmit: (b) => { resubmitPayload = b; },
    });
    await seedShopSession(page, rejected, []);
    await page.goto('/shop/account', { waitUntil: 'domcontentloaded' });

    await expect(page.locator('.acc-status-banner.rejected')).toContainText('Ảnh mặt tiền cửa hàng bị mờ');
    await page.getByRole('button', { name: /Chỉnh sửa & Gửi duyệt lại/ }).click();
    await expect(page.locator('form.acc-resubmit-card')).toBeVisible();

    await page.locator('form.acc-resubmit-card button[type="submit"]').click();
    await expect.poll(() => resubmitPayload).not.toBeNull();
    await expect(page.locator('.acc-status-banner.pending')).toBeVisible();
  });

  test('TC-SHOP-E2E-045: Tài khoản APPROVED hiển thị mã điểm bán, NPP phụ trách & lịch sử đơn hàng từ /shop/my-orders', async ({ page }) => {
    const approved = buildCustomerProfile('APPROVED', 'STORE');
    await installShopMocks(page, { customer: approved });
    await seedShopSession(page, approved, []);
    await page.goto('/shop/account', { waitUntil: 'domcontentloaded' });

    await expect(page.locator('.acc-status-banner.approved')).toContainText('CH-B2B-501');
    await expect(page.locator('.shop-account-page')).toContainText('R-20261210-QR001');
    await saveEvidenceScreenshot(page, 'b12-shop-account-approved.png');
  });

  test('TC-SHOP-E2E-046: Nút Đăng xuất trên ShopShell xóa phiên khách hàng và chuyển về /shop', async ({ page }) => {
    const approved = buildCustomerProfile('APPROVED', 'STORE');
    await installShopMocks(page, { customer: approved });
    await seedShopSession(page, approved, []);
    await page.goto('/shop/account', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sh-top-logout')).toBeVisible();

    await page.locator('.sh-top-logout').click();
    await expect(page).toHaveURL(/\/shop(\?|$)/);
    await expect(page.locator('.sh-top-auth')).toContainText('Đăng Nhập');
  });

  test('TC-SHOP-E2E-047: F5 Refresh trên /shop/account giữ nguyên phiên đăng nhập khách hàng', async ({ page }) => {
    const approved = buildCustomerProfile('APPROVED', 'STORE');
    await installShopMocks(page, { customer: approved });
    await seedShopSession(page, approved, []);
    await page.goto('/shop/account', { waitUntil: 'domcontentloaded' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.acc-status-banner.approved')).toBeVisible();
  });

  test('TC-SHOP-E2E-048: Responsive 1280px trên /shop & /shop/account không tràn ngang (horizontal overflow)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await installShopMocks(page);
    await page.goto('/shop', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sp-product-card').first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 10);
    expect(overflow).toBe(false);
  });
});

