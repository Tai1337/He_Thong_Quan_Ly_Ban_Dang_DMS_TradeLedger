import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  retryOnNetworkError,
  type ApiLoginSession,
} from '../helpers/st-env';

test.describe('BATCH-005 API — Stocktake Create, Update Items, Submit, Approve, Reject & Cancel (Negative/RBAC/IDOR)', () => {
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

  test('TC-ST-API-019: POST /inventory/counts — WAREHOUSE_KEEPER, SALES, DRIVER bị chặn 403', async ({ request }) => {
    for (const s of [tk1, sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/inventory/counts`, {
          headers: authHeaders(s.accessToken),
          data: { warehouseId: 1, countType: 'MONTHLY' },
        }),
      );
      expect(res.status()).toBe(403);
    }
  });

  test('TC-ST-API-020: POST /inventory/counts — Validate thiếu warehouseId, BY_SKU thiếu skuIds, kho 999999999', async ({ request }) => {
    const r1 = await request.post(`${API_URL}/inventory/counts`, {
      headers: authHeaders(kt1.accessToken),
      data: { countType: 'MONTHLY' },
    });
    expect(r1.status()).toBe(400);

    const r2 = await request.post(`${API_URL}/inventory/counts`, {
      headers: authHeaders(kt1.accessToken),
      data: { warehouseId: 1, countType: 'BY_SKU', skuIds: [] },
    });
    expect(r2.status()).toBe(400);

    const r3 = await request.post(`${API_URL}/inventory/counts`, {
      headers: authHeaders(kt1.accessToken),
      data: { warehouseId: 999999999, countType: 'MONTHLY' },
    });
    expect(r3.status()).toBe(400);
  });

  test('TC-ST-API-021: POST /inventory/counts — warehouseId="abc" phải trả 400 (không crash 500)', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/inventory/counts`, {
        headers: authHeaders(kt1.accessToken),
        data: { warehouseId: 'abc', countType: 'MONTHLY' },
      }),
    );
    expect(res.status(), 'warehouseId="abc" phải trả 400 thay vì 500 BigInt').toBe(400);
  });

  test('TC-ST-API-022: CRITICAL IDOR Create — NPP 2 truyền dto.distributorId=1 không được vượt qua kiểm tra NPP (403)', async ({ request }) => {
    // Safe non-mutating probe: skuIds=[999999] ensures even if IDOR exists, 0 lots match so 0 rows are created
    const res = await request.post(`${API_URL}/inventory/counts`, {
      headers: authHeaders(kt2.accessToken),
      data: { distributorId: 1, warehouseId: 1, countType: 'BY_SKU', skuIds: [999999] },
    });
    // Server must reject cross-tenant distributorId in body with 403 (not silently accept dto.distributorId=1!)
    expect(
      res.status(),
      'CRITICAL IDOR: InventoryCountController.createCount lấy dto.distributorId trước user.distributorId, cho phép NPP 2 ghi đè distributorId=1!',
    ).toBe(403);
  });

  test('TC-ST-API-023: PUT /inventory/counts/:id/items — SALES & DRIVER bị chặn 403', async ({ request }) => {
    for (const s of [sales1, drv1]) {
      const res = await request.put(`${API_URL}/inventory/counts/1/items`, {
        headers: authHeaders(s.accessToken),
        data: { items: [] },
      });
      expect(res.status()).toBe(403);
    }
  });

  test('TC-ST-API-024: PUT /inventory/counts/1/items trên phiếu WAITING_APPROVAL bị chặn 400', async ({ request }) => {
    const res = await request.put(`${API_URL}/inventory/counts/1/items`, {
      headers: authHeaders(tk1.accessToken),
      data: { items: [] },
    });
    expect(res.status()).toBe(400);
  });

  test('TC-ST-API-025: PUT /inventory/counts/:id/items — 999999999 (404), abc (400), NPP 2 sửa phiếu NPP 1 (404)', async ({ request }) => {
    const nf = await request.put(`${API_URL}/inventory/counts/999999999/items`, {
      headers: authHeaders(tk1.accessToken),
      data: { items: [] },
    });
    expect(nf.status()).toBe(404);

    const npp2 = await request.put(`${API_URL}/inventory/counts/1/items?distributorId=1`, {
      headers: authHeaders(kt2.accessToken),
      data: { items: [] },
    });
    expect(npp2.status()).toBe(404);

    const bad = await request.put(`${API_URL}/inventory/counts/abc/items`, {
      headers: authHeaders(tk1.accessToken),
      data: { items: [] },
    });
    expect(bad.status(), 'id=abc phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-ST-API-026: PATCH /inventory/counts/:id/submit — SALES & DRIVER bị chặn 403', async ({ request }) => {
    for (const s of [sales1, drv1]) {
      const res = await request.patch(`${API_URL}/inventory/counts/1/submit`, {
        headers: authHeaders(s.accessToken),
      });
      expect(res.status()).toBe(403);
    }
  });

  test('TC-ST-API-027: PATCH /inventory/counts/:id/submit — WAITING_APPROVAL (400), 999999999 (404), abc (400)', async ({ request }) => {
    const waitRes = await request.patch(`${API_URL}/inventory/counts/1/submit`, {
      headers: authHeaders(tk1.accessToken),
    });
    expect(waitRes.status()).toBe(400);

    const nfRes = await request.patch(`${API_URL}/inventory/counts/999999999/submit`, {
      headers: authHeaders(tk1.accessToken),
    });
    expect(nfRes.status()).toBe(404);

    const badRes = await request.patch(`${API_URL}/inventory/counts/abc/submit`, {
      headers: authHeaders(tk1.accessToken),
    });
    expect(badRes.status(), 'submit id=abc phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-ST-API-028: PATCH /inventory/counts/1/approve — ACCOUNTANT, WAREHOUSE_KEEPER, SALES, DRIVER bị 403', async ({ request }) => {
    for (const s of [kt1, tk1, sales1, drv1]) {
      const res = await request.patch(`${API_URL}/inventory/counts/1/approve`, {
        headers: authHeaders(s.accessToken),
        data: {},
      });
      expect(res.status()).toBe(403);
    }
  });

  test('TC-ST-API-029: PATCH /inventory/counts/:id/approve (ADMIN) — 999999999 (404), abc (400)', async ({ request }) => {
    const nf = await request.patch(`${API_URL}/inventory/counts/999999999/approve`, {
      headers: authHeaders(admin.accessToken),
      data: {},
    });
    expect(nf.status()).toBe(404);

    const bad = await request.patch(`${API_URL}/inventory/counts/abc/approve`, {
      headers: authHeaders(admin.accessToken),
      data: {},
    });
    expect(bad.status(), 'approve id=abc phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-ST-API-030: PATCH /inventory/counts/1/reject — ACCOUNTANT, WAREHOUSE_KEEPER, SALES bị 403', async ({ request }) => {
    for (const s of [kt1, tk1, sales1]) {
      const res = await request.patch(`${API_URL}/inventory/counts/1/reject`, {
        headers: authHeaders(s.accessToken),
        data: { reason: 'Test' },
      });
      expect(res.status()).toBe(403);
    }
  });

  test('TC-ST-API-031: PATCH /inventory/counts/:id/reject (ADMIN) — lý do trống (400), 999999999 (404), abc (400)', async ({ request }) => {
    const blank = await request.patch(`${API_URL}/inventory/counts/999999999/reject`, {
      headers: authHeaders(admin.accessToken),
      data: { reason: '   ' },
    });
    expect(blank.status()).toBe(400);

    const nf = await request.patch(`${API_URL}/inventory/counts/999999999/reject`, {
      headers: authHeaders(admin.accessToken),
      data: { reason: 'Không hợp lệ' },
    });
    expect(nf.status()).toBe(404);

    const bad = await request.patch(`${API_URL}/inventory/counts/abc/reject`, {
      headers: authHeaders(admin.accessToken),
      data: { reason: 'Không hợp lệ' },
    });
    expect(bad.status(), 'reject id=abc phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-ST-API-032: PATCH /inventory/counts/1/cancel — WAREHOUSE_KEEPER, SALES, DRIVER bị 403', async ({ request }) => {
    for (const s of [tk1, sales1, drv1]) {
      const res = await request.patch(`${API_URL}/inventory/counts/1/cancel`, {
        headers: authHeaders(s.accessToken),
      });
      expect(res.status()).toBe(403);
    }
  });

  test('TC-ST-API-033: PATCH /inventory/counts/:id/cancel — 999999999 (404), NPP 2 hủy NPP 1 (404), abc (400)', async ({ request }) => {
    const nf = await request.patch(`${API_URL}/inventory/counts/999999999/cancel`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(nf.status()).toBe(404);

    const npp2 = await request.patch(`${API_URL}/inventory/counts/1/cancel?distributorId=1`, {
      headers: authHeaders(kt2.accessToken),
    });
    expect(npp2.status()).toBe(404);

    const bad = await request.patch(`${API_URL}/inventory/counts/abc/cancel`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(bad.status(), 'cancel id=abc phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-ST-API-034: POST /inventory/counts với countType=CYCLE & cycleZone không tồn tại trả 400', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/inventory/counts`, {
        headers: authHeaders(kt1.accessToken),
        data: { warehouseId: 1, countType: 'CYCLE', cycleZone: 'ZONE_KHONG_TON_TAI_QA' },
      }),
    );
    expect(res.status()).toBe(400);
  });

  test('TC-ST-API-035: PUT /inventory/counts/999999999/items thiếu mảng items ({}) không crash 500', async ({ request }) => {
    const res = await request.put(`${API_URL}/inventory/counts/999999999/items`, {
      headers: authHeaders(tk1.accessToken),
      data: {},
    });
    expect(res.status()).toBeLessThan(500);
  });
});

