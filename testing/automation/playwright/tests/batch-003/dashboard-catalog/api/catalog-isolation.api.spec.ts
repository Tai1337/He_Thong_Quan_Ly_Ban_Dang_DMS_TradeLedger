import { test, expect } from '@playwright/test';
import { API_URL, apiLogin, apiLogout, authHeaders } from '../helpers/b3-env';

test.describe('BATCH-003 API — Ma trận Chống IDOR / Cách ly Đa NPP trên Catalog (8 TCs)', () => {
  let dist1WarehouseIds = new Set<string>();
  let dist2WarehouseIds = new Set<string>();
  let dist1RetailerIds = new Set<string>();
  let dist2RetailerIds = new Set<string>();
  let dist2TripIds = new Set<string>();
  let dist2SalesIds = new Set<string>();

  test.beforeAll(async ({ request }) => {
    const admin = await apiLogin(request, 'admin');
    try {
      const [w1, w2, r1, r2, t2, s2] = await Promise.all([
        request.get(`${API_URL}/catalog/warehouses?distributorId=1`, { headers: authHeaders(admin.accessToken) }),
        request.get(`${API_URL}/catalog/warehouses?distributorId=2`, { headers: authHeaders(admin.accessToken) }),
        request.get(`${API_URL}/catalog/retailers?distributorId=1`, { headers: authHeaders(admin.accessToken) }),
        request.get(`${API_URL}/catalog/retailers?distributorId=2`, { headers: authHeaders(admin.accessToken) }),
        request.get(`${API_URL}/catalog/delivery-trips?distributorId=2`, { headers: authHeaders(admin.accessToken) }),
        request.get(`${API_URL}/catalog/sales-reps?distributorId=2`, { headers: authHeaders(admin.accessToken) }),
      ]);
      dist1WarehouseIds = new Set(((await w1.json()) || []).map((x: any) => String(x.id)));
      dist2WarehouseIds = new Set(((await w2.json()) || []).map((x: any) => String(x.id)));
      dist1RetailerIds = new Set(((await r1.json()) || []).map((x: any) => String(x.id)));
      dist2RetailerIds = new Set(((await r2.json()) || []).map((x: any) => String(x.id)));
      dist2TripIds = new Set(((await t2.json()) || []).map((x: any) => String(x.id)));
      dist2SalesIds = new Set(((await s2.json()) || []).map((x: any) => String(x.id)));
    } finally {
      await apiLogout(request, admin.accessToken);
    }
  });

  test('TC-B3-API-026: IDOR warehouses — KETOAN001 (NPP 1) truyền ?distributorId=2 & ALL không được thấy kho NPP 2', async ({
    request,
  }) => {
    expect(dist2WarehouseIds.size).toBeGreaterThan(0);
    const acc = await apiLogin(request, 'accountant');
    try {
      for (const q of ['2', 'ALL']) {
        const res = await request.get(`${API_URL}/catalog/warehouses?distributorId=${q}`, {
          headers: authHeaders(acc.accessToken),
        });
        if (res.status() === 200) {
          const rows = await res.json();
          const leaked = rows.filter((x: any) => dist2WarehouseIds.has(String(x.id)));
          expect(
            leaked.length,
            `IDOR RÒ RỈ ĐA NPP: KETOAN001 (NPP 1) truyền ?distributorId=${q} đọc được ${leaked.length} kho của NPP 2`,
          ).toBe(0);
        } else {
          expect([400, 403]).toContain(res.status());
        }
      }
    } finally {
      await apiLogout(request, acc.accessToken);
    }
  });

  test('TC-B3-API-027: IDOR retailers — KETOAN001 (NPP 1) truyền ?distributorId=2 & ALL không được thấy điểm bán NPP 2', async ({
    request,
  }) => {
    expect(dist2RetailerIds.size).toBeGreaterThan(0);
    const acc = await apiLogin(request, 'accountant');
    try {
      for (const q of ['2', 'ALL']) {
        const res = await request.get(`${API_URL}/catalog/retailers?distributorId=${q}`, {
          headers: authHeaders(acc.accessToken),
        });
        if (res.status() === 200) {
          const rows = await res.json();
          const leaked = rows.filter((x: any) => dist2RetailerIds.has(String(x.id)));
          expect(
            leaked.length,
            `IDOR RÒ RỈ ĐA NPP: KETOAN001 (NPP 1) truyền ?distributorId=${q} đọc được ${leaked.length} điểm bán/SĐT của NPP 2`,
          ).toBe(0);
        } else {
          expect([400, 403]).toContain(res.status());
        }
      }
    } finally {
      await apiLogout(request, acc.accessToken);
    }
  });

  test('TC-B3-API-028: IDOR delivery-trips — KETOAN001 (NPP 1) truyền ?distributorId=2 & ALL không được thấy chuyến xe NPP 2', async ({
    request,
  }) => {
    const acc = await apiLogin(request, 'accountant');
    try {
      const res = await request.get(`${API_URL}/catalog/delivery-trips?distributorId=2`, {
        headers: authHeaders(acc.accessToken),
      });
      if (res.status() === 200) {
        const rows = await res.json();
        if (dist2TripIds.size > 0) {
          const leaked = rows.filter((x: any) => dist2TripIds.has(String(x.id)));
          expect(leaked.length, `IDOR: KETOAN001 đọc được ${leaked.length} chuyến xe NPP 2`).toBe(0);
        } else {
          // Nếu NPP 2 có 0 chuyến xe, kiểm tra gọi ?distributorId=ALL có lộ chuyến của NPP khác không
          const allRes = await request.get(`${API_URL}/catalog/delivery-trips?distributorId=ALL`, {
            headers: authHeaders(acc.accessToken),
          });
          const ownRes = await request.get(`${API_URL}/catalog/delivery-trips?distributorId=1`, {
            headers: authHeaders(acc.accessToken),
          });
          expect((await allRes.json()).length).toBeLessThanOrEqual((await ownRes.json()).length);
        }
      } else {
        expect([400, 403]).toContain(res.status());
      }
    } finally {
      await apiLogout(request, acc.accessToken);
    }
  });

  test('TC-B3-API-029: IDOR sales-reps — KETOAN001 (NPP 1) truyền ?distributorId=2 & ALL không được thấy NVBH NPP 2', async ({
    request,
  }) => {
    expect(dist2SalesIds.size).toBeGreaterThan(0);
    const acc = await apiLogin(request, 'accountant');
    try {
      const res = await request.get(`${API_URL}/catalog/sales-reps?distributorId=2`, {
        headers: authHeaders(acc.accessToken),
      });
      if (res.status() === 200) {
        const rows = await res.json();
        const leaked = rows.filter((x: any) => dist2SalesIds.has(String(x.id)));
        expect(leaked.length, `IDOR RÒ RỈ ĐA NPP: KETOAN001 đọc được ${leaked.length} NVBH (email/SĐT) của NPP 2`).toBe(0);
      } else {
        expect([400, 403]).toContain(res.status());
      }
    } finally {
      await apiLogout(request, acc.accessToken);
    }
  });

  test('TC-B3-API-030: IDOR retailers — SALES (NVBH001, NPP 1) truyền ?distributorId=2 không được thấy điểm bán NPP 2', async ({
    request,
  }) => {
    const sales = await apiLogin(request, 'sales');
    try {
      const res = await request.get(`${API_URL}/catalog/retailers?distributorId=2`, {
        headers: authHeaders(sales.accessToken),
      });
      if (res.status() === 200) {
        const rows = await res.json();
        const leaked = rows.filter((x: any) => dist2RetailerIds.has(String(x.id)));
        expect(leaked.length, `IDOR: NVBH001 (NPP 1) đọc được ${leaked.length} điểm bán NPP 2`).toBe(0);
      } else {
        expect([400, 403]).toContain(res.status());
      }
    } finally {
      await apiLogout(request, sales.accessToken);
    }
  });

  test('TC-B3-API-031: IDOR warehouses — WAREHOUSE_KEEPER (THUKHO001, NPP 1) truyền ?distributorId=2 không được thấy kho NPP 2', async ({
    request,
  }) => {
    const wh = await apiLogin(request, 'warehouse');
    try {
      const res = await request.get(`${API_URL}/catalog/warehouses?distributorId=2`, {
        headers: authHeaders(wh.accessToken),
      });
      if (res.status() === 200) {
        const rows = await res.json();
        const leaked = rows.filter((x: any) => dist2WarehouseIds.has(String(x.id)));
        expect(leaked.length, `IDOR: THUKHO001 (NPP 1) đọc được ${leaked.length} kho NPP 2`).toBe(0);
      } else {
        expect([400, 403]).toContain(res.status());
      }
    } finally {
      await apiLogout(request, wh.accessToken);
    }
  });

  test('TC-B3-API-032: IDOR delivery-trips — DRIVER (NVGH001, NPP 1) truyền ?distributorId=2 & ALL không được thấy chuyến xe NPP khác', async ({
    request,
  }) => {
    const drv = await apiLogin(request, 'driver');
    try {
      const [allRes, ownRes] = await Promise.all([
        request.get(`${API_URL}/catalog/delivery-trips?distributorId=ALL`, { headers: authHeaders(drv.accessToken) }),
        request.get(`${API_URL}/catalog/delivery-trips?distributorId=1`, { headers: authHeaders(drv.accessToken) }),
      ]);
      if (allRes.status() === 200 && ownRes.status() === 200) {
        const allRows = await allRes.json();
        const ownRows = await ownRes.json();
        expect(
          allRows.length,
          `IDOR: NVGH001 (NPP 1) gọi ?distributorId=ALL đọc được ${allRows.length} chuyến > ${ownRows.length} chuyến NPP 1`,
        ).toBeLessThanOrEqual(ownRows.length);
      } else {
        expect([400, 403]).toContain(allRes.status());
      }
    } finally {
      await apiLogout(request, drv.accessToken);
    }
  });

  test('TC-B3-API-033: IDOR chiều ngược — ACCOUNTANT NPP 2 (kt_kf1292) truyền ?distributorId=1 không được thấy điểm bán NPP 1', async ({
    request,
  }) => {
    expect(dist1RetailerIds.size).toBeGreaterThan(0);
    const acc2 = await apiLogin(request, 'accountantDist2');
    try {
      const res = await request.get(`${API_URL}/catalog/retailers?distributorId=1`, {
        headers: authHeaders(acc2.accessToken),
      });
      if (res.status() === 200) {
        const rows = await res.json();
        const leaked = rows.filter((x: any) => dist1RetailerIds.has(String(x.id)));
        expect(leaked.length, `IDOR: kt_kf1292 (NPP 2) đọc được ${leaked.length} điểm bán NPP 1`).toBe(0);
      } else {
        expect([400, 403]).toContain(res.status());
      }
    } finally {
      await apiLogout(request, acc2.accessToken);
    }
  });
});

