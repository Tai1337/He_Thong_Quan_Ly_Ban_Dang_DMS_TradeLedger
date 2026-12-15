import { Locator, Page } from '@playwright/test';

export const MODAL_SELECTOR =
  '[role="dialog"], .modal-backdrop, .modal-overlay, .wm-modal-overlay, .um-modal-overlay, .npp-modal-overlay, .ui-dialog-backdrop, .adj-modal-overlay, .promo-modal-backdrop, .modal-trip-box';

export class ShellPage {
  readonly page: Page;
  readonly distributorSelect: Locator;
  readonly quickSearchButton: Locator;
  readonly quickSearchModalInput: Locator;
  readonly userMenuButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.distributorSelect = page.locator('header select, [class*="topbar"] select').first();
    this.quickSearchButton = page.getByRole('button', { name: /Tìm nhanh chức năng/i });
    this.quickSearchModalInput = page.locator('.dms-search-modal-input');
    this.userMenuButton = page.locator('.dms-user-trigger');
  }

  get activeModal(): Locator {
    return this.page.locator(MODAL_SELECTOR).locator('visible=true').first();
  }

  async selectDistributor(value: string) {
    await this.distributorSelect.selectOption(value);
    await this.page.waitForLoadState('networkidle');
  }

  async openQuickSearch(query: string) {
    await this.quickSearchButton.click();
    await this.quickSearchModalInput.fill(query);
  }

  async openUserMenu() {
    await this.userMenuButton.click();
  }

  async closeModalIfOpen() {
    const dialog = this.page.locator(MODAL_SELECTOR).first();
    if (await dialog.isVisible().catch(() => false)) {
      const closeBtn = dialog.getByRole('button', { name: /Đóng|Hủy|Huỷ bỏ|×/i }).first();
      if (await closeBtn.isVisible().catch(() => false)) {
        await closeBtn.click();
      } else {
        await this.page.keyboard.press('Escape');
      }
    }
  }
}

