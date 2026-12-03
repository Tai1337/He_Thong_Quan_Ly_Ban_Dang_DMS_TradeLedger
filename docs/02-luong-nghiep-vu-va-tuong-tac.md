# 02. Luồng Hoạt Động Nghiệp Vụ & Tương Tác Hệ Thống

Tài liệu này mô tả chi tiết 8 luồng hoạt động chính của hệ thống DMS-NPP từ giao diện người dùng (React) → API (`services/api.js`) → NestJS Controller/Service/Repository → Database (Prisma/MySQL) → Socket.IO / Notification.

---

## Luồng 1: Xác thực, Single-Device Login & Phân quyền Đa NPP

### 1.1 Đăng nhập độc quyền (Single-Device Session) & JWT
1. **Frontend (`Login.jsx`)** gọi `login(username, password)` (`POST /api/auth/login` hoặc `/api/login`).
2. **`AuthController.login`** gọi **`AuthService.login(identifier, pass)`**:
   - Tìm `User` theo `username` hoặc `email` (kèm `distributor`, `role.rolePermissions.permission`).
   - Kiểm tra `user.status` và so khớp `bcrypt.compare(pass, user.passwordHash)`.
   - Gọi **`EventsGateway.forceLogout(user.username, reason)`**: nếu `activeSockets` đang giữ `socketId` cũ của `username`, server emit `'forceLogout'` và `'FORCE_LOGOUT'` tới socket cũ rồi `disconnect(true)`.
   - Sinh cặp token qua `generateTokens`: **Access Token** (15 phút, chứa `sub, username, roleId, distributorId`) và **Refresh Token** (7 ngày, chứa `sub, username`).
   - Hash `refreshToken` bằng `bcrypt.hash(..., 10)` và lưu vào `User.refreshTokenHash`.
   - Controller set `httpOnly` cookies (`access_token`, `refresh_token`) và trả JSON `{ user, accessToken, refreshToken, expiresIn: 900 }`.
3. **Frontend (`App.jsx`)**:
   - `handleLogin(userData)` lưu `current_user` và `access_token` vào `localStorage`.
   - `RealtimeSocketBridge` mở kết nối Socket.IO tới `VITE_SOCKET_URL || 'http://localhost:3001'`, gửi sự kiện `'register'` với `{ username, userId }`.
   - Khi thiết bị khác đăng nhập cùng tài khoản, thiết bị cũ nhận `'FORCE_LOGOUT'` → gọi `handleLogout()` xóa `localStorage` và đẩy về `/login`.
   - Khi vừa đăng nhập: nếu `user.roleCode === 'WAREHOUSE_KEEPER'` điều hướng về `/warehouse`, các role khác về `/`.

```mermaid
sequenceDiagram
    participant U1 as Trình duyệt cũ (User A)
    participant FE as Frontend (App.jsx)
    participant Auth as AuthController / AuthService
    participant WS as EventsGateway (Socket.IO)
    participant DB as MySQL (User)

    FE->>Auth: POST /api/auth/login {username, password}
    Auth->>DB: findFirst user + verify bcrypt
    Auth->>WS: forceLogout(user.username)
    WS-->>U1: emit('FORCE_LOGOUT') + disconnect(true)
    U1->>U1: Xóa localStorage -> /login
    Auth->>DB: Lưu bcrypt(refreshToken) vào refreshTokenHash
    Auth-->>FE: Cookies (access_token, refresh_token) + user + permissions
    FE->>WS: emit('register', {username, userId})
```

### 1.2 Token Rotation & Multi-tenant Data Isolation
- **Refresh Token Rotation (`POST /api/auth/refresh`):** `AuthService.refreshTokens` xác thực JWT, so sánh với `User.refreshTokenHash`. Nếu không khớp (dấu hiệu bị đánh cắp/tái sử dụng), xóa ngay `refreshTokenHash = null` và từ chối; nếu khớp, cấp cặp Access/Refresh mới và ghi đè hash mới.
- **Data Isolation theo `distributorId`:**
  - `ADMIN` có `distributorId = null`, có thể chọn `"ALL"` hoặc bất kỳ NPP nào qua dropdown trên `DmsTopNav` (`setAdminSelectedDistributorId`, lưu ở `localStorage['admin_active_distributor_id']`, bắn `CustomEvent('dms:distributor-changed')` để `Layout.jsx` remount toàn trang).
  - User thuộc NPP (`ACCOUNTANT`, `SALES`, `WAREHOUSE_KEEPER`, `DRIVER`) luôn bị ràng buộc theo `distributorId` của mình ở cả UI (`activeDistributor.js`) và Backend (`DistributorService`, các repository).

