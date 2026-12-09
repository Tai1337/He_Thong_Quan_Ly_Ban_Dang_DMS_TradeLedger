# BATCH-006 — Báo Cáo Kết Quả Kiểm Thử Module 6: Mua Hàng (PO) & Nhập Kho (Inbound Receiving)

## 1. Thông Tin Chung
- **Batch / Module:** `BATCH-006` — Module 6: Mua Hàng (`Purchase Orders`) & Nhập Kho (`Inbound Receiving`)
- **Môi trường kiểm thử:** Staging
  - Frontend: `https://dms-tradeledger-frontend-staging.onrender.com`
  - Backend API: `https://dms-tradeledger-backend-staging.onrender.com/api`
- **Cấu trúc Automation:**
  - Config: [playwright.batch-006.config.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright.batch-006.config.ts)
  - Bộ Test Cases: [batch-006-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/purchase/batch-006-test-cases.md)
  - Báo cáo lỗi chi tiết: [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/bugs.md)
  - Raw JSON: [results.json](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/results.json)
- **An toàn dữ liệu Staging:** 100% không tạo mới hay chỉnh sửa dữ liệu thật trên Staging (API chỉ chạy GET read-only + Negative/Validation/RBAC/IDOR an toàn không ghi DB; toàn bộ thao tác tạo/sửa/gửi/duyệt/từ chối/hủy/đóng/nhập kho E2E dùng `page.route()` mock).

## 2. Tổng Hợp Kết Quả Thực Thi
| Phân nhóm | Số file spec | Tổng TC | PASS | FAIL (Lỗi sản phẩm thật) | SKIP | Tỷ lệ PASS |
|---|---:|---:|---:|---:|---:|---:|
| **API (`b6-api`)** | 3 | 48 | 17 | 31 | 0 | 35.42% |
| **E2E (`b6-e2e`)** | 5 | 104 | 92 | 12 | 0 | 88.46% |
| **Tổng cộng** | **8** | **152** | **109** | **43** | **0** | **71.71%** |

> **Xác nhận chất lượng kiểm thử:** `0 skipped`, `0 false positives`, `0` lỗi mạng tức thời — toàn bộ **43 ca FAIL** (`31 API` + `12 E2E`) đều ánh xạ 1-1 tới các lỗi thực tế đã xác minh trên cả mã nguồn lẫn môi trường Staging.

## 3. Phân Bổ Lỗi Theo Mức Độ Nghiêm Trọng
| Mức độ | Số nhóm lỗi | Danh sách mã lỗi |
|---|---:|---|
| **CRITICAL** | 2 | `BUG-B6-001` (Thiếu `@Roles`/`@RequirePermissions` trên 14/16 endpoint), `BUG-B6-002` (IDOR xuyên NPP trên 14/16 endpoint) |
| **HIGH** | 4 | `BUG-B6-003` (`BigInt("ALL")` crash 500 trên replenishment-suggestions), `BUG-B6-004` (17 API crash HTTP 500 với BigInt/Enum/Date/Pagination), `BUG-B6-005` (SL nhận âm `-5` bị âm thầm bỏ qua), `BUG-B6-006` (Lộ nút Lập PO cho Thủ kho) |
| **MEDIUM** | 6 | `BUG-B6-007` (Bỏ trống `expDate` dù có dấu `*`), `BUG-B6-008` (KPI `/purchase/receiving` tính sai theo trang lọc), `BUG-B6-009` (Hardcode NPP trong Print PO Modal), `BUG-B6-010` (Raw enum tiếng Anh trên UI & Excel), `BUG-B6-011` (Copy D+3 1-level cũ), `BUG-B6-012` (`DmsSectionPanel` bỏ qua `badge`/`subtitle`) |
| **LOW** | 3 | `BUG-B6-013` (Thiếu phím `Esc` trên 2 modal), `BUG-B6-014` (Comment hardcode `"Administrator"` & không lưu DB), `BUG-B6-015` (Trộn tiếng Anh trên trang chi tiết PO) |
| **Tổng cộng** | **15** | |

