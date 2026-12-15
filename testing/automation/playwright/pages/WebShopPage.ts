import { Locator, Page } from '@playwright/test';

export class WebShopPage {
  readonly page: Page;
  readonly distributorSelect: Locator;
  readonly phoneInput: Locator;
  readonly passwordInput: Locator;
  readonly loginSubmitButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.distributorSelect = page.locator('select').first();
    this.phoneInput = page.getByPlaceholder(/Số điện thoại đăng nhập/i);
    this.passwordInput = page.getByPlaceholder('Mật khẩu', { exact: true });
    this.loginSubmitButton = page.getByRole('button', { name: 'ĐĂNG NHẬP', exact: true });
  }

  async gotoShop() {
    await this.page.goto('/shop', { waitUntil: 'networkidle' });
  }

  async gotoAuth() {
    await this.page.goto('/shop/auth', { waitUntil: 'networkidle' });
  }

  async gotoRegister() {
    await this.page.goto('/shop/auth?tab=register', { waitUntil: 'networkidle' });
  }
}

