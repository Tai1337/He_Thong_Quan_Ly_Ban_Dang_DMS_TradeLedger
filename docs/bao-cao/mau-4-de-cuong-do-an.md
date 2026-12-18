# ĐỀ CƯƠNG ĐỒ ÁN (MẪU 4)

**TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT TP. HỒ CHÍ MINH**  
**KHOA CÔNG NGHỆ THÔNG TIN**  
*(Dùng cho đồ án môn học, tiểu luận chuyên ngành và khóa luận tốt nghiệp)*

---

## THÔNG TIN CHUNG

| Mục | Nội dung |
| :--- | :--- |
| **Loại đồ án** | ☐ Đồ án môn học ☑ Tiểu luận chuyên ngành ☐ Khóa luận tốt nghiệp |
| **Tên đề tài (tiếng Việt)** | Xây dựng Hệ thống Quản lý Phân phối Bán hàng Đa Nhà Phân Phối (DMS-NPP TradeLedger) cho Ngành Hàng Tiêu Dùng Nhanh |
| **Tên đề tài (tiếng Anh)** | Design and Implementation of a Multi-Distributor Management System (DMS-NPP TradeLedger) for the Fast-Moving Consumer Goods Sector |
| **Mã đề tài trên hệ thống** | [CẦN ĐIỀN: Mã đề tài trên hệ thống] |
| **Ngành, chuyên ngành** | [CẦN ĐIỀN: Ngành và chuyên ngành đào tạo] |
| **Giảng viên hướng dẫn** | [CẦN ĐIỀN: Học hàm/Học vị và Họ tên Giảng viên hướng dẫn] |
| **Thời gian thực hiện** | Từ [CẦN ĐIỀN: .../../2026] đến [CẦN ĐIỀN: .../../2026] (dự kiến 17 tuần theo tiến độ git: 14/08/2026 – 10/12/2026) |
| **Mốc 50% thời gian (hạn ký bản cam kết)** | [CẦN ĐIỀN: .../../2026] |

| STT | Họ và tên sinh viên | MSSV | Email | Vai trò chính |
| :---: | :--- | :--- | :--- | :--- |
| 1 | Nguyễn Phước Tài | [CẦN ĐIỀN: MSSV] | [CẦN ĐIỀN: Email] | Nhóm trưởng / Kiến trúc hệ thống, Backend lõi, VRP, Báo cáo tài chính, Web Shop & CI/CD |
| 2 | Trình Văn Lưu | [CẦN ĐIỀN: MSSV] | [CẦN ĐIỀN: Email] | Phân hệ Bán hàng (SO), Kho WMS & Kiểm kê, Hàng mẫu, Bảo mật & Kiểm thử tự động Playwright |

---

## 1. BỐI CẢNH VÀ TÍNH CẤP THIẾT CỦA ĐỀ TÀI [TC1]

Trong chuỗi cung ứng ngành hàng tiêu dùng nhanh (FMCG), Nhà phân phối (NPP) chịu trách nhiệm phân phối hàng hóa hạn sử dụng ngắn từ Công ty chủ quản (HO) đến mạng lưới điểm bán lẻ. Thực tế vận hành tại các NPP vừa và nhỏ thường gặp 4 vấn đề lớn mang tính liên kết chéo:
1. **Sai lệch tồn kho và rủi ro hết hạn (FEFO):** Nhập xuất qua nhiều lô có ngày sản xuất và hạn sử dụng khác nhau nhưng việc theo dõi rời rạc trên sổ sách hoặc Excel khiến khó kiểm soát thứ tự xuất kho hết hạn trước xuất trước (FEFO) và tồn giữ chỗ khi xác nhận đơn.
2. **Thất thoát khi giao hàng một phần / rớt hàng:** Khi tài xế giao thiếu hoặc khách từ chối nhận một phần hàng trên tuyến, kế toán phải tính tay lại chiết khấu/hàng tặng khuyến mãi (vì không còn đạt ngưỡng) và tiền thu hộ COD, dễ phát sinh sai sót công nợ.
3. **Khó khăn khi thu hồi và cấn trừ khuyến mãi với HO:** Việc tổng hợp đơn đã thanh toán cuối tháng để lập phiếu thu hồi khuyến mãi (`PromotionClaim`), tránh thu hồi trùng lặp và bù trừ trực tiếp vào đơn đặt hàng mua (PO) tiếp theo tốn nhiều công sức đối chiếu.
4. **Thiếu nền tảng kết nối đồng bộ HO – NPP – Khách hàng B2B/B2C:** Công ty chủ quản cần giám sát nhiều NPP trên cùng hệ thống nhưng vẫn phải cô lập dữ liệu từng NPP, đồng thời hỗ trợ điểm bán lẻ đặt hàng trực tuyến và thanh toán điện tử.

