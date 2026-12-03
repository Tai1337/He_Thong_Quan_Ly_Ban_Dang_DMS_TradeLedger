# Backend 03: Chi tiết Hàm Module `purchase` & `delivery`

---

## Phần A: Module `purchase` (`backend/src/modules/purchase/`)

### A.1 `PurchaseController` (`purchase.controller.ts`) & `PurchaseService` (`purchase.service.ts`)
- `PurchaseController` đặt `@Public()` ở cấp class và `@Controller()` để phục vụ cả 2 tiền tố route `/api/purchase-orders*` và `/api/purchase/orders*`, cộng thêm `/api/purchase/receiving/trips*`.
- Riêng `approvePurchaseOrder` (`PATCH :id/approve`) và `rejectPurchaseOrder` (`PATCH :id/reject`) ghi đè bằng `@RequireAuth()` + `@Roles('ADMIN')`.
- `PurchaseService` đóng vai trò **Facade** điều phối `PurchaseOrderService` và `PurchaseReceivingService`.

### A.2 `PurchaseOrderRepository` (`purchase-order.repository.ts`)

| Hàm | Logic truy vấn Prisma |
|---|---|
| `buildPOWhereClause(distributorId, filters)` | Lọc `distributorId` (nếu khác `'ALL'`), `poCode` (`contains`), `supplierId`, `warehouseId`, `status` (hỗ trợ mảng hoặc CSV), `createdAt` (`dateFrom`..`dateTo`). |
| `findPurchaseOrders(distributorId, filters)` | `purchaseOrder.findMany` phân trang kèm `count`, include `distributor`, `supplier`, `warehouse`, `deliveryTrip.driver`, `createdBy`, `approvedBy`, `promoDeductions.claim`, `items.product`. |
| `findAllPurchaseOrdersForExport(distributorId, filters)` | Giống `findPurchaseOrders` nhưng không phân trang (`findMany` toàn bộ kết quả khớp bộ lọc). |
| `findPurchaseOrderById(id, distributorId)` | `purchaseOrder.findFirst` include đầy đủ + `statusHistory.changedBy`. Chạy thêm query `inventoryTransaction.findMany` (`referenceType: 'PURCHASE_ORDER'`, `referenceId: order.id`, `direction: 'IN'`) ghép thành `inboundTransactions`. |
| `findReplenishmentStockByWarehouse(distributorId, warehouseId?)` | Xác định kho đích (truyền vào hoặc kho active đầu tiên của NPP). Tải toàn bộ `product` (`status: true`) và `stockLot` (`status: 'GOOD'`) trong kho đó, tổng hợp `onHand`, `reserved`, `available = max(0, onHand - reserved)` cho từng SKU. |
| `findPurchaseOrderDiscrepancies(distributorId, filters)` | Tải các PO có `status in ['WAITING_RECEIVE', 'PARTIALLY_RECEIVED', 'COMPLETED']` rồi lọc những PO có ít nhất 1 dòng `quantity !== quantityReceived`, đính kèm `discrepantItems`. |

### A.3 `PurchaseOrderService` (`purchase-order.service.ts`)

