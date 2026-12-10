# BATCH-008 — Thiết Kế Test Cases Module 9: Giao Nhận, Chuyến Xe & Xuất Kho Thủ Kho (`Delivery Trips & Warehouse Delivery`)

## Bước 1: Phân Tích Mã Nguồn & Giao Diện Staging (White-Box + Black-Box Audit)

### 1.1. Phạm vi Module (`BATCH-008`)
- **Backend API (`backend/src/modules/delivery/`):**
  - `DeliveryController` (`@Controller(['delivery', 'delivery-trips'])` — 16 endpoints):
    - `GET /delivery-trips` (alias `GET /delivery`): danh sách chuyến xe phân trang & lọc (`status`, `tripType`, `warehouseId`, `search`, `page`, `limit`).
    - `POST /delivery-trips`: khởi tạo chuyến xe OUTBOUND (`WAITING_CONFIRM`).
    - `GET /delivery-trips/dispatchable-orders`: đơn `ALLOCATED` chưa xếp xe.
    - `GET /delivery-trips/drivers/availability`: trạng thái tài xế rảnh/chờ xuất/đang giao (`AVAILABLE | WAITING_SHIP | SHIPPING`).
    - `GET /delivery-trips/optimizer/health`: kiểm tra kết nối VRP Engine (Google OR-Tools).
    - `POST /delivery-trips/auto-dispatch/preview`: chạy gợi ý điều phối nhiều xe CVRP.
    - `POST /delivery-trips/auto-dispatch/apply`: áp dụng phương án CVRP tạo hàng loạt chuyến.
    - `GET /delivery-trips/batch?ids=1,2`: lấy nhiều chuyến xe để in gộp RPT002.
    - `GET /delivery-trips/:id`: chi tiết chuyến xe + đơn hàng + lô FEFO + summary tài chính COD.
    - `GET /delivery-trips/:id/manifest`: bảng kê bốc hàng theo số lô (`cargoByLot` & `retailerStops`).
    - `GET /delivery-trips/:id/map`: dữ liệu bản đồ lộ trình & tọa độ GPS.
    - `POST /delivery-trips/:id/optimize-route`: tối ưu thứ tự điểm giao (TSP).
    - `GET /delivery-trips/:id/return-summary`: tổng hợp hàng rớt & quyết toán COD.
    - `POST /delivery-trips/:id/dispatch-orders`: xếp đơn `ALLOCATED` lên xe (kiểm tra tải trọng ≤ 110%).
    - `POST /delivery-trips/:id/remove-order`: gỡ đơn khỏi xe.
    - `POST /delivery-trips/:id/confirm-delivery`: xác nhận kết quả giao tại điểm (`DELIVERED_FULL | DELIVERED_PARTIAL | DELIVERY_FAILED`, tự tính lại KM & thu hồi quà tặng khi giao thiếu, trừ tồn kho & auto-complete chuyến).
    - `POST /delivery-trips/:id/close-trip`: hạ tải hàng rớt & chốt tiền COD đóng chuyến (`COMPLETED -> CLOSED`).
    - `PATCH /delivery-trips/:id/status`: chuyển trạng thái chuyến (`WAITING_CONFIRM -> WAITING_SHIP -> SHIPPING -> COMPLETED / CANCELLED`) + gửi thông báo.
- **Frontend Routes (`frontend/src/App.jsx`):**
  - `/logistics/delivery-trips` & `/logistics/trips` (`DeliveryTripList` — yêu cầu `delivery_trips:view`).
  - `/sales/delivery-trips` (redirect sang `/logistics/delivery-trips`).
  - `/logistics/delivery-trips/:id` (`DeliveryTripDetail` — yêu cầu `delivery_trips:view`).
  - Modals: `CreateTripModal`, `AutoDispatchCvrpModal`, `BatchPrintRPT002Modal`, `TripDispatchConsoleModal`, `TripReportPrintModal` (`RPT002`/`RPT004`/`RPT006`), `ConfirmDeliveryModal`, `TripClosingModal`.
  - Không gian Thủ kho (`allowedRoles: ['WAREHOUSE_KEEPER', 'ADMIN']`):
    - `/warehouse` (`WarehouseDashboard`)
    - `/warehouse/delivery` (`WarehouseDeliveryList`)
    - `/warehouse/delivery/:id` (`WarehouseDeliveryDetail`)
    - `/warehouse/notifications` (`WarehouseNotifications`)

### 1.2. Các Lỗ Hổng & Bất Đồng Bộ Phát Hiện Từ White-Box Audit
1. **CRITICAL — Thiếu hoàn toàn `@Roles()` / `@RequirePermissions()` trên TOÀN BỘ 16 endpoint `DeliveryController` (`delivery.controller.ts`):** Mọi user đã đăng nhập (kể cả `SALES` không có quyền `delivery_trips:view`, hay `DRIVER` không có `delivery_trips:dispatch`/`close`) đều gọi thẳng API đọc/tạo/xếp đơn/đổi trạng thái/đóng chuyến.
2. **CRITICAL — Multi-NPP IDOR trên TOÀN BỘ 16 endpoint `DeliveryController`:** Không đọc `@CurrentUser().distributorId`, mặc định `distributorId = 1` (thậm chí `optimizeTripRoute` mặc định `'ALL'`). `kt_kf1292` (NPP 2) xem/thao tác được chuyến xe, tài xế, đơn chờ xếp của NPP 1. `applyAutoDispatchCvrp` còn không lọc `dbOrders` theo `distributorId`!
3. **HIGH — Toàn bộ business errors trong `DeliveryTripService` ném `new Error(...)` thuần → HTTP `500 Internal Server Error`:** Thay vì `BadRequestException (400)` / `NotFoundException (404)`, các lỗi nghiệp vụ như không tìm thấy chuyến (`999999999`), sai trạng thái, `deliveryResult` không hợp lệ, `return-summary` không tồn tại đều trả `500`.
4. **HIGH — Crash HTTP `500` do parse `BigInt` / Pagination / Enum chưa validate:**
   - `GET /delivery-trips/drivers/availability?distributorId=ALL` → `BigInt("ALL")` crash `500` (`delivery-trip.service.ts:423`).
   - `id=abc`, `warehouseId=abc`, `ids=1,abc`, `page=0&limit=-5`, `status=INVALID_ENUM` → crash `500`.
   - `GET /delivery-trips/batch?ids=1,999999999` → throw `404` đánh sập toàn bộ batch thay vì bỏ qua ID không tồn tại.
   - `GET /delivery-trips/:id/manifest` (`999999999`) trả `200` rỗng (`null`), `GET /delivery-trips/:id/map` (`999999999`) trả `200` `{ stops: [], warehouseName: '' }` thay vì `404`.
