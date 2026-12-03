# 04. Đặc tả Chi tiết Tầng Hàm Frontend (React SPA)

Frontend nằm trong `frontend/src/`, xây dựng bằng **React 19 + Vite 8 + JavaScript (JSX) + Vanilla CSS**.

---

## 1. Khởi động, Routing & Real-time Bridge (`App.jsx`)

- **Quản lý phiên (`App`):**
  - Đọc `localStorage.getItem('current_user')` khi khởi tạo state `user`.
  - `handleLogin(userData)`: lưu state `user` và `localStorage['current_user']` (token được lưu ở `localStorage['access_token']` tại `Login.jsx`).
  - `handleLogout()`: xóa `user`, `current_user`, `access_token`.
- **WebSocket (`RealtimeSocketBridge`):**
  - Khi có `user`, kết nối Socket.IO (`VITE_SOCKET_URL || 'http://localhost:3001'`), emit `'register'` `{ username, userId }`.
  - Lắng nghe `'FORCE_LOGOUT'`: thông báo lý do và gọi `onForceLogout()`.
  - Lắng nghe `'notification'`: phát sự kiện nội bộ `window.dispatchEvent(new CustomEvent('dms:notification', { detail: data }))` và hiện toast qua `notify.info(...)`.
- **Phân tuyến (`BrowserRouter`):**
  - Public: `/shop`, `/shop/product/:id`, `/login`.
  - Protected (bọc bởi `Layout` hoặc thêm `ProtectedRoute` kiểm tra `allowedRoles`):
    - `/` (`Home`), `/catalog/products`, `/promotions`, `/promotions/claims`
    - `/sales/sales-orders`, `/sales/sales-orders/:id`
    - `/purchase/purchase-orders`, `/purchase/purchase-orders/create`, `/purchase/purchase-orders/:id/edit`, `/purchase/purchase-orders/:id`, `/purchase/receiving`
    - `/inventory/rpt083`, `/inventory/transactions`, `/inventory/counts`, `/inventory/counts/:id`
    - `/logistics/delivery-trips`, `/logistics/delivery-trips/:id`, `/logistics/trips`
    - `/reports/rpt057`, `/reports/rpt061`, `/reports/profit-and-loss`, `/reports/ar-aging`, `/reports/cash-flow`, `/reports/purchase-promo`, `/reports/distributor-performance`
    - `/operations/calendar`, `/operations/gantt`
    - `/admin/distributors`, `/admin/roles-permissions`, `/admin/users` (chỉ `ADMIN`)
    - `/warehouse`, `/warehouse/stocktake`, `/warehouse/stocktake/:id`, `/warehouse/delivery`, `/warehouse/delivery/:id`, `/warehouse/notifications` (`WAREHOUSE_KEEPER`, `ADMIN`).

---

## 2. Tầng API Service (`frontend/src/services/api.js`)

Tất cả các HTTP request đều tập trung tại `frontend/src/services/api.js` (1.641 dòng) trỏ về `API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api'` bằng `fetch()` thuần.

### Cơ chế helper nội bộ trong `api.js`
- `getAuthHeaders(extra = {})`: đọc `localStorage.getItem('access_token')` và gắn header `Authorization: Bearer <token>` nếu có.
- Tích hợp `getActiveDistributorId()` và `buildDistributorParams()` từ `utils/activeDistributor.js`:
  - Các API đọc danh sách mặc định `allowAll = true` (truyền `'ALL'` khi ADMIN chọn toàn hệ thống).
  - Các API ghi dữ liệu (`createSalesOrder`, `createPurchaseOrder`, `createOperatingExpense`, `createInventoryCount`, `previewPromotionClaim`, `getAvailablePromotionRecovery`) ép `allowAll = false` để đảm bảo có `distributorId` cụ thể.
- Xử lý lỗi: khi `!response.ok`, parse JSON và `throw new Error(data.error || data.message || ...)`.

### Danh mục các nhóm hàm xuất khẩu trong `api.js`

