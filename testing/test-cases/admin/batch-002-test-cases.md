# Bộ Test Case Mở Rộng — BATCH-002: Module 2 — Quản Trị Hệ Thống & Đa NPP (Admin)

- **Dự án:** DMS-NPP TradeLedger
- **Phiên bản tài liệu:** `v2.0 (Expanded)` — Áp dụng chuẩn 6 lớp Kiểm thử Website (Anh Tester Checklist) + Bảng Quyết định (Decision Table) + Tách biệt thư mục `api/` và `e2e/`
- **Phạm vi (4 Phân hệ + Ma trận RBAC):**
  1. Quản lý Người dùng (`/admin/users`)
  2. Ma trận Phân quyền (`/admin/roles-permissions`)
  3. Quản lý Nhà Phân Phối trực thuộc (`/admin/distributors`)
  4. Quản trị Web Shop & Duyệt Khách hàng (`/admin/customer-approvals`)
- **Môi trường đối chiếu Staging:**
  - Frontend: `https://dms-tradeledger-frontend-staging.onrender.com`
  - Backend: `https://dms-tradeledger-backend-staging.onrender.com/api`
- **Cấu trúc phân tách Automation:**
  - `testing/automation/playwright/tests/batch-002/admin/api/` (`36` API TCs — `4` file)
  - `testing/automation/playwright/tests/batch-002/admin/e2e/` (`72` E2E TCs — `5` file)
- **An toàn dữ liệu Staging:** 100% thao tác ghi/xóa/khóa/duyệt hợp lệ được kiểm chứng bằng `page.route()` mock hoặc payload bị chặn 400/404/403 — không tạo/biến đổi dữ liệu thật trên Staging.

---

## BƯỚC 1: PHÂN TÍCH MÃ NGUỒN & ĐỐI CHIẾU GIAO DIỆN STAGING (MỞ RỘNG THEO 6 LỚP CHECKLIST WEB)

### 1.1. Phạm vi Unit Test hiện có trên CI/CD (Không lặp lại)
- `auth.service.spec.ts` chỉ kiểm thử unit mock `AuthService`; `DistributorService` và `ShopAdminService` có **0% Unit Test trên CI/CD**. Bộ kiểm thử tập trung vào HTTP contract thật, `BigInt`/Prisma Enum/DTO validation, cách ly đa NPP và toàn bộ 6 lớp tương tác giao diện Web.

### 1.2. Các phát hiện mới bổ sung từ soi mã nguồn theo 6 lớp Checklist Web (ngoài 10 lỗi API/UI đã ghi nhận ở v1.0)
1. **[Thiếu Confirm Dialog trên thao tác phá hủy — `UserManagement.jsx` L190 & `DistributorManagement.jsx` L158]:**
   - Bấm nút Khóa tài khoản (`ToggleRight`) hoặc Ngưng hoạt động NPP (`Power`) gọi thẳng API ngay lập tức **không có hộp thoại xác nhận** (rủi ro bấm nhầm khóa nhầm kế toán/NPP đang vận hành!). Trong khi `CustomerApprovals.jsx` L466 (`handleDeleteBanner`) lại có `confirm(...)`.
2. **[Thiếu phím `Esc` đóng Modal & thiếu `<label htmlFor>` — `UserManagement.jsx` & `DistributorManagement.jsx`]:**
   - Modal Thêm/Sửa User và Modal Thêm/Sửa NPP không hỗ trợ phím `Escape` để đóng, và toàn bộ `<label>` không gắn `htmlFor`/`id`.
3. **[Chính tả Combobox / Danh sách Vai trò trên DB Staging]:**
   - Vai trò `SALES` hiển thị `"Đại diện kinh doanh (VNBH)"` (sai chính tả `VNBH` thay vì `NVBH`) trên cả `/admin/users` và `/admin/roles-permissions`.
4. **[Tất cả các lỗi cốt lõi API/UI từ v1.0 tiếp tục được theo dõi đầy đủ]:**
   - `AuthService` trả `401` thay vì `404` (`toggle-status`, `roles/:id/permissions`).
   - `ShopAdminService.approveRegistration` cho `latitude/longitude = null | ""` lọt qua guard GPS (`Number(null) === 0`).
   - Crash `HTTP 500` diện rộng do `BigInt('abc')`, `.trim()` với dữ liệu sai kiểu, Prisma Enum sai, và `Invalid Date`.
   - Tìm kiếm SĐT trên `/admin/users` luôn rỗng; thiếu option `HQ` trong dropdown lọc; thiếu `minLength=6` ở ô mật khẩu.

---

