# BẢN CAM KẾT SẢN PHẨM CUỐI CÙNG VÀ BỘ METRIC ĐÁNH GIÁ (MẪU 4B)
*(Ký trước mốc 50% thời gian thực hiện đồ án)*

- **Đơn vị đào tạo:** Trường Đại học Công nghệ Kỹ thuật TP. Hồ Chí Minh — Khoa Công nghệ Thông tin
- **Loại đồ án:** Tiểu luận chuyên ngành
- **Tên đề tài:** Xây dựng Hệ thống Quản lý Phân phối Bán hàng Đa Nhà Phân Phối (DMS-NPP TradeLedger) cho Ngành Hàng Tiêu Dùng Nhanh
- **Mã đề tài:** [CẦN ĐIỀN: Mã đề tài trên hệ thống] | **Giảng viên hướng dẫn:** [CẦN ĐIỀN: Họ tên GVHD]
- **Sinh viên thực hiện (họ tên, MSSV):**
  1. Nguyễn Phước Tài — MSSV: [CẦN ĐIỀN: MSSV của Nguyễn Phước Tài]
  2. Trình Văn Lưu — MSSV: [CẦN ĐIỀN: MSSV của Trình Văn Lưu]
- **Thời gian thực hiện:** [CẦN ĐIỀN: Từ ngày .../../2026 đến ngày .../../2026] | **Mốc 50% thời gian:** [CẦN ĐIỀN: Ngày .../../2026]

---

## 1. Sản phẩm cuối cùng

**Mô tả ngắn về sản phẩm:**
**DMS-NPP TradeLedger** là nền tảng quản lý phân phối bán hàng đa Nhà phân phối (`distributorId` multi-tenant) dành cho ngành hàng tiêu dùng nhanh (FMCG), kết nối xuyên suốt giữa **Công ty chủ quản (`ADMIN`)**, **4 nhóm nhân sự vận hành tại Nhà phân phối (`ACCOUNTANT`, `SALES`, `WAREHOUSE_KEEPER`, `DRIVER`)** và **Cổng đặt hàng trực tuyến B2B/B2C (`/shop` cho `STORE` và `CONSUMER`)**. Hệ thống giải quyết trọn vẹn chuỗi nghiệp vụ phân phối khép kín gồm: quản lý tồn kho theo lô và hạn sử dụng với phân bổ xuất kho **FEFO**; kiểm kê kho và sổ cái giao dịch bất biến; đơn đặt hàng mua (`PO`) duyệt 2 cấp; đơn bán hàng (`SO`) và công nợ (`AR`); khuyến mãi đa hình thức và thu hồi – cấn trừ khuyến mãi cuối tháng; điều phối giao nhận tối ưu tuyến (**CVRP** bằng Google OR-Tools + Leaflet/OSRM) hỗ trợ giao hàng một phần tự tính lại khuyến mãi và COD; thanh toán trực tuyến **VietQR / PayOS** cập nhật real-time qua Socket.IO; cùng hệ thống báo cáo tồn kho (xuất Excel mẫu chuẩn `RPT083`) và tài chính (`P&L`, `Cash Flow`, `RPT084 AR Aging`).