Dữ liệu khảo sát thực tế cho thấy: [CẦN ĐIỀN: Số liệu định lượng nổi bật từ khảo sát/phỏng vấn các bên liên quan ở Mục 2, VD: tỷ lệ quy trình thủ công, thời gian xử lý đơn/báo cáo và tần suất sai sót COD/tồn kho]. Do đó, xây dựng hệ thống **DMS-NPP TradeLedger** là cần thiết và có ý nghĩa thực tiễn cao.

---

## 2. KHẢO SÁT NHU CẦU VÀ CÁC BÊN LIÊN QUAN [TC1]

| Bên liên quan | Hình thức, số lượng, thời gian | Nhu cầu chính | Minh chứng |
| :--- | :--- | :--- | :--- |
| **Quản lý / Kế toán NPP & Công ty chủ quản (HO)** *(ẩn danh)* | [CẦN ĐIỀN: Hình thức, số lượng người/phiếu, thời gian khảo sát] | Quản lý đa NPP (`distributorId`); duyệt PO 2 cấp; duyệt kiểm kê & hàng mẫu `[S]`; thu hồi khuyến mãi cấn trừ PO; theo dõi công nợ `AR Aging`, `P&L`, `Cash Flow`; xuất báo cáo Excel chuẩn (`RPT083`, `RPT057`, `RPT061`). | [CẦN ĐIỀN: Mã biên bản / Phụ lục D] |
| **Thủ kho, Điều phối vận tải & Tài xế giao hàng** *(ẩn danh)* | [CẦN ĐIỀN: Hình thức, số lượng người/phiếu, thời gian khảo sát] | Theo dõi 4 kho logic, sơ đồ 2D pallet và cảnh báo cận hạn FEFO; kiểm kê kho; xếp chuyến xe theo tải trọng và lộ trình tối ưu (CVRP); ghi nhận giao đủ/một phần/thất bại và đối soát COD nhanh. | [CẦN ĐIỀN: Mã biên bản / Phụ lục D] |
| **Nhân viên bán hàng & Chủ điểm bán B2B / Khách hàng** *(ẩn danh)* | [CẦN ĐIỀN: Hình thức, số lượng người/phiếu, thời gian khảo sát] | Quản lý tuyến bán hàng tuần (`MCP`); lên đơn nhanh thấy ngay tồn khả dụng và khuyến mãi; đăng ký tài khoản B2B kèm GPS để đặt hàng giá sỉ trực tuyến (`/shop`) và thanh toán VietQR/COD. | [CẦN ĐIỀN: Mã biên bản / Phụ lục D] |

- **Tổng hợp mẫu khảo sát:** [CẦN ĐIỀN: Tổng số bên liên quan thực tế ≥ 3 hoặc tổng số phiếu khảo sát ≥ 30, đảm bảo ẩn danh].

---

## 3. CÁC GIẢI PHÁP HIỆN CÓ VÀ KHOẢNG TRỐNG [TC1]

