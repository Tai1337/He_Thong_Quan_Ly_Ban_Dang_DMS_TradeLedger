# BÁO CÁO KIỂM THỬ MỞ RỘNG (v2.0) — BATCH-001: AUTHENTICATION, SESSION & RBAC

## 1. Thông tin chung

- **Mã đợt kiểm thử:** `BATCH-001 (Expanded v2.0 — 6 Lớp Checklist Web & Decision Table)`
- **Tên module:** Authentication, Session & RBAC (`Login`, `DmsTopNav`, `AuthController`, `AuthService`, `JwtStrategy`, `ProtectedRoute`, `EventsGateway`)
- **Thời gian thực thi:** 2026-12-08 (sau khi deploy bản vá `3eb46dc` lên Staging)
- **Môi trường kiểm thử:**
  - Frontend Staging: `https://dms-tradeledger-frontend-staging.onrender.com`
  - Backend Staging: `https://dms-tradeledger-backend-staging.onrender.com/api`
- **Cấu trúc phân tách thư mục:**
  - **API (`api/`):** [auth-core.api.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-001/authentication/api/auth-core.api.spec.ts) (`13` TCs)
  - **E2E (`e2e/`):**
    - [auth-login.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-001/authentication/e2e/auth-login.e2e.spec.ts) (`24` TCs)
    - [auth-change-password.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-001/authentication/e2e/auth-change-password.e2e.spec.ts) (`18` TCs)
    - [auth-session-profile.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-001/authentication/e2e/auth-session-profile.e2e.spec.ts) (`14` TCs)
    - [auth-rbac.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-001/authentication/e2e/auth-rbac.e2e.spec.ts) (`6` TCs)
- **Tài liệu liên quan:**
  - Bộ 75 Test Case mở rộng: [batch-001-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/authentication/batch-001-test-cases.md)
  - Báo cáo lỗi chi tiết (gồm cả 6 lỗi mới phát hiện): [bugs-v2.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/bugs-v2.md)
  - Báo cáo đợt 1 trước đó (giữ nguyên lịch sử): [report.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/report.md) | [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/bugs.md)

---

## 2. Thống kê Test Case (`75 / 75` Đã chạy — `0` Skipped — `0` False Positives)

| Chỉ số | Tổng cộng (`API + E2E`) | Thư mục `api/` (`auth-api`) | Thư mục `e2e/` (`auth-e2e`) |
| --- | ---: | ---: | ---: |
| **Tổng số Test Case** | **75** | 13 | 62 |
| **PASS** | **69** | 13 | 56 |
| **FAIL** | **6** | 0 | 6 |
| **BLOCKED / SKIPPED** | **0** | 0 | 0 |
| **PASS Rate** | **92.00%** | **100.00%** | **90.32%** |

---

## 3. Kết quả theo Nhóm chức năng

| File Spec | Tổng | PASS | FAIL | Ghi chú |
| --- | :---: | :---: | :---: | --- |
| `api/auth-core.api.spec.ts` | 13 | **13** | 0 | **100% PASS** — xác nhận toàn bộ các bản vá `BUG-AUTH-001..006` đã chạy ổn định trên Staging! |
| `e2e/auth-login.e2e.spec.ts` | 24 | **24** | 0 | **100% PASS** — Login Decision Table, XSS, Special/255 chars, Copy/Paste, Tab/Enter, Double-Click, Remember Me, Forgot Modal, F5, Responsive đều xanh! |
| `e2e/auth-change-password.e2e.spec.ts` | 18 | **14** | 4 | Decision Table 3×3+ hoạt động tốt ở 14/18 ca; phát hiện 4 lỗi sâu mới (`BUG-AUTH-010..013`). |
| `e2e/auth-session-profile.e2e.spec.ts` | 14 | **12** | 2 | F5, Back sau Logout, Clear Cookie, Ctrl+K, Single-Device `FORCE_LOGOUT`, Error 500/Offline/401 PASS; phát hiện 2 lỗi mới ở Profile/Menu (`BUG-AUTH-014..015`). |
| `e2e/auth-rbac.e2e.spec.ts` | 6 | **6** | 0 | **100% PASS** — cả 5 vai trò + Anonymous + menu lối tắt của `DRIVER` (`BUG-AUTH-009` đã fix) đều xanh! |

---

## 4. Danh sách 6 lỗi MỚI phát hiện qua Bộ Mở Rộng v2.0

| Mã lỗi | Test Case ID | Mức độ | Loại lỗi | Tóm tắt lỗi | Bằng chứng |
| --- | --- | :---: | --- | --- | --- |
| **BUG-AUTH-010** | `TC-AUTH-E2E-026` | **Low** | Accessibility | 3 thẻ `<label>` trong Modal Đổi mật khẩu (`DmsTopNav.jsx` L891–920) thiếu `htmlFor`/`id` gắn với `<input>` | [screenshot](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-E2E-026-changepass-label-binding.png) |
| **BUG-AUTH-011** | `TC-AUTH-E2E-037` | **Medium** | Validation / Security | Modal Đổi mật khẩu chấp nhận mật khẩu mới toàn khoảng trắng (`"      "`, 6 dấu cách) lọt qua kiểm tra client và gửi lên API | [screenshot](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-E2E-037-whitespace-newpass.png) |
| **BUG-AUTH-012** | `TC-AUTH-E2E-038` | **Medium** | Business Validation | Modal Đổi mật khẩu không chặn trường hợp mật khẩu mới trùng hệt mật khẩu hiện tại (`newPassword === oldPassword`) | [screenshot](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-E2E-038-same-old-new-pass.png) |
| **BUG-AUTH-013** | `TC-AUTH-E2E-042` | **Medium** | UX / State Hygiene | Đóng Modal Đổi mật khẩu bằng nút `Hủy`/`X`/`Esc` rồi mở lại vẫn giữ nguyên mật khẩu đã nhập và thông báo lỗi cũ | [screenshot](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-E2E-042-changepass-stale-state.png) |
| **BUG-AUTH-014** | `TC-AUTH-E2E-045` | **Medium** | UI / Data Integrity | Modal `"Hồ sơ cá nhân"` của tài khoản `ADMIN` (HQ) hiển thị sai mã cứng `"INK.AD.NPP-TEST.01"` ở mục Nhà phân phối (`DmsTopNav.jsx` L847) | [screenshot](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-E2E-045-admin-profile-hardcoded-npp.png) |
| **BUG-AUTH-015** | `TC-AUTH-E2E-048` | **Low** | UI RBAC Hygiene | Menu Dropdown tài khoản của non-ADMIN (`DRIVER`) vẫn hiển thị nút `"Phân quyền (Roles)"` dẫn tới trang cấm `403` (`DmsTopNav.jsx` L676–685) | [screenshot](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-E2E-048-nonadmin-sees-roles-menu.png) |

---

## 5. Đánh giá tổng quan
- **Hiệu quả mở rộng Checklist Web + Decision Table:** Toàn bộ `9/9` lỗi cũ của đợt 1 (`BUG-AUTH-001`..`009`) đã được xác minh **PASS 100%** trực tiếp trên Staging. Việc mở rộng lên 75 TCs đã giúp phát hiện thêm **6 lỗi UI/Validation/State tinh vi** nằm trong `DmsTopNav.jsx` mà bộ test cũ (36 TCs) chưa chạm tới.