1. **`sanitizePurchaseOrder(order)`:** Chuyển toàn bộ `BigInt`/`Decimal`, tính theo từng dòng `quantityRemaining`, `chargeableQty = max(0, quantity - promoCompensatedQty)`, `lineTotal`, `netLineTotal`, `receivedPercentage`, và nhóm `metrics` toàn đơn (`finalPayableAmount = max(0, totalAmount - promoCashDeducted - promoGoodsDeducted)`, `totalWeightKg`, ...).
2. **`getPurchaseOrders(distributorId, filters)`:** Gọi `findPurchaseOrders` + chạy `prisma.purchaseOrder.groupBy({ by: ['status'], _count })` tính KPI đếm theo 7 trạng thái PO.
3. **`getPurchaseOrderById(id, distributorId)` & `getReplenishmentSuggestions(distributorId, warehouseId)`:** Gọi repo và format kết quả.
4. **`mergeAndValidateItems(items)` (private):** Guard mảng không rỗng, có `productId`, `quantity > 0`, `unitPrice >= 0`; cộng dồn số lượng các dòng trùng `productId` (tránh vi phạm unique key `[purchaseOrderId, productId]`).
5. **`ensureInboundDeliveryTripTx(tx, order)` (private):** Nếu đã có `deliveryTripId` hợp lệ thì tái sử dụng; ngược lại tạo `DeliveryTrip` (`TRIP-IN-YYYYMMDD-XXXX`, `tripType: 'INBOUND'`, `status: 'SHIPPING'`, `expectedDeliveryDate = order.expectedDate || D+3`, `currentWeightKg` tính từ items) và gắn `deliveryTripId` vào PO.
6. **`applyPromotionRecoveryToPoTx(tx, order)` (private):**
   - Guard chống trừ trùng (`promoCashDeducted > 0 || promoGoodsDeducted > 0` → thoát sớm).
   - Truy vấn các `PromotionClaim` của NPP có `status in ['APPROVED', 'PARTIALLY_APPLIED']` theo thứ tự FIFO (`createdAt ASC`).
   - **Bước 1 (Bù hàng KM):** Khớp từng dòng PO theo `productId` với `freeQuantity - usedQuantity` của Claim; tăng `PurchaseOrderItem.promoCompensatedQty` và cộng giá trị hàng bù `take * unitPrice` vào `totalGoodsDeducted`.
   - **Bước 2 (Khấu trừ tiền KM):** Lấy phần tiền còn phải trả (`grossPoTotal - totalGoodsDeducted`) đối trừ dần vào `totalCashAmount - usedCashAmount` của từng Claim.
   - **Bước 3 (Cập nhật trạng thái & vết):** Tăng `PromotionClaimItem.usedQuantity`, cập nhật `PromotionClaim.usedCashAmount` & `status` (`SETTLED` nếu hết cả tiền lẫn hàng, ngược lại `PARTIALLY_APPLIED`), tạo `PromotionClaimPoDeduction` lưu `freeItemsJson`, cập nhật `promoCashDeducted` & `promoGoodsDeducted` trên `PurchaseOrder`.
7. **`revertPromotionRecoveryFromPoTx(tx, orderId)` (private):** Đọc `PromotionClaimPoDeduction` của PO, trừ ngược `usedQuantity` và `usedCashAmount` trả lại cho từng `PromotionClaim` (đổi về `APPROVED` nếu chưa dùng phần nào, hoặc `PARTIALLY_APPLIED`), xóa các dòng deduction và đặt lại `promoCompensatedQty = 0`, `promoCashDeducted = 0`, `promoGoodsDeducted = 0`.
8. **`createPurchaseOrder(dto)`:** Validate `distributorId`, `warehouseId`, bắt buộc `supplierId` nếu `submitImmediately = true`, kiểm tra kho thuộc NPP. Sinh `PO-YYYYMMDD-XXXXX`, mặc định `expectedDate = D+3`. Chạy `$transaction` tạo PO (`PENDING_APPROVAL` hoặc `DRAFT`) + `PurchaseOrderStatusHistory`. Nếu `submitImmediately`, gửi `PO_SUBMITTED` tới `ADMIN`.
9. **`updatePurchaseOrder(id, dto)`:** Chỉ cho sửa khi `status` là `DRAFT` hoặc `REJECTED`. Trong `$transaction`: thay thế `purchaseOrderItem` (nếu có `items`), xóa `rejectionReason/approvedById/approvedAt`, chuyển `PENDING_APPROVAL` hoặc `DRAFT`, ghi lịch sử. Nếu gửi duyệt, thông báo `ADMIN`.
10. **`sendPurchaseOrderToSupplier(id, { distributorId, userId, notes })`:** Guard `DRAFT`/`REJECTED`, có `supplierId` và `items.length > 0`. Chuyển `PENDING_APPROVAL`, ghi lịch sử, thông báo `ADMIN` (`PO_SUBMITTED`).
11. **`approvePurchaseOrder(id, { userId, notes })`:** Guard `PENDING_APPROVAL` và có `supplierId`. Trong `$transaction`: chuyển `WAITING_RECEIVE`, lưu `approvedById/approvedAt`, gọi `applyPromotionRecoveryToPoTx` + `ensureInboundDeliveryTripTx`, ghi lịch sử. Thông báo `ACCOUNTANT` & `WAREHOUSE_KEEPER` của NPP (`PO_APPROVED`).
12. **`rejectPurchaseOrder(id, { userId, reason })`:** Bắt buộc `reason`, guard `PENDING_APPROVAL`. Chuyển `REJECTED`, lưu `rejectionReason`, ghi lịch sử, thông báo `ACCOUNTANT` (`PO_REJECTED`).
13. **`cancelPurchaseOrder(id, { distributorId, userId, reason })`:** Bắt buộc `reason`, chỉ cho hủy khi `status in ['DRAFT', 'PENDING_APPROVAL', 'REJECTED', 'WAITING_RECEIVE']` và mọi item có `quantityReceived === 0`. Trong `$transaction`: gọi `revertPromotionRecoveryFromPoTx`, đặt `CANCELLED`, và nếu `deliveryTripId` không còn PO active nào khác thì hủy luôn chuyến xe; ghi lịch sử.
14. **`receiveGoods(id, { distributorId, userId, items, notes })`:** Guard `WAITING_RECEIVE` hoặc `PARTIALLY_RECEIVED`, dựng `poItemsMap`, gọi helper dùng chung `normalizeAndValidateReceiveLines` + `executeReceiveLinesInTx` trong `$transaction`.
15. **`closePartialPurchaseOrder(id, { distributorId, userId, reason })`:** Bắt buộc `reason`, guard `PARTIALLY_RECEIVED`. Chuyển `COMPLETED`, lưu `closeReason`; nếu toàn bộ PO trên chuyến xe đã `COMPLETED` thì chuyển chuyến xe sang `COMPLETED`.
16. **`getPurchaseOrderDiscrepancies` & `exportPurchaseOrdersExcel`:** Lọc đơn chênh lệch; tạo file ExcelJS 2 sheet (`Danh sách PO` và `Chi tiết mặt hàng PO`).