| Tiêu chí so sánh | Giải pháp A: MobiWork DMS | Giải pháp B: KiotViet / Sapo | Giải pháp C: Odoo Enterprise / SAP S/4HANA | Đề tài: **DMS-NPP TradeLedger** |
| :--- | :--- | :--- | :--- | :--- |
| **Quản lý đa NPP & phân cấp HO–NPP** | Hỗ trợ tốt quản lý đa NPP | Thiết kế cho chuỗi bán lẻ nội bộ, không có luồng HO–NPP | Hỗ trợ đầy đủ nhưng cấu hình rất phức tạp | Đa NPP (`distributorId`), cô lập dữ liệu NPP, HO duyệt PO 2 cấp, kiểm kê & tổng hợp hiệu suất |
| **Tồn kho 4 kho logic & phân bổ FEFO** | Quản lý lô/HSD mức cơ bản | Chủ yếu tồn tổng, thiếu giữ chỗ FEFO chặt chẽ qua 4 kho logic | Đầy đủ thông qua module WMS nâng cao | `StockLot` (NSX/HSD), 4 kho logic, giữ chỗ FEFO khi `ALLOCATED`, trừ thật khi `DELIVERED`, sổ cái bất biến |
| **Giao hàng 1 phần tự tính lại KM & COD** | Hỗ trợ đặt/giao hàng cơ bản | Trả hàng sau bán, thiếu đánh giá lại ngưỡng KM theo thực giao | Cần lập trình tùy biến sâu cho nghiệp vụ rớt hàng | Tự hoàn giữ chỗ hàng rớt, đánh giá lại 4 loại KM theo `deliveredQuantity`, đồng bộ COD & `RPT004/006` |
| **Thu hồi – bù trừ KM vào PO** | Ít hỗ trợ luồng claim cấn trừ PO | Không có | Cần phát triển module kế toán – mua hàng riêng | Có sẵn `PromotionClaim` gom đơn `PAID` (chống trùng), HO duyệt và cấn trừ tiền/hàng tặng vào `PO` |
| **Tối ưu tuyến giao xe (CVRP) & bản đồ** | Mạnh về GPS check-in NVBH | Không có bài toán VRP tải trọng | Phụ thuộc add-on/dịch vụ ngoài | Microservice `vrp-engine` (Google OR-Tools CVRP) + Leaflet/OSRM |
| **Cổng B2B/B2C & VietQR thời gian thực** | Chủ yếu qua app nội bộ | Có web B2C nhưng thiếu duyệt điểm bán B2B kèm GPS & giá sỉ | Nặng, tích hợp thanh toán nội địa phức tạp | Web Shop `/shop` tách `STORE` (-12%) & `CONSUMER`, đăng ký GPS 3 bước, thanh toán VietQR/PayOS & COD qua Socket.IO |
| **Chi phí & phù hợp NPP vừa/nhỏ VN** | Chi phí thuê bao user/tháng cao | Chi phí thấp nhưng thiếu nghiệp vụ phân phối FMCG | Chi phí bản quyền và triển khai rất cao | Mã nguồn kiểm soát hoàn toàn, tối ưu cho quy trình NPP FMCG Việt Nam |

**Khoảng trống mà đề tài giải quyết:**
Các phần mềm bán lẻ phổ thông chưa giải quyết được chuỗi nghiệp vụ đặc thù của kênh phân phối FMCG (tồn kho FEFO theo lô, duyệt PO 2 cấp, thu hồi – bù trừ khuyến mãi vào PO, tính lại KM & COD khi giao hàng rớt), trong khi các hệ thống DMS/ERP lớn có chi phí triển khai và tùy biến vượt khả năng của NPP vừa và nhỏ. **DMS-NPP TradeLedger** giải quyết khoảng trống này bằng nền tảng web tích hợp cả hệ thống quản trị ERP đa NPP lẫn cổng đặt hàng B2B/B2C thanh toán VietQR.

---

## 4. MỤC TIÊU VÀ KPI NGHIỆP VỤ [TC1]

**Mục tiêu tổng quát:**
Xây dựng hoàn chỉnh hệ thống quản lý phân phối bán hàng đa Nhà phân phối (**DMS-NPP TradeLedger**) phục vụ ngành FMCG, kết nối Công ty chủ quản, Nhà phân phối và khách hàng trên cùng nền tảng; kiểm soát chặt tồn kho theo lô FEFO, tự động hóa xử lý đơn hàng – khuyến mãi – giao nhận tối ưu tuyến – đối soát COD và cung cấp báo cáo tài chính/vận hành chuẩn xác.

| Mã | KPI | Cách đo | Hiện trạng | Mục tiêu |
| :--- | :--- | :--- | :--- | :--- |
| **KPI-01** | Thời gian xử lý trọn vòng một đơn bán hàng (tạo SO → giữ chỗ FEFO → gán chuyến xe) | Bấm giờ thao tác thực tế trên giao diện từ lúc lập đơn đến khi phân bổ xong vào chuyến xe | [CẦN ĐIỀN: Số phút theo khảo sát] | **≤ 3 phút / đơn** (giảm ≥ 50% so với thủ công) |
| **KPI-02** | Tỷ lệ chính xác tồn kho theo lô & tuân thủ thứ tự FEFO | Kiểm tra đối chiếu sổ cái tồn kho và thứ tự `expiryDate ASC` trong test tự động & kiểm kê | [CẦN ĐIỀN: Tỷ lệ sai lệch hiện trạng] | **≥ 99% chính xác**, 0 ca phân bổ sai FEFO |
| **KPI-03** | Thời gian tính lại khuyến mãi & đối soát COD cho chuyến giao một phần | Đo thời gian từ khi nhập số lượng rớt hàng đến khi hệ thống cập nhật xong hóa đơn/COD/`RPT004/006` | [CẦN ĐIỀN: Thời gian đối soát hiện trạng] | **≤ 2 phút / chuyến** (tự động hóa 100%) |
| **KPI-04** | Thời gian tổng hợp và xuất báo cáo (`RPT083`, `RPT057`, `RPT061`, `P&L`, `AR Aging`) | Đo thời gian phản hồi xuất file `.xlsx` trên hệ thống Staging | [CẦN ĐIỀN: Thời gian tổng hợp Excel hiện trạng] | **≤ 10 giây / báo cáo** |
| **KPI-05** | Tỷ lệ hoàn thành tác vụ và mức độ hài lòng người dùng mục tiêu | Thực nghiệm kịch bản người dùng mục tiêu + bảng khảo sát SUS | Chưa có hệ thống thống nhất (N/A) | **Hoàn thành tác vụ ≥ 90%**, **điểm SUS ≥ 80** |

