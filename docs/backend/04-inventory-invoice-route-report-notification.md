# Backend 04: Chi tiết Hàm `inventory`, `invoice`, `sales-route`, `report` & `notification`

---

## Phần A: Module `inventory` (`backend/src/modules/inventory/`)

### A.1 `InventoryController`, `InventoryService` & `InventoryRepository`
- `InventoryController` (`@Public()`, `@Controller('inventory')`):
  - `getInventoryRpt083` (`GET rpt083`), `getInventoryRpt083Export` (`GET rpt083/export` → dùng `generateExcelBuffer(data, rpt083Config, { exportDate })`),
  - `getInventoryTransactions` (`GET transactions`), `exportInventoryTransactions` (`GET transactions/export`).
- `InventoryRepository`:
  - `getInventoryLotsRpt083(distributorId, filters)`: truy vấn `stockLot` + `stockBalance`, lọc `warehouseId`, `status`, `lotNumber`, `locationName`, `stockFilter` (`POSITIVE`/`ZERO`), `dateType` (`MFG`/`EXP`), `productType`, `searchProduct` (`sku/name`).
  - `getInventoryTransactions(distributorId, filters)`: truy vấn `inventoryTransaction` + `count` + 2 `aggregate` tổng `IN` và `OUT`; batch-query 4 bảng `salesOrder`, `purchaseOrder`, `inventoryCount`, `inventoryAdjustment` theo `referenceId` để gắn `referenceCode`.
- `InventoryService`:
  - `getInventoryRpt083Service` & `getInventoryRpt083ExportService`: quy đổi `quantityOnHand` thành `qtyBig = Math.floor(totalSmall / conversionRate)` và `qtySmall = totalSmall % conversionRate`, tính `amount = totalSmall * basePrice`.
  - `getTransactionsService` & `exportTransactionsExcelService`: format danh sách giao dịch; dựng workbook ExcelJS 14 cột tô màu `NHẬP KHO` (xanh) / `XUẤT KHO` (đỏ).

### A.2 `InventoryCountController`, `InventoryCountService` & `InventoryCountRepository`
- `InventoryCountController` (`@Controller('inventory/counts')`, JWT + `@Roles`):
  - `ADMIN` + `WAREHOUSE_KEEPER`: `GET /`, `GET warehouse-skus`, `GET :id`, `PUT :id/items`, `PATCH :id/submit`, `GET :id/export`.
  - Chỉ `ADMIN`: `POST /`, `PATCH :id/approve`, `PATCH :id/reject`, `PATCH :id/cancel`.
- `InventoryCountRepository`:
  - `generateCountCode()`: sinh mã tăng dần `KK000001`, `KK000002`...
  - `generateAdjustmentCode()`: `ADJ-YYYYMMDD-XXXXX`.
  - `findCountsByDistributor`: lọc phiếu kiểm kê và tính `summary` từng phiếu (`totalSkus`, `matchedCount`, `surplusCount`, `deficitCount`, `uncountedCount`, `hasVariance`).
  - `findCountById`, `getWarehouseSkus` (gom nhóm tồn kho theo `productId`), `getWarehouseStockLots`.
  - `createCount`: tạo `InventoryCount` (`DRAFT`) kèm `InventoryCountItem`.
  - `updateCountItems(countId, distributorId, items, notes)`: chỉ cho sửa ở `DRAFT`/`REJECTED`, chạy `$transaction` tính `variance = actualQty - systemQty` cho từng dòng.
  - `approveAndReconcileCount(id, distributorId, approvedById?)`:
    - Guard: `status` là `WAITING_APPROVAL` hoặc `DRAFT`; 100% dòng đã nhập `actualQuantity`; mọi dòng có `variance !== 0` phải có `reason`.
    - Trong `$transaction`:
      1. Nếu có dòng lệch: tạo `InventoryAdjustment` (`STATUS_CHANGE`, `COMPLETED`).
      2. Với mọi dòng trong phiếu: upsert `StockBalance.quantityOnHand = actualQty`; nếu `variance !== 0` tạo `InventoryTransaction` (`IN` nếu thừa, `OUT` nếu thiếu, `referenceType: 'INVENTORY_COUNT'`).
      3. Chuyển `InventoryCount.status = 'COMPLETED'`.
- `InventoryCountService`:
  - Điều phối `createCount` (gửi `STOCKTAKE_ASSIGNED` tới `WAREHOUSE_KEEPER`), `submitCount` (kiểm tra đủ số đếm & lý do lệch, chuyển `WAITING_APPROVAL`, gửi `STOCKTAKE_SUBMITTED` tới `ADMIN`), `approveCount` (gửi `STOCKTAKE_APPROVED`), `rejectCount` (bắt buộc `reason`, chuyển `REJECTED`, gửi `STOCKTAKE_REJECTED`), `cancelCount` (chặn nếu `COMPLETED`), `exportCountExcel` (ExcelJS tô đỏ/xanh theo dấu `variance`).