| Nhóm nghiệp vụ | Các hàm chính |
|---|---|
| **Auth** | `login` |
| **Sales Orders** | `getSalesOrders`, `getSalesOrderById`, `createSalesOrder`, `confirmSalesOrder`, `bulkConfirmSalesOrders`, `cancelSalesOrder`, `assignTripSalesOrder`, `confirmDeliverySalesOrder`, `closeSalesOrder`, `updateSalesOrderItemQty`, `addSalesOrderItem`, `removeSalesOrderItem` |
| **Master Data** | `getWarehouses`, `getRetailers`, `getDeliveryTrips`, `getSalesReps`, `getProducts`, `getSuppliers` |
| **Purchase Orders & Receiving** | `getPurchaseOrders`, `getPurchaseOrderById`, `getReplenishmentSuggestions`, `createPurchaseOrder`, `updatePurchaseOrder`, `sendPurchaseOrderToSupplier`, `approvePurchaseOrder`, `rejectPurchaseOrder`, `cancelPurchaseOrder`, `receiveGoodsPurchaseOrder`, `closePartialPurchaseOrder`, `getPurchaseOrderDiscrepancies`, `exportPurchaseOrdersExcel`, `getInboundDeliveryTrips`, `getInboundTripDetail`, `receiveTripGoods` |
| **Inventory & Stocktake** | `getInventoryRpt083`, `getInventoryTransactions`, `exportInventoryTransactions`, `getWarehouseSkus`, `getInventoryCounts`, `getInventoryCountById`, `createInventoryCount`, `updateInventoryCountItems`, `submitInventoryCount`, `approveInventoryCount`, `rejectInventoryCount`, `cancelInventoryCount`, `exportInventoryCountExcel` |
| **Logistics / Delivery** | `getDeliveryTripsList`, `getDeliveryTripDetail`, `getBatchDeliveryTrips`, `getDispatchableOrders`, `getDriverAvailability`, `createDeliveryTrip`, `dispatchOrdersToTrip`, `removeOrderFromTrip`, `updateDeliveryTripStatus`, `getTripCargoManifest`, `getTripMapData`, `confirmStopDelivery`, `getTripReturnSummary`, `closeDeliveryTrip` |
| **Reports & Expenses** | `getReportRpt005`, `getReportRpt057`, `exportReportRpt057`, `getReportRpt061`, `exportReportRpt061`, `exportReportExcel`, `getProfitLossStatement`, `exportProfitLossExcel`, `getOperationsGantt`, `getArAgingReport`, `getCashFlowReport`, `createOperatingExpense`, `deleteOperatingExpense`, `getPurchasePromoReport`, `getDistributorPerformanceReport`, `exportFinanceReportExcel` |
| **Sales Routes (MCP)** | `getSalesRoutes`, `getSalesRoutesWeekly`, `createSalesRoute`, `updateSalesRoute`, `deleteSalesRoute` |
| **Catalog & Sampling** | `getAdminProducts`, `getCatalogCategories`, `getCatalogRetailers`, `createAdminProduct`, `allocateSampleToStores`, `updateSampleFeedback`, `approveSampleToCommercial`, `rejectSample` |
| **Promotions & Claims** | `getPromotions`, `getPromotionById`, `createPromotion`, `updatePromotion`, `deletePromotion`, `sendPromotionCircular`, `previewPromotionClaim`, `getPromotionClaims`, `getAvailablePromotionRecovery`, `createPromotionClaim`, `approvePromotionClaim`, `rejectPromotionClaim`, `getClearanceCandidates`, `autoGeneratePromotion`, `evaluateCartPromotions`, `evaluateOrderPromotions` |
| **RBAC, Users & Distributors** | `getRoles`, `getPermissions`, `getRolePermissions`, `updateRolePermissions`, `getDistributors`, `getDistributorOverview`, `createDistributor`, `updateDistributor`, `toggleDistributorStatus`, `getUsers`, `createUser`, `updateUser`, `toggleUserStatus`, `changePassword` |
| **Web Shop Portal** | `registerShopCustomer`, `loginShopCustomer`, `getShopProducts`, `getShopCategories`, `getShopProductDetail`, `placeShopOrder`, `getCustomerOrders`, `getShopOrderDetail` |
| **Notifications** | `getNotifications`, `getUnreadNotificationCount`, `markNotificationRead`, `markAllNotificationsRead` |

