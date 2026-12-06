# BUG REPORT — BATCH-001: MODULE AUTHENTICATION, SESSION & RBAC

- **Đợt kiểm thử:** `BATCH-001`
- **Module:** Authentication, Session & RBAC
- **Môi trường phát hiện:** Staging (`https://dms-tradeledger-frontend-staging.onrender.com` / `https://dms-tradeledger-backend-staging.onrender.com/api`)
- **Ngày ghi nhận:** 2026-12-06
- **Lưu ý bảo mật:** Toàn bộ mật khẩu, access token, refresh token, cookie và giá trị hash đã được lược bỏ khỏi báo cáo.

---

## BUG-AUTH-001

- **Mã lỗi:** `BUG-AUTH-001`
- **Test Case ID:** `TC-AUTH-B1-031`
- **Tên module:** Authentication, Session & RBAC
- **Tên chức năng:** Xác thực phiên & Lấy thông tin hồ sơ hiện tại (`GET /api/auth/me`)
- **Mức độ nghiêm trọng:** **Critical**
- **Trạng thái:** FAIL
- **Loại lỗi:** Security / Data Integrity

### 1. Tên lỗi
`[TC-AUTH-B1-031]` Kiểm tra bảo mật response API hồ sơ người dùng — `GET /api/auth/me` rò rỉ trực tiếp `passwordHash` và `refreshTokenHash` trong JSON trả về.

### 2. Mô tả chi tiết
Khi client gọi `GET /api/auth/me` (được Frontend tự động gọi mỗi lần tải lại trang / kiểm tra phiên), Backend trả về toàn bộ object bản ghi `user` từ Prisma, bao gồm cả 2 trường mật mã nhạy cảm là `passwordHash` (băm bcrypt mật khẩu người dùng) và `refreshTokenHash` (băm bcrypt refresh token đang lưu trong CSDL). Dữ liệu này hiển thị trực tiếp trong Network tab và có thể bị lưu vào `localStorage.current_user` ở phía trình duyệt, tạo rủi ro lớn nếu xảy ra XSS hoặc rò rỉ dữ liệu client.

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Người dùng đã đăng nhập và có Access Token hợp lệ.
- **Dữ liệu sử dụng:** Tài khoản bất kỳ trên Staging (kiểm chứng trên vai trò `DRIVER` — `NVGH001`).
- **Vai trò tài khoản:** Ảnh hưởng **tất cả các vai trò** (`ADMIN`, `ACCOUNTANT`, `WAREHOUSE_KEEPER`, `SALES`, `DRIVER`).
- **Bước xuất hiện lỗi:** Ngay khi gọi `GET /api/auth/me`.

### 4. Các bước tái hiện lỗi
1. Gửi request `POST https://dms-tradeledger-backend-staging.onrender.com/api/auth/login` với tài khoản hợp lệ để nhận `accessToken`.
2. Gửi request `GET https://dms-tradeledger-backend-staging.onrender.com/api/auth/me` kèm header `Authorization: Bearer <accessToken>`.
3. Kiểm tra danh sách thuộc tính (keys) của JSON response trả về.

### 5. Kết quả mong đợi
JSON response của `GET /api/auth/me` chỉ chứa thông tin hồ sơ công khai cần thiết (`id`, `username`, `fullName`, `email`, `phone`, `roleId`, `roleCode`, `roleName`, `permissions`, `distributorId`, `distributor`) và **tuyệt đối không chứa** `passwordHash` hay `refreshTokenHash`.

### 6. Kết quả thực tế
`GET /api/auth/me` trả về HTTP `200` nhưng JSON response chứa đầy đủ cả 2 trường `passwordHash` và `refreshTokenHash`.

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`JwtStrategy` & `AuthController`).
- **Bằng chứng mã nguồn:** Trong `backend/src/modules/auth/jwt.strategy.ts` (dòng 55–65), hàm `validate()` dùng cú pháp spread `return { ...user, id: user.id.toString(), ... }` trên bản ghi Prisma đầy đủ (không loại bỏ `passwordHash`, `refreshTokenHash`), sau đó `backend/src/modules/auth/auth.controller.ts` (dòng 116–119) trả thẳng `@CurrentUser() user` cho client.

### 8. Hướng giải quyết đề xuất
- Tại `backend/src/modules/auth/jwt.strategy.ts`: loại bỏ `...user` spread hoặc dùng destructuring `const { passwordHash, refreshTokenHash, ...safeUser } = user` và chỉ trả về whitelist các trường an toàn giống cấu trúc `userToReturn` trong `AuthService.login()`.
- Đồng thời kiểm tra lại `frontend/src/App.jsx` dòng 155 để đảm bảo không lưu trường thừa vào `localStorage.current_user`.