---

## Phần B: Module `invoice` (`backend/src/modules/invoice/`)

- `InvoiceController` (`@Public()`, `@Controller('invoices')`): `GET /`, `GET export`, `GET :id`, `POST :id/payments`.
- `InvoiceRepository`:
  - `getInvoices(distributorId, filters)`: lọc `distributorId`, `status` (`OVERDUE` tự lọc `dueDate < now && status != 'PAID'`), `retailerId`, `invoiceDate`, `search`; chạy 2 `aggregate` tính `summary` công nợ (`totalInvoiceAmount`, `totalPaidAmount`, `totalRemainingDebt`, `overdueCount`, `overdueDebt`).
  - `getInvoiceById(id, distributorId)`: lấy chi tiết hóa đơn kèm `salesOrder.retailer`, `salesOrder.items.product`, `payments`.
  - `recordPayment(invoiceId, distributorId, paymentData)`: kiểm tra `payAmount > 0`; tính `newPaidAmount = currentPaid + payAmount` và `newStatus = newPaidAmount >= totalAmount ? 'PAID' : 'PARTIALLY_PAID'`; chạy `$transaction` tạo `Payment` và cập nhật `Invoice`.
- `InvoiceService`: tính động `remainingDebt`, `isOverdue` và ánh xạ `UNPAID` quá hạn sang `'OVERDUE'` khi trả JSON; `exportInvoicesExcel` xuất file ExcelJS Sổ Công Nợ Hoá Đơn.

---

## Phần C: Module `sales-route` (`backend/src/modules/sales-route/`)

- `SalesRouteController` (`@Public()`, `@Controller('sales-routes')`): `GET /`, `GET weekly`, `POST /`, `PUT :id`, `DELETE :id`.
- `SalesRouteService`:
  - `getRoutes(distributorId, salesRepId, includeInactive)`: lọc tuyến đang hoạt động kèm `salesRep` và `stops.retailer` sắp theo `weekday, visitOrder`.
  - `getWeekly(distributorId, salesRepId)`: gom các điểm ghé thành 7 nhóm theo thứ (`1..7`), mỗi ngày liệt kê các tuyến và cửa hàng phải ghé.
  - `createRoute(data)`: bắt buộc `name` & `salesRepId`, sinh mã `RT-001`, tạo `SalesRoute` cùng `stops`.
  - `updateRoute(id, data)`: cập nhật thông tin tuyến; nếu truyền `data.stops`, xóa toàn bộ `SalesRouteStop` cũ và `createMany` danh sách mới.
  - `deleteRoute(id)`: kiểm tra tồn tại và xóa tuyến.

---

## Phần D: Module `report` (`backend/src/modules/report/`)

`ReportController` (`@Public()` ở cấp class, `@Controller('reports')`; riêng `POST expenses` và `DELETE expenses/:id` gắn `@RequireAuth()`) gọi qua Facade `ReportService` tới 2 service chuyên biệt:

### D.1 `ReportDataService` (`report-data.service.ts`)
1. **`resolveDeliveredQuantity(item)` & `parseDistId(distributorId)`:** Trả `deliveredQuantity` nếu khác null, ngược lại `max(0, quantity - failedQuantity)`.
2. **`buildInboundCostMaps(distributorId)` & `resolveItemUnitCost(item, lotCostMap, productCostMap)`:**
   - Tải `InventoryTransaction` nhập kho PO (`direction: 'IN'`, `referenceType: 'PURCHASE_ORDER'`) và `PurchaseOrderItem` không hủy để tính đơn giá nhập bình quân theo `lotId` và `productId`.
   - Khi tính giá vốn một dòng bán, ưu tiên theo 3 tầng: `LOT_ACTUAL` (theo lô đã phân bổ) → `PO_WEIGHTED_AVG` (theo SKU) → `ESTIMATED_80PCT` (`0.8 * giá bán`).