5. **HIGH — `updateTripStatus` không có State Machine Guard & không validate `toStatus`:** Cho phép nhảy cóc trạng thái tùy ý hoặc gửi `status="INVALID"` gây Prisma 500; `closeDeliveryTrip` không chặn `codHandedOver < 0` hoặc `NaN`.
6. **HIGH — Frontend Hardcode `distributorId = 1` & `changedById = 1`:**
   - `DeliveryTripList.jsx:76` (`getDriverAvailability(1)`), `CreateTripModal.jsx:54,55,153` (`getWarehouses(1)`, `getDriverAvailability(1)`, `distributorId: 1`).
   - `ConfirmDeliveryModal.jsx:205`, `TripClosingModal.jsx:119`, `TripDispatchConsoleModal.jsx:125` hardcode `changedById: 1` / `closedById: 1`.
   - `WarehouseDeliveryList.jsx:18` & `WarehouseDeliveryDetail.jsx:23` fallback `user?.distributorId || 1` bỏ qua Distributor Switcher của HQ Admin.
7. **HIGH — Frontend RBAC Leak trên `DeliveryTripList` & `DeliveryTripDetail`:** `DRIVER` và `WAREHOUSE_KEEPER` chỉ có `delivery_trips:view` (không có `delivery_trips:dispatch` / `delivery_trips:close`) nhưng vẫn thấy và bấm được nút **"Khởi Tạo Chuyến Xe"**, **"Điều Phối Tự Động (CVRP)"**, **"Bàn Điều Phối & Bốc Xếp"**, **"Hạ tải hàng rớt & Đóng chuyến"**.
8. **MEDIUM — KPI Cards sai lệch do tính từ mảng trang/tab hiện tại:**
   - `DeliveryTripList.jsx:95-97`: `waitingShipCount` đếm cả `WAITING_CONFIRM` + `WAITING_SHIP` nhưng bấm card chỉ lọc `WAITING_SHIP`; số liệu bị sai khi lọc hoặc nhiều trang.
   - `WarehouseDeliveryList.jsx:81-83`: đếm KPI từ mảng `trips` của tab hiện tại → khi ở tab `Chờ xuất kho`, KPI `Đang giao` và `Hoàn tất` luôn về `0`.
9. **MEDIUM — Hiển thị raw enum tiếng Anh & lộ lệnh nội bộ Windows:**
   - `DeliveryTripDetail.jsx:953` (`ord.status` = `ALLOCATED`/`SHIPPED`/`DELIVERED`), `TripDispatchConsoleModal.jsx:211,724`, `TripClosingModal.jsx:154`, `WarehouseDeliveryDetail.jsx:121` hiện raw enum tiếng Anh.
   - `AutoDispatchCvrpModal.jsx:688` hiện lộ lệnh local dev `.\vrp-engine\.venv\Scripts\uvicorn ...` trên giao diện Staging/Production.
   - `TripClosingModal.jsx:360` cho phép nhập `codHandedOver` âm (`-50000`) và bấm submit do thiếu JS check `< 0`.
10. **LOW — Thiếu phím `Esc` đóng modal trên toàn bộ 7 modal** (`CreateTripModal`, `AutoDispatchCvrpModal`, `BatchPrintRPT002Modal`, `TripDispatchConsoleModal`, `TripReportPrintModal`, `ConfirmDeliveryModal`, `TripClosingModal`).

---

## Bước 2: Danh Sách Test Cases Chi Tiết (`130 TCs`: `44 API` + `86 E2E`)

### Phần A: Kiểm Thử API (`44 TCs` — 100% An Toàn Dữ Liệu Staging, Không Ghi DB)

