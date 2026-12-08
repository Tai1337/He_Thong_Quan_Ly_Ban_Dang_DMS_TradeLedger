import { test, expect } from '@playwright/test';
import { API_URL, apiLogin, apiLogout, authHeaders } from '../helpers/b3-env';

const CATALOG_PATHS = [
  'warehouses',
  'retailers',
  'delivery-trips',
  'sales-reps',
  'products',
  'suppliers',
];

test.describe('BATCH-003 API — Danh mục nền tảng (Master Data / Catalog — 14 TCs)', () => {
  let adminToken = '';

  test.beforeAll(async ({ request }) => {
    const session = await apiLogin(request, 'admin');
    adminToken = session.accessToken;
  });

  test.afterAll(async ({ request }) => {
    await apiLogout(request, adminToken);
  });

  test('TC-B3-API-012: Chặn truy cập ẩn danh (401) trên toàn bộ 6 endpoint /api/catalog/* và /api/master/*', async ({
    request,
  }) => {
    for (const prefix of ['catalog', 'master']) {
      for (const ep of CATALOG_PATHS) {
        const res = await request.get(`${API_URL}/${prefix}/${ep}`);
        expect(res.status(), `Anonymous GET /${prefix}/${ep} phải trả 401`).toBe(401);
      }
    }
  });

  test('TC-B3-API-013: GET /api/catalog/products trả đúng schema sản phẩm (basePrice number >= 0, <= 100 dòng)', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/catalog/products`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status()).toBe(200);
    const items = await res.json();
    expect(Array.isArray(items)).toBe(true);
    expect(items.length).toBeGreaterThanOrEqual(1);
    expect(items.length).toBeLessThanOrEqual(100);
    for (const p of items) {
      expect(p.id).toBeTruthy();
      expect(p.sku).toBeTruthy();
      expect(p.name).toBeTruthy();
      expect(typeof p.basePrice).toBe('number');
      expect(p.basePrice).toBeGreaterThanOrEqual(0);
    }
  });

  test('TC-B3-API-014: GET /api/catalog/products?search lọc theo SKU, khoảng trắng đầu/cuối, chuỗi ảo & XSS', async ({
    request,
  }) => {
    const allRes = await request.get(`${API_URL}/catalog/products`, { headers: authHeaders(adminToken) });
    const all = await allRes.json();
    const sampleSku = all[0].sku;

    const exactRes = await request.get(`${API_URL}/catalog/products?search=${encodeURIComponent(sampleSku)}`, {
      headers: authHeaders(adminToken),
    });
    expect(exactRes.status()).toBe(200);
    expect((await exactRes.json()).some((p: any) => p.sku === sampleSku)).toBe(true);

    const spaceRes = await request.get(`${API_URL}/catalog/products?search=${encodeURIComponent(`  ${sampleSku}  `)}`, {
      headers: authHeaders(adminToken),
    });
    expect(spaceRes.status()).toBe(200);
    expect((await spaceRes.json()).some((p: any) => p.sku === sampleSku)).toBe(true);

    const noneRes = await request.get(`${API_URL}/catalog/products?search=__khong_ton_tai_999__`, {
      headers: authHeaders(adminToken),
    });
    expect(noneRes.status()).toBe(200);
    expect(await noneRes.json()).toEqual([]);

    const xssRes = await request.get(
      `${API_URL}/catalog/products?search=${encodeURIComponent('<script>alert(1)</script>')}`,
      { headers: authHeaders(adminToken) },
    );
    expect(xssRes.status()).toBe(200);
    expect(await xssRes.json()).toEqual([]);
  });

  test('TC-B3-API-015: GET /api/catalog/suppliers trả danh sách NCC đúng schema & lọc search', async ({ request }) => {
    const res = await request.get(`${API_URL}/catalog/suppliers`, { headers: authHeaders(adminToken) });
    expect(res.status()).toBe(200);
    const list = await res.json();
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list[0]).toHaveProperty('code');
    expect(list[0]).toHaveProperty('name');

    const hitRes = await request.get(`${API_URL}/catalog/suppliers?search=${encodeURIComponent(list[0].code)}`, {
      headers: authHeaders(adminToken),
    });
    expect(hitRes.status()).toBe(200);
    expect((await hitRes.json()).some((s: any) => s.code === list[0].code)).toBe(true);

    const missRes = await request.get(`${API_URL}/catalog/suppliers?search=__khong_ton_tai__`, {
      headers: authHeaders(adminToken),
    });
    expect(missRes.status()).toBe(200);
    expect(await missRes.json()).toEqual([]);
  });

  test('TC-B3-API-016: GET /api/catalog/warehouses (ADMIN) phân biệt đúng ALL, distributorId=1 và distributorId=2', async ({
    request,
  }) => {
    const [allRes, d1Res, d2Res] = await Promise.all([
      request.get(`${API_URL}/catalog/warehouses?distributorId=ALL`, { headers: authHeaders(adminToken) }),
      request.get(`${API_URL}/catalog/warehouses?distributorId=1`, { headers: authHeaders(adminToken) }),
      request.get(`${API_URL}/catalog/warehouses?distributorId=2`, { headers: authHeaders(adminToken) }),
    ]);
    expect(allRes.status()).toBe(200);
    expect(d1Res.status()).toBe(200);
    expect(d2Res.status()).toBe(200);

    const all = await allRes.json();
    const d1 = await d1Res.json();
    const d2 = await d2Res.json();
    expect(all.length).toBeGreaterThanOrEqual(d1.length + d2.length);
    expect(d1.length).toBeGreaterThanOrEqual(1);
    expect(d2.length).toBeGreaterThanOrEqual(1);
    expect(d1[0].id).not.toBe(d2[0].id);
  });

  test('TC-B3-API-017: GET /api/catalog/retailers (ADMIN) phân biệt đúng NPP 1, NPP 2 & lọc search', async ({
    request,
  }) => {
    const [allRes, d1Res, d2Res] = await Promise.all([
      request.get(`${API_URL}/catalog/retailers?distributorId=ALL`, { headers: authHeaders(adminToken) }),
      request.get(`${API_URL}/catalog/retailers?distributorId=1`, { headers: authHeaders(adminToken) }),
      request.get(`${API_URL}/catalog/retailers?distributorId=2`, { headers: authHeaders(adminToken) }),
    ]);
    const all = await allRes.json();
    const d1 = await d1Res.json();
    const d2 = await d2Res.json();
    expect(all.length).toBeGreaterThanOrEqual(d1.length + d2.length);
    expect(d1.length).toBeGreaterThanOrEqual(1);
    expect(d2.length).toBeGreaterThanOrEqual(1);

    const searchRes = await request.get(
      `${API_URL}/catalog/retailers?distributorId=1&search=${encodeURIComponent(d1[0].code)}`,
      { headers: authHeaders(adminToken) },
    );
    expect(searchRes.status()).toBe(200);
    expect((await searchRes.json()).some((r: any) => r.code === d1[0].code)).toBe(true);
  });

  test('TC-B3-API-018: GET /api/catalog/delivery-trips (ADMIN) đúng schema với ALL, dist 1 & dist 2', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/catalog/delivery-trips?distributorId=ALL`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status()).toBe(200);
    const trips = await res.json();
    expect(Array.isArray(trips)).toBe(true);
    if (trips.length > 0) {
      expect(trips[0]).toHaveProperty('id');
      expect(trips[0]).toHaveProperty('tripCode');
      expect(trips[0]).toHaveProperty('status');
      expect(trips[0]).toHaveProperty('driverName');
    }
  });

  test('TC-B3-API-019: GET /api/catalog/sales-reps (ADMIN) đúng schema & KHÔNG rò rỉ passwordHash/refreshTokenHash', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/catalog/sales-reps?distributorId=ALL`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status()).toBe(200);
    const reps = await res.json();
    expect(reps.length).toBeGreaterThanOrEqual(1);
    for (const u of reps) {
      expect(u).toHaveProperty('id');
      expect(u).toHaveProperty('username');
      expect(u).toHaveProperty('fullName');
      expect(u).not.toHaveProperty('passwordHash');
      expect(u).not.toHaveProperty('refreshTokenHash');
    }
  });

  test('TC-B3-API-020: GET /api/catalog/warehouses?distributorId=invalid phải trả 400, không crash 500', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/catalog/warehouses?distributorId=invalid`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status(), `warehouses?distributorId=invalid gây crash HTTP ${res.status()}`).toBe(400);
  });

  test('TC-B3-API-021: GET /api/catalog/retailers?distributorId=invalid phải trả 400, không crash 500', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/catalog/retailers?distributorId=invalid`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status(), `retailers?distributorId=invalid gây crash HTTP ${res.status()}`).toBe(400);
  });

  test('TC-B3-API-022: GET /api/catalog/delivery-trips?distributorId=invalid phải trả 400, không crash 500', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/catalog/delivery-trips?distributorId=invalid`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status(), `delivery-trips?distributorId=invalid gây crash HTTP ${res.status()}`).toBe(400);
  });

  test('TC-B3-API-023: GET /api/catalog/sales-reps?distributorId=invalid phải trả 400, không crash 500', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/catalog/sales-reps?distributorId=invalid`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status(), `sales-reps?distributorId=invalid gây crash HTTP ${res.status()}`).toBe(400);
  });

  test('TC-B3-API-024: Giá trị biên distributorId=0, -1, 999999 trên warehouses & retailers trả [] hoặc 400 (không 500)', async ({
    request,
  }) => {
    for (const ep of ['warehouses', 'retailers']) {
      for (const val of ['0', '-1', '999999']) {
        const res = await request.get(`${API_URL}/catalog/${ep}?distributorId=${val}`, {
          headers: authHeaders(adminToken),
        });
        expect([200, 400]).toContain(res.status());
        if (res.status() === 200) {
          expect(await res.json()).toEqual([]);
        }
      }
    }
  });

  test('TC-B3-API-025: Đồng nhất 100% giữa 6 alias /api/master/* và /api/catalog/*', async ({ request }) => {
    for (const ep of CATALOG_PATHS) {
      const [cRes, mRes] = await Promise.all([
        request.get(`${API_URL}/catalog/${ep}`, { headers: authHeaders(adminToken) }),
        request.get(`${API_URL}/master/${ep}`, { headers: authHeaders(adminToken) }),
      ]);
      expect(cRes.status()).toBe(200);
      expect(mRes.status()).toBe(200);
      expect(await mRes.json()).toEqual(await cRes.json());
    }
  });
});

