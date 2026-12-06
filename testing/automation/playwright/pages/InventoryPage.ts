import { Page } from '@playwright/test';

export class InventoryPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async gotoWarehouses() {
    await this.page.goto('/inventory/warehouses', { waitUntil: 'networkidle' });
  }

  async gotoFloorMap() {
    await this.page.goto('/inventory/floor-map', { waitUntil: 'networkidle' });
  }

  async gotoExpiry() {
    await this.page.goto('/inventory/expiry', { waitUntil: 'networkidle' });
  }

  async gotoCounts() {
    await this.page.goto('/inventory/counts', { waitUntil: 'networkidle' });
  }

  async gotoAdjustments() {
    await this.page.goto('/inventory/adjustments', { waitUntil: 'networkidle' });
  }

  async gotoTransactions() {
    await this.page.goto('/inventory/transactions', { waitUntil: 'domcontentloaded' });
  }

  async gotoRpt083() {
    await this.page.goto('/inventory/rpt083', { waitUntil: 'networkidle' });
  }
}

