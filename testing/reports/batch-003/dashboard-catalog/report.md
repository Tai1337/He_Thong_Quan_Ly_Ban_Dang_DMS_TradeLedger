# BÁO CÁO KIỂM THỬ MODULE 3 & 4: DASHBOARD ĐIỀU HÀNH, THÔNG BÁO & DANH MỤC NỀN TẢNG (`BATCH-003`)

## 1. Thông tin chung

- **Mã đợt kiểm thử:** `BATCH-003`
- **Tên module:**
  - **Module 3:** Dashboard Điều hành Trang chủ (`/`), Không gian Thủ kho (`/warehouse`), Trung tâm Thông báo (`/warehouse/notifications`), Chuông thông báo & TopNav (`DmsTopNav`), `NotificationController` & `HealthController`
  - **Module 4:** Danh mục nền tảng Master Data / Catalog (`CatalogController` — `/api/catalog/*` & `/api/master/*`)
- **Thời gian kiểm thử:** 2026-12-08
- **Môi trường kiểm thử:**
  - Frontend Staging: `https://dms-tradeledger-frontend-staging.onrender.com`
  - Backend Staging: `https://dms-tradeledger-backend-staging.onrender.com/api`
- **Cấu trúc phân tách thư mục:**
  - **API (`api/` — `33` TCs / `3` file):**
    - [health-notifications.api.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-003/dashboard-catalog/api/health-notifications.api.spec.ts) (`11` TCs)
    - [catalog-master.api.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-003/dashboard-catalog/api/catalog-master.api.spec.ts) (`14` TCs)
    - [catalog-isolation.api.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-003/dashboard-catalog/api/catalog-isolation.api.spec.ts) (`8` TCs)
  - **E2E (`e2e/` — `40` TCs / `3` file):**
    - [home-dashboard.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-003/dashboard-catalog/e2e/home-dashboard.e2e.spec.ts) (`14` TCs)
    - [warehouse-dashboard.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-003/dashboard-catalog/e2e/warehouse-dashboard.e2e.spec.ts) (`12` TCs)
    - [warehouse-notifications.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-003/dashboard-catalog/e2e/warehouse-notifications.e2e.spec.ts) (`14` TCs)
- **Tài liệu & Bằng chứng liên quan:**
  - Bộ 73 Test Case (Bước 1–4): [batch-003-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/dashboard-catalog/batch-003-test-cases.md)
  - Báo cáo lỗi chi tiết (8 nhóm lỗi): [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/bugs.md)
  - Báo cáo HTML Playwright: [index.html](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/html/index.html)

---

## 2. Thống kê Test Case (`73 / 73` Đã chạy — `0` Skipped — `0` False Positives)

> *Lưu ý minh bạch:* Lần chạy trọn bộ 73 ca đạt `51 PASS / 22 FAIL`, trong đó 2 ca (`TC-B3-E2E-012` và `TC-B3-E2E-038`) do locator chọn nhầm Quick Tile & chờ `networkidle` khi mock 500; ngay sau khi chỉnh và xác minh lại, cả 2 ca đều đạt **PASS (`3.3s` & `7.2s`)**. Tổng kết chính xác (0 false positive): **53 PASS / 20 FAIL**.

| Chỉ số | Tổng cộng (`API + E2E`) | Thư mục `api/` (`b3-api`) | Thư mục `e2e/` (`b3-e2e`) |
| --- | ---: | ---: | ---: |
| **Tổng số Test Case** | **73** | 33 | 40 |
| **PASS** | **53** | 19 | 34 |
| **FAIL** | **20** | 14 | 6 |
| **BLOCKED / SKIPPED** | **0** | 0 | 0 |
| **PASS Rate** | **72.60%** | **57.58%** | **85.00%** |

---

## 3. Kết quả theo Phân hệ

| File Spec | Tổng | PASS | FAIL | Ghi chú |
| --- | :---: | :---: | :---: | --- |
| `api/health-notifications.api.spec.ts` | 11 | **9** | 2 | Health, Anonymous 401, Multi-role isolation & IDOR Notification PASS; FAIL ở `QueryNotificationDto` bị bỏ qua (`BUG-B3-003`) & `BigInt` 500 (`BUG-B3-002`). |
| `api/catalog-master.api.spec.ts` | 14 | **10** | 4 | 6 API + 6 alias `/master/*` đồng nhất, không rò rỉ hash, search XSS sạch; FAIL 4 ca `?distributorId=invalid` gây crash 500 (`BUG-B3-002`). |
| `api/catalog-isolation.api.spec.ts` | 8 | **0** | **8** | **CRITICAL:** 8/8 ca IDOR phát hiện rò rỉ dữ liệu chéo NPP trên cả 4 API Catalog! (`BUG-B3-001`) |
| `e2e/home-dashboard.e2e.spec.ts` | 14 | **13** | 1 | Đa vai trò (`ADMIN`, `ACCOUNTANT`, `SALES`, `DRIVER`), Chuông thông báo, Trợ giúp, Switcher, Back/F5, Responsive PASS; FAIL 1 ca mã NPP hardcode trên `Home.jsx` (`BUG-B3-004`). |
| `e2e/warehouse-dashboard.e2e.spec.ts` | 12 | **11** | 1 | KPIs, Navigation, Mock Tables, Click Notif, Empty/500, RBAC, Responsive PASS; FAIL 1 ca `ADMIN` chọn NPP 2 nhưng `/warehouse` vẫn gọi `distributorId=1` (`BUG-B3-005`). |
| `e2e/warehouse-notifications.e2e.spec.ts` | 14 | **10** | 4 | Search, XSS, Reset, Refresh, Mark Read, RBAC, 500, Responsive PASS; phát hiện 3 lỗi UI/UX (`BUG-B3-006`, `007`, `008`). |

