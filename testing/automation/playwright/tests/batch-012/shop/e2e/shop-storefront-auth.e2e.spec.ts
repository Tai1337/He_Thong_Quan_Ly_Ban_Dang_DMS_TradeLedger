import { test, expect, type Page } from '@playwright/test';
import { saveEvidenceScreenshot, XSS_PAYLOAD } from '../helpers/shop-env';
import { installShopMocks } from '../helpers/shop-mocks';

// =========================================================================
// GROUP A: CỬA HÀNG STOREFRONT (/shop) — TC-SHOP-E2E-001..012
// =========================================================================
test.describe('BATCH-012 E2E — Web Bán Hàng B2B Storefront (/shop)', () => {
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    page = await context.newPage();
    await installShopMocks(page, { hasMorePage1: true });
    await page.goto('/shop', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sp-product-card').first()).toBeVisible({ timeout: 20_000 });
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  test('TC-SHOP-E2E-001: Default State — Hiển thị Header, thanh tìm kiếm, Danh mục, Khuyến mãi & lưới 3 sản phẩm', async () => {
    await expect(page.locator('.sh-search-box input')).toBeVisible();
    await expect(page.locator('.sp-cat-tile')).toHaveCount(3);
    await expect(page.locator('.sp-promo-deal-card')).toHaveCount(2);
    await expect(page.locator('.sp-product-card')).toHaveCount(3);
    await saveEvidenceScreenshot(page, 'b12-shop-home.png');
  });

  test('TC-SHOP-E2E-002: Chọn danh mục "Thực Phẩm Khô" lọc đúng SP & hiển thị chip đang lọc', async () => {
    await page.locator('.sp-cat-tile', { hasText: 'Thực Phẩm Khô' }).click();
    await expect(page.locator('.sp-product-card')).toHaveCount(1);
    await expect(page.locator('.sp-active-chip', { hasText: 'Thực Phẩm Khô' })).toBeVisible();
    await page.locator('.sp-cat-tile', { hasText: 'Tất Cả Sản Phẩm' }).click();
    await expect(page.locator('.sp-product-card')).toHaveCount(3);
  });

  test('TC-SHOP-E2E-003: Sắp xếp theo Giá Thấp đến Cao & Mới nhất cập nhật thứ tự sản phẩm', async () => {
    await page.locator('select.sp-sort-select').selectOption('price_asc');
    await expect(page.locator('.sp-product-card').first()).toContainText('Aquafina');
    await page.locator('select.sp-sort-select').selectOption('price_desc');
    await expect(page.locator('.sp-product-card').first()).toContainText('Hảo Hảo');
    await page.locator('.sp-sort-btn', { hasText: 'Phổ biến' }).click();
  });

  test('TC-SHOP-E2E-004: Popover lọc giá — Preset "Dưới 200.000 đ" lọc đúng SP & hiển thị chip', async () => {
    await page.locator('.sp-price-filter-wrap .sp-filter-chip-btn').click();
    await expect(page.locator('.sp-price-popover')).toBeVisible();
    await page.locator('.sp-price-presets button', { hasText: 'Dưới 200.000 đ' }).click();
    await expect(page.locator('.sp-product-card')).toHaveCount(1);
    await expect(page.locator('.sp-product-card').first()).toContainText('Aquafina');
  });

  test('TC-SHOP-E2E-005: Popover lọc giá — Nhập custom min > max báo lỗi toast không áp dụng; nhập khoảng hợp lệ lọc đúng', async () => {
    await page.locator('.sp-price-filter-wrap .sp-filter-chip-btn').click();
    await page.locator('.sp-price-inputs input').nth(0).fill('500000');
    await page.locator('.sp-price-inputs input').nth(1).fill('100000');
    await page.locator('.sp-price-apply-btn').click();
    await expect(page.locator('.global-toast-message')).toContainText('Giá tối thiểu không được lớn hơn giá tối đa');

    await page.locator('.sp-price-inputs input').nth(0).fill('200000');
    await page.locator('.sp-price-inputs input').nth(1).fill('300000');
    await page.locator('.sp-price-apply-btn').click();
    await expect(page.locator('.sp-product-card')).toHaveCount(1);
    await expect(page.locator('.sp-product-card').first()).toContainText('Pepsi');
  });

  test('TC-SHOP-E2E-006: Toggle "Chỉ hiện còn hàng" & nút "Xóa lọc" đặt lại toàn bộ bộ lọc', async () => {
    await page.locator('button.sp-reset-filter-btn').click();
    await expect(page.locator('.sp-product-card')).toHaveCount(3);

    await page.locator('.sp-stock-toggle input[type="checkbox"]').check();
    await expect(page.locator('.sp-product-card')).toHaveCount(2);
    await page.locator('button.sp-reset-filter-btn').click();
    await expect(page.locator('.sp-product-card')).toHaveCount(3);
  });

  test('TC-SHOP-E2E-007: Tìm kiếm theo tên/SKU & chống XSS trên ô tìm kiếm Header', async () => {
    let xssTriggered = false;
    page.once('dialog', async (d) => { xssTriggered = true; await d.dismiss(); });

    const searchInput = page.locator('.sh-search-box input');
    await searchInput.fill('Pepsi');
    await expect(page.locator('.sp-product-card')).toHaveCount(1);

    await searchInput.fill(XSS_PAYLOAD);
    await expect(page.locator('.sp-empty-card')).toContainText('Không tìm thấy sản phẩm phù hợp');
    expect(xssTriggered).toBe(false);

    await page.locator('.sh-search-clear').click();
    await expect(page.locator('.sp-product-card')).toHaveCount(3);
  });

  test('TC-SHOP-E2E-008: Chuyển chế độ Lưới <-> Đặt nhanh B2B (Matrix), nhập SL=3 & thêm vào giỏ tăng badge giỏ hàng', async () => {
    await page.locator('.sp-view-toggle button', { hasText: 'Đặt nhanh B2B' }).click();
    await expect(page.locator('table.sp-matrix-table')).toBeVisible();

    const firstRow = page.locator('table.sp-matrix-table tbody tr').first();
    await firstRow.locator('input.matrix-qty-input').fill('3');
    await firstRow.locator('button.matrix-add-btn').click();
    await expect(page.locator('.sh-cart-count')).toHaveText('3');

    await page.locator('.sp-view-toggle button', { hasText: 'Lưới' }).click();
    await expect(page.locator('.sp-products-grid')).toBeVisible();
  });

  test('TC-SHOP-E2E-009: Sản phẩm hết hàng (Aquafina) vô hiệu hóa nút Thêm vào giỏ', async () => {
    const outCard = page.locator('.sp-product-card', { hasText: 'Aquafina' });
    await expect(outCard.locator('button.sp-prod-add')).toBeDisabled();
    await expect(outCard.locator('button.sp-prod-add')).toContainText('Tạm hết');
  });

  test('TC-SHOP-E2E-010: Nút "Xem thêm sản phẩm" (Load More) tải trang 2 và nối thêm sản phẩm', async () => {
    await page.locator('button.sp-load-more-btn').click();
    await expect(page.locator('.sp-product-card', { hasText: '7Up' })).toBeVisible();
    await expect(page.locator('.sp-product-card')).toHaveCount(4);
  });

  test('TC-SHOP-E2E-011: Modal "Tra cứu mã đơn" (ShopShell) — Mã hợp lệ hiện thông tin đơn, mã sai báo lỗi', async () => {
    await page.locator('.sh-topbar button', { hasText: 'Tra cứu mã đơn' }).click();
    await expect(page.locator('.tl-modal-card')).toBeVisible();

    await page.locator('.tl-lookup-form input').fill('KHONG-TON-TAI');
    await page.locator('.tl-lookup-form button[type="submit"]').click();
    await expect(page.locator('.tl-alert.error')).toBeVisible();

    await page.locator('.tl-lookup-form input').fill('R-20261210-QR001');
    await page.locator('.tl-lookup-form button[type="submit"]').click();
    await expect(page.locator('.tl-lookup-result')).toContainText('R-20261210-QR001');
    await page.locator('.tl-modal-head .tl-icon-btn').click();
  });

  test('TC-SHOP-E2E-012: Phím Esc phải đóng được Modal Tra cứu mã đơn (kiểm tra BUG thiếu phím Esc)', async () => {
    await page.locator('.sh-topbar button', { hasText: 'Tra cứu mã đơn' }).click();
    await expect(page.locator('.tl-modal-card')).toBeVisible();
    await page.keyboard.press('Escape');
    const stillOpen = await page.locator('.tl-modal-card').isVisible();
    if (stillOpen) await page.locator('.tl-modal-head .tl-icon-btn').click();
    expect(stillOpen, 'BUG: ShopShell Modal Tra cứu mã đơn thiếu phím Esc').toBe(false);
  });
});

// =========================================================================
// GROUP B: CHI TIẾT SẢN PHẨM (/shop/product/:id) — TC-SHOP-E2E-013..017
// =========================================================================
test.describe('BATCH-012 E2E — Chi Tiết Sản Phẩm (/shop/product/:id)', () => {
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    page = await context.newPage();
    await installShopMocks(page);
    await page.goto('/shop/product/1001', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.detail-info-card h1')).toContainText('Pepsi', { timeout: 20_000 });
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  test('TC-SHOP-E2E-013: Hiển thị đầy đủ SKU, giá, quy cách 1 THÙNG = 24 LON, tồn kho FEFO & sản phẩm cùng ngành hàng', async () => {
    await expect(page.locator('.detail-sku-badge')).toContainText('SKU-PEPSI-24');
    await expect(page.locator('.detail-specs-grid')).toContainText('1 THÙNG = 24 LON');
    await expect(page.locator('.detail-related-sec .related-card')).toHaveCount(2);
    await saveEvidenceScreenshot(page, 'b12-shop-product-detail.png');
  });

  test('TC-SHOP-E2E-014: Chuyển đổi thumbnail Thùng / Kiện <-> Đơn vị lẻ hoạt động mượt', async () => {
    await page.locator('.detail-thumb-row button', { hasText: 'Đơn vị lẻ' }).click();
    await expect(page.locator('.detail-thumb-row button', { hasText: 'Đơn vị lẻ' })).toHaveClass(/active/);
    await page.locator('.detail-thumb-row button', { hasText: 'Thùng / Kiện' }).click();
    await expect(page.locator('.detail-thumb-row button', { hasText: 'Thùng / Kiện' })).toHaveClass(/active/);
  });

  test('TC-SHOP-E2E-015: Tăng/giảm số lượng (biên min=1) cập nhật Tạm tính và Thêm vào giỏ tăng badge', async () => {
    const qtyInput = page.locator('.qty-stepper input[type="number"]');
    await page.locator('.qty-stepper button[aria-label="Giảm"]').click();
    await expect(qtyInput).toHaveValue('1');

    await page.locator('.qty-stepper button[aria-label="Tăng"]').click();
    await expect(qtyInput).toHaveValue('2');
    await expect(page.locator('.qty-line-total')).toContainText('480.000 đ');

    await page.locator('button.detail-btn-outline', { hasText: 'Thêm vào giỏ hàng' }).click();
    await expect(page.locator('.sh-cart-count')).toHaveText('2');
  });

  test('TC-SHOP-E2E-016: Sản phẩm hết hàng (ID 1002) khóa cả nút Thêm vào giỏ và Đặt mua ngay', async () => {
    await page.goto('/shop/product/1002', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.detail-info-card h1')).toContainText('Aquafina');
    await expect(page.locator('button.detail-btn-outline')).toBeDisabled();
    await expect(page.locator('button.detail-btn-primary')).toBeDisabled();
  });

  test('TC-SHOP-E2E-017: Truy cập ID sản phẩm không tồn tại (/shop/product/999999) hiện màn hình lỗi sạch', async () => {
    await page.goto('/shop/product/999999', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.detail-error-card')).toBeVisible();
    await expect(page.locator('.detail-error-card')).toContainText('Không tìm thấy sản phẩm');
  });
});

// =========================================================================
// GROUP C: ĐĂNG NHẬP & ĐĂNG KÝ KHÁCH HÀNG 3 BƯỚC (/shop/auth) — TC-SHOP-E2E-018..026
// =========================================================================
test.describe('BATCH-012 E2E — Đăng Nhập & Đăng Ký Khách Hàng B2B/B2C (/shop/auth)', () => {
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    page = await context.newPage();
    await installShopMocks(page, { loginShouldFail: true });
    await page.goto('/shop/auth', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sp-auth-card h3')).toContainText('Đăng nhập', { timeout: 20_000 });
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  test('TC-SHOP-E2E-018: Default State Đăng nhập — Nút submit khóa khi trống, nút mắt ẩn/hiện mật khẩu hoạt động', async () => {
    const submitBtn = page.locator('button.sp-primary-submit');
    await expect(submitBtn).toBeDisabled();

    const passInput = page.locator('.sp-password-wrap input');
    await expect(passInput).toHaveAttribute('type', 'password');
    await page.locator('.sp-eye-btn').click();
    await expect(passInput).toHaveAttribute('type', 'text');
    await page.locator('.sp-eye-btn').click();
    await expect(passInput).toHaveAttribute('type', 'password');
  });

  test('TC-SHOP-E2E-019: Đăng nhập sai mật khẩu hiển thị banner lỗi màu đỏ và ở lại /shop/auth', async () => {
    await page.locator('.sp-login-form input[type="tel"]').fill('0912345678');
    await page.locator('.sp-password-wrap input').fill('wrongpass');
    await page.locator('button.sp-primary-submit').click();
    await expect(page.locator('.sp-error-banner')).toContainText('không chính xác');
    await expect(page).toHaveURL(/\/shop\/auth/);
  });

  test('TC-SHOP-E2E-020: Đăng nhập hợp lệ (mock APPROVED) lưu session & chuyển hướng về /shop', async () => {
    await page.unroute('**/api/shop/auth/login**');
    await installShopMocks(page, { loginShouldFail: false });
    await page.locator('.sp-login-form input[type="tel"]').fill('0912345678');
    await page.locator('.sp-password-wrap input').fill('123456');
    await page.locator('button.sp-primary-submit').click();
    await expect(page).toHaveURL(/\/shop(\?|$)/, { timeout: 15_000 });
  });

  test('TC-SHOP-E2E-021: Tab Đăng ký Bước 1 — Decision Table (SĐT sai, Email sai, MK < 6, xác nhận MK lệch) báo lỗi inline', async () => {
    await page.goto('/shop/auth?tab=register', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sp-stepper')).toContainText('Tài khoản');

    // Fill invalid step 1 values
    await page.locator('input[type="tel"]').first().fill('12345');
    await page.locator('input[type="email"]').first().fill('invalid-email');
    const passInputs = page.locator('.sp-password-wrap input');
    await passInputs.nth(0).fill('123');
    await passInputs.nth(1).fill('456');

    await page.locator('button.sp-primary-submit').click();
    await expect(page.locator('.sp-hint.error').first()).toBeVisible();
    await expect(page.locator('.sp-error-banner')).toContainText('kiểm tra lại các trường báo đỏ');
    await saveEvidenceScreenshot(page, 'b12-shop-register-step1-errors.png');
  });

  test('TC-SHOP-E2E-022: Tab Đăng ký Bước 1 — Trùng SĐT phía server (check-availability) chặn sang Bước 2', async () => {
    await page.unroute('**/api/shop/auth/check-availability**');
    await installShopMocks(page, { duplicatePhoneCheck: true });

    await page.locator('input[type="tel"]').first().fill('0912345678');
    await page.locator('input[type="email"]').first().fill('demo@example.com');
    const passInputs = page.locator('.sp-password-wrap input');
    await passInputs.nth(0).fill('123456');
    await passInputs.nth(1).fill('123456');

    await page.locator('button.sp-primary-submit').click();
    await expect(page.locator('.sp-hint.error')).toContainText('đã được đăng ký');
  });

  test('TC-SHOP-E2E-023: Tab Đăng ký Bước 1 hợp lệ chuyển sang Bước 2 (Hồ sơ Điểm bán B2B)', async () => {
    await page.unroute('**/api/shop/auth/check-availability**');
    await installShopMocks(page, { duplicatePhoneCheck: false });

    await page.locator('button.sp-primary-submit').click();
    await expect(page.locator('.sp-auth-card')).toContainText('Họ và tên');
    await expect(page.locator('.sp-auth-card')).toContainText('Tên Cửa hàng');
  });

  test('TC-SHOP-E2E-024: Tab Đăng ký Bước 2 — Decision Table (STORE thiếu Tên CH & CCCD sai độ dài & MST sai) báo lỗi inline', async () => {
    await page.locator('button.sp-primary-submit').click();
    await expect(page.locator('.sp-hint.error').first()).toBeVisible();

    await page.locator('input[placeholder*="Nguyễn Văn An"]').fill('Nguyễn Văn A');
    await page.locator('input[placeholder*="9 hoặc 12 chữ số"]').fill('12345');
    const taxInput = page.locator('input[placeholder*="0312345678"]');
    await taxInput.fill('INVALID');
    await taxInput.blur();

    await expect(page.locator('.sp-auth-card')).toContainText('Số CCCD/CMND phải gồm đúng 9 chữ số');
    await expect(page.locator('.sp-auth-card')).toContainText('Vui lòng nhập tên Cửa hàng');
    await expect(page.locator('.sp-auth-card')).toContainText('Mã số thuế không hợp lệ');

    await page.locator('button.sp-primary-submit').click();
    await expect(page.locator('.sp-error-banner')).toBeVisible();
    await taxInput.fill('');
  });

  test('TC-SHOP-E2E-025: Tab Đăng ký Bước 2 — Chuyển loại tài khoản sang Cá nhân B2C (CONSUMER) không bắt buộc Tên cửa hàng & CCCD', async () => {
    await page.locator('button.sp-btn-back').click();
    await page.locator('.sp-type-card', { hasText: 'Khách cá nhân' }).click();
    await page.locator('button.sp-primary-submit').click();
    await expect(page.locator('input[placeholder*="Tạp hóa Minh Tâm"]')).toHaveCount(0);

    await page.locator('input[placeholder*="Nguyễn Văn An"]').fill('Trần Minh Khôi');
    const idInput = page.locator('input[placeholder*="9 hoặc 12 chữ số"]');
    await idInput.fill('');
    await idInput.blur();
    await page.locator('button.sp-primary-submit').click();
    await expect(page.locator('.sp-auth-card')).toContainText('Số nhà, tên đường', { timeout: 10_000 });
  });

  test('TC-SHOP-E2E-026: Tab Đăng ký Bước 3 — Validate thiếu địa chỉ / tọa độ GPS chặn gửi POST /shop/auth/register', async () => {
    let regCalled = false;
    await page.unroute('**/api/shop/auth/register**');
    await installShopMocks(page, { onRegister: () => { regCalled = true; } });

    await page.locator('button.sp-primary-submit').click();
    await expect(page.locator('.sp-hint.error').first()).toBeVisible();
    expect(regCalled).toBe(false);
  });
});

