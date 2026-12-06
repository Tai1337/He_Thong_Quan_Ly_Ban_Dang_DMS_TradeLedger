# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: batch-001-auth-api.spec.ts >> BATCH-001 | Authentication API, Boundary, Security & Data Integrity >> [TC-AUTH-B1-006] Refresh Token Rotation cấp cặp token mới và thu hồi phiên khi phát hiện tái sử dụng token cũ
- Location: playwright\tests\batch-001\authentication\batch-001-auth-api.spec.ts:23:3

# Error details

```
Error: Refresh token cũ đã xoay vòng nhưng vẫn được chấp nhận (nghi vấn bcrypt cắt chuỗi ở 72 bytes trên JWT)

expect(received).toBe(expected) // Object.is equality

Expected: 401
Received: 200
```

# Test source

```ts
  1   | import { test, expect, APIRequestContext } from '@playwright/test';
  2   | import { getApiBaseUrl, getRoleAccounts } from './helpers/auth-env';
  3   | 
  4   | const API = getApiBaseUrl();
  5   | 
  6   | async function apiLogin(request: APIRequestContext, payload: Record<string, unknown>, pathSuffix = '/auth/login') {
  7   |   return request.post(`${API}${pathSuffix}`, {
  8   |     data: payload,
  9   |     headers: { 'Content-Type': 'application/json' },
  10  |   });
  11  | }
  12  | 
  13  | async function safeLogout(request: APIRequestContext, accessToken?: string) {
  14  |   if (!accessToken) return;
  15  |   await request
  16  |     .post(`${API}/auth/logout`, {
  17  |       headers: { Authorization: `Bearer ${accessToken}` },
  18  |     })
  19  |     .catch(() => {});
  20  | }
  21  | 
  22  | test.describe('BATCH-001 | Authentication API, Boundary, Security & Data Integrity', () => {
  23  |   test('[TC-AUTH-B1-006] Refresh Token Rotation cấp cặp token mới và thu hồi phiên khi phát hiện tái sử dụng token cũ', async ({
  24  |     request,
  25  |   }) => {
  26  |     const driver = getRoleAccounts().DRIVER;
  27  |     const loginRes = await apiLogin(request, { username: driver.username, password: driver.password });
  28  |     expect(loginRes.status()).toBe(200);
  29  |     const loginBody = await loginRes.json();
  30  |     expect(loginBody.accessToken).toBeTruthy();
  31  |     expect(loginBody.refreshToken).toBeTruthy();
  32  | 
  33  |     // Đợi > 1s để chắc chắn JWT iat thay đổi và sinh refreshToken khác biệt hoàn toàn
  34  |     await new Promise((r) => setTimeout(r, 1200));
  35  | 
  36  |     // 1. Rotate refresh token
  37  |     const refresh1 = await request.post(`${API}/auth/refresh`, {
  38  |       data: { refreshToken: loginBody.refreshToken },
  39  |     });
  40  |     expect(refresh1.status()).toBe(200);
  41  |     const body1 = await refresh1.json();
  42  |     expect(body1.accessToken).toBeTruthy();
  43  |     expect(body1.refreshToken).toBeTruthy();
  44  |     expect(body1.refreshToken).not.toBe(loginBody.refreshToken);
  45  |     expect(body1.expiresIn).toBe(900);
  46  | 
  47  |     // 2. Reuse old refreshToken_1 -> must fail 401 and revoke stored hash
  48  |     const reuseRes = await request.post(`${API}/auth/refresh`, {
  49  |       data: { refreshToken: loginBody.refreshToken },
  50  |     });
  51  |     expect(
  52  |       reuseRes.status(),
  53  |       'Refresh token cũ đã xoay vòng nhưng vẫn được chấp nhận (nghi vấn bcrypt cắt chuỗi ở 72 bytes trên JWT)',
> 54  |     ).toBe(401);
      |       ^ Error: Refresh token cũ đã xoay vòng nhưng vẫn được chấp nhận (nghi vấn bcrypt cắt chuỗi ở 72 bytes trên JWT)
  55  | 
  56  |     // 3. Even refreshToken_2 should now be revoked after reuse detection
  57  |     const afterRevokeRes = await request.post(`${API}/auth/refresh`, {
  58  |       data: { refreshToken: body1.refreshToken },
  59  |     });
  60  |     expect(afterRevokeRes.status()).toBe(401);
  61  |   });
  62  | 
  63  |   test('[TC-AUTH-B1-008] Đăng nhập thành công với khoảng trắng đầu/cuối ở username', async ({ request }) => {
  64  |     const sales = getRoleAccounts().SALES;
  65  |     const res = await apiLogin(request, {
  66  |       username: `   ${sales.username}   `,
  67  |       password: sales.password,
  68  |     });
  69  |     expect(res.status()).toBe(200);
  70  |     const body = await res.json();
  71  |     expect(body.user?.username).toBe(sales.username);
  72  |     expect(body.user?.roleCode).toBe('SALES');
  73  |     await safeLogout(request, body.accessToken);
  74  |   });
  75  | 
  76  |   test('[TC-AUTH-B1-009] Đăng nhập thành công bằng email thay cho username', async ({ request }) => {
  77  |     const sales = getRoleAccounts().SALES;
  78  |     const res = await apiLogin(request, {
  79  |       email: sales.email,
  80  |       password: sales.password,
  81  |     });
  82  |     expect(res.status()).toBe(200);
  83  |     const body = await res.json();
  84  |     expect(body.user?.username).toBe(sales.username);
  85  |     expect(body.user?.roleCode).toBe('SALES');
  86  |     await safeLogout(request, body.accessToken);
  87  |   });
  88  | 
  89  |   test('[TC-AUTH-B1-010] Hai alias endpoint /api/login và /api/auth/login trả schema đồng nhất', async ({
  90  |     request,
  91  |   }) => {
  92  |     const driver = getRoleAccounts().DRIVER;
  93  |     const res1 = await apiLogin(request, { username: driver.username, password: driver.password }, '/login');
  94  |     expect(res1.status()).toBe(200);
  95  |     const body1 = await res1.json();
  96  |     expect(body1.accessToken).toBeTruthy();
  97  |     expect(body1.refreshToken).toBeTruthy();
  98  |     expect(body1.token).toBe(body1.accessToken);
  99  |     expect(body1.expiresIn).toBe(900);
  100 |     expect(body1.user?.roleCode).toBe('DRIVER');
  101 | 
  102 |     const res2 = await apiLogin(request, { username: driver.username, password: driver.password }, '/auth/login');
  103 |     expect(res2.status()).toBe(200);
  104 |     const body2 = await res2.json();
  105 |     expect(body2.accessToken).toBeTruthy();
  106 |     expect(body2.refreshToken).toBeTruthy();
  107 |     expect(body2.expiresIn).toBe(900);
  108 |     expect(body2.user?.username).toBe(body1.user?.username);
  109 |     await safeLogout(request, body2.accessToken);
  110 |   });
  111 | 
  112 |   test('[TC-AUTH-B1-017] Refresh Token rỗng hoặc giả mạo bị từ chối với HTTP 401', async ({ request }) => {
  113 |     const emptyRes = await request.post(`${API}/auth/refresh`, { data: {} });
  114 |     expect(emptyRes.status()).toBe(401);
  115 | 
  116 |     const fakeRes = await request.post(`${API}/auth/refresh`, {
  117 |       data: { refreshToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0.invalidsignature' },
  118 |     });
  119 |     expect(fakeRes.status()).toBe(401);
  120 |   });
  121 | 
  122 |   test('[TC-AUTH-B1-018] Sau khi POST /api/auth/logout, refresh token cũ bị thu hồi (401)', async ({ request }) => {
  123 |     const driver = getRoleAccounts().DRIVER;
  124 |     const loginRes = await apiLogin(request, { username: driver.username, password: driver.password });
  125 |     expect(loginRes.status()).toBe(200);
  126 |     const loginBody = await loginRes.json();
  127 | 
  128 |     const logoutRes = await request.post(`${API}/auth/logout`, {
  129 |       headers: { Authorization: `Bearer ${loginBody.accessToken}` },
  130 |     });
  131 |     expect(logoutRes.status()).toBe(200);
  132 | 
  133 |     const refreshRes = await request.post(`${API}/auth/refresh`, {
  134 |       data: { refreshToken: loginBody.refreshToken },
  135 |     });
  136 |     expect(refreshRes.status()).toBe(401);
  137 |   });
  138 | 
  139 |   test('[TC-AUTH-B1-019] Giá trị biên Login: payload rỗng {} và chuỗi chỉ chứa khoảng trắng không gây 500', async ({
  140 |     request,
  141 |   }) => {
  142 |     const emptyRes = await apiLogin(request, {});
  143 |     expect([400, 401]).toContain(emptyRes.status());
  144 | 
  145 |     const spaceRes = await apiLogin(request, { username: '     ', password: '     ' });
  146 |     expect([400, 401]).toContain(spaceRes.status());
  147 |   });
  148 | 
  149 |   test('[TC-AUTH-B1-020] Giá trị biên Login: sai kiểu dữ liệu JSON phải trả 400/401, không được lỗi 500', async ({
  150 |     request,
  151 |   }) => {
  152 |     const res1 = await apiLogin(request, { username: 12345, password: true });
  153 |     const body1 = await res1.text();
  154 |     expect([400, 401], `Payload {username:12345, password:true} trả ${res1.status()}: ${body1}`).toContain(
```