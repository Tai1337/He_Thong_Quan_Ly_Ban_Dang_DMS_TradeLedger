# BATCH-010 — Thiết Kế Test Cases Module 11: Báo Cáo Tài Chính, Kế Toán & Thanh Toán (`Reports & Payments`)

## Bước 1: Phân Tích Mã Nguồn & Giao Diện Staging (White-Box + Black-Box Audit)

### 1.1. Phạm vi Module (`BATCH-010`)
- **Backend API (`backend/src/modules/report/` & `backend/src/modules/payment/`):**
  - `ReportController` (`@Controller('reports')` — 13 endpoints):
    - `GET /reports/rpt005` (+ `?export=excel`)
    - `GET /reports/rpt057` (`dimension=product|retailer|vnbh` + `?export=excel`)
    - `GET /reports/rpt006` (+ `?export=excel`)
    - `GET /reports/rpt061` (+ `?export=excel`)
    - `GET /reports/profit-and-loss` & `GET /reports/profit-and-loss/export`
    - `GET /reports/operations-gantt`
    - `GET /reports/ar-aging` (`@Roles('ADMIN','ACCOUNTANT')`, + `?export=excel`)
    - `GET /reports/cash-flow` (`@Roles('ADMIN','ACCOUNTANT')`, + `?export=excel`)
    - `POST /reports/expenses` (`@Roles('ADMIN','ACCOUNTANT')`)
    - `DELETE /reports/expenses/:id` (`@Roles('ADMIN','ACCOUNTANT')`)
    - `GET /reports/purchase-promo` (`@Roles('ADMIN','ACCOUNTANT')`, + `?export=excel`)
    - `GET /reports/distributor-performance` (`@Roles('ADMIN')`, + `?export=excel`)
  - `PaymentController` (`@Controller('payments')` — 6 endpoints):
    - `@Public() GET /payments/orders/:orderCode`
    - `@Public() POST /payments/orders/:orderCode/regenerate-vietqr`
    - `@Public() POST /payments/webhooks/sepay`
    - `@Public() POST /payments/webhooks/payos`
    - `@Public() POST /payments/sandbox/confirm/:orderCode`
    - `@Roles('ADMIN','ACCOUNTANT') POST /payments/admin/confirm/:orderCode`
- **Frontend Routes (`frontend/src/App.jsx`):**
  - `/reports/rpt057` (`RPT057`, `reports_finance:view`)
  - `/reports/rpt061` (`RPT061`, `reports_finance:view`)
  - `/reports/profit-and-loss` & redirect `/accounting/pnl` (`ProfitLossStatement`, `reports_finance:view`)
  - `/reports/ar-aging` (`ArAgingReport`, `ADMIN|ACCOUNTANT`)
  - `/reports/cash-flow` (`CashFlowReport`, `ADMIN|ACCOUNTANT`, kèm Modal Ghi nhận Chi phí)
  - `/reports/purchase-promo` (`PurchasePromoReport`, `ADMIN|ACCOUNTANT`)
  - `/reports/distributor-performance` (`DistributorPerformanceReport`, `ADMIN` only)

### 1.2. Các Lỗ Hổng & Bất Đồng Bộ Phát Hiện Từ White-Box Audit
1. **CRITICAL — Thiếu `@Roles()` / `@RequirePermissions()` trên 7/13 endpoint `ReportController`:** `rpt005`, `rpt057`, `rpt006`, `rpt061`, `profit-and-loss`, `profit-and-loss/export`, `operations-gantt` KHÔNG có decorator RBAC → `DRIVER`, `WAREHOUSE_KEEPER`, `SALES` đọc & xuất Excel được toàn bộ báo cáo tài chính P&L và doanh số!
2. **CRITICAL — Multi-NPP IDOR trên 12/13 endpoint `ReportController`:** Mọi endpoint đều nhận `query.distributorId || 1` hoặc `body.distributorId` mà không đối chiếu `@CurrentUser().distributorId` → `kt_kf1292` (NPP 2) xem/xuất được toàn bộ P&L, Công nợ AR, Dòng tiền, Mua hàng & tạo/xóa chi phí vận hành của NPP 1!
3. **CRITICAL — Payment Sandbox Default-ON & Public Exposure (`payment.service.ts:40-43`):** `isSandboxEnabled()` mặc định `true` nếu không cấu hình `PAYMENT_SANDBOX_MODE=false`, kết hợp `@Public() POST /payments/sandbox/confirm/:orderCode` cho phép bất kỳ ai không đăng nhập tự xác nhận thanh toán đơn hàng!
4. **HIGH — Crash HTTP `500` do `BigInt` / Enum / Date không validate:** `DELETE /reports/expenses/abc`, `GET /reports/ar-aging?status=INVALID`, `GET /reports/purchase-promo?supplierId=abc`, `GET /reports/rpt057?distributorId=abc`, `GET /reports/profit-and-loss?distributorId=abc`.
5. **MEDIUM — `CashFlowReport.jsx:93-101` xóa khoản chi phí ngay lập tức 1-click không có Confirm Dialog** (rủi ro mất dữ liệu sổ kế toán).
6. **MEDIUM — Nút chết (Dead Button) trên `ProfitLossStatement.jsx:166`** (`title="Tùy chọn khác"` không có `onClick` handler) và **lỗi chính tả `"VNBH"`** thay vì `"NVBH"` trong `report.controller.ts` Excel headers & `RPT057`/`RPT061`.
7. **LOW — Thiếu phím `Esc` đóng modal** trên Modal Ghi nhận Chi phí Vận hành (`CashFlowReport.jsx`).

