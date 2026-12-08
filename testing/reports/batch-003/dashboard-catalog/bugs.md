# BUG REPORT — BATCH-003: MODULE 3 & 4 — DASHBOARD ĐIỀU HÀNH, THÔNG BÁO & DANH MỤC NỀN TẢNG (MASTER DATA / CATALOG)

- **Đợt kiểm thử:** `BATCH-003`
- **Module:** Dashboard Điều hành (`Home`, `WarehouseDashboard`, `WarehouseNotifications`, `NotificationController`, `HealthController`) & Danh mục nền tảng (`CatalogController` — `/api/catalog/*`, `/api/master/*`)
- **Môi trường phát hiện:** Staging (`https://dms-tradeledger-frontend-staging.onrender.com` / `https://dms-tradeledger-backend-staging.onrender.com/api`)
- **Ngày ghi nhận:** 2026-12-08
- **Lưu ý bảo mật:** Toàn bộ mật khẩu, JWT token, cookie đã được lược bỏ khỏi báo cáo.

---

## BUG-B3-001

- **Mã lỗi:** `BUG-B3-001`
- **Test Case ID:** `TC-B3-API-026`, `027`, `028`, `029`, `030`, `031`, `032`, `033`
- **Tên module:** Danh mục nền tảng (`CatalogController` / `CatalogRepository`)
- **Tên chức năng:** Cách ly dữ liệu Đa NPP trên `warehouses`, `retailers`, `delivery-trips`, `sales-reps` (`/api/catalog/*` & `/api/master/*`)
- **Mức độ nghiêm trọng:** **Critical**
- **Trạng thái:** FAIL
- **Loại lỗi:** Security — IDOR / Cross-Tenant Data Leak

### 1. Tên lỗi
Lỗ hổng bảo mật IDOR nghiêm trọng trên toàn bộ 4 API Danh mục phân theo NPP (`warehouses`, `retailers`, `delivery-trips`, `sales-reps`): nhân viên NPP này có thể đọc toàn bộ dữ liệu khách hàng (SĐT, địa chỉ), kho hàng, chuyến xe và nhân sự NVBH (email, SĐT) của NPP khác.

### 2. Mô tả chi tiết
Cả 4 endpoint `GET /api/catalog/warehouses`, `/retailers`, `/delivery-trips`, `/sales-reps` (và alias `/api/master/*`) chỉ đọc trực tiếp `@Query('distributorId')` từ phía client mà **không đọc `@CurrentUser()` để cưỡng chế phạm vi NPP** đối với tài khoản non-ADMIN. Mọi nhân viên thuộc `NPP-TEST` (`KETOAN001`, `NVBH001`, `THUKHO001`, `NVGH001`) đều có thể truyền `?distributorId=2` hoặc `?distributorId=ALL` để lấy toàn bộ dữ liệu kinh doanh nhạy cảm của `G-10KF1292` (và ngược lại, `kt_kf1292` NPP 2 đọc được trọn bộ 5 điểm bán của NPP 1).

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Đăng nhập bằng bất kỳ tài khoản non-ADMIN nào (`ACCOUNTANT`, `SALES`, `WAREHOUSE_KEEPER`, `DRIVER`).
- **Dữ liệu sử dụng:** Query `?distributorId=2` hoặc `?distributorId=ALL` (từ NPP 1) và `?distributorId=1` (từ NPP 2).
- **Vai trò tài khoản:** Ảnh hưởng **100% tài khoản non-ADMIN** trên toàn hệ thống.
- **Bước xuất hiện lỗi:** Gửi request GET với `distributorId` của NPP khác.

### 4. Các bước tái hiện lỗi
1. Đăng nhập `KETOAN001` (thuộc NPP `1` — `NPP-TEST`) lấy JWT.
2. Gửi `GET /api/catalog/retailers?distributorId=2`.
3. Gửi `GET /api/catalog/warehouses?distributorId=2`.
4. Gửi `GET /api/catalog/delivery-trips?distributorId=2` và `GET /api/catalog/sales-reps?distributorId=2`.

