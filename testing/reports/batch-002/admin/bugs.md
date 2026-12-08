# BUG REPORT — BATCH-002: MODULE 2 — QUẢN TRỊ HỆ THỐNG & ĐA NPP (ADMIN)

- **Đợt kiểm thử:** `BATCH-002`
- **Module:** Quản trị Hệ thống & Đa NPP (Users, Roles & Permissions, Distributors, Shop Admin / Customer Approvals)
- **Môi trường phát hiện:** Staging (`https://dms-tradeledger-frontend-staging.onrender.com` / `https://dms-tradeledger-backend-staging.onrender.com/api`)
- **Ngày ghi nhận:** 2026-12-08
- **Lưu ý bảo mật:** Toàn bộ mật khẩu, access token, refresh token, cookie và giá trị hash đã được lược bỏ khỏi báo cáo.

---

## BUG-ADM-001

- **Mã lỗi:** `BUG-ADM-001`
- **Test Case ID:** `TC-ADM-API-008`, `TC-ADM-API-011`, `TC-ADM-API-012`
- **Tên module:** Quản trị Hệ thống & Đa NPP (`AuthService`)
- **Tên chức năng:** Khóa/Mở khóa User (`PATCH /api/auth/users/:id/toggle-status`) & Đọc/Cập nhật quyền vai trò (`GET/PUT /api/auth/roles/:id/permissions`)
- **Mức độ nghiêm trọng:** **Critical**
- **Trạng thái:** FAIL
- **Loại lỗi:** API Contract / Session Stability

### 1. Tên lỗi
Các API `PATCH /api/auth/users/:id/toggle-status`, `GET /api/auth/roles/:id/permissions` và `PUT /api/auth/roles/:id/permissions` trả về `HTTP 401 Unauthorized` thay vì `HTTP 404 Not Found` khi ID không tồn tại.

### 2. Mô tả chi tiết
Khi Admin gọi các endpoint thao tác theo `:id` với một ID không tồn tại (ví dụ `999999`, hoặc bản ghi vừa bị xóa bởi một quản trị viên khác), Backend trả về `HTTP 401 Unauthorized` thay vì `404 Not Found`. Do lớp `apiFetch` trên Frontend diễn giải `401` là hết hạn phiên đăng nhập JWT, lỗi này có thể kích hoạt cơ chế refresh token / buộc đăng xuất Admin ra màn hình `/login` một cách oan uổng.

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Đã đăng nhập tài khoản `ADMIN` hợp lệ.
- **Dữ liệu sử dụng:** `id = 999999` (không tồn tại trong DB).
- **Vai trò tài khoản:** `ADMIN`.
- **Bước xuất hiện lỗi:** Ngay khi gọi một trong 3 endpoint trên với ID không tồn tại.

### 4. Các bước tái hiện lỗi
1. Đăng nhập `ADMIN` lấy `accessToken`.
2. Gọi `PATCH /api/auth/users/999999/toggle-status`.
3. Gọi `GET /api/auth/roles/999999/permissions`.
4. Gọi `PUT /api/auth/roles/999999/permissions` với body `{ "permissionIds": ["1"] }`.

### 5. Kết quả mong đợi
Cả 3 request phải trả về `HTTP 404 Not Found` kèm thông báo không tìm thấy tài khoản/vai trò.

### 6. Kết quả thực tế
Cả 3 request đều trả về `HTTP 401 Unauthorized`.

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`AuthService`).
- **Bằng chứng mã nguồn:** Trong [auth.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/auth.service.ts) các dòng `345`, `375` và `587`, khi `findUnique()` trả `null`, code ném `new UnauthorizedException(...)` thay vì `new NotFoundException(...)`.

### 8. Hướng giải quyết đề xuất
Đổi `UnauthorizedException` thành `NotFoundException` tại `getRolePermissions`, `updateRolePermissions` và `toggleUserStatus` trong `backend/src/modules/auth/auth.service.ts` (và cập nhật tương ứng unit test trong `auth.service.spec.ts`).