---

## Bước 2: Danh Sách Test Cases Chi Tiết (`79 TCs`: `38 API` + `41 E2E`)

### Phần A: Kiểm Thử API (`38 TCs` — 100% An Toàn Dữ Liệu Staging, Không Ghi DB)
- **`reports-core.api.spec.ts` (`22 TCs`: `TC-RPT-API-001`..`022`):**
  - `001`–`002`: Chặn `401` khi chưa đăng nhập trên toàn bộ `ReportController` & `POST /payments/admin/confirm/:orderCode`.
  - `003`–`006`: `RPT057` (`product|retailer|vnbh`, Excel magic bytes `PK`, RBAC `DRIVER`/`WAREHOUSE_KEEPER` bị chặn `403`, CRITICAL IDOR NPP 2, BVA `distributorId=abc`).
  - `007`–`009`: `RPT061` & `RPT006` & `RPT005` (JSON + Excel `PK`, RBAC `DRIVER` `403`, IDOR NPP 2 `403`).
  - `010`–`013`: `Profit & Loss` (`GET /profit-and-loss`, `Theo Quý`/`Theo Tháng`, `GET /profit-and-loss/export` magic bytes `PK`, RBAC `DRIVER`/`SALES`/`WAREHOUSE_KEEPER` `403`, CRITICAL IDOR NPP 2 `403`, BVA `distributorId=abc`).
  - `014`–`016`: `AR Aging` (`200`, Excel `PK`, RBAC `SALES`/`DRIVER` `403`, IDOR NPP 2 `403`, BVA `status=INVALID_ENUM` không `500`).
  - `017`–`019`: `Cash Flow` (`200`, Excel `PK`, RBAC `SALES`/`DRIVER` `403`, IDOR NPP 2 `403`), `POST /reports/expenses` (RBAC `SALES`/`DRIVER` `403`, `amount<=0` `400`, `distributorId=ALL` `400`, IDOR NPP 2 gửi `dist=1`+`amount=0` `403`), `DELETE /reports/expenses/:id` (`999999999` `404`, `abc` `400` không `500`, RBAC `DRIVER` `403`).
  - `020`–`022`: `Purchase Promo` (`200`, Excel `PK`, RBAC `SALES`/`DRIVER` `403`, IDOR NPP 2 `403`, `supplierId=abc` `400` không `500`) & `Distributor Performance` (ADMIN `200` + Excel `PK`, `ACCOUNTANT`/`SALES`/`DRIVER`/`WAREHOUSE_KEEPER` bị chặn `403`).
- **`payments-webhook.api.spec.ts` (`16 TCs`: `TC-RPT-API-023`..`038`):**
  - `023`–`025`: `GET /payments/orders/NON-EXISTENT-999999` (`404`), XSS/special orderCode (`404`, không `500`), kiểm tra lộ `sandboxEnabled: true` trên môi trường Staging!
  - `026`–`027`: `POST /payments/orders/NON-EXISTENT-999999/regenerate-vietqr` (`404`), khoảng trắng (`404`, không `500`).
  - `028`–`031`: `POST /payments/webhooks/sepay` — sai/thiếu `Authorization` header (`401`), body rỗng (`401`), giả mạo chữ ký (`401`).
  - `032`–`034`: `POST /payments/webhooks/payos` — thiếu/sai chữ ký HMAC-SHA256 (`401`), body rỗng (`401`).
  - `035`–`036`: `POST /payments/sandbox/confirm/NON-EXISTENT-999999` — trên Staging phải tắt sandbox (`403`, KHÔNG được trả `404` tức là sandbox đang mở công khai!).
  - `037`–`038`: `POST /payments/admin/confirm/NON-EXISTENT-999999` — chưa đăng nhập (`401`), `SALES`/`DRIVER`/`WAREHOUSE_KEEPER` (`403`), `ADMIN`/`ACCOUNTANT` (`404`).