---

## 5. PHẠM VI ĐỀ TÀI [TC1, TC2.2]

- **Trong phạm vi (những phần sẽ làm — đối chiếu 15 modules NestJS, 57 models Prisma & Frontend React 19):**
  - `F-01` & `F-02`: Xác thực JWT kép, Single-Device Login qua Socket.IO, RBAC (5 vai trò, 38 quyền), quản trị người dùng, đa NPP, duyệt hồ sơ Web Shop, banner/SP & tài khoản VietQR.
  - `F-03`: Quản lý danh mục ngành hàng/sản phẩm & quy trình đề xuất/duyệt hàng mẫu `[S]`.
  - `F-04` & `F-05`: Quản lý kho WMS theo lô (NSX/HSD), 4 kho logic, sơ đồ 2D pallet, cảnh báo cận hạn FEFO, điều chỉnh/tách lô, điều chuyển kho, sổ cái bất biến và kiểm kê kho định kỳ.
  - `F-06`: Đơn đặt hàng mua (`PO`) duyệt 2 cấp (hỗ trợ cấn trừ KM, đề xuất bổ sung hàng) và Nhập kho Inbound (`D+3`).
  - `F-07`: Đơn bán hàng (`SO` kèm giữ chỗ FEFO & kiểm tra thiếu tồn `RPT005`), Đổi trả hàng và Hóa đơn – Công nợ phải thu (`AR`).
  - `F-08`: Khuyến mãi 4 loại (`PERCENTAGE`, `COMBO`, `BUY_N_GET_M`, `INVOICE_DISCOUNT`), công văn KM và Thu hồi – Bù trừ khuyến mãi (`PromotionClaim`).
  - `F-09` & `F-10`: Điều phối giao hàng Outbound, tối ưu lộ trình CVRP (`vrp-engine` Google OR-Tools + Leaflet/OSRM), giao hàng một phần tính lại KM & COD, in `RPT002/004/006`, lịch tuyến bán hàng (`MCP`), Gantt vận hành & thông báo real-time.
  - `F-11`: Báo cáo vận hành & tài chính đa NPP (`RPT083` Excel mẫu chuẩn, `RPT005`, `RPT057`, `RPT061`, `RPT084 AR Aging`, `P&L`, `Cash Flow`, hiệu suất đa NPP).
  - `F-12`: Cổng Web Shop B2B/B2C (`/shop`), đăng ký 3 bước kèm GPS & Cloudinary, giá sỉ `STORE` (-12%), giỏ hàng áp KM & thanh toán COD / VietQR (PayOS Sandbox).
- **Ngoài phạm vi (những phần không làm):**
  - Không xây dựng ứng dụng di động gốc (Native iOS/Android); sử dụng giao diện Web đáp ứng trên trình duyệt.
  - Không tích hợp kết nối trực tiếp Tổng cục Thuế để phát hành hóa đơn điện tử hay hạch toán kế toán thuế trọn bộ theo Thông tư 200/133.
  - Thanh toán VietQR/PayOS dừng ở luồng tạo QR và webhook kiểm thử/Sandbox, không ký hợp đồng thương mại trực tiếp với cổng thanh toán thật.
  - Không triển khai mô hình học sâu (Deep Learning) dự báo nhu cầu dữ liệu lớn.

---

## 6. PHƯƠNG PHÁP THỰC HIỆN VÀ CÔNG NGHỆ DỰ KIẾN [TC2.1]

**Quy trình & công cụ:** Phát triển lặp theo Sprint (1–2 tuần/Sprint), quản lý mã nguồn trên GitHub theo nhánh tính năng và Pull Request có review chéo, tự động hóa kiểm tra chất lượng và triển khai qua GitHub Actions, báo cáo GVHD định kỳ hàng tuần qua Mẫu 4C.

