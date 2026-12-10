# BATCH-011 — Danh Sách Lỗi Phát Hiện (Module 12: Tuyến Bán Hàng, Vận Hành & Thông Báo)

- **Môi trường:** Staging (`https://dms-tradeledger-frontend-staging.onrender.com` & `https://dms-tradeledger-backend-staging.onrender.com/api`)
- **Ngày kiểm thử:** 10/12/2026
- **Kết quả Playwright:** **56 TCs** (`24 API` + `32 E2E`) — **41 Passed / 15 Failed / 0 Skipped** (15/15 Failed là lỗi sản phẩm thật, 0 False Positive).

---

## Tổng hợp theo mức độ nghiêm trọng

| Mức độ | Số lượng lỗi gốc | Mã lỗi |
|---|---|---|
| **CRITICAL** | 2 | `BUG-B11-001`, `BUG-B11-002` |
| **HIGH** | 4 | `BUG-B11-003`, `BUG-B11-004`, `BUG-B11-005`, `BUG-B11-006` |
| **LOW** | 1 | `BUG-B11-007` |

---

## Chi tiết từng lỗi

### [CRITICAL] `BUG-B11-001` — Thiếu hoàn toàn `@Roles()` / `@RequirePermissions()` trên 5/5 endpoint `SalesRouteController`
- **Test Cases chứng minh:** `TC-OPS-API-006`, `009`, `013`, `014`.
- **Vị trí mã nguồn:** `backend/src/modules/sales-route/sales-route.controller.ts`.
- **Hiện tượng:** Vai trò `DRIVER`, `WAREHOUSE_KEEPER` và `SALES` gọi thẳng `GET /sales-routes`, `GET /sales-routes/weekly`, `POST /sales-routes`, `PUT /sales-routes/:id`, `DELETE /sales-routes/:id` đều đi xuyên qua controller (trả `200`/`400`/`404`) thay vì bị chặn `403 Forbidden`.

### [CRITICAL] `BUG-B11-002` — Multi-NPP IDOR trên toàn bộ `SalesRouteController` (`GET`, `POST`, `PUT`, `DELETE`)
- **Test Cases chứng minh:** `TC-OPS-API-007`, `011`.
- **Hiện tượng:** Người dùng NPP 2 (`kt_kf1292`) truyền `?distributorId=1` đọc được danh sách tuyến bán hàng của NPP 1 và gửi `POST /sales-routes` mang `distributorId: "1"` không bị chặn `403`.

### [HIGH] `BUG-B11-003` — `TaskGantt.jsx:191` hardcode `distributorId = 1` khi tạo nhanh phiếu kiểm kê đầu tháng cho NPP khác
- **Test Cases chứng minh:** `TC-OPS-E2E-031`.
- **Vị trí mã nguồn:** `frontend/src/pages/Operations/TaskGantt/TaskGantt.jsx:191`.
- **Hiện tượng:** Dù tài khoản NPP 2 (`kt_kf1292`) đang xem Gantt với `distributorId=2`, khi bấm `"Khởi tạo phiếu kiểm kê đầu tháng"`, frontend vẫn gọi `POST /api/inventory/counts?distributorId=1`.

### [HIGH] `BUG-B11-004` — `TaskGantt.jsx:193,197` gọi `notify?.(...)` như một hàm thay vì `notify.success(...)` / `notify.error(...)` (White-box phát hiện)
- **Vị trí mã nguồn:** `frontend/src/pages/Operations/TaskGantt/TaskGantt.jsx:193,197`.
- **Hiện tượng:** `useNotification()` trả `{ notify: { success, error, warning, info } }` (object), nên lời gọi `notify?.('...', 'success')` bị lỗi `TypeError: notify is not a function` ngay sau khi tạo phiếu kiểm kê (khiến không hiện thông báo thành công và không đóng modal).

### [HIGH] `BUG-B11-005` — Crash HTTP `500` do `BigInt(param)` không validate trên `SalesRouteController` & `NotificationController`
- **Test Cases chứng minh:** `TC-OPS-API-008`, `012`, `016`, `022`.
- **Hiện tượng:** `GET /sales-routes?distributorId=abc`, `GET /sales-routes/weekly?salesRepId=abc`, `POST /sales-routes` (`salesRepId="abc"`), `PUT/DELETE /sales-routes/abc`, và `PATCH /notifications/abc/read` đều crash HTTP `500` thay vì trả `400 Bad Request`.

### [HIGH] `BUG-B11-006` — RBAC UI Leak cho vai trò `SALES` trên cả `JobCardCalendar` lẫn `TaskGantt`
- **Test Cases chứng minh:** `TC-OPS-E2E-027`, `028`.
- **Vị trí mã nguồn:** `JobCardCalendar.jsx:228-235`, `TaskGantt.jsx:217-232`.
- **Hiện tượng:** Nhân viên bán hàng (`SALES`) dù không có quyền vẫn thấy nút `"Thêm tuyến bán hàng"`, `"Sửa tuyến hiện có"` trên Calendar và nút `"Đặt hàng PO"`, `"Điều phối chuyến xe"` trên Gantt.

### [LOW] `BUG-B11-007` — Thiếu phím `Escape` đóng panel/modal trên `JobCardCalendar` và `TaskGantt`
- **Test Cases chứng minh:** `TC-OPS-E2E-013`, `021`.