### 5. Kết quả mong đợi
Với tài khoản non-ADMIN, Backend **bắt buộc ghi đè** `distributorId = currentUser.distributorId` (không tin query client), hoặc từ chối `403 Forbidden` — tuyệt đối trả về `0` bản ghi của NPP khác.

### 6. Kết quả thực tế
Tất cả 8/8 ca kiểm thử IDOR đều bị rò rỉ dữ liệu thực tế trên Staging:
- `KETOAN001` (NPP 1) đọc được `1` kho, `2` điểm bán (kèm SĐT/địa chỉ), `1` chuyến xe, `1` NVBH (kèm email/SĐT) của NPP 2.
- `NVBH001` (NPP 1) đọc được `2` điểm bán NPP 2; `THUKHO001` đọc được `1` kho NPP 2; `NVGH001` gọi `ALL` đọc được cả `3` chuyến xe thay vì `2` chuyến của NPP 1.
- `kt_kf1292` (NPP 2) đọc được toàn bộ `5` điểm bán của NPP 1.

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`CatalogController`).
- **Bằng chứng mã nguồn:** [catalog.controller.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/catalog/catalog.controller.ts#L8-L29) không dùng `@CurrentUser()` và truyền thẳng `@Query('distributorId')` xuống `CatalogService` → `CatalogRepository`.

### 8. Hướng giải quyết đề xuất
Inject `@CurrentUser() user` vào cả 4 handler trong `CatalogController` và chuẩn hóa `const effectiveDistributorId = user?.roleCode === 'ADMIN' ? distributorId : String(user.distributorId);` trước khi gọi `CatalogService` (đồng bộ với `DistributorService` và `SalesOrderService`).

### 9. Bằng chứng lỗi
- **Playwright Error:** 8/8 ca `TC-B3-API-026` → `TC-B3-API-033` FAIL với bằng chứng số bản ghi rò rỉ cụ thể.
- **Trace:** [TC-B3-API-027 trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/test-results/api-catalog-isolation.api--64935-ng-được-thấy-điểm-bán-NPP-2-b3-api/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-B3-002

- **Mã lỗi:** `BUG-B3-002`
- **Test Case ID:** `TC-B3-API-020`, `021`, `022`, `023`, `008`
- **Tên module:** Danh mục nền tảng (`CatalogRepository`) & Thông báo (`NotificationService`)
- **Tên chức năng:** Parse tham số `distributorId` & `:id` sang `BigInt`
- **Mức độ nghiêm trọng:** **High**
- **Trạng thái:** FAIL
- **Loại lỗi:** Stability / Input Validation (Unhandled HTTP 500)

### 1. Tên lỗi
5 API (`GET /catalog/warehouses`, `/retailers`, `/delivery-trips`, `/sales-reps` với `?distributorId=invalid` và `PATCH /notifications/abc/read`) bị crash `HTTP 500` do `BigInt()` không validate định dạng số.

### 2. Mô tả chi tiết
Khi client truyền chuỗi không phải số (`invalid`, `abc`) vào `distributorId` hoặc `:id`, hàm `BigInt(...)` ném `SyntaxError` không được xử lý, trả về `HTTP 500 Internal Server Error` thay vì `400 Bad Request`.

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Đã đăng nhập lấy JWT.
- **Dữ liệu sử dụng:** `distributorId=invalid`, `:id=abc`.
- **Vai trò tài khoản:** Mọi vai trò.
- **Bước xuất hiện lỗi:** Gửi request với ID không phải số.

### 4. Các bước tái hiện lỗi
1. Gọi `GET /api/catalog/warehouses?distributorId=invalid` (tương tự với `retailers`, `delivery-trips`, `sales-reps`).
2. Gọi `PATCH /api/notifications/abc/read`.

### 5. Kết quả mong đợi
Trả về `HTTP 400 Bad Request`.

### 6. Kết quả thực tế
Cả 5 endpoint đều trả về `HTTP 500 Internal Server Error`.

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`CatalogRepository`, `NotificationService`).
- **Bằng chứng mã nguồn:** [catalog.repository.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/catalog/catalog.repository.ts#L16-L70) và [notification.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/notification/notification.service.ts#L155) gọi thẳng `BigInt(...)` không kiểm tra regex `/^\d+$/`.

### 8. Hướng giải quyết đề xuất
Dùng helper/pipe `ParseBigIntPipe` kiểm tra `/^\d+$/` và ném `BadRequestException` khi không hợp lệ.

### 9. Bằng chứng lỗi
- **Playwright Error:** `Expected: 400`, `Received: 500` trên cả 5 ca `TC-B3-API-008`, `020`, `021`, `022`, `023`.

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-B3-003

- **Mã lỗi:** `BUG-B3-003`
- **Test Case ID:** `TC-B3-API-007`
- **Tên module:** Thông báo (`NotificationController` / `QueryNotificationDto`)
- **Tên chức năng:** Validate query phân trang & lọc `GET /api/notifications`
- **Mức độ nghiêm trọng:** **Medium**
- **Trạng thái:** FAIL
- **Loại lỗi:** Validation Bypass (DTO decorators không có hiệu lực)

### 1. Tên lỗi
`QueryNotificationDto` khai báo đầy đủ `@Min(1)`, `@Max(100)`, `@IsInt()`, `@IsBooleanString()` nhưng bị bỏ qua hoàn toàn — `GET /api/notifications?page=0` vẫn trả `HTTP 200` thay vì `400`.

### 2. Mô tả chi tiết
Mặc dù `QueryNotificationDto` đã gắn decorator `class-validator`, `ValidationPipe` chưa được bật toàn cục (hoặc trên `NotificationController`), khiến các query sai định dạng / ngoài biên (`page=0`, `page=-1`, `page=abc`, `limit=0`, `limit=101`, `unread=invalid`) lọt qua hoàn toàn.

### 3. Điều kiện xuất hiện lỗi
- **Dữ liệu sử dụng:** `GET /api/notifications?page=0`.

### 4. Các bước tái hiện lỗi
1. Đăng nhập lấy JWT.
2. Gọi `GET /api/notifications?page=0` (hoặc `limit=101`, `unread=invalid`).

### 5. Kết quả mong đợi
HTTP `400 Bad Request` theo ràng buộc của `QueryNotificationDto`.

### 6. Kết quả thực tế
HTTP `200 OK`.

### 7. Nguyên nhân thất bại
- **Bằng chứng mã nguồn:** [query-notification.dto.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/notification/dto/query-notification.dto.ts#L1-L21) có decorator nhưng `ValidationPipe` chưa được áp dụng cho endpoint.

### 8. Hướng giải quyết đề xuất
Gắn `@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))` hoặc bật `app.useGlobalPipes(new ValidationPipe({ transform: true }))` trong `main.ts`.

### 9. Bằng chứng lỗi
- **Playwright Error:** `Query "page=0" vi phạm QueryNotificationDto phải trả 400 (thực tế: 200)`.

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-B3-004

- **Mã lỗi:** `BUG-B3-004` | **Test Case ID:** `TC-B3-E2E-002` | **Mức độ:** **Medium** | **Loại:** UI / Data Integrity
- **1. Tên lỗi:** Welcome Strip trên Trang chủ (`/`) của tài khoản `ADMIN` (HQ) hiển thị sai mã NPP cứng `"INK.AD.NPP-TEST.01"`.
- **2. Mô tả chi tiết:** `ADMIN` trực thuộc Công ty chủ quản (không thuộc NPP cố định), nhưng dòng `Mã NPP:` ở phần chào mừng trang chủ lại hiển thị chuỗi hardcode `"INK.AD.NPP-TEST.01"`.
- **3. Điều kiện:** Đăng nhập `ADMIN` và mở `/`.
- **4. Tái hiện:** Đăng nhập `admin@example.com` → quan sát thanh Welcome Strip đầu trang `/`.
- **5. Mong đợi:** Hiển thị `"HQ (Công ty chủ quản)"` hoặc `"Toàn hệ thống"`.
- **6. Thực tế:** Hiển thị `"Mã NPP: INK.AD.NPP-TEST.01"`.
- **7. Nguyên nhân:** [Home.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Home/Home.jsx#L60) hardcode fallback `|| 'INK.AD.NPP-TEST.01'`.
- **8. Hướng sửa:** Dùng `currentUser?.distributor?.code || (currentUser?.roleCode === 'ADMIN' ? 'HQ (Toàn hệ thống)' : 'N/A')`.
- **9. Bằng chứng:** [BUG-TC-B3-E2E-002-home-hardcoded-npp.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/screenshots/BUG-TC-B3-E2E-002-home-hardcoded-npp.png)
- **10. Tái hiện:** 100%.

---

## BUG-B3-005

- **Mã lỗi:** `BUG-B3-005` | **Test Case ID:** `TC-B3-E2E-024` | **Mức độ:** **Medium** | **Loại:** Functional / Multi-NPP Context Bug
- **1. Tên lỗi:** Trang `/warehouse` bỏ qua ngữ cảnh NPP đang chọn trên Header của `ADMIN` và hardcode gọi API với `distributorId=1`.
- **2. Mô tả chi tiết:** Dù `ADMIN` đã chọn NPP `2` (`G-10KF1292`) trên Header Context Switcher trước khi vào `/warehouse`, trang `WarehouseDashboard` vẫn gọi `GET /api/inventory/counts?distributorId=1&limit=50` và hiển thị dữ liệu của NPP 1.
- **3. Điều kiện:** Đăng nhập `ADMIN`, chọn NPP 2 trên Header, điều hướng sang `/warehouse`.
- **4. Tái hiện:** Mở `/` → chọn `G-10KF1292` (ID 2) trên Header → vào `/warehouse` → kiểm tra Network tab.
- **5. Mong đợi:** Gọi API với `distributorId=2` (hoặc phản ứng theo sự kiện `dms:distributor-changed`).
- **6. Thực tế:** Luôn gọi `distributorId=1`.
- **7. Nguyên nhân:** [WarehouseDashboard.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Warehouse/WarehouseDashboard.jsx#L18) viết `const distributorId = user?.distributorId || 1;` thay vì dùng `useActiveDistributor` / `getAdminSelectedDistributorId()`.
- **8. Hướng sửa:** Đọc ngữ cảnh NPP hiện hành cho `ADMIN` và lắng nghe sự kiện `dms:distributor-changed`.
- **9. Bằng chứng:** [BUG-TC-B3-E2E-024-warehouse-hardcoded-dist1.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/screenshots/BUG-TC-B3-E2E-024-warehouse-hardcoded-dist1.png)
- **10. Tái hiện:** 100%.

---

## BUG-B3-006

- **Mã lỗi:** `BUG-B3-006` | **Test Case ID:** `TC-B3-E2E-028` | **Mức độ:** **Medium** | **Loại:** UI State / Data Accuracy
- **1. Tên lỗi:** Trên `/warehouse/notifications`, khi chuyển sang tab `"Chưa đọc"`, bộ đếm của tab `"Tất cả thông báo"` bị tụt sai xuống bằng số lượng chưa đọc.
- **2. Mô tả chi tiết:** Với 3 thông báo (2 chưa đọc, 1 đã đọc), ban đầu tab `"Tất cả thông báo"` hiện `3`. Khi bấm sang tab `"Chưa đọc"`, API chỉ trả 2 mục chưa đọc vào mảng `notifications`, khiến badge tab `"Tất cả"` tụt sai từ `3` xuống `2`.
- **3. Điều kiện:** Đang ở `/warehouse/notifications` có cả thông báo đã đọc và chưa đọc.
- **4. Tái hiện:** Mở `/warehouse/notifications` → bấm tab `"Chưa đọc"` → quan sát số trên tab `"Tất cả thông báo"`.
- **5. Mong đợi:** Badge tab `"Tất cả thông báo"` luôn giữ nguyên `3` (theo `totalCount`).
- **6. Thực tế:** Tụt xuống `2`.
- **7. Nguyên nhân:** [WarehouseNotifications.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Warehouse/WarehouseNotifications.jsx#L158) dùng `count: notifications.length` thay vì lưu state `totalAllCount`.
- **8. Hướng sửa:** Lưu `totalCount` riêng (cập nhật khi `activeTab === 'all'` hoặc từ API) thay vì `notifications.length`.
- **9. Bằng chứng:** [BUG-TC-B3-E2E-028-all-tab-count-dropped.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/screenshots/BUG-TC-B3-E2E-028-all-tab-count-dropped.png)
- **10. Tái hiện:** 100%.

---

## BUG-B3-007

- **Mã lỗi:** `BUG-B3-007` | **Test Case ID:** `TC-B3-E2E-030` | **Mức độ:** **Low** | **Loại:** Functional / Search UX
- **1. Tên lỗi:** Ô tìm kiếm trên `/warehouse/notifications` không cắt khoảng trắng đầu/cuối (`trim`), khiến tìm `"  kiểm kê  "` trả về rỗng.
- **2. Mô tả chi tiết:** Người dùng copy/paste từ khóa có khoảng trắng thừa vào ô tìm kiếm sẽ nhận thông báo `"Không có thông báo nào"` dù thông báo chứa đúng từ khóa đó đang tồn tại.
- **3. Điều kiện:** Đang ở `/warehouse/notifications` có thông báo chứa từ `"kiểm kê"`.
- **4. Tái hiện:** Nhập `"  kiểm kê  "` vào ô tìm kiếm.
- **5. Mong đợi:** Trả về các thông báo khớp `"kiểm kê"`.
- **6. Thực tế:** Trả về `"Không có thông báo nào"`.
- **7. Nguyên nhân:** [WarehouseNotifications.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Warehouse/WarehouseNotifications.jsx#L79) dùng `const q = search.toLowerCase()` thay vì `search.trim().toLowerCase()`.
- **8. Hướng sửa:** Đổi thành `const q = search.trim().toLowerCase()`.
- **9. Bằng chứng:** [BUG-TC-B3-E2E-030-search-not-trimmed.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/screenshots/BUG-TC-B3-E2E-030-search-not-trimmed.png)
- **10. Tái hiện:** 100%.

---

## BUG-B3-008

- **Mã lỗi:** `BUG-B3-008` | **Test Case ID:** `TC-B3-E2E-035`, `TC-B3-E2E-036` | **Mức độ:** **Low** | **Loại:** UX / Double-Click Guard
- **1. Tên lỗi:** Nút `"Đánh dấu tất cả đã đọc"` trên `/warehouse/notifications` không tự `disabled` khi `unreadCount === 0` và thiếu trạng thái loading chống Double-Click (bấm đúp gửi 2 request `PATCH /read-all`).
- **2. Mô tả chi tiết:** Khi không còn thông báo chưa đọc nút vẫn sáng cho phép bấm gọi API vô ích; khi đang gọi API nút không bị khóa nên double-click gửi trùng 2 request.
- **3. Điều kiện:** Đang ở `/warehouse/notifications`.
- **4. Tái hiện:** (a) Tải danh sách có `unreadCount = 0` → nút vẫn enabled. (b) Click đúp nhanh vào nút khi mạng chậm → 2 request `PATCH /read-all`.
- **5. Mong đợi:** `disabled={markingAll || unreadCount === 0}`.
- **6. Thực tế:** Luôn enabled, double-click gửi 2 request.
- **7. Nguyên nhân:** [WarehouseNotifications.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Warehouse/WarehouseNotifications.jsx#L49-L58) và L145–152 thiếu state `markingAll` và prop `disabled`.
- **8. Hướng sửa:** Thêm `const [markingAll, setMarkingAll] = useState(false)` và gắn `disabled={markingAll || unreadCount === 0}` cho nút.
- **9. Bằng chứng:** [BUG-TC-B3-E2E-035-markall-not-disabled-zero.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/screenshots/BUG-TC-B3-E2E-035-markall-not-disabled-zero.png) | [BUG-TC-B3-E2E-036-markall-double-click.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-003/dashboard-catalog/screenshots/BUG-TC-B3-E2E-036-markall-double-click.png)
- **10. Tái hiện:** 100%.