### 9. Bằng chứng lỗi
- **Playwright Error:** `Error: GET /api/auth/me rò rỉ trường bảo mật nội bộ: passwordHash, refreshTokenHash` (`Expected: []`, `Received: ["passwordHash", "refreshTokenHash"]`).
- **Trace:** [trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/test-results/batch-001-auth-api-BATCH-0-d9a6f-dHash-hoặc-refreshTokenHash-chromium/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-AUTH-002

- **Mã lỗi:** `BUG-AUTH-002`
- **Test Case ID:** `TC-AUTH-B1-006`
- **Tên module:** Authentication, Session & RBAC
- **Tên chức năng:** Refresh Token Rotation & Phát hiện tái sử dụng token (`POST /api/auth/refresh`)
- **Mức độ nghiêm trọng:** **Critical**
- **Trạng thái:** FAIL
- **Loại lỗi:** Security / Functional

### 1. Tên lỗi
`[TC-AUTH-B1-006]` Kiểm tra Refresh Token Rotation và chống tái sử dụng token cũ — Refresh token cũ sau khi xoay vòng vẫn được chấp nhận (`HTTP 200`) do giới hạn cắt chuỗi 72 bytes của `bcrypt`.

### 2. Mô tả chi tiết
Hệ thống thiết kế cơ chế Refresh Token Rotation (xoay vòng token mới mỗi lần refresh và thu hồi toàn phiên nếu phát hiện token cũ bị tái sử dụng). Tuy nhiên trong thực tế, sau khi gọi `POST /api/auth/refresh` (cách thời điểm login > 1.2 giây để đảm bảo sinh ra `refreshToken_2` hoàn toàn khác `refreshToken_1`), việc gửi lại `refreshToken_1` cũ vẫn được Backend chấp nhận và trả về `HTTP 200` kèm cặp token mới. Cơ chế chống đánh cắp & tái sử dụng refresh token (Token Reuse Detection) hoàn toàn không có hiệu lực.

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Tài khoản vừa đăng nhập thành công qua `POST /api/auth/login`.
- **Dữ liệu sử dụng:** Tài khoản `NVGH001` (`DRIVER`).
- **Vai trò tài khoản:** Ảnh hưởng **tất cả các vai trò**.
- **Bước xuất hiện lỗi:** Bước 3 (gửi lại `refreshToken_1` sau khi đã xoay vòng ra `refreshToken_2`).

### 4. Các bước tái hiện lỗi
1. Gọi `POST /api/auth/login` với tài khoản hợp lệ -> nhận `refreshToken_1`.
2. Chờ > 1.2 giây để JWT `iat` thay đổi.
3. Gọi `POST /api/auth/refresh` với `{ refreshToken: refreshToken_1 }` -> nhận `200` và `refreshToken_2` (đã xác minh `refreshToken_2 !== refreshToken_1`).
4. Tiếp tục gọi `POST /api/auth/refresh` với `{ refreshToken: refreshToken_1 }` (token cũ đã dùng).

### 5. Kết quả mong đợi
Bước 4 phải trả về `HTTP 401 Unauthorized` ("Refresh token không hợp lệ. Vui lòng đăng nhập lại.") đồng thời xóa `refreshTokenHash` trong CSDL để vô hiệu hóa toàn bộ phiên (khiến `refreshToken_2` sau đó cũng bị từ chối `401`).

### 6. Kết quả thực tế
Bước 4 trả về **`HTTP 200 OK`** và tiếp tục cấp cặp Access/Refresh Token mới cho token cũ đã xoay vòng.

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`AuthService`).
- **Bằng chứng mã nguồn:** Trong `backend/src/modules/auth/auth.service.ts` (dòng 94, 165–168, 188–191), hệ thống băm chuỗi JWT bằng `bcrypt.hash(refreshToken, 10)` và so sánh bằng `bcrypt.compare(refreshToken, user.refreshTokenHash)`. Thuật toán **bcrypt tự động cắt bỏ mọi ký tự vượt quá 72 bytes đầu tiên**. Chuỗi JWT của DMS dài hơn 150 bytes; 72 bytes đầu tiên chỉ bao gồm Header (`eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.` = 37 bytes) và 35 bytes đầu của Payload (`sub`, `username`), cắt đứt hoàn toàn trước phần `iat`, `exp` và Signature. Do đó, mọi refresh token phát hành cho cùng một user đều có **72 bytes đầu giống hệt nhau**, khiến `bcrypt.compare()` luôn trả về `true`!