---

## Luồng 2: Quy trình Đơn Bán Hàng (Sales Order) & Web Shop Portal

### 2.1 Vòng đời trạng thái Sales Order (`SalesOrderStatus`)

```
PENDING ──► SUBMITTED ──► ALLOCATED ──► SHIPPED ──► DELIVERED ──► PAID
   │            │             │             │           │
   └────────────┴─────────────┴─────────────┘           └──► (Hoá đơn INVOICED / PAID)
                              │
                              ▼
                          CANCELLED (từ PENDING hoặc ALLOCATED; hoàn quantityReserved)
```
*(Trạng thái `DELIVERY_FAILED` xảy ra khi giao thất bại ở bước xác nhận chuyến xe — xem Luồng 4).*

### 2.2 Tương tác chi tiết từng bước (Backend `SalesOrderService` + Frontend `SalesOrderList` / `SalesOrderDetail`)
1. **Lập đơn (`PENDING`) – `createNewSalesOrder`:**
   - Từ ERP (`CreateSalesOrderModal.jsx`): có thể gọi `POST /api/promotions/evaluate` để tính chiết khấu & quà tặng live trước khi tạo đơn (`POST /api/sales-orders`).
   - Từ Web Shop (`ShopHome.jsx` → `CheckoutModal.jsx` → `POST /api/shop/orders`): `ShopPortalService.placeShopOrder` tự khởi tạo `PromotionService`, gọi `evaluateOrderPromotions` để phân bổ `discountAmount` vào từng dòng và thêm các dòng quà tặng `isPromotion: true, unitPrice: 0`, sinh mã `R-YYYYMMDD-XXXXX`, phát sự kiện Socket `'order:created'`.
   - Mỗi lần tạo/chuyển trạng thái đều ghi vào bảng `order_status_history`.
2. **Gửi đơn (`PENDING` → `SUBMITTED`) – `submitOrder`:** `PATCH /api/sales-orders/:id/submit`.
3. **Duyệt & Giữ chỗ tồn kho FEFO (`PENDING`/`SUBMITTED` → `ALLOCATED`) – `confirmOrder` / `bulkConfirmOrders`:**
   - Chạy trong `prisma.$transaction`.
   - Với từng `SalesOrderItem`, truy vấn `stock_lots` có `status = 'GOOD'` và `expiryDate` chưa hết hạn, sắp xếp **FEFO** (`expiryDate ASC, id ASC`).
   - Tính khả dụng từng lô: `available = quantityOnHand - quantityReserved`. Nếu tổng khả dụng < `requiredQty` → rollback và báo lỗi thiếu tồn (UI hiển thị nút kiểm tra thiếu tồn `Rpt005Modal`).
   - Tạo bản ghi `sales_order_item_allocations` và **tăng `stock_balances.quantity_reserved`** (chưa trừ `quantity_on_hand`).
4. **Sửa/Thêm/Xóa dòng hàng khi chưa gán chuyến xe:**
   - `updateOrderItemQuantity`, `addOrderItem`, `removeOrderItem`: chỉ cho phép khi `deliveryTripId == null` và trạng thái nằm trong `PENDING | SUBMITTED | ALLOCATED`. Nếu đang `ALLOCATED`, hàm `reallocateLotsForOrder` tự động giải phóng `quantityReserved` cũ và phân bổ lại FEFO mới.
5. **Hủy đơn (`PENDING`/`ALLOCATED` → `CANCELLED`) – `cancelOrder`:**
   - Bắt buộc có `reason`. Nếu đang `ALLOCATED`, trừ lại `quantityReserved` trên các lô và xóa `sales_order_item_allocations`.
