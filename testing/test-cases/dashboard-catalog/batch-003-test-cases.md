# Bộ Test Case Chi Tiết — BATCH-003: Module 3 & 4 — Dashboard Điều Hành, Thông Báo & Danh Mục Nền Tảng (Master Data / Catalog)

- **Dự án:** DMS-NPP TradeLedger
- **Phạm vi (Module 3 & Module 4 theo lộ trình hệ thống):**
  - **Module 3 — Dashboard & Điều hành Trang chủ + Thông báo:**
    - Trang chủ Điều hành (`/` — `Home.jsx`) + Thanh TopNav (`DmsTopNav.jsx`: Chuông thông báo, Trợ giúp, Chuyển ngữ cảnh NPP)
    - Không gian làm việc Thủ kho (`/warehouse` — `WarehouseDashboard.jsx`)
    - Trung tâm Thông báo (`/warehouse/notifications` — `WarehouseNotifications.jsx`)
    - Backend: `NotificationController` (`/api/notifications*`) & `HealthController` (`/api/health`)
  - **Module 4 — Danh mục nền tảng (Master Data / Catalog):**
    - Backend: `CatalogController` (`/api/catalog/*` và alias `/api/master/*` — `warehouses`, `retailers`, `delivery-trips`, `sales-reps`, `products`, `suppliers`)
- **Môi trường đối chiếu Staging:**
  - Frontend: `https://dms-tradeledger-frontend-staging.onrender.com`
  - Backend: `https://dms-tradeledger-backend-staging.onrender.com/api`
- **Cấu trúc phân tách Automation:**
  - `testing/automation/playwright/tests/batch-003/dashboard-catalog/api/` (`33` API TCs — `3` file)
  - `testing/automation/playwright/tests/batch-003/dashboard-catalog/e2e/` (`40` E2E TCs — `3` file)
- **An toàn dữ liệu Staging:** 100% endpoint đọc (`GET`) chạy trực tiếp trên Staging; mọi thao tác đánh dấu đã đọc (`PATCH /read`, `PATCH /read-all`) trên UI đều dùng `page.route()` mock hoặc ID `999999` không tồn tại.

---

## BƯỚC 1: PHÂN TÍCH MÃ NGUỒN & ĐỐI CHIẾU GIAO DIỆN / API STAGING

### 1.1. Phạm vi Unit Test trên CI/CD (Không lặp lại)
- `CatalogService` / `CatalogRepository`: **0% Unit Test trên CI/CD**.
- `NotificationService` / `NotificationController`: **0% Unit Test trên CI/CD**.
- `HealthController`: có `health.controller.spec.ts` → chỉ kiểm tra HTTP live readiness `GET /api/health` trên Staging.

### 1.2. Kết quả khảo sát thực tế Staging (Read-Only Probe)
| Endpoint | Kết quả Staging | Schema / Ghi chú |
| --- | --- | --- |
| `GET /api/health` | `200 OK` | `{"status":"ok","info":{"database":{"status":"up"}}}` |
| `GET /api/catalog/warehouses` | `200 OK` — **3 kho** (`dist 1`: 1, `dist 2`: 1) | `id,code,name,type,category` |
| `GET /api/catalog/retailers` | `200 OK` — **9 điểm bán** (`dist 1`: 5, `dist 2`: 2) | `id,code,name,address,phone` |
| `GET /api/catalog/delivery-trips` | `200 OK` — **3 chuyến xe** | `id,tripCode,status,driverName,driverPhone` |
| `GET /api/catalog/sales-reps` | `200 OK` — **5 NVBH** | `id,username,fullName,phone,email` |
| `GET /api/catalog/products` & `/master/products` | `200 OK` — **6 sản phẩm** | `id,sku,name,unit,retailUnit,imageUrl,retailImageUrl,basePrice` |
| `GET /api/catalog/suppliers` | `200 OK` — **4 NCC** | `id,code,name,address,phone` |
| `GET /api/notifications` & `/unread-count` | `200 OK` — `total=0, unread=0` (ADMIN) | `{ data, total, unreadCount, page, limit }` |

