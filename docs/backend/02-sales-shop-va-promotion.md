# Backend 02: Chi tiết Hàm Module `sales`, `shop` & `promotion`

---

## Phần A: Module `sales` (`backend/src/modules/sales/`)

### A.1 `SalesController` (`sales.controller.ts`, `@Public()`, `@Controller(['sales', 'sales-orders'])`)
Toàn bộ endpoint truy cập được qua cả `/api/sales/...` và `/api/sales-orders/...`:
- `exportSalesOrdersExcel(query, res)` (`GET export`): gọi `reportService.getSalesOrdersForExport`, map sang 10 cột (`orderCode`, `createdAt`, `retailerName`, `warehouseName`, `vnbhName`, `tripCode`, `itemCount`, `totalAmount`, `status`), gọi `reportService.exportReportToExcel`, gửi buffer `Danh_Sach_Don_Hang.xlsx`.
- Các route đọc: `GET meta/options`, `GET meta/available-trips`, `GET analytics/summary`, `GET /`, `GET /:id`.
- Các route ghi: `POST /`, `POST bulk-confirm`, `PATCH :id/submit`, `PATCH :id/confirm`, `PATCH :id/cancel`, `PATCH :id/assign-trip`, `PATCH :id/unassign-trip`, `PATCH :id/confirm-delivery`, `PATCH :id/close`, `POST :id/items`, `PUT :id/items/:itemId`, `DELETE :id/items/:itemId`.

### A.2 `SalesService` (`sales.service.ts`)
Đóng vai trò **Facade** bọc `SalesOrderService`; hàm `getOrderDetail` bổ sung kiểm tra nếu `!order` thì ném `NotFoundException('Không tìm thấy đơn hàng')`.

### A.3 `SalesOrderRepository` (`sales-order.repository.ts`)

| Hàm | Logic truy vấn Prisma |
|---|---|
| `findSalesOrdersByDistributor(distributorId, filters)` | Lọc `distributorId` (bỏ qua nếu `'ALL'`), `warehouseId`, `status` (hỗ trợ CSV/array, kiểm tra trong 9 `SalesOrderStatus`), `orderCode`, `vnbhCode`/`vnbhName` (qua relation `createdBy`), `retailer` (`code`/`name`), khoảng ngày (`dateType === 'expected'` dịch lùi 1 ngày so với `createdAt`). Phân trang `skip/take`, sắp xếp theo `sortBy/sortOrder`. Include `retailer`, `warehouse`, `deliveryTrip.driver`, `createdBy`, `items.product`, `items.allocations.stockLot`, `invoice`, 1 `statusHistory` mới nhất. |
| `findSalesOrderById(id, distributorId)` | `salesOrder.findFirst` theo `id` (+ `distributorId` nếu khác `'ALL'`), include thêm `items.appliedPromotion` và `statusHistory` tăng dần. |
| `findAvailableLotsByProduct(productId, warehouseId)` | Tìm `stockLot` có `status: 'GOOD'`, `expiryDate == null || expiryDate >= today 00:00`, sắp xếp **FEFO** (`expiryDate ASC, id ASC`). Tính `quantityAvailable = Math.max(0, quantityOnHand - quantityReserved)`. |
| `getTotalAvailableStock(productId, warehouseId)` | Cộng dồn `quantityAvailable` từ `findAvailableLotsByProduct`. |
| `findAvailableDeliveryTrips(distributorId, warehouseId)` | Tìm `deliveryTrip` (`tripType: 'OUTBOUND'`, `status in ['WAITING_CONFIRM', 'WAITING_SHIP', 'SHIPPING']`), include `driver`, `warehouse`, `salesOrders`. |
| `findSalesOrderMetaOptions(distributorId)` | Chạy song song 3 query lấy danh sách active của `retailer`, `warehouse`, `product`. |
| `getSalesSummaryAnalytics(distributorId, { startDate, endDate })` | `salesOrder.groupBy({ by: ['status'], _count: { id: true } })` và `invoice.aggregate` trên hóa đơn `PAID`/`PARTIALLY_PAID` tính tổng `totalAmount` & `paidAmount`. |

### A.4 `SalesOrderService` (`sales-order.service.ts`)

