# BATCH-007 — Bộ Test Case Chi Tiết Module 5: Bán Hàng (SO) & Hóa Đơn Công Nợ (AR Invoices)

> **Quy trình áp dụng:** 5 Bước chuẩn + Checklist Kiểm thử Website 6 lớp (Anh Tester) + Decision Tables + Tách biệt `API` và `E2E` + 100% An toàn dữ liệu Staging (không mutate DB thật).
> **Loại trừ Unit Test CI/CD:** Không trùng lặp các unit test thuần trong `sales.service.spec.ts`, `sales-order.service.spec.ts`, `invoice.service.spec.ts`; tập trung vào tích hợp API thực tế (Auth/RBAC/Multi-NPP IDOR/BVA/BigInt/Date/Enum/Excel) và hành vi UI/E2E 6 lớp.

---

## Bước 1: Phân Tích Mã Nguồn & Rủi Ro Nghiệp Vụ

### 1.1. Phạm vi Backend (21 Endpoints)
- **SalesController (`@Controller(['sales', 'sales-orders'])`, 17 endpoints):**
  `GET /sales-orders`, `GET /export`, `GET /meta/options`, `GET /meta/available-trips`, `GET /analytics/summary`, `GET /:id`, `POST /`, `POST /bulk-confirm`, `PATCH /:id/submit`, `PATCH /:id/confirm`, `PATCH /:id/cancel`, `PATCH /:id/assign-trip`, `PATCH /:id/unassign-trip`, `PATCH /:id/confirm-delivery`, `PATCH /:id/close`, `PUT /:id/sync-items`, `POST /:id/items`, `PUT /:id/items/:itemId`, `DELETE /:id/items/:itemId`.
- **InvoiceController (`@Controller('invoices')`, 4 endpoints):**
  `GET /invoices`, `GET /invoices/export`, `GET /invoices/:id`, `POST /invoices/:id/payments`.

### 1.2. Phạm vi Frontend (2 Trang chính + 3 Modals + 1 Custom Hook)
- `/sales/sales-orders` — `SalesOrderList.jsx` + `CreateSalesOrderModal.jsx` + `Rpt005Modal.jsx` + `InlineSkuProductPicker.jsx` + `useSalesOrders.js`
- `/sales/sales-orders/:id` — `SalesOrderDetail.jsx` (bao gồm các modal: Huỷ đơn, Gán chuyến xe, Xác nhận giao hàng, Xác nhận Khuyến mãi khi sửa đơn, In phiếu đơn A4).

### 1.3. Rủi ro & Lỗi phát hiện qua White-box Audit (14 điểm trọng yếu)
1. **[CRITICAL — RBAC Missing]:** Toàn bộ **21/21 endpoint** trong `SalesController` và `InvoiceController` không có `@Roles`/`@RequirePermissions` -> `DRIVER`, `WAREHOUSE_KEEPER` gọi được mọi API bán hàng & thanh toán hóa đơn.
2. **[CRITICAL — Multi-NPP IDOR]:** Không endpoint nào đọc `@CurrentUser().distributorId`, mà tin tuyệt đối `query.distributorId || body.distributorId || 1` -> NPP 2 (`kt_kf1292`) đọc/xuất Excel/thao tác được đơn bán & hóa đơn của NPP 1.
3. **[HIGH — `BigInt("ALL")` HTTP 500 Crash]:** `GET /invoices?distributorId=ALL` (`invoice.repository.ts:79,88`), `GET /sales-orders/meta/options?distributorId=ALL`, `GET /sales-orders/analytics/summary?distributorId=ALL`, `GET /sales-orders/:id?distributorId=ALL` crash HTTP `500` cho HQ Admin.
4. **[HIGH — `InvoiceRepository.recordPayment` & `getInvoiceById` Error Handling]:** `recordPayment` ném `new Error(...)` thuần thay vì NestJS Exception -> trả HTTP `500` thay vì `404`/`400`; `getInvoiceById` trả `null` -> HTTP `200` rỗng thay vì `404`.
5. **[HIGH — HTTP 500 Crash Validation]:** Truyền `id=abc`, `warehouseId=abc`, `retailerId=abc`, `status=INVALID`, `startDate=invalid-date`, `page=0&limit=-5` làm Prisma/BigInt crash HTTP `500`.
6. **[HIGH — Hardcode `distributorId = 1` & `[NPP-TEST]` trên Frontend Sales]:** `SalesOrderList.jsx:206,207,215,362` (hardcode `<option>[NPP-TEST] Nhà Phân Phối Test</option>`, `getWarehouses(1)`, `getSalesReps({ distributorId: 1 })`, `getRetailers({ distributorId: 1 })`), `CreateSalesOrderModal.jsx:76,77,280` (`distributorId: 1`), `SalesOrderDetail.jsx:146` (`getDeliveryTrips({ distributorId: 1 })`).
7. **[MEDIUM — Lỗi chính tả `"VNBH"` thay vì `"NVBH"`]:** Xuất hiện trên bộ lọc & bảng `SalesOrderList.jsx:392,410,747` và cột Excel `sales.controller.ts:70`.
8. **[MEDIUM — Thiếu trạng thái `DELIVERY_FAILED` trong bộ lọc `SalesOrderList.jsx:41-50`]** và xuất Excel `SalesController.exportSalesOrdersExcel` trả raw English enum (`PENDING`, `ALLOCATED`).
9. **[MEDIUM — `Rpt005Modal.jsx:255` hiển thị raw English `row.status`]** (`PENDING`, `SUBMITTED`) thay vì tiếng Việt.
10. **[LOW — Thiếu phím `Escape` đóng modal]** trên `CreateSalesOrderModal`, `Rpt005Modal`, và các modal Huỷ/Gán xe/Giao hàng trên `SalesOrderDetail`.

