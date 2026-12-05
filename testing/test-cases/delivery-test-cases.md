# Test Cases – Delivery & Logistics (`/logistics/delivery-trips`)

## Thông tin khám phá chức năng
- **URL:** `/logistics/delivery-trips`, `/logistics/delivery-trips/:id`
- **Thành phần giao diện đã quan sát:**
  - Danh sách chuyến xe (`3` chuyến), các nút: `Điều Phối Tự Động (CVRP)`, `Khởi Tạo Chuyến Xe`, `Làm mới`, `In RPT002`, `Chi tiết`.
  - Modal `Khởi Tạo Chuyến Xe`: `Kho Xuất Hàng *`, `Ngày Hẹn Giao Hàng *`, Biển số xe (`VD: 59C-912.34`), Tài xế, `Tuyến Đường / Ghi Chú Chuyến Xe`.
  - Chi tiết chuyến xe (`/logistics/delivery-trips/2`): Thông tin tài xế, biển số, tiến trình trạng thái 5 bước (`Chờ xác nhận` → `Chờ xuất bến` → `Đang giao hàng` → `Hoàn tất giao nhận` → `Đã đóng chuyến`), tải trọng, tổng tiền & COD, bản đồ Leaflet + chỉ báo `VRP Engine Offline`, bảng đơn hàng phân bổ, nút in `RPT002`, `RPT004`, `RPT006`.

---

## Bảng Test Case

| Test Case ID | Module | Feature | Test Scenario | Test Type | Priority | Preconditions | Test Data | Test Steps | Expected Result | Actual Result | Status | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TC-DEL-001 | Delivery | Danh sách chuyến xe | Hiển thị danh sách chuyến xe giao hàng và trạng thái | Positive | High | Đã đăng nhập quyền `ADMIN` | N/A | 1. Mở `/logistics/delivery-trips`<br>2. Chờ API tải xong | Hiển thị tiêu đề `Quản Lý Chuyến Xe Vận Chuyển & Điều Phối Đơn Hàng` và bảng có 3 chuyến xe | Danh sách chuyến xe tải và hiển thị đúng (9.4s) | Pass | |
| TC-DEL-002 | Delivery | Chi tiết chuyến xe | Mở chi tiết chuyến xe `TRIP-20260909-002` và kiểm tra thông tin + bản đồ | Positive | High | Đang ở `/logistics/delivery-trips` | `TRIP-20260909-002` (`/logistics/delivery-trips/2`) | 1. Click `Chi tiết` hoặc mã chuyến `TRIP-20260909-002`<br>2. Kiểm tra thông tin tài xế, điểm giao, bản đồ và bảng đơn hàng | Hiển thị đúng thông tin tài xế `Đỗ Quốc Bảo`, đơn `SO-20260909-0006`, bản đồ Leaflet và 3 nút in chứng từ RPT002/004/006 | Hiển thị đúng `TRIP-20260909-002`, tài xế `Đỗ Quốc Bảo` và 3 nút in RPT002/004/006 (10.3s) | Pass | |
| TC-DEL-003 | Delivery | Khởi tạo chuyến xe – Validation | Submit modal `Khởi Tạo Chuyến Xe` khi bỏ trống các trường bắt buộc | Validation / Negative | High | Đang ở `/logistics/delivery-trips` | Kho / Ngày hẹn: trống | 1. Click `Khởi Tạo Chuyến Xe`<br>2. Để trống trường bắt buộc và bấm nút tạo/lưu<br>3. Đóng modal | Hệ thống chặn tạo hoặc hiển thị thông báo lỗi bắt buộc nhập | Modal chặn tạo và giữ nguyên khi thiếu trường bắt buộc (6.8s) | Pass | An toàn Staging |
| TC-DEL-004 | Delivery | Điều phối tự động (CVRP) | Kiểm tra trạng thái/hành vi khi VRP Engine Offline | Business Logic | Medium | Đang ở `/logistics/delivery-trips` | N/A | Quan sát thông báo/trạng thái VRP Engine khi mở chi tiết chuyến xe hoặc bấm CVRP | Nếu VRP Engine offline, UI thông báo rõ ràng, không crash toàn trang | Hiển thị chỉ báo `VRP Engine Offline` rõ ràng trên chi tiết chuyến xe (9.4s) | Pass | `NEEDS_CLARIFICATION` về việc kích hoạt dịch vụ VRP trên Staging |
| TC-DEL-005 | Delivery | Chuyển trạng thái & Chốt COD | Xác nhận bốc hàng, hoàn tất giao nhận và chốt COD trên chuyến xe thật | Business Logic | High | Có chuyến xe ở trạng thái `Chờ xác nhận` | `TRIP-20260909-002` | Thực hiện chuyển trạng thái chuyến xe và chốt COD thật | Trạng thái chuyến xe & đơn hàng cập nhật đồng bộ | Không chạy tự động do nguyên tắc an toàn Staging | Blocked | Không làm thay đổi trạng thái giao nhận thật |

