# Test Cases – Promotions & Claims (`/promotions`, `/promotions/claims`)

## Thông tin khám phá chức năng
- **URL:** `/promotions`, `/promotions/claims`
- **Thành phần giao diện đã quan sát:**
  - `/promotions`: Tabs lọc (`Tất cả (0)`, `Giảm % SKU (0)`, `Combo (0)`, `Mua N tặng M (0)`, `Bậc thang đơn (0)`), nút `Thu hồi KM (Ngày 1-10)`, `Tự động sinh nhanh`, `Tạo khuyến mãi tùy chỉnh`.
  - Modal `Tạo khuyến mãi tùy chỉnh`: `Tên chương trình *`, `Ngày bắt đầu *`, `Ngày kết thúc *`, `Mô tả thể lệ`, `Phạm vi áp dụng NPP`, `Số Công văn KM`, `Tỷ lệ giảm (%) *`, `SL mua tối thiểu`, `Giới hạn SL tối đa/đơn`, ô tìm SKU.
  - `/promotions/claims`: Danh sách `3` hồ sơ thu hồi khuyến mãi kèm nút `Duyệt`, `Từ chối`, `Công văn KM`, `Làm mới`.

---

## Bảng Test Case

| Test Case ID | Module | Feature | Test Scenario | Test Type | Priority | Preconditions | Test Data | Test Steps | Expected Result | Actual Result | Status | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TC-PRO-001 | Promotion | Danh sách CTKM (Empty State) | Kiểm tra giao diện Empty State và chuyển tab loại khuyến mãi | Positive | Medium | Đã đăng nhập quyền `ADMIN`; hiện có 0 CTKM | Các tab loại KM | 1. Mở `/promotions`<br>2. Click lần lượt từng tab (`Giảm % SKU`, `Combo`, `Mua N tặng M`, `Bậc thang đơn`, `Tất cả`) | Hiển thị thông báo `Chưa có chương trình khuyến mãi nào phù hợp`, không lỗi API/console | Chuyển các tab loại KM và hiển thị Empty State đúng (8.0s) | Pass | |
| TC-PRO-002 | Promotion | Tạo khuyến mãi – Validation | Submit modal `Tạo khuyến mãi tùy chỉnh` khi bỏ trống trường bắt buộc | Validation / Negative | High | Đang ở `/promotions` | Tên: `""`, Ngày: `""` | 1. Click `Tạo khuyến mãi tùy chỉnh`<br>2. Để trống `Tên chương trình *` và bấm nút Lưu/Tạo<br>3. Đóng modal | Form chặn lưu hoặc hiển thị thông báo lỗi bắt buộc nhập | Nút `Kích hoạt chương trình` chặn submit khi trống tên (7.8s) | Pass | An toàn Staging |
| TC-PRO-003 | Promotion | Tạo khuyến mãi – Boundary | Kiểm tra giá trị biên `Tỷ lệ giảm (%) *` (`0`, `-1`, `101`) và ngày kết thúc < ngày bắt đầu | Boundary | High | Modal `Tạo khuyến mãi tùy chỉnh` đang mở | `% = 0, -1, 101`; Ngày bắt đầu > Ngày kết thúc | 1. Nhập `Tên chương trình` thử nghiệm<br>2. Thử nhập `% = -1` và `% = 101`, chọn ngày kết thúc trước ngày bắt đầu<br>3. Kiểm tra phản hồi validation (không gửi dữ liệu hợp lệ lên server) | Hệ thống chặn hoặc báo lỗi tỷ lệ giảm giá ngoài khoảng `1–100%` và ngày kết thúc không hợp lệ | Modal chặn submit và giữ nguyên khi nhập tỷ lệ `101` (7.8s) | Pass | |
| TC-PRO-004 | Promotion | Thu hồi Khuyến mãi (Claims) | Kiểm tra danh sách hồ sơ Thu hồi Khuyến mãi và nút `Làm mới` | Positive | High | Đã đăng nhập quyền `ADMIN` | `/promotions/claims` | 1. Mở `/promotions/claims`<br>2. Kiểm tra bảng hiển thị 3 hồ sơ<br>3. Bấm `Làm mới` | Danh sách hiển thị đầy đủ các cột và 3 hồ sơ hiện có, làm mới không lỗi | Bảng hiển thị 3 hồ sơ và `Làm mới` tải lại thành công (9.4s) | Pass | |
| TC-PRO-005 | Promotion | Duyệt / Từ chối Thu hồi KM | Phê duyệt hoặc từ chối hồ sơ thu hồi khuyến mãi thật | Business Logic | High | Có hồ sơ ở trạng thái chờ duyệt | 3 hồ sơ trên Staging | Bấm `Duyệt` hoặc `Từ chối` hồ sơ thật | Trạng thái hồ sơ thay đổi và khấu trừ vào PO | Không chạy tự động do nguyên tắc an toàn Staging | Blocked | Tránh phê duyệt/từ chối chứng từ thật trên Staging |

