# BATCH-006 — Bộ Test Case Chi Tiết Module 6: Mua Hàng (PO) & Nhập Kho (Inbound Receiving)

> **Quy trình áp dụng:** 5 Bước chuẩn + Checklist Kiểm thử Website 6 lớp (Anh Tester) + Decision Tables + Tách biệt `API` và `E2E` + 100% An toàn dữ liệu Staging (không mutate DB thật).
> **Phạm vi loại trừ Unit Test CI/CD:** Không lặp lại unit test thuần đã có trong [purchase.service.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase.service.spec.ts) (facade delegation, format inbound trip thuần, mock `receiveTripGoods` status checks); tập trung vào tích hợp API thật (Auth/RBAC/Multi-NPP IDOR/BVA/Prisma/BigInt/Date/Enum/Excel) và hành vi UI/E2E đầy đủ 6 lớp.

---

## Bước 1: Phân Tích Mã Nguồn & Đối Chiếu Staging

### 1.1. Phạm vi Backend (16 Endpoints — `PurchaseController`)
- Nguồn: [purchase.controller.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase.controller.ts), [purchase.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase.service.ts), [purchase-order.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase-order.service.ts), [purchase-order.repository.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase-order.repository.ts), [purchase-receiving.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase-receiving.service.ts), [purchase-receiving.repository.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase-receiving.repository.ts), [purchase-receiving.helper.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase-receiving.helper.ts).
- **Nhóm PO (13 endpoints):** `GET /purchase-orders`, `GET /purchase-orders/discrepancies`, `GET /purchase-orders/replenishment-suggestions`, `GET /purchase-orders/export`, `GET /purchase-orders/:id`, `POST /purchase-orders`, `PATCH /purchase-orders/:id`, `PATCH /purchase-orders/:id/send` (`/submit`), `PATCH /purchase-orders/:id/approve`, `PATCH /purchase-orders/:id/reject`, `PATCH /purchase-orders/:id/cancel`, `POST /purchase-orders/:id/receive`, `PATCH /purchase-orders/:id/close-partial`.
- **Nhóm Inbound Receiving Trips (3 endpoints):** `GET /purchase/receiving/trips`, `GET /purchase/receiving/trips/:tripId`, `POST /purchase/receiving/trips/:tripId/receive`.

### 1.2. Phạm vi Frontend (6 Màn hình + 2 Modals + 3 Custom Hooks)
- `/purchase/purchase-orders` — [PurchaseOrderList.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderList/PurchaseOrderList.jsx) + [CancelCloseModal.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderList/CancelCloseModal.jsx) + [PrintPurchaseOrderModal.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderList/PrintPurchaseOrderModal.jsx) + [usePurchaseOrders.js](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/hooks/usePurchaseOrders.js)
- `/purchase/purchase-orders/create` & `/:id/edit` (`?duplicateFrom=:id`) — [PurchaseOrderFormPage.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderForm/PurchaseOrderFormPage.jsx) + [usePurchaseOrderForm.js](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/hooks/usePurchaseOrderForm.js)
- `/purchase/purchase-orders/:id` — [PurchaseOrderDetail.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderDetail/PurchaseOrderDetail.jsx)
- `/purchase/purchase-orders/:id/receive` — [PurchaseOrderReceivePage.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderReceive/PurchaseOrderReceivePage.jsx)
- `/purchase/receiving` — [PurchaseReceivingList.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseReceiving/PurchaseReceivingList.jsx) + [useInboundDeliveryTrips.js](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/hooks/useInboundDeliveryTrips.js)
- `/purchase/receiving/:tripId` — [PurchaseTripReceivePage.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseReceiving/PurchaseTripReceivePage.jsx)

### 1.3. Rủi ro & Bất đồng bộ phát hiện từ White-box Audit (14 điểm trọng yếu)
1. **[CRITICAL — RBAC Missing]:** `PurchaseController` chỉ gắn `@Roles('ADMIN')` cho `approve` & `reject`. Toàn bộ **14/16 endpoint còn lại** không có `@Roles`/`@RequirePermissions` — `SALES`, `DRIVER` (và `WAREHOUSE_KEEPER` đối với tạo/sửa/gửi/hủy/đóng PO) đều có thể gọi trực tiếp API.
2. **[CRITICAL — Cross-Tenant IDOR]:** 14 endpoint không đọc `@CurrentUser().distributorId`, mà tin tuyệt đối `@Query('distributorId')` (mặc định `'ALL'` trên `GET /purchase-orders` và `1` trên các endpoint khác!) hoặc `@Body().distributorId`. NPP 2 (`kt_kf1292`) có thể đọc toàn bộ PO, chi tiết PO, chênh lệch, Excel export, chuyến xe nhập của NPP 1 và thao tác hủy/nhận hàng xuyên NPP.
3. **[HIGH — BigInt("ALL") Crash]:** `GET /purchase-orders/replenishment-suggestions?distributorId=ALL` gọi `BigInt(distributorId || 1)` (`purchase-order.repository.ts:222`) -> HTTP 500 khi HQ Admin đang ở chế độ `ALL` mở trang Lập PO.
4. **[HIGH — HTTP 500 Crash Validation]:** Không có `class-validator` / `ParseIntPipe`, truyền `id="abc"`, `warehouseId="abc"`, `supplierId="abc"`, `status="INVALID"`, `dateFrom="invalid-date"`, `page=0&limit=-5` làm Prisma/BigInt ném HTTP 500 trên toàn bộ endpoint.
5. **[HIGH — Negative Quantity Silent Skip]:** `purchase-receiving.helper.ts:61` bỏ qua âm thầm `if (!receiveQty || receiveQty <= 0) continue;` thay vì trả `400` khi nhận số âm trong payload hỗn hợp.
6. **[HIGH — UI RBAC Button Leak]:** `PurchaseOrderList.jsx` và `PurchaseOrderDetail.jsx` không ẩn nút `"Lập Đơn đặt hàng mua"`, `"Sửa"`, `"Gửi duyệt"`, `"Hủy đơn"`, `"Đóng đơn thiếu"` với vai trò `WAREHOUSE_KEEPER`.
7. **[MEDIUM — Excel Export Enum Raw]:** `exportPurchaseOrdersExcel` (`purchase-order.service.ts:1397-1412`) thiếu mapping tiếng Việt cho `PENDING_APPROVAL` và `REJECTED` (xuất raw English), đồng thời gắn sai nhãn `WAITING_RECEIVE` thành `"Đã gửi NCC"`.
8. **[MEDIUM — Raw English Enum trên UI]:** `PurchaseOrderReceivePage.jsx:19` thiếu `STATUS_META` cho `DRAFT`, `PENDING_APPROVAL`, `REJECTED`; `PurchaseOrderFormPage.jsx:277` hiển thị raw `"REJECTED"` thay vì `"Không duyệt"`.
9. **[MEDIUM — Client Date/Required Validation Mismatch]:** `PurchaseTripReceivePage.jsx:351` gắn dấu bắt buộc `Hạn dùng *` nhưng `handleSubmit` không chặn khi bỏ trống `expDate`; cả 2 trang nhận hàng không validate client `mfgDate > today` và `expDate <= today`.
10. **[MEDIUM — KPI Filtered-Page Bug]:** `PurchaseReceivingList.jsx:42-43` tính `dueCount` và `completedCount` từ mảng `trips` của trang đang lọc thay vì tổng toàn cục từ API -> bấm 1 KPI card làm KPI card còn lại tụt về 0.
11. **[MEDIUM — Hardcoded Distributor on Print Modal]:** `PrintPurchaseOrderModal.jsx:118,144` hardcode `"Nhà Phân Phối Trọng Điểm Miền Nam"` và `"DMS-NPP TradeLedger"` thay vì `poData.distributor?.name`.
12. **[MEDIUM — Outdated 1-Level Copy]:** `PurchaseOrderFormPage.jsx:832` & `PurchaseOrderDetail.jsx:788` vẫn ghi `"Khi bấm Lưu & Gửi NCC, hệ thống sẽ lập ngay một chuyến xe INBOUND"` (trái quy trình duyệt 2 cấp mới: phải qua Admin duyệt mới tạo chuyến xe).
13. **[LOW — Missing Esc Key]:** `CancelCloseModal.jsx` và `PrintPurchaseOrderModal.jsx` không bắt phím `Escape` để đóng modal.
14. **[LOW — Hardcoded Comment Author & Mixed Language]:** `PurchaseOrderDetail.jsx:141,697-768` hardcode `author: 'Administrator'` cho mọi vai trò (chỉ lưu local state, mất khi F5) và trộn tiếng Anh chưa Việt hóa (`"Printing Settings & Additional Info"`, `"Comments"`, `"Type a reply / comment"`, `"created this document"`, `"Connections"`).