> **Lưu ý kỹ thuật đã ghi nhận trong `api.js`:** Chưa có cơ chế tự động gọi `/api/auth/refresh` khi gặp `401 Unauthorized`; một số hàm đọc/ghi cũ vẫn chưa truyền `getAuthHeaders()` và một số trang vẫn truyền cứng `distributorId = 1` thay vì dùng `getActiveDistributorId()`.

---

## 3. Custom Hooks (`frontend/src/hooks/`)

| Hook | File | Cơ chế hoạt động & Giá trị trả về |
|---|---|---|
| `useSalesOrders(initialFilters)` | `hooks/useSalesOrders.js` | Quản lý bảng SO, `kpis`, `pagination` (`limit: 10`), `sortBy/sortOrder`, `selectedIds` (chọn hàng loạt), `actionLoading`, `error`, `successMessage` (tự tắt sau 4s). Bọc toàn bộ action (`handleConfirm`, `handleBulkConfirm`, `handleCancel`, `handleAssignTrip`, `handleConfirmDelivery`, `handleClose`) và tự `refresh()` sau mỗi mutation. |
| `usePurchaseOrders(filters)` | `hooks/usePurchaseOrders.js` | Theo dõi `JSON.stringify(filters)`, gọi `getPurchaseOrders(filters)`, lưu `orders`, `summary` (đếm theo từng trạng thái PO), `total`, `loading`, `error`, `refetch`. |
| `usePurchaseOrderForm({ orderId, duplicateFromId })` | `hooks/usePurchaseOrderForm.js` | Hook form đa bước cho `PurchaseOrderFormPage`: (1) tải `warehouses`, `suppliers`, `getAvailablePromotionRecovery` và đơn nguồn nếu sửa/nhân bản (khóa sửa nếu status ∉ `{DRAFT, REJECTED}`); (2) đổi `warehouseId` tự gọi `getReplenishmentSuggestions`; (3) gộp tồn kho `onHand/reserved/available` vào từng dòng qua `useMemo`; (4) tính ước lượng bù trừ khuyến mãi (`estGoodsDeduction`, `estCashDeduction`, `estPayableAmount`); (5) `submitOrder` gọi `createPurchaseOrder` hoặc `updatePurchaseOrder`. |
| `useDeliveryTrips(filters)` | `hooks/useDeliveryTrips.js` | Memoize `filterKey = JSON.stringify(filters)`, gọi `getDeliveryTripsList(filters)`, trả `{ trips, total, loading, error, refetch }`. |
| `useInboundDeliveryTrips(filters)` | `hooks/useInboundDeliveryTrips.js` | Gọi `getInboundDeliveryTrips(filters)` cho màn hình nhận hàng PO theo chuyến xe D+3, trả `{ trips, total, loading, error, refetch }`. |
| `useInventoryRpt083(initialFilters)` | `hooks/useInventoryRpt083.js` | Tải `warehouses` 1 lần, quản lý `appliedFilters` & `pagination` (`page: 1, limit: 50`), gọi `getInventoryRpt083`, trả `{ data, warehouses, pagination, loading, error, applyFilters, setPage, setLimit, refresh }`. |

---

## 4. Utilities (`frontend/src/utils/`)

- **`activeDistributor.js`:**
  - `getCurrentUser()`, `isAdminUser(user)`, `getAdminSelectedDistributorId()`, `setAdminSelectedDistributorId(id)` (lưu `localStorage` + bắn `CustomEvent('dms:distributor-changed')`), `getActiveDistributorId(explicitId, { allowAll })`, `buildDistributorParams(params, opts)`.
- **`authPermission.js`:**
  - `hasPermission(user, requiredPermission)` (ADMIN luôn `true`, hỗ trợ string hoặc array) và `hasAnyPermissionInResource(user, resource)`.
