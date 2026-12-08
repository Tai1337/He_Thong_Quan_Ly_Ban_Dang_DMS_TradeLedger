import { test, expect } from '@playwright/test';
import { uiLogin, uiClearSession, saveEvidenceScreenshot } from '../helpers/admin-env';

const ADMIN_ROUTES = [
  '/admin/users',
  '/admin/roles-permissions',
  '/admin/distributors',
  '/admin/customer-approvals',
];

const ADMIN_SENSITIVE_HEADINGS = [
  'Quản lý Người dùng & Cấp tài khoản theo NPP',
  'Quản lý Vai trò & Ma trận Phân quyền',
  'Quản trị Hệ thống Đại lý Nhà Phân Phối (NPP)',
  'Quản trị Web Bán Hàng & Duyệt Khách Hàng',
];

test.describe('BATCH-002 E2E — Phân quyền UI Đa vai trò (RBAC), TopNav & Responsive (7 TCs)', () => {
  test('TC-ADM-E2E-066: Người dùng ẩn danh truy cập trực tiếp 4 route /admin/* đều chuyển hướng về /login', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      for (const route of ADMIN_ROUTES) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForURL(/\/login/, { timeout: 20_000 });
        expect(page.url()).toContain('/login');
      }
    } finally {
      await context.close();
    }
  });

  const nonAdminMatrix: Array<{
    id: string;
    roleKey: 'accountant' | 'warehouse' | 'sales' | 'driver';
    label: string;
  }> = [
    { id: 'TC-ADM-E2E-067', roleKey: 'accountant', label: 'ACCOUNTANT (KETOAN001)' },
    { id: 'TC-ADM-E2E-068', roleKey: 'warehouse', label: 'WAREHOUSE_KEEPER (THUKHO001)' },
    { id: 'TC-ADM-E2E-069', roleKey: 'sales', label: 'SALES (NVBH001)' },
    { id: 'TC-ADM-E2E-070', roleKey: 'driver', label: 'DRIVER (NVGH001)' },
  ];

  for (const r of nonAdminMatrix) {
    test(`${r.id}: Vai trò ${r.label} bị chặn 403 trên cả 4 trang /admin/*`, async ({ page }) => {
      await uiClearSession(page);
      await uiLogin(page, r.roleKey);

      for (let i = 0; i < ADMIN_ROUTES.length; i += 1) {
        const route = ADMIN_ROUTES[i];
        await page.goto(route, { waitUntil: 'networkidle' });
        const bodyText = await page.locator('body').innerText();
        const isBlocked =
          bodyText.includes('403') ||
          bodyText.includes('Không có quyền truy cập') ||
          !page.url().includes(route);

        if (!isBlocked) {
          await saveEvidenceScreenshot(page, `${r.id}-${r.roleKey}-bypass-${i}.png`);
        }
        expect(isBlocked, `${r.label} phải bị chặn tại ${route}`).toBe(true);
        expect(bodyText).not.toContain(ADMIN_SENSITIVE_HEADINGS[i]);
      }
    });
  }

  test('TC-ADM-E2E-071: Điều hướng menu "Hệ thống" trên TopNav qua cả 4 trang Admin + F5 reload giữ đúng route', async ({
    page,
  }) => {
    await uiLogin(page, 'admin');

    const menuItems = [
      { label: 'Quản lý Người dùng', expectedUrl: '/admin/users' },
      { label: 'Ma trận Phân quyền (Roles)', expectedUrl: '/admin/roles-permissions' },
      { label: 'Quản lý NPP trực thuộc', expectedUrl: '/admin/distributors' },
      { label: 'Duyệt Khách hàng Web Shop', expectedUrl: '/admin/customer-approvals' },
    ];

    for (const item of menuItems) {
      await page.locator('.dms-menu-trigger', { hasText: 'Hệ thống' }).hover();
      const subBtn = page.locator('.dms-submenu-item', { hasText: item.label });
      await expect(subBtn).toBeVisible();
      await subBtn.click();
      await page.waitForURL((u) => u.pathname === item.expectedUrl, { timeout: 20_000 });
      await page.waitForLoadState('networkidle');
      await expect(page.locator('h1').first()).toBeVisible();
    }

    // F5 trên trang cuối vẫn giữ đúng route
    await page.reload({ waitUntil: 'networkidle' });
    expect(page.url()).toContain('/admin/customer-approvals');
  });

  test('TC-ADM-E2E-072: Kiểm tra Responsive (Desktop 1440x900 & Mobile 390x844) trên cả 4 trang /admin/*', async ({
    page,
  }) => {
    await uiLogin(page, 'admin');

    await page.setViewportSize({ width: 1440, height: 900 });
    for (const route of ADMIN_ROUTES) {
      await page.goto(route, { waitUntil: 'networkidle' });
      await expect(page.locator('h1').first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `Desktop overflow trên ${route}: ${overflow}px`).toBeLessThanOrEqual(40);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ADMIN_ROUTES) {
      await page.goto(route, { waitUntil: 'networkidle' });
      await expect(page.locator('h1').first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      if (overflow > 40) {
        await saveEvidenceScreenshot(page, `TC-ADM-E2E-072-mobile-overflow-${route.replace(/\W+/g, '_')}.png`);
      }
      expect(overflow, `Mobile (390px) tràn ngang trên ${route}: ${overflow}px`).toBeLessThanOrEqual(40);
    }
  });
});
