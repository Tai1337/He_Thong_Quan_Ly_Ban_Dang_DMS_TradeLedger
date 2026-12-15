import { Locator, Page } from '@playwright/test';

export class LoginPage {
  readonly page: Page;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  readonly rememberCheckbox: Locator;
  readonly forgotPasswordText: Locator;
  readonly submitButton: Locator;
  readonly passwordToggleButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.usernameInput = page.getByPlaceholder('Ví dụ: admin hoặc user@npp.com');
    this.passwordInput = page.getByPlaceholder('Nhập mật khẩu của bạn');
    this.rememberCheckbox = page.getByRole('checkbox', { name: /Ghi nhớ đăng nhập/i });
    this.forgotPasswordText = page.getByText('Quên mật khẩu?');
    this.submitButton = page.getByRole('button', { name: /Đăng nhập vào hệ thống|Đang xác thực/i });
    this.passwordToggleButton = page.locator('button[type="button"]').first();
  }

  async goto() {
    await this.page.goto('/login', { waitUntil: 'networkidle' });
  }

  async login(username: string, password: string) {
    await this.usernameInput.fill(username);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }
}

