# 03. Đặc tả Chi tiết Tầng Hàm Backend (NestJS)

Tất cả các endpoint đều có global prefix `/api` (cấu hình trong `backend/src/main.ts`), chạy qua `JwtAuthGuard` và `RolesGuard` toàn cục (`AppModule`), đồng thời dữ liệu trả về đi qua `BigIntInterceptor` (chuyển `BigInt` → `string`, `Decimal` → `number`) và ngoại lệ đi qua `HttpExceptionFilter`.

> **Tài liệu phân tích sâu từng hàm (Backend Deep-Dive):**
> - [backend/00-ha-tang-va-request-pipeline.md](./backend/00-ha-tang-va-request-pipeline.md) — `main.ts`, `AppModule`, Guards, `BigIntInterceptor`, `HttpExceptionFilter`, `EventsGateway`, `PrismaService`, `generateExcelBuffer`
> - [backend/01-auth-va-catalog.md](./backend/01-auth-va-catalog.md) — Toàn bộ hàm trong `auth` (JWT, Refresh Rotation, RBAC, Users, Distributors) & `catalog` (Master data, Hàng mẫu `[S]`)
> - [backend/02-sales-shop-va-promotion.md](./backend/02-sales-shop-va-promotion.md) — Toàn bộ hàm trong `sales` (FEFO, Allocations), `shop` (Web Portal) & `promotion` (4-type Evaluation Engine, Claims)
> - [backend/03-purchase-va-delivery.md](./backend/03-purchase-va-delivery.md) — Toàn bộ hàm trong `purchase` (PO, Cấn trừ KM FIFO, Inbound D+3) & `delivery` (Outbound, OSRM Map, Giao hàng, COD)
> - [backend/04-inventory-invoice-route-report-notification.md](./backend/04-inventory-invoice-route-report-notification.md) — Toàn bộ hàm trong `inventory` (RPT083, Stocktake), `invoice`, `sales-route`, `report` (RPT, P&L, AR Aging, Cash Flow, Gantt) & `notification`

---

## 0. Hạ tầng Dùng chung (`common/`, `events/`, `prisma/`, `config/`)

| Thành phần | File | Logic chính |
|---|---|---|
| `bootstrap()` | `main.ts` | Bật `cookieParser()`, `enableCors({ credentials: true })`, `setGlobalPrefix('api')`, listen port `3001`. |
| `JwtAuthGuard` | `common/guards/jwt-auth.guard.ts` | `canActivate`: kiểm tra metadata `IS_PUBLIC_KEY` (`@Public()`/`@RequireAuth()`); nếu public thì cho qua, ngược lại chạy `AuthGuard('jwt')`. `handleRequest`: ném `UnauthorizedException` nếu thiếu/lỗi user. |
| `RolesGuard` | `common/guards/roles.guard.ts` | Đọc `@Roles` & `@RequirePermissions`. Nếu không yêu cầu gì → `true`. Nếu `user.roleCode === 'ADMIN'` → luôn `true` (bypass). Ngược lại kiểm tra khớp role và đủ mọi permission `"resource:action"`. |
| `BigIntInterceptor` | `common/interceptors/bigint.interceptor.ts` | Đệ quy `serializeBigInt`: `bigint` → `toString()`, Prisma `Decimal` (`toNumber()` hoặc `{s,e,d}`) → `number`, giữ nguyên `Date`/`Buffer`. |
| `HttpExceptionFilter` | `common/filters/http-exception.filter.ts` | Nếu `response.headersSent` (như stream Excel) thì thoát sớm; chuẩn hóa JSON `{ error, message, statusCode, timestamp }`. |
| `generateExcelBuffer` | `common/utils/excel-generator.ts` | Tìm file mẫu `.xlsx` ở `templates/`, thay thế biến `{{key}}` trong `metaData`, ghi từng dòng từ `dataStartRow` theo mảng `config.columns` kèm viền mỏng, trả `Buffer`. |
| `EventsGateway` | `events/events.gateway.ts` | Giữ `activeSockets` (lowercase username → socketId) và `userSocketMap` (userId → socketId). `handleRegister` lắng nghe `'register'`; `handleDisconnect` dọn map; `forceLogout(identity, reason)` emit `'forceLogout'` & `'FORCE_LOGOUT'` rồi `disconnect(true)`; `emitToUser(userId, event, data)` gửi riêng theo userId; `emitToAll` broadcast. |
| `PrismaService` | `prisma/prisma.service.ts` | Kế thừa `PrismaClient`, đọc `DATABASE_URL` qua `ConfigService`, chạy `$connect()`/`$disconnect()` theo lifecycle NestJS. |

---

## 1. Module `auth` (`backend/src/modules/auth/`)

### 1.1 API Endpoints
`AuthController` dùng `@Controller(['auth', ''])` (chạy được qua cả `/api/auth/...` và `/api/...`). `DistributorController` dùng `@Controller('distributors')`.