## BƯỚC 2: DANH SÁCH TEST CASE CHI TIẾT MỞ RỘNG (108 TEST CASES AUTOMATION)

### Phân bổ tổng quan
| Phân hệ / File Spec | Thư mục | Số TC | Kỹ thuật áp dụng |
| --- | --- | :---: | --- |
| API Users & Roles | `api/admin-users-roles.api.spec.ts` | **12** | Black-box, White-box, BVA, HTTP Status |
| API Distributors & Multi-NPP | `api/admin-distributors.api.spec.ts` | **7** | Multi-NPP Isolation, EP, Type Safety |
| API Web Shop Admin | `api/admin-shop.api.spec.ts` | **11** | GPS BVA & Null Coercion, Prisma Enum, Date BVA |
| API RBAC Matrix (5 vai trò + Anon) | `api/admin-rbac.api.spec.ts` | **6** | Authorization & Token Security |
| E2E Quản lý Người dùng | `e2e/admin-users.e2e.spec.ts` | **20** | 6 lớp Web + Decision Table Modal + Confirm Dialog |
| E2E Ma trận Phân quyền | `e2e/admin-roles-permissions.e2e.spec.ts` | **11** | Matrix State + Label Click + Double-Click + F5 |
| E2E Quản lý NPP trực thuộc | `e2e/admin-distributors.e2e.spec.ts` | **15** | Multi-NPP E2E + Decision Table Modal + Confirm Dialog |
| E2E Quản trị Web Shop | `e2e/admin-customer-approvals.e2e.spec.ts` | **19** | Approve/Reject Decision Table + Confirm Cancel + Upload + Media |
| E2E RBAC UI, TopNav & Responsive | `e2e/admin-rbac.e2e.spec.ts` | **7** | 4 non-ADMIN roles + Anon + TopNav + Responsive |
| **Tổng Automation Playwright (`BATCH-002`)** | `api/` (36) + `e2e/` (72) | **108** | **Tách nguyên tử 100%, Data-Driven nhanh & sạch** |

---

### PHẦN A: KIỂM THỬ API (`api/`) — 36 Test Cases
*(Giữ nguyên đầy đủ 36 ca `TC-ADM-API-001` → `TC-ADM-API-036` đã kiểm chứng 100% chính xác trên Staging: 12 ca Users/Roles, 7 ca Distributors & Cách ly đa NPP, 11 ca Web Shop Admin & BVA GPS/Date/Enum, 6 ca RBAC 5 vai trò + Anonymous + Tampered JWT.)*

---

### PHẦN B: KIỂM THỬ E2E MỞ RỘNG (`e2e/`) — 72 Test Cases

#### B.1. Quản lý Người dùng (`/admin/users`) — `e2e/admin-users.e2e.spec.ts` (20 TCs)

