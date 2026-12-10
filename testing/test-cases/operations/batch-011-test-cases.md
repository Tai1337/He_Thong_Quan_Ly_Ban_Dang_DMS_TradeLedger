# BATCH-011 — Thiết Kế Test Cases Module 12: Tuyến Bán Hàng, Vận Hành & Thông Báo (`Sales Routes, Operations Gantt, Notifications & Health`)

## Bước 1: Phân Tích Mã Nguồn & Giao Diện Staging (White-Box + Black-Box Audit)

### 1.1. Phạm vi Module (`BATCH-011`)
- **Backend API (`backend/src/modules/sales-route/`, `notification/`, `health/`):**
  - `SalesRouteController` (`@Controller('sales-routes')` — 5 endpoints): `GET /sales-routes`, `GET /sales-routes/weekly`, `POST /sales-routes`, `PUT /sales-routes/:id`, `DELETE /sales-routes/:id`.
  - `NotificationController` (`@Controller('notifications')` — 4 endpoints): `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read`.
  - `HealthController` (`@Controller('health')` — 1 endpoint): `@Public() GET /health` (Terminus + Prisma pingCheck).
- **Frontend Routes (`frontend/src/App.jsx`):**
  - `/operations/calendar` (`JobCardCalendar` — `sales_orders:view`): lịch tuyến bán hàng theo tuần / theo nhân sự, panel chi tiết điểm ghé, form tạo/sửa/xóa tuyến.
  - `/operations/gantt` (`TaskGantt` — `sales_orders:view`): biểu đồ Gantt tiến độ vận hành theo tháng (`PO_INBOUND`, `DELIVERY_OUTBOUND`, `SALES_UNASSIGNED`, `INVENTORY_COUNT`), tìm kiếm, chuyển tháng, panel chi tiết & nút tạo nhanh phiếu kiểm kê đầu tháng.

### 1.2. Các Lỗ Hổng & Bất Đồng Bộ Phát Hiện Từ White-Box Audit
1. **CRITICAL — Thiếu `@Roles()` / `@RequirePermissions()` trên TOÀN BỘ 5 endpoint `SalesRouteController`:** `DRIVER` và `WAREHOUSE_KEEPER` gọi trực tiếp đọc/tạo/sửa/xóa tuyến bán hàng.
2. **CRITICAL — Multi-NPP IDOR trên TOÀN BỘ 5 endpoint `SalesRouteController`:** Không đọc `@CurrentUser().distributorId`, mặc định `'1'` trên `POST` và không lọc `distributorId` trên `PUT/DELETE` → `kt_kf1292` (NPP 2) xem/sửa/xóa được tuyến bán hàng của NPP 1!
3. **HIGH — `TaskGantt.jsx:191-193` lỗi runtime `notify(...) is not a function` & hardcode `distributorId = 1`:** `useNotification()` trả `{ notify: { success, error, warning, info } }` (object), nhưng `handleQuickCreateMonthlyCount` gọi `notify?.('...', 'success')` như một hàm -> crash `TypeError: notify is not a function`, đồng thời hardcode `createInventoryCount(..., 1)`!
4. **HIGH — Crash HTTP `500` do `BigInt('abc')` không validate:** `GET /sales-routes?distributorId=abc`, `GET /sales-routes/weekly?salesRepId=abc`, `PUT/DELETE /sales-routes/abc`, `PATCH /notifications/abc/read` đều crash `500`.
5. **HIGH — RBAC UI Leak trên `TaskGantt.jsx:217-232` & `JobCardCalendar.jsx:228-235`:** Vai trò `SALES` (có `sales_orders:view`) vẫn thấy nút `"Đặt hàng PO"` & `"Điều phối chuyến xe"` trên Gantt (dẫn tới route bị chặn) và nút `"Thêm tuyến bán hàng"` / `"Sửa tuyến hiện có"` / `"Xóa tuyến"` trên Calendar!
6. **LOW — Thiếu phím `Esc` đóng panel/modal** trên `JobCardCalendar` (Detail panel & RouteForm panel) và `TaskGantt` (Task detail panel).

---

## Bước 2: Danh Sách Test Cases Chi Tiết (`56 TCs`: `24 API` + `32 E2E`)