---

## Bước 2: Danh Sách Test Case Chi Tiết (128 Test Cases = 44 API + 84 E2E)

### PHẦN A — API TEST CASES (`44 TCs`: `TC-SO-API-001` .. `TC-SO-API-044`)
- **A1. Sales Read, Filter, Meta, Analytics & Export (`001`–`018`):**
  - `001`–`002`: Unauth `401` trên `/sales-orders`, `/sales-orders/export`, `/invoices`, `/invoices/export`.
  - `003`–`005`: Danh sách SO hợp lệ kèm KPIs; RBAC `DRIVER`/`WAREHOUSE_KEEPER` bị `403`; Multi-NPP IDOR NPP 2 gọi mặc định/`?distributorId=1` không lộ SO NPP 1.
  - `006`–`009`: Bộ lọc `status`, `orderCode`, `retailer`, `vnbhCode`, `startDate/endDate`, `dateType=expected/created`, `sortBy/sortOrder`; alias `/sales`; BVA `warehouseId=abc`/`distributorId=abc`; BVA `startDate=invalid-date`/`page=0&limit=-5`.
  - `010`–`013`: `/meta/options` (`200`, `distributorId=ALL`, RBAC, IDOR), `/meta/available-trips` (`200`, `warehouseId=abc`, `distributorId=ALL`), `/analytics/summary` (`200`, `distributorId=ALL`, `startDate=bad`).
  - `014`–`018`: `GET /sales-orders/:id` (`200`, `999999999` 404, `abc` 400, `distributorId=ALL`, IDOR NPP 2, RBAC); `GET /sales-orders/export` (`200` xlsx `PK`, RBAC `DRIVER`, IDOR NPP 2).
- **A2. Sales Lifecycle Mutations — Negative / RBAC / IDOR (`019`–`032`, 0 DB mutation):**
  - `019`–`022`: `POST /sales-orders` (RBAC `DRIVER`/`WAREHOUSE_KEEPER` 403; validate thiếu `retailerId`/`warehouseId`/`items=[]`/`qty<=0`; IDOR NPP 2 safe probe; `warehouseId=abc` 400).
  - `023`–`026`: `POST /bulk-confirm` (RBAC, empty array); `PATCH /:id/submit` (`999999999`, `abc`, RBAC); `PATCH /:id/confirm` (`999999999`, `abc`, RBAC `DRIVER`/`SALES`); `PATCH /:id/cancel` (RBAC, reason trống, `999999999`, `abc`).
  - `027`–`032`: `PATCH /:id/assign-trip`, `/:id/unassign-trip`, `/:id/confirm-delivery`, `/:id/close`, `PUT /:id/sync-items`, `POST /:id/items` / `PUT /:id/items/:itemId` / `DELETE /:id/items/:itemId` (RBAC + Negative `999999999`/`abc`).
- **A3. Invoice AR API (`033`–`044`):**
  - `033`–`038`: `GET /invoices` (`200` summary/pagination, RBAC `DRIVER`/`SALES`/`WAREHOUSE_KEEPER` 403, IDOR NPP 2, `distributorId=ALL` crash 500, bộ lọc `status=OVERDUE`/`search`/`fromDate`, BVA `retailerId=abc`/`status=INVALID`/`page=0&limit=-5`).
  - `039`–`041`: `GET /invoices/export` (`200` xlsx `PK`, RBAC, IDOR NPP 2).
  - `042`–`044`: `GET /invoices/:id` (`999999999` phải `404` không phải `200` rỗng, `abc` 400, IDOR); `POST /invoices/:id/payments` (RBAC, `999999999` phải `404` không `500`, `amount<=0` phải `400` không `500`, `id=abc` 400).