| Method | Route (`/api/...`) | Handler | Auth / Role |
|---|---|---|---|
| `POST` | `auth/login`, `login` | `AuthController.login` | `@Public()` |
| `POST` | `auth/refresh`, `refresh` | `AuthController.refresh` | `@Public()` |
| `POST` | `auth/logout`, `logout` | `AuthController.logout` | JWT |
| `GET` | `auth/me`, `me` | `AuthController.getProfile` | JWT |
| `GET` | `auth/roles`, `roles` | `AuthController.getRoles` | JWT |
| `GET` | `auth/permissions`, `permissions` | `AuthController.getPermissions` | JWT |
| `GET` | `auth/roles/:id/permissions`, `roles/:id/permissions` | `AuthController.getRolePermissions` | JWT |
| `PUT` | `auth/roles/:id/permissions`, `roles/:id/permissions` | `AuthController.updateRolePermissions` | JWT |
| `GET` | `auth/users`, `users` | `AuthController.getUsers` | JWT |
| `POST` | `auth/users`, `users` | `AuthController.createUser` | JWT |
| `PUT` | `auth/users/:id`, `users/:id` | `AuthController.updateUser` | JWT |
| `PATCH` | `auth/users/:id/toggle-status`, `users/:id/toggle-status` | `AuthController.toggleUserStatus` | JWT |
| `POST` | `auth/change-password`, `change-password` | `AuthController.changePassword` | JWT |
| `GET` | `distributors/overview` | `DistributorController.getSystemOverview` | JWT + `@Roles('ADMIN')` |
| `GET` | `distributors` | `DistributorController.getAllDistributors` | JWT (tự lọc NPP nếu khác ADMIN) |
| `POST` | `distributors` | `DistributorController.createDistributor` | JWT + `@Roles('ADMIN')` |
| `PUT` | `distributors/:id` | `DistributorController.updateDistributor` | JWT + `@Roles('ADMIN')` |
| `PATCH` | `distributors/:id/toggle-status` | `DistributorController.toggleStatus` | JWT + `@Roles('ADMIN')` |

### 1.2 Logic từng hàm
- **`JwtStrategy.validate(payload)` (`jwt.strategy.ts`):** Trích xuất JWT từ cookie `access_token`/`accessToken` hoặc `Authorization: Bearer`. Truy vấn `User` kèm `distributor` và `role.rolePermissions.permission`. Nếu `!user || !user.status` ném `UnauthorizedException`; trả user đã map `permissions: string[]` (`"resource:action"`).
- **`AuthController.login(loginDto, res)`:** Gọi `authService.login`, set 2 cookie `httpOnly` (`access_token` 15 phút, `refresh_token` 7 ngày, `sameSite: 'lax'`), trả JSON user + tokens.
- **`AuthService.login(identifier, pass)`:**
  1. Guard: bắt buộc có `identifier` và `pass`.
  2. Tìm `user` theo `username` hoặc `email` (`findFirst`). Kiểm tra `user.status === true` và `bcrypt.compare(pass, user.passwordHash)`.
  3. Gọi `eventsGateway.forceLogout(user.username, ...)` đá phiên cũ trên Socket.IO.
  4. Gọi `generateTokens` tạo Access Token (`15m`) và Refresh Token (`7d`). Hash Refresh Token bằng `bcrypt.hash(..., 10)` và lưu vào `User.refreshTokenHash`.
  5. Trả `{ message, user, accessToken, refreshToken, token: accessToken, expiresIn: 900 }`.
- **`AuthService.refreshTokens(refreshToken)`:** Verify JWT bằng `jwtSecret`, kiểm tra `user.status` & `user.refreshTokenHash`, so khớp `bcrypt.compare`. Nếu không khớp → xóa ngay `refreshTokenHash = null` (chống tái sử dụng token) và ném `UnauthorizedException`. Nếu khớp → sinh cặp token mới (Token Rotation) và lưu hash mới.
- **`AuthService.logout(userId)`:** Đặt `refreshTokenHash = null`.
- **`AuthService.getAllRoles()` / `getAllPermissions()`:** Lấy danh sách Role (kèm `_count` users/rolePermissions) và Permission sắp xếp theo `resource`.
- **`AuthService.getRolePermissions(roleId)` / `updateRolePermissions(roleId, permissionIds)`:** Đọc/ghi đè ma trận quyền (`deleteMany` + `createMany` trên `rolePermission`).
- **`AuthService.getAllUsers(filters)`:** Lọc `distributorId` (`'ALL'` bỏ qua, `'HQ'` lọc `null`), `roleCode`, `search` (`fullName/username/email`).
- **`AuthService.createUser(dto)` / `updateUser(userId, dto)` / `toggleUserStatus(userId)` / `changePassword(...)`:** Kiểm tra trùng `username`/`email`, bắt buộc `distributorId` nếu role khác `ADMIN` (ngược lại xóa `distributorId = null` khi đổi lên `ADMIN`), mật khẩu mặc định `'123456'` nếu bỏ trống khi tạo, hash bcrypt 10 rounds.
- **`DistributorService.getSystemOverview()`:** Đếm tổng/active NPP, users, SO, PO, `promotionClaim` đang chờ duyệt, `promotion` active, và tính `totalClosedRevenue` từ các SO `PAID`.
- **`DistributorService.getAllDistributors(filters, currentUser)`:** Nếu không phải `ADMIN`, ép `where.id = BigInt(currentUser.distributorId)`. Kèm `warehouses`, `_count`, và tính `availablePromoCash` từ các `promotionClaim` (`APPROVED` / `PARTIALLY_APPLIED`).
- **`DistributorService.createDistributor(dto)`:** Kiểm tra trùng `code` (uppercase), chạy `$transaction`: (1) tạo `Distributor`, (2) tạo kho mặc định `KHO-${code}` (`type: 'SALES'`), (3) nếu có `initialAccountUsername`, tạo `User` role `ACCOUNTANT`.

---

## 2. Module `catalog` (`backend/src/modules/catalog/`)

