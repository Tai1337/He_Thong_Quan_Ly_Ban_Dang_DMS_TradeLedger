import { test, expect, Page, APIRequestContext } from '@playwright/test';
import { getApiBaseUrl, getRoleAccounts, RoleAccount, screenshotPath } from '../helpers/auth-env';

const API = getApiBaseUrl();

async function loginViaUi(page: Page, account: RoleAccount) {
  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.getByPlaceholder('Ví dụ: admin hoặc user@npp.com').fill(account.username);
  await page.getByPlaceholder('Nhập mật khẩu của bạn').fill(account.password);
  const resPromise = page.waitForResponse(
    (res) => res.url().includes('/api/login') && res.request().method() === 'POST',
  );
  await page.getByRole('button', { name: /Đăng nhập vào hệ thống|Đang xác thực/i }).click();
  const res = await resPromise;
  expect(res.status()).toBe(200);
  await page.waitForURL((u) => !u.pathname.includes('/login'));
  const token = await page.evaluate(() => localStorage.getItem('access_token') || '');
  expect(token.length).toBeGreaterThan(10);
  return token;
}

async function logoutClean(page: Page, request: APIRequestContext, token?: string) {
  if (token) {
    await request
      .post(`${API}/auth/logout`, { headers: { Authorization: `Bearer ${token}` } })
      .catch(() => {});
  }
  await page
    .evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    })
    .catch(() => {});
}