### 1.3. Rủi ro nghiệp vụ & Lỗ hổng nghi vấn phát hiện từ Mã nguồn (White-box)
1. **[CRITICAL — Lỗ hổng Bảo mật IDOR / Rò rỉ Đa NPP trên `CatalogController`]:**
   - `catalog.controller.ts` L8–29 (`warehouses`, `retailers`, `delivery-trips`, `sales-reps`) **không inject `@CurrentUser()`** và không ép buộc `currentUser.distributorId` cho tài khoản non-ADMIN.
   - Bất kỳ nhân viên NPP 1 (`KETOAN001`, `NVBH001`, `THUKHO001`, `NVGH001`) đều có thể truyền `?distributorId=2` hoặc `?distributorId=ALL` để đọc sạch danh sách cửa hàng (SĐT, địa chỉ), kho bãi, chuyến xe (SĐT tài xế) và danh sách NVBH (email, SĐT) của NPP khác (`G-10KF1292`, `NPP-DN-01`)!
2. **[HIGH — Crash `HTTP 500` do `BigInt()` chưa validate trên Catalog & Notifications]:**
   - `CatalogRepository` gọi `BigInt(distributorId!)` trên cả 4 API (`warehouses`, `retailers`, `delivery-trips`, `sales-reps`) khi truyền `distributorId=invalid` → `HTTP 500`.
   - `NotificationService.markRead()` gọi `BigInt(id)` khi truyền `:id = abc` → `HTTP 500`.
3. **[MEDIUM — Dữ liệu hardcode sai trên Trang chủ `Home.jsx` L60]:**
   - `Mã NPP: <strong>{currentUser?.distributor?.code || 'INK.AD.NPP-TEST.01'}</strong>` → tài khoản `ADMIN` (HQ, `distributor: null`) bị hiển thị sai thành `"INK.AD.NPP-TEST.01"`.
4. **[MEDIUM — `WarehouseDashboard.jsx` L18 bỏ qua Header NPP Switcher của ADMIN]:**
   - `const distributorId = user?.distributorId || 1;` — Khi `ADMIN` chọn NPP 2 (`G-10KF1292`) trên Header rồi vào `/warehouse`, trang vẫn gọi cứng `distributorId=1`!
5. **[MEDIUM — Các lỗi UI/State trên `WarehouseNotifications.jsx`]:**
   - L158: Tab `"Tất cả thông báo"` dùng `count: notifications.length` thay vì `total` → khi bấm sang tab `"Chưa đọc"`, số đếm của tab `"Tất cả"` tụt sai xuống bằng `unreadCount`!
   - L79: Ô tìm kiếm không `.trim()` khoảng trắng đầu/cuối (`"  kiểm kê  "` trả 0 kết quả).
   - L49–58 & L145: Nút `"Đánh dấu tất cả đã đọc"` không có trạng thái loading/`disabled` chống Double-Click và không tự vô hiệu hóa khi `unreadCount === 0`.

---

## BƯỚC 2: DANH SÁCH TEST CASE CHI TIẾT (73 TEST CASES AUTOMATION)

### Phân bổ tổng quan
| File Spec | Thư mục | Số TC | Phạm vi |
| --- | --- | :---: | --- |
| `health-notifications.api.spec.ts` | `api/` | **11** | Health public, Notifications CRUD/BVA/DTO/Multi-role/IDOR |
| `catalog-master.api.spec.ts` | `api/` | **14** | 6 Catalog endpoints, `/master/*` aliases, Search/XSS, `BigInt` 500, BVA |
| `catalog-isolation.api.spec.ts` | `api/` | **8** | Ma trận IDOR Đa NPP across 4 non-ADMIN roles & 2 NPP khác nhau |
| `home-dashboard.e2e.spec.ts` | `e2e/` | **14** | Trang chủ `/` theo 4 vai trò, TopNav Bell/Help/Switcher, Broken Link, F5/Back, Responsive |
| `warehouse-dashboard.e2e.spec.ts` | `e2e/` | **12** | `/warehouse` KPIs, Links, Mock Tables, Click Notif, Empty/500, ADMIN Context, RBAC, Responsive |
| `warehouse-notifications.e2e.spec.ts` | `e2e/` | **14** | `/warehouse/notifications` Tabs Count, Search Trim/XSS, Reset/Refresh, Mark Read, Double-Click, 500, RBAC |
| **Tổng cộng (`BATCH-003`)** | `api/` (33) + `e2e/` (40) | **73** | **Đầy đủ 6 lớp Checklist Web & Decision Table** |

