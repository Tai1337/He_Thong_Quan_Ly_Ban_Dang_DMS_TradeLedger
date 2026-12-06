import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const SCREENSHOT_DIR = path.resolve(
  __dirname,
  '../../../../../../reports/batch-001/authentication/screenshots',
);

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

export function getApiBaseUrl(): string {
  // Local-first default unless explicitly configured
  return (process.env.PLAYWRIGHT_API_URL || 'http://localhost:3001/api').replace(/\/$/, '');
}

export function getFrontendBaseUrl(): string {
  return (process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
}

export interface RoleAccount {
  roleCode: 'ADMIN' | 'ACCOUNTANT' | 'WAREHOUSE_KEEPER' | 'SALES' | 'DRIVER';
  username: string;
  password: string;
  email?: string;
  expectedDistributorCode?: string | null;
}

function requireEnv(name: string): string {
  const val = process.env[name]?.trim();
  if (!val) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return val;
}

export function getRoleAccounts(): Record<string, RoleAccount> {
  const sharedPass = requireEnv('QA_TEST_PASS');
  return {
    ADMIN: {
      roleCode: 'ADMIN',
      username: requireEnv('QA_ADMIN_USER'),
      password: process.env.QA_ADMIN_PASS?.trim() || sharedPass,
      expectedDistributorCode: null,
    },
    ACCOUNTANT: {
      roleCode: 'ACCOUNTANT',
      username: requireEnv('QA_ACCOUNTANT_USER'),
      password: sharedPass,
      expectedDistributorCode: 'NPP-TEST',
    },
    ACCOUNTANT_NPP2: {
      roleCode: 'ACCOUNTANT',
      username: requireEnv('QA_ACCOUNTANT_NPP2_USER'),
      password: sharedPass,
      expectedDistributorCode: 'G-10KF1292',
    },
    WAREHOUSE_KEEPER: {
      roleCode: 'WAREHOUSE_KEEPER',
      username: requireEnv('QA_WAREHOUSE_USER'),
      password: sharedPass,
      expectedDistributorCode: 'NPP-TEST',
    },
    SALES: {
      roleCode: 'SALES',
      username: requireEnv('QA_SALES_USER'),
      password: sharedPass,
      email: process.env.QA_SALES_EMAIL?.trim() || 'an.nguyen@dms.vn',
      expectedDistributorCode: 'NPP-TEST',
    },
    DRIVER: {
      roleCode: 'DRIVER',
      username: requireEnv('QA_DRIVER_USER'),
      password: sharedPass,
      expectedDistributorCode: 'NPP-TEST',
    },
  };
}

export function screenshotPath(filename: string): string {
  return path.join(SCREENSHOT_DIR, filename);
}
