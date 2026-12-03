# Backend 01: Chi tiết Hàm Module `auth` & `catalog`

---

## Phần A: Module `auth` (`backend/src/modules/auth/`)

### A.1 `JwtStrategy` (`jwt.strategy.ts`)
- **Cơ chế trích xuất token (`super({ jwtFromRequest, secretOrKey })`):**
  1. Thử đọc `req.cookies?.['access_token']` hoặc `req.cookies?.['accessToken']`.
  2. Nếu không có cookie, fallback sang `ExtractJwt.fromAuthHeaderAsBearerToken()`.
- **`validate(payload)`:**
  - Tìm `prisma.user.findUnique({ where: { id: BigInt(payload.sub) }, include: { distributor, role.rolePermissions.permission } })`.
  - Guard: nếu `!user || !user.status` → ném `UnauthorizedException('Tài khoản không tồn tại hoặc đã bị khóa')`.
  - Map `rolePermissions` thành mảng chuỗi `"${resource}:${action}"`.
  - Trả object user (`id`, `username`, `fullName`, `roleId`, `roleCode`, `roleName`, `permissions`, `distributorId`, `distributor`) để NestJS gán vào `req.user`.

---

### A.2 `AuthController` (`auth.controller.ts`, `@Controller(['auth', ''])`)

| Hàm Controller | Route & Guard | Luồng xử lý |
|---|---|---|
| `login(loginDto, res)` | `POST /api/auth/login` & `/api/login` (`@Public()`) | Lấy `identifier = loginDto.username || loginDto.email || ''`, gọi `authService.login(identifier, password)`. Set 2 cookie `httpOnly` (`access_token` 15 phút, `refresh_token` 7 ngày, `sameSite: 'lax'`) và trả `result`. |
| `refresh(body, req, res)` | `POST /api/auth/refresh` & `/api/refresh` (`@Public()`) | Lấy `token = body?.refreshToken || req.cookies?.['refresh_token']`. Thiếu → ném `UnauthorizedException`. Gọi `authService.refreshTokens(token)`, cập nhật lại 2 cookie và trả `{ accessToken, refreshToken, expiresIn }`. |
| `logout(user, res)` | `POST /api/auth/logout` & `/api/logout` (JWT) | Nếu có `user?.id` gọi `authService.logout(user.id)`. Gọi `res.clearCookie` cho `access_token` & `refresh_token`. |
| `getProfile(user)` | `GET /api/auth/me` & `/api/me` (JWT) | Trả trực tiếp `@CurrentUser() user`. |
| `getRoles()` | `GET /api/auth/roles` & `/api/roles` (JWT) | Gọi `authService.getAllRoles()`. |
| `getPermissions()` | `GET /api/auth/permissions` & `/api/permissions` (JWT) | Gọi `authService.getAllPermissions()`. |
| `getRolePermissions(roleId)` | `GET /api/auth/roles/:id/permissions` (JWT) | Gọi `authService.getRolePermissions(roleId)`. |
| `updateRolePermissions(roleId, permissionIds)` | `PUT /api/auth/roles/:id/permissions` (JWT) | Gọi `authService.updateRolePermissions(roleId, permissionIds)`. |
| `getUsers(distributorId, roleCode, search)` | `GET /api/auth/users` & `/api/users` (JWT) | Gọi `authService.getAllUsers({ distributorId, roleCode, search })`. |
| `createUser(body)` | `POST /api/auth/users` & `/api/users` (JWT) | Gọi `authService.createUser(body)`. |
| `updateUser(userId, body)` | `PUT /api/auth/users/:id` & `/api/users/:id` (JWT) | Gọi `authService.updateUser(userId, body)`. |
| `toggleUserStatus(userId)` | `PATCH /api/auth/users/:id/toggle-status` (JWT) | Gọi `authService.toggleUserStatus(userId)`. |
| `changePassword(user, oldPass, newPass)` | `POST /api/auth/change-password` (JWT) | Kiểm tra `user?.id` (thiếu → `UnauthorizedException`), gọi `authService.changePassword(user.id, oldPass, newPass)`. |

---

### A.3 `AuthService` (`auth.service.ts`)

