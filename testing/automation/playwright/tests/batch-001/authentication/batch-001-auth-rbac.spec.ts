import { test, expect, Page, APIRequestContext } from '@playwright/test';
import { getApiBaseUrl, getRoleAccounts, RoleAccount, screenshotPath } from './helpers/auth-env';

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
      .catch(() => { });
  }
  await page
    .evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    })
    .catch(() => { });
}

test.describe('BATCH-001 | Authorization Matrix (Anonymous, 5 Roles & Multi-Tenant Data Isolation)', () => {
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

    const protectedApis = ['/auth/me', '/auth/users', '/sales-orders'];
    for (const apiPath of protectedApis) {
      const res = await request.get(`${API}${apiPath}`);
      expect(res.status(), `API ${apiPath} không trả 401 khi không có token`).toBe(401);
    }
  });

  test('[TC-AUTH-B1-026] RBAC cho vai trò SALES (NVBH001): route được phép, route cấm 403 & API Admin 403', async ({
    page,
    request,
  }) => {
    const sales = getRoleAccounts().SALES;
    const token = await loginViaUi(page, sales);

    try {
      // Được phép
      for (const allowed of ['/sales/sales-orders', '/inventory/rpt083']) {
        await page.goto(allowed, { waitUntil: 'networkidle' });
        await expect(page.getByText('403 — Không có quyền truy cập')).not.toBeVisible();
      }

      // Bị cấm trên UI
      for (const denied of ['/admin/users', '/purchase/purchase-orders', '/reports/profit-and-loss', '/warehouse']) {
        await page.goto(denied, { waitUntil: 'networkidle' });
        await expect(
          page.getByText('403 — Không có quyền truy cập'),
          `SALES phải bị chặn 403 tại ${denied}`,
        ).toBeVisible();
      }

      // Bị cấm trên API Admin
      for (const apiPath of ['/auth/users', '/auth/roles', '/auth/permissions']) {
        const res = await request.get(`${API}${apiPath}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        expect(res.status(), `SALES gọi ${apiPath} phải trả 403`).toBe(403);
      }
    } finally {
      await logoutClean(page, request, token);
    }
  });

  test('[TC-AUTH-B1-027] RBAC cho vai trò ACCOUNTANT (KETOAN001): route nghiệp vụ OK, Admin & Hiệu suất đa NPP bị chặn 403', async ({
    page,
    request,
  }) => {
    const acc = getRoleAccounts().ACCOUNTANT;
    const token = await loginViaUi(page, acc);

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
        await expect(
          page.getByText('403 — Không có quyền truy cập'),
          `ACCOUNTANT phải bị chặn 403 tại ${denied}`,
        ).toBeVisible();
      }

      for (const apiPath of ['/auth/users', '/auth/roles']) {
        const res = await request.get(`${API}${apiPath}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        expect(res.status(), `ACCOUNTANT gọi ${apiPath} phải trả 403`).toBe(403);
      }
    } finally {
      await logoutClean(page, request, token);
    }
  });

  test('[TC-AUTH-B1-028] RBAC cho vai trò WAREHOUSE_KEEPER (THUKHO001): không gian Thủ kho OK, Admin/Bán hàng/Tài chính bị chặn 403', async ({
    page,
    request,
  }) => {
    const wh = getRoleAccounts().WAREHOUSE_KEEPER;
    const token = await loginViaUi(page, wh);

    try {
      for (const allowed of ['/warehouse', '/warehouse/stocktake', '/inventory/rpt083']) {
        await page.goto(allowed, { waitUntil: 'networkidle' });
        await expect(page.getByText('403 — Không có quyền truy cập')).not.toBeVisible();
      }

      for (const denied of ['/admin/users', '/sales/sales-orders', '/reports/profit-and-loss']) {
        await page.goto(denied, { waitUntil: 'networkidle' });
        await expect(
          page.getByText('403 — Không có quyền truy cập'),
          `WAREHOUSE_KEEPER phải bị chặn 403 tại ${denied}`,
        ).toBeVisible();
      }

      const apiRes = await request.get(`${API}/auth/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(apiRes.status()).toBe(403);
    } finally {
      await logoutClean(page, request, token);
    }
  });

  test('[TC-AUTH-B1-029] RBAC cho vai trò DRIVER (NVGH001): Chuyến xe giao hàng OK, các phân hệ khác bị chặn 403', async ({
    page,
    request,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    const token = await loginViaUi(page, driver);

    try {
      await page.waitForLoadState('networkidle');
      // Kiểm chứng BUG-AUTH-009: DRIVER phải thấy menu và lối tắt Chuyến xe & Điều phối giao trên giao diện
      await expect(page.getByText(/Chuyến xe & Điều phối giao/i).first()).toBeVisible();
      await page.screenshot({
        path: screenshotPath('BUG-AUTH-009-driver-missing-nav-menu.png'),
        fullPage: true,
      });

      await page.goto('/logistics/delivery-trips', { waitUntil: 'networkidle' });
      await expect(page.getByText('403 — Không có quyền truy cập')).not.toBeVisible();

      for (const denied of [
        '/admin/users',
        '/sales/sales-orders',
        '/purchase/purchase-orders',
        '/inventory/rpt083',
      ]) {
        await page.goto(denied, { waitUntil: 'networkidle' });
        await expect(
          page.getByText('403 — Không có quyền truy cập'),
          `DRIVER phải bị chặn 403 tại ${denied}`,
        ).toBeVisible();
      }

      const apiRes = await request.get(`${API}/auth/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(apiRes.status()).toBe(403);
    } finally {
      await logoutClean(page, request, token);
    }
  });

  test('[TC-AUTH-B1-030] RBAC ADMIN toàn quyền quản trị & Cô lập dữ liệu đa NPP (KETOAN001 không thể xem chéo dữ liệu NPP khác)', async ({
    page,
    request,
  }) => {
    const accounts = getRoleAccounts();

    // 1. ADMIN toàn quyền quản trị
    const adminToken = await loginViaUi(page, accounts.ADMIN);
    try {
      for (const adminRoute of ['/admin/users', '/admin/roles-permissions', '/admin/distributors']) {
        await page.goto(adminRoute, { waitUntil: 'networkidle' });
        await expect(page.getByText('403 — Không có quyền truy cập')).not.toBeVisible();
      }
      for (const apiPath of ['/auth/roles', '/auth/permissions', '/auth/users']) {
        const res = await request.get(`${API}${apiPath}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        expect(res.status(), `ADMIN gọi ${apiPath} phải trả 200`).toBe(200);
      }
    } finally {
      await logoutClean(page, request, adminToken);
    }

    // 2. Multi-Tenant Data Isolation: KETOAN001 (NPP-TEST) cố truyền distributorId của kt_kf1292 (G-10KF1292)
    const loginAcc1 = await request.post(`${API}/auth/login`, {
      data: { username: accounts.ACCOUNTANT.username, password: accounts.ACCOUNTANT.password },
    });
    expect(loginAcc1.status()).toBe(200);
    const acc1Body = await loginAcc1.json();

    const loginAcc2 = await request.post(`${API}/auth/login`, {
      data: { username: accounts.ACCOUNTANT_NPP2.username, password: accounts.ACCOUNTANT_NPP2.password },
    });
    expect(loginAcc2.status()).toBe(200);
    const acc2Body = await loginAcc2.json();

    const dist1Id = String(acc1Body.user?.distributorId);
    const dist2Id = String(acc2Body.user?.distributorId);
    expect(dist1Id).not.toBe(dist2Id);

    try {
      // KETOAN001 cố truy vấn sales-orders của distributorId thuộc NPP 2
      const crossRes = await request.get(`${API}/sales-orders?distributorId=${dist2Id}&limit=50`, {
        headers: { Authorization: `Bearer ${acc1Body.accessToken}` },
      });

      if (crossRes.status() === 200) {
        const crossData = await crossRes.json();
        const rows = Array.isArray(crossData) ? crossData : crossData.data || crossData.orders || [];
        const leakedRows = rows.filter(
          (r: any) => r?.distributorId != null && String(r.distributorId) !== dist1Id,
        );
        if (leakedRows.length > 0) {
          await page.goto('/login').catch(() => { });
          await page.screenshot({ path: screenshotPath('BUG-TC-AUTH-B1-030-cross-tenant-context.png') }).catch(() => { });
        }
        expect(
          leakedRows.length,
          `LỖ HỔNG CÔ LẬP DỮ LIỆU (IDOR): Tài khoản NPP #${dist1Id} đọc được ${leakedRows.length} đơn bán hàng thuộc NPP #${dist2Id} khi truyền ?distributorId=${dist2Id}`,
        ).toBe(0);
      } else {
        expect([403, 400]).toContain(crossRes.status());
      }
    } finally {
      await request
        .post(`${API}/auth/logout`, { headers: { Authorization: `Bearer ${acc1Body.accessToken}` } })
        .catch(() => { });
      await request
        .post(`${API}/auth/logout`, { headers: { Authorization: `Bearer ${acc2Body.accessToken}` } })
        .catch(() => { });
    }
  });
});
