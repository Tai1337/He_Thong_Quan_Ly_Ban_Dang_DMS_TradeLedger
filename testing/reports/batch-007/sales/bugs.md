# BATCH-007 — Danh Sách Lỗi Phát Hiện (Module 5: Bán Hàng SO & Hóa Đơn AR)

- **Môi trường:** Staging (`https://dms-tradeledger-frontend-staging.onrender.com` & `https://dms-tradeledger-backend-staging.onrender.com/api`)
- **Ngày kiểm thử:** 10/12/2026
- **Kết quả Playwright:** **128 TCs** (`44 API` + `84 E2E`) — **85 Passed / 43 Failed / 0 Skipped** (43/43 Failed là lỗi sản phẩm thật, 0 False Positive).

---

## Tổng hợp theo mức độ nghiêm trọng

| Mức độ | Số lượng lỗi gốc | Mã lỗi |
|---|---|---|
| **CRITICAL** | 3 | `BUG-B7-001`, `BUG-B7-002`, `BUG-B7-003` |
| **HIGH** | 5 | `BUG-B7-004`, `BUG-B7-005`, `BUG-B7-006`, `BUG-B7-007`, `BUG-B7-008` |
| **MEDIUM** | 3 | `BUG-B7-009`, `BUG-B7-010`, `BUG-B7-011` |
| **LOW** | 2 | `BUG-B7-012`, `BUG-B7-013` |

---

## Chi tiết từng lỗi

### [CRITICAL] `BUG-B7-001` — Thiếu hoàn toàn `@Roles()` / `@RequirePermissions()` trên toàn bộ 20 endpoint `SalesOrderController` và 4 endpoint `InvoiceController`
- **Test Cases chứng minh:** `TC-SO-API-004`, `010`, `011`, `012`, `013`, `014`, `015`, `019`, `021`..`032`, `034`, `040`, `043`.
- **Vị trí mã nguồn:** `backend/src/modules/sales/sales-order.controller.ts`, `backend/src/modules/invoice/invoice.controller.ts`.
- **Hiện tượng:** Tài khoản `DRIVER` (`NVGH001`) và `WAREHOUSE_KEEPER` (`THUKHO001`) gọi thẳng `GET /sales-orders`, `GET /sales-orders/export`, `GET /invoices`, `GET /invoices/export`, `POST /invoices/:id/payments`, và tất cả các endpoint chuyển trạng thái đơn (`confirm`, `cancel`, `assign-trip`, `close`, `sync-items`, `items`) đều đi xuyên qua controller mà không trả `403 Forbidden`.
- **Khuyến nghị:** Bổ sung `@Roles()` / `@RequirePermissions()` khớp ma trận phân quyền `seed-roles-permissions.js`.

### [CRITICAL] `BUG-B7-002` — Multi-NPP IDOR trên toàn bộ đọc/xuất Excel/sửa đơn bán hàng và công nợ hóa đơn (`SalesOrderController` & `InvoiceController`)
- **Test Cases chứng minh:** `TC-SO-API-005`, `015`, `016`, `021`, `035`, `041`.
- **Vị trí mã nguồn:** `sales-order.controller.ts`, `sales-order.service.ts`, `invoice.controller.ts`, `invoice.repository.ts`.
- **Hiện tượng:** Người dùng thuộc NPP 2 (`kt_kf1292`, `distributorId = 2`) gọi `GET /sales-orders` (mặc định `distributorId = 1`), `GET /sales-orders/:id?distributorId=1`, `GET /sales-orders/export?distributorId=1`, `GET /invoices?distributorId=1`, `GET /invoices/export?distributorId=1` đọc và tải được toàn bộ đơn hàng và công nợ AR của NPP 1!
- **Khuyến nghị:** Bắt buộc lấy `distributorId` từ `@CurrentUser()` (chỉ `ADMIN` mới được truyền tham số `distributorId` khác hoặc `ALL`), và kiểm tra ownership `record.distributorId === user.distributorId` trên mọi thao tác `:id`.

### [CRITICAL] `BUG-B7-003` — `SalesOrderDetail.jsx` & `CreateSalesOrderModal.jsx` & `SalesOrderList.jsx` hardcode `distributorId = 1` và tên NPP test
- **Test Cases chứng minh:** `TC-SO-E2E-032`, `TC-SO-E2E-072`, `TC-SO-E2E-077`.
- **Vị trí mã nguồn:** `SalesOrderList.jsx:206,362`, `CreateSalesOrderModal.jsx:76-77`, `SalesOrderDetail.jsx:146`.
- **Hiện tượng:** Khi đăng nhập bằng NPP 2 (`kt_kf1292`), danh sách đơn vẫn hiển thị cứng `[NPP-TEST] Nhà Phân Phối Test`, modal tạo đơn và trang chi tiết vẫn gọi `warehouses`/`retailers`/`delivery-trips` với `distributorId=1`.
- **Khuyến nghị:** Đọc `distributorId` từ ngữ cảnh người dùng đang đăng nhập (`getActiveDistributorId()`).