## 4. Chi Tiết Kết Quả Theo Từng Spec File
1. [purchase-read-export.api.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-006/purchase/api/purchase-read-export.api.spec.ts) (`20 TCs`): `7 PASS / 13 FAIL` (`BUG-B6-001`, `BUG-B6-002`, `BUG-B6-003`, `BUG-B6-004`).
2. [purchase-workflow.api.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-006/purchase/api/purchase-workflow.api.spec.ts) (`18 TCs`): `5 PASS / 13 FAIL` (`BUG-B6-001`, `BUG-B6-002`, `BUG-B6-004`).
3. [purchase-receiving.api.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-006/purchase/api/purchase-receiving.api.spec.ts) (`10 TCs`): `5 PASS / 5 FAIL` (`BUG-B6-001`, `BUG-B6-004`).
4. [purchase-order-list.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-006/purchase/e2e/purchase-order-list.e2e.spec.ts) (`24 TCs`): `22 PASS / 2 FAIL` (`TC-PO-E2E-017` `BUG-B6-013`, `TC-PO-E2E-020` `BUG-B6-009`).
5. [purchase-order-form.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-006/purchase/e2e/purchase-order-form.e2e.spec.ts) (`24 TCs`): `21 PASS / 3 FAIL` (`TC-PO-E2E-043` `BUG-B6-010`, `TC-PO-E2E-046` `BUG-B6-011`, `TC-PO-E2E-048` `BUG-B6-003`).
6. [purchase-order-detail.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-006/purchase/e2e/purchase-order-detail.e2e.spec.ts) (`22 TCs`): `20 PASS / 2 FAIL` (`TC-PO-E2E-067` `BUG-B6-014`, `TC-PO-E2E-068` `BUG-B6-015`).
7. [purchase-receive.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-006/purchase/e2e/purchase-receive.e2e.spec.ts) (`22 TCs`): `18 PASS / 4 FAIL` (`TC-PO-E2E-077` `BUG-B6-005`, `TC-PO-E2E-079` `BUG-B6-010`, `TC-PO-E2E-085` `BUG-B6-008`, `TC-PO-E2E-090` `BUG-B6-007`).
8. [purchase-rbac-isolation.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-006/purchase/e2e/purchase-rbac-isolation.e2e.spec.ts) (`12 TCs`): `11 PASS / 1 FAIL` (`TC-PO-E2E-096` `BUG-B6-006`).

## 5. Điểm Đạt Yêu Cầu Tốt
- `JwtAuthGuard` chặn chuẩn `401` khi chưa đăng nhập; `@Roles('ADMIN')` trên `approve` & `reject` chặn chuẩn `403` cho cả 4 vai trò non-Admin (`ACCOUNTANT`, `WAREHOUSE_KEEPER`, `SALES`, `DRIVER`).
- `ProtectedRoute` trên Frontend tách biệt quyền truy cập tuyến tốt: `DRIVER`/`SALES` bị chặn cả 6 route, `WAREHOUSE_KEEPER` bị chặn `/create` & `/:id/edit` nhưng vào được `/receiving`, `ACCOUNTANT` bị chặn `/receiving` (`purchase_orders:receive`) và không thấy nút duyệt Admin.
- Trải nghiệm lập PO (`F2` tìm nhanh SKU, cộng dồn SKU trùng, drawer gợi ý hàng sắp hết, cảnh báo lệch giá > 15% & nút khôi phục giá chuẩn, dự tính bù trừ KM tiền & hàng 0đ, tách lô nhập kho, double-click guard, bảo vệ chống XSS) vận hành mượt mà với `92/104` E2E PASS (`88.46%`).

## 6. Ảnh Chụp Bằng Chứng (Screenshots)
- [b6-e2e-admin-all-replenishment-500-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/screenshots/b6-e2e-admin-all-replenishment-500-bug.png)
- [b6-e2e-detail-comment-hardcoded-admin-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/screenshots/b6-e2e-detail-comment-hardcoded-admin-bug.png)
- [b6-e2e-po-receive-raw-draft-enum-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/screenshots/b6-e2e-po-receive-raw-draft-enum-bug.png)
- [b6-e2e-print-modal-hardcoded-npp-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/screenshots/b6-e2e-print-modal-hardcoded-npp-bug.png)
- [b6-e2e-receiving-kpi-filtered-drop-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/screenshots/b6-e2e-receiving-kpi-filtered-drop-bug.png)
- [b6-e2e-thukho-po-create-btn-leak-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/screenshots/b6-e2e-thukho-po-create-btn-leak-bug.png)

## 7. Khuyến Nghị Ưu Tiên Khắc Phục
1. **Khẩn cấp (P0 — Security):** Vá ngay `BUG-B6-001` (bổ sung `@RequirePermissions` cho 14/16 endpoint) và `BUG-B6-002` (ép `distributorId` từ `@CurrentUser()` trên toàn bộ `PurchaseController`).
2. **Ưu tiên cao (P1 — Stability & Data Integrity):** Vá `BUG-B6-003` (`BigInt("ALL")` cho HQ Admin), `BUG-B6-004` (DTO/Pipe validation chống HTTP 500), `BUG-B6-005` (chặn SL nhận âm `-5`), `BUG-B6-006` (ẩn nút tạo/sửa PO với Thủ kho).
3. **Ưu tiên trung bình (P2 — UX & Business Polish):** Bắt buộc `expDate` trên Trip Receive (`BUG-B6-007`), trả summary toàn cục cho `/purchase/receiving` (`BUG-B6-008`), bỏ hardcode NPP trong phiếu in (`BUG-B6-009`), đồng bộ nhãn 7 trạng thái tiếng Việt (`BUG-B6-010`) và hỗ trợ `badge`/`subtitle` trong `DmsSectionPanel` (`BUG-B6-012`).