6. **Gán chuyến xe & Xuất giao (`ALLOCATED` → `SHIPPED`) – `assignDeliveryTrip` hoặc qua `DeliveryTripService.updateTripStatus('SHIPPING')`.**
7. **Xác nhận giao hàng (`SHIPPED` → `DELIVERED`) – `confirmDelivery` hoặc `DeliveryTripService.confirmStopDelivery`:**
   - Nếu giao thành công: trừ cả `stock_balances.quantity_on_hand` và `stock_balances.quantity_reserved` theo đúng các dòng `allocations`, đồng thời ghi sổ cái `inventory_transactions` (`direction: 'OUT'`, `referenceType: 'SALES_ORDER'`).
   - Nếu giao thất bại qua `SalesOrderService.confirmDelivery(..., isSuccess=false)`: hoàn trạng thái về `ALLOCATED`, bỏ `deliveryTripId`.
8. **Đóng đơn (`DELIVERED` → `PAID`) – `closeOrder`.**

---

## Luồng 3: Quy trình Đơn Mua Hàng (PO) & Nhập Kho Chuyến Xe (D+3 Inbound)

### 3.1 Vòng đời PO (`POStatus`) & Chuyến xe Inbound

```
DRAFT ──► PENDING_APPROVAL ──► WAITING_RECEIVE ──► PARTIALLY_RECEIVED ──► COMPLETED
  │              │                    │                    │
  │              ▼                    ▼                    ▼ (Đóng phần còn lại: closePartial)
  │          REJECTED ──(sửa & gửi lại)──► PENDING_APPROVAL
  └──────────────┴────────────────────┴──► CANCELLED (chỉ khi quantityReceived == 0; hoàn trả Claim KM)
```

### 3.2 Chi tiết tương tác
1. **Lập PO (`PurchaseOrderFormPage.jsx` / `usePurchaseOrderForm.js` / `CreatePurchaseOrderModal.jsx`):**
   - Khi chọn kho nhận, frontend gọi `GET /api/purchase-orders/replenishment-suggestions` (`findReplenishmentStockByWarehouse`) để xem tồn thực tế, giữ chỗ, khả dụng của mọi SKU và thêm nhanh hàng sắp hết.
   - Đồng thời gọi `GET /api/promotions/claims/available-balance` để hiển thị số dư tiền/hàng khuyến mãi có thể được cấn trừ khi Admin duyệt PO.
   - `PurchaseOrderService.createPurchaseOrder`: gộp các dòng trùng `productId` (`mergeAndValidateItems`), mặc định `expectedDate = D+3`, tạo PO ở `DRAFT` hoặc gửi duyệt luôn (`PENDING_APPROVAL` → gửi `NotificationType.PO_SUBMITTED` tới `ADMIN`).
2. **Sửa / Gửi duyệt:** PO ở `DRAFT` hoặc `REJECTED` có thể sửa (`updatePurchaseOrder`) hoặc gửi duyệt (`sendPurchaseOrderToSupplier` → `PENDING_APPROVAL`).
3. **Admin Phê duyệt (`approvePurchaseOrder`, `@Roles('ADMIN')`):**
   - Trong `$transaction`:
     - Chuyển `PO` → `WAITING_RECEIVE`.
     - Gọi **`applyPromotionRecoveryToPoTx`**: tìm các `PromotionClaim` của NPP có trạng thái `APPROVED` / `PARTIALLY_APPLIED` theo thứ tự FIFO:
       1. Bù trừ hàng tặng (`promoCompensatedQty` trên `PurchaseOrderItem`).
       2. Bù trừ tiền mặt (`promoCashDeducted` trên `PurchaseOrder`).
       3. Tạo `PromotionClaimPoDeduction`, cập nhật `usedQuantity`/`usedCashAmount` và chuyển Claim sang `SETTLED` hoặc `PARTIALLY_APPLIED`.
     - Gọi **`ensureInboundDeliveryTripTx`**: tự động tạo `DeliveryTrip` loại `INBOUND` (`TRIP-IN-YYYYMMDD-XXXX`, `status: 'SHIPPING'`, `expectedDeliveryDate = expectedDate || D+3`).
   - Gửi thông báo `PO_APPROVED` tới `ACCOUNTANT` & `WAREHOUSE_KEEPER` của NPP.