| ID | Tên Test Case | Lớp Checklist | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
| --- | --- | --- | :---: | --- | --- |
| `TC-ADM-E2E-001` | Default State `/admin/users`: tiêu đề, bảng >= 10 dòng, badge vai trò/NPP/trạng thái, placeholder tìm kiếm, 0 lỗi JS | Lớp 1 (Default) | P0 | Mở `/admin/users` | Đủ cột bảng, nút `"Cấp tài khoản mới"`, 0 `pageerror` |
| `TC-ADM-E2E-002` | Combobox & Chính tả: dropdown đơn vị có lựa chọn `"HQ"` & tên vai trò `SALES` đúng chính tả `"NVBH"` (không phải `"VNBH"`) | Lớp 1 (Combobox) | P1 | Kiểm tra `<option>` của 2 dropdown | Có `value="HQ"` và không chứa typo `"VNBH"` |
| `TC-ADM-E2E-003` | Lọc danh sách người dùng theo NPP (`NPP-TEST`) | Lớp 2 (Filter) | P0 | Chọn `NPP-TEST` (`1`) | Mọi dòng hiển thị đều thuộc `NPP-TEST` |
| `TC-ADM-E2E-004` | Lọc theo Vai trò (`ACCOUNTANT`) & lọc kết hợp NPP + Vai trò | Lớp 2 (Filter) | P1 | Chọn `NPP-TEST` + `ACCOUNTANT` | Chỉ hiển thị kế toán thuộc `NPP-TEST` |
| `TC-ADM-E2E-005` | Tìm kiếm theo `username` (`KETOAN001`), hỗ trợ phím `Enter` & cắt khoảng trắng đầu/cuối (`"  KETOAN001  "`) | Lớp 3 + 4 (Search/Enter) | P1 | Nhập `"  KETOAN001  "` nhấn `Enter` | Hiển thị dòng `@KETOAN001` |
| `TC-ADM-E2E-006` | Tìm kiếm theo SĐT của user đang hiển thị trên bảng (đối chiếu cam kết placeholder `"SĐT"`) | Lớp 2 (UI-API Gap) | P1 | Lấy SĐT thật trên bảng, nhập tìm kiếm | Phải tìm ra user có SĐT đó *(bắt bug thiếu `phone` query)* |
| `TC-ADM-E2E-007` | Tìm kiếm với XSS (`<script>alert(1)</script>`) & từ khóa không tồn tại | Lớp 3 (XSS/Empty) | P1 | Nhập XSS payload, submit | 0 alert dialog, hiện `"Không tìm thấy tài khoản nào phù hợp"` |
| `TC-ADM-E2E-008` | Modal `"Cấp tài khoản mới"` Default State: đủ 4 dấu `*`, mật khẩu ẩn `type="password"`, vai trò/NPP mặc định chọn sẵn | Lớp 1 (Modal Default) | P1 | Bấm `"Cấp tài khoản mới"` | Đủ dấu `*`, `password` ẩn, vai trò mặc định chọn sẵn |
| `TC-ADM-E2E-009` | Modal Create — Đổi động Vai trò `ADMIN` ↔ `ACCOUNTANT` tự khóa/mở ô NPP | Lớp 2 (Dynamic UI) | P0 | Chọn `ADMIN` → chọn `ACCOUNTANT` | `ADMIN`: ô NPP `disabled` ghi `"Công ty chủ quản"`; `ACCOUNTANT`: hiện select NPP |
| `TC-ADM-E2E-010` | Modal Create Decision Table [1/6]: bỏ trống `Tên đăng nhập` | Lớp 2 (Decision Table) | P1 | `username=""`, các ô khác hợp lệ | HTML5 `required` chặn submit, 0 request POST |
| `TC-ADM-E2E-011` | Modal Create Decision Table [2/6]: bỏ trống `Họ và tên` | Lớp 2 (Decision Table) | P1 | `fullName=""`, các ô khác hợp lệ | HTML5 `required` chặn submit, 0 request POST |
| `TC-ADM-E2E-012` | Modal Create Decision Table [3/6]: nhập chỉ khoảng trắng `"   "` cho `Họ và tên` | Lớp 3 (Whitespace) | P1 | `fullName="   "` | Báo lỗi client `"Vui lòng nhập họ và tên"`, 0 request POST |
| `TC-ADM-E2E-013` | Modal Create Decision Table [4/6]: nhập Email sai định dạng (`"not-an-email"`) | Lớp 2 (Format) | P1 | `email="not-an-email"` | HTML5 `type="email"` chặn (`validity.valid === false`) |
| `TC-ADM-E2E-014` | Modal Create Decision Table [5/6]: Mật khẩu `< 6` ký tự (`"12345"`) kiểm chứng thuộc tính `minLength >= 6` | Lớp 3 (BVA `<6`) | P1 | Kiểm tra `minLength` trên ô mật khẩu | Phải có `minLength >= 6` *(bắt bug thiếu `minLength`)* |
| `TC-ADM-E2E-015` | Modal Create Decision Table [6/6]: Submit trùng `username` (`KETOAN001`) lên API thật | Lớp 2 (Server 400) | P0 | `username="KETOAN001"` | Hiện `.um-error-box` báo tồn tại, không tạo rác |
| `TC-ADM-E2E-016` | Modal Create — Chống Double-Click / Loading state (Mock `POST /auth/users` 201 delay `500ms`) | Lớp 4 (Double-Click) | P1 | Click submit liên tiếp 2 lần khi mock delay | Nút chuyển `"Đang lưu..."` & `disabled`, chỉ **1 request** được gửi |
| `TC-ADM-E2E-017` | Modal `"Sửa"` (`KETOAN001`): `username` bị `disabled` (read-only), pre-fill đúng dữ liệu, đóng sạch bằng `X`/`Hủy` | Lớp 1 + 2 (Read-only) | P0 | Mở Sửa `@KETOAN001` | `username` `disabled`, value=`KETOAN001`, đóng sạch |
| `TC-ADM-E2E-018` | Bàn phím `Tab` trong Modal & kiểm chứng phím `Esc` đóng Modal Tạo/Sửa User | Lớp 4 (Keyboard/Esc) | P2 | `Tab` qua ô nhập → nhấn `Escape` | Phím `Tab` đi tuần tự; nhấn `Esc` đóng modal *(bắt bug thiếu Esc handler)* |
| `TC-ADM-E2E-019` | Hộp thoại Xác nhận (Confirm Dialog) khi bấm `"Khóa tài khoản"` (Mock `PATCH /toggle-status` chặn ghi Staging) | Lớp 4 (Confirm Dialog) | P1 | Bấm nút khóa trên 1 dòng user | Phải hiện hộp thoại xác nhận trước khi gọi API *(bắt bug khóa ngay không hỏi!)* |
| `TC-ADM-E2E-020` | Error Handling HTTP 500 khi tải danh sách & `F5` (Refresh) trang `/admin/users` hoạt động sạch | Lớp 4 + 6 (500 & F5) | P1 | Mock 500 rồi unroute & `reload()` | Hiện `.um-error-box` khi 500; F5 tải lại bảng bình thường |