---

### PHẦN A: KIỂM THỬ API (`api/`) — 33 Test Cases

#### A.1. Health & Notifications (`api/health-notifications.api.spec.ts` — 11 TCs)
| ID | Tên Test Case | Loại | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
| --- | --- | --- | :---: | --- | --- |
| `TC-B3-API-001` | `GET /api/health` công khai (không cần JWT) trả trạng thái hệ thống & DB khỏe | Hộp đen (Public) | P0 | Anonymous `GET /api/health` | HTTP `200`, `status === "ok"`, `info.database.status === "up"` |
| `TC-B3-API-002` | Chặn truy cập ẩn danh (`401`) trên toàn bộ API `/api/notifications*` | Phân quyền (401) | P0 | Anonymous gọi `GET /notifications`, `/unread-count`, `PATCH /read-all`, `PATCH /1/read` | 100% trả `401 Unauthorized` |
| `TC-B3-API-003` | `GET /api/notifications` trả đúng cấu trúc phân trang & `unreadCount <= total` | Hộp đen (Contract) | P0 | JWT `ADMIN` | HTTP `200`, đủ `{ data[], total, unreadCount, page, limit }`, `unreadCount <= total` |
| `TC-B3-API-004` | `GET /api/notifications/unread-count` nhất quán với `GET /api/notifications` | Hộp đen (Integrity) | P1 | So sánh 2 endpoint | `unreadCount` trả về khớp nhau chính xác |
| `TC-B3-API-005` | Lọc `GET /api/notifications?unread=true` & `?unread=false` | Hộp đen (EP) | P1 | `unread=true` / `unread=false` | `unread=true` chỉ trả bản ghi `isRead === false` |
| `TC-B3-API-006` | Phân trang biên hợp lệ `page=1&limit=1`, `limit=100`, `page=9999` | Hộp đen (BVA) | P1 | `limit=1`, `limit=100`, `page=9999` | HTTP `200`, `data.length <= limit`, trang 9999 trả `data: []` |
| `TC-B3-API-007` | Query ngoài biên `QueryNotificationDto`: `page=0`, `page=-1`, `page=abc`, `limit=0`, `limit=101`, `unread=invalid` | Hộp trắng (DTO BVA) | P1 | Các query vi phạm `@Min(1)`, `@Max(100)`, `@IsInt`, `@IsBooleanString` | Tất cả trả `400 Bad Request` (không crash `500`) |
| `TC-B3-API-008` | `PATCH /api/notifications/:id/read` với ID không tồn tại (`999999`) và ID chữ (`abc`) | Hộp trắng (Biên ID) | P0 | `:id = 999999` & `:id = abc` | `999999` trả `404`; `abc` phải trả `400` (không crash `500`) |
| `TC-B3-API-009` | Đa vai trò (`ADMIN`, `ACCOUNTANT`, `WAREHOUSE_KEEPER`, `SALES`, `DRIVER`) chỉ đọc được thông báo của chính mình | Phân quyền (Isolation) | P0 | 5 vai trò gọi `GET /notifications` | Đều `200`; mọi item trả về có `receiverId === user.id` |
| `TC-B3-API-010` | Chống IDOR trên `PATCH /api/notifications/:id/read`: tài khoản khác không thể đánh dấu đã đọc thông báo của người khác | Bảo mật (IDOR) | P0 | `ACCOUNTANT` gọi `PATCH /notifications/999998/read` | Trả `404 Not Found` (khẳng định filter `receiverId: user.id`) |
| `TC-B3-API-011` | Từ chối JWT giả mạo / sai chữ ký (`401`) trên `/api/notifications` và `/api/catalog/products` | Bảo mật (401) | P1 | `Bearer invalid.jwt.sig` | Trả `401 Unauthorized` |

