import { Locator, Page } from '@playwright/test';

export class DeliveryTripsPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly createTripButton: Locator;
  readonly autoDispatchButton: Locator;
  readonly tableRows: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: /Quản Lý Chuyến Xe Vận Chuyển/i });
    this.createTripButton = page.getByRole('button', { name: /Khởi Tạo Chuyến Xe/i });
    this.autoDispatchButton = page.getByRole('button', { name: /Điều Phối Tự Động/i });
    this.tableRows = page.locator('table tbody tr');
  }

  async goto() {
    await this.page.goto('/logistics/delivery-trips', { waitUntil: 'networkidle' });
  }
}