| Thành phần | Công nghệ | Lý do lựa chọn | Phương án đã cân nhắc |
| :--- | :--- | :--- | :--- |
| **Backend API** | **NestJS v11 + TypeScript 5.9** (Express v5, `class-validator`) | Kiến trúc module phân lớp chặt chẽ (`Controller–Service–Repository`), hỗ trợ DI, Guards phân quyền tập trung, WebSocket và Unit Test Jest chuẩn hóa | Express JS thuần *(đã dùng ở bản khởi tạo `backend/server/` nhưng khó bảo trì và thiếu DI/Validation chuẩn hóa)* |
| **Cơ sở dữ liệu & ORM** | **MySQL 8 + Prisma v6.19.3** (57 models, 25 enums) | Giao dịch tài chính – kho hàng đòi hỏi tính toàn vẹn ACID chặt chẽ (`$transaction`) và schema tường minh bằng TypeScript | MongoDB *(không phù hợp cho giao dịch kế toán, công nợ và sổ cái kho nhiều quan hệ)*; TypeORM |
| **Frontend Web** | **React 19.2 + Vite 8.2 + Vanilla CSS** (`react-router-dom` v7, `recharts` v3, `leaflet` v5) | Tốc độ build nhanh, hệ sinh thái ổn định cho bảng dữ liệu, biểu đồ, bản đồ; Vanilla CSS tách từng file giúp kiểm soát chặt UI mật độ cao | Next.js *(không cần SSR cho ERP nội bộ)*; Tailwind CSS *(tránh xung đột layout bảng ERP phức tạp)* |
| **Real-time** | **Socket.IO v4.8** | Đẩy thông báo tức thời, hỗ trợ Single-Device Login (`forceLogout`) và cập nhật trạng thái thanh toán VietQR theo thời gian thực | Polling HTTP *(tốn băng thông, độ trễ cao)*; SSE *(một chiều)* |
| **Tối ưu tuyến giao hàng** | **Python FastAPI + Google OR-Tools v9.11** (`vrp-engine`) + **OSRM** | Giải bài toán định tuyến xe có ràng buộc tải trọng (CVRP) chính xác và nhanh hơn thuật toán tham lam viết tay | Tự viết thuật toán Heuristic bằng JS *(độ tối ưu kém với nhiều điểm dừng)* |
| **CI/CD & Lưu trữ** | **GitHub Actions (7 chặng), Docker/GHCR, Render, Cloudinary** | Tự động hóa build, lint, test với MySQL service, quét secret, build Docker đa tầng, deploy Staging và hỗ trợ Rollback | Triển khai thủ công lên VPS *(khó kiểm soát hồi quy và rollback)* |
| **Kiểm thử & Linter** | **Jest 30, Playwright (API & E2E), ESLint 10, Oxlint, Gitleaks** | Bao phủ từ kiểm thử đơn vị, kiểm thử tích hợp/phân quyền API đến E2E giao diện trên Staging mà không tạo rác DB | Chỉ kiểm thử thủ công *(dễ sót hồi quy khi 12 phân hệ liên kết chéo)* |

---

## 7. SẢN PHẨM ĐẦU RA VÀ BỘ METRIC ĐÁNH GIÁ DỰ KIẾN [TC2.1–TC2.7]

**Sản phẩm đầu ra dự kiến:** Hệ thống **DMS-NPP TradeLedger** hoàn chỉnh gồm Backend NestJS (15 modules), CSDL MySQL (57 bảng, 25 enum), Frontend React 19 (ERP Quản trị + Web Shop B2B/B2C), microservice `vrp-engine`, pipeline CI/CD 7 chặng triển khai công khai trên Staging Render, bộ Unit Test Jest & 12 batches Playwright Automation cùng bộ tài liệu đặc tả – kiểm thử – báo cáo học thuật.