#### A.2. Catalog & Master Data (`api/catalog-master.api.spec.ts` — 14 TCs)
| ID | Tên Test Case | Loại | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
| --- | --- | --- | :---: | --- | --- |
| `TC-B3-API-012` | Chặn truy cập ẩn danh (`401`) trên toàn bộ 6 endpoint `/api/catalog/*` và `/api/master/*` | Phân quyền (401) | P0 | Anonymous | 12/12 endpoint trả `401` |
| `TC-B3-API-013` | `GET /api/catalog/products` trả danh sách sản phẩm đúng schema (`basePrice` kiểu number `>= 0`, tối đa `100` dòng) | Hộp đen (Contract) | P0 | JWT `ADMIN` | HTTP `200`, `length >= 1 && <= 100`, đủ `id, sku, name, unit, basePrice` |
| `TC-B3-API-014` | `GET /api/catalog/products?search=...` với SKU thật, khoảng trắng đầu/cuối, chuỗi không tồn tại & XSS payload | Hộp đen + Hộp trắng (EP/XSS) | P1 | `search=SKU`, `"  SKU  "`, `"__none__"`, `"<script>alert(1)</script>"` | Tìm SKU & có khoảng trắng khớp; chuỗi ảo & XSS trả `200 []` |
| `TC-B3-API-015` | `GET /api/catalog/suppliers` & lọc `search` hợp lệ / không tồn tại | Hộp đen (Contract) | P1 | JWT `ADMIN` | HTTP `200`, `length >= 1`, lọc đúng theo mã/tên & `[]` khi không khớp |
| `TC-B3-API-016` | `GET /api/catalog/warehouses` (`ALL`, `distributorId=1`, `distributorId=2`) trả đúng tập kho theo NPP | Hộp đen (EP) | P0 | `ALL`, `1`, `2` | `ALL` >= `dist1 + dist2`; `dist1` & `dist2` trả tập kho riêng biệt |
| `TC-B3-API-017` | `GET /api/catalog/retailers` (`ALL`, `distributorId=1`, `distributorId=2`) & lọc `search` | Hộp đen (EP) | P0 | `ALL`, `1`, `2`, `search` | `dist1` trả 5 điểm bán, `dist2` trả 2 điểm bán khác biệt; `search` khớp mã/tên |
| `TC-B3-API-018` | `GET /api/catalog/delivery-trips` (`ALL`, `distributorId=1`, `distributorId=2`) đúng schema | Hộp đen (Contract) | P1 | `ALL`, `1`, `2` | HTTP `200`, đủ `id, tripCode, status, driverName, driverPhone` |
| `TC-B3-API-019` | `GET /api/catalog/sales-reps` (`ALL`, `1`, `2`) đúng schema & **không rò rỉ `passwordHash`/`refreshTokenHash`** | Hộp trắng (Security) | P0 | JWT `ADMIN` | HTTP `200`, đủ `id, username, fullName, email`; không có trường mật mã |
| `TC-B3-API-020` | `GET /api/catalog/warehouses?distributorId=invalid` không được crash `HTTP 500` | Hộp trắng (`BigInt`) | P1 | `distributorId=invalid` | Phải trả `400 Bad Request` (không `500`) |
| `TC-B3-API-021` | `GET /api/catalog/retailers?distributorId=invalid` không được crash `HTTP 500` | Hộp trắng (`BigInt`) | P1 | `distributorId=invalid` | Phải trả `400 Bad Request` (không `500`) |
| `TC-B3-API-022` | `GET /api/catalog/delivery-trips?distributorId=invalid` không được crash `HTTP 500` | Hộp trắng (`BigInt`) | P1 | `distributorId=invalid` | Phải trả `400 Bad Request` (không `500`) |
| `TC-B3-API-023` | `GET /api/catalog/sales-reps?distributorId=invalid` không được crash `HTTP 500` | Hộp trắng (`BigInt`) | P1 | `distributorId=invalid` | Phải trả `400 Bad Request` (không `500`) |
| `TC-B3-API-024` | Giá trị biên `distributorId=0`, `-1`, `999999` trên `/catalog/warehouses` & `/catalog/retailers` | Hộp đen (BVA) | P1 | `0`, `-1`, `999999` | Trả `200 []` hoặc `400`, không `500` |
| `TC-B3-API-025` | Đồng nhất 100% giữa 6 alias `/api/master/*` và `/api/catalog/*` | Hộp trắng (Contract) | P1 | So sánh JSON 6 cặp endpoint | Kết quả khớp nhau hoàn toàn |