4. **Admin Từ chối (`rejectPurchaseOrder`) / NPP Hủy (`cancelPurchaseOrder`):**
   - Từ chối: yêu cầu `reason`, chuyển `REJECTED`, gửi `PO_REJECTED` tới `ACCOUNTANT`.
   - Hủy: chỉ cho hủy khi chưa nhận hàng nào (`quantityReceived === 0`). Gọi `revertPromotionRecoveryFromPoTx` hoàn trả số dư Claim, hủy `DeliveryTrip` liên kết nếu không còn PO nào khác trên chuyến.
5. **Nhập kho thực tế (`PurchaseReceivingList.jsx` + `ReceiveTripModal.jsx` hoặc `ReceiveGoodsModal.jsx`):**
   - Có 2 cửa gọi: `POST /api/purchase-orders/:id/receive` (theo PO) hoặc `POST /api/purchase/receiving/trips/:tripId/receive` (theo chuyến xe Inbound). Cả hai dùng chung `purchase-receiving.helper.ts`:
     - Kiểm tra ngày hết hạn > ngày sản xuất, số lô không rỗng.
     - Upsert `stock_lots` theo `(productId, warehouseId, lotNumber)` với `status = 'GOOD'`.
     - Cộng `stock_balances.quantity_on_hand`.
     - Tạo `inventory_transactions` (`direction: 'IN'`, `referenceType: 'PURCHASE_ORDER'`).
     - Cộng dồn `purchase_order_items.quantity_received`.
     - Cập nhật PO → `COMPLETED` (nếu nhận đủ tất cả item) hoặc `PARTIALLY_RECEIVED`; cập nhật `DeliveryTrip` → `COMPLETED` nếu toàn bộ PO trên chuyến đã `COMPLETED`.
6. **Xử lý chênh lệch & Đóng phần nhận dở:** `getPurchaseOrderDiscrepancies` lọc PO có `quantity !== quantityReceived`; `closePartialPurchaseOrder` chốt PO đang `PARTIALLY_RECEIVED` sang `COMPLETED` kèm `closeReason`.

---

## Luồng 4: Vận Chuyển & Giao Nhận Outbound (`DeliveryTrip`)

### 4.1 Vòng đời Chuyến xe (`TripStatus`)

```
WAITING_CONFIRM ──► WAITING_SHIP ──► SHIPPING ──► COMPLETED ──► CLOSED
       │                 │
       └─────────────────┴──► CANCELLED (trả các SO về ALLOCATED, bỏ deliveryTripId)
```

### 4.2 Chi tiết tương tác (`DeliveryTripList.jsx`, `DeliveryTripDetail.jsx`, `DeliveryTripService`)
1. **Kiểm tra đội xe & Tạo chuyến:**
   - `GET /api/delivery/drivers/availability` (`getDriverAvailability`): phân loại tài xế (`AVAILABLE`, `WAITING_SHIP`, `SHIPPING`) và gợi ý biển số xe mặc định từ chuyến gần nhất.
   - `POST /api/delivery`: tạo `DeliveryTrip` (`OUTBOUND`, `WAITING_CONFIRM`, mặc định `maxWeightKg = 1500`, `expectedDeliveryDate = D+1`).
2. **Điều phối đơn hàng (`dispatchOrdersToTrip` / `removeOrderFromTrip`):**
   - `GET /api/delivery/dispatchable-orders`: lấy các đơn `ALLOCATED` chưa gắn chuyến.
   - Khi gán vào chuyến: kiểm tra cùng kho, chưa gắn chuyến khác, và tổng trọng lượng không vượt quá **`110%` `maxWeightKg`**. Gán `salesOrder.deliveryTripId` và cập nhật `currentWeightKg`.
3. **Chuyển trạng thái xuất kho & giao hàng (`updateTripStatus`):**
   - `WAITING_CONFIRM` → `WAITING_SHIP`: yêu cầu chuyến có ít nhất 1 đơn; gửi thông báo `STOCK_EXPORT_REQUESTED` cho `WAREHOUSE_KEEPER`.
   - `WAITING_SHIP` → `SHIPPING`: ghi `departureTime`, tự động chuyển tất cả đơn `ALLOCATED` trên chuyến sang `SHIPPED` + ghi `OrderStatusHistory`; gửi `STOCK_EXPORT_COMPLETED` cho `ADMIN`.