| Tiêu chí | Metric | Ngưỡng tham chiếu (Mức 5) | Ngưỡng dự kiến |
| :--- | :--- | :--- | :--- |
| TC2.1 | Tỷ lệ user story/use case có acceptance criteria | 100% | **100%** |
| TC2.1 | Số loại sơ đồ thiết kế | ≥ 4 | **≥ 4 loại** *(Use Case, ERD, Sequence, Architecture/Deployment)* |
| TC2.1 | Số yêu cầu phi chức năng có ràng buộc định lượng | ≥ 5 | **≥ 5 yêu cầu** |
| TC2.2 | Tỷ lệ chức năng cốt lõi đã cam kết hoạt động | 100% | **100%** *(12/12 chức năng `F-01..F-12`)* |
| TC2.2 | Môi trường sản phẩm đang chạy | Production có người dùng thật | **Staging công khai trên Render** *(kèm job CD Production duyệt thủ công)* |
| TC2.3 | AI Usage Log | Đủ các mục và đối chiếu được với lịch sử commit | **Đạt đủ, đối chiếu trực tiếp với `git log`** |
| TC2.4 | Số lỗi lint trên 1000 dòng mã | 0 | **0 lỗi** *(ESLint Backend + Oxlint Frontend)* |
| TC2.4 | Số issue Blocker/Critical từ phân tích tĩnh | 0 | **0 issue** |
| TC2.4 | Tỷ lệ mã trùng lặp | ≤ 3% | **≤ 3%** |
| TC2.4 | Tỷ lệ tuần có commit | ≥ 90% | **≥ 90%** |
| TC2.4 | Tỷ lệ thay đổi đi qua Pull Request có review | ≥ 90% | **≥ 90%** |
| TC2.4 | Số secret/khóa API lộ trong repository | 0 | **0** *(kiểm tra tự động bằng Gitleaks & `check-secrets.mjs`)* |
| TC2.5 | Độ phủ dòng lệnh của mô-đun cốt lõi | ≥ 70% | **≥ 70%** *(ngưỡng Jest khóa ≥ 70%, thực đo 93,99%)* |
| TC2.5 | Tỷ lệ test case được tự động hóa | ≥ 70% | **≥ 70%** *(11 spec Jest + 1.287 TC Playwright)* |
| TC2.5 | Tỷ lệ test pass ở lần chạy CI cuối cùng | 100% | **100%** |
| TC2.5 | Số defect Critical/Blocker còn tồn | 0 | **0** *(khi nghiệm thu bàn giao)* |
| TC2.5 | Số tầng kiểm thử đã triển khai | ≥ 4 | **4 tầng** *(Unit, API Integration/RBAC, E2E UI, Static/Security)* |
| TC2.6 | Số chặng trong pipeline | ≥ 6 | **7 chặng** *(Build, Lint, Test, Security, Docker, Deploy Staging, Deploy Production)* |
| TC2.6 | Tỷ lệ pipeline chạy thành công | ≥ 90% | **≥ 90%** |
| TC2.6 | Số lần triển khai tự động trong kỳ | ≥ 10 | **≥ 10 lần** |
| TC2.6 | Thời gian từ commit đến khi lên staging | ≤ 15 phút | **≤ 15 phút** |
| TC2.6 | Cơ chế giám sát sau triển khai | Monitoring và cảnh báo | **Health Check `/api/health` + Auto-rollback trong CD** |
| TC2.7 | Số người dùng thuộc nhóm mục tiêu | ≥ 10 | **≥ 10 người** |
| TC2.7 | Tỷ lệ hoàn thành tác vụ | ≥ 90% | **≥ 90%** |
| TC2.7 | Điểm SUS (hoặc CSAT/NPS tương đương) | ≥ 80 | **≥ 80 điểm** |
| TC2.7 | Số vòng cải tiến có đo lại trước – sau | ≥ 1 | **≥ 1 vòng cải tiến** |

---

## 8. KẾ HOẠCH SỬ DỤNG LLM/AGENTIC AI [TC2.3]

- ☑ **Có sử dụng.**
  - **Công cụ dự kiến:** Trợ lý AI hỗ trợ lập trình và kiểm thử tự động (*Antigravity, Codex/Cursor*) tích hợp cùng bộ kỹ năng dự án (`.agents/skills/`) và bộ quy tắc ràng buộc (`.agents/AGENTS.md`, `.cursorrules`).
  - **Phạm vi sử dụng:** Hỗ trợ rà soát đặc tả nghiệp vụ, sinh khung DTO/Unit Test Jest/Test Case Playwright, gợi ý tối ưu hóa truy vấn Prisma, kiểm tra lỗi lint/bảo mật và soạn thảo khung tài liệu kỹ thuật đối chiếu từ mã nguồn. **Không** giao toàn quyền quyết định logic tài chính/kho hoặc hợp nhất mã nguồn không qua kiểm tra.

