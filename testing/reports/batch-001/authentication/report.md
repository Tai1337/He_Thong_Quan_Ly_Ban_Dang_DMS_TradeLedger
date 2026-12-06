# BÁO CÁO KIỂM THỬ MODULE: AUTHENTICATION, SESSION & RBAC (`BATCH-001`)

## 1. Thông tin chung

- **Mã đợt kiểm thử:** `BATCH-001`
- **Tên module:** Authentication, Session & RBAC (`auth`, `JwtAuthGuard`, `RolesGuard`, `ProtectedRoute`, `EventsGateway`)
- **Thời gian kiểm thử:** 2026-12-06
- **Môi trường kiểm thử:**
  - **Staging (API & E2E — theo xác nhận của người dùng):**
    - Frontend Staging: `https://dms-tradeledger-frontend-staging.onrender.com`
    - Backend Staging: `https://dms-tradeledger-backend-staging.onrender.com/api`
  - **Local (Unit Test — độc lập không chạm DB):** Node.js `v24.15.0`, pnpm `12.4.1`, Jest `30.5.2`
- **Công cụ kiểm thử:**
  - Playwright Test `v1.65.2` (Chromium `chrome`, headless, `workers=1`, `retries=0`, `1440×900` & mobile `390×844`)
  - Jest `30.5.2` + `ts-jest` + `@nestjs/testing`
- **Tổng số chức năng được kiểm tra:** **11 nhóm chức năng** (Đăng nhập đa phương thức, Điều hướng theo Role, Duy trì phiên `/me`, Hồ sơ & Đăng xuất, Refresh Token Rotation, Single-Device `FORCE_LOGOUT`, Validation Đổi mật khẩu, Giá trị biên & Bảo mật API, Giao diện & Responsive `/login`, Ma trận RBAC 5 vai trò + Cô lập đa NPP, Xử lý lỗi 500/401/Mất mạng)
- **Tài liệu & Bằng chứng liên quan:**
  - Bộ Test Case: [batch-001-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/authentication/batch-001-test-cases.md)
  - Báo cáo lỗi chi tiết (Bug Report): [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/bugs.md)
  - Báo cáo HTML Playwright: [index.html](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/html/index.html)
  - Kết quả JSON thô: [results.json](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/results.json)

---

## 2. Thống kê Test Case

> **Phân tách rõ môi trường thực thi:**
> - **Local (Unit Test — Jest):** `1` Test Case (`19/19` unit specs PASS) → **1 PASS, 0 FAIL** (`100%`)
> - **Staging (API & E2E — Playwright):** `36` Test Cases → **29 PASS, 7 FAIL** (`80.56%`)

| Chỉ số | Tổng cộng (`Local + Staging`) | Riêng Staging (`Playwright`) | Riêng Local (`Jest Unit`) |
|---|---:|---:|---:|
| **Tổng số Test Case** | **37** | 36 | 1 *(19 specs)* |
| **PASS** | **30** | 29 | 1 |
| **FAIL** | **7** | 7 | 0 |
| **BLOCKED** | **0** | 0 | 0 |
| **NOT RUN** | **0** | 0 | 0 |
| **PASS Rate** | **81.08%** | **80.56%** | **100.00%** |

*Công thức áp dụng:* `PASS Rate = PASS / (PASS + FAIL) × 100% = 30 / (30 + 7) × 100% = 81.08%`.

---

## 3. Kết quả theo nhóm kiểm thử

| Nhóm kiểm thử | Tổng | PASS | FAIL | BLOCKED |
|---|---:|---:|---:|---:|
| Functional | 7 | 6 | 1 | 0 |
| Positive | 3 | 3 | 0 | 0 |
| Negative | 8 | 7 | 1 | 0 |
| Boundary Value | 4 | 2 | 2 | 0 |
| UI/UX | 2 | 1 | 1 | 0 |
| Authorization | 6 | 6 | 0 | 0 |
| Data Integrity | 3 | 1 | 2 | 0 |
| Error Handling | 3 | 3 | 0 | 0 |
| Unit Test *(Local Jest)* | 1 | 1 | 0 | 0 |
| **Tổng cộng** | **37** | **30** | **7** | **0** |

---

## 4. Danh sách lỗi

### 4.1. Lỗi trực tiếp làm FAIL Test Case (7 lỗi)