#### B.2. Ma trận Phân quyền (`/admin/roles-permissions`) — `e2e/admin-roles-permissions.e2e.spec.ts` (11 TCs)

| ID | Tên Test Case | Lớp Checklist | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
| --- | --- | --- | :---: | --- | --- |
| `TC-ADM-E2E-021` | Default State: 5 vai trò, 38 quyền gom nhóm, nút Lưu mặc định `disabled`, nút `"Khôi phục"` ẩn | Lớp 1 (Default) | P0 | Mở `/admin/roles-permissions` | Đủ 5 vai trò, 38 checkbox, Lưu `disabled` |
| `TC-ADM-E2E-022` | Chính tả danh sách Vai trò bên trái: kiểm tra không có typo `"VNBH"` | Lớp 1 (Spelling) | P2 | Đọc text danh sách `.rp-role-name` | Tên vai trò `SALES` đúng chính tả `"NVBH"` *(bắt typo `VNBH`)* |
| `TC-ADM-E2E-023` | Chuyển đổi liên tiếp giữa `ADMIN` → `ACCOUNTANT` → `DRIVER` đồng bộ bộ đếm và checkbox | Lớp 5 (Combined) | P0 | Click tuần tự 3 vai trò | `summary === checkedCount`, `ADMIN > DRIVER`, nút Lưu vẫn `disabled` |
| `TC-ADM-E2E-024` | Click trực tiếp vào nhãn chữ (`.rp-perm-name`) của quyền bật/tắt checkbox & kích hoạt `isDirty` | Lớp 4 (Label Click) | P1 | Click `.rp-perm-name` đầu tiên | Checkbox đảo trạng thái, nút Lưu bật, nút `"Khôi phục"` hiện |
| `TC-ADM-E2E-025` | Nút `"Chọn tất cả"` (`38/38`) & `"Bỏ chọn tất cả"` (`0/38`) | Lớp 2 (Bulk Select) | P1 | Bấm `"Chọn tất cả"` → `"Bỏ chọn tất cả"` | Bộ đếm cập nhật chính xác `38` → `0` |
| `TC-ADM-E2E-026` | Nút `"Chọn toàn bộ nhóm"` ↔ `"Bỏ chọn nhóm"` cập nhật đúng bộ đếm từng nhóm | Lớp 2 (Group Select) | P1 | Toggle nhóm đầu tiên 2 lần | Đổi text nút & bộ đếm `(k/n)` khớp 100% |
| `TC-ADM-E2E-027` | Nút `"Khôi phục"` hoàn tác mọi thay đổi chưa lưu về đúng trạng thái gốc | Lớp 2 (Reset State) | P1 | Sửa nhiều quyền → bấm `"Khôi phục"` | Quay về số quyền gốc, Lưu `disabled`, nút `"Khôi phục"` biến mất |
| `TC-ADM-E2E-028` | Chuyển sang vai trò khác khi đang có sửa đổi chưa lưu (`isDirty = true`) không làm trộn quyền | Lớp 5 (State Isolation) | P1 | Chọn tất cả ở `DRIVER` (không lưu) → click `ADMIN` | Nạp đúng quyền thật của `ADMIN`, `isDirty` reset về `false` |
| `TC-ADM-E2E-029` | Chống Double-Click & Lưu thành công (Mock `PUT` 200 delay `500ms`) | Lớp 4 + 5 (Double-Click) | P0 | Click Lưu 2 lần khi mock delay | Nút chuyển `"Đang lưu..."` & `disabled`, chỉ 1 request, hiện alert thành công |
| `TC-ADM-E2E-030` | Lưu thất bại (Mock `PUT` 500): hiện `.rp-alert.error` & giữ nguyên checkbox đang sửa | Lớp 6 (Error 500) | P1 | Mock `PUT` trả 500 | Hiện alert lỗi, nút Lưu vẫn bật để thử lại |
| `TC-ADM-E2E-031` | Nhấn `F5` (Refresh) khi đang sửa dở (`isDirty = true`): tải lại ma trận sạch từ Server | Lớp 4 (Browser F5) | P2 | Toggle 1 quyền → `reload()` | Khôi phục trạng thái Server, nút Lưu `disabled` |