**Quy trình kiểm soát đầu ra của AI:**
1. **Ràng buộc ngữ cảnh & quy tắc dự án:** Mọi mã sinh bởi AI phải tuân thủ bộ quy tắc trong `.agents/AGENTS.md` (ESM, dùng `PrismaService` singleton, lọc cô lập `distributorId`, không dùng `console.log`).
2. **Đối chiếu tài liệu chính thức & mã nguồn thực tế:** Kiểm tra API NestJS, Prisma schema và cấu trúc CSS/JSX với tài liệu chính thức của NestJS, Prisma, React và kiểm chứng lại trong `docs/01..05`.
3. **Kiểm tra chéo & chạy kiểm định tự động:** Toàn bộ thay đổi do AI hỗ trợ đều phải vượt qua `pnpm build`, `eslint`, `oxlint`, `jest --coverage` và kiểm thử trên Staging trước khi tạo/duyệt Pull Request.
4. **Bảo mật & chống rò rỉ dữ liệu nhạy cảm:** Tuyệt đối không đưa mật khẩu DB, khóa API, `JWT_SECRET` hay dữ liệu cá nhân thật vào prompt; chạy bắt buộc script `node .agents/skills/safe-git-commit/scripts/check-secrets.mjs --staged` trước mọi lệnh `git commit`.
5. **Ghi nhận AI Usage Log:** Mọi phiên hỗ trợ quan trọng được ghi chú lại mục đích, phạm vi sử dụng, kiểm chứng của sinh viên và đối chiếu với lịch sử commit trên GitHub.

---

## 9. PHÂN CÔNG CÔNG VIỆC [Quy trình Bước 2]

| Thành viên | Nhiệm vụ chính | Sản phẩm bàn giao | Tỷ lệ đóng góp dự kiến |
| :--- | :--- | :--- | :---: |
| **Nguyễn Phước Tài** | Kiến trúc NestJS + Prisma MySQL; Auth JWT/Single-Device; PO 2 cấp; Khuyến mãi & Thu hồi bù trừ; Giao nhận Outbound + tính lại KM/COD; Báo cáo tài chính đa NPP (`RPT002..084`, `P&L`, `Cash Flow`); Web Shop + VietQR + Cloudinary; `vrp-engine` OR-Tools; Docker & CI/CD 7 chặng | Backend lõi, `vrp-engine`, Web Shop & Báo cáo tài chính, Hệ thống CI/CD & môi trường Staging Render | [CẦN ĐIỀN: VD: 50%] |
| **Trình Văn Lưu** | Phân hệ Bán hàng (`SO`, gán chuyến nhanh); Tồn kho WMS & Kiểm kê (`InventoryCount`); Quy trình Thủ kho & Thông báo; Hàng mẫu `[S]`; Khởi tạo Khuyến mãi; Chuẩn hóa quy tắc & bảo mật mã nguồn (`check-secrets`, Oxlint/CVE/Jest teardown); Test Plan & 12 batches Playwright (`1.287` TCs API & E2E) | Phân hệ Bán hàng–Kho–Kiểm kê–Hàng mẫu, Chuẩn kiểm soát bảo mật & Toàn bộ bộ kiểm thử tự động Staging | [CẦN ĐIỀN: VD: 50%] |

---

## 10. KẾ HOẠCH THỰC HIỆN [Quy trình Bước 3]

