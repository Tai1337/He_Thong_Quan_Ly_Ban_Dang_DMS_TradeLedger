import { test, expect } from '@playwright/test';
import { WebShopPage } from '../pages/WebShopPage';
import { WEB_SHOP_DATA } from '../utils/test-data';

test.describe('Web Shop Public & Auth Portal', () => {
  let shopPage: WebShopPage;

  test.beforeEach(async ({ page }) => {
    shopPage = new WebShopPage(page);
  });

  test('[TC-SHOP-001] Trang chủ Web Shop tải thành công và lọc theo Kho NPP', async ({ page }) => {
    const apiErrors: string[] = [];
    page.on('response', (res) => {
      if (res.url().includes('/api/') && res.status() >= 400) {
        apiErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    await shopPage.gotoShop();
    await expect(page.getByText('DMS-NPP Shop')).toBeVisible();
    await shopPage.distributorSelect.selectOption({ index: 1 });
    await page.waitForTimeout(800);
    await expect(page.getByText(WEB_SHOP_DATA.emptyCatalogText)).toBeVisible();
    expect(apiErrors).toEqual([]);
  });

  test('[TC-SHOP-002] Validation form đăng nhập Web Shop khi bỏ trống hoặc nhập sai SĐT/Mật khẩu', async ({ page }) => {
    await shopPage.gotoAuth();
    // Submit button is disabled while inputs are empty
    await expect(shopPage.loginSubmitButton).toBeDisabled();
    await expect(page).toHaveURL(/\/shop\/auth/);

    await shopPage.phoneInput.fill(WEB_SHOP_DATA.invalidPhone);
    await shopPage.passwordInput.fill('wrongpass');
    await expect(shopPage.loginSubmitButton).toBeEnabled();
    await shopPage.loginSubmitButton.click();
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL(/\/shop\/auth/);
  });

  test('[TC-SHOP-003] Boundary: Đăng ký tài khoản B2B không cho qua Bước 1 khi mật khẩu < 6 ký tự', async ({ page }) => {
    await shopPage.gotoRegister();
    await expect(page.getByText(/Đăng ký tài khoản/i).first()).toBeVisible();

    const phoneInput = page.locator('input[type="tel"], input[placeholder*="điện thoại"]').first();
    const pwdInputs = page.locator('input[type="password"]');
    await phoneInput.fill(WEB_SHOP_DATA.validPhoneSample);
    await pwdInputs.nth(0).fill(WEB_SHOP_DATA.shortPassword);
    await pwdInputs.nth(1).fill(WEB_SHOP_DATA.shortPassword);
    await page.getByRole('button', { name: /TIẾP THEO/i }).click();
    await page.waitForTimeout(400);

    // Must remain on Step 1 (not advance to Step 2 Định danh details)
    await expect(page.getByRole('button', { name: /TIẾP THEO/i })).toBeVisible();
  });
});