#### B.3. Quản lý NPP trực thuộc (`/admin/distributors`) — `e2e/admin-distributors.e2e.spec.ts` (15 TCs)

| ID | Tên Test Case | Lớp Checklist | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
| --- | --- | --- | :---: | --- | --- |
| `TC-ADM-E2E-032` | Default State: 4 thẻ KPI (định dạng tiền `đ`), bảng 3 NPP, chip kho hàng, thống kê SO/PO, 0 lỗi JS | Lớp 1 (Default) | P0 | Mở `/admin/distributors` | Đủ 4 KPI, 3 dòng NPP, có chip kho & đơn vị `đ` |
| `TC-ADM-E2E-033` | Tìm kiếm NPP theo mã (`NPP-TEST`) bằng phím `Enter` và nút `"Tìm kiếm"` | Lớp 2 + 4 (Search/Enter) | P0 | Nhập `NPP-TEST`, nhấn `Enter` | Còn đúng 1 dòng `NPP-TEST` |
| `TC-ADM-E2E-034` | Tìm kiếm NPP với XSS (`<script>alert(1)</script>`) & chuỗi không tồn tại | Lớp 3 (XSS/Empty) | P1 | Nhập XSS payload | 0 alert dialog, hiện `"Chưa có Nhà Phân Phối phù hợp"` |
| `TC-ADM-E2E-035` | Lọc trạng thái `"Đang hoạt động"` (`true`) & `"Ngưng hợp tác"` (`false`) độc lập | Lớp 2 (Filter) | P1 | Chọn `true` → chọn `false` → chọn `""` | Kết quả bảng khớp đúng trạng thái lọc |
| `TC-ADM-E2E-036` | Luồng tích hợp Đa NPP: `"Vào NPP"` → đồng bộ Header Switcher + hiện nút `"Xem Toàn hệ thống"` → bấm `"Tài khoản"` sang `/admin/users?distributorId=1` → khôi phục `"ALL"` | Lớp 5 (Combined E2E) | P0 | Dòng `NPP-TEST` | Chuyển ngữ cảnh xuyên suốt Header ↔ Distributors ↔ Users khớp 100% |
| `TC-ADM-E2E-037` | Modal `"Thêm Đại lý NPP mới"` Default State: 2 dấu `*`, kênh mặc định `GT` (`GT`/`MT`/`KA`), hiện mục Kho & Kế toán ban đầu | Lớp 1 (Modal Default) | P1 | Bấm `"Thêm Đại lý NPP mới"` | Đủ 3 kênh `GT/MT/KA`, hiện `.npp-section-divider` |
| `TC-ADM-E2E-038` | Modal Create — Auto-uppercase ô `Mã NPP` khi nhập chữ thường (`npp-hcm-01`) | Lớp 2 (Formatting) | P1 | Gõ `npp-hcm-01` | Giá trị tự chuyển thành `NPP-HCM-01` |
| `TC-ADM-E2E-039` | Modal Create Decision Table [1/4]: bỏ trống `Mã NPP` | Lớp 2 (Decision Table) | P1 | `code=""`, `name="NPP Test"` | HTML5 `required` chặn, 0 request POST |
| `TC-ADM-E2E-040` | Modal Create Decision Table [2/4]: bỏ trống `Tên Nhà Phân Phối` | Lớp 2 (Decision Table) | P1 | `code="QA-01"`, `name=""` | HTML5 `required` chặn, 0 request POST |
| `TC-ADM-E2E-041` | Modal Create Decision Table [3/4]: nhập chỉ khoảng trắng `"   "` ở `Tên Nhà Phân Phối` | Lớp 3 (Whitespace) | P1 | `code="QA-01"`, `name="   "` | Báo lỗi client `"Vui lòng nhập Tên Nhà Phân Phối"`, 0 request POST |
| `TC-ADM-E2E-042` | Modal Create Decision Table [4/4]: nhập trùng mã `NPP-TEST` lên API thật | Lớp 2 (Server 400) | P0 | `code="npp-test"`, `name="Dup"` | Hiện `.npp-error-banner` báo trùng mã, không tạo rác |
| `TC-ADM-E2E-043` | Modal Create — Chống Double-Click / Loading state (Mock `POST /distributors` 201 delay `500ms`) | Lớp 4 (Double-Click) | P1 | Click submit 2 lần khi mock delay | Nút chuyển `"Đang lưu..."` & `disabled`, chỉ 1 request gửi đi |
| `TC-ADM-E2E-044` | Modal `"Sửa"` NPP (`NPP-TEST`): `Mã NPP` bị `disabled` (read-only), ẩn mục Kho/Kế toán ban đầu, pre-fill đúng | Lớp 1 + 2 (Read-only) | P0 | Bấm Sửa `NPP-TEST` | `code` `disabled`, ẩn `.npp-section-divider`, đóng sạch |
| `TC-ADM-E2E-045` | Hộp thoại Xác nhận (Confirm Dialog) khi bấm `"Ngưng hoạt động NPP"` (Mock `PATCH /toggle-status` chặn ghi Staging) | Lớp 4 (Confirm Dialog) | P1 | Bấm nút nguồn trên dòng `NPP-TEST` | Phải có hộp thoại xác nhận trước khi ngưng hoạt động NPP *(bắt bug ngưng ngay không hỏi!)* |
| `TC-ADM-E2E-046` | Error Handling HTTP 500 khi tải NPP & `F5` (Refresh) khôi phục bảng sạch | Lớp 4 + 6 (500 & F5) | P1 | Mock 500 rồi unroute & `reload()` | Hiện `.npp-error-banner` khi 500; F5 tải lại bình thường |

