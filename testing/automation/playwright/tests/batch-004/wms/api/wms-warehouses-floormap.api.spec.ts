import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  type ApiLoginSession,
} from '../helpers/wms-env';

test.describe('BATCH-004 API — Warehouses, 4 Logical Buckets & 2D Floor Map', () => {
  let admin: ApiLoginSession;
  let kt1: ApiLoginSession;
  let kt2: ApiLoginSession;
  let tk1: ApiLoginSession;
  let sales1: ApiLoginSession;
  let drv1: ApiLoginSession;

  test.beforeAll(async ({ request }) => {
    admin = await apiLogin(request, 'admin');
    kt1 = await apiLogin(request, 'accountant');
    kt2 = await apiLogin(request, 'accountantDist2');
    tk1 = await apiLogin(request, 'warehouse');
    sales1 = await apiLogin(request, 'sales');
    drv1 = await apiLogin(request, 'driver');
  });

  test.afterAll(async ({ request }) => {
    await Promise.all([
      apiLogout(request, admin?.accessToken),
      apiLogout(request, kt1?.accessToken),
      apiLogout(request, kt2?.accessToken),
      apiLogout(request, tk1?.accessToken),
      apiLogout(request, sales1?.accessToken),
      apiLogout(request, drv1?.accessToken),
    ]);
  });

  test('TC-WMS-API-001: Từ chối GET /inventory/warehouses khi chưa đăng nhập (401)', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/warehouses`);
    expect(res.status()).toBe(401);
  });

  test('TC-WMS-API-002: ADMIN HQ lấy danh sách kho tất cả NPP kèm thống kê zone/pallet/tồn', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/warehouses`, {
      headers: authHeaders(admin.accessToken),
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThanOrEqual(2);
    const first = body.data[0];
    expect(first).toHaveProperty('id');
    expect(first).toHaveProperty('code');
    expect(first).toHaveProperty('type');
    expect(first).toHaveProperty('zonesCount');
    expect(first).toHaveProperty('palletSlotsCount');
    expect(first).toHaveProperty('totalOnHand');
    expect(first).toHaveProperty('totalValue');
  });

  test('TC-WMS-API-003: ACCOUNTANT NPP 1 chỉ thấy kho của NPP 1 (bỏ qua distributorId=2)', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/warehouses?distributorId=2`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
    for (const wh of body.data) {
      expect(String(wh.distributorId)).toBe(String(kt1.user.distributorId));
    }
  });

  test('TC-WMS-API-004: Lọc kho theo type=SALES và status=true / status=false', async ({ request }) => {
    const resActive = await request.get(`${API_URL}/inventory/warehouses?type=SALES&status=true`, {
      headers: authHeaders(admin.accessToken),
    });
    expect(resActive.status()).toBe(200);
    const bodyActive = await resActive.json();
    for (const wh of bodyActive.data) {
      expect(wh.type).toBe('SALES');
      expect(wh.status).toBe(true);
    }

    const resInactive = await request.get(`${API_URL}/inventory/warehouses?status=false`, {
      headers: authHeaders(admin.accessToken),
    });
    expect(resInactive.status()).toBe(200);
    const bodyInactive = await resInactive.json();
    for (const wh of bodyInactive.data) {
      expect(wh.status).toBe(false);
    }
  });

  test('TC-WMS-API-005: Truyền type=INVALID_ENUM vào GET /inventory/warehouses phải trả 400 (không 500)', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/warehouses?type=INVALID_ENUM`, {
      headers: authHeaders(admin.accessToken),
    });
    expect(res.status(), 'Prisma enum không hợp lệ phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-WMS-API-006: DRIVER (không có quyền kho) bị chặn 403 khi gọi GET /inventory/warehouses', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/warehouses`, {
      headers: authHeaders(drv1.accessToken),
    });
    expect(res.status(), 'DRIVER không có permission inventory:view phải bị chặn 403').toBe(403);
  });

  test('TC-WMS-API-007: GET /inventory/logical-overview trả đủ 4 phân khu logic', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/logical-overview`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    for (const key of ['available', 'promoPosm', 'quarantine', 'allocated']) {
      expect(body).toHaveProperty(key);
      expect(Array.isArray(body[key].items)).toBe(true);
      expect(typeof body[key].totalQty).toBe('number');
    }
  });

  test('TC-WMS-API-008: DRIVER bị chặn 403 khi gọi GET /inventory/logical-overview', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/logical-overview`, {
      headers: authHeaders(drv1.accessToken),
    });
    expect(res.status()).toBe(403);
  });

  test('TC-WMS-API-009: GET /inventory/warehouses/1/floor-map trả đúng cấu trúc 2D & unplacedLots', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/warehouses/1/floor-map`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(String(body.warehouse.id)).toBe('1');
    expect(body.summary).toBeDefined();
    expect(Array.isArray(body.zones)).toBe(true);
    expect(Array.isArray(body.unplacedLots)).toBe(true);
    expect(body.pickSources).toBeDefined();
  });

  test('TC-WMS-API-010: IDOR — ACCOUNTANT NPP 2 đọc sơ đồ kho 2D của NPP 1 (whId=1) phải bị chặn 403', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/warehouses/1/floor-map`, {
      headers: authHeaders(kt2.accessToken),
    });
    expect(res.status(), 'NPP 2 không được đọc sơ đồ kho của NPP 1 (IDOR)').toBe(403);
  });

  test('TC-WMS-API-011: GET /warehouses/:id/floor-map với ID=999999999 (404) và ID=abc (400 không 500)', async ({ request }) => {
    const resNotFound = await request.get(`${API_URL}/inventory/warehouses/999999999/floor-map`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(resNotFound.status()).toBe(404);

    const resBadId = await request.get(`${API_URL}/inventory/warehouses/abc/floor-map`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(resBadId.status(), 'ID không phải số phải trả 400 thay vì crash BigInt 500').toBe(400);
  });

  test('TC-WMS-API-012: GET /warehouses/1/floor-map/pick-list — hợp lệ (200), IDOR NPP 2 (403) & whId=abc (400)', async ({ request }) => {
    const okRes = await request.get(`${API_URL}/inventory/warehouses/1/floor-map/pick-list?mode=ALL_ALLOCATED`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(okRes.status()).toBe(200);
    const okBody = await okRes.json();
    expect(Array.isArray(okBody.walkSequence)).toBe(true);
    expect(okBody.slotPicks).toBeDefined();

    const badRes = await request.get(`${API_URL}/inventory/warehouses/abc/floor-map/pick-list`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(badRes.status(), 'whId=abc trên pick-list phải trả 400 không phải 500').toBe(400);

    const idorRes = await request.get(`${API_URL}/inventory/warehouses/1/floor-map/pick-list`, {
      headers: authHeaders(kt2.accessToken),
    });
    expect(idorRes.status(), 'NPP 2 không được đọc pick-list của NPP 1 (IDOR)').toBe(403);
  });

  test('TC-WMS-API-013: POST /inventory/warehouses — SALES bị chặn 403', async ({ request }) => {
    const res = await request.post(`${API_URL}/inventory/warehouses`, {
      headers: authHeaders(sales1.accessToken),
      data: { code: 'QA-SALES-DENY', name: 'Kho Sales Test', type: 'SALES' },
    });
    expect(res.status()).toBe(403);
  });

  test('TC-WMS-API-014: POST /inventory/warehouses — Validate thiếu mã/tên & trùng mã KHO-TEST (400)', async ({ request }) => {
    const emptyRes = await request.post(`${API_URL}/inventory/warehouses`, {
      headers: authHeaders(kt1.accessToken),
      data: { code: '   ', name: '   ' },
    });
    expect(emptyRes.status()).toBe(400);

    const dupRes = await request.post(`${API_URL}/inventory/warehouses`, {
      headers: authHeaders(kt1.accessToken),
      data: { code: 'KHO-TEST', name: 'Kho Trùng Mã QA', type: 'SALES' },
    });
    expect(dupRes.status()).toBe(400);
  });

  test('TC-WMS-API-015: POST /inventory/warehouses — Phân loại type=INVALID_ENUM phải trả 400 (không 500, không tạo bản ghi)', async ({ request }) => {
    const res = await request.post(`${API_URL}/inventory/warehouses`, {
      headers: authHeaders(kt1.accessToken),
      data: { code: 'QA-INVALID-TYPE-999', name: 'Kho Bad Type', type: 'INVALID_ENUM', latitude: 'abc', longitude: 'xyz' },
    });
    expect(res.status(), 'type=INVALID_ENUM & GPS sai định dạng phải trả 400 thay vì crash Prisma 500').toBe(400);
  });

  test('TC-WMS-API-016: PATCH /inventory/warehouses/1 — Chặn ngưng kho còn tồn > 0 (400), ID=999999999 (404), ID=abc (400)', async ({ request }) => {
    const deactivateRes = await request.patch(`${API_URL}/inventory/warehouses/1`, {
      headers: authHeaders(kt1.accessToken),
      data: { status: false },
    });
    expect(deactivateRes.status()).toBe(400);

    const notFoundRes = await request.patch(`${API_URL}/inventory/warehouses/999999999`, {
      headers: authHeaders(kt1.accessToken),
      data: { name: 'No Exist' },
    });
    expect(notFoundRes.status()).toBe(404);

    const badIdRes = await request.patch(`${API_URL}/inventory/warehouses/abc`, {
      headers: authHeaders(kt1.accessToken),
      data: { name: 'Bad Id' },
    });
    expect(badIdRes.status(), 'PATCH /warehouses/abc phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-WMS-API-017: POST /floor-map/place-lot — SALES (403), trùng pallet nguồn=đích (400), thiếu lotId (400 không 500)', async ({ request }) => {
    const salesRes = await request.post(`${API_URL}/inventory/floor-map/place-lot`, {
      headers: authHeaders(sales1.accessToken),
      data: { lotId: 1, toPalletSlotId: 10 },
    });
    expect(salesRes.status()).toBe(403);

    const sameSlotRes = await request.post(`${API_URL}/inventory/floor-map/place-lot`, {
      headers: authHeaders(kt1.accessToken),
      data: { lotId: 1, fromPalletSlotId: 10, toPalletSlotId: 10 },
    });
    expect(sameSlotRes.status()).toBe(400);

    const missingBodyRes = await request.post(`${API_URL}/inventory/floor-map/place-lot`, {
      headers: authHeaders(kt1.accessToken),
      data: {},
    });
    expect(missingBodyRes.status(), 'Thiếu lotId/toPalletSlotId phải trả 400 thay vì 500 BigInt').toBe(400);
  });

  test('TC-WMS-API-018: DELETE /inventory/zones/:zoneId — ACCOUNTANT bị chặn 403 & THUKHO với zoneId=999999999 trả 404', async ({ request }) => {
    const ktRes = await request.delete(`${API_URL}/inventory/zones/999999999`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(ktRes.status()).toBe(403);

    const tkRes = await request.delete(`${API_URL}/inventory/zones/999999999`, {
      headers: authHeaders(tk1.accessToken),
    });
    expect(tkRes.status()).toBe(404);
  });
});