- **`chartFormatters.js`:**
  - `FINANCE_CHART_PALETTE`, `ORDER_STATUS_META`, `formatVnd`, `formatCount`, `formatCompactVnd` (`K`, `Tr`, `Tỷ`), `truncateChartLabel`, `parseViDateTimestamp`, `numberToVietnameseWords` (đọc số tiền bằng chữ tiếng Việt).
- **`printInventoryCount.js`:**
  - `printInventoryCount(count, itemsData)`: mở cửa sổ mới, escape HTML chống XSS, render biểu mẫu biên bản kiểm kê khổ A4 ngang kèm phần chữ ký và gọi `window.print()`.

---

## 5. Components Dùng chung (`frontend/src/components/`)

- **`Common/NotificationProvider.jsx`:** Cung cấp Context `useNotification()` (`{ notify, confirm }`). Hiển thị tối đa 5 toast tự đóng và hộp thoại xác nhận dạng Promise (đóng bằng `Esc`). Có ghi đè `window.alert` toàn cục để tự phân loại mức độ thông báo theo từ khóa tiếng Việt.
- **`Common/ProtectedRoute.jsx`:** Kiểm tra đăng nhập & `allowedRoles`; điều hướng về `/login`, `/warehouse` hoặc `/`.
- **`Common/ErrorBoundary.jsx`:** Bắt lỗi render React và cung cấp nút tải lại / về trang chủ.
- **`Layout/Layout.jsx` & `Layout/DmsTopNav.jsx`:**
  - `Layout` lắng nghe `dms:distributor-changed` để đổi `key` của `<main>`, ép remount trang khi ADMIN đổi NPP.
  - `DmsTopNav` hiển thị 2 tầng menu ngang lọc theo `hasPermission`, bộ chuyển NPP cho ADMIN (lắng nghe `dms:distributors-updated`), tìm nhanh `Ctrl+K`, chuông thông báo (polling 30s + lắng nghe `dms:notification` từ Socket.IO), modal đổi mật khẩu & hồ sơ cá nhân.
  - *(Ghi chú: `ERPNext*`, `Frappe*`, `Header.jsx`, `Sidebar.jsx` trong `components/Layout/` là các layout cũ không còn được `Layout.jsx` import).*
- **`DmsUi/DmsSectionPanel.jsx` & `DmsDocumentShell.jsx`:** Khung chuẩn chứng từ/bảng kiểu ERP ledger (header xanh thép, lưới `metaFields`, `footerActions`, chế độ `asModal`).
- **`shared/` & `ui/`:** Bộ UI primitives Vanilla CSS (`button`, `input`, `select`, `badge`, `card`, `dialog`, `dropdown-menu`, `table`) và các block màn hình danh sách (`PageHeader`, `FilterToolbar`, `DataTable`, `Pagination`, `StatusBadge`, `ConfirmDialog`).
- **`Map/DeliveryMap.jsx`:** Dùng `react-leaflet` + OpenStreetMap + OSRM (`router.project-osrm.org`) vẽ lộ trình lái xe qua nhiều điểm dừng (fallback sang đường nét đứt nếu OSRM lỗi), marker SVG đánh số theo trạng thái, link chỉ đường Google Maps, và component `MiniDeliveryMap` cho trang chi tiết đơn hàng.
- **`Charts/FinanceChartCard.jsx` & `DonutBreakdownChart.jsx`:** Khung biểu đồ Recharts dùng chung cho P&L và các báo cáo tài chính.

---

## 6. Sơ đồ Tương tác các Pages chính (`frontend/src/pages/`)