---

## Bước 2: Danh Sách Test Case Chi Tiết (152 Test Cases = 48 API + 104 E2E)

### PHẦN A — API TEST CASES (48 TCs: `TC-PO-API-001` .. `TC-PO-API-048`)

#### A1. Đọc, Lọc, Gợi ý nhập bù, Chênh lệch & Xuất Excel PO (`001`–`020`)
| ID | Tên Test Case | Loại | Ưu tiên | Điều kiện / Dữ liệu kiểm thử | Kết quả mong đợi |
|---|---|---|---|---|---|
| `TC-PO-API-001` | Từ chối `GET /purchase-orders` khi chưa đăng nhập | Security | P0 | Không gửi token | HTTP `401` |
| `TC-PO-API-002` | Từ chối `GET /purchase-orders/export` & `/purchase/receiving/trips` khi chưa đăng nhập | Security | P0 | Không gửi token | HTTP `401` cả 2 endpoint |
| `TC-PO-API-003` | `ADMIN`, `ACCOUNTANT`, `WAREHOUSE_KEEPER` lấy danh sách PO kèm `summary` 7 trạng thái | Black-box | P0 | `GET /purchase-orders` | HTTP `200`, đủ `data`, `total`, `summary` (`DRAFT`, `PENDING_APPROVAL`, `WAITING_RECEIVE`, `PARTIALLY_RECEIVED`, `COMPLETED`, `REJECTED`, `CANCELLED`) |
| `TC-PO-API-004` | RBAC: `SALES` & `DRIVER` bị chặn `403` trên `GET /purchase-orders` | Security/RBAC | P0 | Token `NVBH001`, `NVGH001` | HTTP `403` (bắt bug thiếu `@Roles`) |
| `TC-PO-API-005` | Multi-NPP IDOR: `kt_kf1292` (NPP 2) gọi `GET /purchase-orders` không truyền `distributorId` (mặc định `ALL`) hoặc `?distributorId=1` | Security/IDOR | P0 | Token NPP 2 | Không trả về bất kỳ PO nào thuộc `distributorId=1` |
| `TC-PO-API-006` | Bộ lọc `GET /purchase-orders`: `status` đơn/đa giá trị (`DRAFT,COMPLETED`), `poCode`, `supplierId`, `warehouseId`, `dateFrom/dateTo`, `page/limit` | Black-box | P1 | Query hợp lệ | HTTP `200`, dữ liệu khớp filter |
| `TC-PO-API-007` | Alias route `GET /purchase/orders` hoạt động tương đương `/purchase-orders` | White-box | P2 | Token `KETOAN001` | HTTP `200`, cùng cấu trúc JSON |
| `TC-PO-API-008` | BVA/Error: `GET /purchase-orders` với `warehouseId=abc`, `supplierId=abc`, `distributorId=abc` | BVA/White-box | P1 | Tham số sai kiểu BigInt | HTTP `400` (không crash `500`) |
| `TC-PO-API-009` | BVA/Error: `GET /purchase-orders` với `status=INVALID_ENUM`, `dateFrom=invalid-date`, `page=0&limit=-5` | BVA/White-box | P1 | Enum/Date/Pagination lỗi | HTTP `400` / `< 500` (không crash `500`) |
| `TC-PO-API-010` | `GET /purchase-orders/:id` hợp lệ trả đủ `items`, `metrics`, `statusHistory`, `inboundTransactions`, `promoDeductions` | Black-box | P0 | PO ID thật của NPP 1 | HTTP `200`, đủ trường & `BigInt` dạng string |
| `TC-PO-API-011` | `GET /purchase-orders/:id` — ID không tồn tại (`999999999` -> `404`), ID lỗi (`abc` -> `400`), `SALES`/`DRIVER` (`403`) | Security/BVA | P0 | 3 trường hợp độc lập | `404`, `400` (không `500`), `403` |
| `TC-PO-API-012` | Multi-NPP IDOR: NPP 2 gọi `GET /purchase-orders/:id?distributorId=1` của NPP 1 | Security/IDOR | P0 | Token `kt_kf1292` | HTTP `403`/`404` (không lộ dữ liệu NPP 1) |
| `TC-PO-API-013` | `GET /purchase-orders/discrepancies` — `ACCOUNTANT` (`200`), `SALES`/`DRIVER` (`403`), NPP 2 truyền `distributorId=1` không lộ NPP 1 | Security/RBAC | P0 | Token nhiều vai trò | `200`, `403`, không lộ PO NPP 1 |
| `TC-PO-API-014` | `GET /purchase-orders/discrepancies` với `warehouseId=abc` & `dateFrom=bad-date` không crash `500` | BVA/White-box | P1 | Tham số lỗi | HTTP `400` / `< 500` |
| `TC-PO-API-015` | `GET /purchase-orders/replenishment-suggestions` — hợp lệ (`warehouseId=1` -> `200`), `SALES`/`DRIVER` (`403`), NPP 2 truyền `distributorId=1` không lộ kho NPP 1 | Security/Black-box | P0 | Token nhiều vai trò | `200` (mảng `products` kèm `onHand/reserved/available`), `403`, cách ly NPP |
| `TC-PO-API-016` | `GET /purchase-orders/replenishment-suggestions?distributorId=ALL` (HQ Admin) & `warehouseId=abc` không crash `500` | White-box/BVA | P0 | Token `ADMIN` & `KETOAN001` | HTTP `< 500` (bắt bug `BigInt("ALL")` & `BigInt("abc")`) |
| `TC-PO-API-017` | `GET /purchase-orders/export` trả file `.xlsx` hợp lệ (`PK\x03\x04`, content-type Excel) | Black-box | P1 | Token `KETOAN001` | HTTP `200`, magic bytes `PK`, kích thước > 1KB |
| `TC-PO-API-018` | `GET /purchase-orders/export` — `SALES`/`DRIVER` bị chặn `403` | Security/RBAC | P0 | Token `NVBH001`, `NVGH001` | HTTP `403` |
| `TC-PO-API-019` | Multi-NPP IDOR: NPP 2 gọi `GET /purchase-orders/export?distributorId=1` bị chặn hoặc không chứa PO NPP 1 | Security/IDOR | P0 | Token `kt_kf1292` | Không lộ dữ liệu NPP 1 (kiểm tra status/nội dung) |
| `TC-PO-API-020` | `GET /purchase-orders/export` với `status=INVALID` & `warehouseId=abc` không crash `500` | BVA/White-box | P1 | Tham số lỗi | HTTP `400` (không `500`) |