### 2.1 API Endpoints
`CatalogController` dùng `@Controller(['catalog', 'master'])`.

| Method | Route (`/api/catalog/...` hoặc `/api/master/...`) | Handler | Auth / Role |
|---|---|---|---|
| `GET` | `warehouses`, `retailers`, `delivery-trips`, `sales-reps`, `products`, `suppliers`, `categories` | Các hàm `get*` tương ứng | `@Public()` |
| `POST` | `products` | `createProduct` | `@Public()` |
| `PUT` | `products/:id` | `updateProduct` | `@Public()` |
| `GET` | `admin/products` | `getAdminProducts` | `@Public()` |
| `POST` | `admin/products` | `createAdminProduct` | `@Public()` |
| `POST` | `admin/products/:id/sample-allocations` | `allocateSamples` | `@Public()` |
| `PUT` | `admin/products/sample-allocations/:allocationId/feedback` | `updateSampleFeedback` | `@Public()` |
| `PATCH` | `admin/products/:id/approve-commercial` | `approveCommercial` | `@RequireAuth()` + `@Roles('ADMIN')` |
| `PATCH` | `admin/products/:id/reject-sample` | `rejectSample` | `@RequireAuth()` + `@Roles('ADMIN')` |

### 2.2 Logic từng hàm
- **`CatalogRepository` (implement `ICatalogRepository` qua token `CATALOG_REPOSITORY`):**
  - `findWarehouses`, `findRetailers`, `findDeliveryTrips`, `findSalesReps` (lọc `role.code = 'SALES'`), `findProducts` (`take: 100`), `findSuppliers`, `createProduct`, `updateProduct`. Hỗ trợ `'ALL'` bỏ qua lọc `distributorId`.
- **`CatalogService`:**
  - Các hàm master data ủy quyền `catalogRepo` và serialize BigInt/Decimal.
  - `getAdminProducts(query)`: lọc theo `productType`, `categoryId`, `search`; tính thống kê hàng mẫu `samplingStats` cho từng sản phẩm (`totalAllocatedQty`, `overallPopularityRate`, `totalPreorderQty`, `conversionRate`, cờ `isReadyToApprove` khi là `SAMPLE` và đạt `overallPopularityRate >= 70 || totalPreorderQty > 0 || conversionRate >= 50`) và `kpis` tổng hợp.
  - `createAdminProduct(data)`: nếu `productType === 'SAMPLE'`, tự động gắn tiền tố `S-` cho `sku` và `[S] ` cho `name`; kiểm tra trùng `sku`.
  - `allocateSamples(productId, allocations)`: vòng lặp `upsert` bảng `productSampleAllocation` theo khóa `[productId, retailerId]`, gán `status = 'ALLOCATED'`.
  - `updateSampleFeedback(allocationId, data)`: cập nhật `testedCount`, `likedCount`, `storePreorderQty`, `feedbackNotes`, đặt `status = 'COMPLETED'`.
  - `approveSampleToCommercial(productId)` / `rejectSample(productId, reason)`: chuyển `productType` sang `'COMMERCIAL'` (xóa `rejectionReason`) hoặc `'REJECTED'` (bắt buộc có `rejectionReason`).

---

## 3. Module `sales` (`backend/src/modules/sales/`)

### 3.1 API Endpoints
`SalesController` dùng `@Controller(['sales', 'sales-orders'])`, toàn bộ là `@Public()`.

| Method | Route (`/api/sales/...` hoặc `/api/sales-orders/...`) | Handler |
|---|---|---|
| `GET` | `export`, `meta/options`, `meta/available-trips`, `analytics/summary` | `exportSalesOrdersExcel`, `getSalesOrderMeta`, `getAvailableTrips`, `getSalesAnalytics` |
| `GET` / `POST` | `` (root), `bulk-confirm` | `getSalesOrders`, `createSalesOrder`, `bulkConfirmOrders` |
| `GET` | `:id` | `getSalesOrderById` |
| `PATCH` | `:id/submit`, `:id/confirm`, `:id/cancel`, `:id/assign-trip`, `:id/unassign-trip`, `:id/confirm-delivery`, `:id/close` | Các action chuyển trạng thái SO |
| `POST` / `PUT` / `DELETE` | `:id/items`, `:id/items/:itemId` | `addOrderItem`, `updateOrderItemQuantity`, `removeOrderItem` |

### 3.2 Logic từng hàm
- **`SalesService` (`sales.service.ts`):** Facade gọi `SalesOrderService`; `getOrderDetail` ném `NotFoundException` nếu không tìm thấy đơn.
- **`SalesOrderRepository` (`sales-order.repository.ts`):**
  - `findSalesOrdersByDistributor`: lọc đa điều kiện (`distributorId`, `warehouseId`, `status` CSV/array, `orderCode`, `vnbhCode`/`vnbhName`, `retailer`, khoảng ngày `created`/`expected`), trả `{ orders, total }`.
  - `findAvailableLotsByProduct(productId, warehouseId)`: lấy `stockLot` `status = 'GOOD'`, chưa hết hạn (`expiryDate >= today`), sắp xếp `expiryDate ASC, id ASC`, tính `available = max(0, quantityOnHand - quantityReserved)`.
  - `getTotalAvailableStock(productId, warehouseId)`: tổng tồn khả dụng các lô hợp lệ.
  - `getSalesSummaryAnalytics`: `groupBy` theo `status` và `aggregate` hóa đơn `PAID` / `PARTIALLY_PAID`.