### A.4 Shared Helper (`purchase-receiving.helper.ts`) & `PurchaseReceivingService` / `Repository`

- **`generateUniqueInboundTxnCode()`:** Sinh mã `TXN-IN-YYYYMMDD-{rand3}{seq3}` an toàn khi nhập nhiều lô trong 1 millisecond.
- **`normalizeAndValidateReceiveLines(rawItems, poItemsMap)`:** Lọc các dòng `receiveQty > 0`, kiểm tra `poItemId`/`itemId` thuộc chứng từ, bắt buộc `lotNumber`, kiểm tra `expiryDate > manufactureDate`, mặc định `locationCode = 'KHO-A1'`.
- **`executeReceiveLinesInTx({ tx, warehouseId, userId, lines, poItemsMap, ... })`:**
  1. Với mỗi dòng nhận: tìm/tạo `StockLot` theo `[productId, warehouseId, lotNumber]` (`status: 'GOOD'`, bổ sung NSX/HSD/vị trí nếu còn thiếu); tạo hoặc tăng `StockBalance.quantityOnHand`; tạo `InventoryTransaction` (`IN`, `PURCHASE_ORDER`); tăng `PurchaseOrderItem.quantityReceived`.
  2. Với mỗi PO bị ảnh hưởng: tính lại trạng thái (`COMPLETED` nếu tất cả item đủ, ngược lại `PARTIALLY_RECEIVED`), ghi `PurchaseOrderStatusHistory`.
  3. Với mỗi `deliveryTripId` liên quan: nếu tất cả PO không hủy trên chuyến đều `COMPLETED` → `DeliveryTrip.status = 'COMPLETED'` (`completedTime = now`), ngược lại giữ `'SHIPPING'`.
- **`PurchaseReceivingRepository` & `PurchaseReceivingService`:**
  - `getInboundDeliveryTrips`: truy vấn `deliveryTrip` (`tripType: 'INBOUND'`, lọc `TODAY_AND_PAST` / `TODAY` / `FUTURE` theo `expectedDeliveryDate`), tính `isDueForReceiving`, `receivingPercentage`.
  - `getInboundTripDetail`: gom toàn bộ dòng hàng của các PO thuộc chuyến xe kèm `quantityOrdered`, `quantityReceived`, `quantityRemaining`.
  - `receiveTripGoods`: chặn chuyến đã `CANCELLED`/`COMPLETED`, dựng `poItemsMap` (bỏ qua PO `CANCELLED`/`DRAFT`), chạy `normalizeAndValidateReceiveLines` + `executeReceiveLinesInTx` trong `$transaction`.

