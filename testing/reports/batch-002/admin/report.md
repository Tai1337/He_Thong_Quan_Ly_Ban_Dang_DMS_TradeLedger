# BÁO CÁO KIỂM THỬ MỞ RỘNG (v2.0) — BATCH-002: MODULE 2 — QUẢN TRỊ HỆ THỐNG & ĐA NPP

## 1. Thông tin chung

- **Mã đợt kiểm thử:** `BATCH-002 (Expanded v2.0 — 6 Lớp Checklist Web & Decision Table)`
- **Tên module:** Quản trị Hệ thống & Đa NPP (Users, Roles & Permissions, Distributors, Web Shop Admin)
- **Thời gian kiểm thử:** 2026-12-08
- **Môi trường kiểm thử:**
  - Frontend Staging: `https://dms-tradeledger-frontend-staging.onrender.com`
  - Backend Staging: `https://dms-tradeledger-backend-staging.onrender.com/api`
- **Cấu trúc phân tách thư mục:**
  - **API (`api/` — `36` TCs / `4` file):** `admin-users-roles.api.spec.ts` (12), `admin-distributors.api.spec.ts` (7), `admin-shop.api.spec.ts` (11), `admin-rbac.api.spec.ts` (6)
  - **E2E (`e2e/` — `72` TCs / `5` file):** `admin-users.e2e.spec.ts` (20), `admin-roles-permissions.e2e.spec.ts` (11), `admin-distributors.e2e.spec.ts` (15), `admin-customer-approvals.e2e.spec.ts` (19), `admin-rbac.e2e.spec.ts` (7)
- **Tài liệu & Bằng chứng liên quan:**
  - Bộ 108 Test Case mở rộng: [batch-002-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/admin/batch-002-test-cases.md)
  - Báo cáo lỗi chi tiết (15 lỗi): [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/bugs.md)
  - Báo cáo HTML Playwright: [index.html](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/html/index.html)

---

## 2. Thống kê Test Case (`108 / 108` Đã chạy — `0` Skipped — `0` False Positives)

> *Lưu ý minh bạch:* Lần chạy trọn bộ 108 test case đạt `83 PASS / 25 FAIL`, trong đó `TC-ADM-E2E-065` gặp lỗi locator lọc text nút khi text chuyển sang `"Đang lưu..."`; ngay sau khi đổi sang `.wb-btn-approve` và chạy xác minh lại, `TC-ADM-E2E-065` đạt **PASS (`1.8s`)**. Tổng kết chốt (0 false positive): **84 PASS / 24 FAIL**.

| Chỉ số | Tổng cộng (`API + E2E`) | Thư mục `api/` (`admin-api`) | Thư mục `e2e/` (`admin-e2e`) |
| --- | ---: | ---: | ---: |
| **Tổng số Test Case** | **108** | 36 | 72 |
| **PASS** | **84** | 19 | 65 |
| **FAIL** | **24** | 17 | 7 |
| **BLOCKED / SKIPPED** | **0** | 0 | 0 |
| **PASS Rate** | **77.78%** | **52.78%** | **90.28%** |

---

## 3. Kết quả chi tiết theo Phân hệ

| Phân hệ | API (Pass/Tổng) | E2E (Pass/Tổng) | Tổng Pass/Tổng | Điểm nổi bật & Lỗi chính |
| --- | :---: | :---: | :---: | --- |
| 2.1 Quản lý Người dùng (`/admin/users`) | 3 / 8 | 15 / 20 | **18 / 28** | Phát hiện thêm thiếu Confirm Dialog khóa user (`BUG-ADM-014`) & phím `Esc` (`BUG-ADM-013`), bên cạnh tìm SĐT, thiếu `HQ`, thiếu `minLength`, typo `VNBH`, `401` thay `404` & `BigInt` `500`. |
| 2.2 Ma trận Phân quyền (`/admin/roles-permissions`) | 2 / 4 | 10 / 11 | **12 / 15** | Toàn bộ logic Ma trận, Label Click, Double-Click, F5, State Isolation xanh; chỉ còn typo `VNBH` trên UI (`BUG-ADM-011`) & lỗi API `401`/`500`. |
| 2.3 Quản lý NPP (`/admin/distributors`) | 5 / 7 | 14 / 15 | **19 / 22** | Cách ly Đa NPP, Multi-NPP Context Switch, Modal Decision Table, Double-Click đều PASS; phát hiện mới thiếu Confirm Dialog khi ngưng hoạt động NPP (`BUG-ADM-015`). |
| 2.4 Quản trị Web Shop (`/admin/customer-approvals`) | 3 / 11 | **19 / 19** | **22 / 30** | **100% E2E PASS** (Approve/Reject Decision Table, Label Click, Double-Click, Confirm/Cancel xóa Banner, Upload, Deep-link, Media & Bank); API còn lỗ hổng GPS `null/""`, Enum `500`, Date `500`, `BigInt` `500`. |
| 2.5 Phân quyền RBAC, TopNav & Responsive | **6 / 6** | **7 / 7** | **13 / 13** | **100% PASS** trên 5 vai trò + ẩn danh + JWT giả mạo + TopNav + Responsive Desktop/Mobile! |
| **Tổng cộng** | **19 / 36** | **65 / 72** | **84 / 108** | **100% ca FAIL là lỗi thật của sản phẩm.** |