#### Nhóm A1: Read, Filter, Drivers, Optimizer Health, Manifest, Map, Return Summary & Batch (`TC-DLV-API-001`..`022`)
| ID | Tên Test Case | Loại | Ưu tiên | Điều kiện / Dữ liệu kiểm thử | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-DLV-API-001 | Từ chối `GET /delivery-trips` & `/dispatchable-orders` khi chưa đăng nhập | Security | P0 | Không gửi token | Trả HTTP `401` cho cả 2 endpoint |
| TC-DLV-API-002 | Từ chối `GET /delivery-trips/drivers/availability` & `/optimizer/health` khi chưa đăng nhập | Security | P0 | Không gửi token | Trả HTTP `401` cho cả 2 endpoint |
| TC-DLV-API-003 | `GET /delivery-trips` — ADMIN, ACCOUNTANT, WAREHOUSE_KEEPER, DRIVER đọc danh sách hợp lệ | Black-box | P0 | `distributorId=1&page=1&limit=10` | HTTP `200`, có `data[]`, `total`, `page`, `limit`, tải trọng `loadPercentage` |
| TC-DLV-API-004 | Alias `GET /delivery` hoạt động tương đương `GET /delivery-trips` | White-box | P1 | `GET /delivery?distributorId=1&limit=5` | HTTP `200`, cùng cấu trúc `data[]` & `total` |
| TC-DLV-API-005 | RBAC — `SALES` không có quyền `delivery_trips:view` phải bị chặn `403` trên `GET /delivery-trips` | Security | P0 | Token `NVBH001` (`SALES`) | HTTP `403` (phát hiện BUG thiếu `@RequirePermissions`) |
| TC-DLV-API-006 | CRITICAL IDOR — `kt_kf1292` (NPP 2) gọi `GET /delivery-trips` (mặc định hoặc `?distributorId=1`) không được thấy chuyến NPP 1 | Security | P0 | Token `kt_kf1292` | HTTP `403` hoặc chỉ trả chuyến NPP 2 (không lộ NPP 1) |
| TC-DLV-API-007 | Bộ lọc `GET /delivery-trips` theo `status`, `tripType=OUTBOUND/INBOUND`, `search` | Black-box | P1 | Lọc từng tiêu chí + tổ hợp | HTTP `200`, mọi phần tử khớp bộ lọc |
| TC-DLV-API-008 | BVA — `GET /delivery-trips` với `warehouseId=abc`, `distributorId=abc`, `status=INVALID`, `page=0&limit=-5` không crash `500` | BVA/White-box | P1 | Tham số biên & sai kiểu | Trả `400` hoặc `200` an toàn, KHÔNG trả `500` |
| TC-DLV-API-009 | `GET /delivery-trips/dispatchable-orders` — hợp lệ (`200`), `SALES`/`DRIVER` bị chặn (`403`), IDOR NPP 2 (`403`) | Security/BB | P0 | `distributorId=1` | `kt1` `200` mảng `data[]`; `SALES`/`DRIVER` `403`; `kt2` với `dist=1` `403` |
| TC-DLV-API-010 | BVA — `GET /delivery-trips/dispatchable-orders?warehouseId=abc` & `distributorId=ALL` không crash `500` | BVA | P1 | `warehouseId=abc` | Trả `400` cho `abc`, `200` cho `ALL` (không `500`) |
| TC-DLV-API-011 | `GET /delivery-trips/drivers/availability` — hợp lệ (`200`), `distributorId=ALL` không crash `500` (`BigInt("ALL")`) | White-box | P0 | `dist=1`, `dist=ALL` | `dist=1` `200` có `availabilityStatus`; `dist=ALL` không `500` |
| TC-DLV-API-012 | RBAC & IDOR `GET /delivery-trips/drivers/availability` — `SALES` (`403`), NPP 2 xem NPP 1 (`403`) | Security | P0 | `sales1`, `kt2` | Cả 2 bị chặn `403` |
| TC-DLV-API-013 | `GET /delivery-trips/optimizer/health` trả JSON chuẩn (`online`, `url`) & chặn `SALES` (`403`) | Black-box | P1 | `kt1` & `sales1` | `kt1` trả `200` có `online: boolean`; `sales1` trả `403` |
| TC-DLV-API-014 | `GET /delivery-trips/batch` — danh sách hợp lệ (`200`), `ids=""` (`200 []`), `ids=1,999999999` không sập, `ids=abc` (`400`) | White-box/BVA | P1 | Nhiều tổ hợp `ids` | Không trả `500`, không làm sập toàn bộ batch khi 1 ID thiếu |
| TC-DLV-API-015 | CRITICAL IDOR `GET /delivery-trips/batch?ids=<id1>&distributorId=1` bằng `kt_kf1292` (NPP 2) | Security | P0 | Token NPP 2 | Bị chặn `403` hoặc không trả chuyến NPP 1 |
| TC-DLV-API-016 | `GET /delivery-trips/:id` hợp lệ trả đủ `orders`, `summary`, `driver`, `warehouse` | Black-box | P0 | `sampleTripId` | HTTP `200`, đầy đủ trường chi tiết |
| TC-DLV-API-017 | `GET /delivery-trips/:id` — `999999999` trả `404`, `id=abc` trả `400` (không `500`) | BVA | P1 | `999999999`, `abc` | `404` và `400` |
| TC-DLV-API-018 | RBAC & IDOR `GET /delivery-trips/:id` — `SALES` (`403`) & NPP 2 xem chuyến NPP 1 (`403`) | Security | P0 | `sales1`, `kt2` | Bị chặn `403` |
| TC-DLV-API-019 | `GET /delivery-trips/:id/manifest` — hợp lệ (`200`), `999999999` phải trả `404` (không `200 null`), `abc` trả `400` | White-box | P1 | `sampleTripId`, `999999999`, `abc` | `200`, `404`, `400` |
| TC-DLV-API-020 | `GET /delivery-trips/:id/map` — hợp lệ (`200`), `999999999` phải trả `404` (không `200` rỗng), `abc` trả `400` | White-box | P1 | `sampleTripId`, `999999999`, `abc` | `200`, `404`, `400` |
| TC-DLV-API-021 | `GET /delivery-trips/:id/return-summary` — hợp lệ (`200`), `999999999` phải trả `404` (không `500` plain Error), `abc` trả `400` | White-box | P0 | `sampleTripId`, `999999999`, `abc` | `200`, `404` (không `500`), `400` |
| TC-DLV-API-022 | IDOR trên `/manifest`, `/map`, `/return-summary` — NPP 2 truy cập chuyến NPP 1 phải bị chặn `403` | Security | P0 | Token `kt_kf1292` | HTTP `403` trên cả 3 endpoint |

