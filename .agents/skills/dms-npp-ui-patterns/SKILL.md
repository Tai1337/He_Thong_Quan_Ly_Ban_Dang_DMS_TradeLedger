---
name: dms-npp-ui-patterns
description: >
  Hướng dẫn các mẫu giao diện, design tokens, custom hooks và component chuẩn cho frontend React 19 của DMS-NPP.
  Kích hoạt khi tạo trang mới, component mới, modal, bảng dữ liệu, hoặc form nhập liệu React.
---

# DMS-NPP UI Component & Page Patterns (React 19 + Vanilla CSS)

## 1. Công nghệ & Quy tắc bắt buộc

- **Ngôn ngữ:** JavaScript (`.jsx` cho component/page, `.js` cho hook/util/service) — **KHÔNG dùng TypeScript ở frontend**.
- **CSS:** **Vanilla CSS thuần**, tách file `.css` riêng cho từng màn hình/component (`TenTrang.css`). **TUYỆT ĐỐI KHÔNG dùng class Tailwind CSS**.
- **Icons:** Dùng 100% SVG icons từ `lucide-react` (`14px`–`20px`). Không dùng emoji làm icon UI.
- **Linter (`oxlint`):** Tuân thủ `frontend/.oxlintrc.json`:
  - Tách Context/hook ra file `.js` riêng (như `NotificationContext.js` tách khỏi `NotificationProvider.jsx`) để giữ `react/only-export-components`.
  - Tránh gọi `setState` đồng bộ trực tiếp trong `useEffect` (dùng lazy initializer cho `useState(() => ...)`, bọc qua `Promise.resolve().then(...)` hoặc cập nhật trong event handler).

---

## 2. Hệ thống Giao diện & Design Tokens

- **Bảng màu 2 tông chủ đạo (Enterprise Ledger Style):**
  - Màu chính (Primary CTA, active navigation, brand logo TL): `#0066da` (hover đậm hơn).
  - Nền toàn trang: trắng / xám slate rất nhạt (`#f8fafc`), card trắng `#ffffff`, viền mảnh `#e2e8f0` / `#e5e7eb`, chữ chính `#0f172a`.
- **Màu trạng thái ngữ nghĩa (Badges):**
  - Success (Hoàn tất / Đã duyệt): xanh lá (`#16a34a` trên nền `#f0fdf4`)
  - Warning (Chờ duyệt / Chờ giao): vàng cam (`#d97706` trên nền `#fffbeb`)
  - Danger (Từ chối / Quá hạn / Rớt hàng): đỏ (`#dc2626` trên nền `#fef2f2`)
  - Info (Đang giao / Mới): xanh dương (`#0284c7` trên nền `#f0f9ff`)

---

## 3. Thành phần Layout & UI Dùng Lại (`frontend/src/components/`)

- **Navigation chính:** `components/Layout/DmsTopNav.jsx` (menu ngang theo phân quyền `hasPermission` + bộ chọn NPP cho `ADMIN` qua `utils/activeDistributor.js` + chuông thông báo real-time).
- **UI Primitives & Shared:**
  - `components/DmsUi/`: `DmsSectionPanel`, `DmsDocumentShell` (khung chứng từ/in ấn).
  - `components/shared/`: `PageHeader`, `FilterToolbar`, `StatusBadge`, `DataTable`, `Pagination`.
  - `components/ui/`: `button`, `card`, ...
  - `components/Common/`: `NotificationProvider.jsx` + `NotificationContext.js` (`useNotification()` cho toast `notify.success/error` và hộp thoại `confirm(...)`), `ProtectedRoute.jsx`.
  - `components/Charts/` & `components/Map/`: biểu đồ Recharts và bản đồ `DeliveryMap.jsx` (Leaflet + OSRM).

---

## 4. Kiến trúc Page + Custom Hook + Service

- **KHÔNG** gọi `fetch()` trực tiếp trong component `.jsx`; luôn viết hàm wrapper trong `frontend/src/services/api.js`.
- Tách state fetch/filter/pagination của trang danh sách/form lớn ra Custom Hook trong `frontend/src/hooks/` (ví dụ `useSalesOrders.js`, `usePurchaseOrders.js`, `usePurchaseOrderForm.js`, `useDeliveryTrips.js`, `useInboundDeliveryTrips.js`, `useInventoryRpt083.js`).

```jsx
// Mẫu cấu trúc chuẩn cho một page danh sách
import { useState } from 'react';
import { PageHeader, FilterToolbar, DataTable, Pagination } from '../../components/shared';
import { useNotification } from '../../components/Common/NotificationContext';
import { useSalesOrders } from '../../hooks/useSalesOrders';
import './SalesOrderList.css';
```

---

## 5. Checklist trước khi hoàn tất UI

- [ ] Có file `.css` riêng cho component/page, không dùng Tailwind.
- [ ] Không gọi `fetch()` trực tiếp trong JSX, mọi API đi qua `src/services/api.js`.
- [ ] Đã xử lý trạng thái `loading`, `error` và dữ liệu rỗng (empty state).
- [ ] Các trang danh sách và bảng hỗ trợ lọc theo NPP đang chọn (`activeDistributor.js`) nếu phục vụ đa NPP.
- [ ] Chạy `pnpm --filter dms-npp-frontend lint` và `pnpm --filter dms-npp-frontend build` sạch lỗi.