---

## 4. Danh sách lỗi tổng hợp (`BUG-ADM-001` → `BUG-ADM-015`)

| Mã lỗi | Mức độ | Phân hệ | Tóm tắt lỗi | Trạng thái |
| --- | :---: | --- | --- | :---: |
| **BUG-ADM-001** | **Critical** | Auth API | `PATCH /users/:id/toggle-status` & `GET/PUT /roles/:id/permissions` trả `401` thay vì `404` khi ID không tồn tại | FAIL |
| **BUG-ADM-002** | **High** | Shop Admin API | `PATCH /approve` cho `latitude/longitude` là `null`/`""` lọt qua guard GPS (`Number(null)===0`) | FAIL |
| **BUG-ADM-003** | **High** | Auth API | Crash `500` do `BigInt()` khi ID/query `distributorId` không phải số (`abc`/`invalid`) | FAIL |
| **BUG-ADM-004** | **High** | Dist & Shop API | Crash `500` do `BigInt()` khi `:id` / `distributorId` là chữ (`abc`) | FAIL |
| **BUG-ADM-005** | **High** | All Admin API | Crash `500` (`.trim is not a function`) khi JSON body sai kiểu (`number`/`boolean`) | FAIL |
| **BUG-ADM-006** | **High** | Shop Admin API | `GET /registrations` crash `500` khi `status`/`accountType` ngoài Enum Prisma | FAIL |
| **BUG-ADM-014** | **High** | Users UI *(Mới v2.0)* | Bấm `"Khóa tài khoản"` gọi API ngay lập tức, **thiếu Hộp thoại Xác nhận (Confirm Dialog)** | FAIL |
| **BUG-ADM-015** | **High** | Distributors UI *(Mới v2.0)* | Bấm `"Ngưng hoạt động NPP"` gọi API ngay lập tức, **thiếu Hộp thoại Xác nhận (Confirm Dialog)** | FAIL |
| **BUG-ADM-007** | **Medium** | Shop Admin API | `POST /banners` crash `500` khi `startDate="not-a-date"` (`Invalid Date`) | FAIL |
| **BUG-ADM-008** | **Medium** | Users API & UI | Tìm user theo SĐT luôn trả rỗng dù placeholder UI cam kết tìm theo SĐT | FAIL |
| **BUG-ADM-009** | **Medium** | Users UI & API | Ô mật khẩu ghi `"Tối thiểu 6 ký tự"` nhưng cả FE (`minLength`) lẫn BE (`createUser`) không kiểm tra độ dài | FAIL |
| **BUG-ADM-010** | **Low** | Users UI | Dropdown lọc đơn vị thiếu lựa chọn `"HQ"` dù Backend đã hỗ trợ `?distributorId=HQ` | FAIL |
| **BUG-ADM-011** | **Low** | Users & Roles UI | Tên vai trò `SALES` sai chính tả `"VNBH"` thay vì `"NVBH"` | FAIL |
| **BUG-ADM-013** | **Low** | Users UI *(Mới v2.0)* | Nhấn phím `Esc` không đóng được Modal Tạo/Sửa Người dùng | FAIL |
| **BUG-ADM-012** | **Low** | Shop Admin UI | Nút ẩn/hiện banner (`CustomerApprovals.jsx` L1141) gọi `await` thiếu `try/catch` | OPEN |

---

## 5. Kết luận & Đề xuất bước tiếp theo
- Việc mở rộng theo 6 lớp Checklist Web & Decision Table đã nâng độ phủ `BATCH-002` từ `58` lên **`108` Test Cases** (tăng gần gấp đôi số ca E2E từ `22` → `72`) và phát hiện thêm **2 lỗi High về an toàn thao tác phá hủy (thiếu Confirm Dialog khóa User / ngưng hoạt động NPP)** cùng lỗi phím `Esc` và chính tả Combobox.
- **Đề xuất:** Bạn muốn tôi **tiến hành sửa toàn bộ các lỗi còn lại của `BATCH-001 (v2.0)` (6 lỗi UI) và `BATCH-002` (15 lỗi API/UI)** rồi chạy regression verify, hay **chuyển sang kiểm thử `BATCH-003`** theo đúng chuẩn 5 bước + 6 lớp Checklist Web này?