- **`SalesOrderService` (`sales-order.service.ts`):**
  - `getSalesOrdersWithKPIs`: tính `isShortage` cho từng đơn (đơn `PENDING/SUBMITTED` kiểm tra tồn khả dụng có cache theo `productId`; đơn `ALLOCATED` kiểm tra `allocatedQty < quantity`), tính `unclosedOrdersCount/Amount` (các đơn `DELIVERED`/`INVOICED`), hỗ trợ lọc `stockFilter` (`enough` / `shortage`).
  - `createNewSalesOrder`: tạo `SO-YYYYMMDD-XXXXX` ở trạng thái `PENDING` kèm `items` (hàng KM `unitPrice = 0`) và ghi `orderStatusHistory`.
  - `submitOrder`: `PENDING` → `SUBMITTED` + ghi `orderStatusHistory`.
  - `confirmOrder` (`PENDING`/`SUBMITTED` → `ALLOCATED`): chạy trong `$transaction`, duyệt từng item theo lô FEFO (`expiryDate ASC`), nếu thiếu tồn ném lỗi rollback; tạo `salesOrderItemAllocation` và tăng `stockBalance.quantityReserved`; ghi `orderStatusHistory`.
  - `bulkConfirmOrders`: chạy tuần tự `confirmOrder` cho danh sách `orderIds`, trả `{ success, failed }`.
  - `cancelOrder` (`PENDING`/`ALLOCATED` → `CANCELLED`): bắt buộc `reason`; nếu đã `ALLOCATED`, hoàn trả `stockBalance.quantityReserved` và xóa `salesOrderItemAllocation`; ghi `orderStatusHistory`.
  - `assignDeliveryTrip` (`ALLOCATED` → `SHIPPED`) & `unassignDeliveryTrip` (`SHIPPED` → `ALLOCATED`): gán/gỡ `deliveryTripId` trong `$transaction` + ghi lịch sử.
  - `confirmDelivery(orderId, distId, userId, isSuccess, note)`: nếu `!isSuccess` hoàn về `ALLOCATED` & gỡ chuyến; nếu `isSuccess` trừ `quantityOnHand` và `quantityReserved` trên từng lô đã phân bổ (hoặc fallback sang lô `LOT-OUT-*` nếu chưa có allocation) và tạo `inventoryTransaction` (`OUT`, `SALES_ORDER`), chuyển đơn sang `DELIVERED`.
  - `closeOrder` (`DELIVERED` → `PAID`): cập nhật `PAID` + ghi lịch sử.
  - `reallocateLotsForOrder(tx, orderId)` (private): xả toàn bộ allocation cũ của đơn và phân bổ lại FEFO khi sửa số lượng/thêm/xóa dòng ở trạng thái `ALLOCATED`.
  - `updateOrderItemQuantity` / `addOrderItem` / `removeOrderItem`: chặn nếu đã gán `deliveryTripId` hoặc trạng thái ngoài `PENDING|SUBMITTED|ALLOCATED`; `removeOrderItem` chặn xóa dòng cuối cùng của đơn.

---

## 4. Module `promotion` (`backend/src/modules/promotion/`)

### 4.1 API Endpoints (`/api/promotions/*`)

| Method | Route (`/api/promotions/...`) | Handler | Auth / Role |
|---|---|---|---|
| `GET` | `` (root), `:id`, `clearance-candidates` | `getPromotions`, `getPromotionById`, `getClearanceCandidates` | `@Public()` |
| `POST` | `evaluate`, `evaluate-cart` | `evaluateOrderPromotions`, `evaluateCartPromotions` | `@Public()` |
| `POST` / `PATCH` / `DELETE` | ``, `:id`, `:id/send-circular`, `auto-generate` | CRUD + phát hành công văn + tạo tự động | `@RequireAuth()` + `@Roles('ADMIN')` |
| `GET` / `POST` | `claims/preview`, `claims/available-balance`, `claims` | Xem trước, xem số dư, danh sách, lập phiếu thu hồi | `@Public()` |
| `PATCH` | `claims/:id/approve`, `claims/:id/reject` | Duyệt / Từ chối phiếu thu hồi KM | `@RequireAuth()` + `@Roles('ADMIN')` |

### 4.2 Logic từng hàm
- **`PromotionService` (`promotion.service.ts`):**
  - `checkAndExpirePromotions(distributorId)`: tự động set `status = false` cho KM quá `endDate`, và cho KM `BUY_N_GET_M` cấp NPP có sản phẩm tặng hết tồn khả dụng (`<= 0`).
  - `createPromotion` / `updatePromotion` / `deletePromotion`: kiểm tra ngày hợp lệ, tạo/cập nhật bảng cha `Promotion` cùng bảng con tương ứng trong `$transaction`; sinh `circularCode` (`CV-KM-YYYYMM-XXXX`); nếu `sendCircular` thì gọi `dispatchCircularNotifications` (`PROMOTION_CIRCULAR` tới `ACCOUNTANT` & `SALES`).
  - `autoGeneratePromotion`: tạo nhanh KM theo 4 `autoType` (`BULK_QUANTITY`, `CLEARANCE_STOCK`, `INVOICE_TOTAL`, `BUY_N_GET_M`).
  - `getClearanceCandidates`: tổng hợp tồn khả dụng từ `stockLot` `GOOD`, lấy top 10 SKU tồn cao nhất.
  - `evaluateOrderPromotions(distributorId, payload)`:
    1. Gọi `checkAndExpirePromotions` và lấy các CTKM active trong `evalDateUtc`.
    2. Gom giỏ hàng theo `productId`, tính `subtotal`.
    3. Chạy qua `PERCENTAGE` (giới hạn không vượt `lineTotal`, sinh upsell nếu chưa đủ `minQuantity`).
    4. Chạy qua `COMBO` (tính số `sets` nguyên, phân bổ mức tiết kiệm vào các item trong combo, sinh upsell nếu mua thiếu món).
    5. Chạy qua `BUY_N_GET_M` (tính `slots = floor(qty / buyQty)`, đối chiếu tồn kho thực `giftStockMap` và trừ dần khi cấp quà).
    6. Tính `subtotalAfterItemDiscounts`, duyệt các `INVOICE_DISCOUNT` đủ `minOrderAmount` và chọn **1 CTKM giảm cao nhất**; tính `upcomingTiers` làm gợi ý upsell.