#### A.3. Ma trận Chống IDOR / Cô lập Đa NPP trên Catalog (`api/catalog-isolation.api.spec.ts` — 8 TCs)
| ID | Tên Test Case | Loại | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
| --- | --- | --- | :---: | --- | --- |
| `TC-B3-API-026` | IDOR `warehouses`: `KETOAN001` (NPP 1) truyền `?distributorId=2` & `?distributorId=ALL` không được thấy kho NPP 2 | Bảo mật (IDOR) | P0 | JWT `KETOAN001` | 0 kho của NPP 2 bị rò rỉ (chỉ trả kho NPP 1 hoặc `403`) |
| `TC-B3-API-027` | IDOR `retailers`: `KETOAN001` (NPP 1) truyền `?distributorId=2` & `?distributorId=ALL` không được thấy điểm bán NPP 2 | Bảo mật (IDOR) | P0 | JWT `KETOAN001` | 0 điểm bán của NPP 2 bị rò rỉ |
| `TC-B3-API-028` | IDOR `delivery-trips`: `KETOAN001` (NPP 1) truyền `?distributorId=2` & `?distributorId=ALL` không được thấy chuyến xe NPP 2 | Bảo mật (IDOR) | P0 | JWT `KETOAN001` | 0 chuyến xe của NPP 2 bị rò rỉ |
| `TC-B3-API-029` | IDOR `sales-reps`: `KETOAN001` (NPP 1) truyền `?distributorId=2` & `?distributorId=ALL` không được thấy NVBH NPP 2 | Bảo mật (IDOR) | P0 | JWT `KETOAN001` | 0 NVBH của NPP 2 bị rò rỉ |
| `TC-B3-API-030` | IDOR `retailers`: `SALES` (`NVBH001`, NPP 1) truyền `?distributorId=2` không được thấy điểm bán NPP 2 | Bảo mật (IDOR) | P0 | JWT `NVBH001` | 0 điểm bán của NPP 2 bị rò rỉ |
| `TC-B3-API-031` | IDOR `warehouses`: `WAREHOUSE_KEEPER` (`THUKHO001`, NPP 1) truyền `?distributorId=2` không được thấy kho NPP 2 | Bảo mật (IDOR) | P0 | JWT `THUKHO001` | 0 kho của NPP 2 bị rò rỉ |
| `TC-B3-API-032` | IDOR `delivery-trips`: `DRIVER` (`NVGH001`, NPP 1) truyền `?distributorId=2` không được thấy chuyến xe NPP 2 | Bảo mật (IDOR) | P0 | JWT `NVGH001` | 0 chuyến xe của NPP 2 bị rò rỉ |
| `TC-B3-API-033` | IDOR chiều ngược: `ACCOUNTANT` NPP 2 (`kt_kf1292`) truyền `?distributorId=1` trên `retailers` không được thấy điểm bán NPP 1 | Bảo mật (IDOR) | P0 | JWT `kt_kf1292` | 0 điểm bán của NPP 1 bị rò rỉ |

---

### PHẦN B: KIỂM THỬ E2E (`e2e/`) — 40 Test Cases (6 Lớp Checklist Web)