1. **`login(identifier, pass)`:**
   - Guard: `!identifier || !pass` → `UnauthorizedException`.
   - Tìm `prisma.user.findFirst` với `OR: [{ username: trimmed }, { email: trimmed }]`, include `distributor` & `role.rolePermissions.permission`.
   - Kiểm tra `!user`, `!user.status`, và `await bcrypt.compare(pass, user.passwordHash)`. Sai → `UnauthorizedException`.
   - **Single-Device Login:** gọi `this.eventsGateway.forceLogout(user.username, ...)` để đá kết nối Socket.IO cũ của tài khoản này.
   - Gọi `this.generateTokens(...)` tạo `accessToken` (`15m`) và `refreshToken` (`7d`).
   - Hash `refreshToken` bằng `bcrypt.hash(refreshToken, 10)` rồi lưu vào `user.refreshTokenHash`.
   - Trả `{ message, user: userToReturn, accessToken, refreshToken, token: accessToken, expiresIn: 900 }`.

2. **`refreshTokens(refreshToken)`:**
   - Verify token bằng `jwtService.verify(refreshToken, { secret: this.jwtSecret })`.
   - Tìm `user` theo `payload.sub`, kiểm tra `user && user.status && user.refreshTokenHash`.
   - So sánh `bcrypt.compare(refreshToken, user.refreshTokenHash)`. Nếu sai (nghi ngờ token bị đánh cắp/tái sử dụng): xóa `refreshTokenHash: null` trong DB và ném `UnauthorizedException`.
   - Sinh cặp token mới (Token Rotation), hash `newRefreshToken` và lưu đè vào `user.refreshTokenHash`.

3. **`logout(userId)`:** Cập nhật `user.refreshTokenHash = null` (bọc `try/catch` để không lỗi nếu user đã bị xóa).

4. **`hashPassword(password)`:** Trả `bcrypt.hash(password, 10)`.

5. **`generateTokens(user)` (private):** Ký song song `accessPayload` (`{ sub, username, roleId, distributorId }`, `expiresIn: '15m'`) và `refreshPayload` (`{ sub, username }`, `expiresIn: '7d'`).

6. **`getAllRoles()`:** Lấy tất cả `Role` kèm `_count: { users, rolePermissions }`, sắp xếp `id asc`, map về object đã stringify BigInt.

7. **`getAllPermissions()`:** Lấy tất cả `Permission`, sắp xếp `resource asc, id asc`.

8. **`getRolePermissions(roleId)`:** Tìm `Role` theo `BigInt(roleId)` kèm `rolePermissions.permission`. Trả `{ roleId, roleCode, roleName, permissionIds, permissionKeys }`.

9. **`updateRolePermissions(roleId, permissionIds)`:** Tìm `Role`, xóa toàn bộ `rolePermission` cũ của `roleId`, rồi `createMany` danh sách `permissionIds` mới (ép `BigInt`).

10. **`getAllUsers({ distributorId, roleCode, search })`:**
    - Nếu `distributorId === 'HQ'` → lọc `distributorId: null`. Nếu khác `'ALL'` → lọc `distributorId: BigInt(distributorId)`.
    - Nếu có `roleCode` (khác `'ALL'`) → lọc `role: { code: roleCode }`.
    - Nếu có `search` → `OR` theo `fullName`, `username`, `email` (`contains`).

11. **`createUser(dto)`:**
    - Bắt buộc `username`, `fullName`, `roleId`.
    - Kiểm tra trùng `username` (và `email` nếu truyền).
    - Kiểm tra `role` tồn tại. Nếu `role.code !== 'ADMIN'`, bắt buộc `distributorId` phải có và tồn tại trong bảng `distributor`.
    - Hash mật khẩu `dto.password || '123456'`, tạo `User` với `status: true`.

12. **`updateUser(userId, dto)`:**
    - Kiểm tra `user` tồn tại (`NotFoundException`) và `role` tồn tại (`BadRequestException`).
    - Nếu đổi sang `ADMIN` → ép `distributorId = null`; ngược lại bắt buộc có `distributorId` hợp lệ.
    - Nếu `dto.password` không rỗng → hash mật khẩu mới; ngược lại giữ nguyên `passwordHash`.