---

## 4. Danh sách lỗi tổng hợp (`BUG-B3-001` → `BUG-B3-008`)

| Mã lỗi | Test Case liên quan | Mức độ | Loại lỗi | Tóm tắt lỗi | Bằng chứng |
| --- | --- | :---: | --- | --- | --- |
| **BUG-B3-001** | `TC-B3-API-026..033` (8 TCs) | **Critical** | **Security / IDOR** | Toàn bộ 4 API `CatalogController` (`warehouses`, `retailers`, `delivery-trips`, `sales-reps`) không lọc theo `currentUser.distributorId`, làm rò rỉ 100% danh sách điểm bán/SĐT/kho/chuyến xe/NVBH giữa các NPP | [trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/test-results/api-catalog-isolation.api--64935-ng-được-thấy-điểm-bán-NPP-2-b3-api/trace.zip) |
| **BUG-B3-002** | `TC-B3-API-008`, `020..023` (5 TCs) | **High** | Stability (`500`) | Crash `HTTP 500` do `BigInt()` khi truyền `distributorId=invalid` trên 4 API Catalog & `:id=abc` trên `PATCH /notifications/abc/read` | [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/bugs.md) |
| **BUG-B3-003** | `TC-B3-API-007` | **Medium** | Validation Bypass | `QueryNotificationDto` (`@Min(1)`, `@Max(100)`, `@IsBooleanString`) không có hiệu lực (`?page=0` trả `200` thay vì `400`) do chưa bật `ValidationPipe` | [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/bugs.md) |
| **BUG-B3-004** | `TC-B3-E2E-002` | **Medium** | UI / Data Integrity | Welcome Strip Trang chủ `/` của `ADMIN` (HQ) hiển thị sai mã NPP hardcode `"INK.AD.NPP-TEST.01"` (`Home.jsx` L60) | [screenshot](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/screenshots/BUG-TC-B3-E2E-002-home-hardcoded-npp.png) |
| **BUG-B3-005** | `TC-B3-E2E-024` | **Medium** | Multi-NPP Context | `WarehouseDashboard.jsx` L18 hardcode `distributorId || 1`, bỏ qua NPP đang chọn trên Header Switcher của `ADMIN` | [screenshot](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/screenshots/BUG-TC-B3-E2E-024-warehouse-hardcoded-dist1.png) |
| **BUG-B3-006** | `TC-B3-E2E-028` | **Medium** | UI State Accuracy | Trên `/warehouse/notifications`, chuyển sang tab `"Chưa đọc"` làm số đếm tab `"Tất cả thông báo"` bị tụt sai xuống bằng số chưa đọc | [screenshot](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/screenshots/BUG-TC-B3-E2E-028-all-tab-count-dropped.png) |
| **BUG-B3-007** | `TC-B3-E2E-030` | **Low** | Search UX | Ô tìm kiếm `/warehouse/notifications` không `.trim()` khoảng trắng đầu/cuối (`"  kiểm kê  "` trả rỗng) | [screenshot](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/screenshots/BUG-TC-B3-E2E-030-search-not-trimmed.png) |
| **BUG-B3-008** | `TC-B3-E2E-035`, `036` | **Low** | UX / Double-Click | Nút `"Đánh dấu tất cả đã đọc"` không `disabled` khi `unreadCount === 0` và bấm đúp gửi trùng 2 request `PATCH /read-all` | [screenshot](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/screenshots/BUG-TC-B3-E2E-036-markall-double-click.png) |

---

## 5. Đánh giá chất lượng & Đề xuất bước tiếp theo
- **Phát hiện mang tính cảnh báo cao nhất:** `BUG-B3-001` là lỗ hổng bảo mật **Critical IDOR đa NPP** cho phép nhân sự bất kỳ của NPP 1 lấy toàn bộ thông tin cửa hàng (SĐT/địa chỉ), kho bãi, chuyến xe và NVBH của NPP 2 (và ngược lại). Cần ưu tiên khắc phục ngay trước khi go-live!
- **Các điểm hoạt động tốt:** `GET /api/health`, phân tách giao diện Trang chủ theo đúng 5 vai trò, `NotificationService` cách ly `receiverId` chuẩn (không IDOR), 6 alias `/api/master/*` đồng nhất 100% `/api/catalog/*`, Responsive & RBAC route `/warehouse*` hoạt động vững chắc.
- **Đề xuất:** Bạn muốn tôi **ưu tiên sửa lỗi `BATCH-003` (đặc biệt lỗi Critical IDOR `BUG-B3-001`)** (hoặc sửa gộp luôn `BATCH-001 v2.0 + BATCH-002 + BATCH-003`), hay **tiếp tục kiểm thử sang `BATCH-004`** (Quản lý Kho WMS & Kiểm kê kho)?