#### B.1. Trang chủ Điều hành (`/`) & TopNav (`e2e/home-dashboard.e2e.spec.ts` — 14 TCs)
- `TC-B3-E2E-001` [Lớp 1]: Default State `/` (`ADMIN`) — Welcome Strip, ngày tiếng Việt, `"Hệ thống trực tuyến"`, 4 bước ISO/DMS, 0 `pageerror`.
- `TC-B3-E2E-002` [Lớp 1 Data Integrity]: Dòng `Mã NPP:` trên Welcome Strip của `ADMIN` (HQ) **không hiển thị mã cứng `"INK.AD.NPP-TEST.01"`** (`Home.jsx` L60).
- `TC-B3-E2E-003` [Lớp 5 Links]: `ADMIN` thấy đủ 4 Module Tiles & 6 Quick Actions; kiểm tra toàn bộ `href` không rỗng & click vào không bị `403`.
- `TC-B3-E2E-004` [Lớp 5 Role]: `ACCOUNTANT` thấy đúng `Mã NPP: NPP-TEST`, thấy SO/PO/P&L và ẩn menu `"Hệ thống"` trên TopNav.
- `TC-B3-E2E-005` [Lớp 5 Role]: `SALES` thấy tile `Bán hàng (SO)`, ẩn `Đơn mua hàng (PO)` & `Báo cáo Lãi / Lỗ`.
- `TC-B3-E2E-006` [Lớp 5 Role]: `DRIVER` thấy đúng tile `"Chuyến xe & Điều phối giao"`, ẩn SO/PO/P&L; bấm vào tile đi tới `/logistics/delivery-trips`.
- `TC-B3-E2E-007` [Lớp 4 Bell]: Mở chuông thông báo TopNav → hiện panel `"Thông báo hệ thống"`, đóng sạch bằng `Esc` và click ngoài.
- `TC-B3-E2E-008` [Lớp 4 + 5 Bell Mock]: Mock 2 thông báo chưa đọc → hiện chấm đỏ unread + nút `"Đọc hết"` → bấm `"Đọc hết"` (mock `PATCH /read-all`) → `0 mới` & ẩn nút `"Đọc hết"`.
- `TC-B3-E2E-009` [Lớp 4 Help & Shop]: Menu `"Trợ giúp"` hiện đủ 3 mục, bấm `"Tìm kiếm nhanh (Ctrl+K)"` mở modal search; link `"Web Bán Hàng"` có `href="/shop"` và `target="_blank"`.
- `TC-B3-E2E-010` [Lớp 4 Switcher + F5]: `ADMIN` chọn NPP `1` trên Header Switcher → `F5` reload vẫn giữ NPP `1` → trả về `"ALL"`.
- `TC-B3-E2E-011` [Lớp 1 Media]: Logo trên TopNav tải hợp lệ (`naturalWidth > 0`), click logo điều hướng về `/`.
- `TC-B3-E2E-012` [Lớp 4 Browser Back & F5]: Từ `/` click Quick Action → nhấn `Back` quay lại `/` mượt mà; `F5` không mất giao diện.
- `TC-B3-E2E-013` [Lớp 1 Responsive]: Desktop `1440×900` & Mobile `390×844` trên `/` không tràn ngang quá mức.
- `TC-B3-E2E-014` [Lớp 6 Resilience]: Mock `GET /api/notifications` trả `500` → `/` vẫn render ổn định không crash.

