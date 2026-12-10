# BATCH-010 — Danh Sách Lỗi Phát Hiện (Module 11: Báo Cáo Tài Chính, Kế Toán & Thanh Toán)

- **Môi trường:** Staging (`https://dms-tradeledger-frontend-staging.onrender.com` & `https://dms-tradeledger-backend-staging.onrender.com/api`)
- **Ngày kiểm thử:** 10/12/2026
- **Kết quả Playwright:** **79 TCs** (`38 API` + `41 E2E`) — **61 Passed / 18 Failed / 0 Skipped** (18/18 Failed là lỗi sản phẩm thật, 0 False Positive).

---

## Tổng hợp theo mức độ nghiêm trọng

| Mức độ | Số lượng lỗi gốc | Mã lỗi |
|---|---|---|
| **CRITICAL** | 3 | `BUG-B10-001`, `BUG-B10-002`, `BUG-B10-003` |
| **HIGH** | 3 | `BUG-B10-004`, `BUG-B10-005`, `BUG-B10-006` |
| **MEDIUM** | 3 | `BUG-B10-007`, `BUG-B10-008`, `BUG-B10-009` |
| **LOW** | 1 | `BUG-B10-010` |

---

## Chi tiết từng lỗi

### [CRITICAL] `BUG-B10-001` — `PAYMENT_SANDBOX_MODE` mặc định `true` làm lộ endpoint `@Public() POST /payments/sandbox/confirm/:orderCode` công khai trên Staging
- **Test Cases chứng minh:** `TC-RPT-API-025`, `TC-RPT-API-035`.
- **Vị trí mã nguồn:** `backend/src/modules/payment/payment.service.ts:40-43`, `backend/src/modules/payment/payment.controller.ts`.
- **Hiện tượng:** `GET /payments/orders/:orderCode` trả công khai `sandboxEnabled: true`, và bất kỳ ai cũng gọi được `POST /payments/sandbox/confirm/:orderCode` (không cần đăng nhập, trả `404` tìm đơn thay vì `403` chặn sandbox) → kẻ xấu có thể tự đánh dấu đơn hàng VietQR đã thanh toán (`PAID`) với `COD = 0 đ`.
- **Khuyến nghị:** Đảo điều kiện mặc định thành `false` (chỉ bật khi `PAYMENT_SANDBOX_MODE === 'true'` VÀ không chạy production/staging công khai, đồng thời yêu cầu Admin JWT hoặc test key riêng).

### [CRITICAL] `BUG-B10-002` — Thiếu `@Roles()` / `@RequirePermissions()` trên 7/13 endpoint `ReportController` (`rpt057`, `rpt061`, `rpt005`, `profit-and-loss`, `operations-gantt`)
- **Test Cases chứng minh:** `TC-RPT-API-005`, `009`, `011`, `022`.
- **Vị trí mã nguồn:** `backend/src/modules/report/report.controller.ts`.
- **Hiện tượng:** Vai trò `DRIVER`, `WAREHOUSE_KEEPER` và `SALES` gọi được thẳng các API báo cáo tài chính/lãi lỗ `P&L` (`GET /reports/profit-and-loss`), báo cáo doanh số `RPT057`, `RPT061`, `RPT005` và tiến độ `operations-gantt` mà không bị chặn `403`.

### [CRITICAL] `BUG-B10-003` — Multi-NPP IDOR trên 12/13 endpoint Báo cáo & Chi phí hoạt động (`ReportController`)
- **Test Cases chứng minh:** `TC-RPT-API-006`, `009`, `012`, `016`, `017`, `018`, `020`, `022`.
- **Hiện tượng:** Người dùng NPP 2 (`kt_kf1292`) truyền `?distributorId=1` để đọc và tải Excel báo cáo doanh số, báo cáo lãi lỗ P&L, công nợ AR Aging, dòng tiền Cash Flow, bù trừ PO Promo và gửi chi phí hoạt động cho NPP 1 mà không bị chặn `403`.

### [HIGH] `BUG-B10-004` — Crash HTTP `500` do `BigInt(param)` không validate trên `/reports/profit-and-loss?distributorId=abc` và `DELETE /reports/expenses/abc`
- **Test Cases chứng minh:** `TC-RPT-API-013`, `TC-RPT-API-019`.

### [HIGH] `BUG-B10-005` — Xóa khoản chi phí hoạt động (`CashFlowReport.jsx:93`) thực thi 1-click `DELETE /reports/expenses/:id` ngay lập tức không có Confirm Dialog
- **Test Cases chứng minh:** `TC-RPT-E2E-033` ([ảnh chụp](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-010/reports/screenshots/b10-e2e-cashflow-delete-no-confirm-bug.png)).

### [HIGH] `BUG-B10-006` — `POST /reports/expenses` cho phép tạo chi phí khi `amount <= 0` hoặc `distributorId = ALL` hoặc thiếu validate `400`/`403` chặt chẽ
- **Test Cases chứng minh:** `TC-RPT-API-018`.

### [MEDIUM] `BUG-B10-007` — Sai chính tả `"VNBH"` thay vì `"NVBH"` (Nhân viên bán hàng) trên cả `RPT057` lẫn `RPT061`
- **Test Cases chứng minh:** `TC-RPT-E2E-006`, `TC-RPT-E2E-013`.

### [MEDIUM] `BUG-B10-008` — Nút `"Tùy chọn khác"` (`MoreHorizontal`) trên `ProfitLossStatement.jsx:166` là nút chết (không gắn handler) và trùng 2 dropdown kỳ báo cáo
- **Tài liệu ghi nhận:** [ảnh chụp](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-010/reports/screenshots/b10-e2e-pnl-dead-more-button-bug.png), `TC-RPT-E2E-021`.

### [MEDIUM] `BUG-B10-009` — BVA thiếu đồng bộ mã lỗi HTTP `400` trên các tham số query không hợp lệ (`status=INVALID_ENUM` trên `ar-aging`, `supplierId=abc` trên `purchase-promo`)
- **Test Cases chứng minh:** `TC-RPT-API-016`, `020`.

### [LOW] `BUG-B10-010` — Modal Ghi nhận Chi phí (`CashFlowReport`) thiếu phím `Escape` đóng modal
- **Test Cases chứng minh:** `TC-RPT-E2E-032`.