1. **`getSalesOrdersWithKPIs(distributorId, filters)`:**
   - Gọi `salesOrderRepo.findSalesOrdersByDistributor`.
   - Duyệt từng đơn, tính `expectedDate = createdAt + 1 ngày`, `orderTotal` (ưu tiên `order.invoice.totalAmount`, không có thì tổng `quantity * unitPrice`).
   - Kiểm tra thiếu tồn `isShortage`: với đơn `PENDING`/`SUBMITTED`, dùng `productStockCache` gọi `getTotalAvailableStock`; với đơn `ALLOCATED`, so sánh tổng `allocations` với `item.quantity`.
   - Tính `orderDiscount`, `freeGiftsCount`, `payableAmount = max(0, orderTotal - orderDiscount)`.
   - Đếm các đơn chưa chốt (`DELIVERED`, `INVOICED`) vào `unclosedOrdersCount` & `unclosedOrdersAmount`.
   - Lọc lại nếu có `stockFilter` (`'enough'` / `'shortage'`), trả `{ data, kpis, pagination }`.

2. **`getOrderDetail(id, distributorId)`:**
   - Gọi `findSalesOrderById`. Với mỗi item gọi `getTotalAvailableStock` để gắn `availableStock` và `isShortage`, serialize `allocations` và `statusHistory`.

3. **`createNewSalesOrder(orderData, distributorId, createdById)`:**
   - Guard: bắt buộc `retailerId`, `warehouseId`, `items.length > 0`.
   - Sinh mã `SO-YYYYMMDD-XXXXX`.
   - Trong `$transaction`: tạo `SalesOrder` (`status: 'PENDING'`), tạo nested `items` (nếu `isPromotion === true` ép `unitPrice: 0`, gắn `appliedPromotion` nếu có), và tạo bản ghi `OrderStatusHistory` (`null -> PENDING`).

4. **`submitOrder(orderId, distributorId, changedById)`:**
   - Trong `$transaction`: kiểm tra `order.status === 'PENDING'`, chuyển `status -> 'SUBMITTED'`, ghi `OrderStatusHistory`.

5. **`confirmOrder(orderId, distributorId, changedById)` (Xác nhận & Giữ chỗ FEFO):**
   - Trong `$transaction`:
     - Guard: đơn tồn tại, `status` là `PENDING` hoặc `SUBMITTED`, có ít nhất 1 item có `quantity > 0`.
     - Với từng item `requiredQty > 0`: truy vấn `stockLot` `GOOD` chưa hết hạn sắp xếp `expiryDate ASC, id ASC`. Tính tổng khả dụng `onHand - reserved`. Nếu `< requiredQty` → ném lỗi rollback toàn bộ transaction.
     - Chia đều vào các lô theo thứ tự FEFO: tạo `SalesOrderItemAllocation` và tăng `StockBalance.quantityReserved += allocateQty`.
     - Cập nhật `SalesOrder.status = 'ALLOCATED'` và ghi `OrderStatusHistory`.

6. **`bulkConfirmOrders(orderIds, distributorId, changedById)`:**
   - Lặp tuần tự từng `id` gọi `confirmOrder`, gom kết quả thành công và thất bại (`{ total, successCount, failedCount, results }`).

7. **`cancelOrder(orderId, distributorId, changedById, reason)`:**
   - Guard: bắt buộc `reason` không rỗng; chạy trong `$transaction`, chỉ cho hủy khi `status` là `PENDING` hoặc `ALLOCATED`.
   - Nếu đang `ALLOCATED`: lặp qua mọi `allocations` của từng item, giảm `StockBalance.quantityReserved` rồi xóa `SalesOrderItemAllocation`.
   - Cập nhật `SalesOrder.status = 'CANCELLED'` và ghi `OrderStatusHistory`.

8. **`assignDeliveryTrip(orderId, distributorId, tripId, changedById)` & `unassignDeliveryTrip(...)`:**
   - `assignDeliveryTrip`: kiểm tra đơn ở `ALLOCATED` và `deliveryTrip` tồn tại; gán `deliveryTripId` & chuyển `SHIPPED`, ghi lịch sử.
   - `unassignDeliveryTrip`: kiểm tra đơn ở `SHIPPED`; xóa `deliveryTripId`, trả về `ALLOCATED`, ghi lịch sử.

