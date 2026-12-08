import { test, expect, APIRequestContext } from '@playwright/test';
import { getApiBaseUrl, getRoleAccounts } from '../helpers/auth-env';

const API = getApiBaseUrl();

async function apiLogin(request: APIRequestContext, payload: Record<string, unknown>, pathSuffix = '/auth/login') {
  return request.post(`${API}${pathSuffix}`, {
    data: payload,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function safeLogout(request: APIRequestContext, accessToken?: string) {
  if (!accessToken) return;
  await request
    .post(`${API}/auth/logout`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    .catch(() => {});
}

test.describe('BATCH-001 API | Authentication, Token Rotation, Boundary, Security & Multi-NPP Isolation', () => {
  test('[TC-AUTH-B1-006] Refresh Token Rotation cấp cặp token mới và thu hồi phiên khi phát hiện tái sử dụng token cũ', async ({
    request,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    const loginRes = await apiLogin(request, { username: driver.username, password: driver.password });
    expect(loginRes.status()).toBe(200);
    const loginBody = await loginRes.json();
    expect(loginBody.accessToken).toBeTruthy();
    expect(loginBody.refreshToken).toBeTruthy();

    await new Promise((r) => setTimeout(r, 1200));

    const refresh1 = await request.post(`${API}/auth/refresh`, {
      data: { refreshToken: loginBody.refreshToken },
    });
    expect(refresh1.status()).toBe(200);
    const body1 = await refresh1.json();
    expect(body1.accessToken).toBeTruthy();
    expect(body1.refreshToken).toBeTruthy();
    expect(body1.refreshToken).not.toBe(loginBody.refreshToken);
    expect(body1.expiresIn).toBe(900);

    const reuseRes = await request.post(`${API}/auth/refresh`, {
      data: { refreshToken: loginBody.refreshToken },
    });
    expect(
      reuseRes.status(),
      'Refresh token cũ đã xoay vòng nhưng vẫn được chấp nhận (nghi vấn bcrypt cắt chuỗi 72 bytes trên JWT)',
    ).toBe(401);

    const afterRevokeRes = await request.post(`${API}/auth/refresh`, {
      data: { refreshToken: body1.refreshToken },
    });
    expect(afterRevokeRes.status()).toBe(401);
  });

  test('[TC-AUTH-B1-008] Đăng nhập thành công với khoảng trắng đầu/cuối ở username', async ({ request }) => {
    const sales = getRoleAccounts().SALES;
    const res = await apiLogin(request, {
      username: `   ${sales.username}   `,
      password: sales.password,
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.user?.username).toBe(sales.username);
    expect(body.user?.roleCode).toBe('SALES');
    await safeLogout(request, body.accessToken);
  });

  test('[TC-AUTH-B1-009] Đăng nhập thành công bằng email thay cho username', async ({ request }) => {
    const sales = getRoleAccounts().SALES;
    const res = await apiLogin(request, {
      email: sales.email,
      password: sales.password,
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.user?.username).toBe(sales.username);
    expect(body.user?.roleCode).toBe('SALES');
    await safeLogout(request, body.accessToken);
  });

  test('[TC-AUTH-B1-010] Hai alias endpoint /api/login và /api/auth/login trả schema đồng nhất', async ({
    request,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    const res1 = await apiLogin(request, { username: driver.username, password: driver.password }, '/login');
    expect(res1.status()).toBe(200);
    const body1 = await res1.json();
    expect(body1.accessToken).toBeTruthy();
    expect(body1.refreshToken).toBeTruthy();
    expect(body1.token).toBe(body1.accessToken);
    expect(body1.expiresIn).toBe(900);

    const res2 = await apiLogin(request, { username: driver.username, password: driver.password }, '/auth/login');
    expect(res2.status()).toBe(200);
    const body2 = await res2.json();
    expect(body2.accessToken).toBeTruthy();
    expect(body2.refreshToken).toBeTruthy();
    expect(body2.expiresIn).toBe(900);
    expect(body2.user?.username).toBe(body1.user?.username);
    await safeLogout(request, body2.accessToken);
  });

  test('[TC-AUTH-B1-017] Refresh Token rỗng hoặc giả mạo bị từ chối với HTTP 401', async ({ request }) => {
    const emptyRes = await request.post(`${API}/auth/refresh`, { data: {} });
    expect(emptyRes.status()).toBe(401);

    const fakeRes = await request.post(`${API}/auth/refresh`, {
      data: { refreshToken: ['invalid', 'jwt', 'token'].join('.') },
    });
    expect(fakeRes.status()).toBe(401);
  });

  test('[TC-AUTH-B1-018] Sau khi POST /api/auth/logout, refresh token cũ bị thu hồi (401)', async ({ request }) => {
    const driver = getRoleAccounts().DRIVER;
    const loginRes = await apiLogin(request, { username: driver.username, password: driver.password });
    expect(loginRes.status()).toBe(200);
    const loginBody = await loginRes.json();

    const logoutRes = await request.post(`${API}/auth/logout`, {
      headers: { Authorization: `Bearer ${loginBody.accessToken}` },
    });
    expect(logoutRes.status()).toBe(200);

    const refreshRes = await request.post(`${API}/auth/refresh`, {
      data: { refreshToken: loginBody.refreshToken },
    });
    expect(refreshRes.status()).toBe(401);
  });

  test('[TC-AUTH-B1-019] Giá trị biên Login: payload rỗng {} và chuỗi chỉ chứa khoảng trắng không gây 500', async ({
    request,
  }) => {
    const emptyRes = await apiLogin(request, {});
    expect([400, 401]).toContain(emptyRes.status());

    const spaceRes = await apiLogin(request, { username: '     ', password: '     ' });
    expect([400, 401]).toContain(spaceRes.status());
  });

  test('[TC-AUTH-B1-020] Giá trị biên Login: sai kiểu dữ liệu JSON phải trả 400/401, không được lỗi 500', async ({
    request,
  }) => {
    const res1 = await apiLogin(request, { username: 12345, password: true });
    expect([400, 401], `Payload {username:12345, password:true} trả ${res1.status()}`).toContain(res1.status());

    const res2 = await apiLogin(request, { username: { nested: 1 }, password: ['arr'] });
    expect([400, 401], `Payload object/array trả ${res2.status()}`).toContain(res2.status());
  });

  test('[TC-AUTH-B1-021] Giá trị biên Login: chuỗi siêu dài (500 ký tự) và SQL Injection bị từ chối an toàn 401', async ({
    request,
  }) => {
    const longStr = 'a'.repeat(500);
    const longRes = await apiLogin(request, { username: longStr, password: longStr });
    expect([400, 401]).toContain(longRes.status());

    const sqliRes = await apiLogin(request, {
      username: "' OR '1'='1' -- ",
      password: "' OR '1'='1",
    });
    expect(sqliRes.status()).toBe(401);
  });

  test('[TC-AUTH-B1-022] Giá trị biên Change Password API: payload thiếu trường {} và sai kiểu phải trả 400/401', async ({
    request,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    const loginRes = await apiLogin(request, { username: driver.username, password: driver.password });
    expect(loginRes.status()).toBe(200);
    const { accessToken } = await loginRes.json();

    try {
      const res = await request.post(`${API}/auth/change-password`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        data: {},
      });
      expect([400, 401], `POST /auth/change-password với {} trả ${res.status()}`).toContain(res.status());

      const resType = await request.post(`${API}/auth/change-password`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        data: { oldPassword: 12345, newPassword: null },
      });
      expect([400, 401], `POST /auth/change-password sai kiểu trả ${resType.status()}`).toContain(resType.status());
    } finally {
      await safeLogout(request, accessToken);
    }
  });

  test('[TC-AUTH-B1-031] Bảo mật response: /api/auth/login và /api/auth/me KHÔNG rò rỉ passwordHash/refreshTokenHash', async ({
    request,
  }) => {
    const driver = getRoleAccounts().DRIVER;
    const loginRes = await apiLogin(request, { username: driver.username, password: driver.password });
    expect(loginRes.status()).toBe(200);
    const loginBody = await loginRes.json();

    try {
      expect(Object.prototype.hasOwnProperty.call(loginBody.user || {}, 'passwordHash')).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(loginBody.user || {}, 'refreshTokenHash')).toBe(false);

      const meRes = await request.get(`${API}/auth/me`, {
        headers: { Authorization: `Bearer ${loginBody.accessToken}` },
      });
      expect(meRes.status()).toBe(200);
      const meBody = await meRes.json();
      const leakedFields = ['passwordHash', 'refreshTokenHash'].filter((k) =>
        Object.prototype.hasOwnProperty.call(meBody || {}, k),
      );
      expect(leakedFields, `GET /api/auth/me rò rỉ: ${leakedFields.join(', ')}`).toEqual([]);
    } finally {
      await safeLogout(request, loginBody.accessToken);
    }
  });

  test('[TC-AUTH-B1-033] Tính nhất quán dữ liệu hồ sơ giữa /api/auth/login và /api/auth/me (email khác username)', async ({
    request,
  }) => {
    const sales = getRoleAccounts().SALES;
    const loginRes = await apiLogin(request, { username: sales.username, password: sales.password });
    expect(loginRes.status()).toBe(200);
    const loginBody = await loginRes.json();

    try {
      const meRes = await request.get(`${API}/auth/me`, {
        headers: { Authorization: `Bearer ${loginBody.accessToken}` },
      });
      expect(meRes.status()).toBe(200);
      const meBody = await meRes.json();

      expect(meBody.id).toBe(loginBody.user.id);
      expect(meBody.username).toBe(loginBody.user.username);
      expect(meBody.roleCode).toBe(loginBody.user.roleCode);
      expect(meBody.distributorId).toBe(loginBody.user.distributorId);
      expect(meBody.email, `Email /login="${loginBody.user.email}" khác /me="${meBody.email}"`).toBe(
        loginBody.user.email,
      );
    } finally {
      await safeLogout(request, loginBody.accessToken);
    }
  });

  test('[TC-AUTH-API-038] Cô lập dữ liệu đa NPP (IDOR): KETOAN001 (NPP 1) truyền ?distributorId=2 trên /sales-orders', async ({
    request,
  }) => {
    const accounts = getRoleAccounts();
    const loginAcc1 = await apiLogin(request, {
      username: accounts.ACCOUNTANT.username,
      password: accounts.ACCOUNTANT.password,
    });
    const loginAcc2 = await apiLogin(request, {
      username: accounts.ACCOUNTANT_NPP2.username,
      password: accounts.ACCOUNTANT_NPP2.password,
    });
    expect(loginAcc1.status()).toBe(200);
    expect(loginAcc2.status()).toBe(200);
    const acc1Body = await loginAcc1.json();
    const acc2Body = await loginAcc2.json();

    const dist1Id = String(acc1Body.user?.distributorId);
    const dist2Id = String(acc2Body.user?.distributorId);
    expect(dist1Id).not.toBe(dist2Id);

    try {
      const crossRes = await request.get(`${API}/sales-orders?distributorId=${dist2Id}&limit=50`, {
        headers: { Authorization: `Bearer ${acc1Body.accessToken}` },
      });
      if (crossRes.status() === 200) {
        const crossData = await crossRes.json();
        const rows = Array.isArray(crossData) ? crossData : crossData.data || crossData.orders || [];
        const leakedRows = rows.filter(
          (r: any) => r?.distributorId != null && String(r.distributorId) !== dist1Id,
        );
        expect(leakedRows.length, `Rò rỉ ${leakedRows.length} SO của NPP khác`).toBe(0);
      } else {
        expect([403, 400]).toContain(crossRes.status());
      }
    } finally {
      await safeLogout(request, acc1Body.accessToken);
      await safeLogout(request, acc2Body.accessToken);
    }
  });
});

