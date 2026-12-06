import { Locator, Page } from '@playwright/test';

export class SalesOrdersPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly createButton: Locator;
  readonly searchCodeInput: Locator;
  readonly searchButton: Locator;
  readonly clearFilterButton: Locator;
  readonly tableRows: Locator;
  readonly nextPageButton: Locator;
  readonly prevPageButton: Locator;
  readonly pageSizeSelect: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: /Danh sách Đơn bán hàng/i });
    this.createButton = page.getByRole('button', { name: /Tạo đơn bán hàng/i });
    this.searchCodeInput = page.getByPlaceholder('Mã đơn hàng (SO-...)');
    this.searchButton = page.getByRole('button', { name: 'Tìm kiếm', exact: true });
    this.clearFilterButton = page.getByRole('button', { name: /Xoá lọc/i });
    this.tableRows = page.locator('table tbody tr');
    this.nextPageButton = page.getByRole('button', { name: /Trang sau/i });
    this.prevPageButton = page.getByRole('button', { name: /Trang trước/i });
    this.pageSizeSelect = page.locator('select').filter({ hasText: 'đơn mỗi trang' });
  }

  async goto(withCreate = false) {
    await this.page.goto(withCreate ? '/sales/sales-orders?create=true' : '/sales/sales-orders', {
      waitUntil: 'networkidle',
    });
  }

  async openFirstOrderDetail() {
    await this.tableRows.first().locator('a, button').first().click();
    await this.page.waitForLoadState('networkidle');
  }
}