9. **`confirmDelivery(orderId, distributorId, changedById, isSuccess = true, note = '')`:**
   - Guard: đơn phải ở trạng thái `SHIPPED`.
   - Nếu `!isSuccess`: trả đơn về `ALLOCATED`, xóa `deliveryTripId`, ghi lịch sử giao thất bại.
   - Nếu `isSuccess`: với mỗi item:
     - Nếu có `allocations`: giảm cả `quantityOnHand` và `quantityReserved` trên `StockBalance`, tạo `InventoryTransaction` (`OUT`, `SALES_ORDER`).
     - Nếu không có `allocations`: tìm lô `GOOD`/FEFO tại kho đơn (hoặc tạo lô `LOT-OUT-${year}`), giảm `quantityOnHand` tối thiểu về `0`, ghi `InventoryTransaction` (`OUT`).
     - Chuyển đơn sang `DELIVERED` và ghi `OrderStatusHistory`.

10. **`closeOrder(orderId, distributorId, changedById)`:**
    - Kiểm tra `order.status === 'DELIVERED'`, chạy `$transaction` cập nhật `status: 'PAID'` và ghi `OrderStatusHistory`.

11. **`reallocateLotsForOrder(tx, orderId)` (private) & Chỉnh sửa dòng hàng (`updateOrderItemQuantity`, `addOrderItem`, `removeOrderItem`):**
    - `reallocateLotsForOrder`: hoàn toàn bộ `quantityReserved` từ các allocation cũ, xóa `SalesOrderItemAllocation`, rồi phân bổ lại FEFO từ đầu cho toàn bộ items.
    - Ba hàm sửa dòng hàng đều chặn nếu `order.deliveryTripId != null` hoặc `status` không thuộc `PENDING | SUBMITTED | ALLOCATED`.
    - `addOrderItem`: dùng `upsert` theo unique key `salesOrderId_productId_isPromotion` để cộng dồn nếu sản phẩm đã tồn tại.
    - `removeOrderItem`: chặn xóa nếu đơn chỉ còn 1 dòng (`items.length <= 1`); nếu `ALLOCATED` thì nhả `quantityReserved` của dòng đó trước khi xóa.
    - Cả 3 hàm đều gọi `reallocateLotsForOrder` nếu đơn đang `ALLOCATED` và ghi `OrderStatusHistory`.

---

## Phần B: Module `shop` (`backend/src/modules/shop/`)

`ShopController` (`@Public()`, `@Controller('shop')`) ủy quyền cho `ShopService` (Facade giữ `EventsGateway` và `ShopPortalService`).

### `ShopPortalService` (`shop-portal.service.ts`)
1. **`getDefaultDistributorAndWarehouse()` & `getOrCreateConsumerRetailer(distributorId)`:** Lấy NPP active đầu tiên và kho `SALES` đầu tiên; tìm/tạo `Retailer` mã `RETAILER_CONSUMER` cho khách cá nhân B2C.
2. **`registerCustomer(data)`:** Validate `phone`, `password` (>= 6 ký tự), `fullName`, kiểm tra trùng SĐT. Hash password bcrypt 10 rounds. Nếu `accountType === 'STORE'` thì tạo thêm 1 `Retailer` mới mã `CH-${phoneLast4}-${rand3}` gắn vào `CustomerAccount`; nếu `'CONSUMER'` thì gắn `RETAILER_CONSUMER`.
3. **`loginCustomer(phone, pass)` & `getCustomerProfile(customerId)`:** Kiểm tra `CustomerAccount.status` & `bcrypt.compare` (không cấp JWT nội bộ ERP), trả profile đã serialize.
4. **`getShopProducts(query)`:** Phân trang keyset cursor (`cursor: { id }`, `skip: 1`, `take: take + 1`) trả `{ items, nextCursor, hasMore, totalCount }`. Cộng tồn khả dụng từ `stockLots.stockBalance`, tính giá sỉ `wholesalePrice = Math.round(basePrice * 0.88)` cho `STORE`, gắn cờ `isSample` / `isAvailableForStore`.
5. **`getShopCategories()` & `getShopProductDetail(productId, accountType)`:** Đếm sản phẩm active theo danh mục; chi tiết sản phẩm quy đổi `availableCases` (`floor(total / conversionRate)`), `availableRetailUnits`, `retailUnitPrice`, kèm tối đa 4 `relatedProducts` cùng danh mục.
6. **`placeShopOrder({ customerId, items, shippingAddress, notes, paymentMethod }, io)`:**
   - Validate `customerAccount`, lấy `{ distributor, warehouse }` và `retailerId`. Sinh mã `R-YYYYMMDD-XXXXX`.
   - Khởi tạo `new PromotionService(this.prisma)` gọi `evaluateOrderPromotions` (bọc `try/catch` để vẫn đặt được đơn nếu lỗi khuyến mãi).
   - **Phân bổ chiết khấu:** cộng giảm giá cấp sản phẩm (`itemDiscounts`) + phân bổ giảm giá hóa đơn (`invoiceDiscount`) theo tỉ lệ giá trị còn lại của từng dòng (dòng cuối nhận phần dư làm tròn), lưu vào `discountAmount` & `appliedPromotionId`; thêm các dòng quà tặng `freeItems` với `isPromotion: true, unitPrice: 0`.
   - Trong `$transaction`: tạo `SalesOrder` (`PENDING`, `orderType: 'LATER'`, ghi chú đầy đủ vào `deliveryNotes`).
   - Nếu có `io` (`EventsGateway.server`): emit `'order:created'` với thông tin tóm tắt đơn hàng.
