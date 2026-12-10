import { test, expect } from '@playwright/test';
import { API_URL, apiLogin, apiLogout, authHeaders, type ApiLoginSession } from '../helpers/ops-env';

test.describe('BATCH-011 API — Sales Routes, Notifications & Health (24 TCs — Zero Staging DB Mutation)', () => {
  let admin: ApiLoginSession;
  let accountant: ApiLoginSession;
  let accountantDist2: ApiLoginSession;
  let warehouse: ApiLoginSession;
  let sales: ApiLoginSession;
  let driver: ApiLoginSession;
  let dist1RouteId: string | null = null;

  test.beforeAll(async ({ request }) => {
    admin = await apiLogin(request, 'admin');
    accountant = await apiLogin(request, 'accountant');
    accountantDist2 = await apiLogin(request, 'accountantDist2');
    warehouse = await apiLogin(request, 'warehouse');
    sales = await apiLogin(request, 'sales');
    driver = await apiLogin(request, 'driver');

    const routesRes = await request.get(`${API_URL}/sales-routes?distributorId=1`, {
      headers: authHeaders(accountant.accessToken),
    });
    if (routesRes.ok()) {
      const list = await routesRes.json();
      if (Array.isArray(list) && list.length > 0) {
        dist1RouteId = String(list[0].id);
      }
    }
  });

  test.afterAll(async ({ request }) => {
    await Promise.all([
      apiLogout(request, admin?.accessToken),
      apiLogout(request, accountant?.accessToken),
      apiLogout(request, accountantDist2?.accessToken),
      apiLogout(request, warehouse?.accessToken),
      apiLogout(request, sales?.accessToken),
      apiLogout(request, driver?.accessToken),
    ]);
  });

  // =========================================================================
  // 1. HEALTH CHECK (Public) — TC-OPS-API-001..002
  // =========================================================================
  test('TC-OPS-API-001: GET /health công khai (không cần token) trả 200 với status=ok & database=up', async ({ request }) => {
    const res = await request.get(`${API_URL}/health`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.info?.database?.status ?? body.details?.database?.status).toBe('up');
  });

  test('TC-OPS-API-002: GET /health phản hồi ổn định, không lộ stack trace hay thông tin nhạy cảm', async ({ request }) => {
    const t0 = Date.now();
    const res = await request.get(`${API_URL}/health`);
    const elapsed = Date.now() - t0;
    expect(res.status()).toBe(200);
    expect(elapsed).toBeLessThan(15_000);
    const raw = await res.text();
    expect(raw).not.toMatch(/DATABASE_URL|JWT_SECRET|password|mysql:\/\//i);
  });

  // =========================================================================
  // 2. UNAUTHENTICATED 401 — TC-OPS-API-003..004
  // =========================================================================
  test('TC-OPS-API-003: Unauthenticated GET /sales-routes & /sales-routes/weekly bị chặn 401', async ({ request }) => {
    const r1 = await request.get(`${API_URL}/sales-routes`);
    const r2 = await request.get(`${API_URL}/sales-routes/weekly`);
    expect(r1.status()).toBe(401);
    expect(r2.status()).toBe(401);
  });

  test('TC-OPS-API-004: Unauthenticated GET /notifications & /notifications/unread-count bị chặn 401', async ({ request }) => {
    const r1 = await request.get(`${API_URL}/notifications`);
    const r2 = await request.get(`${API_URL}/notifications/unread-count`);
    expect(r1.status()).toBe(401);
    expect(r2.status()).toBe(401);
  });

  // =========================================================================
  // 3. GET /sales-routes & /weekly — TC-OPS-API-005..008
  // =========================================================================
  test('TC-OPS-API-005: ACCOUNTANT & ADMIN đọc GET /sales-routes và GET /sales-routes/weekly trả 200 đúng cấu trúc', async ({ request }) => {
    const r1 = await request.get(`${API_URL}/sales-routes?distributorId=1`, { headers: authHeaders(accountant.accessToken) });
    expect(r1.status()).toBe(200);
    const list = await r1.json();
    expect(Array.isArray(list)).toBe(true);

    const r2 = await request.get(`${API_URL}/sales-routes/weekly?distributorId=1`, { headers: authHeaders(admin.accessToken) });
    expect(r2.status()).toBe(200);
    const weekly = await r2.json();
    expect(weekly).toBeTruthy();
    expect(typeof weekly).toBe('object');
  });

  test('TC-OPS-API-006: RBAC — DRIVER và WAREHOUSE_KEEPER không được đọc GET /sales-routes & /weekly (phải trả 403)', async ({ request }) => {
    const rDriver = await request.get(`${API_URL}/sales-routes?distributorId=1`, { headers: authHeaders(driver.accessToken) });
    const rWh = await request.get(`${API_URL}/sales-routes/weekly?distributorId=1`, { headers: authHeaders(warehouse.accessToken) });
    expect.soft(rDriver.status(), 'BUG: DRIVER đọc được GET /sales-routes').toBe(403);
    expect.soft(rWh.status(), 'BUG: WAREHOUSE_KEEPER đọc được GET /sales-routes/weekly').toBe(403);
    expect(rDriver.status()).toBe(403);
    expect(rWh.status()).toBe(403);
  });

  test('TC-OPS-API-007: CRITICAL IDOR — NPP 2 (kt_kf1292) gọi GET /sales-routes?distributorId=1 không được đọc tuyến NPP 1', async ({ request }) => {
    const res = await request.get(`${API_URL}/sales-routes?distributorId=1`, {
      headers: authHeaders(accountantDist2.accessToken),
    });
    if (res.status() === 200) {
      const body = await res.json();
      const leaked = Array.isArray(body) && body.some((r: any) => String(r.distributorId ?? '1') === '1');
      expect(leaked, 'BUG CRITICAL IDOR: NPP 2 đọc được tuyến bán hàng của NPP 1').toBe(false);
    } else {
      expect(res.status()).toBe(403);
    }
  });

  test('TC-OPS-API-008: BVA — GET /sales-routes?distributorId=abc và /weekly?salesRepId=abc phải trả 400 (không crash 500 BigInt)', async ({ request }) => {
    const r1 = await request.get(`${API_URL}/sales-routes?distributorId=abc`, { headers: authHeaders(admin.accessToken) });
    const r2 = await request.get(`${API_URL}/sales-routes/weekly?salesRepId=abc`, { headers: authHeaders(admin.accessToken) });
    expect.soft(r1.status(), 'BUG: distributorId=abc gây crash 500').toBe(400);
    expect.soft(r2.status(), 'BUG: salesRepId=abc gây crash 500').toBe(400);
    expect(r1.status()).toBe(400);
    expect(r2.status()).toBe(400);
  });

  // =========================================================================
  // 4. POST /sales-routes (Negative/RBAC/IDOR — Safe, Zero DB Write) — TC-OPS-API-009..012
  // =========================================================================
  test('TC-OPS-API-009: RBAC — DRIVER, WAREHOUSE_KEEPER, SALES gửi POST /sales-routes (payload thiếu name an toàn) phải bị chặn 403', async ({ request }) => {
    const safeInvalidBody = { name: '', salesRepId: '' };
    const rDriver = await request.post(`${API_URL}/sales-routes`, { headers: authHeaders(driver.accessToken), data: safeInvalidBody });
    const rWh = await request.post(`${API_URL}/sales-routes`, { headers: authHeaders(warehouse.accessToken), data: safeInvalidBody });
    const rSales = await request.post(`${API_URL}/sales-routes`, { headers: authHeaders(sales.accessToken), data: safeInvalidBody });
    expect.soft(rDriver.status(), 'BUG: DRIVER không bị chặn 403 khi POST /sales-routes').toBe(403);
    expect.soft(rWh.status(), 'BUG: WAREHOUSE_KEEPER không bị chặn 403 khi POST /sales-routes').toBe(403);
    expect.soft(rSales.status(), 'BUG: SALES không bị chặn 403 khi POST /sales-routes').toBe(403);
    expect(rDriver.status()).toBe(403);
    expect(rWh.status()).toBe(403);
    expect(rSales.status()).toBe(403);
  });

  test('TC-OPS-API-010: POST /sales-routes thiếu name hoặc thiếu salesRepId trả 400 BadRequest', async ({ request }) => {
    const r1 = await request.post(`${API_URL}/sales-routes`, {
      headers: authHeaders(accountant.accessToken),
      data: { name: '', salesRepId: '1' },
    });
    const r2 = await request.post(`${API_URL}/sales-routes`, {
      headers: authHeaders(accountant.accessToken),
      data: { name: 'Tuyến test thiếu NVBH', salesRepId: '' },
    });
    expect(r1.status()).toBe(400);
    expect(r2.status()).toBe(400);
  });

  test('TC-OPS-API-011: CRITICAL IDOR — NPP 2 gửi POST /sales-routes với distributorId=1 (thiếu name để an toàn DB) phải bị chặn 403', async ({ request }) => {
    const res = await request.post(`${API_URL}/sales-routes`, {
      headers: authHeaders(accountantDist2.accessToken),
      data: { distributorId: '1', name: '', salesRepId: '' },
    });
    expect(res.status(), 'BUG CRITICAL IDOR: NPP 2 gửi distributorId=1 không bị chặn 403 trước khi vào service').toBe(403);
  });

  test('TC-OPS-API-012: BVA — POST /sales-routes với salesRepId="abc" phải trả 400 (không crash 500 BigInt)', async ({ request }) => {
    const res = await request.post(`${API_URL}/sales-routes`, {
      headers: authHeaders(accountant.accessToken),
      data: { name: 'Tuyến BVA', salesRepId: 'abc', stops: [] },
    });
    expect(res.status(), 'BUG: salesRepId="abc" gây crash 500').toBe(400);
  });

  // =========================================================================
  // 5. PUT & DELETE /sales-routes/:id (Negative/RBAC/BVA — Zero DB Write) — TC-OPS-API-013..016
  // =========================================================================
  test('TC-OPS-API-013: RBAC — DRIVER, WAREHOUSE_KEEPER, SALES gọi PUT /sales-routes/999999999 phải bị chặn 403', async ({ request }) => {
    const rDriver = await request.put(`${API_URL}/sales-routes/999999999`, { headers: authHeaders(driver.accessToken), data: { name: 'X' } });
    const rWh = await request.put(`${API_URL}/sales-routes/999999999`, { headers: authHeaders(warehouse.accessToken), data: { name: 'X' } });
    const rSales = await request.put(`${API_URL}/sales-routes/999999999`, { headers: authHeaders(sales.accessToken), data: { name: 'X' } });
    expect.soft(rDriver.status(), 'BUG: DRIVER không bị chặn 403 khi PUT /sales-routes/:id').toBe(403);
    expect.soft(rWh.status(), 'BUG: WAREHOUSE_KEEPER không bị chặn 403 khi PUT /sales-routes/:id').toBe(403);
    expect.soft(rSales.status(), 'BUG: SALES không bị chặn 403 khi PUT /sales-routes/:id').toBe(403);
    expect(rDriver.status()).toBe(403);
    expect(rWh.status()).toBe(403);
    expect(rSales.status()).toBe(403);
  });

  test('TC-OPS-API-014: RBAC — DRIVER, WAREHOUSE_KEEPER, SALES gọi DELETE /sales-routes/999999999 phải bị chặn 403', async ({ request }) => {
    const rDriver = await request.delete(`${API_URL}/sales-routes/999999999`, { headers: authHeaders(driver.accessToken) });
    const rWh = await request.delete(`${API_URL}/sales-routes/999999999`, { headers: authHeaders(warehouse.accessToken) });
    const rSales = await request.delete(`${API_URL}/sales-routes/999999999`, { headers: authHeaders(sales.accessToken) });
    expect.soft(rDriver.status(), 'BUG: DRIVER không bị chặn 403 khi DELETE /sales-routes/:id').toBe(403);
    expect.soft(rWh.status(), 'BUG: WAREHOUSE_KEEPER không bị chặn 403 khi DELETE /sales-routes/:id').toBe(403);
    expect.soft(rSales.status(), 'BUG: SALES không bị chặn 403 khi DELETE /sales-routes/:id').toBe(403);
    expect(rDriver.status()).toBe(403);
    expect(rWh.status()).toBe(403);
    expect(rSales.status()).toBe(403);
  });

  test('TC-OPS-API-015: PUT & DELETE /sales-routes/999999999 không tồn tại trả 404 NotFound', async ({ request }) => {
    const rPut = await request.put(`${API_URL}/sales-routes/999999999`, {
      headers: authHeaders(accountant.accessToken),
      data: { name: 'Không tồn tại' },
    });
    const rDel = await request.delete(`${API_URL}/sales-routes/999999999`, {
      headers: authHeaders(accountant.accessToken),
    });
    expect(rPut.status()).toBe(404);
    expect(rDel.status()).toBe(404);
  });

  test('TC-OPS-API-016: BVA — PUT & DELETE /sales-routes/abc phải trả 400 (không crash 500 BigInt)', async ({ request }) => {
    const rPut = await request.put(`${API_URL}/sales-routes/abc`, {
      headers: authHeaders(accountant.accessToken),
      data: { name: 'BVA' },
    });
    const rDel = await request.delete(`${API_URL}/sales-routes/abc`, {
      headers: authHeaders(accountant.accessToken),
    });
    expect.soft(rPut.status(), 'BUG: PUT /sales-routes/abc gây crash 500').toBe(400);
    expect.soft(rDel.status(), 'BUG: DELETE /sales-routes/abc gây crash 500').toBe(400);
    expect(rPut.status()).toBe(400);
    expect(rDel.status()).toBe(400);
  });

  // =========================================================================
  // 6. NOTIFICATIONS — TC-OPS-API-017..024
  // =========================================================================
  test('TC-OPS-API-017: Tất cả các vai trò (ADMIN, ACCOUNTANT, WAREHOUSE, SALES, DRIVER) đọc được GET /notifications của riêng mình', async ({ request }) => {
    for (const [label, sess] of [
      ['ADMIN', admin],
      ['ACCOUNTANT', accountant],
      ['WAREHOUSE', warehouse],
      ['SALES', sales],
      ['DRIVER', driver],
    ] as const) {
      const res = await request.get(`${API_URL}/notifications?limit=10`, {
        headers: authHeaders(sess.accessToken),
      });
      expect(res.status(), `${label} GET /notifications`).toBe(200);
      const body = await res.json();
      expect(body).toBeTruthy();
    }
  });

  test('TC-OPS-API-018: GET /notifications/unread-count trả số đếm >= 0 hợp lệ cho các vai trò', async ({ request }) => {
    for (const sess of [admin, accountant, warehouse, sales, driver]) {
      const res = await request.get(`${API_URL}/notifications/unread-count`, {
        headers: authHeaders(sess.accessToken),
      });
      expect(res.status()).toBe(200);
      const body = await res.json();
      const count = typeof body === 'number' ? body : Number(body.unreadCount ?? body.count ?? 0);
      expect(Number.isFinite(count) && count >= 0).toBe(true);
    }
  });

  test('TC-OPS-API-019: GET /notifications?unread=true lọc đúng chỉ các thông báo chưa đọc', async ({ request }) => {
    const res = await request.get(`${API_URL}/notifications?unread=true&limit=20`, {
      headers: authHeaders(accountant.accessToken),
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    const items = Array.isArray(body) ? body : body.items || body.data || [];
    for (const item of items) {
      if (typeof item.isRead === 'boolean') {
        expect(item.isRead).toBe(false);
      }
    }
  });

  test('TC-OPS-API-020: BVA — GET /notifications với limit=-5, limit=abc, page=0 không crash 500', async ({ request }) => {
    const r1 = await request.get(`${API_URL}/notifications?limit=-5`, { headers: authHeaders(accountant.accessToken) });
    const r2 = await request.get(`${API_URL}/notifications?limit=abc`, { headers: authHeaders(accountant.accessToken) });
    const r3 = await request.get(`${API_URL}/notifications?page=0`, { headers: authHeaders(accountant.accessToken) });
    expect(r1.status()).toBeLessThan(500);
    expect(r2.status()).toBeLessThan(500);
    expect(r3.status()).toBeLessThan(500);
  });

  test('TC-OPS-API-021: PATCH /notifications/999999999/read (ID không tồn tại) không crash 500', async ({ request }) => {
    const res = await request.patch(`${API_URL}/notifications/999999999/read`, {
      headers: authHeaders(accountant.accessToken),
    });
    expect(res.status()).toBeLessThan(500);
  });

  test('TC-OPS-API-022: BVA — PATCH /notifications/abc/read phải trả 400 (không crash 500 BigInt)', async ({ request }) => {
    const res = await request.patch(`${API_URL}/notifications/abc/read`, {
      headers: authHeaders(accountant.accessToken),
    });
    expect(res.status(), 'BUG: PATCH /notifications/abc/read gây crash 500 BigInt').toBe(400);
  });

  test('TC-OPS-API-023: Unauthenticated PATCH /notifications/read-all & PATCH /notifications/1/read bị chặn 401', async ({ request }) => {
    const r1 = await request.patch(`${API_URL}/notifications/read-all`);
    const r2 = await request.patch(`${API_URL}/notifications/1/read`);
    expect(r1.status()).toBe(401);
    expect(r2.status()).toBe(401);
  });

  test('TC-OPS-API-024: Cách ly thông báo giữa 2 user — User B đánh dấu ID không thuộc mình không làm thay đổi trạng thái của User A (và kiểm tra route ID hiện hữu)', async ({ request }) => {
    const rListA = await request.get(`${API_URL}/notifications?limit=5`, {
      headers: authHeaders(accountant.accessToken),
    });
    expect(rListA.status()).toBe(200);
    const bodyA = await rListA.json();
    const itemsA = Array.isArray(bodyA) ? bodyA : bodyA.items || bodyA.data || [];

    const targetNotifId = itemsA.length > 0 ? String(itemsA[0].id) : '999999998';
    const beforeRead = itemsA.length > 0 ? Boolean(itemsA[0].isRead) : null;

    // User B (accountantDist2) attempts to mark User A's notification as read
    const rCross = await request.patch(`${API_URL}/notifications/${targetNotifId}/read`, {
      headers: authHeaders(accountantDist2.accessToken),
    });
    expect(rCross.status()).toBeLessThan(500);

    // Re-check User A's notification unchanged
    if (itemsA.length > 0) {
      const rAfter = await request.get(`${API_URL}/notifications?limit=5`, {
        headers: authHeaders(accountant.accessToken),
      });
      const bodyAfter = await rAfter.json();
      const afterItems = Array.isArray(bodyAfter) ? bodyAfter : bodyAfter.items || bodyAfter.data || [];
      const found = afterItems.find((x: any) => String(x.id) === targetNotifId);
      if (found && beforeRead !== null) {
        expect(Boolean(found.isRead)).toBe(beforeRead);
      }
    }

    // Sanity check dist1RouteId captured cleanly without mutating DB
    expect(dist1RouteId === null || /^\d+$/.test(dist1RouteId)).toBe(true);
  });
});

