---
name: dms-npp-database-schema
description: >
  Cung cấp chi tiết 49 models và 20 enums CSDL MySQL/Prisma của hệ thống DMS-NPP TradeLedger.
  Kích hoạt khi người dùng hỏi về cấu trúc database, cần viết Prisma query,
  cần hiểu quan hệ giữa các bảng, hoặc cần thêm/sửa trường trong schema.
---

# DMS-NPP Database Schema Reference (Prisma — 49 Models, 20 Enums)

Toàn bộ schema được định nghĩa tại [`backend/prisma/schema.prisma`](../../backend/prisma/schema.prisma) trên **MySQL (`dms_npp`)** — chi tiết đối chiếu nằm tại [`docs/05-co-so-du-lieu-prisma.md`](../../docs/05-co-so-du-lieu-prisma.md).

---

## 1. Danh sách 20 Enums chính xác theo `schema.prisma`

| Enum | Giá trị |
|---|---|
| `WarehouseType` | `SALES`, `HOLDING`, `VANSALE`, `DELIVERY` |
| `StockStatus` | `GOOD`, `DEFECTIVE`, `EXPIRED` |
| `TxnDirection` | `IN`, `OUT` |
| `OrderType` | `IMMEDIATE`, `LATER` |
| `SalesOrderStatus` | `PENDING`, `SUBMITTED`, `ALLOCATED`, `SHIPPED`, `DELIVERED`, `DELIVERY_FAILED`, `INVOICED`, `PAID`, `CANCELLED` |
| `POStatus` | `DRAFT`, `PENDING_APPROVAL`, `WAITING_RECEIVE`, `PARTIALLY_RECEIVED`, `COMPLETED`, `REJECTED`, `CANCELLED` |
| `TripType` | `INBOUND`, `OUTBOUND` |
| `TripStatus` | `WAITING_CONFIRM`, `WAITING_SHIP`, `SHIPPING`, `COMPLETED`, `CLOSED`, `CANCELLED` |
| `AdjustmentType` | `IMPORT`, `EXPORT`, `STATUS_CHANGE`, `SKU_CHANGE` |
| `DocStatus` | `DRAFT`, `WAITING_APPROVAL`, `APPROVED`, `COMPLETED`, `REJECTED`, `CANCELLED` |
| `PORStatus` | `DRAFT`, `WAITING_APPROVAL`, `WAITING_PRICE`, `CONFIRMED`, `SO_CREATED`, `COMPLETED`, `REJECTED` |
| `TransferType` | `VANSALE_TRANSFER`, `INTERNAL_LOCATION`, `INTERNAL_WAREHOUSE`, `EXTERNAL_NPP` |
| `CountType` | `MONTHLY`, `BY_SKU` |
| `InventoryReferenceType` | `SALES_ORDER`, `PURCHASE_ORDER`, `STOCK_TRANSFER`, `INVENTORY_ADJUSTMENT`, `INVENTORY_COUNT`, `PURCHASE_RETURN`, `MANUAL` |
| `InvoiceStatus` | `UNPAID`, `PARTIALLY_PAID`, `PAID`, `OVERDUE` |
| `PaymentMethod` | `CASH`, `BANK_TRANSFER`, `CHECK` |
| `CustomerAccountType` | `CONSUMER`, `STORE` |
| `PromotionType` | `PERCENTAGE`, `COMBO`, `BUY_N_GET_M`, `INVOICE_DISCOUNT` |
| `NotificationType` | `STOCKTAKE_ASSIGNED`, `STOCKTAKE_SUBMITTED`, `STOCKTAKE_APPROVED`, `STOCKTAKE_REJECTED`, `STOCK_EXPORT_REQUESTED`, `STOCK_EXPORT_COMPLETED`, `PROMOTION_CIRCULAR`, `PROMOTION_CLAIM_SUBMITTED`, `PROMOTION_CLAIM_APPROVED`, `PROMOTION_CLAIM_REJECTED`, `PO_SUBMITTED`, `PO_APPROVED`, `PO_REJECTED` |
| `PromotionClaimStatus` | `PENDING_APPROVAL`, `APPROVED`, `PARTIALLY_APPLIED`, `SETTLED`, `REJECTED` |

---

## 2. Tổng quan 49 Models theo 7 nhóm phân hệ

### Nhóm 1: Phân quyền, Multi-tenant & Danh mục (11 models)
1. `Role` (`roles`) — `ADMIN`, `ACCOUNTANT`, `SALES`, `WAREHOUSE_KEEPER`, `DRIVER`
2. `Permission` (`permissions`) — unique `[resource, action]`
3. `RolePermission` (`role_permissions`) — unique `[roleId, permissionId]`
4. `Distributor` (`distributors`) — NPP (`code`, `channel`, `region`, `status`), là tenant key `distributorId`
5. `User` (`users`) — nhân viên (`ADMIN` có `distributorId = null`), lưu `passwordHash`, `refreshTokenHash`
6. `ProductCategory` (`product_categories`) — cây tự tham chiếu `parentId`
7. `Product` (`products`) — `sku`, `conversionRate`, `unit`/`retailUnit`, `productType` (`COMMERCIAL`/`SAMPLE`/`REJECTED`), `basePrice`, `weightKg`, `stdSku`/`groupStdSku`, `imageUrl`/`retailImageUrl`
8. `ProductSampleAllocation` (`product_sample_allocations`) — phân bổ hàng mẫu `[S]` theo `(productId, retailerId)` kèm `testedCount`, `likedCount`, `storePreorderQty`
9. `Supplier` (`suppliers`) — nhà cung cấp
10. `Retailer` (`retailers`) — điểm bán lẻ thuộc NPP (`[distributorId, code]` unique), có `latitude`/`longitude`, `creditLimit`, `paymentTermDays`
11. `CustomerAccount` (`customer_accounts`) — tài khoản Web Shop `/shop` (`CONSUMER` / `STORE`, gắn `retailerId`)
12. `Warehouse` (`warehouses`) — kho hàng thuộc NPP (`[distributorId, code]` unique, `type`, `latitude`/`longitude`)