#### A2. Tạo, Sửa, Gửi duyệt, Duyệt 2 cấp, Hủy, Nhận hàng & Đóng PO — Negative / Validation / RBAC / IDOR (`021`–`038`)
| ID | Tên Test Case | Loại | Ưu tiên | Điều kiện / Dữ liệu kiểm thử | Kết quả mong đợi |
|---|---|---|---|---|---|
| `TC-PO-API-021` | `POST /purchase-orders` — `WAREHOUSE_KEEPER`, `SALES`, `DRIVER` bị chặn `403` (safe payload `items: []`) | Security/RBAC | P0 | 3 vai trò không có `purchase_orders:create` | HTTP `403` |
| `TC-PO-API-022` | `POST /purchase-orders` — Validate thiếu `distributorId`, thiếu `warehouseId`, `items: []`, thiếu `productId`, `quantity <= 0`, `unitPrice < 0` | Equivalence/BVA | P0 | 6 payload lỗi độc lập | HTTP `400` với thông báo rõ ràng, 0 bản ghi tạo |
| `TC-PO-API-023` | `POST /purchase-orders` — `submitImmediately: true` nhưng thiếu `supplierId` -> `400`; `warehouseId: 999999999` -> `404` | White-box | P1 | 2 payload lỗi | HTTP `400` và `404` |
| `TC-PO-API-024` | `POST /purchase-orders` — `warehouseId="abc"`, `expectedDate="invalid-date"` không crash `500` | BVA/White-box | P1 | Sai kiểu dữ liệu | HTTP `400` (không `500`) |
| `TC-PO-API-025` | Multi-NPP IDOR Create: NPP 2 gửi `POST /purchase-orders` với `distributorId=1, warehouseId=1, submitImmediately=true, supplierId=null` | Security/IDOR | P0 | Safe probe không ghi DB | HTTP `403` (bắt bug tin `body.distributorId`) |
| `TC-PO-API-026` | `PATCH /purchase-orders/:id` — `WAREHOUSE_KEEPER`, `SALES`, `DRIVER` bị chặn `403` (id=`999999999`) | Security/RBAC | P0 | 3 vai trò | HTTP `403` |
| `TC-PO-API-027` | `PATCH /purchase-orders/:id` — ID không tồn tại (`999999999` -> `404`), ID lỗi (`abc` -> `400`), NPP 2 sửa PO NPP 1 (`distributorId: 2` -> `403` & không truyền `distributorId` -> `403`) | Security/BVA | P0 | Negative & IDOR | `404`, `400`, `403` |
| `TC-PO-API-028` | `PATCH /purchase-orders/:id/send` — `WAREHOUSE_KEEPER`, `SALES`, `DRIVER` bị chặn `403` (id=`999999999`) | Security/RBAC | P0 | 3 vai trò | HTTP `403` |
| `TC-PO-API-029` | `PATCH /purchase-orders/:id/send` — `999999999` (`404`), `abc` (`400`), PO đã `COMPLETED`/`WAITING_RECEIVE` (`400`) | White-box/BVA | P1 | Negative & State guard | `404`, `400`, `400` |
| `TC-PO-API-030` | `PATCH /purchase-orders/:id/approve` — `ACCOUNTANT`, `WAREHOUSE_KEEPER`, `SALES`, `DRIVER` bị chặn `403` | Security/RBAC | P0 | 4 vai trò non-Admin | HTTP `403` (verify `@Roles('ADMIN')` hoạt động) |
| `TC-PO-API-031` | `PATCH /purchase-orders/:id/approve` (`ADMIN`) — `999999999` (`404`), `abc` (`400`), PO không ở `PENDING_APPROVAL` (`400`) | White-box/BVA | P1 | Token `ADMIN` | `404`, `400`, `400` |
| `TC-PO-API-032` | `PATCH /purchase-orders/:id/reject` — `ACCOUNTANT`, `WAREHOUSE_KEEPER`, `SALES`, `DRIVER` bị chặn `403` | Security/RBAC | P0 | 4 vai trò non-Admin | HTTP `403` |
| `TC-PO-API-033` | `PATCH /purchase-orders/:id/reject` (`ADMIN`) — `reason: ""` / `"   "` (`400`), `999999999` (`404`), `abc` (`400`) | BVA/White-box | P1 | Token `ADMIN` | `400`, `404`, `400` |
| `TC-PO-API-034` | `PATCH /purchase-orders/:id/cancel` — `WAREHOUSE_KEEPER`, `SALES`, `DRIVER` bị chặn `403` (`reason: ""`) | Security/RBAC | P0 | 3 vai trò | HTTP `403` |
| `TC-PO-API-035` | `PATCH /purchase-orders/:id/cancel` — `reason: ""` (`400`), `999999999` (`404`), `abc` (`400`), NPP 2 hủy PO NPP 1 (`403`) | Security/BVA | P0 | Negative & IDOR | `400`, `404`, `400`, `403` |
| `TC-PO-API-036` | `POST /purchase-orders/:id/receive` — `SALES`, `DRIVER` bị chặn `403`; `999999999` (`404`); `abc` (`400`) | Security/BVA | P0 | RBAC & Negative | `403`, `404`, `400` |
| `TC-PO-API-037` | `POST /purchase-orders/:id/receive` — Validate `items: []`, `quantityReceived: 0`, `quantityReceived: -5`, thiếu `lotNumber`, `expiryDate <= today`, `manufactureDate > today`, `expiryDate <= manufactureDate` | Decision Table/BVA | P0 | Payload validation (trên PO hợp lệ hoặc non-receivable) | HTTP `400`, không mutate tồn kho |
| `TC-PO-API-038` | `PATCH /purchase-orders/:id/close-partial` — `WAREHOUSE_KEEPER`, `SALES`, `DRIVER` (`403`); `reason: ""` (`400`); `999999999` (`404`); `abc` (`400`) | Security/BVA | P0 | RBAC & Negative | `403`, `400`, `404`, `400` |

#### A3. Chuyến Xe Nhập Kho (Inbound Delivery Trips — `039`–`048`)
| ID | Tên Test Case | Loại | Ưu tiên | Điều kiện / Dữ liệu kiểm thử | Kết quả mong đợi |
|---|---|---|---|---|---|
| `TC-PO-API-039` | `GET /purchase/receiving/trips` — `ADMIN`, `ACCOUNTANT`, `WAREHOUSE_KEEPER` lấy danh sách thành công (`200`) | Black-box | P0 | 3 vai trò được phép | HTTP `200`, đủ `data`, `total`, `page`, `limit` |
| `TC-PO-API-040` | RBAC: `SALES` & `DRIVER` bị chặn `403` trên `GET /purchase/receiving/trips` | Security/RBAC | P0 | Token `NVBH001`, `NVGH001` | HTTP `403` |
| `TC-PO-API-041` | Multi-NPP IDOR: NPP 2 gọi `GET /purchase/receiving/trips?distributorId=1` không thấy chuyến xe NPP 1 | Security/IDOR | P0 | Token `kt_kf1292` | Không lộ chuyến xe thuộc NPP 1 |
| `TC-PO-API-042` | Bộ lọc `GET /purchase/receiving/trips`: `status` (`ALL`/`SHIPPING`/`COMPLETED`), `dateFilter` (`TODAY_AND_PAST`/`TODAY`/`FUTURE`/`ALL`), `search`, `warehouseId` | Black-box | P1 | Query hợp lệ | HTTP `200`, lọc đúng |
| `TC-PO-API-043` | BVA/Error: `GET /purchase/receiving/trips` với `warehouseId=abc`, `status=INVALID`, `page=0&limit=-5` không crash `500` | BVA/White-box | P1 | Tham số lỗi | HTTP `400` / `< 500` |
| `TC-PO-API-044` | `GET /purchase/receiving/trips/:tripId` — `999999999` (`404`), `abc` (`400`), `SALES`/`DRIVER` (`403`) | Security/BVA | P0 | Negative & RBAC | `404`, `400`, `403` |
| `TC-PO-API-045` | Multi-NPP IDOR: NPP 2 gọi `GET /purchase/receiving/trips/:tripId?distributorId=1` của NPP 1 | Security/IDOR | P0 | Token `kt_kf1292` | HTTP `403`/`404` |
| `TC-PO-API-046` | `POST /purchase/receiving/trips/:tripId/receive` — `SALES`, `DRIVER` bị chặn `403` (tripId=`999999999`) | Security/RBAC | P0 | 2 vai trò | HTTP `403` |
| `TC-PO-API-047` | `POST /purchase/receiving/trips/:tripId/receive` — `999999999` (`404`), `abc` (`400`), `distributorId="abc"` (`400`) | BVA/White-box | P1 | Negative | `404`, `400`, `400` |
| `TC-PO-API-048` | Multi-NPP IDOR: NPP 2 gọi `POST /purchase/receiving/trips/:tripId/receive` với `distributorId=1, receivedItems=[]` | Security/IDOR | P0 | Safe probe không mutate DB | HTTP `403`/`404` (không chạm chuyến NPP 1) |

