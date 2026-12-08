import { test, expect } from '@playwright/test';
import { API_URL, apiLogin, apiLogout, authHeaders } from '../helpers/admin-env';

test.describe('BATCH-002 API — Quản lý Người dùng & Ma trận Phân quyền', () => {
  let adminToken = '';
  let cachedUsers: Array<Record<string, any>> = [];
  let cachedRoles: Array<Record<string, any>> = [];

  test.beforeAll(async ({ request }) => {
    const session = await apiLogin(request, 'admin');
    adminToken = session.accessToken;

    const [usersRes, rolesRes] = await Promise.all([
      request.get(`${API_URL}/auth/users`, { headers: authHeaders(adminToken) }),
      request.get(`${API_URL}/auth/roles`, { headers: authHeaders(adminToken) }),
    ]);
    if (usersRes.ok()) cachedUsers = await usersRes.json();
    if (rolesRes.ok()) cachedRoles = await rolesRes.json();
  });

  test.afterAll(async ({ request }) => {
    await apiLogout(request, adminToken);
  });

  test('TC-ADM-API-001: GET /api/auth/users trả danh sách đầy đủ và không rò rỉ passwordHash/refreshTokenHash', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/auth/users`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status()).toBe(200);
    const users = await res.json();
    expect(Array.isArray(users)).toBe(true);
    expect(users.length).toBeGreaterThanOrEqual(5);

    for (const u of users) {
      expect(u).toHaveProperty('id');
      expect(u).toHaveProperty('username');
      expect(u).toHaveProperty('fullName');
      expect(u).toHaveProperty('roleCode');
      expect(u).toHaveProperty('status');
      expect(u).not.toHaveProperty('passwordHash');
      expect(u).not.toHaveProperty('refreshTokenHash');
      expect(u).not.toHaveProperty('password');
    }
  });

  test('TC-ADM-API-002: GET /api/auth/users lọc theo distributorId=HQ, NPP cụ thể, roleCode và lọc kết hợp', async ({
    request,
  }) => {
    const hqRes = await request.get(`${API_URL}/auth/users?distributorId=HQ`, {
      headers: authHeaders(adminToken),
    });
    expect(hqRes.status()).toBe(200);
    const hqUsers = await hqRes.json();
    expect(hqUsers.length).toBeGreaterThanOrEqual(1);
    for (const u of hqUsers) {
      expect(u.distributorId).toBeNull();
      expect(u.distributorCode).toBe('HQ');
    }

    const dist1Res = await request.get(`${API_URL}/auth/users?distributorId=1`, {
      headers: authHeaders(adminToken),
    });
    expect(dist1Res.status()).toBe(200);
    const dist1Users = await dist1Res.json();
    expect(dist1Users.length).toBeGreaterThanOrEqual(1);
    for (const u of dist1Users) {
      expect(String(u.distributorId)).toBe('1');
    }

    const accRes = await request.get(`${API_URL}/auth/users?roleCode=ACCOUNTANT`, {
      headers: authHeaders(adminToken),
    });
    expect(accRes.status()).toBe(200);
    const accUsers = await accRes.json();
    expect(accUsers.length).toBeGreaterThanOrEqual(1);
    for (const u of accUsers) {
      expect(u.roleCode).toBe('ACCOUNTANT');
    }

    const comboRes = await request.get(`${API_URL}/auth/users?distributorId=1&roleCode=ACCOUNTANT`, {
      headers: authHeaders(adminToken),
    });
    expect(comboRes.status()).toBe(200);
    const comboUsers = await comboRes.json();
    expect(comboUsers.length).toBeGreaterThanOrEqual(1);
    for (const u of comboUsers) {
      expect(String(u.distributorId)).toBe('1');
      expect(u.roleCode).toBe('ACCOUNTANT');
    }

    const emptyRoleRes = await request.get(`${API_URL}/auth/users?roleCode=NON_EXISTENT_ROLE`, {
      headers: authHeaders(adminToken),
    });
    expect(emptyRoleRes.status()).toBe(200);
    expect(await emptyRoleRes.json()).toEqual([]);
  });

  test('TC-ADM-API-003: GET /api/auth/users?search tìm theo username, email và kiểm chứng tìm theo SĐT (phone)', async ({
    request,
  }) => {
    const byUserRes = await request.get(`${API_URL}/auth/users?search=KETOAN001`, {
      headers: authHeaders(adminToken),
    });
    expect(byUserRes.status()).toBe(200);
    const byUser = await byUserRes.json();
    expect(byUser.some((u: any) => u.username === 'KETOAN001')).toBe(true);

    const byNoneRes = await request.get(`${API_URL}/auth/users?search=__khong_ton_tai_999__`, {
      headers: authHeaders(adminToken),
    });
    expect(byNoneRes.status()).toBe(200);
    expect(await byNoneRes.json()).toEqual([]);

    const userWithPhone = cachedUsers.find((u) => typeof u.phone === 'string' && u.phone.trim().length >= 8);
    expect(userWithPhone, 'Staging cần có ít nhất 1 user có SĐT để kiểm chứng chức năng tìm theo SĐT').toBeTruthy();

    const byPhoneRes = await request.get(
      `${API_URL}/auth/users?search=${encodeURIComponent(userWithPhone!.phone)}`,
      { headers: authHeaders(adminToken) },
    );
    expect(byPhoneRes.status()).toBe(200);
    const byPhone = await byPhoneRes.json();
    expect(
      byPhone.some((u: any) => u.id === userWithPhone!.id),
      `UI placeholder cam kết tìm theo SĐT nhưng search="${userWithPhone!.phone}" trả về ${byPhone.length} bản ghi`,
    ).toBe(true);
  });

  test('TC-ADM-API-004: GET /api/auth/users với distributorId sai định dạng ("invalid") và biên (-1, 0)', async ({
    request,
  }) => {
    const invalidRes = await request.get(`${API_URL}/auth/users?distributorId=invalid`, {
      headers: authHeaders(adminToken),
    });
    expect(
      invalidRes.status(),
      `distributorId=invalid không được gây crash HTTP 500 (thực tế: ${invalidRes.status()})`,
    ).toBe(400);

    const negRes = await request.get(`${API_URL}/auth/users?distributorId=-1`, {
      headers: authHeaders(adminToken),
    });
    expect([200, 400]).toContain(negRes.status());

    const zeroRes = await request.get(`${API_URL}/auth/users?distributorId=0`, {
      headers: authHeaders(adminToken),
    });
    expect([200, 400]).toContain(zeroRes.status());
  });

  test('TC-ADM-API-005: POST /api/auth/users chặn các giá trị rỗng, null và khoảng trắng', async ({
    request,
  }) => {
    const payloads = [
      {},
      { username: '   ', fullName: 'Test User', roleId: '1' },
      { username: 'qa_empty_name', fullName: '   ', roleId: '1' },
      { username: null, fullName: null, roleId: null },
      { username: 'qa_no_role', fullName: 'No Role', roleId: '' },
    ];

    for (const payload of payloads) {
      const res = await request.post(`${API_URL}/auth/users`, {
        headers: authHeaders(adminToken),
        data: payload,
      });
      expect(res.status(), `Payload ${JSON.stringify(payload)} phải trả 400`).toBe(400);
    }
  });

  test('TC-ADM-API-006: POST /api/auth/users chặn trùng username, thiếu NPP cho non-ADMIN, role ảo & sai kiểu dữ liệu', async ({
    request,
  }) => {
    const accRole = cachedRoles.find((r) => r.code === 'ACCOUNTANT');
    expect(accRole).toBeTruthy();

    // 1. Trùng username KETOAN001
    const dupRes = await request.post(`${API_URL}/auth/users`, {
      headers: authHeaders(adminToken),
      data: {
        username: 'KETOAN001',
        fullName: 'Duplicate Check',
        roleId: accRole!.id,
        distributorId: '1',
      },
    });
    expect(dupRes.status()).toBe(400);

    // 2. Non-ADMIN thiếu distributorId
    const noDistRes = await request.post(`${API_URL}/auth/users`, {
      headers: authHeaders(adminToken),
      data: {
        username: `qa_nodist_${Date.now()}`,
        fullName: 'Missing Dist',
        roleId: accRole!.id,
        distributorId: null,
      },
    });
    expect(noDistRes.status()).toBe(400);

    // 3. roleId không tồn tại
    const badRoleRes = await request.post(`${API_URL}/auth/users`, {
      headers: authHeaders(adminToken),
      data: {
        username: `qa_badrole_${Date.now()}`,
        fullName: 'Bad Role',
        roleId: '999999',
      },
    });
    expect(badRoleRes.status()).toBe(400);

    // 4. Sai kiểu dữ liệu (number/boolean/non-numeric roleId) -> phải trả 400, không crash 500
    const badTypeRes = await request.post(`${API_URL}/auth/users`, {
      headers: authHeaders(adminToken),
      data: {
        username: 12345,
        fullName: true,
        roleId: 'abc',
      },
    });
    expect(
      badTypeRes.status(),
      `POST /auth/users sai kiểu dữ liệu không được crash 500 (thực tế: ${badTypeRes.status()})`,
    ).toBe(400);
  });

  test('TC-ADM-API-007: PUT /api/auth/users/:id kiểm tra ID không tồn tại (404), ID chữ (400), roleId/distributorId ảo (400)', async ({
    request,
  }) => {
    const notFoundRes = await request.put(`${API_URL}/auth/users/999999`, {
      headers: authHeaders(adminToken),
      data: { fullName: 'Ghost User' },
    });
    expect(notFoundRes.status()).toBe(404);

    const sampleNonAdmin = cachedUsers.find((u) => u.roleCode === 'ACCOUNTANT');
    expect(sampleNonAdmin).toBeTruthy();

    const badRoleRes = await request.put(`${API_URL}/auth/users/${sampleNonAdmin!.id}`, {
      headers: authHeaders(adminToken),
      data: { roleId: '999999' },
    });
    expect(badRoleRes.status()).toBe(400);

    const badDistRes = await request.put(`${API_URL}/auth/users/${sampleNonAdmin!.id}`, {
      headers: authHeaders(adminToken),
      data: { distributorId: '999999' },
    });
    expect(badDistRes.status()).toBe(400);

    const badIdRes = await request.put(`${API_URL}/auth/users/abc`, {
      headers: authHeaders(adminToken),
      data: { fullName: 'Bad Id' },
    });
    expect(
      badIdRes.status(),
      `PUT /auth/users/abc không được crash 500 (thực tế: ${badIdRes.status()})`,
    ).toBe(400);
  });

  test('TC-ADM-API-008: PATCH /api/auth/users/:id/toggle-status với ID 999999 phải trả 404 (không 401) và ID abc trả 400 (không 500)', async ({
    request,
  }) => {
    const notFoundRes = await request.patch(`${API_URL}/auth/users/999999/toggle-status`, {
      headers: authHeaders(adminToken),
    });
    expect(
      notFoundRes.status(),
      `ID không tồn tại phải trả 404 Not Found thay vì ${notFoundRes.status()} (401 gây logout nhầm)`,
    ).toBe(404);

    const badIdRes = await request.patch(`${API_URL}/auth/users/abc/toggle-status`, {
      headers: authHeaders(adminToken),
    });
    expect(badIdRes.status(), `ID không phải số phải trả 400 thay vì ${badIdRes.status()}`).toBe(400);
  });

  test('TC-ADM-API-009: GET /api/auth/roles trả đủ 5 vai trò hệ thống với bộ đếm hợp lệ', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/auth/roles`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status()).toBe(200);
    const roles = await res.json();
    const codes = roles.map((r: any) => r.code);
    for (const expectedCode of ['ADMIN', 'ACCOUNTANT', 'SALES', 'DRIVER', 'WAREHOUSE_KEEPER']) {
      expect(codes).toContain(expectedCode);
    }
    for (const r of roles) {
      expect(r.userCount).toBeGreaterThanOrEqual(0);
      expect(r.permissionCount).toBeGreaterThanOrEqual(0);
    }
  });

  test('TC-ADM-API-010: GET /api/auth/permissions trả danh mục đầy đủ quyền chuẩn và không trùng cặp resource:action', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/auth/permissions`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status()).toBe(200);
    const perms = await res.json();
    expect(Array.isArray(perms)).toBe(true);
    expect(perms.length).toBeGreaterThanOrEqual(30);

    const seenKeys = new Set<string>();
    for (const p of perms) {
      expect(p.id).toBeTruthy();
      expect(p.resource).toBeTruthy();
      expect(p.action).toBeTruthy();
      expect(p.name).toBeTruthy();
      const key = `${p.resource}:${p.action}`;
      expect(seenKeys.has(key), `Trùng permission key: ${key}`).toBe(false);
      seenKeys.add(key);
    }
  });

  test('TC-ADM-API-011: GET /api/auth/roles/:id/permissions hợp lệ (200), ID 999999 (phải 404, không 401), ID abc (phải 400, không 500)', async ({
    request,
  }) => {
    const adminRole = cachedRoles.find((r) => r.code === 'ADMIN');
    expect(adminRole).toBeTruthy();

    const okRes = await request.get(`${API_URL}/auth/roles/${adminRole!.id}/permissions`, {
      headers: authHeaders(adminToken),
    });
    expect(okRes.status()).toBe(200);
    const okBody = await okRes.json();
    expect(okBody.roleCode).toBe('ADMIN');
    expect(Array.isArray(okBody.permissionIds)).toBe(true);
    expect(Array.isArray(okBody.permissionKeys)).toBe(true);
    expect(okBody.permissionIds.length).toBe(okBody.permissionKeys.length);

    const notFoundRes = await request.get(`${API_URL}/auth/roles/999999/permissions`, {
      headers: authHeaders(adminToken),
    });
    expect(
      notFoundRes.status(),
      `Role không tồn tại phải trả 404 Not Found thay vì ${notFoundRes.status()}`,
    ).toBe(404);

    const badIdRes = await request.get(`${API_URL}/auth/roles/abc/permissions`, {
      headers: authHeaders(adminToken),
    });
    expect(badIdRes.status(), `Role ID "abc" phải trả 400 thay vì ${badIdRes.status()}`).toBe(400);
  });

  test('TC-ADM-API-012: PUT /api/auth/roles/:id/permissions với ID 999999 (404), ID abc (400) và permissionIds sai kiểu', async ({
    request,
  }) => {
    const notFoundRes = await request.put(`${API_URL}/auth/roles/999999/permissions`, {
      headers: authHeaders(adminToken),
      data: { permissionIds: ['1'] },
    });
    expect(
      notFoundRes.status(),
      `PUT role 999999 phải trả 404 Not Found thay vì ${notFoundRes.status()}`,
    ).toBe(404);

    const badIdRes = await request.put(`${API_URL}/auth/roles/abc/permissions`, {
      headers: authHeaders(adminToken),
      data: { permissionIds: ['1'] },
    });
    expect(badIdRes.status(), `PUT role "abc" phải trả 400 thay vì ${badIdRes.status()}`).toBe(400);

    const nullPermsRes = await request.put(`${API_URL}/auth/roles/999999/permissions`, {
      headers: authHeaders(adminToken),
      data: { permissionIds: null },
    });
    expect([400, 404]).toContain(nullPermsRes.status());
  });
});

