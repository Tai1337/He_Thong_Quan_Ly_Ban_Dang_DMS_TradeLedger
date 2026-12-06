import { Page } from '@playwright/test';

export class AdminPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async gotoUsers() {
    await this.page.goto('/admin/users', { waitUntil: 'networkidle' });
  }

  async gotoRoles() {
    await this.page.goto('/admin/roles-permissions', { waitUntil: 'networkidle' });
  }

  async gotoDistributors() {
    await this.page.goto('/admin/distributors', { waitUntil: 'networkidle' });
  }

  async gotoCustomerApprovals() {
    await this.page.goto('/admin/customer-approvals', { waitUntil: 'networkidle' });
  }
}