- **`PromotionClaimService` (`promotion-claim.service.ts`):**
  - `evaluateClaimWindow(claimMonth)`: kiểm tra ngày hiện tại có nằm trong ngày `01–10` của tháng kế tiếp (`OPEN`, `NOT_YET`, `EXPIRED`).
  - `previewMonthlyClaim(distributorId, claimMonth)`: bắt buộc NPP cụ thể; quét các đơn `PAID` trong tháng chưa nằm trong `promotionClaimOrder`, tổng hợp tiền chiết khấu đã ứng (`discountAmount` theo tỉ lệ thực giao + `invoiceDiscountAmount`) và hàng tặng thực giao (`isPromotion: true`), đồng thời đếm các đơn chưa `PAID` còn vướng KM.
  - `createClaim(distributorId, body, user)`: chặn nếu ngoài khung ngày (trừ khi `allowOverride`) hoặc 0 đơn hợp lệ; tạo `PromotionClaim` (`THKM-YYYYMM-XXXX`, `PENDING_APPROVAL`), `PromotionClaimItem` và khóa đơn vào `PromotionClaimOrder`; gửi `PROMOTION_CLAIM_SUBMITTED` tới `ADMIN`.
  - `approveClaim` (`PENDING_APPROVAL` → `APPROVED`): cập nhật người duyệt, gửi `PROMOTION_CLAIM_APPROVED` tới `ACCOUNTANT`.
  - `rejectClaim` (`PENDING_APPROVAL` → `REJECTED`): bắt buộc `reason`, xóa `promotionClaimOrder` để giải phóng các đơn cho kỳ sau, gửi `PROMOTION_CLAIM_REJECTED` tới `ACCOUNTANT`.
  - `getAvailableRecoveryBalance(distributorId)`: cộng dồn tiền mặt và hàng tặng còn lại (`APPROVED` & `PARTIALLY_APPLIED`) phục vụ cấn trừ PO.

---

## 5. Module `purchase` (`backend/src/modules/purchase/`)

### 5.1 API Endpoints
`PurchaseController` dùng `@Controller()` với alias kép `purchase-orders*` và `purchase/orders*`, cộng thêm `purchase/receiving/trips*`. Chỉ `approve` và `reject` có `@RequireAuth()` + `@Roles('ADMIN')`.

| Method | Route (`/api/...`) | Handler | Auth / Role |
|---|---|---|---|
| `GET` | `purchase-orders`, `purchase/orders` | `getPurchaseOrders` | `@Public()` |
| `GET` | `purchase-orders/discrepancies`, `.../replenishment-suggestions`, `.../export` | `getDiscrepancies`, `getReplenishmentSuggestions`, `exportExcel` | `@Public()` |
| `GET` | `purchase-orders/:id` | `getPurchaseOrderById` | `@Public()` |
| `POST` | `purchase-orders` | `createPurchaseOrder` | `@Public()` |
| `PATCH` | `purchase-orders/:id`, `:id/send`, `:id/submit`, `:id/cancel`, `:id/close-partial` | Cập nhật, gửi, hủy, chốt dở PO | `@Public()` |
| `PATCH` | `purchase-orders/:id/approve`, `:id/reject` | `approvePurchaseOrder`, `rejectPurchaseOrder` | `@RequireAuth()` + `@Roles('ADMIN')` |
| `POST` | `purchase-orders/:id/receive` | `receiveGoods` | `@Public()` |
| `GET` | `purchase/receiving/trips`, `purchase/receiving/trips/:tripId` | `getInboundDeliveryTrips`, `getInboundTripDetail` | `@Public()` |
| `POST` | `purchase/receiving/trips/:tripId/receive` | `receiveTripGoods` | `@Public()` |

