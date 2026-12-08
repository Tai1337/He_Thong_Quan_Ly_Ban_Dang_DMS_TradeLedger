import { test, expect } from '@playwright/test';
import { API_URL, apiLogin, apiLogout, authHeaders } from '../helpers/b3-env';

test.describe('BATCH-003 API — Health Check & Notifications (11 TCs)', () => {
  let adminToken = '';

  test.beforeAll(async ({ request }) => {
    const session = await apiLogin(request, 'admin');
    adminToken = session.accessToken;
  });

  test.afterAll(async ({ request }) => {
    await apiLogout(request, adminToken);
  });

  test('TC-B3-API-001: GET /api/health công khai (không JWT) trả 200 với status="ok" & database="up"', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/health`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.info?.database?.status).toBe('up');
  });

  test('TC-B3-API-002: Chặn truy cập ẩn danh (401) trên toàn bộ API /api/notifications*', async ({ request }) => {
    const cases: Array<{ method: 'GET' | 'PATCH'; path: string }> = [
      { method: 'GET', path: '/notifications' },
      { method: 'GET', path: '/notifications/unread-count' },
      { method: 'PATCH', path: '/notifications/read-all' },
      { method: 'PATCH', path: '/notifications/1/read' },
    ];
    for (const c of cases) {
      const res = await request.fetch(`${API_URL}${c.path}`, { method: c.method });
      expect(res.status(), `Anonymous ${c.method} ${c.path} phải trả 401`).toBe(401);
    }
  });

  test('TC-B3-API-003: GET /api/notifications trả đúng cấu trúc phân trang & unreadCount <= total', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/notifications`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(typeof body.total).toBe('number');
    expect(typeof body.unreadCount).toBe('number');
    expect(body.unreadCount).toBeLessThanOrEqual(body.total);
    expect(body.page).toBe(1);
    expect(body.limit).toBe(20);
  });

  test('TC-B3-API-004: GET /api/notifications/unread-count nhất quán với GET /api/notifications', async ({
    request,
  }) => {
    const [listRes, countRes] = await Promise.all([
      request.get(`${API_URL}/notifications`, { headers: authHeaders(adminToken) }),
      request.get(`${API_URL}/notifications/unread-count`, { headers: authHeaders(adminToken) }),
    ]);
    expect(listRes.status()).toBe(200);
    expect(countRes.status()).toBe(200);
    const listBody = await listRes.json();
    const countBody = await countRes.json();
    expect(countBody.unreadCount).toBe(listBody.unreadCount);
  });

  test('TC-B3-API-005: Lọc GET /api/notifications?unread=true & ?unread=false', async ({ request }) => {
    const unreadRes = await request.get(`${API_URL}/notifications?unread=true`, {
      headers: authHeaders(adminToken),
    });
    expect(unreadRes.status()).toBe(200);
    const unreadBody = await unreadRes.json();
    for (const item of unreadBody.data) {
      expect(item.isRead).toBe(false);
    }

    const allRes = await request.get(`${API_URL}/notifications?unread=false`, {
      headers: authHeaders(adminToken),
    });
    expect(allRes.status()).toBe(200);
  });

  test('TC-B3-API-006: Phân trang biên hợp lệ page=1&limit=1, limit=100 & page=9999', async ({ request }) => {
    const res1 = await request.get(`${API_URL}/notifications?page=1&limit=1`, {
      headers: authHeaders(adminToken),
    });
    expect(res1.status()).toBe(200);
    expect((await res1.json()).data.length).toBeLessThanOrEqual(1);

    const res100 = await request.get(`${API_URL}/notifications?page=1&limit=100`, {
      headers: authHeaders(adminToken),
    });
    expect(res100.status()).toBe(200);
    expect((await res100.json()).limit).toBe(100);

    const resHigh = await request.get(`${API_URL}/notifications?page=9999&limit=20`, {
      headers: authHeaders(adminToken),
    });
    expect(resHigh.status()).toBe(200);
    expect((await resHigh.json()).data).toEqual([]);
  });

  test('TC-B3-API-007: Query ngoài biên QueryNotificationDto (page=0, -1, abc, limit=0, 101, unread=invalid) phải trả 400', async ({
    request,
  }) => {
    const badQueries = [
      'page=0',
      'page=-1',
      'page=abc',
      'limit=0',
      'limit=101',
      'unread=invalid',
    ];
    for (const q of badQueries) {
      const res = await request.get(`${API_URL}/notifications?${q}`, {
        headers: authHeaders(adminToken),
      });
      expect(res.status(), `Query "${q}" vi phạm QueryNotificationDto phải trả 400 (thực tế: ${res.status()})`).toBe(
        400,
      );
    }
  });

  test('TC-B3-API-008: PATCH /api/notifications/:id/read với ID 999999 (404) và ID abc (400, không crash 500)', async ({
    request,
  }) => {
    const res404 = await request.patch(`${API_URL}/notifications/999999/read`, {
      headers: authHeaders(adminToken),
    });
    expect(res404.status()).toBe(404);

    const resBad = await request.patch(`${API_URL}/notifications/abc/read`, {
      headers: authHeaders(adminToken),
    });
    expect(resBad.status(), `PATCH /notifications/abc/read không được crash 500 (thực tế: ${resBad.status()})`).toBe(
      400,
    );
  });

  test('TC-B3-API-009: Đa vai trò (5 roles) chỉ đọc được thông báo thuộc receiverId của chính mình', async ({
    request,
  }) => {
    const roleKeys: Array<'admin' | 'accountant' | 'warehouse' | 'sales' | 'driver'> = [
      'admin',
      'accountant',
      'warehouse',
      'sales',
      'driver',
    ];
    for (const rk of roleKeys) {
      const s = rk === 'admin' ? { accessToken: adminToken, user: { id: '' } } : await apiLogin(request, rk);
      try {
        const res = await request.get(`${API_URL}/notifications?limit=20`, {
          headers: authHeaders(s.accessToken),
        });
        expect(res.status(), `Role ${rk} gọi GET /notifications phải trả 200`).toBe(200);
        const body = await res.json();
        if (s.user.id) {
          for (const n of body.data) {
            expect(String(n.receiverId)).toBe(String(s.user.id));
          }
        }
      } finally {
        if (rk !== 'admin') await apiLogout(request, s.accessToken);
      }
    }
  });

  test('TC-B3-API-010: Chống IDOR trên PATCH /api/notifications/:id/read trả 404 với ID không thuộc user', async ({
    request,
  }) => {
    const acc = await apiLogin(request, 'accountant');
    try {
      const res = await request.patch(`${API_URL}/notifications/999998/read`, {
        headers: authHeaders(acc.accessToken),
      });
      expect(res.status()).toBe(404);
    } finally {
      await apiLogout(request, acc.accessToken);
    }
  });

  test('TC-B3-API-011: Từ chối JWT giả mạo / sai chữ ký (401) trên /api/notifications và /api/catalog/products', async ({
    request,
  }) => {
    const fakeHeaders = { Authorization: 'Bearer invalid.jwt.signature' };
    for (const ep of ['/notifications', '/notifications/unread-count', '/catalog/products']) {
      const res = await request.get(`${API_URL}${ep}`, { headers: fakeHeaders });
      expect(res.status(), `Tampered JWT gọi ${ep} phải trả 401`).toBe(401);
    }
  });
});