---

### PHẦN B — E2E TEST CASES (104 TCs: `TC-PO-E2E-001` .. `TC-PO-E2E-104`)

#### B1. Danh Sách Đơn Đặt Hàng Mua (`/purchase/purchase-orders` — `001`–`024`)
| ID | Tên Test Case | Lớp Web Checklist | Ưu tiên | Kịch bản & Kết quả mong đợi |
|---|---|---|---|---|
| `TC-PO-E2E-001` | Trạng thái mặc định `/purchase/purchase-orders` (tiêu đề, 2 nút action, 7 KPI cards, 7 status chips, bảng 10 cột) | Lớp 1: Default State | P0 | Render đầy đủ, không lỗi console |
| `TC-PO-E2E-002` | Click từng KPI card (6 trạng thái + Tổng đơn mua) lọc đúng `status` & toggle bỏ lọc khi bấm lần 2 | Lớp 1/4: Controls | P1 | Request kèm `status=...`, bấm lại reset `status=''` |
| `TC-PO-E2E-003` | Tìm kiếm theo Mã PO (hợp lệ, khoảng trắng đầu/cuối, không khớp hiện Empty State) | Lớp 3: Textbox/BVA | P1 | API nhận `poCode`, khi rỗng hiện `"Không tìm thấy đơn hàng mua nào..."` |
| `TC-PO-E2E-004` | Lọc theo dropdown Nhà cung cấp (NCC) và dropdown Kho nhận hàng | Lớp 1: Combobox | P1 | Request kèm `supplierId` & `warehouseId` |
| `TC-PO-E2E-005` | Lọc theo khoảng ngày `dateFrom` / `dateTo` & nút `Xoá bộ lọc` reset toàn bộ | Lớp 1/4: Filter/Reset | P1 | Reset sạch input text, select, date và status chips |
| `TC-PO-E2E-006` | Multi-select nhiều Status Chips (`DRAFT` + `COMPLETED` -> `status=DRAFT,COMPLETED`) & bỏ chọn từng chip | Lớp 2: Combination | P1 | Gửi chuỗi phẩy ghép nhiều status |
| `TC-PO-E2E-007` | Deep-link `/purchase/purchase-orders?create=true` tự động chuyển hướng sang `/purchase/purchase-orders/create` | Lớp 5: Routing | P2 | URL đổi sang `/purchase/purchase-orders/create` |
| `TC-PO-E2E-008` | Hiển thị bảng đa trạng thái (mock 7 PO đủ 7 trạng thái): badge, lý do `REJECTED`, cảnh báo `Trễ hẹn giao`, bù trừ KM `Trừ KM / Thực trả`, `tfoot` tổng tiền | Lớp 1/2: Table Data | P0 | Hiển thị chính xác tất cả cột, thanh tiến độ % và dòng tổng trang |
| `TC-PO-E2E-009` | Ma trận nút thao tác theo vòng đời trên bảng (ACCOUNTANT vs ADMIN: chỉ ADMIN thấy `Duyệt` & `Không duyệt` trên `PENDING_APPROVAL`) | Lớp 2/6: Lifecycle Matrix | P0 | Đúng nút theo từng status & vai trò |
| `TC-PO-E2E-010` | Phân trang (mock `total=35`): hiển thị `Trang 1 / 3`, nút `<` disabled trang 1, bấm `>` gọi `page=2` | Lớp 4: Pagination | P1 | Chuyển trang đúng và gọi API `page=2` |
| `TC-PO-E2E-011` | Quick Action Gửi duyệt (`DRAFT` -> ConfirmDialog): nhánh `Hủy bỏ` (0 API) vs nhánh `Gửi duyệt` (mock PATCH `/send` + toast) | Lớp 4: Confirm/Cancel | P0 | Không gọi API khi Hủy, gọi 1 lần khi Xác nhận |
| `TC-PO-E2E-012` | Quick Action Admin Duyệt (`PENDING_APPROVAL` -> ConfirmDialog): nhánh `Hủy bỏ` vs `Phê duyệt & Đặt hàng` (mock PATCH `/approve`) | Lớp 4: Confirm/Cancel | P0 | Đúng 2 nhánh, toast thành công |
| `TC-PO-E2E-013` | `CancelCloseModal` mode `CANCEL` — Decision Table: trống (`""`) & toàn khoảng trắng (`"   "`) báo lỗi inline không gọi API | Lớp 2/3: Decision Table | P0 | Hiện `.error-banner`, 0 API call |
| `TC-PO-E2E-014` | `CancelCloseModal` mode `CANCEL` — Nhập lý do hợp lệ gọi PATCH `/cancel` (trim khoảng trắng) + Double-Click Guard | Lớp 4: Double-Click | P0 | Chỉ gọi 1 PATCH với lý do đã trim, đóng modal |
| `TC-PO-E2E-015` | `CancelCloseModal` mode `REJECT` (ADMIN) — Lý do trống báo lỗi; lý do hợp lệ gọi PATCH `/reject` | Lớp 2: Decision Table | P0 | Tiêu đề `Không duyệt đơn PO`, gọi đúng `/reject` |
| `TC-PO-E2E-016` | `CancelCloseModal` mode `CLOSE` (`PARTIALLY_RECEIVED`) — Lý do trống báo lỗi; lý do hợp lệ gọi PATCH `/close-partial` | Lớp 2: Decision Table | P0 | Tiêu đề `Đóng đơn thiếu hàng`, gọi đúng `/close-partial` |
| `TC-PO-E2E-017` | `CancelCloseModal` — Kiểm tra dấu `*`, đóng bằng nút `Quay lại`, click backdrop, và phím `Esc` (bắt bug thiếu Esc!) | Lớp 1/4: Keyboard | P1 | Dấu `*` hiện, Esc phải đóng được modal |
| `TC-PO-E2E-018` | `CancelCloseModal` — Hiển thị lỗi khi backend trả HTTP 400/500 & không đóng modal | Lớp 6: Error Handling | P1 | Hiện `.error-banner` với message backend |
| `TC-PO-E2E-019` | `PrintPurchaseOrderModal` — Mở xem trước chứng từ PO: mã PO, NCC, bảng SKU, tổng tiền, dòng trừ KM, 4 chữ ký & nút Đóng | Lớp 1/4: Print Modal | P1 | Render đầy đủ phiếu in, không lỗi JS |
| `TC-PO-E2E-020` | `PrintPurchaseOrderModal` — Kiểm tra tên NPP động (KHÔNG hardcode `"Nhà Phân Phối Trọng Điểm Miền Nam"`) & phím `Esc` đóng modal | Lớp 1/4: White-box Bug | P1 | Bắt bug hardcode tên NPP & thiếu Esc |
| `TC-PO-E2E-021` | Nút `Xuất Excel` gọi đúng endpoint `/api/purchase-orders/export` kèm bộ lọc hiện tại | Lớp 4: Export | P1 | Bắt request GET `/purchase-orders/export` |
| `TC-PO-E2E-022` | Chống XSS trong ô tìm kiếm Mã PO & ô lý do `CancelCloseModal` | Lớp 3: Security XSS | P1 | Không kích hoạt `window.alert`/dialog XSS |
| `TC-PO-E2E-023` | Xử lý lỗi mạng HTTP 500 trên `GET /purchase-orders` không gây crash trắng trang | Lớp 6: Network Error | P1 | Trang vẫn sống, không uncaught exception |
| `TC-PO-E2E-024` | Điều hướng từ bảng: click Mã PO -> `/purchase/purchase-orders/:id`, nút Sửa -> `/:id/edit`, nút Nhận -> `/:id/receive`, nút Lập PO -> `/create` | Lớp 5: Navigation | P0 | Điều hướng chính xác cả 4 đích |