test.describe('BATCH-001 E2E | Ma trận Phân quyền UI Đa vai trò (RBAC — 6 TCs)', () => {
  test('[TC-AUTH-B1-025] Chặn truy cập ẩn danh trên 6 route bảo vệ và 3 API bảo vệ', async ({ page, request }) => {
    const protectedRoutes = [
      '/',
      '/sales/sales-orders',
      '/purchase/purchase-orders',
      '/inventory/rpt083',
      '/admin/users',
      '/warehouse',
    ];
    for (const route of protectedRoutes) {
      await page.goto(route, { waitUntil: 'networkidle' });
      await expect(page, `Route ${route} không redirect về /login khi chưa đăng nhập`).toHaveURL(/\/login/);
    }

    for (const apiPath of ['/auth/me', '/auth/users', '/sales-orders']) {
      const res = await request.get(`${API}${apiPath}`);
      expect(res.status(), `API ${apiPath} không trả 401 khi ẩn danh`).toBe(401);
    }
  });

  test('[TC-AUTH-B1-026] RBAC cho vai trò SALES (NVBH001): route được phép, route cấm 403 & API Admin 403', async ({
    page,
    request,
  }) => {
    const token = await loginViaUi(page, getRoleAccounts().SALES);
    try {
      for (const allowed of ['/sales/sales-orders', '/inventory/rpt083']) {
        await page.goto(allowed, { waitUntil: 'networkidle' });
        await expect(page.getByText('403 — Không có quyền truy cập')).not.toBeVisible();
      }
      for (const denied of ['/admin/users', '/purchase/purchase-orders', '/reports/profit-and-loss', '/warehouse']) {
        await page.goto(denied, { waitUntil: 'networkidle' });
        await expect(page.getByText('403 — Không có quyền truy cập')).toBeVisible();
      }
      for (const apiPath of ['/auth/users', '/auth/roles', '/auth/permissions']) {
        const res = await request.get(`${API}${apiPath}`, { headers: { Authorization: `Bearer ${token}` } });
        expect(res.status()).toBe(403);
      }
    } finally {
      await logoutClean(page, request, token);
    }
  });

  test('[TC-AUTH-B1-027] RBAC cho vai trò ACCOUNTANT (KETOAN001): nghiệp vụ OK, Admin & Hiệu suất đa NPP bị chặn 403', async ({
    page,
    request,
  }) => {
    const token = await loginViaUi(page, getRoleAccounts().ACCOUNTANT);
    try {
      for (const allowed of [
        '/sales/sales-orders',
        '/purchase/purchase-orders',
        '/reports/profit-and-loss',
        '/promotions/claims',
      ]) {
        await page.goto(allowed, { waitUntil: 'networkidle' });
        await expect(page.getByText('403 — Không có quyền truy cập')).not.toBeVisible();
      }
      for (const denied of ['/admin/users', '/admin/distributors', '/reports/distributor-performance']) {
        await page.goto(denied, { waitUntil: 'networkidle' });
        await expect(page.getByText('403 — Không có quyền truy cập')).toBeVisible();
      }
      for (const apiPath of ['/auth/users', '/auth/roles']) {
        const res = await request.get(`${API}${apiPath}`, { headers: { Authorization: `Bearer ${token}` } });
        expect(res.status()).toBe(403);
      }
    } finally {
      await logoutClean(page, request, token);
    }
  });

  test('[TC-AUTH-B1-028] RBAC cho vai trò WAREHOUSE_KEEPER (THUKHO001): Thủ kho OK, Admin/Bán hàng/Tài chính bị chặn 403', async ({
    page,
    request,
  }) => {
    const token = await loginViaUi(page, getRoleAccounts().WAREHOUSE_KEEPER);
    try {
      for (const allowed of ['/warehouse', '/warehouse/stocktake', '/inventory/rpt083']) {
        await page.goto(allowed, { waitUntil: 'networkidle' });
        await expect(page.getByText('403 — Không có quyền truy cập')).not.toBeVisible();
      }
      for (const denied of ['/admin/users', '/sales/sales-orders', '/reports/profit-and-loss']) {
        await page.goto(denied, { waitUntil: 'networkidle' });
        await expect(page.getByText('403 — Không có quyền truy cập')).toBeVisible();
      }
      const apiRes = await request.get(`${API}/auth/users`, { headers: { Authorization: `Bearer ${token}` } });
      expect(apiRes.status()).toBe(403);
    } finally {
      await logoutClean(page, request, token);
    }
  });

  test('[TC-AUTH-B1-029] RBAC cho vai trò DRIVER (NVGH001): Chuyến xe giao hàng OK & lối tắt điều hướng, phân hệ khác bị chặn 403', async ({
    page,
    request,
  }) => {
    const token = await loginViaUi(page, getRoleAccounts().DRIVER);
    try {
      await page.waitForLoadState('networkidle');
      const hasMenu = await page.getByText(/Chuyến xe & Điều phối giao/i).first().isVisible().catch(() => false);
      if (!hasMenu) {
        await page.screenshot({ path: screenshotPath('BUG-AUTH-009-driver-missing-nav-menu.png'), fullPage: true });
      }
      expect(hasMenu, 'DRIVER phải thấy menu/lối tắt Chuyến xe & Điều phối giao trên TopNav/Trang chủ').toBe(true);

      await page.goto('/logistics/delivery-trips', { waitUntil: 'networkidle' });
      await expect(page.getByText('403 — Không có quyền truy cập')).not.toBeVisible();

      for (const denied of ['/admin/users', '/sales/sales-orders', '/purchase/purchase-orders', '/inventory/rpt083']) {
        await page.goto(denied, { waitUntil: 'networkidle' });
        await expect(page.getByText('403 — Không có quyền truy cập')).toBeVisible();
      }
      const apiRes = await request.get(`${API}/auth/users`, { headers: { Authorization: `Bearer ${token}` } });
      expect(apiRes.status()).toBe(403);
    } finally {
      await logoutClean(page, request, token);
    }
  });

  test('[TC-AUTH-B1-030] RBAC ADMIN toàn quyền quản trị trên 3 route & 3 API quản trị', async ({ page, request }) => {
    const adminToken = await loginViaUi(page, getRoleAccounts().ADMIN);
    try {
      for (const adminRoute of ['/admin/users', '/admin/roles-permissions', '/admin/distributors']) {
        await page.goto(adminRoute, { waitUntil: 'networkidle' });
        await expect(page.getByText('403 — Không có quyền truy cập')).not.toBeVisible();
      }
      for (const apiPath of ['/auth/roles', '/auth/permissions', '/auth/users']) {
        const res = await request.get(`${API}${apiPath}`, { headers: { Authorization: `Bearer ${adminToken}` } });
        expect(res.status()).toBe(200);
      }
    } finally {
      await logoutClean(page, request, adminToken);
    }
  });
});