| Mã lỗi | Test Case liên quan | Mức độ nghiêm trọng | Trạng thái | Tóm tắt lỗi | Đường dẫn bằng chứng |
|---|---|---|---|---|---|
| **BUG-AUTH-001** | `TC-AUTH-B1-031` | **Critical** | FAIL | `GET /api/auth/me` rò rỉ trực tiếp `passwordHash` và `refreshTokenHash` trong JSON response | [trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/test-results/batch-001-auth-api-BATCH-0-d9a6f-dHash-hoặc-refreshTokenHash-chromium/trace.zip) |
| **BUG-AUTH-002** | `TC-AUTH-B1-006` | **Critical** | FAIL | Refresh Token Rotation & phát hiện tái sử dụng token bị vô hiệu hóa hoàn toàn (`HTTP 200` khi dùng lại token cũ) do giới hạn 72 bytes của `bcrypt` trên JWT | [trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/test-results/batch-001-auth-api-BATCH-0-77710-t-hiện-tái-sử-dụng-token-cũ-chromium/trace.zip) |
| **BUG-AUTH-003** | `TC-AUTH-B1-016` | **High** | FAIL | Nhập sai mật khẩu hiện tại trong modal `"Đổi mật khẩu"` gây đăng xuất cưỡng bức người dùng về `/login` (do BE trả `401` + FE `apiFetch` auto-logout + cookie cross-site `sameSite: 'lax'`) | [BUG-TC-AUTH-B1-016-forced-logout-wrong-old-pass.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-B1-016-forced-logout-wrong-old-pass.png) |
| **BUG-AUTH-004** | `TC-AUTH-B1-020` | **High** | FAIL | `POST /api/auth/login` trả `HTTP 500` (`identifier.trim is not a function`) khi nhận payload sai kiểu dữ liệu (chưa bật `ValidationPipe` toàn cục) | [trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/test-results/batch-001-auth-api-BATCH-0-b2dae--400-401-không-được-lỗi-500-chromium/trace.zip) |
| **BUG-AUTH-005** | `TC-AUTH-B1-022` | **High** | FAIL | `POST /api/auth/change-password` trả `HTTP 500` (`Illegal arguments: undefined, string`) khi gửi body rỗng `{}` | [trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/test-results/batch-001-auth-api-BATCH-0-80e7c--400-401-không-được-lỗi-500-chromium/trace.zip) |
| **BUG-AUTH-006** | `TC-AUTH-B1-033` | **Medium** | FAIL | Sai lệch trường `email` giữa `/login` (`an.nguyen@dms.vn`) và `/me` (`NVBH001`), làm mất email thật sau khi F5 reload | [trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/test-results/batch-001-auth-api-BATCH-0-785b8-oản-có-email-khác-username--chromium/trace.zip) |
| **BUG-AUTH-007** | `TC-AUTH-B1-024` | **Low** | FAIL | Trang `/login`: `<label>` không gắn `htmlFor`/`id`, `"Quên mật khẩu?"` không có hành động, checkbox `"Ghi nhớ đăng nhập"` không có tác dụng | [BUG-TC-AUTH-B1-024-login-ux-a11y.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-B1-024-login-ux-a11y.png) |

### 4.2. Lỗi phụ trợ phát hiện thêm qua bằng chứng trực quan (2 lỗi)

| Mã lỗi | Test Case liên quan | Mức độ nghiêm trọng | Trạng thái | Tóm tắt lỗi | Đường dẫn bằng chứng |
|---|---|---|---|---|---|
| **BUG-AUTH-008** | `TC-AUTH-B1-007` | **Low** | OPEN | Toast cảnh báo bị đăng xuất cưỡng bức (`FORCE_LOGOUT`) hiển thị nhầm kiểu màu xanh `"Thành công"` do `inferAlertType()` khớp từ `"đã "` | [EVIDENCE-TC-AUTH-B1-007-force-logout-toast.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/EVIDENCE-TC-AUTH-B1-007-force-logout-toast.png) |
| **BUG-AUTH-009** | `TC-AUTH-B1-029` | **Medium** | OPEN | Vai trò `DRIVER` sau khi đăng nhập vào `/` không thấy bất kỳ menu hoặc lối tắt nào dẫn tới `/logistics/delivery-trips` trên thanh TopNav & Trang chủ | [BUG-AUTH-009-driver-missing-nav-menu.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-AUTH-009-driver-missing-nav-menu.png) |

---

## 5. Đánh giá chất lượng module

### Chức năng hoạt động tốt
- **Ma trận phân quyền RBAC 5 vai trò & Cô lập dữ liệu đa NPP (`6/6 PASS`):** Tất cả 5 vai trò (`ADMIN`, `ACCOUNTANT`, `WAREHOUSE_KEEPER`, `SALES`, `DRIVER`) đều được chặn đúng màn hình `403 — Không có quyền truy cập` trên UI và `403 Forbidden` trên API Admin; truy cập ẩn danh bị đẩy về `/login` và API trả `401`. Đặc biệt kiểm tra tấn công xem chéo NPP (`KETOAN001` thuộc `NPP-TEST` truyền `?distributorId=2` của `G-10KF1292`) trả về `0` bản ghi rò rỉ.
- **Luồng đăng nhập cơ bản, chống giả mạo phiên & Single-Device Login:** Đăng nhập bằng `username`/`email`/trim khoảng trắng, tự động điều hướng `WAREHOUSE_KEEPER` sang `/warehouse`, reload `/api/auth/me`, logout thu hồi refresh token, chống giả mạo `localStorage`, và `FORCE_LOGOUT` qua Socket.IO hoạt động đúng chức năng cốt lõi.
- **Error Handling phía client (`3/3 PASS`):** Xử lý lỗi `500`, mất kết nối mạng, và `401` phiên hết hạn trên Frontend ổn định, không treo màn hình.
- **Unit Test Backend Local (`19/19 PASS`):** Suite `auth.service.spec.ts` chạy độc lập và ổn định. *(Lưu ý: Unit test pass ở ca refresh token là vì dữ liệu mock dùng chuỗi ngắn `'valid-refresh-token'` < 72 bytes, nên không phát hiện ra lỗ hổng 72 bytes trên JWT thật!)*