| Tuần | Thời gian | Công việc | Sản phẩm, mốc | Người phụ trách |
| :---: | :--- | :--- | :--- | :--- |
| **1–2** | 14/08 – 28/08/2026 | Khảo sát nghiệp vụ FMCG, phỏng vấn các bên liên quan, phân tích giải pháp hiện có | Biên bản khảo sát (Phụ lục D), Đề cương Mẫu 4 | Cả nhóm |
| **3–4** | 29/08 – 11/09/2026 | Thiết kế kiến trúc, schema Prisma; xây dựng Bán hàng (`SO`), Đặt hàng (`PO`), giao diện workspace & Web Shop v1 | Kiến trúc tổng thể, SO/PO/Web Shop v1 | Nguyễn Phước Tài, Trình Văn Lưu |
| **5–6** | 12/09 – 25/09/2026 | Hoàn thiện phân hệ Chuyến xe vận chuyển, kiểm soát tải trọng/lô, chuẩn hóa CSDL ERP, dữ liệu 33+ SKU | Module Delivery Trip, CSDL chuẩn hóa | Nguyễn Phước Tài, Trình Văn Lưu |
| **7–8** | 26/09 – 09/10/2026 | Auth JWT kép + Single-Device Login Socket.IO; Tồn kho – Kiểm kê kho; **Ký Mẫu 4B trước mốc 50% thời gian** | Auth/RBAC, Stocktake & **Mốc 50%: Ký Mẫu 4B** (`[CẦN ĐIỀN]`) | Cả nhóm |
| **9–10** | 10/10 – 25/10/2026 | Quy trình Hàng mẫu `[S]`, cập nhật trạng thái Tài xế, mở rộng quản trị Admin | Module Hàng mẫu `[S]`, trang Admin | Trình Văn Lưu, Nguyễn Phước Tài |
| **11–12** | 26/10 – 15/11/2026 | Phân hệ Tài chính, Lịch tuyến bán (`MCP`), 4 loại Khuyến mãi thương mại, bản đồ giao hàng | Sales Route, Promotion Engine, Bản đồ | Nguyễn Phước Tài, Trình Văn Lưu |
| **13–14** | 16/11 – 29/11/2026 | Báo cáo (`RPT002..083`, `P&L`, `Cash Flow`, `AR Aging`), Thu hồi KM bù trừ PO, duyệt PO 2 cấp, giao hàng 1 phần | Đầy đủ 12 nhóm chức năng `F-01..F-12` | Nguyễn Phước Tài, Trình Văn Lưu |
| **15** | 30/11 – 06/12/2026 | Web Shop VietQR/Cloudinary, `vrp-engine` OR-Tools, CI/CD GitHub Actions + Docker/Render, Unit Test `>= 70%`, dọn Oxlint/CVE | Hệ thống chạy Staging, CI/CD xanh 100% | Nguyễn Phước Tài, Trình Văn Lưu |
| **16** | 07/12 – 12/12/2026 | Chạy 12 batches Playwright (`1.287` TCs) trên Staging, vá lỗi Auth/UI; **Thực nghiệm người dùng mục tiêu (SUS)** & vòng cải tiến | Bộ test 12 batches, **Mốc thực nghiệm người dùng** | Trình Văn Lưu, Nguyễn Phước Tài |
| **17** | 13/12 – [CẦN ĐIỀN] | Tổng hợp số liệu trước–sau cải tiến, hoàn thiện Chương 1–9, tài liệu tham khảo & slide bảo vệ | Báo cáo hoàn chỉnh & Slide | Cả nhóm |

*(Tần suất báo cáo tiến độ GVHD: tối thiểu 1 lần/tuần theo Mẫu 4C.)*

---

## 11. DỰ KIẾN BỐ CỤC BÁO CÁO

1. Chương 1. Đề cương đề tài
2. Chương 2. Cơ sở lý thuyết và công nghệ
3. Chương 3. Phân tích nghiệp vụ và đặc tả yêu cầu
4. Chương 4. Thiết kế hệ thống
5. Chương 5. Xây dựng sản phẩm và quản lý chất lượng mã nguồn
6. Chương 6. Kiểm thử phần mềm
7. Chương 7. Triển khai CI/CD và vận hành
8. Chương 8. Thực nghiệm với người dùng và cải tiến
9. Chương 9. Kết luận và hướng phát triển
10. Tài liệu tham khảo và phụ lục

---

## 12. TÀI LIỆU THAM KHẢO DỰ KIẾN [TC4]

- [1] K. Mysliwiec, *NestJS Documentation: A progressive Node.js framework*, NestJS, 2025. [Online]. Available: https://docs.nestjs.com/
- [2] Prisma Data, Inc., *Prisma ORM Documentation: Schema, Migrations, and Transactions*, Prisma, 2025. [Online]. Available: https://www.prisma.io/docs
- [3] Meta Open Source, *React Documentation (v19): Building User Interfaces*, React, 2025. [Online]. Available: https://react.dev/
- [4] Google Developers, *Google OR-Tools: Vehicle Routing Problem (CVRP) Guide*, Google, 2025. [Online]. Available: https://developers.google.com/optimization/routing/cvrp
- [5] P. Toth and D. Vigo, *Vehicle Routing: Problems, Methods, and Applications*, 2nd ed. Philadelphia, PA, USA: SIAM, 2014.
- [6] J. Brooke, "SUS: A 'quick and dirty' usability scale," in *Usability Evaluation in Industry*, P. W. Jordan, B. Thomas, B. A. Weerdmeester, and I. L. McClelland, Eds. London, U.K.: Taylor & Francis, 1996, pp. 189–194.
- [7] Microsoft, *Playwright Documentation: End-to-End & API Testing for Modern Web Apps*, Microsoft, 2025. [Online]. Available: https://playwright.dev/docs/intro
- [8] S. Chopra and P. Meindl, *Supply Chain Management: Strategy, Planning, and Operation*, 7th ed. Hoboken, NJ, USA: Pearson, 2019.