| Mã | Chức năng cốt lõi | Tiêu chí chấp nhận | Ưu tiên |
| :---: | :--- | :--- | :---: |
| **F-01** | Xác thực JWT kép, Single-Device Login & RBAC đa NPP | Đăng nhập cấp cặp `access_token`/`refresh_token` (`httpOnly` cookie + Bearer), xoay vòng refresh token an toàn; đăng nhập ở thiết bị mới tự ngắt socket thiết bị cũ (`FORCE_LOGOUT`); 5 vai trò (`ADMIN`, `ACCOUNTANT`, `SALES`, `WAREHOUSE_KEEPER`, `DRIVER`) và 38 quyền lọc chặt theo `distributorId` | **P0** |
| **F-02** | Quản trị Hệ thống (Users, Phân quyền, NPP, Duyệt Web Shop, Banner & Bank) | `ADMIN` tạo/khóa/sửa người dùng, gán quyền theo ma trận, quản lý nhiều NPP, duyệt/từ chối hồ sơ điểm bán Web Shop (`PENDING → APPROVED/REJECTED`), cấu hình banner/SP nổi bật và tài khoản VietQR | **P0** |
| **F-03** | Danh mục Sản phẩm & Đề xuất Hàng mẫu `[S]` | Tra cứu danh mục sản phẩm, ngành hàng, quy cách đóng gói; hỗ trợ NPP gửi đề xuất hàng mẫu `[S]` và `ADMIN` duyệt/từ chối theo luồng | **P1** |
| **F-04** | Quản lý Kho WMS theo Lô (NSX/HSD), 4 Kho Logic & Sổ cái Kho | Hiển thị 4 kho logic và sơ đồ 2D pallet; cảnh báo lô cận hạn; điều chỉnh/tách lô và điều chuyển kho; giữ bất biến sổ cái `inventory_transactions` và công thức `available = max(0, onHand - reserved)` | **P0** |
| **F-05** | Kiểm kê Kho định kỳ (`Stocktake`) | Lập phiếu kiểm kê (`DRAFT`), ghi nhận số lượng thực đếm và tính chênh lệch; gửi `ADMIN` duyệt (`WAITING_APPROVAL → COMPLETED`) tự động sinh điều chỉnh tồn kho, hoặc từ chối (`REJECTED`); hỗ trợ in biên bản A4 | **P0** |
| **F-06** | Đơn đặt hàng mua (`PO` duyệt 2 cấp) & Nhập kho `Inbound D+3` | NPP lập PO (`DRAFT → PENDING_APPROVAL`) có áp dụng cấn trừ từ `PromotionClaim` đã duyệt; `ADMIN` duyệt/từ chối kèm lý do; nhập kho thực tế tạo/cập nhật `StockLot` (NSX/HSD) và cộng `quantityOnHand` trong `$transaction` | **P0** |
| **F-07** | Đơn bán hàng (`SO`), Giữ chỗ FEFO, Đổi trả & Công nợ (`AR`) | Tạo SO (`RPT005` cảnh báo thiếu tồn); xác nhận (`ALLOCATED`) tự chọn lô `GOOD` theo `expiryDate ASC` và chỉ cộng `quantityReserved`; hủy đơn tự giải phóng giữ chỗ; ghi nhận đổi trả & thu tiền hóa đơn công nợ (`INVOICED → PAID`) | **P0** |
| **F-08** | Khuyến mãi 4 loại & Thu hồi – Bù trừ Khuyến mãi | Áp dụng chính xác 4 loại (`PERCENTAGE`, `COMBO`, `BUY_N_GET_M`, `INVOICE_DISCOUNT`), gợi ý mua thêm (`upsellHints`); gom đơn `PAID` vào phiếu `PromotionClaim` (mỗi đơn chỉ thu hồi 1 lần), `ADMIN` duyệt để cấn trừ vào PO | **P0** |
| **F-09** | Điều phối Chuyến xe (`Outbound`), CVRP & Giao một phần | Gom SO đã `ALLOCATED` vào chuyến xe kiểm soát tải trọng; gọi `vrp-engine` (Google OR-Tools) + OSRM sắp xếp lộ trình; giao đủ/một phần/thất bại tự hoàn giữ chỗ hàng rớt, tính lại 4 loại KM & COD, in `RPT002/004/006` | **P0** |
| **F-10** | Tuyến bán hàng tuần (`MCP`), Gantt vận hành & Thông báo Real-time | Quản lý lịch viếng thăm theo tuần cho NVBH, theo dõi lịch vận hành Gantt D+1/đầu tháng và đẩy thông báo tức thời qua Socket.IO (`EventsGateway`) khi có đơn mới, duyệt PO, kiểm kê | **P1** |
| **F-11** | Hệ thống Báo cáo Vận hành & Tài chính đa NPP | Xuất Excel `RPT083` đúng biểu mẫu chuẩn; xem và xuất Excel `RPT005`, `RPT057`, `RPT061`, `RPT084 AR Aging`, `P&L`, `Cash Flow`, hiệu suất đa NPP kèm biểu đồ trực quan theo khoảng thời gian & NPP | **P0** |
| **F-12** | Cổng Web Shop B2B/B2C & Thanh toán VietQR/COD | Khách đăng ký 3 bước kèm tọa độ GPS & upload ảnh Cloudinary; tài khoản `STORE` hưởng chiết khấu sỉ -12%; giỏ hàng tự tính KM; thanh toán COD hoặc VietQR/PayOS cập nhật trạng thái đơn tự động qua Socket.IO | **P0** |

- **Môi trường triển khai cam kết:** ☐ Production có người dùng thật ☑ Staging công khai ☐ Local *(có kèm job CD triển khai Production có phê duyệt thủ công trong GitHub Actions)*
- **URL:**
  - Frontend Staging: `https://dms-tradeledger-frontend-staging.onrender.com`
  - Backend API Staging: `https://dms-tradeledger-backend-staging.onrender.com/api`
  - Repository GitHub: `https://github.com/Tai1337/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger`

---

## 2. KPI nghiệp vụ