### 5.2 Logic từng hàm
- **`PurchaseOrderRepository`:** `findPurchaseOrders`, `findAllPurchaseOrdersForExport`, `findPurchaseOrderById` (kèm `inboundTransactions` từ `inventoryTransaction`), `findReplenishmentStockByWarehouse` (tính `onHand`, `reserved`, `available` cho toàn bộ SKU active), `findPurchaseOrderDiscrepancies` (lọc PO có `quantity !== quantityReceived`).
- **`PurchaseOrderService`:**
  - `mergeAndValidateItems`: validate số lượng > 0, đơn giá >= 0, gộp các dòng trùng `productId`.
  - `applyPromotionRecoveryToPoTx(tx, order)`: chống áp dụng 2 lần; duyệt `PromotionClaim` (`APPROVED`/`PARTIALLY_APPLIED`) theo FIFO → (1) trừ hàng tặng khớp `productId` vào `promoCompensatedQty`, (2) trừ tiền mặt vào `promoCashDeducted`, (3) tạo `PromotionClaimPoDeduction`, cập nhật Claim sang `SETTLED` hoặc `PARTIALLY_APPLIED`.
  - `revertPromotionRecoveryFromPoTx(tx, orderId)`: hoàn trả số lượng/tiền đã cấn trừ về lại `PromotionClaim`, xóa `PromotionClaimPoDeduction`, reset `promoCashDeducted/promoGoodsDeducted = 0`.
  - `ensureInboundDeliveryTripTx(tx, order)`: tạo `DeliveryTrip` (`TRIP-IN-YYYYMMDD-XXXX`, `INBOUND`, `SHIPPING`, `expectedDeliveryDate = expectedDate || D+3`) nếu chưa có.
  - `createPurchaseOrder` / `updatePurchaseOrder` / `sendPurchaseOrderToSupplier`: kiểm tra kho thuộc NPP, tạo/sửa dòng hàng, ghi `PurchaseOrderStatusHistory`, gửi `PO_SUBMITTED` tới `ADMIN` khi gửi duyệt.
  - `approvePurchaseOrder`: kiểm tra `PENDING_APPROVAL` và có `supplierId`; trong `$transaction` cập nhật `WAITING_RECEIVE`, gọi `applyPromotionRecoveryToPoTx` + `ensureInboundDeliveryTripTx`, ghi history; gửi `PO_APPROVED` tới `ACCOUNTANT` & `WAREHOUSE_KEEPER`.
  - `rejectPurchaseOrder`: bắt buộc `reason`, chuyển `REJECTED`, gửi `PO_REJECTED` tới `ACCOUNTANT`.
  - `cancelPurchaseOrder`: chặn nếu đã có hàng nhận (`quantityReceived > 0`); gọi `revertPromotionRecoveryFromPoTx`, chuyển `CANCELLED`, hủy luôn `DeliveryTrip` nếu không còn PO nào khác active trên chuyến.
  - `receiveGoods` & `PurchaseReceivingService.receiveTripGoods`: cùng gọi `normalizeAndValidateReceiveLines` + `executeReceiveLinesInTx` (`purchase-receiving.helper.ts`) để upsert `stockLot` (`GOOD`), cộng `stockBalance.quantityOnHand`, ghi `inventoryTransaction` (`IN`, `PURCHASE_ORDER`), cộng `quantityReceived`, cập nhật PO (`PARTIALLY_RECEIVED`/`COMPLETED`) và chuyến xe (`SHIPPING`/`COMPLETED`).
  - `closePartialPurchaseOrder`: chốt PO đang `PARTIALLY_RECEIVED` sang `COMPLETED` kèm `closeReason`, đồng thời kiểm tra đóng chuyến xe nếu tất cả PO trên chuyến đã `COMPLETED`.

---

## 6. Module `delivery` (`backend/src/modules/delivery/`)

### 6.1 API Endpoints
`DeliveryController` dùng `@Controller(['delivery', 'delivery-trips'])`, toàn bộ là `@Public()`.

| Method | Route (`/api/delivery/...` hoặc `/api/delivery-trips/...`) | Handler |
|---|---|---|
| `GET` / `POST` | `` (root) | `getDeliveryTrips`, `createDeliveryTrip` |
| `GET` | `dispatchable-orders`, `drivers/availability`, `batch` | Lấy đơn `ALLOCATED` chưa xếp xe, trạng thái đội tài xế, in hàng loạt |
| `GET` | `:id`, `:id/manifest`, `:id/map`, `:id/return-summary` | Chi tiết chuyến, bảng kê hàng, tọa độ bản đồ, tổng kết hàng hoàn |
| `POST` | `:id/dispatch-orders`, `:id/remove-order`, `:id/confirm-delivery`, `:id/close-trip` | Xếp/gỡ đơn, xác nhận giao từng điểm, đóng chuyến COD |
| `PATCH` | `:id/status` | Chuyển trạng thái chuyến xe |

