# 05. Cơ sở dữ liệu Prisma & Mô hình Dữ liệu (MySQL)

Schema được định nghĩa tại [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma) với **49 models** và **20 enums** trên MySQL (`dms_npp`).

---

## 1. Danh sách 20 Enums trạng thái & phân loại

| Enum | Các giá trị | Dùng ở bảng |
|---|---|---|
| `WarehouseType` | `SALES`, `HOLDING`, `VANSALE`, `DELIVERY` | `warehouses` |
| `StockStatus` | `GOOD`, `DEFECTIVE`, `EXPIRED` | `stock_lots`, `inventory_adjustment_items` |
| `TxnDirection` | `IN`, `OUT` | `inventory_transactions` |
| `OrderType` | `IMMEDIATE`, `LATER` | `sales_orders` |
| `SalesOrderStatus` | `PENDING`, `SUBMITTED`, `ALLOCATED`, `SHIPPED`, `DELIVERED`, `DELIVERY_FAILED`, `INVOICED`, `PAID`, `CANCELLED` | `sales_orders`, `order_status_history` |
| `POStatus` | `DRAFT`, `PENDING_APPROVAL`, `WAITING_RECEIVE`, `PARTIALLY_RECEIVED`, `COMPLETED`, `REJECTED`, `CANCELLED` | `purchase_orders`, `purchase_order_status_history` |
| `TripType` | `INBOUND`, `OUTBOUND` | `delivery_trips` |
| `TripStatus` | `WAITING_CONFIRM`, `WAITING_SHIP`, `SHIPPING`, `COMPLETED`, `CLOSED`, `CANCELLED` | `delivery_trips` |
| `AdjustmentType` | `IMPORT`, `EXPORT`, `STATUS_CHANGE`, `SKU_CHANGE` | `inventory_adjustments` |
| `DocStatus` | `DRAFT`, `WAITING_APPROVAL`, `APPROVED`, `COMPLETED`, `REJECTED`, `CANCELLED` | `inventory_adjustments`, `stock_transfers`, `inventory_counts` |
| `PORStatus` | `DRAFT`, `WAITING_APPROVAL`, `WAITING_PRICE`, `CONFIRMED`, `SO_CREATED`, `COMPLETED`, `REJECTED` | `purchase_returns` |
| `TransferType` | `VANSALE_TRANSFER`, `INTERNAL_LOCATION`, `INTERNAL_WAREHOUSE`, `EXTERNAL_NPP` | `stock_transfers` |
| `CountType` | `MONTHLY`, `BY_SKU` | `inventory_counts` |
| `InventoryReferenceType` | `SALES_ORDER`, `PURCHASE_ORDER`, `STOCK_TRANSFER`, `INVENTORY_ADJUSTMENT`, `INVENTORY_COUNT`, `PURCHASE_RETURN`, `MANUAL` | `inventory_transactions` |
| `InvoiceStatus` | `UNPAID`, `PARTIALLY_PAID`, `PAID`, `OVERDUE` | `invoices` |
| `PaymentMethod` | `CASH`, `BANK_TRANSFER`, `CHECK` | `payments` |
| `CustomerAccountType` | `CONSUMER`, `STORE` | `customer_accounts` |
| `PromotionType` | `PERCENTAGE`, `COMBO`, `BUY_N_GET_M`, `INVOICE_DISCOUNT` | `promotions` |
| `NotificationType` | `STOCKTAKE_ASSIGNED`, `STOCKTAKE_SUBMITTED`, `STOCKTAKE_APPROVED`, `STOCKTAKE_REJECTED`, `STOCK_EXPORT_REQUESTED`, `STOCK_EXPORT_COMPLETED`, `PROMOTION_CIRCULAR`, `PROMOTION_CLAIM_SUBMITTED`, `PROMOTION_CLAIM_APPROVED`, `PROMOTION_CLAIM_REJECTED`, `PO_SUBMITTED`, `PO_APPROVED`, `PO_REJECTED` | `notifications` |
| `PromotionClaimStatus` | `PENDING_APPROVAL`, `APPROVED`, `PARTIALLY_APPLIED`, `SETTLED`, `REJECTED` | `promotion_claims` |

---

## 2. Nhóm các bảng theo phân hệ (49 Models)