---

## Phần B: Module `delivery` (`backend/src/modules/delivery/`)

### B.1 `DeliveryController` (`delivery.controller.ts`) & `DeliveryService` (`delivery.service.ts`)
- `DeliveryController` gắn `@Public()` và `@Controller(['delivery', 'delivery-trips'])`.
- `DeliveryService` là **Facade** bọc `DeliveryTripService`.
- Hàm đáng chú ý ở Controller: `getBatchDeliveryTrips` tách chuỗi `ids` CSV gọi song song `getDeliveryTripDetail`; `getTripMapData` trích xuất `warehouseCoords` và `retailerStops` từ `getTripCargoManifest`; `confirmStopDelivery` chuẩn hóa nhiều tên trường input (`deliveryResult || status`, `itemsDelivery || returnedItems`, `notes ?? deliveryFailedReason ?? returnNotes`).

### B.2 `DeliveryTripRepository` (`delivery-trip.repository.ts`)
- `findDeliveryTrips`: lọc `distributorId` (trừ `'ALL'`), `status`, `tripType`, `warehouseId`, `search` (`tripCode`, `licensePlate`, `driver.fullName`, `notes`), phân trang.
- `findDeliveryTripById`: lấy chi tiết chuyến kèm `driver`, `warehouse` (có lat/lng), `supplier`, `salesOrders` (kèm `retailer`, `warehouse`, `invoice`, `items.product`, `items.allocations.stockLot`, 3 `statusHistory` gần nhất), `purchaseOrders.items.product`.
- `findAllocatedOrdersForDispatch`: lấy `SalesOrder` `status: 'ALLOCATED'` và `deliveryTripId: null`.

### B.3 `DeliveryTripService` (`delivery-trip.service.ts`)

1. **`calculateOrderWeight(order)` (exported helper):** Tổng `quantity * (product.weightKg || 10.0)`.
2. **`getDeliveryTrips` & `getDeliveryTripDetail`:** Tính `currentWeightKg`, `loadPercentage`, `isOverweight` (`currentWeight > maxWeight`), giá trị hàng rớt `droppedValue`, tiền thực thu `effectiveAmount` (`0` nếu `DELIVERY_FAILED`), và `codAmount = max(0, effectiveAmount - invoicePaid)`.
3. **`getDriverAvailability(distributorId)`:** Tìm user active role `DRIVER` (fallback toàn bộ user active của NPP); đối chiếu các chuyến `WAITING_CONFIRM`, `WAITING_SHIP`, `SHIPPING` và chuyến gần nhất có `licensePlate`; phân loại `AVAILABLE` / `WAITING_SHIP` / `SHIPPING`, kèm `defaultVehicle` và sắp xếp ưu tiên tài xế rảnh lên đầu.
4. **`getDispatchableOrders(distributorId, warehouseId)`:** Format các đơn `ALLOCATED` chưa xếp xe kèm `orderWeightKg`, `totalPackages`, `lotNumbers`.
5. **`createDeliveryTrip(params)`:** Validate `warehouseId`, sinh `TRIP-YYYYMMDD-XXXX`, tạo chuyến `OUTBOUND` trạng thái `WAITING_CONFIRM`, mặc định `maxWeightKg = 1500`, `expectedDeliveryDate = D+1`.
6. **`dispatchOrdersToTrip({ tripId, distributorId, orderIds, changedById })`:**
   - Trong `$transaction`: chặn nếu chuyến ở `SHIPPING`, `COMPLETED`, `CLOSED`, `CANCELLED`.
   - Kiểm tra tất cả `orderIds` thuộc cùng NPP, cùng `warehouseId` với chuyến, đang ở `ALLOCATED` và chưa gắn chuyến khác.
   - Kiểm tra `existingWeight + addedWeight <= maxCapacity * 1.1` (cho phép quá tải tối đa 10%).
   - Gán `deliveryTripId`, cập nhật `currentWeightKg`, ghi `OrderStatusHistory`.
7. **`removeOrderFromTrip({ tripId, orderId, distributorId, changedById, reason })`:**
   - Chặn nếu chuyến đang `SHIPPING`/`COMPLETED`/`CLOSED` hoặc đơn đã `SHIPPED`/`DELIVERED`/`COMPLETED`/`DELIVERY_FAILED`.
   - Gỡ `deliveryTripId = null`, trả trạng thái `ALLOCATED`, trừ `currentWeightKg`, ghi `OrderStatusHistory`.
