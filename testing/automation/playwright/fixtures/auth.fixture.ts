import { test as base, Page } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { ShellPage } from '../pages/ShellPage';
import { getAdminCredentials } from '../utils/env';

type DmsFixtures = {
  loginPage: LoginPage;
  shellPage: ShellPage;
  authenticatedPage: Page;
};

export const test = base.extend<DmsFixtures>({
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  shellPage: async ({ page }, use) => {
    await use(new ShellPage(page));
  },
  authenticatedPage: async ({ page }, use) => {
    const creds = getAdminCredentials();
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(creds.username, creds.password);
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 60_000 });
    await page.waitForLoadState('networkidle', { timeout: 60_000 });
    await use(page);
  },
});

export { expect } from '@playwright/test';

