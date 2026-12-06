# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: batch-001-auth-api.spec.ts >> BATCH-001 | Authentication API, Boundary, Security & Data Integrity >> [TC-AUTH-B1-020] Giá trị biên Login: sai kiểu dữ liệu JSON phải trả 400/401, không được lỗi 500
- Location: playwright\tests\batch-001\authentication\batch-001-auth-api.spec.ts:149:3

# Error details

```
Error: Payload {username:12345, password:true} trả 500: {"error":"identifier.trim is not a function","message":"identifier.trim is not a function","statusCode":500,"timestamp":"2026-12-06T06:46:56.624Z"}

expect(received).toContain(expected) // indexOf

Expected value: 500
Received array: [400, 401]
```

# Test source

```ts
  54  |     ).toBe(401);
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
> 154 |     expect([400, 401], `Payload {username:12345, password:true} trả ${res1.status()}: ${body1}`).toContain(
      |                                                                                                  ^ Error: Payload {username:12345, password:true} trả 500: {"error":"identifier.trim is not a function","message":"identifier.trim is not a function","statusCode":500,"timestamp":"2026-12-06T06:46:56.624Z"}
  155 |       res1.status(),
  156 |     );
  157 | 
  158 |     const res2 = await apiLogin(request, { username: { nested: 1 }, password: ['arr'] });
  159 |     const body2 = await res2.text();
  160 |     expect([400, 401], `Payload object/array trả ${res2.status()}: ${body2}`).toContain(res2.status());
  161 |   });
  162 | 
  163 |   test('[TC-AUTH-B1-021] Giá trị biên Login: chuỗi siêu dài (500 ký tự) và SQL Injection bị từ chối an toàn 401', async ({
  164 |     request,
  165 |   }) => {
  166 |     const longStr = 'a'.repeat(500);
  167 |     const longRes = await apiLogin(request, { username: longStr, password: longStr });
  168 |     expect([400, 401]).toContain(longRes.status());
  169 | 
  170 |     const sqliRes = await apiLogin(request, {
  171 |       username: "' OR '1'='1' -- ",
  172 |       password: "' OR '1'='1",
  173 |     });
  174 |     expect(sqliRes.status()).toBe(401);
  175 |   });
  176 | 
  177 |   test('[TC-AUTH-B1-022] Giá trị biên Change Password API: payload thiếu trường {} phải trả 400/401, không được lỗi 500', async ({
  178 |     request,
  179 |   }) => {
  180 |     const driver = getRoleAccounts().DRIVER;
  181 |     const loginRes = await apiLogin(request, { username: driver.username, password: driver.password });
  182 |     expect(loginRes.status()).toBe(200);
  183 |     const { accessToken } = await loginRes.json();
  184 | 
  185 |     try {
  186 |       const res = await request.post(`${API}/auth/change-password`, {
  187 |         headers: { Authorization: `Bearer ${accessToken}` },
  188 |         data: {},
  189 |       });
  190 |       const text = await res.text();
  191 |       expect([400, 401], `POST /api/auth/change-password với {} trả ${res.status()}: ${text}`).toContain(res.status());
  192 |     } finally {
  193 |       await safeLogout(request, accessToken);
  194 |     }
  195 |   });
  196 | 
  197 |   test('[TC-AUTH-B1-031] Bảo mật response: /api/auth/login và /api/auth/me KHÔNG được rò rỉ passwordHash hoặc refreshTokenHash', async ({
  198 |     request,
  199 |   }) => {
  200 |     const driver = getRoleAccounts().DRIVER;
  201 |     const loginRes = await apiLogin(request, { username: driver.username, password: driver.password });
  202 |     expect(loginRes.status()).toBe(200);
  203 |     const loginBody = await loginRes.json();
  204 | 
  205 |     try {
  206 |       expect(
  207 |         Object.prototype.hasOwnProperty.call(loginBody.user || {}, 'passwordHash'),
  208 |         'POST /api/auth/login không được chứa passwordHash trong user',
  209 |       ).toBe(false);
  210 |       expect(
  211 |         Object.prototype.hasOwnProperty.call(loginBody.user || {}, 'refreshTokenHash'),
  212 |         'POST /api/auth/login không được chứa refreshTokenHash trong user',
  213 |       ).toBe(false);
  214 | 
  215 |       const meRes = await request.get(`${API}/auth/me`, {
  216 |         headers: { Authorization: `Bearer ${loginBody.accessToken}` },
  217 |       });
  218 |       expect(meRes.status()).toBe(200);
  219 |       const meBody = await meRes.json();
  220 |       const leakedFields = ['passwordHash', 'refreshTokenHash'].filter((k) =>
  221 |         Object.prototype.hasOwnProperty.call(meBody || {}, k),
  222 |       );
  223 |       expect(
  224 |         leakedFields,
  225 |         `GET /api/auth/me rò rỉ trường bảo mật nội bộ: ${leakedFields.join(', ')}`,
  226 |       ).toEqual([]);
  227 |     } finally {
  228 |       await safeLogout(request, loginBody.accessToken);
  229 |     }
  230 |   });
  231 | 
  232 |   test('[TC-AUTH-B1-033] Tính nhất quán dữ liệu hồ sơ giữa /api/auth/login và /api/auth/me (tài khoản có email khác username)', async ({
  233 |     request,
  234 |   }) => {
  235 |     const sales = getRoleAccounts().SALES;
  236 |     const loginRes = await apiLogin(request, { username: sales.username, password: sales.password });
  237 |     expect(loginRes.status()).toBe(200);
  238 |     const loginBody = await loginRes.json();
  239 | 
  240 |     try {
  241 |       const meRes = await request.get(`${API}/auth/me`, {
  242 |         headers: { Authorization: `Bearer ${loginBody.accessToken}` },
  243 |       });
  244 |       expect(meRes.status()).toBe(200);
  245 |       const meBody = await meRes.json();
  246 | 
  247 |       expect(meBody.id).toBe(loginBody.user.id);
  248 |       expect(meBody.username).toBe(loginBody.user.username);
  249 |       expect(meBody.roleCode).toBe(loginBody.user.roleCode);
  250 |       expect(meBody.distributorId).toBe(loginBody.user.distributorId);
  251 |       expect(meBody.permissions).toEqual(loginBody.user.permissions);
  252 |       expect(
  253 |         meBody.email,
  254 |         `Trường email không nhất quán: /login trả "${loginBody.user.email}" nhưng /me trả "${meBody.email}"`,
```