#### B2. Trang Lập / Chỉnh Sửa / Nhân Bản PO (`/purchase/purchase-orders/create` & `/:id/edit` — `025`–`048`)
| ID | Tên Test Case | Lớp Web Checklist | Ưu tiên | Kịch bản & Kết quả mong đợi |
|---|---|---|---|---|
| `TC-PO-E2E-025` | Trạng thái mặc định `/purchase/purchase-orders/create`: dấu `*` NCC/Kho, ngày dự kiến mặc định D+3, 0 sản phẩm, 2 nút Lưu bị `disabled` | Lớp 1: Default State | P0 | Đúng mặc định, nút `Lưu bản nháp` & `Lưu & Gửi Admin duyệt` disabled |
| `TC-PO-E2E-026` | Phím tắt `F2` tự động focus ô tìm SKU và mở dropdown danh mục kèm tồn khả dụng | Lớp 4: Keyboard | P1 | Focus đúng `.po-sku-search-input` & hiện `.po-sku-dropdown` |
| `TC-PO-E2E-027` | Tìm SKU theo mã/tên + bấm `Enter` thêm SKU đầu tiên vào bảng; bấm `Esc` đóng dropdown | Lớp 4: Keyboard | P0 | Thêm đúng SKU với `quickQty`, đóng dropdown |
| `TC-PO-E2E-028` | Chọn trùng SKU đang có trong bảng -> tự động cộng dồn số lượng + hiện toast info + chip `Đã có: ...` | Lớp 2: Merge Logic | P0 | Không sinh dòng trùng, tổng SL cộng dồn chuẩn |
| `TC-PO-E2E-029` | Ô `SL thêm` (quickQty): nhập `5` -> thêm SKU lấy SL=5; nhập `0`/`-3` tự kẹp min=1 | Lớp 3: BVA | P1 | Đúng biên min=1 |
| `TC-PO-E2E-030` | Drawer `Gợi ý hàng sắp hết (< 20)`: mở drawer, tích chọn / bỏ chọn checkbox qua `<label>`, sửa SL đề xuất, bấm đưa vào đơn | Lớp 4: Bulk Action | P0 | Thêm hàng loạt SKU đã chọn vào bảng |
| `TC-PO-E2E-031` | Drawer `Gợi ý hàng sắp hết`: bỏ chọn tất cả rồi bấm `Đưa 0 SKU vào đơn` -> cảnh báo toast warning | Lớp 2: Edge Case | P1 | Hiện toast `"Vui lòng chọn ít nhất 1 SKU"` |
| `TC-PO-E2E-032` | Stepper số lượng `-` / `+` trên dòng hàng (không giảm dưới 1) & tính lại thành tiền/trọng lượng realtime | Lớp 1/3: Controls/BVA | P0 | Tổng tiền & trọng lượng cập nhật ngay |
| `TC-PO-E2E-033` | Nhập đơn giá lệch > 15% so với `basePrice` -> hiện cảnh báo `Lệch giá chuẩn` & bấm nút khôi phục giá chuẩn | Lớp 2: White-box Rule | P1 | Hiện `.price-deviation-warn`, bấm khôi phục về đúng `basePrice` |
| `TC-PO-E2E-034` | Bấm nút Xóa dòng (`Trash2`) xóa đúng SKU; xóa hết trả về empty state & khóa lại 2 nút Lưu | Lớp 1/4: CRUD UI | P1 | Empty state hiện lại, nút Lưu disabled |
| `TC-PO-E2E-035` | 3 nút chọn nhanh ngày dự kiến (`+1 ngày`, `D+3 (Chuẩn)`, `+7 ngày`) cập nhật đúng `<input type="date">` | Lớp 1: Presets | P1 | Giá trị date khớp ISO `+1`/`+3`/`+7` ngày |
| `TC-PO-E2E-036` | Hiển thị hộp `Tự động bù trừ Thu hồi Khuyến mãi` khi NPP có số dư KM tiền & hàng 0đ -> tính đúng `Thực thanh toán NCC dự kiến` | Lớp 2: Business Math | P0 | Trừ hàng KM 0đ trước, trừ tiền KM sau, `estPayable >= 0` |
| `TC-PO-E2E-037` | Decision Table Validate Lưu nháp: bỏ trống Kho nhận hàng hoặc nhập SL dòng = `0` / giá = `-1000` -> báo lỗi `.po-form-alert.error` không gọi POST | Lớp 2/3: Decision Table | P0 | Bị chặn, 0 API POST |
| `TC-PO-E2E-038` | Lưu bản nháp (`submitImmediately: false`) hợp lệ (mock POST) + Double-Click Guard -> điều hướng sang `/purchase/purchase-orders/:id` | Lớp 4/5: Submit/Double-Click | P0 | Chỉ gọi 1 POST với `submitImmediately: false` |
| `TC-PO-E2E-039` | Decision Table Lưu & Gửi duyệt #1: bỏ trống Nhà cung cấp -> toast warning, không mở ConfirmDialog, không gọi POST | Lớp 2: Decision Table | P0 | Hiện toast `"Vui lòng chọn Nhà cung cấp..."` |
| `TC-PO-E2E-040` | Decision Table Lưu & Gửi duyệt #2: đủ dữ liệu -> ConfirmDialog nhánh `Hủy bỏ` (0 POST) vs `Gửi Admin duyệt đặt` (mock POST `submitImmediately: true`) | Lớp 2/4: Decision Table | P0 | Hủy = 0 POST; Xác nhận = 1 POST & redirect detail |
| `TC-PO-E2E-041` | Rời trang khi đã có mặt hàng chưa lưu (`Hủy bỏ` / `ArrowLeft`) -> hiện ConfirmDialog: chọn ở lại vs rời sang `/purchase/purchase-orders` | Lớp 4: Unsaved Guard | P1 | Đúng 2 nhánh ở lại & rời trang |
| `TC-PO-E2E-042` | Chế độ Chỉnh sửa PO `DRAFT` (`/:id/edit`): nạp sẵn NCC, Kho, Ngày, Ghi chú, các dòng SKU; bấm Lưu gọi `PATCH /purchase-orders/:id` | Lớp 5: Edit Flow | P0 | Gọi đúng PATCH thay vì POST |
| `TC-PO-E2E-043` | Chế độ Chỉnh sửa PO `REJECTED` (`/:id/edit`): cho phép sửa & gửi duyệt lại; kiểm tra nhãn trạng thái KHÔNG hiển thị raw English `"REJECTED"` | Lớp 1/2: White-box Bug | P1 | Bắt bug raw `"REJECTED"` tại `PurchaseOrderFormPage.jsx:277` |
| `TC-PO-E2E-044` | Chế độ Chỉnh sửa PO đã khóa (`WAITING_RECEIVE` / `COMPLETED`): hiện banner lỗi khóa, ẩn thanh thêm SKU, disable toàn bộ input & ẩn 2 nút Lưu | Lớp 2: Locked State | P0 | Toàn bộ form read-only, hiện link `"Xem chi tiết đơn →"` |
| `TC-PO-E2E-045` | Chế độ Nhân bản (`/purchase/purchase-orders/create?duplicateFrom=901`): nạp sẵn dòng hàng, ghi chú `"Nhân bản từ đơn ..."`, ngày reset D+3, lưu gọi POST mới | Lớp 5: Duplicate Flow | P1 | Tiêu đề `Lập Đơn mua mới (Nhân bản)`, gọi POST |
| `TC-PO-E2E-046` | Kiểm tra nội dung Callout D+3 đồng nhất quy trình duyệt 2 cấp (KHÔNG ghi cũ `"Khi bấm Lưu & Gửi NCC, hệ thống sẽ lập ngay..."`) | Lớp 1: UI Copy Bug | P2 | Bắt bug copy lỗi thời `PurchaseOrderFormPage.jsx:832` |
| `TC-PO-E2E-047` | Chống XSS trong ô Ghi chú & ô tìm kiếm SKU trên trang Lập PO | Lớp 3: Security XSS | P1 | 0 XSS dialog |
| `TC-PO-E2E-048` | HQ Admin ở chế độ `ALL` mở `/purchase/purchase-orders/create` — API `/replenishment-suggestions` không được trả HTTP 500 | Lớp 6: Multi-NPP Bug | P0 | Bắt bug `BigInt("ALL")` crash 500 |