### Phần A: Kiểm Thử API (`24 TCs` — 100% An Toàn Dữ Liệu Staging, Không Ghi DB)
- **`operations-health-notif.api.spec.ts` (`24 TCs`: `TC-OPS-API-001`..`024`):**
  - `001`–`002`: `GET /health` công khai (không cần token) trả `200`, `status: 'ok'`, `database: 'up'`; kiểm tra headers an toàn & phản hồi nhanh.
  - `003`–`004`: Từ chối `401` khi chưa đăng nhập trên `/sales-routes`, `/sales-routes/weekly`, `/notifications`, `/notifications/unread-count`.
  - `005`–`008`: `GET /sales-routes` & `/weekly` — hợp lệ (`200`), RBAC `DRIVER`/`WAREHOUSE_KEEPER` bị chặn (`403`), CRITICAL IDOR NPP 2 đọc `dist=1` (`403`), BVA `distributorId=abc` & `salesRepId=abc` (`400` không `500`).
  - `009`–`012`: `POST /sales-routes` — RBAC `DRIVER`/`WAREHOUSE_KEEPER`/`SALES` (`403`), thiếu `name`/`salesRepId` (`400`), CRITICAL IDOR NPP 2 gửi `dist=1` thiếu `name` (`403`), `salesRepId="abc"` (`400` không `500`).
  - `013`–`016`: `PUT /sales-routes/:id` & `DELETE /sales-routes/:id` — RBAC `DRIVER`/`WAREHOUSE_KEEPER`/`SALES` (`403`), `999999999` (`404`), `abc` (`400` không `500`).
  - `017`–`020`: `GET /notifications` & `GET /notifications/unread-count` — các vai trò đọc thông báo riêng của chính mình (`200`), lọc `unread=true`, BVA `limit=-5` / `page=0` không `500`.
  - `021`–`024`: `PATCH /notifications/:id/read` — `999999999` không lỗi `500`, `id=abc` phải trả `400` (không crash `500` BigInt), cách ly giữa 2 user (User B đánh dấu ID không thuộc mình không ảnh hưởng User A).

### Phần B: Kiểm Thử E2E (`32 TCs` — 6 Lớp Checklist + Decision Tables + Mock 100% Thao Tác Ghi)
- **`operations-calendar-gantt.e2e.spec.ts` (`32 TCs`: `TC-OPS-E2E-001`..`032`):**
  - `/operations/calendar` (`001`–`014`): Default State (cột lọc trái + lưới 7 ngày tuần), đổi chế độ `Lịch tuần` <-> `Theo nhân sự`, lọc NVBH, điều hướng Tuần trước / Hôm nay / Tuần sau, Làm mới, click thẻ tuyến mở Detail Panel (hiển thị thứ tự điểm ghé), xóa tuyến (Confirm Cancel vs Confirm Delete mock), Form Thêm tuyến mới (Decision Table: thiếu tên / thiếu NVBH báo lỗi inline; thêm/xóa điểm ghé; submit hợp lệ mock POST + Double-Click Guard), Sửa tuyến hiện có (`__pick` list -> edit -> mock PUT), chống XSS, phím `Esc` (BUG), lỗi API 500, F5/Responsive.
  - `/operations/gantt` (`015`–`025`): Default State (Header, 3 nút action, KPI cards, thanh chuyển tháng & tìm kiếm), lọc 5 loại kế hoạch (`ALL`, `PO_INBOUND`, `DELIVERY_OUTBOUND`, `SALES_UNASSIGNED`, `INVENTORY_COUNT`), chuyển Tháng trước / Tháng hiện tại / Tháng sau, tìm kiếm theo mã/tên đại lý & chống XSS, click thanh Gantt mở Drawer/Panel chi tiết, bấm tạo nhanh phiếu kiểm kê đầu tháng (kiểm tra BUG `notify is not a function` & hardcode `dist=1`!), lỗi API 500, F5/Responsive.
  - Ma trận RBAC & Isolation (`026`–`032`): `ADMIN` & `ACCOUNTANT` truy cập đủ cả 2 trang; `SALES` truy cập được nhưng kiểm tra BUG lộ nút `"Đặt hàng PO"` / `"Điều phối chuyến xe"` trên Gantt & nút `"Thêm tuyến bán hàng"` trên Calendar; `WAREHOUSE_KEEPER` & `DRIVER` bị chặn cả `/operations/calendar` & `/operations/gantt`; `kt_kf1292` (NPP 2) gửi `distributorId=2`; chưa đăng nhập redirect `/login`.

---

## Bước 3 & Bước 4: Tự Đánh Giá Độ Bao Phủ (2 Vòng Rà Soát)
- **Vòng 1 & 2:** Phủ 100% 10/10 endpoints (`SalesRoute`, `Notification`, `Health`) và 2 trang Operations (`/operations/calendar`, `/operations/gantt`); 100% an toàn dữ liệu Staging; bắt chính xác bug runtime `notify is not a function` trên `TaskGantt`.
- **Trạng thái sẵn sàng:** **ĐẠT** → Chuyển sang **Bước 5: Tạo Automation với Playwright**.