### PHẦN B — E2E TEST CASES (`84 TCs`: `TC-SO-E2E-001` .. `TC-SO-E2E-084`)
- **B1. Danh Sách Đơn Bán Hàng (`/sales/sales-orders` — `001`–`024`):** Default state (7 KPI cards, 3 stock tabs, 5 quick-report buttons, 10 cột bảng), thu gọn/mở rộng bộ lọc, tìm theo mã đơn + `Enter`, ngày tạo/ngày giao dự kiến, kho, autocomplete VNBH + kiểm tra typo `VNBH` vs `NVBH`, autocomplete khách hàng, multi-select trạng thái + tag lọc + kiểm tra thiếu `DELIVERY_FAILED`, kiểm tra hardcode `[NPP-TEST]` với NPP 2, nút `Xoá lọc`, tab `Đủ tồn`/`Thiếu tồn`, click KPI `Đơn chưa đóng`, sắp xếp 3 cột, chọn dòng + `Bulk Action Bar` (chặn xác nhận khi có đơn thiếu tồn, chặn đơn không ở PENDING, xác nhận hàng loạt mock POST), menu `Thao tác -> Tạo chuyến xe` (0 đơn / sai trạng thái / đúng ALLOCATED điều hướng), phân trang & `select-limit`, xuất Excel & RPT, Empty State & Error banner, deep-link `?create=true` & `?rpt005=true`, XSS.
- **B2. Modals Tạo Đơn `BH_BM1` & `RPT005` (`025`–`044`):**
  - `CreateSalesOrderModal` (`025`–`035`): Default state (`*`, 1 dòng trống, D+1, LATER/IMMEDIATE), thêm/xoá dòng (chặn xoá dòng cuối), `InlineSkuProductPicker` tìm/chọn/đổi SKU, tự động tính khuyến mãi FOC + chiết khấu + upsell hints, Decision Table submit (chưa chọn SP, hợp lệ mock POST + Double-Click Guard), kiểm tra hardcode `distributorId=1` khi NPP 2 tạo đơn, kiểm tra phím `Esc`, XSS ghi chú.
  - `Rpt005Modal` (`036`–`044`): Mở modal, toggle 2 chế độ (`Chỉ hàng thiếu tồn` vs `In tất cả`), Làm mới & Xuất Excel, sửa SL inline (huỷ sửa, SL âm bị chặn, SL=0 ConfirmDialog Hủy vs Lưu, SL dương hợp lệ mock PUT), kiểm tra raw English `row.status`, Empty State & Error State, kiểm tra phím `Esc`.
- **B3. Chi Tiết Đơn Bán Hàng (`/sales/sales-orders/:id` — `045`–`072`):** Default state `DmsDocumentShell`, ma trận nút theo 8 trạng thái (`PENDING` đủ tồn vs thiếu tồn, `SUBMITTED`, `ALLOCATED` chưa/đã gán xe, `SHIPPED`, `DELIVERED`, `INVOICED`, `PAID`, `CANCELLED`), Duyệt & Xác nhận FEFO (mock PATCH), Modal Huỷ đơn Decision Table (trống/khoảng trắng lỗi inline, hợp lệ mock PATCH, phím `Esc`), Chế độ Sửa đơn hàng (`Sửa đơn hàng`, sửa SL, xoá dòng, thêm dòng inline + cộng dồn trùng SKU, huỷ sửa, validate xoá hết/dòng trống, Lưu -> Modal Xác nhận KM & Lưu đơn mock PUT `/sync-items`), Modal Gán chuyến xe (trống báo lỗi, hợp lệ mock PATCH, tạo chuyến mới), Xoá đơn khỏi chuyến xe ConfirmDialog (Hủy vs Xác nhận), Modal Xác nhận giao hàng (Thành công / Thất bại + ghi chú mock PATCH), Đối soát & Đóng đơn (`DELIVERED` mock PATCH `/close`), Khung in phiếu A4 (`printable-order-sheet`), 404 Error container & Quay lại, XSS.
- **B4. RBAC 5 Vai Trò, Multi-NPP, Browser Actions & Responsive (`073`–`084`):** `DRIVER` bị chặn `/sales/sales-orders` & `/:id`, `WAREHOUSE_KEEPER` bị chặn `/sales/sales-orders`, `SALES` truy cập được, `ACCOUNTANT` & `ADMIN` truy cập được, NPP 2 (`kt_kf1292`) kiểm tra hardcode `[NPP-TEST]` & `getWarehouses(1)`, Combined E2E Staging thật (List -> Detail -> Back), F5 reload giữ filter `sessionStorage`, Back/Forward trình duyệt, Xóa session -> `/login`, Responsive Mobile 375px.

---

## Bước 3 & Bước 4: Đánh Giá 2 Vòng Rà Soát
- **Vòng 1:** Rà soát đủ 21/21 endpoint (`Sales` + `Invoice`), đủ 2 màn hình + 6 modals, đủ 6 lớp Anh Tester. Bổ sung kiểm tra `InvoiceRepository.recordPayment` lỗi plain `Error` 500, `getInvoiceById` 200-null, `CreateSalesOrderModal` đánh giá khuyến mãi FOC tự động và `SalesOrderDetail` luồng sửa đơn 2 bước qua Modal Xác nhận KM.
- **Vòng 2:** **ĐẠT** — Sẵn sàng bước 5 (Playwright Automation, **128 TCs = 44 API + 84 E2E**).