8. **`deductStockAndRecordTxn(tx, { order, item, deliveredQty, changedById })` (private):**
   - **Nếu có `allocations`:** duyệt từng lô đã phân bổ, `allocDelivered = min(remainingToDeduct, allocQty)`; giảm `quantityReserved` theo trọn `allocQty` và giảm `quantityOnHand` theo `allocDelivered` (nhờ vậy phần rớt/giao thiếu tự động được nhả giữ chỗ về tồn khả dụng); ghi `InventoryTransaction` (`OUT`, `SALES_ORDER`) nếu `allocDelivered > 0`.
   - **Nếu không có `allocations`:** fallback tìm lô `GOOD` theo FEFO (hoặc tạo `LOT-OUT-${year}`), giảm `quantityOnHand` (không âm) và ghi `InventoryTransaction` (`OUT`).
9. **`updateTripStatus({ tripId, distributorId, toStatus, changedById, notes })`:**
   - Trong `$transaction`:
     - `WAITING_SHIP`: yêu cầu có đơn trên chuyến, set `expectedDeliveryDate = D+1` nếu thiếu.
     - `SHIPPING`: yêu cầu có đơn, ghi `departureTime = now`, chuyển toàn bộ đơn `ALLOCATED` sang `SHIPPED` + ghi lịch sử.
     - `COMPLETED`: ghi `completedTime = now`; tự động chốt giao đủ (`DELIVERED`) và trừ kho cho các đơn còn đang `SHIPPED`.
     - `CANCELLED`: chặn nếu đang `SHIPPING`; gỡ toàn bộ đơn về `ALLOCATED`, đặt `currentWeightKg = 0`.
   - Sau transaction: `WAITING_SHIP` gửi `STOCK_EXPORT_REQUESTED` cho `WAREHOUSE_KEEPER`; `SHIPPING`/`COMPLETED` gửi `STOCK_EXPORT_COMPLETED` cho `ADMIN`.
10. **`getTripCargoManifest(tripId, distributorId)`:** Tổng hợp `retailerStops` (kèm tọa độ lat/lng điểm bán) và `cargoByLot` (gom theo `productId_lotNumber` từ `allocations`), trả kèm `warehouseCoords`.
11. **`confirmStopDelivery({ tripId, orderId, distributorId, deliveryResult, itemsDelivery, notes, changedById })`:**
    - Guard: chuyến phải đang `SHIPPING`, đơn thuộc chuyến và đang `SHIPPED`.
    - Trong `$transaction`:
      - `DELIVERED_FULL`: `deliveredQuantity = quantity`, `failedQuantity = 0`, gọi `deductStockAndRecordTxn`, đơn → `DELIVERED`.
      - `DELIVERED_PARTIAL`: lấy `deliveredQty` theo từng `itemId` (clamp `0..orderedQty`), `failedQuantity = orderedQty - deliveredQty`, gọi `deductStockAndRecordTxn`, đơn → `DELIVERED`.
      - `DELIVERY_FAILED`: `deliveredQuantity = 0`, `failedQuantity = quantity`, chỉ trừ `quantityReserved` trên các `allocations` (không trừ tồn vật lý, không tạo txn `OUT`), đơn → `DELIVERY_FAILED`.
    - Kiểm tra các đơn còn lại trên chuyến: nếu `pendingShippedCount === 0` thì tự động chuyển `DeliveryTrip.status = 'COMPLETED'`.
12. **`getTripReturnSummary(tripId, distributorId)` & `closeDeliveryTrip(...)`:**
    - `getTripReturnSummary`: tính `totalOrderValueOriginal`, `totalCodExpected`, `totalDroppedValue`, danh sách chi tiết `returnedItems` và gom nhóm theo SKU `returnedItemsSummaryBySku`.
    - `closeDeliveryTrip`: kiểm tra chuyến đang `COMPLETED` (chưa `CLOSED`); tính lại `calculatedCod` trên các đơn `DELIVERED`, cập nhật `status = 'CLOSED'`, `closedTime`, `closedById`, `totalCodCollected`, `codHandedOver`, `closeNotes`.