### 6.2 Logic từng hàm
- **`DeliveryTripService`:**
  - `getDriverAvailability`: lấy danh sách `DRIVER` active, kiểm tra chuyến đang chạy (`WAITING_CONFIRM/WAITING_SHIP/SHIPPING`) và biển số xe mặc định từ lịch sử chuyến, phân loại `AVAILABLE`, `WAITING_SHIP`, `SHIPPING`.
  - `createDeliveryTrip`: tạo `TRIP-YYYYMMDD-XXXX` (`OUTBOUND`, `WAITING_CONFIRM`, mặc định `maxWeightKg = 1500`, `expectedDeliveryDate = D+1`).
  - `dispatchOrdersToTrip`: trong `$transaction` kiểm tra trạng thái chuyến, cùng kho, đơn ở trạng thái `ALLOCATED` chưa gán chuyến, và tổng trọng lượng `<= 110% maxWeightKg`; gắn `deliveryTripId`, cộng `currentWeightKg`, ghi `OrderStatusHistory`.
  - `removeOrderFromTrip`: chặn khi chuyến đang `SHIPPING/COMPLETED/CLOSED` hoặc đơn đã `SHIPPED/DELIVERED`; gỡ `deliveryTripId`, trả về `ALLOCATED`, trừ `currentWeightKg`.
  - `updateTripStatus`:
    - `WAITING_SHIP`: yêu cầu có đơn, gửi `STOCK_EXPORT_REQUESTED` cho `WAREHOUSE_KEEPER`.
    - `SHIPPING`: ghi `departureTime`, chuyển tất cả đơn `ALLOCATED` → `SHIPPED`, gửi `STOCK_EXPORT_COMPLETED` cho `ADMIN`.
    - `COMPLETED`: chốt giao đủ cho các đơn còn lại ở `SHIPPED`.
    - `CANCELLED`: chặn nếu đang `SHIPPING`; gỡ toàn bộ đơn về `ALLOCATED`.
  - `deductStockAndRecordTxn` (private): trừ `quantityReserved` theo toàn bộ `allocations` và trừ `quantityOnHand` theo số `deliveredQty` thực giao (tự động nhả phần rớt/hàng hoàn khỏi giữ chỗ); ghi `inventoryTransaction` (`OUT`, `SALES_ORDER`). Nếu đơn không có `allocations`, fallback tìm lô FEFO để trừ.
  - `confirmStopDelivery`: xử lý `DELIVERED_FULL`, `DELIVERED_PARTIAL`, `DELIVERY_FAILED` trong `$transaction`, cập nhật `deliveredQuantity`/`failedQuantity`, gọi `deductStockAndRecordTxn` (hoặc chỉ nhả `quantityReserved` khi `DELIVERY_FAILED`), tự động chuyển chuyến sang `COMPLETED` nếu không còn đơn `SHIPPED`.
  - `getTripCargoManifest` / `getTripMapData` / `getTripReturnSummary` / `closeDeliveryTrip`: xuất dữ liệu bốc xếp theo lô, tọa độ kho & điểm bán, tính tiền hàng rớt + COD phải thu, và đóng chuyến (`COMPLETED` → `CLOSED`).

---

## 7. Module `inventory` (`backend/src/modules/inventory/`)

### 7.1 API Endpoints
- **`InventoryController` (`@Public()`):**
  - `GET /api/inventory/rpt083` (`getInventoryRpt083`), `GET /api/inventory/rpt083/export` (`getInventoryRpt083Export`)
  - `GET /api/inventory/transactions` (`getInventoryTransactions`), `GET /api/inventory/transactions/export` (`exportInventoryTransactions`)
- **`InventoryCountController` (`@Controller('inventory/counts')`, JWT + `@Roles`):**
  - `GET /` (`ADMIN`, `WAREHOUSE_KEEPER`), `GET /warehouse-skus` (`ADMIN`, `WAREHOUSE_KEEPER`), `GET /:id` (`ADMIN`, `WAREHOUSE_KEEPER`), `GET /:id/export` (`ADMIN`, `WAREHOUSE_KEEPER`)
  - `POST /` (`ADMIN`), `PUT /:id/items` (`ADMIN`, `WAREHOUSE_KEEPER`), `PATCH /:id/submit` (`ADMIN`, `WAREHOUSE_KEEPER`)
  - `PATCH /:id/approve` (`ADMIN`), `PATCH /:id/reject` (`ADMIN`), `PATCH /:id/cancel` (`ADMIN`)

### 7.2 Logic từng hàm
- **`InventoryService` & `InventoryRepository`:** Truy vấn `stockLot` + `stockBalance`, quy đổi số lượng chẵn (`Math.floor(total / conversionRate)`) và lẻ (`total % conversionRate`), xuất Excel RPT083 bằng `generateExcelBuffer(data, rpt083Config, { exportDate })`. Với `transactions`, batch-query 4 bảng chứng từ để ghép `referenceCode`, tính tổng `IN`/`OUT` và xuất ExcelJS 14 cột.
- **`InventoryCountService` & `InventoryCountRepository`:**
  - `createCount`: sinh mã `KK000001`, chụp `systemQuantity` từ `stockBalance.quantityOnHand` của các lô trong kho (toàn kho `MONTHLY` hoặc theo `skuIds` với `BY_SKU`), tạo ở `DRAFT`, gửi `STOCKTAKE_ASSIGNED` tới `WAREHOUSE_KEEPER`.
  - `updateCountItems`: cho phép sửa khi `DRAFT` hoặc `REJECTED`, tính `variance = actualQty - systemQty`.
  - `submitCount`: kiểm tra 100% dòng đã có `actualQuantity` và mọi dòng `variance !== 0` đều có `reason`, chuyển `WAITING_APPROVAL`, gửi `STOCKTAKE_SUBMITTED` tới `ADMIN`.
  - `approveAndReconcileCount`: chạy trong `$transaction`: (1) nếu có chênh lệch thì tạo `InventoryAdjustment` (`COMPLETED`), (2) upsert `stockBalance.quantityOnHand = actualQty` cho mọi lô, (3) tạo `InventoryTransaction` (`IN` nếu thừa, `OUT` nếu thiếu, `referenceType: 'INVENTORY_COUNT'`), (4) chuyển phiếu sang `COMPLETED`; gửi `STOCKTAKE_APPROVED` tới `WAREHOUSE_KEEPER`.
  - `rejectCount` / `cancelCount` / `exportCountExcel`: từ chối kèm lý do (`REJECTED`, gửi `STOCKTAKE_REJECTED`), hủy (chặn nếu `COMPLETED`), và xuất Excel biên bản kiểm kê.

---

## 8. Module `invoice`, `sales-route`, `shop`, `report`, `notification`