#### Nhóm A2: Workflow Mutations, CVRP/TSP, Delivery Confirm & Trip Closing (Negative / Validation / RBAC / IDOR — Zero DB Mutation, `TC-DLV-API-023`..`044`)
| ID | Tên Test Case | Loại | Ưu tiên | Điều kiện / Dữ liệu kiểm thử | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-DLV-API-023 | `POST /delivery-trips` — chưa đăng nhập (`401`) & thiếu `warehouseId` (`400`) | Security/BB | P0 | `{}` không `warehouseId` | `401` / `400` |
| TC-DLV-API-024 | `POST /delivery-trips` — RBAC: `SALES`, `DRIVER`, `WAREHOUSE_KEEPER` bị chặn `403` (payload an toàn thiếu `warehouseId`) | Security | P0 | Token 3 role không có `dispatch` | HTTP `403` trước khi chạy validation |
| TC-DLV-API-025 | `POST /delivery-trips` — BVA: `warehouseId="abc"`, `maxWeightKg=-500`, `expectedDeliveryDate="bad-date"` trả `400` (không `500`) | BVA | P1 | Payload lỗi an toàn | HTTP `400` (không `500`) |
| TC-DLV-API-026 | CRITICAL IDOR `POST /delivery-trips` — NPP 2 gửi `distributorId=1` (thiếu `warehouseId` an toàn) phải bị chặn `403` | Security | P0 | Token `kt_kf1292` | HTTP `403` |
| TC-DLV-API-027 | `POST /delivery-trips/:id/dispatch-orders` — RBAC: `SALES`, `DRIVER`, `WAREHOUSE_KEEPER` bị chặn `403` (safe `orderIds=[]`) | Security | P0 | `orderIds: []` | HTTP `403` |
| TC-DLV-API-028 | `POST /delivery-trips/:id/dispatch-orders` — `orderIds=[]` (`400`), `tripId=999999999` (`404`, không `500`), `tripId=abc` (`400`) | White-box/BVA | P0 | `orderIds=[]` & `orderIds=[999999999]` | `400`, `404` (không `500`), `400` |
| TC-DLV-API-029 | `POST /delivery-trips/:id/remove-order` — RBAC: `SALES`, `DRIVER` bị chặn `403` (safe thiếu `orderId`) | Security | P0 | `{}` | HTTP `403` |
| TC-DLV-API-030 | `POST /delivery-trips/:id/remove-order` — thiếu `orderId` (`400`), `999999999` (`404`, không `500`), `abc` (`400`) | White-box/BVA | P0 | `orderId=999999999`, `id=abc` | `400`, `404` (không `500`), `400` |
| TC-DLV-API-031 | `PATCH /delivery-trips/:id/status` — RBAC: `SALES` & `DRIVER` bị chặn `403` (safe thiếu `status`) | Security | P0 | `{}` | HTTP `403` |
| TC-DLV-API-032 | `PATCH /delivery-trips/:id/status` — thiếu `status` (`400`), `status="INVALID_ENUM"` (`400`, không `500`), `999999999` (`404`, không `500`) | White-box/BVA | P0 | Status rỗng/sai enum, trip 999999999 | `400`, `400`, `404` (không `500`) |
| TC-DLV-API-033 | `POST /delivery-trips/:id/confirm-delivery` — RBAC: `SALES` & `WAREHOUSE_KEEPER` bị chặn `403` (safe thiếu `orderId`) | Security | P0 | `{}` | HTTP `403` |
| TC-DLV-API-034 | `POST /delivery-trips/:id/confirm-delivery` — thiếu `orderId` (`400` không `500`), `deliveryResult="INVALID"` (`400` không `500`), `999999999` (`404` không `500`) | White-box/BVA | P0 | Payload negative an toàn | `400`, `400`, `404` (phát hiện BUG plain `new Error` -> 500) |
| TC-DLV-API-035 | CRITICAL IDOR `POST /delivery-trips/999999999/confirm-delivery` — NPP 2 gửi `distributorId=1` bị chặn `403` | Security | P0 | Token `kt_kf1292` | HTTP `403` |
| TC-DLV-API-036 | `POST /delivery-trips/:id/close-trip` — RBAC: `SALES`, `DRIVER`, `WAREHOUSE_KEEPER` bị chặn `403` (safe `999999999`) | Security | P0 | `tripId=999999999` | HTTP `403` |
| TC-DLV-API-037 | `POST /delivery-trips/:id/close-trip` — `999999999` trả `404` (không `500`), `abc` trả `400`, `codHandedOver=-1000` trả `400` | White-box/BVA | P0 | `999999999`, `abc`, `codHandedOver: -1000` | `404`, `400`, `400` (không `500`) |
| TC-DLV-API-038 | `POST /delivery-trips/:id/optimize-route` — RBAC: `SALES`, `DRIVER` bị chặn `403` (safe `999999999`) | Security | P0 | `tripId=999999999` | HTTP `403` |
| TC-DLV-API-039 | `POST /delivery-trips/:id/optimize-route` — `999999999` trả `404`, `abc` trả `400` (không `500`) | BVA | P1 | `999999999`, `abc` | `404`, `400` |
| TC-DLV-API-040 | `POST /delivery-trips/auto-dispatch/preview` — RBAC `SALES`/`DRIVER` (`403`) & `vehicles=[]` (`400`) | Security/BB | P0 | `vehicles: []` | `403` cho role sai; `400` cho `kt1` |
| TC-DLV-API-041 | `POST /delivery-trips/auto-dispatch/preview` — `orderIds=[999999999]` (`400`), `warehouseId="abc"` (`400` không `500`) | BVA | P1 | Dữ liệu không tồn tại / sai kiểu | HTTP `400`, không `500` |
| TC-DLV-API-042 | `POST /delivery-trips/auto-dispatch/apply` — RBAC `SALES`/`DRIVER`/`WAREHOUSE_KEEPER` (`403`) & thiếu `warehouseId`/`routes=[]` (`400`) | Security/BB | P0 | `{ routes: [] }` | `403` cho role sai; `400` cho `kt1` |
| TC-DLV-API-043 | `POST /delivery-trips/auto-dispatch/apply` — `routes` chứa `orderId=999999999` trả `400` (không `500`) & `warehouseId="abc"` trả `400` | White-box | P1 | `orderId: 999999999` | HTTP `400`, không tạo chuyến rác |
| TC-DLV-API-044 | CRITICAL IDOR `POST /delivery-trips/auto-dispatch/apply` — NPP 2 gửi `distributorId=1` (safe `routes=[]`) phải bị chặn `403` | Security | P0 | Token `kt_kf1292` | HTTP `403` |

---

### Phần B: Kiểm Thử E2E (`86 TCs` — 6 Lớp Checklist Anh Tester + Decision Tables + Mock 100% Thao Tác Ghi)