| Phân hệ | Pages & Modals chính | Tương tác dữ liệu & Điểm nhấn |
|---|---|---|
| **Auth & Home** | `Login.jsx`, `Home.jsx` | Đăng nhập lưu token, `Home.jsx` hiển thị workspace tiles theo `hasPermission`. (`Dashboard.jsx` là trang demo cũ không gắn route). |
| **Admin** | `DistributorManagement.jsx`, `UserManagement.jsx`, `RolesPermissions.jsx` | Quản lý NPP (bắn `dms:distributors-updated`), tài khoản theo NPP/role, ma trận phân quyền 10 nhóm resource. |
| **Catalog & Promo** | `ProductManagement.jsx` (+ 4 modals hàng mẫu), `PromotionList.jsx` (+ `CreatePromotionModal`, `AutoGeneratePromotionModal`, `PromotionCircularPrintModal`), `PromotionClaimList.jsx` | Quản lý SKU, vòng đời Hàng mẫu `[S]`, tạo/ban hành công văn KM 4 loại, lập & duyệt phiếu thu hồi KM ngày 01–10. |
| **Sales** | `SalesOrderList.jsx` (`CreateSalesOrderModal`, `Rpt005Modal`), `SalesOrderDetail.jsx` | Dùng `useSalesOrders`, lưu filter vào `sessionStorage`, tính KM trực tiếp khi lập đơn (`evaluateOrderPromotions`), duyệt FEFO hàng loạt, điều phối chuyến xe & xem `MiniDeliveryMap`. |
| **Purchase** | `PurchaseOrderList.jsx` (`CreatePurchaseOrderModal`, `ReceiveGoodsModal`, `DiscrepancyModal`, `CancelCloseModal`, `PrintPurchaseOrderModal`), `PurchaseOrderFormPage.jsx`, `PurchaseOrderDetail.jsx`, `PurchaseReceivingList.jsx` (`ReceiveTripModal`) | Dùng `usePurchaseOrders`, `usePurchaseOrderForm`, `useInboundDeliveryTrips`; hỗ trợ phím `F2` chọn SKU, gợi ý bù tồn kho, xem trước bù trừ Claim KM, và chia nhiều lô khi nhập kho. |
| **Inventory** | `RPT083.jsx`, `InventoryTransactions.jsx`, `InventoryCountList.jsx`, `InventoryCountDetail.jsx` | Dùng `useInventoryRpt083` & `components/shared`, kiểm đếm inline tính chênh lệch tự động, in A4 (`printInventoryCount`), xuất Excel Blob có JWT. |
| **Logistics** | `DeliveryTripList.jsx` (`CreateTripModal`, `BatchPrintRPT002Modal`), `DeliveryTripDetail.jsx` (`TripDispatchConsoleModal`, `ConfirmDeliveryModal`, `TripClosingModal`, `TripReportPrintModal`, `RPT002/004/006PrintView`) | Theo dõi đội xe real-time (`getDriverAvailability`), pipeline 5 bước, nhúng `DeliveryMap`, xác nhận giao đủ/1 phần/thất bại, quyết toán COD. |
| **Warehouse Portal** | `WarehouseDashboard.jsx`, `WarehouseStocktakeList/Detail.jsx`, `WarehouseDeliveryList/Detail.jsx`, `WarehouseNotifications.jsx` | Giao diện tối giản riêng cho `WAREHOUSE_KEEPER` thao tác kiểm kê, xuất kho và nhận thông báo real-time. |
| **Reports & Operations** | `ProfitLossStatement.jsx`, `ArAgingReport.jsx`, `CashFlowReport.jsx`, `PurchasePromoReport.jsx`, `DistributorPerformanceReport.jsx`, `RPT057.jsx`, `RPT061.jsx`, `JobCardCalendar.jsx`, `TaskGantt.jsx` | Biểu đồ Recharts, `AbortController` khi lọc P&L, thêm/xóa chi phí vận hành tại `CashFlowReport`, lịch tuyến NVBH theo thứ (`JobCardCalendar`) và Timeline tổng hợp (`TaskGantt`). |
| **Web Shop (`/shop`)** | `ShopHome.jsx`, `ShopProductDetail.jsx` + `pages/Shop/components/*` | Cổng đặt hàng công khai độc lập ngoài `Layout`, lưu giỏ hàng/wishlist ở `localStorage`, áp dụng `evaluateCartPromotions` và đặt hàng `placeShopOrder`. |