### 2.1 Phân quyền, Multi-tenant & Danh mục (Master Data — 11 bảng)
- `Role` (`roles`), `Permission` (`permissions`, unique `[resource, action]`), `RolePermission` (`role_permissions`, unique `[roleId, permissionId]`).
- `Distributor` (`distributors`): đại lý cấp 1 / NPP (`code`, `channel`, `region`, `status`). Là khóa phân tách dữ liệu (`distributorId`) của hầu hết bảng nghiệp vụ.
- `User` (`users`): tài khoản nhân viên (`ADMIN` có `distributorId = null`; các role khác gắn `distributorId`), lưu `passwordHash` và `refreshTokenHash`.
- `ProductCategory` (`product_categories`): cây phân cấp tự tham chiếu `parentId`.
- `Product` (`products`): SKU, quy cách `conversionRate`, `unit`/`retailUnit`, `productType` (`COMMERCIAL`, `SAMPLE`, `REJECTED`), `basePrice`, `weightKg`, `stdSku`/`groupStdSku`, `imageUrl`/`retailImageUrl`.
- `ProductSampleAllocation` (`product_sample_allocations`): phân bổ hàng mẫu `[S]` theo `(productId, retailerId)` kèm `testedCount`, `likedCount`, `storePreorderQty`.
- `Supplier` (`suppliers`): nhà cung cấp.
- `Retailer` (`retailers`): điểm bán / đại lý con của NPP (`[distributorId, code]` unique), có tọa độ `latitude`/`longitude`, `creditLimit`, `paymentTermDays`.
- `CustomerAccount` (`customer_accounts`): tài khoản khách đặt qua Web Shop `/shop` (`CONSUMER` hoặc `STORE`, gắn `retailerId`).
- `Warehouse` (`warehouses`): kho hàng thuộc NPP (`[distributorId, code]` unique, `type`, `latitude`/`longitude`).

### 2.2 Tồn kho, Giao dịch & Kiểm kê (Inventory — 9 bảng)
- `StockLot` (`stock_lots`): lô hàng theo unique key `[productId, warehouseId, lotNumber]`, lưu `manufactureDate`, `expiryDate`, `status` (`GOOD`/`DEFECTIVE`/`EXPIRED`), `locationCode`/`locationName`.
- `StockBalance` (`stock_balances`): quan hệ 1-1 với `StockLot` (`lotId` là PK). Tách 2 cột:
  - `quantityOnHand`: tổng tồn vật lý thực tế trong kho.
  - `quantityReserved`: số lượng đang được giữ chỗ bởi các `SalesOrder` ở trạng thái `ALLOCATED` / `SHIPPED`.
  - **Tồn khả dụng (tính ở tầng Service):** `quantityAvailable = Math.max(0, quantityOnHand - quantityReserved)`.
- `InventoryTransaction` (`inventory_transactions`): sổ cái biến động kho bất biến (`direction: IN/OUT`, `quantity`, `unitPrice`, `referenceType` enum, `referenceId` trỏ đa hình tới chứng từ gốc).
- `InventoryAdjustment` (`inventory_adjustments`) & `InventoryAdjustmentItem` (`inventory_adjustment_items`).
- `InventoryCount` (`inventory_counts`) & `InventoryCountItem` (`inventory_count_items`): phiếu kiểm kê lưu `systemQuantity`, `actualQuantity`, `variance`, `reason`.
- `StockTransfer` (`stock_transfers`) & `StockTransferItem` (`stock_transfer_items`): điều phối nội bộ / liên kho / liên NPP.

### 2.3 Bán hàng, Giao nhận & Tuyến bán hàng (Sales & Logistics — 7 bảng)
- `SalesOrder` (`sales_orders`): đơn bán hàng (`orderCode`, `status`, `deliveryTripId`, `customerId`, `createdById`).
- `SalesOrderItem` (`sales_order_items`): unique `[salesOrderId, productId, isPromotion]`, lưu `quantity`, `deliveredQuantity`, `failedQuantity`, `unitPrice`, `discountAmount`, `appliedPromotionId`.
- `SalesOrderItemAllocation` (`sales_order_item_allocations`): chi tiết giữ chỗ FEFO từng lô cho mỗi dòng đơn hàng (`salesOrderItemId` + `lotId` + `quantity`).
- `OrderStatusHistory` (`order_status_history`): nhật ký mọi thay đổi trạng thái/số lượng đơn bán hàng.
- `DeliveryTrip` (`delivery_trips`): chuyến xe `INBOUND` (NCC → NPP) hoặc `OUTBOUND` (NPP → Đại lý), lưu tải trọng `maxWeightKg`/`currentWeightKg`, tài xế `driverId`, `licensePlate`, thời gian đi/hoàn tất/đóng chuyến và đối soát COD (`totalCodCollected`, `codHandedOver`).
- `SalesRoute` (`sales_routes`) & `SalesRouteStop` (`sales_route_stops`): tuyến viếng thăm của NVBH theo thứ trong tuần (`weekday` 1..7, `visitOrder`).