#### Nhóm B1: `delivery-trip-list.e2e.spec.ts` — Danh Sách Chuyến Xe, Bộ Lọc, KPI, Fleet Strip, Batch RPT002 & Modal Tạo Chuyến (`24 TCs`: `TC-DLV-E2E-001`..`024`)
- `TC-DLV-E2E-001`: Default State trang `/logistics/delivery-trips` — Header, nút "Điều Phối Tự Động (CVRP)" & "Khởi Tạo Chuyến Xe", Fleet Driver Strip, 4 KPI cards, 9 cột bảng.
- `TC-DLV-E2E-002`: Alias route `/logistics/trips` và redirect `/sales/delivery-trips` -> `/logistics/delivery-trips` hoạt động đúng.
- `TC-DLV-E2E-003`: Fleet Availability Strip hiển thị đúng tổng số tài xế, số Rảnh / Đang giao / Chờ xuất bến từ `/drivers/availability`.
- `TC-DLV-E2E-004`: Bộ lọc Search textbox — nhập mã chuyến / biển số / khoảng trắng đầu-cuối, reset trang về `page=1`.
- `TC-DLV-E2E-005`: Bộ lọc Trạng thái (6 trạng thái) & Loại chuyến (`OUTBOUND`/`INBOUND`) gửi đúng query params tới `/delivery-trips`.
- `TC-DLV-E2E-006`: Click 4 KPI cards chuyển bộ lọc trạng thái tương ứng & highlight `active`; kiểm tra bug KPI `Chờ xếp hàng` tính sai hoặc chỉ lọc `WAITING_SHIP` bỏ sót `WAITING_CONFIRM` (phát hiện BUG).
- `TC-DLV-E2E-007`: Chọn từng dòng & Chọn tất cả checkbox — xuất hiện nút `"In Tổng Hợp RPT002 (N chuyến)"`, bỏ chọn hết thì ẩn nút.
- `TC-DLV-E2E-008`: Bấm "In RPT002" 1 dòng và "In Tổng Hợp RPT002 (N chuyến)" mở `BatchPrintRPT002Modal` gọi `GET /delivery-trips/batch` & hiển thị bảng in A4.
- `TC-DLV-E2E-009`: `BatchPrintRPT002Modal` — xử lý API lỗi hiển thị trạng thái lỗi & nút Đóng hoạt động; kiểm tra phím `Esc` đóng modal (phát hiện BUG thiếu Esc).
- `TC-DLV-E2E-010`: Chống XSS trong ô tìm kiếm (`<script>alert('xss-dlv')</script>`) không thực thi script & không vỡ bảng; kiểm tra nút "Làm mới" gọi lại API.
- `TC-DLV-E2E-011`: Phân trang (Previous disabled ở trang 1, Next bật khi `total > limit`, chuyển trang gọi đúng `page=2`) & trạng thái rỗng/lỗi API 500.
- `TC-DLV-E2E-012`: `CreateTripModal` — Default State: dấu `*` bắt buộc, tự chọn kho đầu tiên, ngày mặc định `D+1`, tải trọng mặc định `1500 kg`, 6 preset tải trọng (`1 Tấn`..`5 Tấn`).
- `TC-DLV-E2E-013`: `CreateTripModal` — Driver Custom Picker: mở dropdown, tìm kiếm tài xế theo tên/SĐT/biển số, chuyển 3 tab (`Tất cả` / `Rảnh` / `Đang bận`), click outside đóng dropdown.
- `TC-DLV-E2E-014`: `CreateTripModal` — Chọn tài xế rảnh tự điền `licensePlate` & `maxWeightKg` (`Tự động theo tài xế`); chọn tài xế đang bận hiện cảnh báo `driver-collision-warning`; chọn "Chưa chỉ định" gỡ tài xế.
- `TC-DLV-E2E-015`: `CreateTripModal` — Click các nút Preset tải trọng (`1 Tấn`, `2.5 Tấn`, `5 Tấn`) cập nhật đúng input và highlight `active`.
- `TC-DLV-E2E-016`: `CreateTripModal` Decision Table #1 — Bỏ trống Kho xuất hàng → chặn submit / báo lỗi `"Vui lòng chọn Kho xuất hàng"`.
- `TC-DLV-E2E-017`: `CreateTripModal` Decision Table #2 — Biển số chỉ gồm khoảng trắng `"   "` → báo lỗi `"Vui lòng nhập Biển số xe tải"`.
- `TC-DLV-E2E-018`: `CreateTripModal` Decision Table #3 — Tải trọng `0` hoặc `-100` → chặn submit / báo lỗi `"Tải trọng xe phải lớn hơn 0 kg"`.
- `TC-DLV-E2E-019`: `CreateTripModal` — Đổi Ngày hẹn giao gọi lại `getDriverAvailability` với ngày mới.
- `TC-DLV-E2E-020`: `CreateTripModal` — Submit hợp lệ (mock `POST /delivery-trips`) thành công, đóng modal & gọi `refetch`; kiểm tra bug hardcode `distributorId: 1` khi NPP 2 tạo chuyến (phát hiện BUG).
- `TC-DLV-E2E-021`: `CreateTripModal` — Double-Click Guard khi API chậm (`Đang tạo...`, nút disabled) & hiển thị lỗi khi API trả 400/500.
- `TC-DLV-E2E-022`: `CreateTripModal` — Kiểm tra XSS trong Biển số/Ghi chú, đóng bằng nút Hủy/backdrop và phím `Esc` (phát hiện BUG thiếu Esc).
- `TC-DLV-E2E-023`: Browser F5 Refresh & Responsive `1280px`/`375px` trên `/logistics/delivery-trips` (không crash, không vỡ bảng).
- `TC-DLV-E2E-024`: Kiểm tra `DeliveryTripList` không hardcode `getDriverAvailability(1)` khi đang ở bối cảnh NPP 2 (phát hiện BUG hardcode `1`).

