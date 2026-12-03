---
name: dms-npp-business-rules
description: >
  Tài liệu hóa các quy tắc nghiệp vụ chuẩn xác của hệ thống DMS-NPP TradeLedger.
  Kích hoạt khi người dùng cần hiểu luồng xử lý đơn bán hàng, giao hàng một phần & COD,
  PO duyệt 2 cấp, kho hàng FEFO, khuyến mãi & bù trừ, hay phân quyền đa NPP.
---

# DMS-NPP Business Rules (Cập nhật theo NestJS Backend)

## 1. Quy trình Đơn hàng bán (Sales Order Flow)

```
PENDING → SUBMITTED → ALLOCATED → SHIPPED → DELIVERED → INVOICED → PAID
   │          │           │           └─► DELIVERY_FAILED
   └──────────┴───────────┴──────────────► CANCELLED
```

| Trạng thái | Ý nghĩa |
|---|---|
| `PENDING` | Mới tạo (ERP hoặc Web Shop `R-...`) |
| `SUBMITTED` | Đã gửi chờ duyệt & phân bổ tồn kho |
| `ALLOCATED` | Đã phân bổ lô **FEFO** và **giữ chỗ (`quantityReserved`)**, sẵn sàng xếp chuyến xe |
| `SHIPPED` | Đã xếp lên chuyến xe Outbound xuất bến |
| `DELIVERED` | Đã giao hàng thành công (toàn bộ hoặc một phần), cập nhật `deliveredQuantity`/`failedQuantity`, trừ tồn kho thật |
| `DELIVERY_FAILED` | Giao thất bại hoàn toàn, hoàn giữ chỗ tồn kho |
| `INVOICED` / `PAID` | Đã xuất hóa đơn / Đã thu tiền hoàn tất |
| `CANCELLED` | Đã hủy (nếu hủy từ `ALLOCATED`, hoàn lại `quantityReserved`) |

**Quy tắc tồn kho bắt buộc khi bán hàng:**
- **Khi `ALLOCATED`:** Chỉ **tăng `stock_balances.quantity_reserved`** và tạo bản ghi `sales_order_item_allocations` theo lô **FEFO** (`expiryDate ASC, id ASC`, chỉ lấy lô `GOOD` chưa hết hạn). **CHƯA trừ `quantity_on_hand`**.
- **Khi `DELIVERED`:** Mới **trừ cả `quantity_on_hand` và `quantity_reserved`** theo số lượng thực giao, đồng thời ghi sổ cái bất biến `inventory_transactions` (`direction: OUT`, `referenceType: SALES_ORDER`).
- Mọi thay đổi trạng thái/số lượng đều phải ghi vào `order_status_history`.

---

## 2. Quy trình Giao hàng một phần, Hàng rớt, Tính lại KM & COD (`DeliveryTripService`)

Khi tài xế/kế toán xác nhận giao hàng tại điểm dừng trên chuyến xe `OUTBOUND`:
- Nếu khách **nhận đủ**: giao toàn bộ `deliveredQuantity = quantity`, `failedQuantity = 0`.
- Nếu khách **nhận một phần / rớt hàng**:
  1. Cập nhật `deliveredQuantity` và `failedQuantity` trên từng `SalesOrderItem`; phần hàng rớt được giải phóng giữ chỗ (`quantityReserved`) và giữ lại trên kho theo biên bản chốt chuyến.
  2. **Đánh giá lại khuyến mãi (`PromotionService`):** Tính lại ngưỡng điều kiện khuyến mãi trên **số lượng thực giao (`deliveredQuantity`)**. Nếu không còn đạt điều kiện khuyến mãi (`BUY_N_GET_M`, `COMBO`, `PERCENTAGE`, `INVOICE_DISCOUNT`), hệ thống loại bỏ chiết khấu/quà tặng không còn hợp lệ để tránh thất thoát khuyến mãi.
  3. **Tính lại COD & Hóa đơn:** Tổng giá trị đơn thực giao, `Invoice.totalAmount` và `codAmount` / `totalCodCollected` được tính lại khớp với hàng thực giao + khuyến mãi sau điều chỉnh.
  4. **Đồng bộ chứng từ RPT004 & RPT006:** Phiếu giao nhận (`RPT004`) và Bảng kê thu tiền (`RPT006`) phản ánh chính xác số lượng đặt – số lượng thực giao – hàng rớt – chiết khấu thực tế – tiền COD phải thu của từng đơn trên chuyến.

---

## 3. Quy trình Đơn mua hàng (PO duyệt 2 cấp) & Nhập kho D+3

```
DRAFT → PENDING_APPROVAL → WAITING_RECEIVE (+ Trip INBOUND D+3) → PARTIALLY_RECEIVED → COMPLETED
                └────────► REJECTED (bắt buộc kèm lý do từ chối)
```

