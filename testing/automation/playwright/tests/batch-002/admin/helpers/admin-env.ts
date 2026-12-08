import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { APIRequestContext, Page } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const FRONTEND_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173';
export const API_URL = process.env.PLAYWRIGHT_API_URL || 'http://localhost:3001/api';

export const SCREENSHOT_DIR = path.resolve(
  __dirname,
  '../../../../../../reports/batch-002/admin/screenshots',
);

const sharedTestPass = process.env.QA_TEST_PASS || '';

export const ACCOUNTS = {
  admin: {
    username: process.env.QA_ADMIN_USER || '',
    password: process.env.QA_ADMIN_PASS || sharedTestPass,
    roleCode: 'ADMIN',
  },
  accountant: {
    username: process.env.QA_ACCOUNTANT_USER || '',
    password: process.env.QA_ACCOUNTANT_PASS || sharedTestPass,
    roleCode: 'ACCOUNTANT',
  },
  accountantDist2: {
    username: process.env.QA_ACCOUNTANT2_USER || '',
    password: process.env.QA_ACCOUNTANT2_PASS || sharedTestPass,
    roleCode: 'ACCOUNTANT',
  },
  warehouse: {
    username: process.env.QA_WAREHOUSE_USER || '',
    password: process.env.QA_WAREHOUSE_PASS || sharedTestPass,
    roleCode: 'WAREHOUSE_KEEPER',
  },
  sales: {
    username: process.env.QA_SALES_USER || '',
    password: process.env.QA_SALES_PASS || sharedTestPass,
    roleCode: 'SALES',
  },
  driver: {
    username: process.env.QA_DRIVER_USER || '',
    password: process.env.QA_DRIVER_PASS || sharedTestPass,
    roleCode: 'DRIVER',
  },
};

export function assertAccountConfigured(key: keyof typeof ACCOUNTS) {
  const acc = ACCOUNTS[key];
  if (!acc.username || !acc.password) {
    throw new Error(
      `Missing QA env credentials for role "${key}". Provide QA_*_USER and QA_TEST_PASS env vars.`,
    );
  }
  return acc;
}

export interface ApiLoginSession {
  accessToken: string;
  user: {
    id: string;
    username: string;
    roleCode: string;
    distributorId: string | null;
    [key: string]: unknown;
  };
}

export async function apiLogin(
  request: APIRequestContext,
  key: keyof typeof ACCOUNTS,
): Promise<ApiLoginSession> {
  const { username, password } = assertAccountConfigured(key);
  const res = await request.post(`${API_URL}/auth/login`, {
    data: { username, password },
  });
  if (!res.ok()) {
    throw new Error(`API login failed for role "${key}" with HTTP ${res.status()}`);
  }
  const body = await res.json();
  if (!body?.accessToken || !body?.user) {
    throw new Error(`API login response missing accessToken/user for role "${key}"`);
  }
  return {
    accessToken: body.accessToken,
    user: body.user,
  };
}

export async function apiLogout(request: APIRequestContext, accessToken?: string): Promise<void> {
  if (!accessToken) return;
  await request
    .post(`${API_URL}/auth/logout`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    .catch(() => {});
}

export function authHeaders(accessToken: string): Record<string, string> {
  return {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
}

export async function uiLogin(page: Page, key: keyof typeof ACCOUNTS): Promise<void> {
  const { username, password } = assertAccountConfigured(key);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  const userInput = page
    .locator('input[placeholder*="Tên đăng nhập"], input[name="username"], input[type="text"]')
    .first();
  const passInput = page.locator('input[type="password"]').first();
  await userInput.waitFor({ state: 'visible', timeout: 20_000 });
  await userInput.fill(username);
  await passInput.fill(password);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 30_000 });
}

export async function uiClearSession(page: Page): Promise<void> {
  await page
    .evaluate(() => {
      localStorage.removeItem('access_token');
      localStorage.removeItem('current_user');
      localStorage.removeItem('selected_distributor_id');
    })
    .catch(() => {});
  await page.context().clearCookies();
}

export async function saveEvidenceScreenshot(page: Page, fileName: string): Promise<string> {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const target = path.join(SCREENSHOT_DIR, fileName);
  await page.screenshot({ path: target, fullPage: true });
  return target;
}