#### B.4. Quản trị Web Shop & Duyệt Khách hàng (`/admin/customer-approvals`) — `e2e/admin-customer-approvals.e2e.spec.ts` (19 TCs)

| ID | Tên Test Case | Lớp Checklist | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
| --- | --- | --- | :---: | --- | --- |
| `TC-ADM-E2E-047` | Tab 1 Default State: 3 tab chính, 4 KPI pills, dropdown loại TK mặc định `ALL` (`ALL`/`STORE`/`CONSUMER`), empty state sạch | Lớp 1 (Default) | P0 | Mở `/admin/customer-approvals` | Đủ 3 tab, 4 KPI, 3 option loại TK, 0 lỗi JS |
| `TC-ADM-E2E-048` | Tab 1 lọc 4 KPI pills + đổi loại TK + tìm kiếm XSS (`<script>alert(1)</script>`) không crash | Lớp 2 + 3 (Filter/XSS) | P1 | Click 4 pills + chọn `STORE` + nhập XSS | 0 alert, không crash khi Staging 0 hồ sơ |
| `TC-ADM-E2E-049` | Workbench (Mock hồ sơ `STORE` pending) — Default State: định danh, GPS, danh sách NPP gần nhất, 2 checkbox mặc định bỏ chọn | Lớp 1 (Workbench) | P0 | Mock 1 hồ sơ `id=9001` | Hiển thị đủ 4 block, 2 checkbox unchecked |
| `TC-ADM-E2E-050` | Workbench Decision Table Approve [1/5]: chưa tick cả 2 checkbox → bấm Phê duyệt | Lớp 2 (Decision Table) | P0 | `addr=false, gps=false` | Chặn client, **0 request PATCH approve** |
| `TC-ADM-E2E-051` | Workbench Decision Table Approve [2/5]: chỉ tick `addressVerified`, bỏ `coordinatesVerified` | Lớp 2 (Decision Table) | P0 | `addr=true, gps=false` | Chặn client, **0 request PATCH approve** |
| `TC-ADM-E2E-052` | Workbench Decision Table Approve [3/5]: chỉ tick `coordinatesVerified`, bỏ `addressVerified` | Lớp 2 (Decision Table) | P0 | `addr=false, gps=true` | Chặn client, **0 request PATCH approve** |
| `TC-ADM-E2E-053` | Workbench Decision Table Approve [4/5]: tick đủ 2 checkbox nhưng chọn NPP rỗng (`""`) | Lớp 2 (Decision Table) | P0 | `addr=true, gps=true, dist=""` | Chặn client, **0 request PATCH approve** |
| `TC-ADM-E2E-054` | Workbench Decision Table Approve [5/5]: click **nhãn (label)** để tick cả 2 checkbox + chọn NPP + Phê duyệt (Mock `200` delay `400ms` chống Double-Click) | Lớp 4 + 5 (Happy & Double-Click) | P0 | Click `<label>` 2 checkbox, bấm Phê duyệt 2 lần | Nút chuyển `"Đang xử lý..."` & `disabled`, chỉ **1 request** với `addressVerified:true, coordinatesVerified:true` |
| `TC-ADM-E2E-055` | Workbench Decision Table Reject [1/2]: ô lý do rỗng / chỉ khoảng trắng `"   "` → bấm Từ chối | Lớp 2 + 3 (Whitespace) | P0 | `reason="   "` | Chặn client, **0 request PATCH reject** |
| `TC-ADM-E2E-056` | Workbench Decision Table Reject [2/2]: nhập lý do hợp lệ → bấm Từ chối (Mock `200`) | Lớp 5 (Reject Flow) | P0 | `reason="Thiếu ảnh mặt tiền"` | Gửi `PATCH /reject` đúng payload, hiện toast thành công |
| `TC-ADM-E2E-057` | Tab 2 Deep-link `?tab=banners`: tự mở Tab 2, hiển thị 4 banner thực Staging & lọc theo vị trí slot | Lớp 5 (Deep-link) | P0 | Mở `?tab=banners` | Tab 2 active, lọc slot hoạt động chính xác |
| `TC-ADM-E2E-058` | Tab 2 Form Banner — Validation bỏ trống URL & nhập URL sai định dạng (`"not-a-url"`) bị HTML5 `type="url"` chặn | Lớp 2 (URL Format) | P1 | `imageUrl=""` và `"not-a-url"` | `checkValidity() === false`, 0 request POST |
| `TC-ADM-E2E-059` | Tab 2 Form Banner — Dán URL ảnh hiển thị ảnh Preview (`.banner-preview-img`) & chọn vị trí `SHORTCUT` mở ô `"Tên hiển thị dưới Icon"` | Lớp 1 + 2 (Preview/Dynamic) | P1 | Dán URL ảnh + chọn `SHORTCUT` | Ảnh preview hiển thị; input tiêu đề Icon xuất hiện |
| `TC-ADM-E2E-060` | Tab 2 Form Banner — Bấm `"Sửa"` 1 banner chuyển chế độ Sửa & bấm `"Hủy sửa"` reset form sạch | Lớp 2 (Edit/Cancel) | P1 | Bấm `"Sửa"` → `"Hủy sửa"` | Tiêu đề đổi đúng và reset sạch khi hủy |
| `TC-ADM-E2E-061` | Tab 2 Confirm Dialog Xóa Banner: bấm Thùng rác → hiện hộp thoại xác nhận → bấm **Hủy (Cancel)** không gọi `DELETE` | Lớp 4 (Confirm/Cancel) | P0 | Bấm nút xóa → bấm `Hủy` | Dialog hiện đúng nội dung, bấm Hủy đóng popup & **0 request DELETE** |
| `TC-ADM-E2E-062` | Tab 2 Upload File Banner: kiểm tra thuộc tính `accept="image/*"` & chọn file `.txt` giả lập lỗi upload không crash UI | Lớp 4 (Upload) | P2 | Kiểm tra input file + mock upload lỗi | Input có `accept="image/*"`, lỗi upload hiển thị toast an toàn |
| `TC-ADM-E2E-063` | Tab 3 `"Ảnh Danh Mục, SP & Bank"`: hiển thị đủ 3 khu vực (Danh mục, Bank VietQR 3 NPP, 6 SKU Sản phẩm) | Lớp 1 (Tab 3) | P1 | Mở Tab 3 | Đủ 3 section, `>= 2` bank cards, `>= 1` SKU sản phẩm |
| `TC-ADM-E2E-064` | Tab 3 Tìm kiếm Sản phẩm theo SKU thật, chuỗi không tồn tại (`0` dòng) & xóa tìm kiếm khôi phục danh sách | Lớp 2 (Search) | P1 | Tìm SKU đầu tiên → chuỗi ảo → rỗng | Lọc chính xác theo API & khôi phục đủ số dòng |
| `TC-ADM-E2E-065` | Tab 3 Lưu Bank VietQR (Mock `PATCH /bank` 200 delay `400ms` chống Double-Click) & Error Handling HTTP 500 trên Tab 1 | Lớp 4 + 6 (Double-Click/500) | P1 | Bấm `"Lưu tài khoản VietQR"` khi mock delay | Nút chuyển `"Đang lưu..."`, chỉ 1 request; Tab 1 mock 500 không crash trắng |

