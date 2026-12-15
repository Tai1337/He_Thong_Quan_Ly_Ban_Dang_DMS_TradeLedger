import { Locator, Page } from '@playwright/test';

export class PromotionsPage {
  readonly page: Page;
  readonly createCustomButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.createCustomButton = page.getByRole('button', { name: /Tạo khuyến mãi tùy chỉnh/i });
  }

  async gotoList() {
    await this.page.goto('/promotions', { waitUntil: 'networkidle' });
  }

  async gotoClaims() {
    await this.page.goto('/promotions/claims', { waitUntil: 'networkidle' });
  }
}

