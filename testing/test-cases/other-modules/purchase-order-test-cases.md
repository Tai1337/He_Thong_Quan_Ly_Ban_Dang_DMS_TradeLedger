# Test Cases – Purchase Orders & Receiving (`/purchase/*`)

## Thông tin khám phá chức năng
- **URL:** `/purchase/purchase-orders`, `/purchase/purchase-orders/create`, `/purchase/purchase-orders/:id`, `/purchase/receiving`
- **Thành phần giao diện đã quan sát:**
  - Danh sách PO (`5` đơn), lọc theo trạng thái (`Nháp`, `Chờ Admin duyệt`, `Admin đã duyệt`, `Đã nhận một phần`, `Hoàn tất`), nút `Lập Đơn đặt hàng mua`, `Xuất Excel`, `In PO`, `Duyệt`, `Nhận`.
  - Lập PO (`/purchase/purchase-orders/create`): Tìm nhanh SKU (`F2`), `Gợi ý hàng sắp hết (0)`, chọn NCC, chọn Kho nhập hàng, chọn ngày dự kiến (`+1 ngày`, `D+3 (Chuẩn)`, `+7 ngày`), `Lưu bản nháp`, `Lưu & Gửi Admin duyệt` (disabled khi 0 SKU).
  - Nhập kho D+3 (`/purchase/receiving`): Danh sách chuyến xe INBOUND (`INB-202611-9002`), bộ lọc ngày giao & trạng thái, nút `Tiến hành nhập kho`.

---

## Bảng Test Case

| Test Case ID | Module | Feature | Test Scenario | Test Type | Priority | Preconditions | Test Data | Test Steps | Expected Result | Actual Result | Status | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TC-PO-001 | Purchase Order | Danh sách PO | Hiển thị danh sách PO và lọc theo trạng thái | Positive | High | Đã đăng nhập quyền `ADMIN` | Trạng thái: `Chờ Admin duyệt` | 1. Mở `/purchase/purchase-orders`<br>2. Click chip lọc `Chờ Admin duyệt`<br>3. Bấm `Xoá bộ lọc` | Bảng hiển thị 5 PO ban đầu, lọc đúng khi chọn trạng thái và khôi phục sau `Xoá bộ lọc` | Lọc theo `Chờ Admin duyệt` và `Xoá bộ lọc` hiển thị đúng 5 đơn (7.7s) | Pass | |
| TC-PO-002 | Purchase Order | Chi tiết PO | Mở chi tiết PO `PO-202611-9003` và kiểm tra thông tin NCC, dòng hàng, lịch sử | Positive | High | Đang ở `/purchase/purchase-orders` | `/purchase/purchase-orders/3` | 1. Click vào đơn PO đầu tiên<br>2. Kiểm tra thông tin NCC, danh sách mặt hàng, tổng tiền, lịch sử xử lý | Hiển thị đúng `PO-202611-9003`, 2 mặt hàng, tổng `5.112.000 đ` và lịch sử xử lý chứng từ | Hiển thị đầy đủ danh sách mặt hàng và lịch sử xử lý chứng từ (8.6s) | Pass | |
| TC-PO-003 | Purchase Order | Lập PO khi chọn `Tất cả NPP` | Truy cập `/purchase/purchase-orders/create` khi Header đang chọn `ALL` | Business Logic | Critical | Header chọn `Toàn hệ thống (Tất cả NPP)` | `distributorId=ALL` | 1. Đảm bảo Header chọn `Toàn hệ thống (Tất cả NPP)`<br>2. Mở `/purchase/purchase-orders/create`<br>3. Theo dõi phản hồi API `/api/purchase-orders/replenishment-suggestions` | API không trả về HTTP 500 `Cannot convert ALL to a BigInt` (phải xử lý hợp lệ hoặc yêu cầu chọn NPP) | API `GET /api/purchase-orders/replenishment-suggestions?distributorId=ALL&warehouseId=1` trả HTTP `500`: `Cannot convert ALL to a BigInt` (8.7s) | Fail | **Application / Business Logic Bug** |
| TC-PO-004 | Purchase Order | Lập PO – Trạng thái nút Lưu | Kiểm tra nút `Lưu bản nháp` và `Lưu & Gửi Admin duyệt` bị khóa khi chưa có SKU | Validation / Boundary | High | Đang ở `/purchase/purchase-orders/create` với NPP cụ thể | 0 SKU | 1. Chọn NPP `NPP-TEST` trên Header<br>2. Mở `/purchase/purchase-orders/create`<br>3. Kiểm tra trạng thái disabled của 2 nút lưu khi `0 SKU` | Nút `Lưu bản nháp` và `Lưu & Gửi Admin duyệt` đều ở trạng thái `disabled` | Cả 2 nút lưu đều ở trạng thái `disabled` khi 0 SKU (7.7s) | Pass | |
| TC-PO-005 | Purchase Order | Nhập kho D+3 | Kiểm tra danh sách chuyến xe INBOUND và bộ lọc tại `/purchase/receiving` | Positive | High | Đã đăng nhập quyền `ADMIN` | Chuyến `INB-202611-9002` | 1. Mở `/purchase/receiving`<br>2. Kiểm tra KPI (`1` tổng chuyến xe, `1` đến ngày nhận)<br>3. Kiểm tra bộ lọc ngày giao & trạng thái | Hiển thị chuyến xe `INB-202611-9002` (`PO-202611-9002`) ở trạng thái `Chờ nhập kho` | Hiển thị đúng chuyến xe `INB-202611-9002` và bảng dữ liệu (8.8s) | Pass | Không bấm nhập kho hoàn tất thật |
| TC-PO-006 | Purchase Order | Duyệt PO & Nhập kho thật | Phê duyệt PO `PO-202611-9003` và hoàn tất nhập kho `INB-202611-9002` | Business Logic | High | PO đang ở `Chờ Admin duyệt` | `PO-202611-9003` | Thực hiện `Phê duyệt & Đặt hàng` và `Tiến hành nhập kho` | PO chuyển trạng thái, sinh chuyến xe D+3, tăng tồn kho lô | Không chạy tự động do nguyên tắc an toàn Staging | Blocked | Không phê duyệt/nhập kho chứng từ thật trên Staging |