*(Lưu ý: đếm đúng 12 models trên nếu tách `Warehouse` từ nhóm Master Data; tổng cộng tất cả 7 nhóm = 49 models khớp `schema.prisma`).*

### Nhóm 2: Tồn kho, Sổ cái & Kiểm kê (9 models)
- `StockLot` (`stock_lots`, unique `[productId, warehouseId, lotNumber]`)
- `StockBalance` (`stock_balances`, 1-1 với `StockLot`, có `quantityOnHand` và `quantityReserved` — tồn khả dụng = `quantityOnHand - quantityReserved`)
- `InventoryTransaction` (`inventory_transactions` — sổ cái bất biến `direction`, `referenceType`, `referenceId`)
- `InventoryAdjustment` (`inventory_adjustments`) & `InventoryAdjustmentItem` (`inventory_adjustment_items`)
- `InventoryCount` (`inventory_counts`) & `InventoryCountItem` (`inventory_count_items` — `systemQuantity`, `actualQuantity`, `variance`, `reason`)
- `StockTransfer` (`stock_transfers`) & `StockTransferItem` (`stock_transfer_items`)

### Nhóm 3: Bán hàng, Giao nhận & Tuyến bán hàng (7 models)
- `SalesOrder` (`sales_orders`) — `orderCode`, `status`, `deliveryTripId`, `customerId`, `createdById`
- `SalesOrderItem` (`sales_order_items`, unique `[salesOrderId, productId, isPromotion]`) — lưu `quantity`, `deliveredQuantity`, `failedQuantity`, `unitPrice`, `discountAmount`, `appliedPromotionId`
- `SalesOrderItemAllocation` (`sales_order_item_allocations`) — chi tiết phân bổ lô FEFO (`salesOrderItemId`, `lotId`, `quantity`)
- `OrderStatusHistory` (`order_status_history`)
- `DeliveryTrip` (`delivery_trips`) — `INBOUND` / `OUTBOUND`, `maxWeightKg`/`currentWeightKg`, `driverId`, `licensePlate`, `totalCodCollected`, `codHandedOver`
- `SalesRoute` (`sales_routes`) & `SalesRouteStop` (`sales_route_stops`) — lịch viếng thăm theo thứ `weekday` & `visitOrder`

### Nhóm 4: Mua hàng & Trả hàng NCC (5 models)
- `PurchaseOrder` (`purchase_orders`) — `promoCashDeducted`, `promoGoodsDeducted`, `salesOrderId` (1-1 optional), `deliveryTripId`
- `PurchaseOrderItem` (`purchase_order_items`, unique `[purchaseOrderId, productId]`) — `quantity`, `quantityReceived`, `unitPrice`, `promoCompensatedQty`
- `PurchaseOrderStatusHistory` (`purchase_order_status_history`)
- `PurchaseReturn` (`purchase_returns`) & `PurchaseReturnItem` (`purchase_return_items`)

### Nhóm 5: Tài chính, Hóa đơn & Chi phí (3 models)
- `Invoice` (`invoices`, 1-1 với `SalesOrder`) — `subtotal`, `vatRate`, `vatAmount`, `invoiceDiscountAmount`, `totalAmount`, `paidAmount`, `dueDate`, `status`
- `Payment` (`payments`) — thanh toán gắn với `Invoice`
- `Expense` (`expenses`) — chi phí vận hành của NPP (`RENT`, `SALARY`, `MARKETING`, `LOGISTICS`, `UTILITY`, `OTHER`)

### Nhóm 6: Khuyến mãi & Thu hồi Khuyến mãi (12 models)
- `Promotion` (`promotions`) + 7 bảng chi tiết 4 loại (`PromotionPercentageDiscount`, `PromotionPercentageProduct`, `PromotionCombo`, `PromotionComboItem`, `PromotionBuyNGetM`, `PromotionBuyNGetMItem`, `PromotionInvoiceDiscount`)
- `PromotionClaim` (`promotion_claims`), `PromotionClaimItem` (`promotion_claim_items`), `PromotionClaimOrder` (`promotion_claim_orders`, unique `salesOrderId`), `PromotionClaimPoDeduction` (`promotion_claim_po_deductions`)

### Nhóm 7: Thông báo (1 model)
- `Notification` (`notifications`) — `type`, `title`, `body`, `receiverId`, `senderId`, `referenceId`, `refType`, `navigateTo`, `isRead`, `readAt`

---

## 3. Quy tắc viết Prisma Query trong NestJS

1. Luôn dùng `this.prisma` (`PrismaService`) qua Dependency Injection, không `new PrismaClient()`.
2. Luôn truyền `distributorId` vào điều kiện `where` nếu user không phải `ADMIN`.
3. Các nghiệp vụ ghi nhiều bảng (tạo đơn, duyệt/giữ chỗ FEFO, nhận hàng PO, chốt giao hàng + tính lại KM/COD, cân kho) **bắt buộc bọc trong `this.prisma.$transaction(async (tx) => { ... })`**.
4. Các trường `BigInt` (`id`, `distributorId`, ...) được `BigIntInterceptor` tự chuyển sang `string` khi trả HTTP response; khi tự log/emit WebSocket hoặc export Excel thì chuyển bằng `.toString()` / `Number(...)` rõ ràng.