7. **`getCustomerOrders(customerId)` & `getOrderDetailByCode(orderCode)`:** Lấy lịch sử đơn của khách hoặc tra cứu theo mã đơn `orderCode`.

---

## Phần C: Module `promotion` (`backend/src/modules/promotion/`)

### C.1 `PromotionController` (`promotion.controller.ts`, `@Controller('promotions')`)
- Class mặc định `@Public()`; các hàm ghi của Admin (`createPromotion`, `updatePromotion`, `deletePromotion`, `autoGeneratePromotion`, `sendCircular`, `approveClaim`, `rejectClaim`) gắn `@RequireAuth()` + `@Roles('ADMIN')`.

### C.2 `PromotionService` (`promotion.service.ts`)

| Hàm | Logic chi tiết |
|---|---|
| `checkAndExpirePromotions(distributorId)` | (1) Cập nhật `status = false` cho mọi CTKM active có `endDate < todayUtc`. (2) Nếu lọc theo 1 NPP cụ thể: quét các `BUY_N_GET_M` cấp `DISTRIBUTOR` active, kiểm tra tồn khả dụng sản phẩm tặng qua `getAvailableStockMap`; nếu hết tồn (`<= 0`) thì tự động tắt `status = false`. |
| `getPromotions(distributorId, filters)` | Chạy `checkAndExpirePromotions`, lọc theo phạm vi (`scope: 'ALL'` hoặc `distributorId` khớp), `status`, `search` (`name/description/circularCode`), `promotionType`. |
| `getPromotionById(id, distributorId)` | Tìm CTKM trong phạm vi NPP (`NotFoundException` nếu không thấy). |
| `getClearanceCandidates(distributorId)` | Cộng tồn khả dụng các lô `GOOD` theo `productId`, trả top 10 sản phẩm tồn kho lớn nhất (phục vụ tạo nhanh CTKM xả kho). |
| `createPromotion(distributorId, data)` | Validate `name`, `startDate <= endDate`, `promotionType`. Sinh `circularCode` (`CV-KM-YYYYMM-XXXX`). Tạo bảng cha `Promotion` cùng bảng con tương ứng (`PERCENTAGE`, `COMBO` >= 2 SP, `BUY_N_GET_M`, hoặc `INVOICE_DISCOUNT`). Nếu `sendCircular === true`, gọi `dispatchCircularNotifications`. |
| `dispatchCircularNotifications(promotion, senderId)` (private) | Gọi `notificationService.notifyRoleUsers(targetDist, ['ACCOUNTANT', 'SALES'], { type: 'PROMOTION_CIRCULAR', ... })`. |
| `sendCircular(id, senderUserId)` | Cập nhật `circularSentAt = now`, bổ sung `circularCode` nếu thiếu, gọi `dispatchCircularNotifications`. |
| `autoGeneratePromotion(distributorId, dto)` | Tạo nhanh theo 4 preset `autoType`: `BULK_QUANTITY` (giảm % khi mua >= N), `CLEARANCE_STOCK` (xả top tồn kho), `INVOICE_TOTAL` (giảm % theo tổng đơn), `BUY_N_GET_M` (mua N tặng M) rồi gọi `createPromotion`. |
| `updatePromotion(id, distributorId, data)` | Chạy `$transaction` cập nhật bảng cha `Promotion` và cập nhật/thay thế các bảng con theo `existing.promotionType`. |
| `deletePromotion(id, distributorId)` | Kiểm tra tồn tại trong scope và xóa `Promotion` (cascade bảng con). |
| `evaluateOrderPromotions(distributorId, payload)` | **Pipeline 4 bước:** (1) gọi `checkAndExpirePromotions`; (2) tải CTKM active theo ngày; (3) gom giỏ hàng `cartMap` & tính `subtotal`; (4) chạy `PERCENTAGE` (không vượt `lineTotal`, sinh upsell nếu chưa đủ `minQuantity`); (5) chạy `COMBO` (tính số bộ nguyên `sets`, chia đều mức tiết kiệm cho các item trong combo); (6) chạy `BUY_N_GET_M` (tính `slots = floor(qty/buyQty)`, giới hạn và trừ dần theo tồn kho quà tặng thực tế `giftStockMap`); (7) tính `subtotalAfterItemDiscounts`, chọn **1 mức `INVOICE_DISCOUNT` có tiền giảm cao nhất**, và gợi ý `upcomingTiers` gần nhất. |
| `evaluateCartPromotions(distributorId, cartData)` | Chuẩn hóa items giỏ hàng Web Shop rồi gọi `evaluateOrderPromotions`. |