3. **`getRpt005Data`:** Kiểm tra tối đa 1000 đơn bán vs tồn khả dụng (dùng `getTotalAvailableStock`), tính `shortageQty`, lọc `mode === 'missing_only'`.
4. **`getRpt057Data`:** Thống kê doanh số & sản lượng thực giao theo `dimension` (`'product'`, `'retailer'`, `'vnbh'`), tính `avgPrice` và `revenueShare (%)`.
5. **`getRpt006Data` & `getRpt061Data`:** Bảng kê chọn hàng xuất theo chuyến xe/tài xế (`RPT006`) và chi tiết line-item kèm chuỗi lô phân bổ (`RPT061`).
6. **`exportReportToExcel({ title, headers, data })`:** Bộ xuất Excel dùng chung nhận cấu hình cột (`key`, `label`, `width`, `format`, `align`), tự đánh số `__stt` và tô hồng `#FEE2E2` các dòng `isShortage`.
7. **`getProfitLossStatement` & `exportProfitLossExcel`:** Tổng hợp doanh thu gộp, giảm giá (dòng + hóa đơn), doanh thu thuần, tách `salesCogs` vs `promoCogs`, lợi nhuận gộp, phân tích theo kênh (`classifyRetailerChannel`: GT/MT/Horeca/Online) và biểu đồ theo tháng/quý.
8. **`getOperationsGanttData(distributorId, filters)`:** Hợp nhất lịch từ 4 nguồn (`purchaseOrder`, `deliveryTrip` OUTBOUND, `salesOrder` chưa xếp xe, `inventoryCount`), đồng thời **tự sinh lịch kiểm kê đầu tháng** (`01–02`) cho mọi kho `SALES` chưa có phiếu `MONTHLY` trong tháng đó (`OVERDUE` hoặc `SCHEDULED`).

### D.2 `FinanceReportService` (`finance-report.service.ts`)
1. **`getArAgingReport(distributorId, filters)` (RPT084):** Tính `remainingDebt = max(0, totalAmount - paidAmount)` và `daysOverdue` từ `dueDate`; phân vào 4 nhóm (`CURRENT`, `BUCKET_1_15`, `BUCKET_16_30`, `BUCKET_OVER_30`), tổng hợp top 15 đại lý nợ nhiều nhất và tỉ lệ thu hồi `collectionRate`.
2. **`getCashFlowAndExpenseReport(distributorId, filters)`:** Tổng hợp 12 tháng dòng tiền vào (`Payment`), dòng tiền ra (`PO` đã trừ `promoCashDeducted + promoGoodsDeducted` và `Expense`), tính `netCashFlow` & `cumulativeCashFlow`, phân tích cơ cấu phương thức thanh toán & nhóm chi phí.
3. **`createOperatingExpense` & `deleteOperatingExpense`:** Bắt buộc chọn NPP cụ thể và `amount > 0`, sinh mã `CP-YYYYMMDD-XXXX`, lưu/xóa bảng `expenses`.
4. **`getPurchasePromoReport(distributorId, filters)`:** Phân tích giá trị gốc PO, tiền/hàng KM được cấn trừ (`promoDeductions`), thực trả NCC, `savingsRate (%)` và gom nhóm theo NCC.
5. **`getDistributorPerformanceReport(filters)`:** So sánh toàn bộ NPP trên 1 bảng xếp hạng (tổng đơn, đơn đã đóng, doanh thu thuần, COGS, chi phí vận hành, lợi nhuận ròng, biên lợi nhuận, công nợ phải thu, chi mua hàng PO, thu hồi KM).

---

## Phần E: Module `notification` (`backend/src/modules/notification/`)

`@Global() NotificationModule` giúp mọi module khác tiêm `NotificationService` (thường dùng `@Optional()`).

- **`NotificationController` (`notification.controller.ts`, JWT bắt buộc, `@Controller('notifications')`):**
  - `getMyNotifications(user, query)` (`GET /`) → `notificationService.getForUser(user.id, query)`
  - `getUnreadCount(user)` (`GET unread-count`) → `notificationService.getUnreadCount(user.id)`
  - `markAllRead(user)` (`PATCH read-all`) → `notificationService.markAllRead(user.id)`
  - `markRead(id, user)` (`PATCH :id/read`) → `notificationService.markRead(id, user.id)`
- **`NotificationService` (`notification.service.ts`):**
  - `createAndEmit(payload)`: tạo bản ghi `Notification` trong DB, serialize BigInt rồi gọi `eventsGateway.emitToUser(receiverId, 'notification', serialized)`.
  - `notifyRoleUsers(distributorId, roleCodes, payload)`: truy vấn tất cả `User` active khớp `roleCodes` (và `distributorId` nếu khác `'ALL'`), gọi `Promise.all(users.map(u => createAndEmit(...)))`.
  - `getForUser` / `getUnreadCount`: phân trang danh sách thông báo của `userId` (lọc `unread === 'true'`) kèm `unreadCount`.
  - `markRead` / `markAllRead`: kiểm tra đúng quyền sở hữu `receiverId === userId`, cập nhật `isRead: true` và `readAt = new Date()`.
