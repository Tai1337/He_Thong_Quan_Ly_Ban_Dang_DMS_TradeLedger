# BÁO CÁO REGRESSION TESTING — BATCH-001: AUTHENTICATION, SESSION & RBAC

- **Mã đợt kiểm thử:** `BATCH-001` (Regression sau khi khắc phục toàn bộ 9 lỗi trong `bugs.md`)
- **Ngày xác minh:** 2026-12-07
- **Môi trường xác minh sau sửa:**
  - **Local Real Build Harness:** NestJS Backend đã biên dịch (`backend/dist/app.module.js`, port `3001`) + React 19 Vite Frontend đã biên dịch (`vite preview`, port `5173`) + Playwright Chromium (`v1.65.2`, `workers=1`, `retries=0`), sử dụng in-memory `PrismaService` test double (do mật khẩu `root` MySQL local trong `backend/.env` chưa khớp và bản sửa chưa đẩy lên Staging).
  - **Local Unit Test:** Jest `30.5.2` + `ts-jest` (11 suites bao gồm `auth.service.spec.ts` và `jwt.strategy.spec.ts`).
- **Tài liệu gốc trước khi sửa (được giữ nguyên không ghi đè):**
  - [report.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/report.md)
  - [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/bugs.md)

---

## 1. So sánh kết quả Trước & Sau khi sửa

| Chỉ số | Trước khi sửa (Staging — 2026-12-06) | Sau khi sửa (Regression Local Build — 2026-12-07) |
|---|---:|---:|
| **Tổng số Test Case `BATCH-001`** | 37 *(36 Playwright + 1 Jest)* | **37** *(36 Playwright + 1 Jest [22 Auth specs])* |
| **PASS** | 30 | **37** |
| **FAIL** | 7 | **0** |
| **BLOCKED / NOT RUN** | 0 | **0** |
| **PASS Rate** | 81.08% | **100.00%** |
| **Lỗi Critical / High tồn đọng** | 2 Critical, 3 High | **0 Critical, 0 High** |
| **Trạng thái Module** | `FAILED` | **`PASSED` (Local Regression — cần re-verify Staging sau khi deploy PR)** |

---

## 2. Trạng thái khắc phục 9/9 lỗi (`BUG-AUTH-001` → `BUG-AUTH-009`)

| Mã lỗi | Mức độ | Test Case xác minh | File đã sửa | Kết quả Regression |
|---|---|---|---|---|
| **BUG-AUTH-001** | **Critical** | `TC-AUTH-B1-031`, `jwt.strategy.spec.ts` | [jwt.strategy.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/jwt.strategy.ts) | **FIXED & VERIFIED (PASS)** — `GET /api/auth/me` không còn trả `passwordHash`, `refreshTokenHash` |
| **BUG-AUTH-002** | **Critical** | `TC-AUTH-B1-006`, `auth.service.spec.ts` | [auth.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/auth.service.ts) | **FIXED & VERIFIED (PASS)** — Đổi sang `HMAC-SHA256` + `timingSafeEqual` + `jti` UUID; tái sử dụng refresh token cũ bị từ chối `401` & thu hồi toàn phiên |
| **BUG-AUTH-003** | **High** | `TC-AUTH-B1-016`, `auth.service.spec.ts` | [auth.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/auth.service.ts), [auth.controller.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/auth.controller.ts), [api.js](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/services/api.js) | **FIXED & VERIFIED (PASS)** — Sai mật khẩu cũ trả `400 BadRequestException`, hiển thị lỗi trong modal và giữ nguyên phiên; cập nhật cookie `sameSite: 'none'` cho cross-site production/staging |
| **BUG-AUTH-004** | **High** | `TC-AUTH-B1-020`, `auth.service.spec.ts` | [auth.controller.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/auth.controller.ts), [login.dto.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/dto/login.dto.ts), [auth.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/auth.service.ts) | **FIXED & VERIFIED (PASS)** — Payload sai kiểu `{username:12345, password:true}` trả `400 Bad Request` (không còn `500`) |
| **BUG-AUTH-005** | **High** | `TC-AUTH-B1-022`, `auth.service.spec.ts` | [change-password.dto.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/dto/change-password.dto.ts), [auth.controller.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/auth.controller.ts), [auth.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/auth.service.ts) | **FIXED & VERIFIED (PASS)** — Payload `{}` ở `/api/auth/change-password` trả `400 Bad Request` (không còn `500`) |
| **BUG-AUTH-006** | **Medium** | `TC-AUTH-B1-033`, `jwt.strategy.spec.ts` | [jwt.strategy.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/jwt.strategy.ts) | **FIXED & VERIFIED (PASS)** — `GET /api/auth/me` giữ nguyên `email: user.email || user.username`, khớp 100% với `/api/auth/login` |
| **BUG-AUTH-007** | **Low** | `TC-AUTH-B1-024` | [Login.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Login/Login.jsx), [Login.css](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Login/Login.css) | **FIXED & VERIFIED (PASS)** — Gắn `htmlFor`/`id`, bật modal hỗ trợ `"Quên mật khẩu?"`, nối logic `"Ghi nhớ đăng nhập"` |
| **BUG-AUTH-008** | **Low** | `TC-AUTH-B1-007` | [App.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/App.jsx) | **FIXED & VERIFIED (PASS)** — Toast `FORCE_LOGOUT` hiển thị kiểu `warning` (`"Phiên đăng nhập kết thúc"`) thay vì `"Thành công"` ([ảnh bằng chứng](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/EVIDENCE-TC-AUTH-B1-007-force-logout-toast.png)) |
| **BUG-AUTH-009** | **Medium** | `TC-AUTH-B1-029` | [DmsTopNav.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/components/Layout/DmsTopNav.jsx), [Home.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Home/Home.jsx) | **FIXED & VERIFIED (PASS)** — `DRIVER` thấy đầy đủ menu & lối tắt `"Chuyến xe & Điều phối giao"` trên TopNav và Trang chủ ([ảnh bằng chứng](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-AUTH-009-driver-missing-nav-menu.png)) |

*(Phát hiện thêm & sửa ngay trong vòng Regression: cập nhật [refresh-token.dto.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/dto/refresh-token.dto.ts) sang `@IsOptional() @IsString()` để `POST /api/auth/refresh` với body `{}` vẫn đọc được `httpOnly` cookie `refresh_token` và trả `401` khi thiếu token, giúp `TC-AUTH-B1-017` PASS.)*

---

## 3. Khuyến nghị sau Regression

1. **Commit & push các bản sửa lên nhánh `test`**, sau đó mở/merge Pull Request `test -> main` để `CD Pipeline` triển khai bản vá lên **Staging**.
2. Sau khi Staging triển khai xong, chạy lại đúng bộ 36 test Playwright `BATCH-001` trỏ vào Staging (`PLAYWRIGHT_BASE_URL=https://dms-tradeledger-frontend-staging.onrender.com`) để xác nhận **36/36 PASS trên môi trường triển khai thật** trước khi duyệt `Deploy Production`.