4. **Bảng kê & Bản đồ lộ trình (`DeliveryMap.jsx`):**
   - `GET /api/delivery/:id/manifest`: tổng hợp danh sách điểm dừng theo đại lý (`retailerStops`) và tổng hợp hàng bốc xếp theo lô (`cargoByLot`).
   - `GET /api/delivery/:id/map`: trả tọa độ kho xuất phát & từng đại lý; Frontend dùng **Leaflet + OSRM** vẽ tuyến đường lái xe thực tế.
5. **Xác nhận giao từng điểm dừng (`ConfirmDeliveryModal.jsx` → `confirmStopDelivery`):**
   - Hỗ trợ 3 kết quả cho mỗi đơn `SHIPPED`:
     - `DELIVERED_FULL`: `deliveredQuantity = quantity`, trừ `quantityOnHand` & `quantityReserved` qua `deductStockAndRecordTxn`, ghi `inventory_transactions` (`OUT`), chuyển đơn sang `DELIVERED`.
     - `DELIVERED_PARTIAL`: cập nhật `deliveredQuantity` thực giao & `failedQuantity` hoàn về, trừ `quantityOnHand` theo số thực giao và giải phóng phần `quantityReserved` không giao được về lại tồn khả dụng, chuyển đơn sang `DELIVERED`.
     - `DELIVERY_FAILED`: `deliveredQuantity = 0`, giải phóng toàn bộ `quantityReserved` (không tạo giao dịch xuất kho), chuyển đơn sang `DELIVERY_FAILED`.
   - Khi không còn đơn nào ở trạng thái `SHIPPED` trên chuyến → tự động chuyển chuyến xe sang `COMPLETED`.
6. **Tổng hợp hàng hoàn & Đóng chuyến quyết toán COD (`TripClosingModal.jsx` → `getTripReturnSummary` & `closeDeliveryTrip`):**
   - Tính tổng tiền hàng rớt (`droppedValue`) và tiền COD phải thu (`calculatedCod`).
   - Khi đóng chuyến (`COMPLETED` → `CLOSED`), lưu `totalCodCollected`, `codHandedOver`, `closedTime`, `closedById`, `closeNotes`.

---

## Luồng 5: Quản lý Kho & Kiểm kê (Inventory & Stocktake)

1. **Báo cáo Tồn kho theo Lô (`RPT083`):**
   - `InventoryRepository.getInventoryLotsRpt083` truy vấn `stock_lots` + `stock_balances`, quy đổi tổng số lượng thành `qtyBig` (chẵn theo `conversionRate`) và `qtySmall` (lẻ), tính giá trị tồn kho.
   - Xuất Excel qua `generateExcelBuffer(data, rpt083Config, { exportDate })` dùng file mẫu `template_rpt083.xlsx`.
2. **Nhật ký Giao dịch Kho (`InventoryTransactions`):**
   - Đọc `inventory_transactions`, batch-query các bảng `sales_orders`, `purchase_orders`, `inventory_counts`, `inventory_adjustments` để hiển thị `referenceCode` (mã chứng từ gốc), tính tổng `IN`/`OUT`, xuất ExcelJS.
3. **Quy trình Kiểm kê Kho (`InventoryCount`: `DRAFT` → `WAITING_APPROVAL` → `COMPLETED` / `REJECTED` / `CANCELLED`):**
   - `ADMIN` tạo phiếu kiểm kê (`POST /api/inventory/counts`, `MONTHLY` toàn kho hoặc `BY_SKU` theo danh sách sản phẩm) → hệ thống chụp tồn `systemQuantity` từ `stock_balances.quantityOnHand` của từng lô và gửi `STOCKTAKE_ASSIGNED` cho `WAREHOUSE_KEEPER`.
   - `WAREHOUSE_KEEPER` nhập `actualQuantity` và `reason` (nếu có chênh lệch) qua `PUT /api/inventory/counts/:id/items`, rồi gửi duyệt (`PATCH .../submit` → `WAITING_APPROVAL`, gửi `STOCKTAKE_SUBMITTED` cho `ADMIN`).
   - `ADMIN` duyệt (`PATCH .../approve`) → `InventoryCountRepository.approveAndReconcileCount` chạy trong `$transaction`:
     - Nếu có dòng `variance != 0`: tạo bản ghi `inventory_adjustments` (`COMPLETED`) + tạo `inventory_transactions` (`IN` nếu thừa, `OUT` nếu thiếu, `referenceType: 'INVENTORY_COUNT'`).
     - Cập nhật `stock_balances.quantity_on_hand = actualQuantity` cho mọi lô trong phiếu.
     - Chuyển phiếu sang `COMPLETED`, gửi `STOCKTAKE_APPROVED` tới `WAREHOUSE_KEEPER`.
   - Nếu `ADMIN` từ chối (`PATCH .../reject`): bắt buộc lý do, trả về `REJECTED` để Thủ kho đếm lại và gửi `STOCKTAKE_REJECTED`.