#### B3. Chi Tiết Đơn Đặt Hàng Mua (`/purchase/purchase-orders/:id` — `049`–`070`)
| ID | Tên Test Case | Lớp Web Checklist | Ưu tiên | Kịch bản & Kết quả mong đợi |
|---|---|---|---|---|
| `TC-PO-E2E-049` | Trạng thái mặc định trang chi tiết: header mã PO/NCC/badge, 4 accordion mở sẵn, bảng dòng hàng, sidebar audit trail | Lớp 1: Default State | P0 | Đủ thông tin tổng quan & sidebar |
| `TC-PO-E2E-050` | Đóng/mở 4 Accordion (`Thông tin & Trạng thái`, `Nhà cung cấp`, `Danh sách mặt hàng`, `Additional Info`) | Lớp 4: Interactive UI | P2 | Class `expanded` toggle chính xác |
| `TC-PO-E2E-051` | Hiển thị khấu trừ thu hồi KM trên trang chi tiết: dòng bù hàng KM 0đ trên từng SKU, dòng trừ tiền/hàng KM ở footer & dòng `Bằng chữ` tiếng Việt | Lớp 2: Financial UI | P0 | Tính đúng `Thực thanh toán Nhà cung cấp` & đọc số bằng chữ |
| `TC-PO-E2E-052` | Trạng thái `DRAFT`: hiển thị nút `Chỉnh sửa`, `Gửi Admin duyệt đặt`, `Hủy đơn`, `Nhân bản`, `In chứng từ`; ẩn `Nhận hàng` & `Duyệt` | Lớp 2: State Matrix | P0 | Đúng bộ nút |
| `TC-PO-E2E-053` | Trạng thái `PENDING_APPROVAL` — `ACCOUNTANT` chỉ thấy `Hủy đơn` (ẩn `Phê duyệt`/`Không duyệt`); `ADMIN` thấy đủ `Phê duyệt & Đặt hàng` + `Không duyệt` | Lớp 2/6: RBAC State | P0 | Phân quyền nút chuẩn xác |
| `TC-PO-E2E-054` | Trạng thái `WAITING_RECEIVE`: hiện `Nhận hàng nhập kho` & `Hủy đơn`, ẩn `Chỉnh sửa`/`Gửi duyệt` | Lớp 2: State Matrix | P0 | Đúng bộ nút |
| `TC-PO-E2E-055` | Trạng thái `PARTIALLY_RECEIVED`: hiện `Tiếp tục nhận đợt tiếp` & `Đóng đơn thiếu`, ẩn `Hủy đơn` | Lớp 2: State Matrix | P0 | Đúng bộ nút |
| `TC-PO-E2E-056` | Trạng thái `REJECTED`: hiện banner đỏ lý do từ chối + tên Admin, nút `Chỉnh sửa` & `Gửi Admin duyệt lại` | Lớp 2: State Matrix | P0 | Banner chứa đúng `rejectionReason` |
| `TC-PO-E2E-057` | Trạng thái `COMPLETED` & `CANCELLED`: hiện `closeReason` / `cancelReason`, ẩn toàn bộ nút mutation | Lớp 2: State Matrix | P1 | Chỉ còn `Nhân bản` & `In chứng từ` |
| `TC-PO-E2E-058` | Gửi duyệt từ trang chi tiết (`DRAFT`): ConfirmDialog nhánh Hủy (0 API) vs Gửi duyệt (mock PATCH `/send`) | Lớp 4: Confirm/Cancel | P0 | Đúng 2 nhánh |
| `TC-PO-E2E-059` | ADMIN Phê duyệt từ trang chi tiết (`PENDING_APPROVAL`): ConfirmDialog nhánh Hủy vs Phê duyệt (mock PATCH `/approve`) | Lớp 4: Confirm/Cancel | P0 | Đúng 2 nhánh |
| `TC-PO-E2E-060` | ADMIN Không duyệt (`REJECT`) từ trang chi tiết mở `CancelCloseModal`, gửi lý do (mock PATCH `/reject`) | Lớp 4: Modal Flow | P0 | Gọi đúng `/reject` |
| `TC-PO-E2E-061` | Hủy đơn (`CANCEL`) & Đóng đơn thiếu (`CLOSE`) từ trang chi tiết qua `CancelCloseModal` | Lớp 4: Modal Flow | P0 | Gọi đúng `/cancel` và `/close-partial` |
| `TC-PO-E2E-062` | Tab `Liên kết (Connections)`: hiển thị thẻ Chuyến xe `INBOUND`, bảng lịch sử Giao dịch nhập kho (IN) với Số lô/NSX/HSD/Vị trí/SL & nút điều hướng | Lớp 1/5: Connections | P0 | Hiển thị đủ giao dịch IN, nút chuyển đúng route |
| `TC-PO-E2E-063` | Nút `Nhân bản` chuyển tới `/purchase/purchase-orders/create?duplicateFrom=:id`; nút `Nhận hàng` chuyển tới `/:id/receive`; nút `Chỉnh sửa` chuyển tới `/:id/edit` | Lớp 5: Navigation | P1 | Đúng 3 URL đích |
| `TC-PO-E2E-064` | Nút `In chứng từ` (topbar & sidebar) mở `PrintPurchaseOrderModal`; nút Yêu thích (Heart) toggle class `favorite` | Lớp 4: UI Controls | P2 | Modal mở & Heart toggle |
| `TC-PO-E2E-065` | Nút `Sao chép liên kết` trên sidebar hiển thị toast thành công | Lớp 4: Clipboard | P2 | Hiện toast `"Đã sao chép liên kết chứng từ"` |
| `TC-PO-E2E-066` | Khung Bình luận (Comments): trống -> nút `Gửi` disabled; gửi bình luận hợp lệ hiện bubble; kiểm tra XSS không thực thi | Lớp 3/4: Form/XSS | P1 | Nút disabled khi rỗng, XSS escape |
| `TC-PO-E2E-067` | Khung Bình luận (Comments) — Kiểm tra khi `ACCOUNTANT` bình luận KHÔNG được hardcode tác giả `"Administrator"` | Lớp 1: White-box Bug | P2 | Bắt bug `author: 'Administrator'` (`PurchaseOrderDetail.jsx:141`) |
| `TC-PO-E2E-068` | Kiểm tra ngôn ngữ đồng nhất tiếng Việt trên trang chi tiết (KHÔNG trộn `"Printing Settings & Additional Info"`, `"created this document"`) | Lớp 1: UI Consistency | P2 | Bắt bug trộn tiếng Anh chưa dịch |
| `TC-PO-E2E-069` | Timeline `Lịch sử xử lý chứng từ` hiển thị đầy đủ các bản ghi `statusHistory` (từ/sang trạng thái, ghi chú, người thao tác) | Lớp 1: Audit Trail | P1 | Đủ mốc lịch sử |
| `TC-PO-E2E-070` | Mở `/purchase/purchase-orders/999999999` (404) hiện `.error-banner` & link `Quay lại danh sách đơn mua` | Lớp 6: Error State | P1 | Không crash, link quay lại hoạt động |