### Phần B: Kiểm Thử E2E (`41 TCs` — 6 Lớp Checklist + Decision Tables + Mock 100% Thao Tác Ghi)
- **`reports-sales-pnl.e2e.spec.ts` (`26 TCs`: `TC-RPT-E2E-001`..`026`):**
  - `/reports/rpt057`: Default State, chuyển 3 chiều (`Sản phẩm`, `Đại lý`, `Nhân viên`), chuyển metric Doanh số/Sản lượng, chọn Preset ngày (`Hôm nay`, `7 ngày`, `Tháng này`, `Tùy chọn`), tìm kiếm & chống XSS, Xuất Excel (mock), lỗi API 500, kiểm tra typo `"VNBH"`.
  - `/reports/rpt061`: Default State, lọc trạng thái & ngày, tìm kiếm dòng hàng, phân trang khi > 50 dòng, hiển thị hàng tặng KM 0đ, Xuất Excel, lỗi API 500.
  - `/reports/profit-and-loss` & redirect `/accounting/pnl`: Default State, chuyển `Theo Quý`/`Theo Tháng`, đổi Năm tài chính (`2024`/`2025`/`2026`), chuyển chế độ biểu đồ, đóng/mở node Thu nhập/Chi phí trên bảng P&L, Xuất Excel, Làm mới, kiểm tra nút chết `"Tùy chọn khác"` (BUG), lỗi API 500, F5/Responsive.
- **`reports-finance-rbac.e2e.spec.ts` (`15 TCs`: `TC-RPT-E2E-027`..`041`):**
  - `/reports/ar-aging`: Default State, 4 KPI, biểu đồ 4 nhóm tuổi nợ, lọc tìm kiếm/trạng thái/ngày, Xuất Excel, lỗi API 500.
  - `/reports/cash-flow`: Default State, 4 KPI, đổi năm tài chính, Xuất Excel, Modal Ghi nhận Chi phí (Decision Table: số tiền rỗng/âm chặn submit, HQ Admin chưa chọn NPP báo lỗi, submit hợp lệ mock POST + Double-Click Guard, phím `Esc` BUG), Xóa khoản chi phí kiểm tra BUG xóa ngay không có Confirm Dialog!
  - `/reports/purchase-promo`: Default State, 4 KPI, lọc NCC/Trạng thái/Ngày, bảng PO + bù trừ KM, Xuất Excel, lỗi API 500.
  - `/reports/distributor-performance`: ADMIN xem bảng xếp hạng đa NPP, đổi năm tài chính, Xuất Excel, lỗi API 500.
  - Ma trận RBAC 5 vai trò trên cả 7 trang báo cáo:
    - `ADMIN`: vào được cả 7/7 trang.
    - `ACCOUNTANT`: vào được 6 trang, bị chặn `/reports/distributor-performance` (`ADMIN` only).
    - `SALES`, `WAREHOUSE_KEEPER`, `DRIVER`: bị chặn cả 7 trang báo cáo tài chính!
    - Chưa đăng nhập redirect `/login`, Multi-NPP isolation (`kt_kf1292` gửi `distributorId=2`).

---

## Bước 3 & Bước 4: Tự Đánh Giá Độ Bao Phủ (2 Vòng Rà Soát)
- **Vòng 1:** Đã phủ 13/13 `ReportController` + 6/6 `PaymentController` endpoints và toàn bộ 7 trang báo cáo tài chính/kế toán. Bổ sung kiểm tra `sandboxEnabled` public exposure, nút chết trên P&L, và xóa khoản chi phí không Confirm Dialog.
- **Vòng 2:** 100% API an toàn không ghi DB Staging; 100% ghi/xóa E2E dùng `page.route()` mock.
- **Trạng thái sẵn sàng:** **ĐẠT** → Chuyển sang **Bước 5: Tạo Automation với Playwright**.