### 8.1 `invoice` (`backend/src/modules/invoice/`)
- Endpoints (`@Public()`, `/api/invoices`): `GET /`, `GET /export`, `GET /:id`, `POST /:id/payments`.
- `InvoiceService` + `InvoiceRepository`: truy vấn danh sách hóa đơn, tính động trạng thái `OVERDUE` khi `dueDate < now && status === 'UNPAID'`, tính `summary` công nợ (`aggregate`), `recordPayment` chạy `$transaction` tạo `Payment` + cập nhật `Invoice.paidAmount` & `status` (`PAID` nếu `>= totalAmount`, else `PARTIALLY_PAID`), xuất ExcelJS Sổ Công Nợ.

### 8.2 `sales-route` (`backend/src/modules/sales-route/`)
- Endpoints (`@Public()`, `/api/sales-routes`): `GET /`, `GET /weekly`, `POST /`, `PUT /:id`, `DELETE /:id`.
- `SalesRouteService`: quản lý tuyến bán hàng và điểm ghé `SalesRouteStop` theo thứ (`weekday` 1..7); `updateRoute` thay thế toàn bộ `stops` nếu truyền `data.stops`; `getWeekly` nhóm lịch theo từng thứ trong tuần.

### 8.3 `shop` (`backend/src/modules/shop/`)
- Endpoints (`@Public()`, `/api/shop`): `POST auth/register`, `POST auth/login`, `GET auth/profile/:customerId`, `GET products`, `GET categories`, `GET products/:id`, `POST orders`, `GET my-orders/:customerId`, `GET orders/:orderCode`.
- `ShopService` + `ShopPortalService`:
  - `registerCustomer`: phân biệt `CONSUMER` (gán vào `RETAILER_CONSUMER`) và `STORE` (tạo mới `Retailer`).
  - `getShopProducts`: keyset cursor pagination (`cursor`, `take + 1`), trả giá lẻ `basePrice` và giá sỉ `wholesalePrice = Math.round(basePrice * 0.88)` cho `STORE`.
  - `placeShopOrder`: sinh mã `R-YYYYMMDD-XXXXX`, khởi tạo `new PromotionService(this.prisma)` để áp dụng khuyến mãi tự động (phân bổ `discountAmount` vào từng item + thêm dòng quà `isPromotion: true`), tạo `SalesOrder` (`PENDING`) và emit `'order:created'` qua `EventsGateway.server`.

### 8.4 `report` (`backend/src/modules/report/`)
- Endpoints (`/api/reports`): toàn bộ `GET` là `@Public()` (hỗ trợ `?export=excel`), riêng `POST expenses` & `DELETE expenses/:id` dùng `@RequireAuth()`.
- **`ReportDataService`:**
  - `getRpt005Data`: đối chiếu đơn bán vs tồn khả dụng để phát hiện thiếu tồn (`missing_only`).
  - `getRpt057Data`: doanh số & sản lượng theo chiều `product` / `retailer` / `vnbh` dùng `resolveDeliveredQuantity`.
  - `getRpt006Data` & `getRpt061Data`: bảng kê chọn hàng theo chuyến & chi tiết line-item kèm số lô phân bổ.
  - `buildInboundCostMaps` + `resolveItemUnitCost`: tính giá vốn 3 tầng (`LOT_ACTUAL` → `PO_WEIGHTED_AVG` → `ESTIMATED_80PCT`).
  - `getProfitLossStatement` & `exportProfitLossExcel`: tách doanh thu, giảm giá, COGS bán hàng, COGS hàng KM, phân tích theo tháng/quý và kênh (`classifyRetailerChannel`).
  - `getOperationsGanttData`: gom lịch `PO_INBOUND`, `DELIVERY_OUTBOUND`, `SALES_UNASSIGNED`, `INVENTORY_COUNT` và tự sinh task kiểm kê đầu tháng cho kho `SALES` chưa kiểm kê.
  - `exportReportToExcel`: bộ xuất Excel dùng chung theo mảng `headers`.
- **`FinanceReportService`:**
  - `getArAgingReport`: phân nhóm tuổi nợ (`CURRENT`, `1-15`, `16-30`, `>30` ngày quá hạn) & top 15 đại lý nợ.
  - `getCashFlowAndExpenseReport` / `createOperatingExpense` / `deleteOperatingExpense`: dòng tiền vào (`Payment`), dòng tiền ra (`PO` đã trừ cấn trừ KM + `Expense`), lũy kế 12 tháng.
  - `getPurchasePromoReport`: thống kê giá trị PO gốc, cấn trừ hàng/tiền KM và thực trả NCC.
  - `getDistributorPerformanceReport`: so sánh KPI tài chính & vận hành trên toàn bộ NPP.

### 8.5 `notification` (`backend/src/modules/notification/`)
- Endpoints (JWT bắt buộc, `/api/notifications`): `GET /`, `GET /unread-count`, `PATCH /read-all`, `PATCH /:id/read`.
- `NotificationService` (`@Global()`):
  - `createAndEmit`: lưu bảng `notifications` và gọi `eventsGateway.emitToUser(receiverId, 'notification', serialized)`.
  - `notifyRoleUsers(distributorId, roleCodes, payload)`: tìm tất cả `User` active khớp role (+ `distributorId` nếu khác `'ALL'`) và gọi `createAndEmit` hàng loạt.
  - `getForUser`, `getUnreadCount`, `markRead`, `markAllRead`: truy vấn và đánh dấu đã đọc theo đúng `receiverId`.