#### Nhóm B2: `delivery-trip-detail.e2e.spec.ts` — Chi Tiết Chuyến Xe, Stepper Pipeline, Bản Đồ, OR-Tools TSP, 3 Tabs & In RPT002/004/006 (`22 TCs`: `TC-DLV-E2E-025`..`046`)
- `TC-DLV-E2E-025`: Default State `/logistics/delivery-trips/:id` — Breadcrumb, Hero Card (mã chuyến, biển số, tài xế, kho, ngày giao), 4 Metric pills, Pipeline 5 bước, 3 nút In RPT002/004/006.
- `TC-DLV-E2E-026`: Status Stepper Pipeline hiển thị đúng cho từng trạng thái: `WAITING_CONFIRM`, `WAITING_SHIP`, `SHIPPING`, `COMPLETED`, `CLOSED`, `CANCELLED` (banner đỏ hủy chuyến).
- `TC-DLV-E2E-027`: Chuyển trạng thái `WAITING_CONFIRM -> WAITING_SHIP` — bấm nút, mở Confirm Dialog, nhánh **Hủy bỏ** (không gọi PATCH) và nhánh **Xác nhận sẵn sàng** (mock PATCH + toast thành công).
- `TC-DLV-E2E-028`: Nút chuyển trạng thái `WAITING_CONFIRM -> WAITING_SHIP` và `WAITING_SHIP -> SHIPPING` bị `disabled` khi chuyến chưa có đơn hàng (`orders.length === 0`).
- `TC-DLV-E2E-029`: Chuyển trạng thái `WAITING_SHIP -> SHIPPING` (Xuất bến giao hàng) — Confirm Dialog + mock PATCH + toast thành công.
- `TC-DLV-E2E-030`: Chuyển trạng thái `SHIPPING -> COMPLETED` (Hoàn tất chuyến xe) khi còn đơn `SHIPPED` — cảnh báo số đơn đang giao sẽ tính giao đủ 100%, test cả Cancel & Confirm.
- `TC-DLV-E2E-031`: Bản đồ lộ trình — thu gọn/mở rộng bản đồ (`Thu gọn bản đồ` / `Hiển thị bản đồ`), hiển thị thứ tự điểm giao từ `KHO` đến từng đại lý kèm ETA & khoảng cách.
- `TC-DLV-E2E-032`: Bản đồ trạng thái không có GPS — hiển thị placeholder `"Chưa có tọa độ GPS cho các điểm giao trên chuyến xe này"`.
- `TC-DLV-E2E-033`: Google OR-Tools TSP — khi VRP Engine Offline hiển thị badge `"VRP Engine Offline"` và disable nút `"Tối ưu lộ trình (OR-Tools)"`.
- `TC-DLV-E2E-034`: Google OR-Tools TSP — khi Engine Online (`≥ 2` đơn), chỉnh giờ xuất bến, toggle checkbox `Khứ hồi`, bấm tối ưu (mock POST) → hiện thanh summary tiết kiệm km & toast thành công.
- `TC-DLV-E2E-035`: Google OR-Tools TSP — xử lý API lỗi 503 hiển thị toast lỗi & khôi phục nút không treo loading.
- `TC-DLV-E2E-036`: Tab 1 `Danh sách đơn hàng` — hiển thị bảng đơn, tổng kiện/doanh thu/COD dưới `tfoot`, link sang `/sales/sales-orders/:id`, kiểm tra bug raw enum tiếng Anh `ALLOCATED`/`SHIPPED` (phát hiện BUG).
- `TC-DLV-E2E-037`: Tab 2 `Hàng hóa bốc xếp & Lô` — gom đúng SKU phân biệt Hàng thương mại vs Quà tặng KM 0đ, hiển thị Lô FEFO + HSD + vị trí kệ, tổng kiện & khối lượng.
- `TC-DLV-E2E-038`: Tab 3 `Hàng rớt & Quyết toán COD` — hiển thị 3 ô summary (Giá trị ban đầu, Hàng rớt hoàn kho, COD phải thu), danh sách hàng rớt + badge đếm trên tab; trạng thái không có hàng rớt.
- `TC-DLV-E2E-039`: `TripReportPrintModal` — mở & xem trước **RPT002** (Phiếu Xuất Kho), **RPT004** (Phiếu Giao Nhận) & **RPT006** (Bảng Kê Thu Tiền COD).
- `TC-DLV-E2E-040`: `TripReportPrintModal` RPT004 — dropdown lọc chọn riêng 1 đơn hàng cập nhật nhãn nút in `In Khổ A4 (<orderCode>)` & mở RPT004 riêng từ nút dòng đơn hàng.
- `TC-DLV-E2E-041`: `TripReportPrintModal` — đóng bằng nút X / backdrop & kiểm tra phím `Esc` (phát hiện BUG thiếu Esc).
- `TC-DLV-E2E-042`: Nút `"Làm mới"` reload dữ liệu & nút `"Danh sách"` / Breadcrumb quay về `/logistics/delivery-trips`.
- `TC-DLV-E2E-043`: Trang chi tiết xử lý lỗi 404/500 hiển thị màn hình `"Không thể hiển thị chuyến xe"` + nút `"Quay lại danh sách"`.
- `TC-DLV-E2E-044`: Chống XSS trong ghi chú chuyến xe & tên đại lý hiển thị an toàn dưới dạng text.
- `TC-DLV-E2E-045`: Kiểm tra nút mở `ConfirmDeliveryModal` chỉ hiển thị khi `trip.status === 'SHIPPING'` và `order.status === 'SHIPPED'`.
- `TC-DLV-E2E-046`: Browser F5 Refresh giữ đúng chuyến xe hiện tại & không crash console error.