| Mã | KPI | Cách đo | Hiện trạng | Mục tiêu |
| :---: | :--- | :--- | :--- | :--- |
| **KPI-01** | Thời gian xử lý trọn vòng một đơn bán hàng (`SO` → `ALLOCATED` → gán chuyến) | Bấm giờ thao tác thực tế trên giao diện cho đến khi đơn được phân bổ lô FEFO và gán chuyến xe | [CẦN ĐIỀN: Thời gian hiện trạng] | **≤ 3 phút / đơn** (giảm ≥ 50% so với thủ công) |
| **KPI-02** | Tỷ lệ chính xác tồn kho theo lô & tuân thủ FEFO | Đối chiếu sổ cái tồn kho và kiểm tra tự động thứ tự `expiryDate ASC` khi phân bổ xuất kho | [CẦN ĐIỀN: Tỷ lệ sai lệch hiện trạng] | **≥ 99% chính xác**, 0 ca xuất sai thứ tự FEFO |
| **KPI-03** | Thời gian tính lại khuyến mãi & đối soát COD khi giao một phần | Đo thời gian từ lúc xác nhận số lượng thực giao/rớt hàng đến khi cập nhật xong `Invoice`, `COD` & `RPT004/006` | [CẦN ĐIỀN: Thời gian hiện trạng] | **≤ 2 phút / chuyến** (tự động hóa 100%) |
| **KPI-04** | Thời gian tổng hợp và xuất báo cáo (`RPT083`, `RPT057`, `RPT061`, `P&L`, `AR Aging`) | Đo thời gian phản hồi tải file `.xlsx` trên hệ thống Staging | [CẦN ĐIỀN: Thời gian hiện trạng] | **≤ 10 giây / báo cáo** |
| **KPI-05** | Tỷ lệ hoàn thành tác vụ và mức độ hài lòng người dùng mục tiêu | Thực nghiệm kịch bản tác vụ với nhóm người dùng mục tiêu + khảo sát thang đo SUS | Chưa có hệ thống thống nhất (N/A) | **Hoàn thành tác vụ ≥ 90%**, **điểm SUS ≥ 80** |

---

## 3. Bộ metric đánh giá đã chốt

| Tiêu chí | Metric | Ngưỡng cam kết | Nguồn minh chứng |
| :---: | :--- | :--- | :--- |
| **TC2.1** | Tỷ lệ user story/use case có acceptance criteria; số loại sơ đồ thiết kế; số yêu cầu phi chức năng định lượng | **100%** AC; **≥ 4** loại sơ đồ thiết kế; **≥ 5** NFR có ngưỡng định lượng | Bảng `F-01..F-12`, Chương 3 (SRS), Chương 4 (SDD: Use Case, ERD 57 bảng, Sequence, Deployment) |
| **TC2.2** | Tỷ lệ chức năng cốt lõi hoạt động; môi trường triển khai | **100%** (`12/12` chức năng `F-01..F-12`); **Staging công khai trên Render** | URL Staging Render & biên bản kiểm thử chức năng |
| **TC2.3** | Nhật ký sử dụng AI (*AI Usage Log*) & quy trình kiểm soát | Đầy đủ nhật ký theo giai đoạn, đối chiếu được với lịch sử commit Git | Phụ lục AI Usage Log, `.agents/AGENTS.md`, `git log` |
| **TC2.4** | Chất lượng mã nguồn & quy trình Git | **0** lỗi lint/1000 dòng; **0** Blocker/Critical; mã trùng lặp **≤ 3%**; **≥ 90%** tuần có commit; **≥ 90%** qua PR review; **0** secret lộ | GitHub Actions (`Lint`, `Security`: ESLint, Oxlint, Gitleaks, `check-secrets.mjs`), PR #1..#5 & `git log` |
| **TC2.5** | Kiểm thử phần mềm | Độ phủ dòng lệnh mô-đun cốt lõi **≥ 70%**; **≥ 70%** TC tự động hóa; **100%** pass ở lần chạy CI cuối; **0** defect Critical/Blocker còn mở; **4** tầng kiểm thử | Jest coverage (`backend/coverage/lcov.info` đạt 93,99%), 12 batches Playwright (`1.287` TCs API & E2E tại `testing/reports/batch-001..012/`), CI test logs |
| **TC2.6** | CI/CD & vận hành | **≥ 6** chặng pipeline (thực tế **7 chặng**); tỷ lệ pipeline pass **≥ 90%**; **≥ 10** lần deploy tự động; thời gian commit→staging **≤ 15 phút**; có Health Check + Auto-Rollback | `.github/workflows/ci.yml`, `cd.yml`, `rollback.yml`, `/api/health`, GitHub Actions & Render deploy logs |
| **TC2.7** | Thực nghiệm người dùng & cải tiến | **≥ 10** người dùng mục tiêu; tỷ lệ hoàn thành tác vụ **≥ 90%**; điểm **SUS ≥ 80**; **≥ 1** vòng cải tiến đo lại trước–sau | Biên bản thực nghiệm, bảng tổng hợp nhiệm vụ, phiếu khảo sát SUS trước & sau cải tiến (Chương 8) |

---

## Xác nhận cam kết (trước mốc 50% thời gian)

| Vai trò | Họ và tên | Chữ ký / Xác nhận | Ngày xác nhận |
| :--- | :--- | :--- | :--- |
| Sinh viên thực hiện 1 | Nguyễn Phước Tài | [CẦN ĐIỀN] | [CẦN ĐIỀN: .../../2026] |
| Sinh viên thực hiện 2 | Trình Văn Lưu | [CẦN ĐIỀN] | [CẦN ĐIỀN: .../../2026] |
| Giảng viên hướng dẫn | [CẦN ĐIỀN: Họ tên GVHD] | [CẦN ĐIỀN] | [CẦN ĐIỀN: .../../2026] |