### 8. Hướng giải quyết đề xuất
- Không truyền trực tiếp chuỗi JWT dài vào `bcrypt.hash()`. Thay bằng `crypto.createHash('sha256').update(refreshToken).digest('hex')` trước khi lưu/so sánh (hoặc dùng HMAC-SHA256 với secret riêng, kết hợp `crypto.timingSafeEqual`).
- Bổ sung trường `jti` (UUID ngẫu nhiên) vào `refreshPayload` tại `generateTokens()` để đảm bảo 2 lần refresh trong cùng 1 giây vẫn luôn sinh ra token khác nhau.

### 9. Bằng chứng lỗi
- **Playwright Error:** `Error: Refresh token cũ đã xoay vòng nhưng vẫn được chấp nhận (nghi vấn bcrypt cắt chuỗi ở 72 bytes trên JWT) — Expected: 401, Received: 200`.
- **Trace:** [trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/test-results/batch-001-auth-api-BATCH-0-77710-t-hiện-tái-sử-dụng-token-cũ-chromium/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-AUTH-003

- **Mã lỗi:** `BUG-AUTH-003`
- **Test Case ID:** `TC-AUTH-B1-016`
- **Tên module:** Authentication, Session & RBAC
- **Tên chức năng:** Đổi mật khẩu cá nhân (UI Modal `Đổi mật khẩu` + `POST /api/auth/change-password`)
- **Mức độ nghiêm trọng:** **High**
- **Trạng thái:** FAIL
- **Loại lỗi:** Functional / API / Session Handling

### 1. Tên lỗi
`[TC-AUTH-B1-016]` Kiểm tra đổi mật khẩu khi nhập sai mật khẩu hiện tại — Hệ thống đăng xuất cưỡng bức người dùng về `/login` thay vì chỉ báo lỗi trong modal.

### 2. Mô tả chi tiết
Khi người dùng đang đăng nhập, mở modal `"Đổi mật khẩu"`, nhập nhầm mật khẩu hiện tại nhưng nhập mật khẩu mới hợp lệ (>= 6 ký tự và khớp xác nhận) rồi bấm `"Cập nhật mật khẩu"`, thay vì hiển thị lỗi `"Mật khẩu hiện tại không chính xác"` trong modal để người dùng nhập lại, toàn bộ phiên làm việc lập tức bị hủy và trình duyệt bị đẩy thẳng ra trang `/login`.

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Đã đăng nhập thành công trên Staging (`NVGH001`).
- **Dữ liệu sử dụng:** Mật khẩu cũ: `wrong_old_pass_qa_999`, Mật khẩu mới: `TempPass123`, Xác nhận: `TempPass123`.
- **Vai trò tài khoản:** Ảnh hưởng **tất cả các vai trò** trên Staging.
- **Bước xuất hiện lỗi:** Ngay sau khi bấm `"Cập nhật mật khẩu"`.

### 4. Các bước tái hiện lỗi
1. Truy cập `https://dms-tradeledger-frontend-staging.onrender.com/login` và đăng nhập bằng tài khoản hợp lệ.
2. Click tên tài khoản góc trên bên phải -> chọn `"Đổi mật khẩu"`.
3. Nhập sai `"Mật khẩu hiện tại"`, nhập `"Mật khẩu mới"` và `"Xác nhận mật khẩu mới"` hợp lệ (>= 6 ký tự, khớp nhau).
4. Bấm `"Cập nhật mật khẩu"`.

### 5. Kết quả mong đợi
Modal `"Đổi mật khẩu"` vẫn mở, hiển thị thông báo lỗi `"Mật khẩu hiện tại không chính xác"`, phiên đăng nhập hiện tại được giữ nguyên.

### 6. Kết quả thực tế
Phiên bị đăng xuất cưỡng bức, `localStorage` bị xóa sạch và trình duyệt bị redirect về trang `/login` mà người dùng không kịp đọc thông báo lỗi trong modal.

### 7. Nguyên nhân thất bại
- **Thành phần:** Kết hợp Backend (`AuthService.changePassword`) và Frontend (`apiFetch` trong `frontend/src/services/api.js`) + cấu hình Cookie trên Staging (`sameSite: 'lax'`).
- **Bằng chứng mã nguồn:**
  1. `backend/src/modules/auth/auth.service.ts` (dòng 616) ném `UnauthorizedException` (**HTTP 401**) khi sai mật khẩu hiện tại (thay vì `BadRequestException` 400).
  2. `frontend/src/services/api.js` (dòng 83–95) quy ước **mọi HTTP 401 đều là hết hạn phiên**: tự gọi `POST /api/auth/refresh` bằng `credentials: 'include'`.
  3. Trên Staging, Frontend (`dms-tradeledger-frontend-staging.onrender.com`) và Backend (`dms-tradeledger-backend-staging.onrender.com`) bị trình duyệt xem là cross-site (do `.onrender.com` nằm trong Public Suffix List), nên cookie `refresh_token` có `sameSite: 'lax'` không được gửi kèm -> `refresh` trả về `401` -> `apiFetch` lập tức xóa `localStorage` và phát `dms:unauthorized` đẩy người dùng về `/login`.

### 8. Hướng giải quyết đề xuất
- Tại `backend/src/modules/auth/auth.service.ts` dòng 616: đổi `UnauthorizedException` thành `BadRequestException('Mật khẩu hiện tại không chính xác')` (HTTP `400`), vì đây là lỗi dữ liệu đầu vào của nghiệp vụ đổi mật khẩu, không phải lỗi hết hạn JWT.
- Tại `frontend/src/services/api.js`: loại trừ `/auth/change-password` khỏi luồng auto-logout khi gặp 401 nếu không phải lỗi token.
- Đồng thời xem xét cấu hình `sameSite: 'none', secure: true` khi triển khai Production/Staging cross-site để cookie `refresh_token` hoạt động đúng trên trình duyệt.

### 9. Bằng chứng lỗi
- **Screenshot:** [BUG-TC-AUTH-B1-016-forced-logout-wrong-old-pass.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-B1-016-forced-logout-wrong-old-pass.png)
- **Playwright Error:** `Error: Nhập sai mật khẩu hiện tại trong modal Đổi mật khẩu đã gây đăng xuất cưỡng bức về /login — Expected: false, Received: true`
- **Trace:** [trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/test-results/batch-001-auth-ui-BATCH-00-f2dbc-G-được-đăng-xuất-người-dùng-chromium/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-AUTH-004

- **Mã lỗi:** `BUG-AUTH-004`
- **Test Case ID:** `TC-AUTH-B1-020`
- **Tên module:** Authentication, Session & RBAC
- **Tên chức năng:** Đăng nhập API (`POST /api/auth/login`)
- **Mức độ nghiêm trọng:** **High**
- **Trạng thái:** FAIL
- **Loại lỗi:** Validation / API

### 1. Tên lỗi
`[TC-AUTH-B1-020]` Kiểm tra giá trị biên sai kiểu dữ liệu khi đăng nhập — `POST /api/auth/login` trả về `HTTP 500` (`identifier.trim is not a function`) khi nhận kiểu số/boolean.

### 2. Mô tả chi tiết
Khi client gửi payload JSON sai kiểu dữ liệu (ví dụ `username` là số `12345` và `password` là boolean `true`) tới `POST /api/auth/login`, API không kiểm tra kiểu dữ liệu mà bị crash runtime và trả về mã lỗi `500 Internal Server Error` kèm thông điệp kỹ thuật nội bộ `"identifier.trim is not a function"`.

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Không cần đăng nhập.
- **Dữ liệu sử dụng:** `{ "username": 12345, "password": true }`.
- **Vai trò tài khoản:** Ẩn danh (Public endpoint).
- **Bước xuất hiện lỗi:** Gửi request `POST /api/auth/login`.

### 4. Các bước tái hiện lỗi
1. Gửi `POST https://dms-tradeledger-backend-staging.onrender.com/api/auth/login` với header `Content-Type: application/json` và body `{"username": 12345, "password": true}`.
2. Quan sát HTTP status và response body.

### 5. Kết quả mong đợi
API trả về `HTTP 400 Bad Request` (validation error) hoặc `HTTP 401`, tuyệt đối không trả về `HTTP 500` và không lộ lỗi runtime nội bộ.

### 6. Kết quả thực tế
API trả về **`HTTP 500`** với body: `{"error":"identifier.trim is not a function","message":"identifier.trim is not a function","statusCode":500,"timestamp":"2026-12-06T06:38:28.045Z"}`.

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`main.ts` & `AuthService`).
- **Bằng chứng mã nguồn:** Dù `backend/src/modules/auth/dto/login.dto.ts` có gắn decorator `@IsString()`, file `backend/src/main.ts` **chưa đăng ký** `app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }))`, khiến toàn bộ DTO validation của NestJS không được kích hoạt. Tại `auth.service.ts` dòng 36 gọi thẳng `identifier.trim()` nên ném `TypeError` khi `identifier` không phải chuỗi.

### 8. Hướng giải quyết đề xuất
- Đăng ký `ValidationPipe` toàn cục trong `backend/src/main.ts` (hoặc gắn `@UsePipes(new ValidationPipe(...))` trên `AuthController`).
- Thêm guard kiểm tra `typeof identifier !== 'string' || typeof pass !== 'string'` tại đầu hàm `AuthService.login()`.

### 9. Bằng chứng lỗi
- **API Response:** `HTTP 500` — `{"error":"identifier.trim is not a function","message":"identifier.trim is not a function","statusCode":500}`.
- **Trace:** [trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/test-results/batch-001-auth-api-BATCH-0-b2dae--400-401-không-được-lỗi-500-chromium/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-AUTH-005

- **Mã lỗi:** `BUG-AUTH-005`
- **Test Case ID:** `TC-AUTH-B1-022`
- **Tên module:** Authentication, Session & RBAC
- **Tên chức năng:** Đổi mật khẩu API (`POST /api/auth/change-password`)
- **Mức độ nghiêm trọng:** **High**
- **Trạng thái:** FAIL
- **Loại lỗi:** Validation / API

### 1. Tên lỗi
`[TC-AUTH-B1-022]` Kiểm tra giá trị biên payload thiếu trường ở API đổi mật khẩu — `POST /api/auth/change-password` với `{}` trả về `HTTP 500` (`Illegal arguments: undefined, string`).

### 2. Mô tả chi tiết
Khi gửi request `POST /api/auth/change-password` hợp lệ về xác thực nhưng thiếu trường `oldPassword` hoặc `newPassword` (body `{}`), Backend không validate đầu vào mà truyền thẳng `undefined` vào `bcrypt.compare()`, gây crash runtime `HTTP 500`. Ngoài ra, Backend cũng không kiểm tra độ dài tối thiểu của `newPassword` (chỉ kiểm tra phía client).

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Đã đăng nhập và có Access Token hợp lệ.
- **Dữ liệu sử dụng:** Body `{}`.
- **Vai trò tài khoản:** Mọi vai trò đã xác thực (kiểm chứng trên `DRIVER`).
- **Bước xuất hiện lỗi:** Gửi request `POST /api/auth/change-password` với body `{}`.

### 4. Các bước tái hiện lỗi
1. Đăng nhập lấy `accessToken` hợp lệ.
2. Gửi `POST https://dms-tradeledger-backend-staging.onrender.com/api/auth/change-password` kèm `Authorization: Bearer <accessToken>` và body `{}`.
3. Quan sát HTTP status và response body.

### 5. Kết quả mong đợi
API trả về `HTTP 400 Bad Request` thông báo thiếu mật khẩu hiện tại / mật khẩu mới.

### 6. Kết quả thực tế
API trả về **`HTTP 500`** với body: `{"error":"Illegal arguments: undefined, string","message":"Illegal arguments: undefined, string","statusCode":500,"timestamp":"2026-12-06T06:38:34.463Z"}`.

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`AuthController` & `AuthService`).
- **Bằng chứng mã nguồn:** `backend/src/modules/auth/auth.controller.ts` (dòng 203–211) đọc `@Body('oldPassword')` và `@Body('newPassword')` không có DTO validation; `backend/src/modules/auth/auth.service.ts` (dòng 605–619) không kiểm tra `typeof oldPass === 'string'`, `typeof newPass === 'string'` hay độ dài `newPass.length >= 6` trước khi gọi `bcrypt.compare(oldPass, user.passwordHash)`.

### 8. Hướng giải quyết đề xuất
- Tạo `ChangePasswordDto` với `@IsString() @IsNotEmpty()` cho `oldPassword` và `@IsString() @MinLength(6)` cho `newPassword`, kết hợp `ValidationPipe`.
- Thêm guard clause đầu hàm `AuthService.changePassword()` ném `BadRequestException` khi thiếu trường hoặc mật khẩu mới < 6 ký tự.

### 9. Bằng chứng lỗi
- **API Response:** `HTTP 500` — `{"error":"Illegal arguments: undefined, string","message":"Illegal arguments: undefined, string","statusCode":500}`.
- **Trace:** [trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/test-results/batch-001-auth-api-BATCH-0-80e7c--400-401-không-được-lỗi-500-chromium/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-AUTH-006

- **Mã lỗi:** `BUG-AUTH-006`
- **Test Case ID:** `TC-AUTH-B1-033`
- **Tên module:** Authentication, Session & RBAC
- **Tên chức năng:** Đồng bộ thông tin phiên giữa `/api/auth/login` và `/api/auth/me`
- **Mức độ nghiêm trọng:** **Medium**
- **Trạng thái:** FAIL
- **Loại lỗi:** Data Integrity

### 1. Tên lỗi
`[TC-AUTH-B1-033]` Kiểm tra tính nhất quán dữ liệu hồ sơ giữa `/login` và `/me` — `GET /api/auth/me` ghi đè trường `email` thành `username`, làm sai lệch email thật của tài khoản.

### 2. Mô tả chi tiết
Đối với các tài khoản nhân sự có địa chỉ email riêng khác với mã đăng nhập (ví dụ `NVBH001` có `email = "an.nguyen@dms.vn"`), API `POST /api/auth/login` trả đúng `user.email = "an.nguyen@dms.vn"`, nhưng `GET /api/auth/me` lại trả về `email = "NVBH001"`. Do Frontend (`App.jsx`) tự gọi `GET /api/auth/me` khi reload trang và ghi đè `localStorage.current_user`, email thật của người dùng bị thay bằng username sau mỗi lần F5.

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Tài khoản có `email` khác `username` (ví dụ `NVBH001`, `KETOAN001`, `THUKHO001`).
- **Dữ liệu sử dụng:** `NVBH001` (`an.nguyen@dms.vn`).
- **Vai trò tài khoản:** `SALES`, `ACCOUNTANT`, `WAREHOUSE_KEEPER`.
- **Bước xuất hiện lỗi:** Gọi `GET /api/auth/me` sau khi đăng nhập.

### 4. Các bước tái hiện lỗi
1. Gọi `POST /api/auth/login` với tài khoản `NVBH001` -> ghi nhận `user.email === "an.nguyen@dms.vn"`.
2. Gọi `GET /api/auth/me` bằng `accessToken` vừa nhận -> kiểm tra giá trị `email`.

### 5. Kết quả mong đợi
`GET /api/auth/me` trả về `email: "an.nguyen@dms.vn"`, khớp 100% với `POST /api/auth/login`.

### 6. Kết quả thực tế
`GET /api/auth/me` trả về `email: "NVBH001"`.

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`JwtStrategy`).
- **Bằng chứng mã nguồn:** `backend/src/modules/auth/jwt.strategy.ts` dòng 60 gán cứng `email: user.username` thay vì `email: user.email || user.username` như ở `backend/src/modules/auth/auth.service.ts` dòng 111.

### 8. Hướng giải quyết đề xuất
- Sửa `backend/src/modules/auth/jwt.strategy.ts` dòng 60 thành `email: user.email || user.username`.

### 9. Bằng chứng lỗi
- **Playwright Error:** `Error: Trường email không nhất quán: /login trả "an.nguyen@dms.vn" nhưng /me trả "NVBH001"`.
- **Trace:** [trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/test-results/batch-001-auth-api-BATCH-0-785b8-oản-có-email-khác-username--chromium/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-AUTH-007

- **Mã lỗi:** `BUG-AUTH-007`
- **Test Case ID:** `TC-AUTH-B1-024`
- **Tên module:** Authentication, Session & RBAC
- **Tên chức năng:** Giao diện đăng nhập `/login` (Accessibility, `Quên mật khẩu?`, `Ghi nhớ đăng nhập`)
- **Mức độ nghiêm trọng:** **Low**
- **Trạng thái:** FAIL
- **Loại lỗi:** UI

### 1. Tên lỗi
`[TC-AUTH-B1-024]` Kiểm tra Accessibility và tương tác trên trang `/login` — `<label>` chưa gắn với `<input>`, `"Quên mật khẩu?"` không phản hồi và checkbox `"Ghi nhớ đăng nhập"` không có tác dụng.

### 2. Mô tả chi tiết
Trang `/login` có 3 khiếm khuyết UI/UX & Accessibility:
1. Hai thẻ `<label>` (`Tên đăng nhập / Email *`, `Mật khẩu *`) không có thuộc tính `htmlFor` tương ứng với `id` trên `<input>`, khiến trình đọc màn hình và click vào nhãn không focus vào ô nhập.
2. Phần tử `"Quên mật khẩu?"` là thẻ `<span class="forgot-password">` tĩnh, không có sự kiện click, không mở hộp thoại hướng dẫn và không điều hướng trang.
3. Checkbox `"Ghi nhớ đăng nhập"` chỉ cập nhật state `rememberMe` nội bộ nhưng không được sử dụng khi gọi `login()`.
*(Lưu ý bảo mật phụ trợ: khối "Gợi ý đăng nhập thử nghiệm" hiển thị công khai tài khoản Admin trên Staging.)*

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Chưa đăng nhập; mở `/login`.
- **Dữ liệu sử dụng:** Không yêu cầu.
- **Vai trò tài khoản:** Ẩn danh.
- **Bước xuất hiện lỗi:** Kiểm tra DOM `<label>` và click `"Quên mật khẩu?"`.

### 4. Các bước tái hiện lỗi
1. Truy cập `https://dms-tradeledger-frontend-staging.onrender.com/login`.
2. Click vào chữ `"Tên đăng nhập / Email"` -> con trỏ không focus vào ô input.
3. Click vào `"Quên mật khẩu?"` -> không có hộp thoại, thông báo hay chuyển trang nào xảy ra.

### 5. Kết quả mong đợi
Các `<label>` liên kết chuẩn `htmlFor`/`id` với `<input>`; bấm `"Quên mật khẩu?"` mở hộp thoại hướng dẫn liên hệ Quản trị viên NPP hoặc luồng đặt lại mật khẩu; checkbox `"Ghi nhớ đăng nhập"` có cơ chế xử lý rõ ràng hoặc được ẩn nếu chưa triển khai.

### 6. Kết quả thực tế
`page.getByLabel(/Tên đăng nhập/i).count() === 0`; bấm `"Quên mật khẩu?"` không tạo ra bất kỳ thay đổi UI hay URL nào.

### 7. Nguyên nhân thất bại
- **Thành phần:** Frontend (`Login.jsx`).
- **Bằng chứng mã nguồn:** `frontend/src/pages/Login/Login.jsx` dòng 10 (`rememberMe` không sử dụng), dòng 57–81 (`<label>` và `<input>` thiếu `htmlFor`/`id`), dòng 103 (`<span className="forgot-password">Quên mật khẩu?</span>` không có `onClick`).

### 8. Hướng giải quyết đề xuất
- Gắn `htmlFor="login-username"` / `id="login-username"` và `htmlFor="login-password"` / `id="login-password"` trong `frontend/src/pages/Login/Login.jsx`.
- Chuyển `"Quên mật khẩu?"` thành `<button type="button">` mở modal hướng dẫn liên hệ Admin cấp lại mật khẩu.
- Nối logic `rememberMe` hoặc ẩn checkbox cho tới khi backend hỗ trợ TTL phiên theo tùy chọn.

### 9. Bằng chứng lỗi
- **Screenshot:** [BUG-TC-AUTH-B1-024-login-ux-a11y.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-B1-024-login-ux-a11y.png)
- **Trace:** [trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/test-results/batch-001-auth-ui-BATCH-00-06a14-ác-Quên-mật-khẩu-trên-login-chromium/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## Các lỗi phụ trợ phát hiện thêm qua bằng chứng kiểm thử (Additional Verified Findings)

### BUG-AUTH-008

- **Mã lỗi:** `BUG-AUTH-008`
- **Test Case liên quan:** `TC-AUTH-B1-007` *(Chức năng Single-Device Login đã PASS, nhưng phát hiện lỗi hiển thị loại Toast)*
- **Tên module:** Authentication, Session & RBAC (tương tác `NotificationProvider`)
- **Tên chức năng:** Thông báo đăng xuất cưỡng bức (`FORCE_LOGOUT`)
- **Mức độ nghiêm trọng:** **Low**
- **Trạng thái:** OPEN (UX Defect)
- **Loại lỗi:** UI

#### 1. Tên lỗi
`[TC-AUTH-B1-007]` Kiểm tra Single-Device Login — Thông báo bị đăng xuất do đăng nhập trên thiết bị khác hiển thị sai kiểu Toast màu xanh `"Thành công"`.

#### 2. Mô tả chi tiết
Khi thiết bị cũ bị đăng xuất cưỡng bức qua Socket.IO (`FORCE_LOGOUT`), thông báo hiện ở góc trên phải màn hình `/login` có icon tích xanh lá và tiêu đề **`"Thành công"`** cho nội dung cảnh báo `"Tài khoản của bạn vừa đăng nhập trên một thiết bị khác. Phiên hiện tại đã kết thúc."`, gây hiểu nhầm nghiêm trọng về ngữ cảnh bảo mật.

#### 3–6. Điều kiện, Các bước tái hiện, Mong đợi & Thực tế
- **Tái hiện:** Đăng nhập cùng tài khoản (`NVGH001`) ở 2 trình duyệt độc lập -> quan sát Toast trên trình duyệt thứ nhất sau khi bị đẩy về `/login`.
- **Mong đợi:** Toast hiển thị kiểu **`Cảnh báo` (warning/error)** màu cam/đỏ.
- **Thực tế:** Toast hiển thị kiểu **`Thành công` (success)** màu xanh lá.

#### 7–8. Nguyên nhân & Hướng giải quyết đề xuất
- **Nguyên nhân:** `frontend/src/App.jsx` dòng 87 gọi `alert(data.reason)`. `frontend/src/components/Common/NotificationProvider.jsx` (dòng 34–40, 103–106) override `window.alert` và dùng hàm `inferAlertType()` phân loại bất kỳ chuỗi nào chứa `"đã "` (ở đây là `"Phiên hiện tại đã kết thúc"`) thành `'success'`.
- **Đề xuất:** Trong `App.jsx` dòng 86–89 dùng trực tiếp `notifyRef.current.warning(data.reason, 'Phiên đăng nhập kết thúc')` thay cho `alert(data.reason)`.

#### 9–10. Bằng chứng & Khả năng tái hiện
- **Screenshot:** [EVIDENCE-TC-AUTH-B1-007-force-logout-toast.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/EVIDENCE-TC-AUTH-B1-007-force-logout-toast.png)
- **Khả năng tái hiện:** Luôn xảy ra (100%).

---

### BUG-AUTH-009

- **Mã lỗi:** `BUG-AUTH-009`
- **Test Case liên quan:** `TC-AUTH-B1-007`, `TC-AUTH-B1-029` *(Phân quyền truy cập `/logistics/delivery-trips` của `DRIVER` PASS khi gõ URL trực tiếp, nhưng phát hiện thiếu menu điều hướng)*
- **Tên module:** Authentication, Session & RBAC (`DmsTopNav` & `Home`)
- **Tên chức năng:** Hiển thị menu theo phân quyền của vai trò `DRIVER`
- **Mức độ nghiêm trọng:** **Medium**
- **Trạng thái:** OPEN (UI / RBAC Navigation Defect)
- **Loại lỗi:** UI / Functional

#### 1. Tên lỗi
`[TC-AUTH-B1-029]` Kiểm tra phân quyền vai trò `DRIVER` — Tài khoản `DRIVER` sau khi đăng nhập không có menu hoặc lối tắt nào trên giao diện để truy cập trang Chuyến xe giao hàng (`/logistics/delivery-trips`).

#### 2. Mô tả chi tiết
Vai trò `DRIVER` (`NVGH001`) được cấp 2 quyền là `delivery_trips:view` và `delivery_trips:deliver`. Tuy nhiên sau khi đăng nhập vào Trang chủ `/`, thanh điều hướng trên cùng chỉ hiển thị duy nhất mục `"Trang chủ"` và 2 khu vực `"PHÂN HỆ NGHIỆP VỤ CHÍNH"`, `"LỐI TẮT THAO TÁC NHANH"` đều hoàn toàn trống rỗng. Tài xế không thể bấm menu để đi tới danh sách chuyến xe mà buộc phải gõ tay URL `/logistics/delivery-trips` (hoặc dùng hộp tìm nhanh `Ctrl+K`).

#### 3–6. Điều kiện, Các bước tái hiện, Mong đợi & Thực tế
- **Tái hiện:** Đăng nhập bằng `NVGH001` (`DRIVER`) trên Staging -> quan sát thanh menu TopNav và màn hình Trang chủ `/`.
- **Mong đợi:** Hiển thị menu/lối tắt dẫn tới `"Chuyến xe & Điều phối giao"` (`/logistics/delivery-trips`).
- **Thực tế:** TopNav chỉ có `"Trang chủ"`; các khối lối tắt trên `/` trống hoàn toàn.

#### 7–8. Nguyên nhân & Hướng giải quyết đề xuất
- **Nguyên nhân:** Trong `frontend/src/components/Layout/DmsTopNav.jsx` (dòng 117–125), mục `"Chuyến xe & Điều phối giao"` (`delivery_trips:view`) nằm trong nhóm cha `"PH Bán hàng"` có điều kiện `requiredPermission: 'sales_orders:view'`. Vì `DRIVER` không có quyền `sales_orders:view`, cả nhóm cha bị ẩn khỏi thanh menu.
- **Đề xuất:** Đổi `requiredPermission` của nhóm cha (hoặc tách riêng nhóm `"Giao nhận"` / dùng mảng `['sales_orders:view', 'delivery_trips:view']`) và bổ sung card lối tắt cho `DRIVER` trên `Home.jsx`.

#### 9–10. Bằng chứng & Khả năng tái hiện
- **Screenshot:** [BUG-AUTH-009-driver-missing-nav-menu.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-AUTH-009-driver-missing-nav-menu.png)
- **Khả năng tái hiện:** Luôn xảy ra (100%).