#### B4. Nhận Hàng PO (`/purchase/purchase-orders/:id/receive`) & Nhập Kho Chuyến Xe (`/purchase/receiving` & `/:tripId` — `071`–`092`)
| ID | Tên Test Case | Lớp Web Checklist | Ưu tiên | Kịch bản & Kết quả mong đợi |
|---|---|---|---|---|
| `TC-PO-E2E-071` | `/purchase/purchase-orders/:id/receive` (WAITING_RECEIVE) — Default State: điền sẵn `quantityRemaining`, mã lô `LOT-SKU-...`, NSX hôm nay, HSD +1 năm, vị trí `KHO-A1`, badge `Đủ` | Lớp 1: Default State | P0 | Đủ 4 meta cards & prefill chuẩn |
| `TC-PO-E2E-072` | Tách lô (`+`) tạo dòng `Lô tách` hậu tố `-B`, gộp tính đối chiếu với dòng gốc; bấm `Trash` xóa dòng tách | Lớp 2/4: Split Lot | P0 | Tổng `SL nhận` cộng gộp 2 lô đúng |
| `TC-PO-E2E-073` | Đối chiếu realtime: nhập nhỏ hơn (`Thiếu X`) & nhập lớn hơn (`Thừa +X`) -> hiện banner vàng cảnh báo chênh lệch `.po-receive-warning-banner` | Lớp 2: Realtime Diff | P0 | Badge & banner cập nhật tức thì |
| `TC-PO-E2E-074` | Nút `Nhận đủ phần còn lại` khôi phục lại giá trị ban đầu & xóa lỗi cũ | Lớp 4: Reset | P1 | Reset sạch dòng tách & số lượng |
| `TC-PO-E2E-075` | Decision Table Submit PO Receive #1: tất cả SL = `0` -> lỗi `"Vui lòng nhập số lượng nhận > 0"`; xóa Số lô -> lỗi `"thiếu thông tin số lô"` | Lớp 2: Decision Table | P0 | Chặn submit, 0 API POST |
| `TC-PO-E2E-076` | Decision Table Submit PO Receive #2: `HSD <= NSX` -> chặn lỗi `"Hạn sử dụng phải lớn hơn Ngày sản xuất"` | Lớp 2/3: Date BVA | P0 | Chặn submit, 0 API POST |
| `TC-PO-E2E-077` | Decision Table Submit PO Receive #3: nhập SL âm (`-5`) phải bị chặn cảnh báo rõ ràng (không bỏ qua âm thầm) | Lớp 3: Negative BVA | P1 | Bắt bug `min="0"` & silent filter |
| `TC-PO-E2E-078` | Decision Table Submit PO Receive #4: hợp lệ (gồm cả 2 lô tách) -> mock POST `/receive` + Double-Click Guard -> toast & redirect về `/purchase/purchase-orders/:id` | Lớp 4/5: Combined E2E | P0 | Đúng payload `items`, chỉ gọi 1 POST |
| `TC-PO-E2E-079` | Mở `/purchase/purchase-orders/:id/receive` với trạng thái `COMPLETED` & `DRAFT`: hiện `.po-receive-blocked-banner`, khóa input, ẩn nút xác nhận; kiểm tra nhãn tiếng Việt cho `DRAFT` (bắt bug raw `"DRAFT"`!) | Lớp 2: Locked/Enum Bug | P1 | Khóa đúng + bắt bug thiếu `STATUS_META.DRAFT` |
| `TC-PO-E2E-080` | `/purchase/purchase-orders/999999999/receive` (404) hiện `.po-receive-state-box.is-error` & link quay lại | Lớp 6: Error State | P1 | Hiện lỗi sạch |
| `TC-PO-E2E-081` | Chống XSS trong ô Số lô, Vị trí kho & Ghi chú đợt nhận hàng | Lớp 3: Security XSS | P1 | 0 XSS dialog |
| `TC-PO-E2E-082` | `/purchase/receiving` — Default State: banner quy trình D+3, 3 KPI cards, bộ lọc tìm kiếm/ngày/trạng thái, bảng 8 cột | Lớp 1: Default State | P0 | Hiển thị đúng cấu trúc |
| `TC-PO-E2E-083` | `/purchase/receiving` — Bộ lọc `search`, `dateFilter` (`TODAY_AND_PAST`/`TODAY`/`FUTURE`/`ALL`), `status` (`ALL`/`SHIPPING`/`COMPLETED`) & nút `Đặt lại` | Lớp 1/4: Filters | P0 | Request gửi đúng query params |
| `TC-PO-E2E-084` | `/purchase/receiving` — Hiển thị chuyến đến hạn (`.row-due`, tag `Đến hạn nhận (D+3)`, nút `Tiến hành nhập kho`) vs chuyến `COMPLETED` (`Xem phiếu nhập`) | Lớp 2: Display Logic | P1 | Khác biệt rõ giữa `SHIPPING` và `COMPLETED` |
| `TC-PO-E2E-085` | `/purchase/receiving` — Kiểm tra KPI cards giữ số liệu toàn cục khi lọc sang `Đã hoàn tất nhập kho` (bắt bug tính KPI từ trang đang lọc!) | Lớp 2: White-box Bug | P1 | Bắt bug `dueCount` tụt về 0 khi bấm card `COMPLETED` |
| `TC-PO-E2E-086` | `/purchase/receiving` — Empty State, Error HTTP 500 & Phân trang (`total=30`) | Lớp 4/6: States | P1 | Đủ trạng thái rỗng/lỗi/phân trang |
| `TC-PO-E2E-087` | `/purchase/receiving/:tripId` — Default State: hiện mã chuyến & PO, bảng sản phẩm đa PO, tính `Giá trị nhập đợt này` realtime | Lớp 1/2: Default/Math | P0 | Tổng tiền đợt nhập tính chính xác |
| `TC-PO-E2E-088` | `/purchase/receiving/:tripId` — Tách lô (`+`), xóa lô tách (`Trash`), nhập vượt SL đặt hiện banner `Cảnh báo vượt số lượng đặt` & nút `Điền đủ phần còn lại` | Lớp 2/4: Split/Over | P0 | Banner vượt SL hiển thị & reset hoạt động |
| `TC-PO-E2E-089` | `/purchase/receiving/:tripId` — Decision Table Submit: `totalReceiveNow=0` disable nút; thiếu Số lô báo lỗi; `HSD <= NSX` báo lỗi | Lớp 2: Decision Table | P0 | Chặn đủ 3 nhánh lỗi |
| `TC-PO-E2E-090` | `/purchase/receiving/:tripId` — Kiểm tra trường `Hạn dùng *`: xóa trống `expDate` phải bị chặn client (bắt bug không validate `expDate` trống dù có dấu `*`!) | Lớp 1/2: Validation Bug | P1 | Bắt bug thiếu kiểm tra `expDate` bắt buộc |
| `TC-PO-E2E-091` | `/purchase/receiving/:tripId` — Submit nhập kho chuyến xe hợp lệ (mock POST `/receive`) + Double-Click Guard -> toast & redirect `/purchase/receiving` | Lớp 4/5: Combined E2E | P0 | Payload đúng `receivedItems`, chỉ 1 POST |
| `TC-PO-E2E-092` | `/purchase/receiving/:tripId` — Chuyến đã `COMPLETED` khóa toàn bộ input, ẩn nút xác nhận/cột tách lô; tripId `999999999` (404) hiện màn lỗi | Lớp 2/6: Locked/404 | P1 | Read-only sạch & 404 an toàn |

