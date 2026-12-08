import { test, expect } from '@playwright/test';
import { API_URL, apiLogin, apiLogout, authHeaders } from '../helpers/admin-env';

const ADMIN_ONLY_ENDPOINTS: Array<{ method: 'GET' | 'POST' | 'PUT' | 'PATCH'; path: string; data?: any }> = [
  { method: 'GET', path: '/auth/users' },
  { method: 'POST', path: '/auth/users', data: { username: 'forbid_test', fullName: 'X', roleId: '1' } },
  { method: 'GET', path: '/auth/roles' },
  { method: 'GET', path: '/auth/permissions' },
  { method: 'PUT', path: '/auth/roles/1/permissions', data: { permissionIds: ['1'] } },
  { method: 'GET', path: '/distributors/overview' },
  { method: 'POST', path: '/distributors', data: { code: 'FORBID', name: 'Forbid' } },
  { method: 'GET', path: '/shop/admin/registrations' },
  { method: 'GET', path: '/shop/admin/banners' },
  { method: 'PATCH', path: '/shop/admin/distributors/1/bank', data: { bankCode: 'MB' } },
];

test.describe('BATCH-002 API — Ma trận Phân quyền Đa vai trò (RBAC) & Bảo mật Token', () => {
  test('TC-ADM-API-031: Chặn truy cập ẩn danh (401) trên toàn bộ API Quản trị', async ({ request }) => {
    const anonEndpoints = [
      '/auth/users',
      '/auth/roles',
      '/auth/permissions',
      '/distributors',
      '/distributors/overview',
      '/shop/admin/registrations',
      '/shop/admin/banners',
      '/shop/admin/products-media',
      '/shop/admin/categories-media',
    ];

    for (const ep of anonEndpoints) {
      const res = await request.get(`${API_URL}${ep}`);
      expect(res.status(), `Anonymous GET ${ep} phải trả 401`).toBe(401);
    }
  });

  const nonAdminRoleTests: Array<{
    tcId: string;
    roleKey: 'accountant' | 'warehouse' | 'sales' | 'driver';
    label: string;
  }> = [
    { tcId: 'TC-ADM-API-032', roleKey: 'accountant', label: 'ACCOUNTANT (KETOAN001)' },
    { tcId: 'TC-ADM-API-033', roleKey: 'warehouse', label: 'WAREHOUSE_KEEPER (THUKHO001)' },
    { tcId: 'TC-ADM-API-034', roleKey: 'sales', label: 'SALES (NVBH001)' },
    { tcId: 'TC-ADM-API-035', roleKey: 'driver', label: 'DRIVER (NVGH001)' },
  ];

  for (const { tcId, roleKey, label } of nonAdminRoleTests) {
    test(`${tcId}: Chặn vai trò ${label} gọi toàn bộ API chỉ dành cho ADMIN (403)`, async ({
      request,
    }) => {
      const session = await apiLogin(request, roleKey);
      try {
        for (const ep of ADMIN_ONLY_ENDPOINTS) {
          const res = await request.fetch(`${API_URL}${ep.path}`, {
            method: ep.method,
            headers: authHeaders(session.accessToken),
            ...(ep.data ? { data: ep.data } : {}),
          });
          expect(
            res.status(),
            `${label} gọi ${ep.method} ${ep.path} phải bị chặn 403 (thực tế: ${res.status()})`,
          ).toBe(403);
        }
      } finally {
        await apiLogout(request, session.accessToken);
      }
    });
  }

  test('TC-ADM-API-036: Từ chối JWT giả mạo / sai chữ ký (401) trên API Quản trị', async ({
    request,
  }) => {
    const fakeHeaders = { Authorization: 'Bearer invalid.jwt.signature' };
    for (const ep of ['/auth/users', '/distributors/overview', '/shop/admin/registrations']) {
      const res = await request.get(`${API_URL}${ep}`, { headers: fakeHeaders });
      expect(res.status(), `Tampered JWT gọi ${ep} phải trả 401`).toBe(401);
    }
  });
});