### C.3 `PromotionClaimService` (`promotion-claim.service.ts`)

1. **`evaluateClaimWindow(claimMonth, now)`:** Xác định tháng kế tiếp của `claimMonth`; chuẩn là ngày `01` đến `10` (`OPEN`). Trước đó trả `NOT_YET`, sau ngày 10 trả `EXPIRED`.
2. **`previewMonthlyClaim(distributorId, claimMonthInput)`:**
   - Guard: bắt buộc `distributorId` cụ thể (không nhận `'ALL'`).
   - Lấy các `SalesOrder` trong tháng `claimMonth` có `status: 'PAID'` và `promotionClaimOrder: { is: null }` (chưa thu hồi lần nào).
   - Tính số lượng thực giao hiệu dụng `effQty = deliveredQuantity ?? max(0, quantity - failedQuantity)`.
   - Tổng hợp `totalCashAmount` (tiền giảm giá dòng hàng theo tỉ lệ `effQty/orderedQty` + `invoice.invoiceDiscountAmount`) và `freeItems` (các dòng `isPromotion: true`).
   - Đồng thời đếm `pendingUnclosedCount` (các đơn trong tháng có KM nhưng chưa `PAID`) để cảnh báo NPP chốt đơn trước khi thu hồi.
3. **`createClaim(distributorId, body, user)`:**
   - Chạy `previewMonthlyClaim`. Chặn nếu ngoài khung ngày 01–10 (trừ khi `body.allowOverride === true`) hoặc không có đơn `PAID` hợp lệ.
   - Sinh mã `THKM-YYYYMM-XXXX`.
   - Trong `$transaction`: tạo `PromotionClaim` (`PENDING_APPROVAL`), `PromotionClaimItem` và khóa từng đơn vào `PromotionClaimOrder`.
   - Gửi `NotificationType.PROMOTION_CLAIM_SUBMITTED` tới `ADMIN`.
4. **`getClaims(filters)`:** Lọc `PromotionClaim` theo `distributorId`, `status`, `claimMonth`, kèm `items`, `orders`, `deductions`.
5. **`approveClaim(claimId, adminUser)`:** Kiểm tra `PENDING_APPROVAL`, cập nhật `APPROVED`, gửi `PROMOTION_CLAIM_APPROVED` tới `ACCOUNTANT` của NPP.
6. **`rejectClaim(claimId, reason, adminUser)`:** Bắt buộc `reason`; trong `$transaction` xóa `PromotionClaimOrder` (mở khóa để NPP sửa/chốt thêm đơn và lập lại phiếu) và chuyển trạng thái `REJECTED`; gửi `PROMOTION_CLAIM_REJECTED` tới `ACCOUNTANT`.
7. **`getAvailableRecoveryBalance(distributorId)`:** Cộng phần tiền và hàng tặng còn dư (`freeQuantity - usedQuantity`, `totalCashAmount - usedCashAmount`) của các claim ở trạng thái `APPROVED` / `PARTIALLY_APPLIED`.
