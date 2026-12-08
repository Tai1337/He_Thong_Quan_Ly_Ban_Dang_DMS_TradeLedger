import { test, expect } from '@playwright/test';
import { API_URL, apiLogin, apiLogout, authHeaders } from '../helpers/admin-env';

test.describe('BATCH-002 API — Quản lý Nhà Phân Phối (Multi-NPP)', () => {
  let adminToken = '';

  test.beforeAll(async ({ request }) => {
    const session = await apiLogin(request, 'admin');
    adminToken = session.accessToken;
  });

  test.afterAll(async ({ request }) => {
    await apiLogout(request, adminToken);
  });

  test('TC-ADM-API-013: GET /api/distributors (ADMIN) trả đầy đủ danh sách NPP kèm warehouses, stats & overview', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/distributors`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThanOrEqual(2);
    expect(body.overview).toBeTruthy();

    const nppTest = body.data.find((d: any) => d.code === 'NPP-TEST');
    expect(nppTest).toBeTruthy();
    expect(Array.isArray(nppTest.warehouses)).toBe(true);
    expect(nppTest.stats).toBeTruthy();
    expect(typeof nppTest.stats.usersCount).toBe('number');
    expect(typeof nppTest.stats.retailersCount).toBe('number');
  });

  test('TC-ADM-API-014: GET /api/distributors/overview (ADMIN) trả đủ 8 KPI nhất quán toán học', async ({
    request,
  }) => {
    const [overviewRes, listRes] = await Promise.all([
      request.get(`${API_URL}/distributors/overview`, { headers: authHeaders(adminToken) }),
      request.get(`${API_URL}/distributors`, { headers: authHeaders(adminToken) }),
    ]);

    expect(overviewRes.status()).toBe(200);
    const ov = await overviewRes.json();
    const listBody = await listRes.json();

    const requiredKeys = [
      'totalDistributors',
      'activeDistributors',
      'totalUsers',
      'totalSalesOrders',
      'totalPurchaseOrders',
      'pendingClaimsCount',
      'activePromotionsCount',
      'totalClosedRevenue',
    ];
    for (const k of requiredKeys) {
      expect(typeof ov[k], `KPI ${k} phải là kiểu number`).toBe('number');
      expect(ov[k]).toBeGreaterThanOrEqual(0);
    }
    expect(ov.activeDistributors).toBeLessThanOrEqual(ov.totalDistributors);
    expect(ov.totalDistributors).toBe(listBody.overview.totalDistributors);
  });

  test('TC-ADM-API-015: GET /api/distributors lọc theo search và status (true / false / invalid)', async ({
    request,
  }) => {
    const searchRes = await request.get(`${API_URL}/distributors?search=NPP-TEST`, {
      headers: authHeaders(adminToken),
    });
    expect(searchRes.status()).toBe(200);
    const searchBody = await searchRes.json();
    expect(searchBody.data.length).toBe(1);
    expect(searchBody.data[0].code).toBe('NPP-TEST');

    const emptyRes = await request.get(`${API_URL}/distributors?search=__khong_ton_tai__`, {
      headers: authHeaders(adminToken),
    });
    expect(emptyRes.status()).toBe(200);
    expect((await emptyRes.json()).data).toEqual([]);

    const activeRes = await request.get(`${API_URL}/distributors?status=true`, {
      headers: authHeaders(adminToken),
    });
    expect(activeRes.status()).toBe(200);
    for (const d of (await activeRes.json()).data) {
      expect(d.status).toBe(true);
    }

    const inactiveRes = await request.get(`${API_URL}/distributors?status=false`, {
      headers: authHeaders(adminToken),
    });
    expect(inactiveRes.status()).toBe(200);
    for (const d of (await inactiveRes.json()).data) {
      expect(d.status).toBe(false);
    }

    const invalidStatusRes = await request.get(`${API_URL}/distributors?status=invalid`, {
      headers: authHeaders(adminToken),
    });
    expect([200, 400]).toContain(invalidStatusRes.status());
  });

  test('TC-ADM-API-016: Cách ly dữ liệu Đa NPP trên GET /api/distributors cho 5 tài khoản non-ADMIN (2 NPP khác nhau)', async ({
    request,
  }) => {
    const roles: Array<'accountant' | 'accountantDist2' | 'warehouse' | 'sales' | 'driver'> = [
      'accountant',
      'accountantDist2',
      'warehouse',
      'sales',
      'driver',
    ];

    for (const roleKey of roles) {
      const session = await apiLogin(request, roleKey);
      try {
        const res = await request.get(`${API_URL}/distributors`, {
          headers: authHeaders(session.accessToken),
        });
        expect(res.status(), `Role ${roleKey} gọi GET /distributors phải được 200`).toBe(200);
        const body = await res.json();
        expect(body.overview, `Role ${roleKey} không được xem overview toàn hệ thống`).toBeNull();
        expect(body.data.length, `Role ${roleKey} chỉ được thấy đúng 1 NPP của mình`).toBe(1);
        expect(String(body.data[0].id)).toBe(String(session.user.distributorId));
      } finally {
        await apiLogout(request, session.accessToken);
      }
    }
  });

  test('TC-ADM-API-017: POST /api/distributors chặn rỗng, null, khoảng trắng, trùng mã (kể cả lowercase) & trùng username kế toán', async ({
    request,
  }) => {
    const cases = [
      { label: 'body rỗng', data: {} },
      { label: 'code khoảng trắng', data: { code: '   ', name: 'Test NPP' } },
      { label: 'code & name null', data: { code: null, name: null } },
      { label: 'trùng mã lowercase có khoảng trắng', data: { code: '  npp-test  ', name: 'Dup Lower' } },
      {
        label: 'trùng initialAccountUsername KETOAN001',
        data: {
          code: `QA-DUP-USR-${Date.now()}`,
          name: 'Test Dup Initial User',
          initialAccountUsername: 'KETOAN001',
        },
      },
    ];

    for (const c of cases) {
      const res = await request.post(`${API_URL}/distributors`, {
        headers: authHeaders(adminToken),
        data: c.data,
      });
      expect(res.status(), `Trường hợp "${c.label}" phải trả 400`).toBe(400);
    }
  });

  test('TC-ADM-API-018: POST /api/distributors sai kiểu dữ liệu (code: number, name: boolean) phải trả 400, không crash 500', async ({
    request,
  }) => {
    const res = await request.post(`${API_URL}/distributors`, {
      headers: authHeaders(adminToken),
      data: { code: 12345, name: true },
    });
    expect(
      res.status(),
      `POST /distributors sai kiểu dữ liệu không được crash 500 (thực tế: ${res.status()})`,
    ).toBe(400);
  });

  test('TC-ADM-API-019: PUT & PATCH toggle-status /api/distributors/:id với ID 999999 (404) và ID abc (400)', async ({
    request,
  }) => {
    const put404 = await request.put(`${API_URL}/distributors/999999`, {
      headers: authHeaders(adminToken),
      data: { name: 'Ghost NPP' },
    });
    expect(put404.status()).toBe(404);

    const toggle404 = await request.patch(`${API_URL}/distributors/999999/toggle-status`, {
      headers: authHeaders(adminToken),
    });
    expect(toggle404.status()).toBe(404);

    const putBadId = await request.put(`${API_URL}/distributors/abc`, {
      headers: authHeaders(adminToken),
      data: { name: 'Bad ID' },
    });
    expect(putBadId.status(), `PUT /distributors/abc không được crash 500 (thực tế: ${putBadId.status()})`).toBe(400);

    const toggleBadId = await request.patch(`${API_URL}/distributors/abc/toggle-status`, {
      headers: authHeaders(adminToken),
    });
    expect(
      toggleBadId.status(),
      `PATCH /distributors/abc/toggle-status không được crash 500 (thực tế: ${toggleBadId.status()})`,
    ).toBe(400);
  });
});