#### B.5. Ma trận Phân quyền UI Đa vai trò, TopNav & Responsive — `e2e/admin-rbac.e2e.spec.ts` (7 TCs)

| ID | Tên Test Case | Lớp Checklist | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
| --- | --- | --- | :---: | --- | --- |
| `TC-ADM-E2E-066` | Người dùng ẩn danh truy cập trực tiếp 4 route `/admin/*` đều bị chuyển hướng về `/login` | Lớp 6 (Anon Guard) | P0 | Context sạch | 4/4 route redirect `/login` |
| `TC-ADM-E2E-067` | Vai trò `ACCOUNTANT` (`KETOAN001`) bị chặn `403` trên cả 4 trang `/admin/*` | Lớp 6 (RBAC 403) | P0 | `KETOAN001` | 4/4 route chặn `403` |
| `TC-ADM-E2E-068` | Vai trò `WAREHOUSE_KEEPER` (`THUKHO001`) bị chặn `403` trên cả 4 trang `/admin/*` | Lớp 6 (RBAC 403) | P0 | `THUKHO001` | 4/4 route chặn `403` |
| `TC-ADM-E2E-069` | Vai trò `SALES` (`NVBH001`) bị chặn `403` trên cả 4 trang `/admin/*` | Lớp 6 (RBAC 403) | P0 | `NVBH001` | 4/4 route chặn `403` |
| `TC-ADM-E2E-070` | Vai trò `DRIVER` (`NVGH001`) bị chặn `403` trên cả 4 trang `/admin/*` | Lớp 6 (RBAC 403) | P0 | `NVGH001` | 4/4 route chặn `403` |
| `TC-ADM-E2E-071` | Điều hướng menu `"Hệ thống"` trên TopNav tuần tự qua cả 4 trang Admin + `F5` reload giữ đúng route | Lớp 4 + 5 (Nav/F5) | P1 | `ADMIN` mở menu `"Hệ thống"` | Không có broken link, cả 4 mục đều điều hướng chuẩn & giữ nguyên sau F5 |
| `TC-ADM-E2E-072` | Responsive Desktop (`1440×900`) & Mobile (`390×844`) trên cả 4 trang `/admin/*` | Lớp 1 (Responsive) | P2 | 2 viewport | Không tràn ngang nghiêm trọng (`overflow <= 40px`), heading hiển thị rõ |