- NPP lập PO (`DRAFT` hoặc gửi ngay `PENDING_APPROVAL`), có thể áp dụng cấn trừ tiền mặt & hàng tặng từ phiếu thu hồi khuyến mãi đã duyệt (`PromotionClaim`).
- Công ty chủ quản (`ADMIN`) duyệt (`WAITING_RECEIVE`) hoặc từ chối (`REJECTED` kèm lý do) và bắn thông báo real-time (`PO_SUBMITTED`, `PO_APPROVED`, `PO_REJECTED`).
- Khi hàng về kho (`POST /api/purchase/receiving/trips/:tripId/receive`): cập nhật `quantityReceived`, tìm/tạo `StockLot` (`GOOD`, NSX, HSD), tăng `quantityOnHand`, ghi `InventoryTransaction` (`IN`, `PURCHASE_ORDER`), cập nhật trạng thái PO & DeliveryTrip `INBOUND`.

---

## 4. Quy trình Kiểm kê (Inventory Count) & Sổ cái Kho

```
DRAFT → WAITING_APPROVAL → COMPLETED (hoặc REJECTED -> chỉnh sửa kiểm lại)
```
- `variance = actualQuantity - systemQuantity`.
- Khi `ADMIN` duyệt (`STOCKTAKE_APPROVED`): tự động sinh `InventoryAdjustment`, điều chỉnh `stock_balances.quantityOnHand` và ghi `InventoryTransaction` (`INVENTORY_COUNT`).
- Bất biến tồn kho: `quantityAvailable = Math.max(0, quantityOnHand - quantityReserved)`, và `inventory_transactions` là sổ cái bất biến không xóa/sửa ngược.

---

## 5. Khuyến mãi (4 loại) & Thu hồi Khuyến mãi (`PromotionClaim`)

- **4 loại khuyến mãi:** `PERCENTAGE`, `COMBO`, `BUY_N_GET_M`, `INVOICE_DISCOUNT` (`PromotionService.evaluateOrderPromotions`).
- **Thu hồi cuối tháng:** Đơn hàng đã `PAID` có khuyến mãi được gom vào `PromotionClaim` (mỗi `salesOrderId` chỉ được thu hồi 1 lần qua bảng `promotion_claim_orders`). Sau khi `ADMIN` duyệt (`APPROVED`), số dư tiền (`totalCashAmount - usedCashAmount`) và hàng tặng (`freeQuantity - usedQuantity`) được cấn trừ trực tiếp vào `PurchaseOrder` qua `PromotionClaimPoDeduction`.

---

## 6. Phân quyền & Multi-tenant Data Isolation

| Role / Account Type | Phạm vi dữ liệu & nghiệp vụ |
|---|---|
| `ADMIN` | Công ty chủ quản; `distributorId = null`; xem/lọc toàn hệ thống hoặc chọn NPP cụ thể; duyệt PO, duyệt hàng mẫu `[S]`, duyệt kiểm kê, ban hành KM & duyệt Claim |
| `ACCOUNTANT` | Kế toán NPP (`distributorId`); quản lý SO, PO, hóa đơn/công nợ AR, claim KM, báo cáo tài chính |
| `SALES` | Nhân viên bán hàng NPP (`distributorId`); lập SO, quản lý tuyến bán hàng (MCP) |
| `WAREHOUSE_KEEPER` | Thủ kho NPP (`distributorId`); xuất kho chuyến xe, nhập kho PO, thực hiện kiểm kê (`WarehouseDashboard`, `WarehouseStocktake*`, `WarehouseDelivery*`) |
| `DRIVER` | Tài xế giao hàng NPP (`distributorId`); xem chuyến xe được phân công, xác nhận giao hàng & COD |
| Web Shop (`CONSUMER` / `STORE`) | `CustomerAccount` đặt đơn `R-...` qua `/shop` (`STORE` hưởng giá sỉ 88%) |

**Data Isolation bắt buộc:** Mọi query nghiệp vụ của user không phải `ADMIN` đều phải filter theo `distributorId`.

---

## 7. Đăng nhập độc quyền (Single-Device Login)

- Mỗi tài khoản chỉ giữ 1 phiên Socket.IO hoạt động trong `EventsGateway.activeSockets`.
- Khi đăng nhập từ trình duyệt/thiết bị mới, `AuthService.login` gọi `EventsGateway.forceLogout(username, reason)`, emit `'FORCE_LOGOUT'` / `'forceLogout'` tới socket cũ và `disconnect(true)`; thiết bị cũ xóa token & chuyển về `/login`.
- Dùng cặp token JWT (`access_token` 15m + `refresh_token` 7d lưu hash bcrypt trong `User.refreshTokenHash`, xoay vòng khi refresh).