#### B.2. Không gian làm việc Thủ kho (`/warehouse`) (`e2e/warehouse-dashboard.e2e.spec.ts` — 12 TCs)
- `TC-B3-E2E-015` [Lớp 1]: Default State `/warehouse` (`THUKHO001`) — tiêu đề `"Không Gian Làm Việc Thủ Kho"`, breadcrumb, lời chào, 4 KPI, 2 bảng, khung thông báo, 0 lỗi JS.
- `TC-B3-E2E-016` [Lớp 2]: 4 chỉ số KPI là số nguyên `>= 0` khớp 100% dữ liệu API thực Staging.
- `TC-B3-E2E-017` [Lớp 5]: Click lần lượt 4 thẻ KPI điều hướng đúng `?status=REJECTED`, `?status=DRAFT`, `?status=WAITING_APPROVAL`, `/warehouse/delivery`.
- `TC-B3-E2E-018` [Lớp 5]: Nút header `"Yêu cầu xuất kho"`, `"Phiếu kiểm kê"`, `"Xem tất cả"`, `"Tất cả thông báo"` điều hướng chuẩn.
- `TC-B3-E2E-019` [Lớp 5 Mock Data]: Mock phiếu `REJECTED` + `DRAFT` + chuyến `WAITING_SHIP` + 1 thông báo chưa đọc → hiển thị đúng badge `"Bị từ chối"`, `"Cần sửa ngay"`, `"Chờ xuất kho"`, nút `"Kiểm kê"`/`"Soạn hàng"`.
- `TC-B3-E2E-020` [Lớp 5 Click Notif]: Click vào thông báo chưa đọc trên `/warehouse` → gửi `PATCH /notifications/9901/read` (mock) và điều hướng đúng `navigateTo`.
- `TC-B3-E2E-021` [Lớp 1 Empty State]: Mock rỗng `[]` → hiện đủ 3 thông báo trạng thái trống rõ ràng.
- `TC-B3-E2E-022` [Lớp 6 Error 500]: Mock `GET /inventory/counts` trả `500` → hiện `.create-modal-error`, không crash trắng.
- `TC-B3-E2E-023` [Lớp 4 F5]: Bấm `F5` trên `/warehouse` duy trì phiên Thủ kho & nạp đủ 4 KPI.
- `TC-B3-E2E-024` [Lớp 5 ADMIN Context Bug]: `ADMIN` chọn NPP `2` (`G-10KF1292`) trên Header rồi vào `/warehouse` → kiểm chứng request `/inventory/counts` dùng `distributorId=2` (bắt bug hardcode `|| 1` ở L18!).
- `TC-B3-E2E-025` [Lớp 6 RBAC]: `ACCOUNTANT`, `SALES`, `DRIVER` bị chặn `403` trên `/warehouse`; Anonymous redirect `/login`.
- `TC-B3-E2E-026` [Lớp 1 Responsive]: Desktop `1440×900` & Mobile `390×844` trên `/warehouse`.

#### B.3. Trung tâm Thông báo (`/warehouse/notifications`) (`e2e/warehouse-notifications.e2e.spec.ts` — 14 TCs)
- `TC-B3-E2E-027` [Lớp 1]: Default State `/warehouse/notifications` — tiêu đề `"Trung Tâm Thông Báo"`, badge `"Realtime"`, nút `"Đánh dấu tất cả đã đọc"`, 2 tab, ô tìm kiếm, bảng 5 cột.
- `TC-B3-E2E-028` [Lớp 2 Tab Count Bug]: Mock 3 thông báo (`2` chưa đọc, `1` đã đọc) → chuyển sang tab `"Chưa đọc"` → kiểm chứng badge tab `"Tất cả thông báo"` phải giữ nguyên `3` (không tụt xuống `2` — bắt bug L158!).
- `TC-B3-E2E-029` [Lớp 2 Search]: Tìm kiếm theo tiêu đề/nội dung (case-insensitive) lọc chính xác dòng khớp.
- `TC-B3-E2E-030` [Lớp 3 Search Whitespace Bug]: Tìm kiếm có khoảng trắng đầu/cuối (`"  kiểm kê  "`) phải khớp kết quả sau trim (bắt bug L79 thiếu `.trim()`!).
- `TC-B3-E2E-031` [Lớp 3 XSS & Empty]: Tìm `<script>alert(1)</script>` hoặc chuỗi ảo → 0 alert, hiện `"Không có thông báo nào"`.
- `TC-B3-E2E-032` [Lớp 2 Reset]: Bấm nút Reset (`title="Đặt lại bộ lọc"`) đưa về tab `Tất cả` & xóa sạch từ khóa tìm kiếm.
- `TC-B3-E2E-033` [Lớp 4 Refresh]: Bấm nút Làm mới (`title="Làm mới dữ liệu"`) gọi lại `GET /api/notifications` và hiển thị thời gian đồng bộ.
- `TC-B3-E2E-034` [Lớp 4 + 5 Mark Read & Navigate]: Click `"Mở liên kết"` thông báo chưa đọc → gọi `PATCH /read` (mock 200) và điều hướng tới `navigateTo`.
- `TC-B3-E2E-035` [Lớp 2 Disabled khi 0 unread]: Khi `unreadCount === 0`, kiểm chứng nút `"Đánh dấu tất cả đã đọc"` nên bị `disabled` tránh gọi API vô ích.
- `TC-B3-E2E-036` [Lớp 4 Double-Click Guard]: Mock `PATCH /read-all` delay `400ms`, click liên tiếp 2 lần vào `"Đánh dấu tất cả đã đọc"` → kiểm chứng chống gửi trùng 2 request (bắt bug thiếu loading/`disabled`!).
- `TC-B3-E2E-037` [Lớp 2 Null `navigateTo`]: Click item có `navigateTo: null` → đánh dấu đã đọc sạch sẽ, không lỗi router/crash.
- `TC-B3-E2E-038` [Lớp 6 Error 500]: Mock `GET /api/notifications` trả `500` → hiện thông báo lỗi, không crash trắng.
- `TC-B3-E2E-039` [Lớp 6 RBAC]: `SALES`, `ACCOUNTANT`, `DRIVER` bị chặn `403` trên `/warehouse/notifications`; Anonymous về `/login`.
- `TC-B3-E2E-040` [Lớp 1 Responsive & F5]: `F5` reload ổn định; Desktop `1440×900` & Mobile `390×844` không tràn ngang nghiêm trọng.

