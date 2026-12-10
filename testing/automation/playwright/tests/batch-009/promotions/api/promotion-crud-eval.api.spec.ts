import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  retryOnNetworkError,
  type ApiLoginSession,
} from '../helpers/promo-env';

test.describe('BATCH-009 API — Promotions CRUD, Clearance, Auto-Generate & Evaluation (Safe / Zero DB Mutation)', () => {
  let admin: ApiLoginSession;
  let kt1: ApiLoginSession;
  let kt2: ApiLoginSession;
  let tk1: ApiLoginSession;
  let sales1: ApiLoginSession;
  let drv1: ApiLoginSession;
  let samplePromoId: string | null = null;

  test.beforeAll(async ({ request }) => {
    admin = await apiLogin(request, 'admin');
    kt1 = await apiLogin(request, 'accountant');
    kt2 = await apiLogin(request, 'accountantDist2');
    tk1 = await apiLogin(request, 'warehouse');
    sales1 = await apiLogin(request, 'sales');
    drv1 = await apiLogin(request, 'driver');

    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions?distributorId=ALL`, { headers: authHeaders(admin.accessToken) }),
    );
    if (res.ok()) {
      const list = await res.json();
      const arr = Array.isArray(list) ? list : list?.data || [];
      if (arr.length > 0) samplePromoId = String(arr[0].id);
    }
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

  test('TC-PRM-API-001: Từ chối GET /promotions & GET /promotions/clearance-candidates khi chưa đăng nhập (401)', async ({ request }) => {
    const r1 = await retryOnNetworkError(() => request.get(`${API_URL}/promotions`));
    expect(r1.status()).toBe(401);
    const r2 = await retryOnNetworkError(() => request.get(`${API_URL}/promotions/clearance-candidates`));
    expect(r2.status()).toBe(401);
  });

  test('TC-PRM-API-002: Từ chối GET /promotions/claims, /claims/preview & /claims/available-balance khi chưa đăng nhập (401)', async ({ request }) => {
    for (const p of ['/promotions/claims', '/promotions/claims/preview', '/promotions/claims/available-balance']) {
      const r = await retryOnNetworkError(() => request.get(`${API_URL}${p}`));
      expect(r.status(), `${p} phải chặn 401 khi không có token`).toBe(401);
    }
  });

  test('TC-PRM-API-003: GET /promotions — ADMIN, ACCOUNTANT, SALES đọc danh sách hợp lệ kèm các trường cấu hình', async ({ request }) => {
    for (const s of [admin, kt1, sales1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/promotions?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body)).toBe(true);
    }
  });

  test('TC-PRM-API-004: Bộ lọc GET /promotions theo status, promotionType & search', async ({ request }) => {
    const queries = [
      'distributorId=ALL&status=true',
      'distributorId=ALL&promotionType=PERCENTAGE',
      'distributorId=ALL&promotionType=BUY_N_GET_M',
      'distributorId=ALL&search=KM',
    ];
    for (const q of queries) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/promotions?${q}`, { headers: authHeaders(admin.accessToken) }),
      );
      expect(res.status()).toBe(200);
    }
  });

  test('TC-PRM-API-005: RBAC — DRIVER không có quyền xem khuyến mãi phải bị chặn 403 trên GET /promotions', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions`, { headers: authHeaders(drv1.accessToken) }),
    );
    expect(res.status(), 'CRITICAL RBAC: DRIVER phải bị chặn 403 trên GET /promotions').toBe(403);
  });

  test('TC-PRM-API-006: GET /promotions/:id hợp lệ (200) & 999999999 trả 404', async ({ request }) => {
    if (samplePromoId) {
      const rOk = await retryOnNetworkError(() =>
        request.get(`${API_URL}/promotions/${samplePromoId}`, { headers: authHeaders(admin.accessToken) }),
      );
      expect(rOk.status()).toBe(200);
    }
    const r404 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/999999999`, { headers: authHeaders(admin.accessToken) }),
    );
    expect(r404.status()).toBe(404);
  });

  test('TC-PRM-API-007: BVA — GET /promotions/abc phải trả 400 (không crash 500 BigInt)', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/abc`, { headers: authHeaders(admin.accessToken) }),
    );
    expect(res.status(), 'id=abc không được crash HTTP 500').toBe(400);
  });

  test('TC-PRM-API-008: GET /promotions/clearance-candidates — hợp lệ (200) & distributorId=ALL không crash 500 BigInt("ALL")', async ({ request }) => {
    const r1 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/clearance-candidates?distributorId=1`, { headers: authHeaders(admin.accessToken) }),
    );
    expect(r1.status()).toBe(200);
    const rAll = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/clearance-candidates?distributorId=ALL`, { headers: authHeaders(admin.accessToken) }),
    );
    expect(rAll.status(), 'BUG BigInt("ALL"): /clearance-candidates?distributorId=ALL không được crash 500').toBeLessThan(500);
  });

  test('TC-PRM-API-009: RBAC GET /promotions/clearance-candidates — DRIVER & SALES bị chặn 403', async ({ request }) => {
    for (const s of [drv1, sales1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/promotions/clearance-candidates?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(res.status(), `RBAC: ${s.user.roleCode} phải bị chặn 403 trên /clearance-candidates`).toBe(403);
    }
  });

  test('TC-PRM-API-010: CRITICAL IDOR GET /promotions/clearance-candidates?distributorId=1 bằng kt_kf1292 (NPP 2)', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/clearance-candidates?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(res.status(), 'CRITICAL IDOR: NPP 2 không được xem tồn xả kho của NPP 1').toBe(403);
  });

  test('TC-PRM-API-011: POST /promotions/evaluate & /evaluate-cart với items=[] trả 200 hợp lệ không lỗi', async ({ request }) => {
    const r1 = await retryOnNetworkError(() =>
      request.post(`${API_URL}/promotions/evaluate`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, items: [] },
      }),
    );
    expect([200, 201]).toContain(r1.status());
    const r2 = await retryOnNetworkError(() =>
      request.post(`${API_URL}/promotions/evaluate-cart`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, items: [] },
      }),
    );
    expect([200, 201]).toContain(r2.status());
  });

  test('TC-PRM-API-012: RBAC POST /promotions/evaluate — DRIVER bị chặn 403', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/promotions/evaluate`, {
        headers: authHeaders(drv1.accessToken),
        data: { distributorId: 1, items: [] },
      }),
    );
    expect(res.status(), 'RBAC: DRIVER phải bị chặn 403 trên POST /promotions/evaluate').toBe(403);
  });

  test('TC-PRM-API-013: RBAC @Roles(ADMIN) — ACCOUNTANT, WAREHOUSE_KEEPER, SALES, DRIVER bị chặn 403 trên POST /promotions', async ({ request }) => {
    for (const s of [kt1, tk1, sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/promotions`, {
          headers: authHeaders(s.accessToken),
          data: { name: '' },
        }),
      );
      expect(res.status(), `${s.user.roleCode} phải bị chặn 403 trên POST /promotions`).toBe(403);
    }
  });

  test('TC-PRM-API-014: RBAC @Roles(ADMIN) — Non-ADMIN bị chặn 403 trên PATCH /promotions/:id & DELETE /promotions/:id', async ({ request }) => {
    for (const s of [kt1, sales1, drv1]) {
      const rPatch = await retryOnNetworkError(() =>
        request.patch(`${API_URL}/promotions/999999999`, {
          headers: authHeaders(s.accessToken),
          data: { status: false },
        }),
      );
      expect(rPatch.status()).toBe(403);

      const rDel = await retryOnNetworkError(() =>
        request.delete(`${API_URL}/promotions/999999999`, { headers: authHeaders(s.accessToken) }),
      );
      expect(rDel.status()).toBe(403);
    }
  });

  test('TC-PRM-API-015: RBAC @Roles(ADMIN) — Non-ADMIN bị chặn 403 trên POST /promotions/:id/send-circular', async ({ request }) => {
    for (const s of [kt1, sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/promotions/999999999/send-circular`, {
          headers: authHeaders(s.accessToken),
          data: {},
        }),
      );
      expect(res.status()).toBe(403);
    }
  });

  test('TC-PRM-API-016: RBAC @Roles(ADMIN) — Non-ADMIN bị chặn 403 trên POST /promotions/auto-generate', async ({ request }) => {
    for (const s of [kt1, tk1, sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/promotions/auto-generate`, {
          headers: authHeaders(s.accessToken),
          data: { autoType: 'INVALID' },
        }),
      );
      expect(res.status()).toBe(403);
    }
  });

  test('TC-PRM-API-017: Validation ADMIN POST /promotions — thiếu name & endDate < startDate trả 400', async ({ request }) => {
    const rNoName = await retryOnNetworkError(() =>
      request.post(`${API_URL}/promotions`, {
        headers: authHeaders(admin.accessToken),
        data: { name: '   ', promotionType: 'PERCENTAGE', startDate: '2026-05-01', endDate: '2026-05-10' },
      }),
    );
    expect(rNoName.status()).toBe(400);

    const rBadDates = await retryOnNetworkError(() =>
      request.post(`${API_URL}/promotions`, {
        headers: authHeaders(admin.accessToken),
        data: { name: 'Test Date', promotionType: 'PERCENTAGE', startDate: '2026-06-10', endDate: '2026-06-01', discountPercent: 10, productIds: [1] },
      }),
    );
    expect(rBadDates.status()).toBe(400);
  });

  test('TC-PRM-API-018: Validation ADMIN POST /promotions PERCENTAGE — discountPercent=0, 101 & productIds=[] trả 400', async ({ request }) => {
    const bads = [
      { name: 'Test', promotionType: 'PERCENTAGE', startDate: '2026-05-01', endDate: '2026-05-10', discountPercent: 0, productIds: [1] },
      { name: 'Test', promotionType: 'PERCENTAGE', startDate: '2026-05-01', endDate: '2026-05-10', discountPercent: 101, productIds: [1] },
      { name: 'Test', promotionType: 'PERCENTAGE', startDate: '2026-05-01', endDate: '2026-05-10', discountPercent: 10, productIds: [] },
    ];
    for (const data of bads) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/promotions`, { headers: authHeaders(admin.accessToken), data }),
      );
      expect(res.status()).toBe(400);
    }
  });

  test('TC-PRM-API-019: Validation ADMIN POST /promotions COMBO — comboPrice<=0 & <2 sản phẩm trả 400', async ({ request }) => {
    const bads = [
      { name: 'Combo', promotionType: 'COMBO', startDate: '2026-05-01', endDate: '2026-05-10', comboPrice: 0, comboItems: [{ productId: 1, quantity: 1 }, { productId: 2, quantity: 1 }] },
      { name: 'Combo', promotionType: 'COMBO', startDate: '2026-05-01', endDate: '2026-05-10', comboPrice: 50000, comboItems: [{ productId: 1, quantity: 1 }] },
    ];
    for (const data of bads) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/promotions`, { headers: authHeaders(admin.accessToken), data }),
      );
      expect(res.status()).toBe(400);
    }
  });

  test('TC-PRM-API-020: Validation ADMIN POST /promotions BUY_N_GET_M — buyQuantity=0 hoặc buyNGetMItems=[] trả 400', async ({ request }) => {
    const bads = [
      { name: 'FOC', promotionType: 'BUY_N_GET_M', startDate: '2026-05-01', endDate: '2026-05-10', buyQuantity: 0, freeQuantity: 1, buyNGetMItems: [{ buyProductId: 1, freeProductId: 2 }] },
      { name: 'FOC', promotionType: 'BUY_N_GET_M', startDate: '2026-05-01', endDate: '2026-05-10', buyQuantity: 5, freeQuantity: 1, buyNGetMItems: [] },
    ];
    for (const data of bads) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/promotions`, { headers: authHeaders(admin.accessToken), data }),
      );
      expect(res.status()).toBe(400);
    }
  });

  test('TC-PRM-API-021: Validation ADMIN POST /promotions INVOICE_DISCOUNT — minOrderAmount<0 hoặc thiếu %/amount trả 400', async ({ request }) => {
    const bads = [
      { name: 'Inv', promotionType: 'INVOICE_DISCOUNT', startDate: '2026-05-01', endDate: '2026-05-10', minOrderAmount: -100, discountPercent: 5 },
      { name: 'Inv', promotionType: 'INVOICE_DISCOUNT', startDate: '2026-05-01', endDate: '2026-05-10', minOrderAmount: 100000, discountPercent: 0, discountAmount: 0 },
    ];
    for (const data of bads) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/promotions`, { headers: authHeaders(admin.accessToken), data }),
      );
      expect(res.status()).toBe(400);
    }
  });

  test('TC-PRM-API-022: Validation ADMIN POST /promotions/auto-generate — autoType="INVALID" trả 400', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/promotions/auto-generate`, {
        headers: authHeaders(admin.accessToken),
        data: { autoType: 'INVALID_TYPE' },
      }),
    );
    expect(res.status()).toBe(400);
  });

  test('TC-PRM-API-023: PATCH /promotions/999999999 & DELETE /promotions/999999999 trả 404; id=abc trả 400 (không 500)', async ({ request }) => {
    const rPatch404 = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/promotions/999999999`, { headers: authHeaders(admin.accessToken), data: { name: 'X' } }),
    );
    expect(rPatch404.status()).toBe(404);

    const rDel404 = await retryOnNetworkError(() =>
      request.delete(`${API_URL}/promotions/999999999`, { headers: authHeaders(admin.accessToken) }),
    );
    expect(rDel404.status()).toBe(404);

    const rBad = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/promotions/abc`, { headers: authHeaders(admin.accessToken), data: { name: 'X' } }),
    );
    expect(rBad.status(), 'PATCH /promotions/abc không được crash 500').toBe(400);
  });

  test('TC-PRM-API-024: POST /promotions/999999999/send-circular (404) & abc/send-circular (400 không 500)', async ({ request }) => {
    const r404 = await retryOnNetworkError(() =>
      request.post(`${API_URL}/promotions/999999999/send-circular`, { headers: authHeaders(admin.accessToken), data: {} }),
    );
    expect(r404.status()).toBe(404);

    const rBad = await retryOnNetworkError(() =>
      request.post(`${API_URL}/promotions/abc/send-circular`, { headers: authHeaders(admin.accessToken), data: {} }),
    );
    expect(rBad.status(), 'abc/send-circular không được crash 500').toBe(400);
  });
});