### [HIGH] `BUG-B7-004` — Crash HTTP `500` do `BigInt("ALL")` khi `ADMIN` HQ xem toàn hệ thống trên `invoices`, `meta/options`, `analytics/summary`
- **Test Cases chứng minh:** `TC-SO-API-010`, `012`, `036`.
- **Vị trí mã nguồn:** `invoice.repository.ts:79,88`, `sales-order.repository.ts`.
- **Hiện tượng:** Khi `distributorId=ALL`, backend gọi `BigInt("ALL")` trong truy vấn aggregate / options gây `SyntaxError` -> HTTP `500`.

### [HIGH] `BUG-B7-005` — Crash HTTP `500` do không validate tham số `BigInt` / `Date` / `Enum` trên query & path params
- **Test Cases chứng minh:** `TC-SO-API-008`, `009`, `011`, `017`, `025`..`032`, `038`, `042`.
- **Hiện tượng:** Truyền `id=abc`, `warehouseId=abc`, `retailerId=abc`, `startDate=invalid-date`, `status=INVALID` gây crash HTTP `500` thay vì trả `400 Bad Request`.

### [HIGH] `BUG-B7-006` — `GET /invoices/999999999` trả HTTP `200` (body `null`) thay vì `404 Not Found`
- **Test Cases chứng minh:** `TC-SO-API-042`.
- **Hiện tượng:** Không ném `NotFoundException` khi hóa đơn không tồn tại.

### [HIGH] `BUG-B7-007` — `POST /invoices/999999999/payments` ném `new Error(...)` thuần gây HTTP `500` thay vì `404` / `400`
- **Test Cases chứng minh:** `TC-SO-API-044`.
- **Vị trí mã nguồn:** `invoice.repository.ts:156`.

### [HIGH] `BUG-B7-008` — Validation `POST /sales-orders` không trả `400` đồng nhất cho mọi nhánh thiếu dữ liệu / số lượng `<= 0`
- **Test Cases chứng minh:** `TC-SO-API-020`.
- **Khuyến nghị:** Sử dụng DTO `class-validator` đầy đủ (`@IsArray()`, `@ArrayMinSize(1)`, `@Min(1)`).

### [MEDIUM] `BUG-B7-009` — Dropdown lọc trạng thái trên `SalesOrderList.jsx` thiếu trạng thái `DELIVERY_FAILED` ("Giao thất bại")
- **Test Cases chứng minh:** `TC-SO-E2E-008`.
- **Vị trí mã nguồn:** `SalesOrderList.jsx:41-50`.

### [MEDIUM] `BUG-B7-010` — `Rpt005Modal.jsx:255` hiển thị raw English enum `"PENDING"` ở cột Trạng thái đơn
- **Test Cases chứng minh:** `TC-SO-E2E-042`.

### [MEDIUM] `BUG-B7-011` — Chính tả sai `"VNBH"` thay vì `"NVBH"` (Nhân viên bán hàng) trên cột bảng và ô lọc `SalesOrderList.jsx`
- **Test Cases chứng minh:** `TC-SO-E2E-005`.
- **Vị trí mã nguồn:** `SalesOrderList.jsx:392,410,747`.

### [LOW] `BUG-B7-012` — Toàn bộ modal (`CreateSalesOrderModal`, `Rpt005Modal`, Modal Huỷ đơn trên `SalesOrderDetail`) thiếu xử lý phím `Escape` để đóng
- **Test Cases chứng minh:** `TC-SO-E2E-033`, `TC-SO-E2E-044`, `TC-SO-E2E-056`.

### [LOW] `BUG-B7-013` — Nút `Gán chuyến xe` và `Tạo & Gán chuyến xe mới` trùng chuỗi tiền tố dễ gây nhầm lẫn accessible name
- **Ghi nhận thực tế:** Hai nút trong `SalesOrderDetail.jsx` cùng chứa cụm `"Gán chuyến xe"`; nên phân biệt rõ `aria-label` hoặc đặt nhãn ngắn gọn `"Chọn chuyến có sẵn"` / `"Tạo chuyến mới"`.