---

## BƯỚC 3 & BƯỚC 4: ĐÁNH GIÁ ĐỘ CHI TIẾT, ĐỘ BAO PHỦ & CỔNG QUYẾT ĐỊNH

| Tiêu chí đánh giá | Trạng thái | Ghi chú kiểm chứng |
| --- | :---: | --- |
| Phủ đủ chức năng Module 3 (Dashboard `/`, `/warehouse`, Notifications, Health) & Module 4 (Catalog/Master Data) | **Đạt** | 33 API TCs + 40 E2E TCs = **73 TCs**, tách biệt hoàn toàn `api/` và `e2e/`. |
| Phủ đủ Hộp trắng, BVA, Null/Type, IDOR đa NPP & không lặp CI Unit Test | **Đạt** | Có 8 ca chuyên biệt kiểm chứng lỗ hổng IDOR đa NPP trên `CatalogController`, 4 ca `BigInt` crash, 1 ca DTO BVA `QueryNotificationDto`, 4 lỗi UI/State trên `Home`/`WarehouseDashboard`/`WarehouseNotifications`. |
| Phủ đủ 6 lớp Checklist Web (Anh Tester) | **Đạt** | Default State, Data Integrity, Search Trim/XSS, Bell/Help/Switcher, Double-Click, Empty/500, F5/Back, RBAC, Responsive. |
| An toàn tuyệt đối cho Staging | **Đạt** | Không ghi/sửa bất kỳ thông báo thật nào trên Staging (dùng mock `page.route()` hoặc ID `999999`). |

- **Kết luận Bước 4:** **ĐẠT** → Chuyển thẳng sang **Bước 5** (Viết 6 file Playwright tách `api/` & `e2e/` và chạy kiểm thử Staging).


---

## BƯỚC 5: KẾT QUẢ THỰC THI PLAYWRIGHT TRÊN STAGING (2026-12-08)

- **Tổng kết:** **53 PASS / 20 FAIL / 0 SKIPPED** trên tổng **73 Test Cases** (**PASS Rate: 72.60%**).
  - Thư mục `api/` (`33` TCs): **19 PASS / 14 FAIL** (`57.58%`) — 8 ca IDOR (`BUG-B3-001`), 5 ca `BigInt` 500 (`BUG-B3-002`), 1 ca DTO bypass (`BUG-B3-003`).
  - Thư mục `e2e/` (`40` TCs): **34 PASS / 6 FAIL** (`85.00%`) — 6 ca lỗi UI thực tế (`BUG-B3-004`..`008`).
- **Báo cáo chi tiết:** [report.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/report.md) | [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/bugs.md)