### 2.4 Mua hàng & Trả hàng NCC (Purchase — 4 bảng)
- `PurchaseOrder` (`purchase_orders`): đơn nhập hàng NPP, liên kết `supplierId`, `warehouseId`, `deliveryTripId`, `salesOrderId` (optional 1-1), lưu `promoCashDeducted` và `promoGoodsDeducted`.
- `PurchaseOrderItem` (`purchase_order_items`): unique `[purchaseOrderId, productId]`, lưu `quantity`, `quantityReceived`, `unitPrice`, `promoCompensatedQty`.
- `PurchaseOrderStatusHistory` (`purchase_order_status_history`): lịch sử chuyển trạng thái PO.
- `PurchaseReturn` (`purchase_returns`) & `PurchaseReturnItem` (`purchase_return_items`): schema cho trả hàng NCC (`PORStatus`).

### 2.5 Tài chính, Hóa đơn & Chi phí (Finance — 3 bảng)
- `Invoice` (`invoices`): hóa đơn 1-1 với `SalesOrder` (`salesOrderId` unique), lưu `subtotal`, `vatRate`, `vatAmount`, `invoiceDiscountAmount`, `totalAmount`, `paidAmount`, `dueDate`, `status`.
- `Payment` (`payments`): các lần thanh toán (`amount`, `paymentMethod`, `paymentDate`) gắn với `Invoice`.
- `Expense` (`expenses`): chi phí vận hành của NPP (`RENT`, `SALARY`, `MARKETING`, `LOGISTICS`, `UTILITY`, `OTHER`) phục vụ báo cáo Dòng tiền & Hiệu suất.

### 2.6 Khuyến mãi & Thu hồi Khuyến mãi (Promotions — 12 bảng)
- **Bảng cha:** `Promotion` (`promotions`, `promotionType`, `scope`, `circularCode`, `circularSentAt`).
- **4 nhóm bảng con 1-1:**
  - `PromotionPercentageDiscount` + `PromotionPercentageProduct`
  - `PromotionCombo` + `PromotionComboItem`
  - `PromotionBuyNGetM` + `PromotionBuyNGetMItem`
  - `PromotionInvoiceDiscount`
- **Nhóm Thu hồi & Bù trừ (`PromotionClaim`):**
  - `PromotionClaim` (`promotion_claims`): phiếu thu hồi theo tháng (`claimMonth`, `totalCashAmount`, `usedCashAmount`, `isWindowOverride`, `status`).
  - `PromotionClaimItem` (`promotion_claim_items`): số lượng hàng tặng thu hồi & đã dùng (`freeQuantity`, `usedQuantity`).
  - `PromotionClaimOrder` (`promotion_claim_orders`): khóa 1-1 `salesOrderId` (unique) đảm bảo mỗi đơn `PAID` chỉ được thu hồi 1 lần.
  - `PromotionClaimPoDeduction` (`promotion_claim_po_deductions`): lịch sử cấn trừ tiền & hàng KM từ `PromotionClaim` vào `PurchaseOrder`.

### 2.7 Thông báo (Notification — 1 bảng)
- `Notification` (`notifications`): lưu `type` (`NotificationType`), `title`, `body`, `receiverId`, `senderId`, `referenceId`, `refType`, `navigateTo`, `isRead`, `readAt`.

---

## 3. Sơ đồ quan hệ cốt lõi

```mermaid
erDiagram
    Distributor ||--o{ Warehouse : owns
    Distributor ||--o{ User : employs
    Distributor ||--o{ Retailer : serves
    Distributor ||--o{ SalesOrder : manages
    Distributor ||--o{ PurchaseOrder : places
    Distributor ||--o{ PromotionClaim : submits

    Warehouse ||--o{ StockLot : stores
    Product ||--o{ StockLot : tracked_in
    StockLot ||--|| StockBalance : has_balance
    StockLot ||--o{ InventoryTransaction : logs

    SalesOrder ||--|{ SalesOrderItem : contains
    SalesOrderItem ||--o{ SalesOrderItemAllocation : reserves_FEFO
    StockLot ||--o{ SalesOrderItemAllocation : allocated_to
    SalesOrder ||--o| Invoice : bills
    Invoice ||--o{ Payment : collects
    DeliveryTrip ||--o{ SalesOrder : delivers_OUTBOUND

    PurchaseOrder ||--|{ PurchaseOrderItem : orders
    DeliveryTrip ||--o{ PurchaseOrder : delivers_INBOUND
    PromotionClaim ||--o{ PromotionClaimPoDeduction : offsets
    PurchaseOrder ||--o{ PromotionClaimPoDeduction : deducted_by
```