#### Nhóm B3: `delivery-modals-workflow.e2e.spec.ts` — Bàn Điều Phối (`TripDispatchConsoleModal`), Xác Nhận Giao (`ConfirmDeliveryModal`), Đóng Chuyến (`TripClosingModal`) & CVRP (`AutoDispatchCvrpModal`) (`24 TCs`: `TC-DLV-E2E-047`..`070`)
- `TC-DLV-E2E-047`: `TripDispatchConsoleModal` — Mở từ nút "Bàn Điều Phối & Bốc Xếp", hiển thị thước đo tải trọng (`currentWeight / maxWeight`), 3 tabs (`Bốc Xếp Đơn Hàng`, `Bảng Kê Hàng Hóa & Số Lô`, `Điểm Giao Hàng`).
- `TC-DLV-E2E-048`: `TripDispatchConsoleModal` — Chọn đơn ở cột trái cập nhật tức thời tải trọng dự kiến (`projectedWeight`, `+X kg nếu đưa vào xe`), bấm "Xếp Vào Xe" gọi mock `POST /dispatch-orders`.
- `TC-DLV-E2E-049`: `TripDispatchConsoleModal` — Quá tải (`projectedWeight > maxWeight`): hiện cảnh báo đỏ `"Cảnh báo: Vượt tải trọng xe"` & vô hiệu hóa nút `"Xếp Vào Xe"`.
- `TC-DLV-E2E-050`: `TripDispatchConsoleModal` — Gỡ đơn khỏi xe: Confirm Dialog (Cancel giữ nguyên, Confirm gọi mock `POST /remove-order` + toast thành công); ẩn nút gỡ khi xe `SHIPPING`/`COMPLETED`.
- `TC-DLV-E2E-051`: `TripDispatchConsoleModal` — Chuyển Tab 2 `Bảng Kê Hàng Hóa & Số Lô` & Tab 3 `Điểm Giao Hàng` (chuyển qua lại Danh sách / Bản đồ); kiểm tra raw enum trạng thái ở header/footer (phát hiện BUG).
- `TC-DLV-E2E-052`: `TripDispatchConsoleModal` — Nút "Hủy Chuyến Xe" chỉ hiện khi chưa `SHIPPING`/`COMPLETED`/`CLOSED`; kiểm tra Confirm/Cancel hủy chuyến (mock PATCH `CANCELLED`).
- `TC-DLV-E2E-053`: `ConfirmDeliveryModal` — Default State: thông tin đại lý, 3 radio cards (`Giao Thành Công Đủ 100%` chọn sẵn, `Giao Một Phần`, `Giao Thất Bại Toàn Bộ`).
- `TC-DLV-E2E-054`: `ConfirmDeliveryModal` Decision Table #1 (`DELIVERED_FULL`) — Submit thành công không cần ghi chú (mock POST `/confirm-delivery`), kiểm tra payload & toast.
- `TC-DLV-E2E-055`: `ConfirmDeliveryModal` Decision Table #2 (`DELIVERED_PARTIAL`, chưa giảm SL) — `totalFailed <= 0` → báo lỗi `"Số lượng thực giao đang bằng số lượng đặt..."`.
- `TC-DLV-E2E-056`: `ConfirmDeliveryModal` Decision Table #3 (`DELIVERED_PARTIAL`, đã giảm SL nhưng thiếu lý do) — báo lỗi `"Vui lòng ghi rõ lý do rớt hàng / giao thiếu"`.
- `TC-DLV-E2E-057`: `ConfirmDeliveryModal` Decision Table #4 (`DELIVERED_PARTIAL`, giảm SL + có lý do + kiểm tra biên `> orderedQty` tự clamp về `orderedQty`, âm clamp `0`) — gọi live preview KM `/promotions/evaluate`, thu hồi quà tặng KM 0đ nếu không đạt ngưỡng, submit mock thành công.
- `TC-DLV-E2E-058`: `ConfirmDeliveryModal` Decision Table #5 (`DELIVERY_FAILED`, thiếu lý do) — báo lỗi `"Vui lòng nhập lý do giao hàng thất bại"`.
- `TC-DLV-E2E-059`: `ConfirmDeliveryModal` Decision Table #6 (`DELIVERY_FAILED`, chọn chip lý do gợi ý + submit) — chip highlight `active`, điền textarea, submit mock thành công, double-click guard (`Đang lưu...`).
- `TC-DLV-E2E-060`: `TripClosingModal` — Default State chuyến `COMPLETED`: 3 KPI (COD cần thu, Hàng rớt, Giá trị rớt), 2 tabs (`Kiểm Đếm Hàng Rớt Nhập Kho` & `Quyết Toán Tiền Mặt COD`), 2 checkbox Thủ kho & Thủ quỹ.
- `TC-DLV-E2E-061`: `TripClosingModal` Decision Table #1 — Bấm Đóng chuyến khi chưa tick Thủ kho (có hàng rớt) → chuyển về tab `cargo`, báo lỗi & toast warning.
- `TC-DLV-E2E-062`: `TripClosingModal` Decision Table #2 — Đã tick Thủ kho nhưng chưa tick Thủ quỹ (khi `expectedCod > 0`) → chuyển tab `cod`, báo lỗi & toast warning.
- `TC-DLV-E2E-063`: `TripClosingModal` — Nhập số tiền COD thực nộp khớp (`KHỚP 100%`), thiếu (`THIẾU ... đ`), thừa (`THỪA ... đ`); kiểm tra bug cho phép nhập số âm `-50000` (phát hiện BUG).
- `TC-DLV-E2E-064`: `TripClosingModal` Decision Table #3 — Tick đủ 2 checkbox → Confirm Dialog (`Đóng chuyến` variant danger) → Cancel giữ mở, Confirm gọi mock `POST /close-trip` + toast thành công.
- `TC-DLV-E2E-065`: `TripClosingModal` — Chuyến đã `CLOSED`: mở ở chế độ xem biên bản read-only (2 checkbox checked & disabled, input COD disabled, banner khóa vĩnh viễn, ẩn nút đóng chuyến).
- `TC-DLV-E2E-066`: `AutoDispatchCvrpModal` — Mở từ nút "Điều Phối Tự Động (CVRP)", hiển thị cấu hình kho, đội xe mặc định, đơn chờ giao có GPS vs `Thiếu GPS` (disabled checkbox).
- `TC-DLV-E2E-067`: `AutoDispatchCvrpModal` — Thêm xe tăng cường, sửa biển số/tải trọng (cập nhật tổng tải đội xe), xóa xe (không cho xóa khi còn 1 xe), toggle "Chọn tất cả có GPS" / "Bỏ chọn tất cả".
- `TC-DLV-E2E-068`: `AutoDispatchCvrpModal` — Trạng thái Engine Offline: nút "Chạy tối ưu điều phối" bị disabled & kiểm tra bug lộ lệnh local dev `.\vrp-engine\.venv\Scripts\uvicorn` (phát hiện BUG).
- `TC-DLV-E2E-069`: `AutoDispatchCvrpModal` — Luồng E2E hoàn chỉnh khi Engine Online: chạy Preview CVRP (mock POST `/auto-dispatch/preview`) → hiển thị KPI tiết kiệm, cảnh báo đơn unassigned, các route cards → bấm "Áp dụng" (mock POST `/auto-dispatch/apply`) → toast thành công & đóng modal.
- `TC-DLV-E2E-070`: Kiểm tra phím `Esc` đóng modal trên `TripDispatchConsoleModal`, `ConfirmDeliveryModal`, `TripClosingModal`, `AutoDispatchCvrpModal` (phát hiện BUG thiếu Esc).