13. **`toggleUserStatus(userId)`:** Đảo ngược `user.status = !user.status`.

14. **`changePassword(userId, oldPass, newPass)`:** Bắt buộc `oldPass` & `newPass`; kiểm tra `bcrypt.compare(oldPass, user.passwordHash)`; cập nhật `passwordHash` mới.

---

### A.4 `DistributorController` & `DistributorService` (`distributor.controller.ts`, `distributor.service.ts`)

| Hàm | Route / Quyền | Logic chi tiết |
|---|---|---|
| `getSystemOverview()` | `GET /api/distributors/overview` (`@Roles('ADMIN')`) | Đếm song song: `totalDistributors`, `activeDistributors`, `totalUsers`, `totalSalesOrders`, `totalPurchaseOrders`, `pendingPromoClaims` (`PENDING_APPROVAL`), `activePromotions` (`status: true`). Truy vấn các `salesOrder` có `status: 'PAID'` để tính `totalClosedRevenue` (ưu tiên `invoice.subtotal - invoice.invoiceDiscountAmount`, fallback sang tổng tiền thực giao của dòng không khuyến mãi). |
| `getAllDistributors(filters, currentUser)` | `GET /api/distributors` (JWT) | Nếu `currentUser.roleCode !== 'ADMIN'`: ép `where.id = BigInt(currentUser.distributorId)`. Hỗ trợ lọc `status`, `search` (`code`, `name`, `region`, `phone`). Kèm `warehouses`, `_count` (`users, retailers, salesOrders, purchaseOrders`), và `promotionClaims` (`APPROVED`/`PARTIALLY_APPLIED`) để tính `availablePromoCash`. Nếu là ADMIN trả kèm `overview`. |
| `createDistributor(dto)` | `POST /api/distributors` (`@Roles('ADMIN')`) | Chuẩn hóa `code` uppercase, kiểm tra trùng `code` (và `initialAccountUsername` nếu có). Chạy `prisma.$transaction`: (1) tạo `Distributor`, (2) tạo kho mặc định `KHO-${code}` (`type: 'SALES'`), (3) nếu truyền `initialAccountUsername`, tạo `User` với role `ACCOUNTANT` (mật khẩu mặc định `'123456'`). |
| `updateDistributor(id, dto)` | `PUT /api/distributors/:id` (`@Roles('ADMIN')`) | Kiểm tra tồn tại (`NotFoundException`), cập nhật `name, address, phone, channel, region, status`. |
| `toggleStatus(id)` | `PATCH /api/distributors/:id/toggle-status` (`@Roles('ADMIN')`) | Kiểm tra tồn tại, đảo `status = !existing.status`. |

---

## Phần B: Module `catalog` (`backend/src/modules/catalog/`)

Sử dụng **Repository Interface (`ICatalogRepository`)** + Injection Token `CATALOG_REPOSITORY` để tách biệt tầng truy vấn khỏi `CatalogService`.

### B.1 `CatalogController` (`catalog.controller.ts`, `@Controller(['catalog', 'master'])`)

Class gắn `@Public()`, nhưng `approveCommercial` và `rejectSample` ghi đè bằng `@RequireAuth()` + `@Roles('ADMIN')`.
- Các route `GET`: `warehouses`, `retailers`, `delivery-trips`, `sales-reps`, `products`, `suppliers`, `categories`, `admin/products`.
- Các route ghi: `POST products`, `PUT products/:id`, `POST admin/products`, `POST admin/products/:id/sample-allocations`, `PUT admin/products/sample-allocations/:allocationId/feedback`, `PATCH admin/products/:id/approve-commercial`, `PATCH admin/products/:id/reject-sample`.

### B.2 `CatalogRepository` (`catalog.repository.ts`)