### Chức năng có lỗi & Vấn đề bảo mật / dữ liệu nghiêm trọng
- **2 lỗ hổng bảo mật Critical:** `GET /api/auth/me` trả thẳng `passwordHash` và `refreshTokenHash` (`BUG-AUTH-001`), và cơ chế Refresh Token Rotation hoàn toàn vô hiệu do giới hạn 72 bytes của `bcrypt` (`BUG-AUTH-002`).
- **Thiếu `ValidationPipe` toàn cục & guard đầu vào API:** Gửi sai kiểu dữ liệu tới `/api/auth/login` hoặc body rỗng tới `/api/auth/change-password` làm Backend trả `HTTP 500` kèm thông điệp lỗi nội bộ (`BUG-AUTH-004`, `BUG-AUTH-005`).
- **Xung đột xử lý `401` & cookie cross-site trên Staging:** Gõ nhầm mật khẩu cũ khi đổi mật khẩu lập tức đá văng phiên người dùng (`BUG-AUTH-003`). Ngoài ra trên Staging (`*.onrender.com`), cookie `refresh_token` dùng `sameSite: 'lax'` có rủi ro không hoạt động khi trình duyệt cần tự động refresh Access Token sau 15 phút!
- **Rủi ro dữ liệu công khai trên Staging:** Trang `/login` hiện hiển thị công khai tài khoản & mật khẩu demo `ADMIN` trong thẻ `.demo-credentials` (cần cân nhắc ẩn trước khi đưa lên Production).

### Trường hợp chưa kiểm thử trực tiếp trên Staging (do nguyên tắc an toàn dữ liệu)
- Luồng **đổi mật khẩu thành công (Positive)** bằng tài khoản thật trên Staging chưa thực thi ghi đè mật khẩu (chỉ đã xác minh qua Unit Test Local `auth.service.spec.ts` để tránh rủi ro thay đổi thông tin đăng nhập dùng chung trên Staging).
- Luồng **tài khoản bị khóa (`status = false`)** chưa khóa tài khoản thật trên Staging (đã xác minh qua Unit Test Local `auth.service.spec.ts`).

---

## 6. Kết luận

**TRẠNG THÁI MODULE: `FAILED`**

*(Dù PASS Rate đạt **81.08%**, module **KHÔNG ĐẠT** do tồn tại **2 lỗi Critical về bảo mật** (`BUG-AUTH-001`, `BUG-AUTH-002`) và **3 lỗi High** (`BUG-AUTH-003`, `BUG-AUTH-004`, `BUG-AUTH-005`) chưa được xử lý.)*

---

## 7. Đề xuất tiếp theo (Thứ tự ưu tiên khắc phục)

1. **[P0 — Khẩn cấp / Critical]** Sửa `backend/src/modules/auth/jwt.strategy.ts` để loại bỏ tuyệt đối `passwordHash` và `refreshTokenHash` khỏi payload trả về của `GET /api/auth/me` (`BUG-AUTH-001`), đồng thời sửa luôn `email: user.email || user.username` (`BUG-AUTH-006`).
2. **[P0 — Khẩn cấp / Critical]** Sửa cơ chế băm refresh token trong `backend/src/modules/auth/auth.service.ts` từ `bcrypt` sang `SHA-256` (hoặc HMAC-SHA256) và thêm `jti` ngẫu nhiên vào `refreshPayload` để Refresh Token Rotation & Reuse Detection hoạt động thực sự (`BUG-AUTH-002`).
3. **[P1 — Cao / High]** Đổi mã lỗi sai mật khẩu hiện tại trong `changePassword` từ `401` sang `400 BadRequestException`, rà soát cấu hình cookie `sameSite: 'none'; secure: true` cho cross-site Staging (`BUG-AUTH-003`), và bật `ValidationPipe` toàn cục + tạo `ChangePasswordDto` (`BUG-AUTH-004`, `BUG-AUTH-005`).
4. **[P2 — Trung bình / Thấp]** Bổ sung quyền `delivery_trips:view` cho menu TopNav & Home của `DRIVER` (`BUG-AUTH-009`), sửa Toast `FORCE_LOGOUT` sang `warning` (`BUG-AUTH-008`), và hoàn thiện Accessibility/`Quên mật khẩu?`/`Ghi nhớ đăng nhập` trên `/login` (`BUG-AUTH-007`).