#### Nhóm B4: `warehouse-delivery-rbac.e2e.spec.ts` — Không Gian Thủ Kho (`/warehouse`, `/warehouse/delivery`, `/warehouse/delivery/:id`, `/warehouse/notifications`) & Ma Trận Phân Quyền RBAC + Cách Ly Đa NPP (`16 TCs`: `TC-DLV-E2E-071`..`086`)
- `TC-DLV-E2E-071`: `WAREHOUSE_KEEPER` đăng nhập điều hướng mặc định vào `/warehouse` — hiển thị 4 KPI cards, 2 bảng (Phiếu kiểm kê cần xử lý & Chuyến xe chờ xuất kho) và khung Thông báo gần đây.
- `TC-DLV-E2E-072`: `/warehouse` — Click KPI cards & nút hành động điều hướng đúng sang `/warehouse/stocktake?status=...`, `/warehouse/delivery`, `/warehouse/notifications`; click thông báo đánh dấu đã đọc & điều hướng `navigateTo`.
- `TC-DLV-E2E-073`: `/warehouse/delivery` — Default State: 4 KPI cards, 4 tabs (`Chờ xuất kho` mặc định, `Đang giao hàng`, `Đã hoàn tất`, `Tất cả chuyến`), bảng chuyến xe & nút `"Soạn & Xuất kho"`.
- `TC-DLV-E2E-074`: `/warehouse/delivery` — Chuyển đổi 4 tabs, tìm kiếm theo mã chuyến/biển số, làm mới & đặt lại bộ lọc; kiểm tra bug KPI cards `Đang giao` / `Hoàn tất` về `0` khi ở tab `Chờ xuất kho` (phát hiện BUG).
- `TC-DLV-E2E-075`: `/warehouse/delivery/:id` — Chi tiết xuất kho chuyến `WAITING_SHIP`: thông tin xe/tài xế/tổng thùng, danh sách từng đơn hàng kèm bảng SKU & Lô FEFO (`wh-lot-pill`), nút `"Xác nhận đã soạn & Xuất kho"`.
- `TC-DLV-E2E-076`: `/warehouse/delivery/:id` — Bấm `"Xác nhận đã soạn & Xuất kho"`: Confirm Dialog Cancel (không gọi PATCH) & Confirm (mock `PATCH /status` -> `SHIPPING` + toast thành công + chuyển sang banner `"Chuyến xe đã xuất kho..."`, ẩn nút xác nhận).
- `TC-DLV-E2E-077`: `/warehouse/delivery/:id` — Xử lý lỗi 404/500 (hiển thị lỗi + nút `"Quay lại"`) & kiểm tra raw enum `WAITING_SHIP` trên badge (phát hiện BUG).
- `TC-DLV-E2E-078`: `/warehouse/notifications` — Hiển thị danh sách thông báo, lọc tab `Tất cả` / `Chưa đọc`, tìm kiếm theo tiêu đề/nội dung, bấm `"Đánh dấu tất cả đã đọc"` (mock API + toast) & click từng thông báo.
- `TC-DLV-E2E-079`: RBAC — `SALES` (`NVBH001`) bị chặn trên `/logistics/delivery-trips`, `/logistics/trips`, `/logistics/delivery-trips/1`, `/warehouse`, `/warehouse/delivery`.
- `TC-DLV-E2E-080`: RBAC — `ACCOUNTANT` (`KETOAN001`) truy cập được `/logistics/delivery-trips` & detail, nhưng bị chặn trên `/warehouse`, `/warehouse/delivery`, `/warehouse/notifications`.
- `TC-DLV-E2E-081`: RBAC — `DRIVER` (`NVGH001`) truy cập được `/logistics/delivery-trips` & detail, nhưng bị chặn trên `/warehouse`, `/warehouse/delivery`, `/warehouse/notifications`.
- `TC-DLV-E2E-082`: RBAC UI Leak — `DRIVER` (`NVGH001`) chỉ có quyền `delivery_trips:view` & `deliver` (KHÔNG có `dispatch`/`close`) nhưng kiểm tra xem có bị lộ nút `"Khởi Tạo Chuyến Xe"` & `"Điều Phối Tự Động (CVRP)"` không (phát hiện BUG).
- `TC-DLV-E2E-083`: RBAC UI Leak — `WAREHOUSE_KEEPER` (`THUKHO001`) trên `/logistics/delivery-trips` không được thấy nút `"Khởi Tạo Chuyến Xe"` & `"Điều Phối Tự Động (CVRP)"` (phát hiện BUG).
- `TC-DLV-E2E-084`: RBAC — `ADMIN` (`admin@example.com`) truy cập được cả `/logistics/delivery-trips` lẫn không gian `/warehouse`, `/warehouse/delivery`, `/warehouse/notifications`.
- `TC-DLV-E2E-085`: Multi-NPP Isolation — `kt_kf1292` (NPP 2) vào `/logistics/delivery-trips` gửi `distributorId=2` trên `/delivery-trips` & không hardcode `1` trên `CreateTripModal`.
- `TC-DLV-E2E-086`: Security — Chưa đăng nhập truy cập `/logistics/delivery-trips` & `/warehouse/delivery` đều redirect về `/login`; xóa session giữa chừng & reload quay về `/login`.

---

## Bước 3 & Bước 4: Tự Đánh Giá Độ Bao Phủ (2 Vòng Rà Soát)

### Vòng rà soát 1
- **Phủ đủ 16/16 API endpoints** của `DeliveryController` (kể cả alias `/delivery`, `/batch`, `/optimizer/health`, `/auto-dispatch/preview`, `/auto-dispatch/apply`, `/optimize-route`, `/manifest`, `/map`, `/return-summary`, `/confirm-delivery`, `/close-trip`).
- **Phủ đủ 100% Frontend routes & 7 Modals**: `/logistics/delivery-trips`, `/logistics/trips`, `/sales/delivery-trips`, `/logistics/delivery-trips/:id`, `/warehouse`, `/warehouse/delivery`, `/warehouse/delivery/:id`, `/warehouse/notifications`.
- **Điểm cần bổ sung phát hiện ở vòng 1:** Cần đảm bảo có test kiểm tra hành vi **khôi phục quà tặng KM / thu hồi chiết khấu** khi giao một phần (`ConfirmDeliveryModal` gọi `evaluateOrderPromotions`), kiểm tra **cảnh báo quá tải > 100%** ở `TripDispatchConsoleModal`, và kiểm tra **lộ lệnh local dev `uvicorn`** ở `AutoDispatchCvrpModal`. → Đã bổ sung đầy đủ vào `TC-DLV-E2E-049`, `057`, `068`.

### Vòng rà soát 2
- **An toàn dữ liệu Staging:** 100% các API test chỉ gọi GET read-only hoặc các payload lỗi/ID `999999999`/mảng rỗng để kiểm tra RBAC/IDOR/Validation mà tuyệt đối không tạo hay sửa bản ghi DB. 100% thao tác ghi trên E2E sử dụng `page.route()` mock.
- **Độc lập & Cô lập lỗi:** Tách rõ từng ca nguyên tử (Decision Table riêng cho `CreateTripModal`, `ConfirmDeliveryModal`, `TripClosingModal`; tách riêng RBAC cho từng vai trò).
- **Trạng thái sẵn sàng:** **ĐẠT** → Chuyển sang **Bước 5: Tạo Automation với Playwright**.