| Hàm | Query Prisma & Điều kiện lọc |
|---|---|
| `isAllDistributors(distributorId)` (private) | Trả `true` nếu `!distributorId` hoặc `String(distributorId).toUpperCase() === 'ALL'`. |
| `findWarehouses(distributorId)` | `warehouse.findMany({ where: { status: true, ...(nếu không ALL thì distributorId) }, orderBy: { id: 'asc' } })`. |
| `findRetailers(distributorId, search)` | `retailer.findMany({ where: { status: true, ...(distributorId), ...(OR code/name contains search) }, orderBy: { name: 'asc' } })`. |
| `findDeliveryTrips(distributorId)` | `deliveryTrip.findMany({ where: { ...(distributorId) }, include: { driver: true }, orderBy: { createdAt: 'desc' } })`. |
| `findSalesReps(distributorId)` | Tìm `role` có `code: 'SALES'`, trả `user.findMany({ where: { roleId, status: true, ...(distributorId) }, orderBy: { fullName: 'asc' } })`. |
| `findProducts(search)` | `product.findMany({ where: { status: true, ...(OR sku/name contains search) }, orderBy: { name: 'asc' }, take: 100 })`. |
| `findSuppliers(search)` | `supplier.findMany({ where: { status: true, ...(OR code/name contains search) }, orderBy: { name: 'asc' } })`. |
| `createProduct(data)` | `product.create` (mặc định `unit: 'THÙNG'`, `basePrice: 0`, `conversionRate: 1`, `status: true`). |
| `updateProduct(id, data)` | `product.update({ where: { id: BigInt(id) }, data })`. |

### B.3 `CatalogService` (`catalog.service.ts`)

1. **Nhóm ủy quyền `ICatalogRepository`:**
   - `getWarehouses`, `getRetailers`, `getDeliveryTrips`, `getSalesReps`, `getProducts`, `getSuppliers`, `createProduct`, `updateProduct`: gọi repo tương ứng và map `BigInt` → `string`, `Decimal` → `number`.
2. **`getCategories()`:** Truy vấn `prisma.productCategory.findMany({ orderBy: { name: 'asc' } })`.
3. **`getAdminProducts({ search, productType, categoryId })`:**
   - Truy vấn `prisma.product.findMany` kèm `category` và `sampleAllocations.retailer`.
   - Tính `samplingStats` cho từng sản phẩm: `totalAllocatedQty`, `allocatedStoresCount`, `totalTestedCount`, `totalLikedCount`, `overallPopularityRate = round((liked/tested)*100)`, `totalPreorderQty`, `preorderStoresCount`, `conversionRate`, và cờ `isReadyToApprove` (đạt chuẩn khi `isSample` và `overallPopularityRate >= 70 || totalPreorderQty > 0 || conversionRate >= 50`).
   - Trả kèm `kpis`: `totalProducts`, `totalSampleProducts`, `totalCommercialProducts`, `totalReadyToApprove`.
4. **`createAdminProduct(data)`:**
   - Bắt buộc `sku` & `name`.
   - Nếu `productType === 'SAMPLE'` (mặc định): tự gắn tiền tố `S-` vào `sku` (nếu chưa bắt đầu bằng `S-`/`S_`) và `[S] ` vào `name`.
   - Kiểm tra trùng `sku` → tạo `Product`.
5. **`allocateSamples(productId, allocations)`:**
   - Kiểm tra `Product` tồn tại và mảng `allocations` không rỗng.
   - Lặp qua từng `{ retailerId, allocatedQty }`, chạy `prisma.productSampleAllocation.upsert` theo unique `[productId, retailerId]`, gán `status: 'ALLOCATED'`, `receivedDate: new Date()`.
6. **`updateSampleFeedback(allocationId, data)`:**
   - Kiểm tra bản ghi `productSampleAllocation` tồn tại, cập nhật `testedCount`, `likedCount`, `storePreorderQty`, `feedbackNotes`, chuyển `status: 'COMPLETED'`.
7. **`approveSampleToCommercial(productId)`:**
   - Kiểm tra `Product` tồn tại, cập nhật `productType: 'COMMERCIAL'`, `rejectionReason: null`.
8. **`rejectSample(productId, rejectionReason)`:**
   - Bắt buộc `rejectionReason` không rỗng (`BadRequestException`), cập nhật `productType: 'REJECTED'`, lưu `rejectionReason`.