---

## Luồng 6: Khuyến Mãi 4 Chiến Lược, Công Văn & Thu Hồi Bù Trừ PO

### 6.1 Động cơ Khuyến mãi (`PromotionService.evaluateOrderPromotions`)
- Hỗ trợ 4 loại (`PromotionType`):
  1. `PERCENTAGE`: giảm `%` trên đơn giá các sản phẩm thuộc danh sách (có `minQuantity` và `maxQuantityPerOrder`).
  2. `COMBO`: mua đủ bộ sản phẩm theo tỉ lệ cố định với giá trọn gói `comboPrice` (giảm giá được phân bổ theo tỉ trọng giá gốc từng item trong combo).
  3. `BUY_N_GET_M`: mua `N` sản phẩm A tặng `M` sản phẩm B; hệ thống **kiểm tra tồn kho thực tế của quà tặng (`giftStockMap`)** để không tặng vượt tồn khả dụng.
  4. `INVOICE_DISCOUNT`: giảm `%` hoặc số tiền cố định trên tổng hóa đơn sau khi đã trừ giảm giá dòng hàng (`subtotalAfterItemDiscounts >= minOrderAmount`). Hệ thống chọn **1 bậc tốt nhất** và sinh gợi ý mua thêm (`upsellHints`) cho bậc cao hơn hoặc combo/tặng phẩm chưa đạt ngưỡng.
- Tự động hết hạn (`checkAndExpirePromotions`): trước khi đọc/tính KM, vô hiệu hóa các CTKM quá `endDate` hoặc CTKM `BUY_N_GET_M` cấp NPP mà quà tặng đã hết tồn kho.
- Sinh công văn & Tự động tạo (`sendCircular` gửi `PROMOTION_CIRCULAR` cho `ACCOUNTANT` & `SALES`; `autoGeneratePromotion` hỗ trợ 4 preset `BULK_QUANTITY`, `CLEARANCE_STOCK`, `INVOICE_TOTAL`, `BUY_N_GET_M`).

### 6.2 Thu hồi Khuyến mãi của NPP (`PromotionClaimService`)
- NPP ứng trước tiền chiết khấu và hàng tặng cho điểm bán trên các đơn bán hàng.
- Trong **khung thời gian ngày 01–10 tháng kế tiếp** (hoặc có `allowOverride`), Kế toán NPP xem trước (`GET /api/promotions/claims/preview?claimMonth=YYYY-MM`) các đơn `PAID` trong tháng chưa từng lập claim và chưa bị hủy:
  - Tạo phiếu (`POST /api/promotions/claims` → `PENDING_APPROVAL`), khóa các đơn đó vào `promotion_claim_orders` để chống thu hồi trùng, gửi `PROMOTION_CLAIM_SUBMITTED` cho `ADMIN`.
  - `ADMIN` duyệt (`APPROVED` → gửi `PROMOTION_CLAIM_APPROVED`) hoặc từ chối (`REJECTED` → giải phóng `promotion_claim_orders` để NPP làm lại).
  - Khi bất kỳ `PurchaseOrder` nào của NPP được `ADMIN` duyệt ở Luồng 3, số dư tiền mặt và hàng tặng trong các Claim `APPROVED` / `PARTIALLY_APPLIED` tự động được cấn trừ FIFO vào PO đó!

---

## Luồng 7: Hàng Mẫu `[S]`, Tuyến Bán Hàng, Công Nợ & Báo Cáo Tài Chính

1. **Hàng mẫu `[S]` (`CatalogModule`):**
   - Admin tạo sản phẩm `SAMPLE` (tự động gắn tiền tố `S-` và `[S] `) → phân bổ cho các đại lý dùng thử (`allocateSamples` → `product_sample_allocations`) → cập nhật phản hồi `testedCount`, `likedCount`, `storePreorderQty` (`updateSampleFeedback`) → đạt ngưỡng (`popularity >= 70%` hoặc `preorder > 0` hoặc `conversion >= 50%`) thì Admin duyệt thương mại hóa (`approveSampleToCommercial` → `COMMERCIAL`) hoặc từ chối (`REJECTED`).
