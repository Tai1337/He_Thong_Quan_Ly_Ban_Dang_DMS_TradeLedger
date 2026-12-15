# Test Cases – Dashboard, Operations & Financial Reports (`/`, `/operations/*`, `/reports/*`)

## Thông tin khám phá chức năng
- **URL:** `/`, `/operations/calendar`, `/operations/gantt`, `/reports/rpt057`, `/reports/rpt061`, `/reports/profit-and-loss`, `/reports/cash-flow`, `/reports/ar-aging`, `/reports/purchase-promo`, `/reports/distributor-performance`

---

## Bảng Test Case

| Test Case ID | Module | Feature | Test Scenario | Test Type | Priority | Preconditions | Test Data | Test Steps | Expected Result | Actual Result | Status | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TC-RPT-001 | Dashboard & Nav | Tìm nhanh `Ctrl+K` & Header NPP Switcher | Mở hộp thoại Tìm nhanh `Ctrl+K`, tìm kiếm chức năng và chuyển NPP trên Header | Positive | High | Đã đăng nhập quyền `ADMIN` | Từ khóa: `RPT057`; NPP: `NPP-TEST` | 1. Tại `/`, nhấn `Ctrl+K` (hoặc click `Tìm nhanh chức năng…`)<br>2. Gõ `RPT057` và chọn kết quả<br>3. Đổi select Header sang `NPP-TEST — Nhà Phân Phối Test` | Điều hướng tới `/reports/rpt057` và cập nhật dữ liệu theo `NPP-TEST` | Điều hướng tới `/reports/rpt057` và đổi Header NPP thành công (6.9s) | Pass | |
| TC-RPT-002 | Operations | Lập tuyến bán hàng (MCP) & Gantt | Kiểm tra hiển thị lịch tuyến bán hàng theo tuần/nhân sự và biểu đồ Gantt | Positive | Medium | Đã đăng nhập quyền `ADMIN` | `/operations/calendar`, `/operations/gantt` | 1. Mở `/operations/calendar`, chuyển đổi chế độ `Lịch tuần` / `Theo nhân sự`<br>2. Mở `/operations/gantt`, kiểm tra các thẻ KPI và bảng hạng mục | Lịch tuyến hiển thị tuyến của các NVBH; Gantt hiển thị 10 hạng mục tháng 12/2026 không lỗi API | Lịch tuyến và Gantt đều tải và chuyển chế độ bình thường (10.3s) | Pass | |
| TC-RPT-003 | Reports | Báo cáo Doanh số RPT057 & RPT061 | Kiểm tra tải dữ liệu biểu đồ, bảng và chuyển tab phân tích trên RPT057 & RPT061 | Positive | High | Đã đăng nhập quyền `ADMIN` | Tabs: SKU / Đại lý / VNBH | 1. Mở `/reports/rpt057`, chuyển qua 3 tab (`Theo Mặt hàng (SKU)`, `Theo Khách hàng / Đại lý`, `Theo NVBH`)<br>2. Mở `/reports/rpt061`, kiểm tra bảng 30 dòng | Các báo cáo tải thành công, hiển thị biểu đồ & bảng, không lỗi console/API | RPT057 chuyển cả 3 tab và RPT061 hiển thị bảng dòng hàng bình thường (17.4s) | Pass | |
| TC-RPT-004 | Reports | Tài chính (P&L, Cash Flow, AR Aging, Purchase-Promo, Multi-NPP) | Kiểm tra tất cả các trang báo cáo tài chính tải thành công không có lỗi 4xx/5xx | Positive | High | Đã đăng nhập quyền `ADMIN` | 5 routes `/reports/*` | 1. Lần lượt truy cập `/reports/profit-and-loss`, `/reports/cash-flow`, `/reports/ar-aging`, `/reports/purchase-promo`, `/reports/distributor-performance`<br>2. Quan sát network & nội dung | Tất cả 5 trang hiển thị tiêu đề, biểu đồ/bảng và HTTP API đều 200/304 | Tất cả 5 trang báo cáo tài chính tải thành công, 0 lỗi API 4xx/5xx (21.2s) | Pass | |