### 9. Bằng chứng lỗi
- **Playwright Error:** `Expected: 404`, `Received: 401` trên cả 3 ca `TC-ADM-API-008`, `TC-ADM-API-011`, `TC-ADM-API-012`.
- **Trace:** [TC-ADM-API-008 trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/test-results/api-admin-users-roles.api--8b2ec-à-ID-abc-trả-400-không-500--admin-api/trace.zip), [TC-ADM-API-011 trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/test-results/api-admin-users-roles.api--648db--ID-abc-phải-400-không-500--admin-api/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-ADM-002

- **Mã lỗi:** `BUG-ADM-002`
- **Test Case ID:** `TC-ADM-API-024`
- **Tên module:** Quản trị Web Shop & Duyệt Khách Hàng (`ShopAdminService`)
- **Tên chức năng:** Phê duyệt hồ sơ khách hàng Web Shop (`PATCH /api/shop/admin/registrations/:id/approve`)
- **Mức độ nghiêm trọng:** **High**
- **Trạng thái:** FAIL
- **Loại lỗi:** Validation Bypass / Data Integrity

### 1. Tên lỗi
`PATCH /api/shop/admin/registrations/:id/approve` bỏ lọt kiểm tra tọa độ GPS khi `latitude`/`longitude` là `null` hoặc chuỗi rỗng `""` (ép kiểu thành tọa độ `0, 0`).

### 2. Mô tả chi tiết
Hàm `approveRegistration` yêu cầu xác thực tọa độ GPS hợp lệ trong khoảng `[-90, 90]` và `[-180, 180]`. Tuy nhiên do dùng trực tiếp `Number(dto.latitude)` và `Number(dto.longitude)`, khi payload truyền `null` hoặc chuỗi rỗng `""`, JavaScript tự ép kiểu thành `0`. Số `0` vượt qua điều kiện `Number.isNaN(lat)` và nằm trong biên hợp lệ, khiến hệ thống bỏ qua guard GPS và có thể lưu tọa độ sai `(0, 0)` (Null Island giữa Đại Tây Dương) vào hồ sơ khách hàng & điểm bán (Retailer).

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Đã đăng nhập `ADMIN`.
- **Dữ liệu sử dụng:** `{ addressVerified: true, coordinatesVerified: true, distributorId: "1", latitude: null, longitude: null }` (hoặc `""`).
- **Vai trò tài khoản:** `ADMIN`.
- **Bước xuất hiện lỗi:** Gửi `PATCH /api/shop/admin/registrations/:id/approve`.

### 4. Các bước tái hiện lỗi
1. Đăng nhập `ADMIN` lấy `accessToken`.
2. Gọi `PATCH /api/shop/admin/registrations/999999/approve` với `addressVerified: true`, `coordinatesVerified: true`, `distributorId: "1"`, `latitude: null`, `longitude: null`.
3. Lặp lại với `latitude: ""`, `longitude: ""`.

### 5. Kết quả mong đợi
Cả 2 request phải bị chặn ngay tại bước kiểm tra GPS và trả về `HTTP 400 Bad Request` (`Tọa độ GPS (Vĩ độ / Kinh độ) không hợp lệ`).

### 6. Kết quả thực tế
Cả 2 request đều vượt qua kiểm tra GPS, đi tiếp xuống truy vấn CSDL và trả về `HTTP 404 Not Found` (với hồ sơ tồn tại thật sẽ ghi tọa độ `0, 0` vào DB).

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`ShopAdminService`).
- **Bằng chứng mã nguồn:** [shop-admin.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/shop/shop-admin.service.ts#L186-L190) không kiểm tra `dto.latitude === null || dto.latitude === undefined || String(dto.latitude).trim() === ''` trước khi gọi `Number(...)`.

### 8. Hướng giải quyết đề xuất
Kiểm tra rõ ràng đầu vào không phải `null`, `undefined`, chuỗi rỗng hoặc kiểu `boolean` trước khi chuyển sang `Number`, đồng thời dùng `Number.isFinite(lat) && Number.isFinite(lng)`.

### 9. Bằng chứng lỗi
- **Playwright Error:** `GPS null/null phải bị chặn 400 (thực tế 404 do Number(null/'')===0 lọt qua guard)` (`Expected: 400`, `Received: 404`).
- **Trace:** [TC-ADM-API-024 trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/test-results/api-admin-shop.api-BATCH-0-40509--180-và-Null-Empty-coercion-admin-api/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-ADM-003

- **Mã lỗi:** `BUG-ADM-003`
- **Test Case ID:** `TC-ADM-API-004`, `TC-ADM-API-007`, `TC-ADM-API-008`, `TC-ADM-API-011`, `TC-ADM-API-012`
- **Tên module:** Quản trị Người dùng & Phân quyền (`AuthController` / `AuthService`)
- **Tên chức năng:** Parse tham số ID / query `distributorId` trên các API `/api/auth/users*` và `/api/auth/roles*`
- **Mức độ nghiêm trọng:** **High**
- **Trạng thái:** FAIL
- **Loại lỗi:** Stability / Input Validation (Unhandled HTTP 500)

### 1. Tên lỗi
Các API Quản trị Người dùng & Vai trò bị crash `HTTP 500 Internal Server Error` khi truyền ID hoặc query `distributorId` không phải số nguyên (`invalid` / `abc`).

### 2. Mô tả chi tiết
Khi client truyền giá trị không thể chuyển thành `BigInt` vào query `?distributorId=invalid` hoặc path param `:id = abc` trên các API Auth Admin, `BigInt(...)` ném `SyntaxError` chưa được xử lý, trả về `HTTP 500` thay vì `400 Bad Request`.

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Đã đăng nhập `ADMIN`.
- **Dữ liệu sử dụng:** `distributorId=invalid`, `:id=abc`.
- **Vai trò tài khoản:** `ADMIN`.
- **Bước xuất hiện lỗi:** Gửi request với tham số không phải số.

### 4. Các bước tái hiện lỗi
1. Gọi `GET /api/auth/users?distributorId=invalid`.
2. Gọi `PUT /api/auth/users/abc` với `{ "fullName": "Test" }`.
3. Gọi `PATCH /api/auth/users/abc/toggle-status`.
4. Gọi `GET /api/auth/roles/abc/permissions` và `PUT /api/auth/roles/abc/permissions`.

### 5. Kết quả mong đợi
Tất cả các request trên phải trả về `HTTP 400 Bad Request` kèm thông báo ID không hợp lệ.

### 6. Kết quả thực tế
Tất cả trả về `HTTP 500 Internal Server Error`.

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`AuthController` / `AuthService`).
- **Bằng chứng mã nguồn:** [auth.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/auth.service.ts) gọi trực tiếp `BigInt(filters.distributorId)`, `BigInt(userId)`, `BigInt(roleId)` không kiểm tra regex `/^\d+$/` hoặc dùng pipe validate.

### 8. Hướng giải quyết đề xuất
Tạo helper hoặc NestJS Pipe dùng chung `ParseBigIntPipe` (validate `/^\d+$/` và ném `BadRequestException('ID không hợp lệ')`) áp dụng cho toàn bộ path param `:id` và query ID.

### 9. Bằng chứng lỗi
- **Playwright Error:** `Expected: 400`, `Received: 500` trên `TC-ADM-API-004`, `TC-ADM-API-007`.
- **Trace:** [TC-ADM-API-004 trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/test-results/api-admin-users-roles.api--80ece--dạng-invalid-và-biên--1-0--admin-api/trace.zip), [TC-ADM-API-007 trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/test-results/api-admin-users-roles.api--2594d-oleId-distributorId-ảo-400--admin-api/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-ADM-004

- **Mã lỗi:** `BUG-ADM-004`
- **Test Case ID:** `TC-ADM-API-019`, `TC-ADM-API-022`, `TC-ADM-API-025`, `TC-ADM-API-026`, `TC-ADM-API-029`, `TC-ADM-API-030`
- **Tên module:** Quản lý NPP & Quản trị Web Shop (`DistributorController`, `ShopAdminController`)
- **Tên chức năng:** Parse tham số `:id` / `distributorId` trên các API `/api/distributors/:id*` và `/api/shop/admin/*/:id*`
- **Mức độ nghiêm trọng:** **High**
- **Trạng thái:** FAIL
- **Loại lỗi:** Stability / Input Validation (Unhandled HTTP 500)

### 1. Tên lỗi
Toàn bộ các API nhận `:id` / `distributorId` thuộc `DistributorController` và `ShopAdminController` bị crash `HTTP 500` khi truyền chuỗi không phải số (`abc`).

### 2. Mô tả chi tiết
Các endpoint `PUT /api/distributors/abc`, `PATCH /api/distributors/abc/toggle-status`, `GET /api/shop/admin/registrations/abc`, `PATCH /api/shop/admin/registrations/:id/approve` (với `distributorId="abc"` hoặc `id="abc"`), `PATCH /reject`, `PATCH/DELETE /api/shop/admin/banners/abc`, `PATCH /products/abc/images`, `PATCH /categories/abc/image`, `PATCH /distributors/abc/bank` đều gọi thẳng `BigInt(...)` dẫn tới `HTTP 500`.

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Đã đăng nhập `ADMIN`.
- **Dữ liệu sử dụng:** `:id = "abc"` hoặc `distributorId = "abc"`.
- **Vai trò tài khoản:** `ADMIN`.
- **Bước xuất hiện lỗi:** Gửi request tới bất kỳ endpoint nêu trên.

### 4. Các bước tái hiện lỗi
1. Đăng nhập `ADMIN` lấy `accessToken`.
2. Gửi lần lượt `PUT /api/distributors/abc`, `GET /api/shop/admin/registrations/abc`, `PATCH /api/shop/admin/banners/abc`, `PATCH /api/shop/admin/products/abc/images`, `PATCH /api/shop/admin/categories/abc/image`, `PATCH /api/shop/admin/distributors/abc/bank`.

### 5. Kết quả mong đợi
Trả về `HTTP 400 Bad Request` với thông báo mã định danh không hợp lệ.

### 6. Kết quả thực tế
Trả về `HTTP 500 Internal Server Error`.

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`DistributorService`, `ShopAdminService`).
- **Bằng chứng mã nguồn:** [distributor.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/distributor.service.ts) và [shop-admin.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/shop/shop-admin.service.ts) không validate định dạng số nguyên trước khi gọi `BigInt()`.

### 8. Hướng giải quyết đề xuất
Áp dụng chung `ParseBigIntPipe` cho tất cả tham số `@Param('id')` và validate chuỗi số cho trường `distributorId` trong DTO.

### 9. Bằng chứng lỗi
- **Playwright Error:** `Expected: 400`, `Received: 500` trên 6 Test Cases (`TC-ADM-API-019`, `022`, `025`, `026`, `029`, `030`).
- **Trace:** [TC-ADM-API-019 trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/test-results/api-admin-distributors.api-440ea-D-999999-404-và-ID-abc-400--admin-api/trace.zip), [TC-ADM-API-030 trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/test-results/api-admin-shop.api-BATCH-0-6a1ae-D-999999-404-và-ID-abc-400--admin-api/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-ADM-005

- **Mã lỗi:** `BUG-ADM-005`
- **Test Case ID:** `TC-ADM-API-006`, `TC-ADM-API-018`, `TC-ADM-API-026`, `TC-ADM-API-028`
- **Tên module:** Quản trị Hệ thống (`AuthController`, `DistributorController`, `ShopAdminController`)
- **Tên chức năng:** Validate kiểu dữ liệu JSON body trên các API ghi (`POST /auth/users`, `POST /distributors`, `PATCH /reject`, `POST /banners`)
- **Mức độ nghiêm trọng:** **High**
- **Trạng thái:** FAIL
- **Loại lỗi:** Security / Input Validation (Unhandled HTTP 500)

### 1. Tên lỗi
Các API ghi dữ liệu quản trị bị crash `HTTP 500` (`TypeError: .trim is not a function`) khi nhận trường chuỗi sai kiểu dữ liệu (`number`/`boolean`).

### 2. Mô tả chi tiết
Cả 3 controller Admin đều khai báo `@Body() body: any` không có class DTO gắn decorator `class-validator` (`@IsString()`). Khi client gửi số hoặc boolean vào các trường chuỗi (`username: 12345`, `code: 12345`, `name: true`, `reason: 12345`, `imageUrl: 12345`), lệnh `.trim()` trong service ném `TypeError` gây `HTTP 500`.

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Đã đăng nhập `ADMIN`.
- **Dữ liệu sử dụng:** `{ username: 12345, fullName: true, roleId: "abc" }`, `{ code: 12345, name: true }`, `{ reason: 12345 }`, `{ imageUrl: 12345 }`.
- **Vai trò tài khoản:** `ADMIN`.
- **Bước xuất hiện lỗi:** Gửi JSON body với kiểu dữ liệu sai.

### 4. Các bước tái hiện lỗi
1. Gửi `POST /api/auth/users` với `{ "username": 12345, "fullName": true, "roleId": "abc" }`.
2. Gửi `POST /api/distributors` với `{ "code": 12345, "name": true }`.
3. Gửi `PATCH /api/shop/admin/registrations/999999/reject` với `{ "reason": 12345 }`.
4. Gửi `POST /api/shop/admin/banners` với `{ "imageUrl": 12345 }`.

### 5. Kết quả mong đợi
Tất cả phải trả về `HTTP 400 Bad Request` thông báo trường dữ liệu không đúng kiểu chuỗi.

### 6. Kết quả thực tế
Tất cả trả về `HTTP 500 Internal Server Error`.

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`AuthController`, `DistributorController`, `ShopAdminController`).
- **Bằng chứng mã nguồn:** Thiếu class DTO với `class-validator` (`@IsString`, `@IsNotEmpty`, `@IsOptional`) cho các endpoint quản trị; các service gọi thẳng `.trim()` mà không kiểm tra `typeof === 'string'`.

### 8. Hướng giải quyết đề xuất
Bổ sung đầy đủ DTO (`CreateUserDto`, `UpdateUserDto`, `CreateDistributorDto`, `UpdateDistributorDto`, `RejectCustomerDto`, `CreateBannerDto`) có `class-validator` kết hợp `ValidationPipe` toàn cục.

### 9. Bằng chứng lỗi
- **Playwright Error:** `Expected: 400`, `Received: 500` trên `TC-ADM-API-006`, `TC-ADM-API-018`, `TC-ADM-API-026`.
- **Trace:** [TC-ADM-API-006 trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/test-results/api-admin-users-roles.api--15389-IN-role-ảo-sai-kiểu-dữ-liệu-admin-api/trace.zip), [TC-ADM-API-018 trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/test-results/api-admin-distributors.api-c76e2-hải-trả-400-không-crash-500-admin-api/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-ADM-006

- **Mã lỗi:** `BUG-ADM-006`
- **Test Case ID:** `TC-ADM-API-021`
- **Tên module:** Quản trị Web Shop & Duyệt Khách Hàng (`ShopAdminService`)
- **Tên chức năng:** Lọc danh sách hồ sơ đăng ký (`GET /api/shop/admin/registrations`)
- **Mức độ nghiêm trọng:** **High**
- **Trạng thái:** FAIL
- **Loại lỗi:** Stability / Prisma Enum Validation (Unhandled HTTP 500)

### 1. Tên lỗi
`GET /api/shop/admin/registrations` bị crash `HTTP 500` khi query `status` hoặc `accountType` chứa giá trị ngoài Enum hợp lệ.

### 2. Mô tả chi tiết
Khi gọi `GET /api/shop/admin/registrations?status=INVALID_STATUS` hoặc `?accountType=INVALID_TYPE`, backend gán thẳng chuỗi query vào điều kiện `where` Prisma cho cột kiểu Enum (`CustomerApprovalStatus` / `CustomerAccountType`), khiến Prisma ném `PrismaClientValidationError` và trả về `HTTP 500`.

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Đã đăng nhập `ADMIN`.
- **Dữ liệu sử dụng:** `status=INVALID_STATUS`, `accountType=INVALID_TYPE`.
- **Vai trò tài khoản:** `ADMIN`.
- **Bước xuất hiện lỗi:** Gửi query filter không thuộc tập Enum.

### 4. Các bước tái hiện lỗi
1. Gọi `GET /api/shop/admin/registrations?status=INVALID_STATUS` kèm JWT `ADMIN`.
2. Gọi `GET /api/shop/admin/registrations?accountType=INVALID_TYPE`.

### 5. Kết quả mong đợi
Trả về `HTTP 400 Bad Request` (hoặc bỏ qua filter không hợp lệ và trả `200` an toàn), không được trả `500`.

### 6. Kết quả thực tế
Trả về `HTTP 500 Internal Server Error`.

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`ShopAdminService`).
- **Bằng chứng mã nguồn:** [shop-admin.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/shop/shop-admin.service.ts#L43-L49) không kiểm tra whitelist giá trị Enum trước khi gán vào `where.approvalStatus` / `where.accountType`.

### 8. Hướng giải quyết đề xuất
Validate `status` ∈ `['PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'ALL']` và `accountType` ∈ `['STORE', 'CONSUMER', 'ALL']` (dùng `@IsEnum` trong Query DTO hoặc ném `BadRequestException`).

### 9. Bằng chứng lỗi
- **Playwright Error:** `status=INVALID_STATUS gây crash HTTP 500 thay vì 400`.
- **Trace:** [TC-ADM-API-021 trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/test-results/api-admin-shop.api-BATCH-0-abe93-D-TYPE-không-được-crash-500-admin-api/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-ADM-007

- **Mã lỗi:** `BUG-ADM-007`
- **Test Case ID:** `TC-ADM-API-028`
- **Tên module:** Quản trị Web Shop (`ShopAdminService`)
- **Tên chức năng:** Tạo / Cập nhật Banner Quảng cáo (`POST/PATCH /api/shop/admin/banners`)
- **Mức độ nghiêm trọng:** **Medium**
- **Trạng thái:** FAIL
- **Loại lỗi:** Input Validation (Invalid Date HTTP 500)

### 1. Tên lỗi
`POST /api/shop/admin/banners` trả về `HTTP 500` khi `startDate` hoặc `endDate` có định dạng ngày không hợp lệ (`"not-a-date"`).

### 2. Mô tả chi tiết
Hàm `createBanner` chuyển `body.startDate` qua `new Date(body.startDate)` nhưng không kiểm tra `Number.isNaN(date.getTime())`. Đối tượng `Invalid Date` được truyền thẳng vào `prisma.shopBanner.create()` gây lỗi `HTTP 500`.

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Đã đăng nhập `ADMIN`.
- **Dữ liệu sử dụng:** `{ imageUrl: "https://res.cloudinary.com/demo/image/upload/sample.jpg", startDate: "not-a-date" }`.
- **Vai trò tài khoản:** `ADMIN`.
- **Bước xuất hiện lỗi:** Gửi `POST /api/shop/admin/banners`.

### 4. Các bước tái hiện lỗi
1. Đăng nhập `ADMIN`.
2. Gửi `POST /api/shop/admin/banners` với `imageUrl` hợp lệ và `startDate: "not-a-date"`.

### 5. Kết quả mong đợi
Trả về `HTTP 400 Bad Request` (`Ngày bắt đầu/kết thúc không hợp lệ`).

### 6. Kết quả thực tế
Trả về `HTTP 500 Internal Server Error`.

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`ShopAdminService`).
- **Bằng chứng mã nguồn:** [shop-admin.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/shop/shop-admin.service.ts#L436-L440) (và tương tự tại `updateBanner` L469–475) thiếu kiểm tra `Number.isNaN(startDate.getTime())` / `Number.isNaN(endDate.getTime())`.

### 8. Hướng giải quyết đề xuất
Kiểm tra tính hợp lệ của đối tượng `Date` sau khi parse và ném `BadRequestException` nếu `Number.isNaN(d.getTime())`.

### 9. Bằng chứng lỗi
- **Playwright Error:** `startDate="not-a-date" không được crash 500 (thực tế: 500)`.
- **Trace:** [TC-ADM-API-028 trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/test-results/api-admin-shop.api-BATCH-0-00f9a-ngày-sai-định-dạng-sai-kiểu-admin-api/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-ADM-008

- **Mã lỗi:** `BUG-ADM-008`
- **Test Case ID:** `TC-ADM-API-003`
- **Tên module:** Quản lý Người dùng (`AuthService` / `UserManagement.jsx`)
- **Tên chức năng:** Tìm kiếm người dùng theo từ khóa (`GET /api/auth/users?search=...`)
- **Mức độ nghiêm trọng:** **Medium**
- **Trạng thái:** FAIL
- **Loại lỗi:** Functional / UI-API Mismatch

### 1. Tên lỗi
Chức năng tìm kiếm người dùng theo Số điện thoại (`SĐT`) luôn trả về danh sách rỗng dù giao diện cam kết tìm theo SĐT.

### 2. Mô tả chi tiết
Trên trang `/admin/users`, ô tìm kiếm hiển thị placeholder `"Tìm theo họ tên, username, email, SĐT..."`. Tuy nhiên khi Admin nhập đúng số điện thoại của một nhân sự đang tồn tại trong hệ thống (ví dụ `0908111222`), API `GET /api/auth/users?search=0908111222` trả về `[]` (0 bản ghi).

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Đã đăng nhập `ADMIN`; trong hệ thống có tài khoản đã lưu số điện thoại (`0908111222`).
- **Dữ liệu sử dụng:** `search = "0908111222"`.
- **Vai trò tài khoản:** `ADMIN`.
- **Bước xuất hiện lỗi:** Gọi `GET /api/auth/users?search=0908111222` hoặc nhập SĐT đó vào ô tìm kiếm trên `/admin/users`.

### 4. Các bước tái hiện lỗi
1. Gọi `GET /api/auth/users` lấy SĐT của 1 user đang có dữ liệu `phone` (ví dụ `0908111222`).
2. Gọi `GET /api/auth/users?search=0908111222`.

### 5. Kết quả mong đợi
Trả về ít nhất 1 bản ghi khớp với user có SĐT `0908111222`.

### 6. Kết quả thực tế
Trả về mảng rỗng `[]` (`0` bản ghi).

### 7. Nguyên nhân thất bại
- **Thành phần:** Backend (`AuthService.getAllUsers`).
- **Bằng chứng mã nguồn:** [auth.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/auth.service.ts#L416-L422) chỉ tìm kiếm trong `fullName`, `username`, `email`, hoàn toàn bỏ sót trường `phone` so với mô tả trên [UserManagement.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Admin/UserManagement/UserManagement.jsx#L227).

### 8. Hướng giải quyết đề xuất
Bổ sung `{ phone: { contains: q } }` vào mảng `where.OR` trong `AuthService.getAllUsers()`.

### 9. Bằng chứng lỗi
- **Playwright Error:** `UI placeholder cam kết tìm theo SĐT nhưng search="0908111222" trả về 0 bản ghi`.
- **Trace:** [TC-ADM-API-003 trace.zip](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/test-results/api-admin-users-roles.api--0ebc1-m-chứng-tìm-theo-SĐT-phone--admin-api/trace.zip)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-ADM-009

- **Mã lỗi:** `BUG-ADM-009`
- **Test Case ID:** `TC-ADM-E2E-003`
- **Tên module:** Quản lý Người dùng (`UserManagement.jsx` & `AuthService`)
- **Tên chức năng:** Cấp tài khoản mới (`/admin/users` — Modal `"Cấp tài khoản mới"`)
- **Mức độ nghiêm trọng:** **Medium**
- **Trạng thái:** FAIL
- **Loại lỗi:** Functional / Security Validation Gap

### 1. Tên lỗi
Ô `"Mật khẩu khởi tạo *"` ghi `"Tối thiểu 6 ký tự"` nhưng cả Frontend lẫn Backend (`AuthService.createUser`) đều không kiểm tra độ dài mật khẩu tối thiểu.

### 2. Mô tả chi tiết
Trong modal `"Cấp tài khoản mới"`, trường mật khẩu hiển thị placeholder `"Tối thiểu 6 ký tự"`, nhưng thẻ `<input type="password">` không gắn `minLength={6}`, hàm `handleSubmitModal()` không kiểm tra độ dài, và phía Backend `AuthService.createUser()` cũng trực tiếp hash mật khẩu mà không kiểm tra `password.length >= 6`, cho phép cấp tài khoản với mật khẩu quá yếu (1–5 ký tự).

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Đã đăng nhập `ADMIN` và mở trang `/admin/users`.
- **Dữ liệu sử dụng:** Nhập mật khẩu 5 ký tự trong modal `"Cấp tài khoản mới"`.
- **Vai trò tài khoản:** `ADMIN`.
- **Bước xuất hiện lỗi:** Kiểm tra ràng buộc input và submit form.

### 4. Các bước tái hiện lỗi
1. Đăng nhập `ADMIN` và vào `/admin/users`.
2. Bấm `"Cấp tài khoản mới"`.
3. Kiểm tra thuộc tính `minLength` của ô `Mật khẩu khởi tạo *` và nhập mật khẩu 5 ký tự.

### 5. Kết quả mong đợi
Input có `minLength={6}` (chặn phía client) và Backend `POST /api/auth/users` (cũng như `PUT /api/auth/users/:id` khi reset password) kiểm tra độ dài tối thiểu 6 ký tự, trả `400` nếu ngắn hơn.

### 6. Kết quả thực tế
Thuộc tính `minLength` trên input bằng `null` (`0`), và `AuthService.createUser()` không có bất kỳ kiểm tra độ dài mật khẩu nào.

### 7. Nguyên nhân thất bại
- **Thành phần:** Frontend (`UserManagement.jsx`) & Backend (`AuthService`).
- **Bằng chứng mã nguồn:** [UserManagement.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Admin/UserManagement/UserManagement.jsx#L468-L475) thiếu `minLength={6}`; [auth.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/auth/auth.service.ts#L500-L501) hash thẳng `dto.password` không kiểm tra độ dài.

### 8. Hướng giải quyết đề xuất
Thêm `minLength={6}` và kiểm tra độ dài trên Frontend; bổ sung `@MinLength(6)` trong `CreateUserDto` / guard `if (dto.password && dto.password.length < 6)` trong `AuthService.createUser()` & `updateUser()`.

### 9. Bằng chứng lỗi
- **Playwright Error:** `Ô mật khẩu ghi placeholder "Tối thiểu 6 ký tự" nhưng thiếu thuộc tính minLength>=6 trên input` (`Expected: >= 6`, `Received: 0`).
- **Ảnh chụp màn hình:** [TC-ADM-E2E-003-missing-password-minlength.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/screenshots/TC-ADM-E2E-003-missing-password-minlength.png)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## BUG-ADM-010

- **Mã lỗi:** `BUG-ADM-010`
- **Test Case ID:** `TC-ADM-E2E-002`
- **Tên module:** Quản lý Người dùng (`UserManagement.jsx`)
- **Tên chức năng:** Bộ lọc theo đơn vị / NPP trực thuộc trên `/admin/users`
- **Mức độ nghiêm trọng:** **Low**
- **Trạng thái:** FAIL
- **Loại lỗi:** Functional / UI-API Gap

### 1. Tên lỗi
Dropdown lọc đơn vị trên trang `/admin/users` thiếu lựa chọn lọc riêng `"HQ — Công ty chủ quản"` dù Backend đã hỗ trợ `?distributorId=HQ`.

### 2. Mô tả chi tiết
Backend `GET /api/auth/users?distributorId=HQ` đã xử lý đầy đủ việc lọc các tài khoản Công ty chủ quản (`distributorId: null`, đã xác minh PASS ở `TC-ADM-API-002`). Tuy nhiên trên giao diện `/admin/users`, dropdown lọc đơn vị chỉ hiển thị `"Tất cả đơn vị (Công ty & Các NPP)"` và 3 đại lý NPP (`1`, `2`, `3`), không có lựa chọn lọc riêng nhóm tài khoản HQ.

### 3. Điều kiện xuất hiện lỗi
- **Điều kiện ban đầu:** Đã đăng nhập `ADMIN` tại `/admin/users`.
- **Dữ liệu sử dụng:** Dropdown lọc đơn vị `.um-filter-selects select`.
- **Vai trò tài khoản:** `ADMIN`.
- **Bước xuất hiện lỗi:** Mở danh sách lựa chọn của dropdown lọc đơn vị.

### 4. Các bước tái hiện lỗi
1. Đăng nhập `ADMIN` và truy cập `/admin/users`.
2. Mở dropdown lọc đơn vị đầu tiên (`"Tất cả đơn vị (Công ty & Các NPP)"`).

### 5. Kết quả mong đợi
Có lựa chọn `<option value="HQ">Công ty chủ quản (HQ)</option>` để Admin lọc nhanh nhân sự khối tổng công ty.

### 6. Kết quả thực tế
Chỉ có các option `["", "1", "2", "3"]`, không có `"HQ"`.

### 7. Nguyên nhân thất bại
- **Thành phần:** Frontend (`UserManagement.jsx`).
- **Bằng chứng mã nguồn:** [UserManagement.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Admin/UserManagement/UserManagement.jsx#L237-L244) chỉ map mảng `distributors` sau option `""`.

### 8. Hướng giải quyết đề xuất
Bổ sung `<option value="HQ">Công ty chủ quản (HQ)</option>` ngay dưới option `"Tất cả đơn vị"` trong `UserManagement.jsx`.

### 9. Bằng chứng lỗi
- **Playwright Error:** `Expected value: "HQ"`, `Received array: ["", "1", "2", "3"]`.
- **Ảnh chụp màn hình:** [TC-ADM-E2E-002-missing-hq-filter.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/screenshots/TC-ADM-E2E-002-missing-hq-filter.png)

### 10. Khả năng tái hiện
Luôn xảy ra (100%).

---

## Các ghi nhận phụ trợ (OPEN — Non-blocking)

- **BUG-ADM-011 (`Low` — Data/UI Typo):** Tên vai trò `SALES` trên DB Staging đang hiển thị `"Đại diện kinh doanh (VNBH)"` thay vì `"NVBH"` (xuất hiện trên dropdown lọc `/admin/users` và cột vai trò `/admin/roles-permissions`).
- **BUG-ADM-012 (`Low` — Frontend Error Handling):** Trong [CustomerApprovals.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Admin/CustomerApprovals/CustomerApprovals.jsx#L1141-L1144), nút `"Ẩn"` / `"Hiện"` banner gọi trực tiếp `await updateAdminShopBanner(...)` mà không bọc `try/catch`, dễ phát sinh unhandled promise rejection nếu API lỗi.


---

## Các lỗi MỚI bổ sung qua Bộ Mở Rộng v2.0 (6 Lớp Checklist Web & Decision Table)

## BUG-ADM-013

- **Mã lỗi:** `BUG-ADM-013` | **Test Case ID:** `TC-ADM-E2E-018` | **Mức độ:** **Low** | **Loại:** Keyboard UX
- **1. Tên lỗi:** Nhấn phím `Esc` không đóng được Modal `"Cấp tài khoản mới"` / `"Cập nhật tài khoản"` trên `/admin/users`.
- **2. Mô tả chi tiết:** Khi đang mở modal trên trang Quản lý Người dùng, nhấn phím `Escape` không có tác dụng (trong khi `DmsTopNav` và `Login` đều hỗ trợ `Esc` đóng modal).
- **3. Điều kiện:** Đã đăng nhập `ADMIN`, mở Modal trên `/admin/users`.
- **4. Tái hiện:** Vào `/admin/users` → bấm `"Cấp tài khoản mới"` → nhấn phím `Escape`.
- **5. Mong đợi:** Modal tự đóng lại sạch sẽ.
- **6. Thực tế:** Modal vẫn giữ nguyên mở trên màn hình.
- **7. Nguyên nhân:** [UserManagement.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Admin/UserManagement/UserManagement.jsx#L357-L489) (và tương tự `DistributorManagement.jsx`) thiếu `keydown` listener xử lý `Escape`.
- **8. Hướng sửa:** Thêm `useEffect` lắng nghe phím `Escape` đóng modal khi `isModalOpen === true`.
- **9. Bằng chứng:** [TC-ADM-E2E-018-modal-esc-not-working.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/screenshots/TC-ADM-E2E-018-modal-esc-not-working.png)
- **10. Tái hiện:** 100%.

---

## BUG-ADM-014

- **Mã lỗi:** `BUG-ADM-014` | **Test Case ID:** `TC-ADM-E2E-019` | **Mức độ:** **High** | **Loại:** Destructive Action Safety (Thiếu Confirm Dialog)
- **1. Tên lỗi:** Bấm icon `"Khóa tài khoản"` trên `/admin/users` gửi ngay request `PATCH /api/auth/users/:id/toggle-status` mà không có Hộp thoại Xác nhận (Confirm Dialog).
- **2. Mô tả chi tiết:** Thao tác khóa tài khoản làm gián đoạn ngay lập tức công việc của kế toán/thủ kho/NVBH đang vận hành, nhưng chỉ cần bấm nhầm 1 click vào icon toggle là hệ thống lập tức khóa tài khoản mà không hỏi xác nhận `"Bạn có chắc muốn khóa tài khoản @...?"`.
- **3. Điều kiện:** Đã đăng nhập `ADMIN` tại `/admin/users`.
- **4. Tái hiện:** Bấm nút `.um-action-toggle` trên dòng `@NVGH001` (dùng mock `page.route()` chặn ghi Staging).
- **5. Mong đợi:** Hiện hộp thoại xác nhận (có nút `Hủy` và `Đồng ý`); bấm `Hủy` giữ nguyên trạng thái, chỉ gửi `PATCH` khi bấm `Đồng ý`.
- **6. Thực tế:** Gửi thẳng `PATCH /toggle-status` ngay khi vừa click.
- **7. Nguyên nhân:** [UserManagement.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Admin/UserManagement/UserManagement.jsx#L190-L197) gọi trực tiếp `toggleUserStatus(userId)` không dùng `confirm(...)` từ `useNotification()`.
- **8. Hướng sửa:** Gọi `const ok = await confirm(...)` trước khi gọi `toggleUserStatus(userId)`.
- **9. Bằng chứng:** [TC-ADM-E2E-019-no-confirm-lock-user.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/screenshots/TC-ADM-E2E-019-no-confirm-lock-user.png)
- **10. Tái hiện:** 100%.

---

## BUG-ADM-015

- **Mã lỗi:** `BUG-ADM-015` | **Test Case ID:** `TC-ADM-E2E-045` | **Mức độ:** **High** | **Loại:** Destructive Action Safety (Thiếu Confirm Dialog)
- **1. Tên lỗi:** Bấm icon `"Ngưng hoạt động NPP"` trên `/admin/distributors` gửi ngay request `PATCH /api/distributors/:id/toggle-status` mà không có Hộp thoại Xác nhận (Confirm Dialog).
- **2. Mô tả chi tiết:** Ngưng hoạt động một Đại lý Nhà Phân Phối ảnh hưởng toàn bộ nhân sự và luồng bán hàng/mua hàng của NPP đó, nhưng nút nguồn (`Power` icon) kích hoạt API ngay lập tức chỉ với 1 click nhầm mà không có hộp thoại xác nhận.
- **3. Điều kiện:** Đã đăng nhập `ADMIN` tại `/admin/distributors`.
- **4. Tái hiện:** Bấm nút `"Ngưng hoạt động NPP"` trên dòng `NPP-TEST` (dùng mock `page.route()` chặn ghi Staging).
- **5. Mong đợi:** Hiện hộp thoại xác nhận rõ tên/mã NPP trước khi gửi API.
- **6. Thực tế:** Gửi thẳng `PATCH /api/distributors/:id/toggle-status` ngay lập tức.
- **7. Nguyên nhân:** [DistributorManagement.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Admin/DistributorManagement/DistributorManagement.jsx#L158-L166) thiếu `await confirm(...)` trước khi gọi `toggleDistributorStatus(dist.id)`.
- **8. Hướng sửa:** Bổ sung `const ok = await confirm(...)` qua `useNotification()` trước khi đổi trạng thái NPP.
- **9. Bằng chứng:** [TC-ADM-E2E-045-no-confirm-deactivate-npp.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/screenshots/TC-ADM-E2E-045-no-confirm-deactivate-npp.png)
- **10. Tái hiện:** 100%.

*(Ghi chú: `BUG-ADM-011` — lỗi chính tả tên vai trò `SALES` hiển thị `"Đại diện kinh doanh (VNBH)"` thay vì `"NVBH"` đã được xác nhận FAIL tự động qua cả `TC-ADM-E2E-002` và `TC-ADM-E2E-022`, bằng chứng: [TC-ADM-E2E-022-role-name-typo-vnbh.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-002/admin/screenshots/TC-ADM-E2E-022-role-name-typo-vnbh.png)).*