2. **Tuyến bán hàng tuần (`SalesRouteModule` & `JobCardCalendar.jsx`):**
   - Quản lý lịch viếng thăm đại lý theo thứ (`weekday` 1..7) và thứ tự (`visitOrder`) của từng NVBH (`SalesRoute` + `SalesRouteStop`).
3. **Hóa đơn & Thu tiền (`InvoiceModule`):**
   - Truy vấn danh sách hóa đơn (`UNPAID`, `PARTIALLY_PAID`, `PAID`, tính động `OVERDUE` khi `dueDate < now`), ghi nhận thanh toán (`POST /api/invoices/:id/payments` tạo `Payment` và cập nhật `Invoice.paidAmount` / `status` trong `$transaction`), xuất Sổ Công Nợ Excel.
4. **Hệ thống Báo cáo (`ReportModule`):**
   - **RPT005:** Cảnh báo đơn hàng thiếu tồn kho khả dụng.
   - **RPT057:** Tổng hợp doanh số & sản lượng theo 3 chiều (`product`, `retailer`, `vnbh`).
   - **RPT006:** Bảng kê chọn hàng xuất theo chuyến xe / tài xế.
   - **RPT061:** Báo cáo chi tiết từng dòng hàng (`Line Item`) kèm số lô phân bổ.
   - **P&L (`profit-and-loss`):** Tính giá vốn (COGS) theo **3 tầng ưu tiên**: (1) Giá nhập lô thực tế từ `InventoryTransaction` PO → (2) Giá nhập bình quân gia quyền theo SKU → (3) Ước tính `80%` giá bán; tách COGS bán hàng vs COGS hàng khuyến mãi, phân tích theo kênh (GT/MT/Horeca/Online) và tháng/quý.
   - **RPT084 AR Aging (`ar-aging`):** Phân nhóm tuổi nợ (`CURRENT`, `1-15`, `16-30`, `>30` ngày quá hạn) và top đại lý nợ cao.
   - **Cash Flow & Operating Expenses (`cash-flow`, `expenses`):** Dòng tiền vào (`Payment`), dòng tiền ra (`PO` đã trừ bù trừ KM + `Expense` chi phí vận hành theo `RENT/SALARY/MARKETING/LOGISTICS/UTILITY/OTHER`), lũy kế 12 tháng.
   - **Purchase & Promo Settlement (`purchase-promo`):** Theo dõi tổng giá trị PO, tiền/hàng KM được bù trừ và thực trả NCC.
   - **Multi-NPP Performance (`distributor-performance`):** Bảng xếp hạng hiệu suất (doanh thu thuần, COGS, chi phí, lợi nhuận ròng, công nợ, PO) giữa toàn bộ các NPP.
   - **Operations Gantt (`operations-gantt`):** Hợp nhất lịch PO Inbound, Delivery Outbound, SO chưa điều phối và Kiểm kê kho (tự sinh lịch kiểm kê đầu tháng cho kho `SALES` nếu chưa có phiếu `MONTHLY`).

---

## Luồng 8: Hệ thống Thông báo Real-time (`NotificationModule`)

```
[Business Service] (Purchase, InventoryCount, Promotion, PromotionClaim, Delivery)
        │
        ▼  notificationService.notifyRoleUsers(distributorId, roleCodes, payload)
[NotificationService.createAndEmit]
   1. Lưu bản ghi vào bảng `notifications` (MySQL)
   2. Gọi EventsGateway.emitToUser(receiverId, 'notification', serialized)
        │
        ▼  Socket.IO ('notification')
[Frontend: RealtimeSocketBridge (App.jsx)]
   1. Gọi notify.info(...) của NotificationProvider (hiện Toast góc màn hình)
   2. Bắn window.dispatchEvent(new CustomEvent('dms:notification', { detail }))
        │
        ▼
[DmsTopNav.jsx / WarehouseNotifications.jsx]
   Cập nhật danh sách thông báo & tăng badge số lượng chưa đọc tức thì
```