---

## BƯỚC 3 & BƯỚC 4: ĐÁNH GIÁ ĐỘ CHI TIẾT, ĐỘ BAO PHỦ & CỔNG QUYẾT ĐỊNH

| Tiêu chí đánh giá | Trạng thái | Ghi chú kiểm chứng |
| --- | :---: | --- |
| Tách nguyên tử từng Test Case, cô lập lỗi 1-1 | **Đạt** | Mở rộng từ 22 E2E lên **72 E2E độc lập** (tổng **108 TCs** gồm 36 API + 72 E2E); mỗi nhánh validation/confirm/keyboard/XSS là 1 TC riêng. |
| Phủ đủ 6 lớp Checklist Website (Anh Tester) & Decision Table | **Đạt** | Đầy đủ Default State, Combobox Spelling, Decision Table (User Modal, NPP Modal, Approve/Reject Workbench, Banner Form), Whitespace, XSS, Keyboard (`Tab`/`Enter`/`Esc`), Label Click, Double-Click Loading, Confirm/Cancel Dialog, Upload, F5 Reload, TopNav Navigation, Responsive. |
| An toàn tuyệt đối cho Staging & Tốc độ thực thi tối ưu | **Đạt** | Dùng `test.describe.serial` + phiên đăng nhập chia sẻ theo từng màn hình và `page.route()` mock cho mọi nhánh ghi thành công / confirm / upload. |

- **Kết luận Bước 4:** **ĐẠT** → Chuyển sang **Bước 5** (Cập nhật 5 file E2E Playwright `BATCH-002` và chạy toàn bộ trên Staging sau khi `BATCH-001` hoàn tất).

---

## BƯỚC 5: KẾT QUẢ THỰC THI PLAYWRIGHT MỞ RỘNG TRÊN STAGING (2026-12-08)

- **Tổng kết:** **84 PASS / 24 FAIL / 0 SKIPPED** trên tổng **108 Test Cases** (**PASS Rate: 77.78%**).
  - Thư mục `api/` (`36` TCs): **19 PASS / 17 FAIL** (`52.78%`).
  - Thư mục `e2e/` (`72` TCs): **65 PASS / 7 FAIL** (`90.28%`).
- **7 Test Case E2E FAIL (100% lỗi thật):** `TC-ADM-E2E-002` (`BUG-ADM-010`/`011`), `TC-ADM-E2E-006` (`BUG-ADM-008`), `TC-ADM-E2E-014` (`BUG-ADM-009`), `TC-ADM-E2E-018` (`BUG-ADM-013`), `TC-ADM-E2E-019` (`BUG-ADM-014`), `TC-ADM-E2E-022` (`BUG-ADM-011`), `TC-ADM-E2E-045` (`BUG-ADM-015`).
- **Chi tiết báo cáo:** [report.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/report.md) | [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/bugs.md)