#### B5. Phân Quyền RBAC 5 Vai Trò, Cách Ly Đa NPP, Trình Duyệt & Responsive (`093`–`104`)
| ID | Tên Test Case | Lớp Web Checklist | Ưu tiên | Kịch bản & Kết quả mong đợi |
|---|---|---|---|---|
| `TC-PO-E2E-093` | RBAC: `DRIVER` bị chặn trên toàn bộ 6 route Mua hàng & Nhập kho | Lớp 6: RBAC | P0 | Không render nội dung cả 6 trang |
| `TC-PO-E2E-094` | RBAC: `SALES` bị chặn trên toàn bộ 6 route Mua hàng & Nhập kho | Lớp 6: RBAC | P0 | Không render nội dung cả 6 trang |
| `TC-PO-E2E-095` | RBAC: `WAREHOUSE_KEEPER` bị chặn trên `/purchase/purchase-orders/create` & `/:id/edit` (thiếu `purchase_orders:create`), được phép vào `/purchase/receiving` | Lớp 6: RBAC | P0 | Đúng quyền route `App.jsx` |
| `TC-PO-E2E-096` | RBAC UI Leak: `WAREHOUSE_KEEPER` mở `/purchase/purchase-orders` KHÔNG được lộ nút `Lập Đơn đặt hàng mua` | Lớp 6: RBAC Bug | P1 | Bắt bug `PurchaseOrderList.jsx` lộ nút tạo PO cho Thủ kho |
| `TC-PO-E2E-097` | RBAC: `ACCOUNTANT` được truy cập đầy đủ `/purchase/purchase-orders`, `/create`, `/receiving` nhưng ẩn nút duyệt/từ chối của Admin | Lớp 6: RBAC | P0 | Đúng phạm vi Kế toán |
| `TC-PO-E2E-098` | Multi-NPP Isolation: `kt_kf1292` (NPP 2) mở `/purchase/purchase-orders` chỉ thấy dữ liệu NPP 2 (request gửi `distributorId=2`, không trộn PO NPP 1) | Lớp 6: Multi-NPP | P0 | URL API chứa `distributorId=2`, không lộ PO NPP 1 |
| `TC-PO-E2E-099` | Combined E2E Staging thật: `ACCOUNTANT` mở `/purchase/purchase-orders` -> click PO đầu tiên -> xem tab Liên kết -> quay lại danh sách | Lớp 5: Combined E2E | P0 | Luồng đầu cuối trên dữ liệu thật không lỗi JS |
| `TC-PO-E2E-100` | Combined E2E: Từ `/purchase/receiving` bấm `Tiến hành nhập kho` -> `/purchase/receiving/:tripId` -> bấm `Quay lại danh sách` | Lớp 5: Combined E2E | P1 | Luồng nhập kho liên trang mượt mà |
| `TC-PO-E2E-101` | Browser Actions: F5 Reload trên `/purchase/purchase-orders`, `/create`, `/receiving` giữ phiên đăng nhập ổn định | Lớp 4: Browser Actions | P1 | Không đá về `/login`, không trắng trang |
| `TC-PO-E2E-102` | Browser Actions: Nút Back / Forward trình duyệt giữa `/purchase/purchase-orders` <-> `/purchase/purchase-orders/:id` | Lớp 4: Browser Actions | P1 | Điều hướng lịch sử chính xác |
| `TC-PO-E2E-103` | Browser Actions: Xóa `localStorage` & cookies trên `/purchase/purchase-orders` rồi F5 -> chuyển về `/login` | Lớp 4/6: Session Loss | P1 | Redirect `/login` an toàn |
| `TC-PO-E2E-104` | Responsive Viewport Desktop (`1440x900`) & Mobile (`375x812`) trên `/purchase/purchase-orders` & `/purchase/receiving` (kiểm tra layout không vỡ/tràn ngang nghiêm trọng) | Lớp 1: Responsive | P2 | `scrollWidth <= clientWidth + 40`, không mất thanh điều hướng |

---

## Bước 3 & Bước 4: Đánh Giá Độ Chi Tiết & Độ Bao Phủ (2 Vòng Tự Rà Soát)

### Vòng 1 — Rà soát lỗ hổng:
- **Kiểm tra API (16 endpoints):** Đã phủ 100% 16/16 endpoint + alias `/purchase/orders`, phân quyền 6 vai trò, cách ly đa NPP (IDOR đọc + ghi + export + trips), kiểm tra biên `BigInt("abc")`, `BigInt("ALL")`, `Invalid Date`, `Invalid Enum`, `page=0&limit=-5`, validation ngày NSX/HSD/số âm.
- **Điểm phát hiện cần bổ sung sau Vòng 1:**
  1. Kiểm tra `CancelCloseModal` có gọi đúng 3 API (`cancel`, `reject`, `close-partial`) và verify lỗi 400/500 từ backend không đóng modal -> Đã tách rõ `TC-PO-E2E-013..018`.
  2. Kiểm tra `PurchaseOrderFormPage` khi `ADMIN` ở chế độ `ALL` (bắt bug `BigInt("ALL")` crash 500 khi nạp tồn gợi ý) -> Đã thêm `TC-PO-E2E-048`.
  3. Kiểm tra `PurchaseOrderReceivePage` khi mở PO `DRAFT`/`PENDING_APPROVAL` (bắt bug raw enum `STATUS_META`) và kiểm tra `PurchaseTripReceivePage` bỏ trống `expDate` dù có dấu `*` -> Đã thêm `TC-PO-E2E-079` & `TC-PO-E2E-090`.
  4. Kiểm tra tính toàn cục của KPI cards trên `/purchase/receiving` -> Đã thêm `TC-PO-E2E-085`.

### Vòng 2 — Đánh giá mức độ sẵn sàng:
- **Độ phủ chức năng & nghiệp vụ:** 100% luồng duyệt 2 cấp (`DRAFT -> PENDING_APPROVAL -> WAITING_RECEIVE -> PARTIALLY_RECEIVED -> COMPLETED / REJECTED / CANCELLED`), bù trừ thu hồi khuyến mãi (tiền & hàng 0đ), tách lô nhận hàng, nhập kho chuyến xe D+3, in chứng từ, xuất Excel.
- **Độ phủ 6 lớp Checklist Anh Tester:** Đầy đủ cả 6 lớp (Default State, Decision Table, BVA/Null/Spaces/XSS, Keyboard/Confirm/Double-Click/Print/Export/Browser, Combined E2E, RBAC/Multi-NPP/Error).
- **Tính độc lập & An toàn Staging:** Mỗi TC độc lập nguyên tử; API chỉ dùng GET read-only + Negative/RBAC/IDOR không tạo dữ liệu rác; E2E mock toàn bộ hành động ghi/duyệt/hủy/nhập kho.
- **Kết luận Bước 4:** **ĐẠT** — Sẵn sàng chuyển sang Bước 5 (Playwright Automation).

---

## Bước 5: Kết Quả Tự Động Hóa Playwright Trên Staging

- **Tổng số script tự động hóa:** **152 Test Cases** (`48 API` + `104 E2E`) trong **8 file spec** dưới [playwright.batch-006.config.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright.batch-006.config.ts).
- **Kết quả chạy Staging:** **109 PASS / 43 FAIL / 0 SKIP** (`71.71%`) — gồm **17/48 API PASS** (`31` lỗi sản phẩm thật) và **92/104 E2E PASS** (`12` lỗi sản phẩm thật), **`0` false positives**, **`0` skipped**.
- **Tổng hợp lỗi phát hiện:** **15 nhóm lỗi** (`2 CRITICAL`, `4 HIGH`, `6 MEDIUM`, `3 LOW`) chi tiết tại [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/bugs.md) và [report.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/report.md).

