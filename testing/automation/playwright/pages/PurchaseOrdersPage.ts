import { Locator, Page } from '@playwright/test';

export class PurchaseOrdersPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly tableRows: Locator;
  readonly clearFilterButton: Locator;
  readonly saveDraftButton: Locator;
  readonly submitApprovalButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: /Quản lý Đơn đặt hàng mua/i });
    this.tableRows = page.locator('table tbody tr');
    this.clearFilterButton = page.getByRole('button', { name: /Xoá bộ lọc|Xóa bộ lọc/i });
    this.saveDraftButton = page.getByRole('button', { name: /Lưu bản nháp/i });
    this.submitApprovalButton = page.getByRole('button', { name: /Lưu & Gửi Admin duyệt/i });
  }

  async gotoList() {
    await this.page.goto('/purchase/purchase-orders', { waitUntil: 'networkidle' });
  }

  async gotoCreate() {
    await this.page.goto('/purchase/purchase-orders/create', { waitUntil: 'networkidle' });
  }

  async gotoReceiving() {
    await this.page.goto('/purchase/receiving', { waitUntil: 'networkidle' });
  }
}

