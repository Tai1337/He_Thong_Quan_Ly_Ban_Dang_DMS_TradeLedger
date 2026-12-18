# CHƯƠNG 1. ĐỀ CƯƠNG ĐỀ TÀI

## 1.1. THÔNG TIN CHUNG CỦA ĐỀ TÀI

| Mục | Thông tin chi tiết |
| :--- | :--- |
| **Đơn vị đào tạo** | Trường Đại học Công nghệ Kỹ thuật TP. Hồ Chí Minh — Khoa Công nghệ Thông tin |
| **Tên đề tài (Tiếng Việt)** | Xây dựng Hệ thống Quản lý Phân phối Bán hàng Đa Nhà Phân Phối (DMS-NPP TradeLedger) cho Ngành Hàng Tiêu Dùng Nhanh |
| **Tên đề tài (Tiếng Anh)** | Design and Implementation of a Multi-Distributor Management System (DMS-NPP TradeLedger) for the Fast-Moving Consumer Goods Sector |
| **Mã đề tài trên hệ thống** | [CẦN ĐIỀN: Mã đề tài trên hệ thống quản lý đồ án] |
| **Loại đồ án** | Tiểu luận chuyên ngành |
| **Ngành, chuyên ngành** | [CẦN ĐIỀN: Ngành và chuyên ngành đào tạo] |
| **Giảng viên hướng dẫn** | [CẦN ĐIỀN: Học hàm/Học vị và Họ tên Giảng viên hướng dẫn] |
| **Thời gian thực hiện** | Tổng cộng 17 tuần theo lịch sử phát triển mã nguồn (14/08/2026 – 10/12/2026); thời gian chính thức theo học kỳ: [CẦN ĐIỀN: Từ ngày .../../2026 đến ngày .../../2026]; **Mốc 50% thời gian (hạn ký Mẫu 4B):** [CẦN ĐIỀN: Ngày .../../2026] |
| **Sinh viên thực hiện** | 1. **Nguyễn Phước Tài** — MSSV: [CẦN ĐIỀN: MSSV của Nguyễn Phước Tài] — Email: [CẦN ĐIỀN: Email của Nguyễn Phước Tài] *(Nhóm trưởng / Kiến trúc, Backend lõi, VRP, CI/CD)*<br>2. **Trình Văn Lưu** — MSSV: [CẦN ĐIỀN: MSSV của Trình Văn Lưu] — Email: [CẦN ĐIỀN: Email của Trình Văn Lưu] *(Phân hệ Kho–Kiểm kê–Bán hàng, Bảo mật & Kiểm thử tự động)* |
| **Repository mã nguồn** | `https://github.com/Tai1337/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger` |
| **Môi trường triển khai** | **Staging công khai (Render):** Frontend `https://dms-tradeledger-frontend-staging.onrender.com` \| Backend API `https://dms-tradeledger-backend-staging.onrender.com/api` *(kèm pipeline CD lên Production có bước phê duyệt thủ công và image container tại `ghcr.io/tai1337/dms-backend`)* |

*Bảng 1.1: Thông tin chung của đề tài.*

---

## 1.2. BỐI CẢNH VÀ TÍNH CẤP THIẾT

Trong chuỗi cung ứng ngành hàng tiêu dùng nhanh (FMCG — *Fast-Moving Consumer Goods*), Nhà phân phối (NPP) giữ vai trò cầu nối vận hành trực tiếp giữa Công ty chủ quản/Nhà sản xuất (Head Office — HO) và mạng lưới hàng trăm đến hàng nghìn điểm bán lẻ (tạp hóa, siêu thị mini, cửa hàng tiện lợi, kênh HORECA). Khác với mô hình bán lẻ thông thường, vận hành của một NPP ngành FMCG đối mặt đồng thời với nhiều áp lực đặc thù có tính liên kết chéo cao:

1. **Quản trị tồn kho theo lô, hạn sử dụng ngắn và nguyên tắc FEFO:** Hàng tiêu dùng nhanh (đặc biệt là thực phẩm, đồ uống, hóa mỹ phẩm) thường có vòng quay nhanh, nhiều lô nhập khác nhau về ngày sản xuất (NSX) và hạn sử dụng (HSD). Khi xác nhận đơn bán hàng, hệ thống phải phân bổ giữ chỗ theo đúng thứ tự hết hạn trước xuất trước (**FEFO** — *First Expired, First Out*), tách bạch tồn kho thực tế, tồn đang giữ chỗ và tồn khả dụng qua 4 kho logic, đồng thời cảnh báo sớm hàng cận hạn để tránh tổn thất hủy hàng.
2. **Độ phức tạp của giao hàng một phần, rớt hàng và đối soát COD:** Trên thực tế vận tải tuyến cuối, tài xế thường xuyên gặp trường hợp khách hàng chỉ nhận một phần số lượng đặt hoặc từ chối một phần đơn hàng (rớt hàng). Khi phát sinh hàng rớt, nếu quản lý rời rạc bằng giấy tờ hoặc bảng tính Excel, kế toán và thủ kho rất dễ sai lệch khi phải cùng lúc: (i) giải phóng phần tồn giữ chỗ của hàng rớt, (ii) **đánh giá lại điều kiện khuyến mãi** vì số lượng thực giao không còn đạt ngưỡng tặng quà/chiết khấu, và (iii) tính lại giá trị hóa đơn và tiền thu hộ **COD** trên các chứng từ giao nhận.
3. **Chuỗi khuyến mãi đa dạng và thu hồi – bù trừ công văn với HO:** Công ty chủ quản thường triển khai đồng thời nhiều hình thức khuyến mãi (giảm giá theo phần trăm, mua kèm combo, mua N tặng M, chiết khấu theo giá trị hóa đơn). Cuối kỳ, NPP phải tổng hợp các đơn đã hoàn tất thanh toán để lập hồ sơ thu hồi khuyến mãi (`PromotionClaim`) gửi HO phê duyệt và cấn trừ tiền mặt/hàng tặng vào đơn đặt hàng mua (`PO`) kế tiếp, đòi hỏi tính nhất quán tuyệt đối để không bị thu hồi trùng lặp.
4. **Nhu cầu tách biệt dữ liệu đa Nhà phân phối và đặt hàng trực tuyến B2B/B2C:** Công ty chủ quản cần điều phối tập trung (duyệt PO 2 cấp, duyệt kiểm kê kho, duyệt hàng mẫu, ban hành khuyến mãi, theo dõi doanh số và hiệu suất đa NPP) nhưng vẫn phải đảm bảo dữ liệu nghiệp vụ của từng NPP được cô lập chặt chẽ theo `distributorId`, đồng thời mở rộng kênh đặt hàng trực tuyến tự phục vụ cho các điểm bán B2B và khách cá nhân B2C kèm thanh toán điện tử.

Kết quả khảo sát sơ bộ các nhóm đối tượng tham gia chuỗi phân phối tại Mục 1.3 cho thấy: [CẦN ĐIỀN: Tóm tắt số liệu định lượng nổi bật từ kết quả khảo sát/phỏng vấn thực tế — ví dụ tỷ lệ đơn vị còn xử lý đơn/tồn kho/đối soát COD thủ công trên Excel, thời gian mất cho tổng hợp báo cáo RPT083/RPT057 và tỷ lệ sai sót khi giao hàng một phần]. Từ thực tiễn đó, việc phân tích, thiết kế và xây dựng hệ thống **DMS-NPP TradeLedger** là hết sức cấp thiết nhằm chuẩn hóa quy trình phân phối đa NPP trên một nền tảng thống nhất, minh bạch và đo lường được hiệu quả vận hành.

---

## 1.3. KHẢO SÁT NHU CẦU VÀ CÁC BÊN LIÊN QUAN

Nhằm thu thập yêu cầu sát với thực tiễn vận hành và đảm bảo chuẩn mực đầu vào của đề tài (khảo sát ít nhất 3 nhóm bên liên quan thực tế hoặc tối thiểu 30 phiếu khảo sát, ẩn danh thông tin cá nhân người tham gia), nhóm thực hiện đã xây dựng kế hoạch khảo sát đối với các vai trò trực tiếp tham gia quy trình phân phối FMCG:

| STT | Bên liên quan (ẩn danh) | Hình thức, số lượng & thời gian khảo sát | Nhu cầu nghiệp vụ chính được ghi nhận | Minh chứng (Phụ lục D) |
| :---: | :--- | :--- | :--- | :--- |
| 1 | **Ban quản lý / Kế toán NPP & Công ty chủ quản** *(Đại diện: [CẦN ĐIỀN: Mã ẩn danh, VD: QL-01, KT-01..])* | [CẦN ĐIỀN: Hình thức (phỏng vấn bán cấu trúc / khảo sát), số lượng người/phiếu, thời gian thực hiện] | - Theo dõi doanh số, công nợ phải thu (`AR Aging`), lợi nhuận gộp (`P&L`), dòng tiền theo từng NPP và toàn hệ thống.<br>- Lập & duyệt PO 2 cấp, thu hồi khuyến mãi cuối tháng để bù trừ vào PO, xuất báo cáo Excel chuẩn (`RPT083`, `RPT057`, `RPT061`).<br>- Kiểm soát chặt phân quyền theo `distributorId`. | [CẦN ĐIỀN: Mã biên bản / File minh chứng tại Phụ lục D] |
| 2 | **Thủ kho, Điều phối viên & Tài xế giao hàng** *(Đại diện: [CẦN ĐIỀN: Mã ẩn danh, VD: TK-01, TX-01..])* | [CẦN ĐIỀN: Hình thức, số lượng người/phiếu, thời gian thực hiện] | - Xuất kho đúng thứ tự FEFO, xem sơ đồ kho 2D và cảnh báo lô sắp hết hạn.<br>- Kiểm kê định kỳ nhanh, in biên bản đối chiếu chênh lệch.<br>- Điều phối chuyến xe theo tải trọng, tối ưu lộ trình trên bản đồ và cập nhật nhanh kết quả giao hàng đủ / giao một phần / thất bại cùng số tiền COD thực thu. | [CẦN ĐIỀN: Mã biên bản / File minh chứng tại Phụ lục D] |
| 3 | **Nhân viên bán hàng (NVBH) & Chủ điểm bán lẻ B2B / Khách hàng** *(Đại diện: [CẦN ĐIỀN: Mã ẩn danh, VD: BH-01, CH-01..])* | [CẦN ĐIỀN: Hình thức, số lượng người/phiếu, thời gian thực hiện] | - Lập tuyến bán hàng theo tuần (`MCP`), lên đơn nhanh, kiểm tra ngay lượng tồn khả dụng và khuyến mãi hợp lệ.<br>- Điểm bán B2B có thể tự đăng ký hồ sơ kèm vị trí GPS, xem giá sỉ ưu đãi và đặt hàng trực tuyến (`/shop`) kèm tra cứu trạng thái đơn & thanh toán VietQR/COD. | [CẦN ĐIỀN: Mã biên bản / File minh chứng tại Phụ lục D] |

*Bảng 1.2: Tổng hợp khảo sát nhu cầu các bên liên quan.*

> **Ghi chú tổng hợp khảo sát:** Tổng số mẫu khảo sát thu thập được: [CẦN ĐIỀN: Tổng số người phỏng vấn / tổng số phiếu khảo sát hợp lệ ≥ 30]. Toàn bộ biên bản phỏng vấn, bảng câu hỏi và dữ liệu tổng hợp đã được ẩn danh và lưu trữ tại Phụ lục D của báo cáo.

---

## 1.4. PHÂN TÍCH CÁC GIẢI PHÁP HIỆN CÓ

Nhóm thực hiện đối chiếu 3 nhóm giải pháp quản lý bán hàng và phân phối đang được sử dụng phổ biến tại Việt Nam với giải pháp đề xuất của đề tài dựa trên 7 tiêu chí nghiệp vụ và kỹ thuật cốt lõi:

| Tiêu chí so sánh | Giải pháp A: MobiWork DMS | Giải pháp B: KiotViet / Sapo | Giải pháp C: Odoo Enterprise / SAP S/4HANA | Đề tài: **DMS-NPP TradeLedger** |
| :--- | :--- | :--- | :--- | :--- |
| **Mô hình đa Nhà phân phối (Multi-NPP) & phân cấp HO–NPP** | Hỗ trợ tốt quản lý nhiều NPP trực thuộc | Chủ yếu cho chuỗi cửa hàng bán lẻ nội bộ, không thiết kế cho quan hệ HO–NPP độc lập | Hỗ trợ đa công ty/đa chi nhánh đầy đủ nhưng cấu hình rất phức tạp | Thiết kế gốc đa NPP (`distributorId`), cô lập dữ liệu NPP, HO duyệt PO 2 cấp, duyệt kiểm kê và tổng hợp hiệu suất đa NPP |
| **Quản lý tồn kho theo lô, HSD & phân bổ FEFO** | Có quản lý lô/hạn dùng ở mức cơ bản | Chủ yếu quản lý theo số lượng tổng; bản phổ thông hạn chế kiểm soát 4 kho logic + FEFO nghiêm ngặt | Hỗ trợ đầy đủ lô, số sê-ri và quy tắc FEFO qua module kho nâng cao | Quản lý chi tiết `StockLot` (NSX/HSD), 4 kho logic, giữ chỗ FEFO khi `ALLOCATED`, trừ tồn thực khi `DELIVERED` & sổ cái bất biến |
| **Giao hàng một phần tự tính lại Khuyến mãi & COD** | Xử lý đơn hàng và giao hàng cơ bản | Hỗ trợ trả hàng sau giao dịch nhưng thiếu động cơ đánh giá lại ngưỡng khuyến mãi tự động trên số thực giao | Phải tùy biến (customize) sâu bằng mã nguồn hoặc module bổ trợ mới xử lý được đặc thù rớt hàng VN | Tích hợp sẵn trong `DeliveryTripService`: tự hoàn giữ chỗ hàng rớt, tính lại 4 loại KM theo `deliveredQuantity` và đồng bộ lại `COD` + `RPT004/006` |
| **Thu hồi & bù trừ Khuyến mãi cuối tháng vào PO** | Hỗ trợ chính sách KM bán ra, ít hỗ trợ luồng claim cấn trừ vào PO với HO | Không có nghiệp vụ lập hồ sơ thu hồi khuyến mãi & cấn trừ PO | Cần lập trình mở rộng quy trình kế toán – mua hàng riêng | Có sẵn quy trình `PromotionClaim` (gom đơn `PAID`, mỗi đơn claim 1 lần, HO duyệt, cấn trừ tiền & hàng tặng trực tiếp vào `PO`) |
| **Tối ưu lộ trình giao xe (CVRP) & bản đồ** | Mạnh về giám sát vị trí nhân viên sales (GPS check-in) | Không tích hợp bài toán tối ưu tuyến xe tải trọng (CVRP) | Cần mua thêm plugin hoặc tích hợp dịch vụ bên thứ ba | Tích hợp microservice `vrp-engine` (Google OR-Tools CVRP) + bản đồ Leaflet & OSRM theo tải trọng xe |
| **Cổng đặt hàng B2B/B2C & VietQR thời gian thực** | Chủ yếu qua app nội bộ cho NVBH | Có web bán hàng B2C nhưng chưa tách luồng duyệt điểm bán B2B kèm GPS & giá sỉ riêng | Có eCommerce module nhưng nặng, triển khai cổng VietQR nội địa tốn công tích hợp | Tích hợp sẵn Web Shop (`/shop`), phân biệt `STORE` (-12% giá sỉ) và `CONSUMER`, đăng ký 3 bước kèm GPS, thanh toán VietQR/PayOS & COD qua Socket.IO |
| **Chi phí triển khai & mức độ phù hợp với NPP vừa/nhỏ** | Chi phí thuê bao theo user/tháng khá cao cho NPP quy mô nhỏ | Chi phí thấp, dễ dùng nhưng thiếu chiều sâu nghiệp vụ phân phối FMCG | Chi phí bản quyền, tư vấn triển khai và bảo trì rất lớn | Kiến trúc mở (NestJS + React + MySQL + Docker), giao diện thuần Việt, tối ưu cho quy trình phân phối FMCG tại VN |

*Bảng 1.3: So sánh các giải pháp hiện có và đề tài DMS-NPP TradeLedger.*

**Khoảng trống mà đề tài giải quyết:**
Qua phân tích đối chiếu ở Bảng 1.3, thị trường hiện có sự phân tách rõ rệt: các phần mềm bán lẻ phổ thông (*KiotViet, Sapo*) dễ tiếp cận về chi phí nhưng thiếu hẳn các nghiệp vụ đặc thù của kênh phân phối FMCG như giữ chỗ tồn kho FEFO qua 4 kho logic, duyệt PO 2 cấp, thu hồi – bù trừ khuyến mãi vào PO và tính lại khuyến mãi khi giao hàng rớt; ngược lại, các bộ ERP lớn (*Odoo Enterprise, SAP S/4HANA*) hoặc giải pháp chuyên biệt (*MobiWork DMS*) có chi phí đầu tư, tùy biến và vận hành quá cao đối với các Nhà phân phối vừa và nhỏ. Đề tài **DMS-NPP TradeLedger** lấp đầy khoảng trống này bằng một nền tảng hợp nhất: vừa đáp ứng chiều sâu nghiệp vụ phân phối khép kín (Kho FEFO – Bán hàng – Khuyến mãi & Bù trừ – Logistics CVRP/OSRM – Báo cáo tài chính đa NPP), vừa cung cấp cổng đặt hàng B2B/B2C trực tuyến tích hợp VietQR với chi phí triển khai hợp lý trên nền công nghệ web hiện đại.

---

## 1.5. MỤC TIÊU VÀ KPI NGHIỆP VỤ

### Mục tiêu tổng quát
Nghiên cứu quy trình phân phối hàng tiêu dùng nhanh và thiết kế, xây dựng hoàn chỉnh hệ thống quản lý phân phối bán hàng đa Nhà phân phối (**DMS-NPP TradeLedger**), tích hợp đồng bộ Website quản trị vận hành ERP (cho Công ty chủ quản và 4 nhóm nhân sự tại NPP) với Cổng đặt hàng trực tuyến B2B/B2C (`/shop`), giúp chuẩn hóa kiểm soát tồn kho theo lô FEFO, tự động hóa khuyến mãi – giao nhận – đối soát COD và cung cấp báo cáo tài chính/vận hành theo thời gian thực.

### Bộ KPI nghiệp vụ định lượng

| Mã | Tên KPI | Cách đo lường | Hiện trạng (trước hệ thống) | Mục tiêu cam kết |
| :---: | :--- | :--- | :--- | :--- |
| **KPI-01** | Thời gian xử lý trọn vòng một đơn bán hàng | Đo tổng thời gian từ khi tạo đơn bán hàng (`SO`), phân bổ lô FEFO (`ALLOCATED`) đến khi gán xong vào chuyến xe giao hàng | [CẦN ĐIỀN: Thời gian xử lý đơn trung bình hiện tại theo khảo sát] | **≤ 3 phút / đơn** *(giảm tối thiểu 50% so với quy trình thủ công)* |
| **KPI-02** | Tỷ lệ chính xác tồn kho theo lô & tuân thủ FEFO | Đối chiếu tồn thực tế/tồn giữ chỗ trên sổ cái và kiểm tra thứ tự `expiryDate ASC` qua automated test & dữ liệu kiểm kê | [CẦN ĐIỀN: Tỷ lệ sai lệch tồn kho / xuất sai lô hiện tại theo khảo sát] | **≥ 99% chính xác**, **0 ca** phân bổ sai thứ tự FEFO hoặc âm tồn khả dụng trên hệ thống |
| **KPI-03** | Thời gian tính lại khuyến mãi & đối soát COD khi giao một phần | Đo thời gian từ lúc nhập số lượng thực giao/rớt hàng đến khi hệ thống xuất lại `Invoice`, `COD` và bảng kê `RPT004/RPT006` | [CẦN ĐIỀN: Thời gian đối soát thủ công mỗi chuyến hàng rớt theo khảo sát] | **≤ 2 phút / chuyến** *(tự động hóa 100% phép tính lại khuyến mãi & COD)* |
| **KPI-04** | Thời gian tổng hợp và xuất báo cáo vận hành – tài chính | Đo thời gian truy vấn & xuất file Excel `.xlsx` (`RPT083`, `RPT005`, `RPT057`, `RPT061`, `RPT084`, `P&L`) trên dữ liệu chuẩn hóa | [CẦN ĐIỀN: Thời gian tổng hợp báo cáo thủ công hiện tại theo khảo sát] | **≤ 10 giây / báo cáo** |
| **KPI-05** | Tỷ lệ hoàn thành tác vụ và mức độ hài lòng người dùng | Đánh giá thực nghiệm trên nhóm người dùng mục tiêu thực hiện các kịch bản nghiệp vụ và khảo sát thang đo chuẩn hóa | Chưa có hệ thống thống nhất (N/A) | **Tỷ lệ hoàn thành tác vụ ≥ 90%** và **điểm SUS ≥ 80** *(theo bảng câu hỏi SUS)* |

*Bảng 1.4: Bộ KPI nghiệp vụ định lượng của đề tài.*

---

## 1.6. ĐỐI TƯỢNG VÀ PHẠM VI ĐỀ TÀI

### 1.6.1. Trong phạm vi (các chức năng đã thiết kế và triển khai trong mã nguồn)
Đối chiếu trực tiếp từ 15 module backend NestJS (`backend/src/modules/`), cơ sở dữ liệu Prisma MySQL (57 models, 25 enums), dịch vụ tối ưu tuyến `vrp-engine` và giao diện React 19 (`frontend/src/pages/`), hệ thống bao phủ các phân hệ cốt lõi sau:

1. **Xác thực, Phân quyền RBAC & Quản trị đa Nhà phân phối (`F-01`, `F-02`):** Đăng nhập JWT kép (Access Token + Refresh Token Rotation qua `httpOnly` cookie và Bearer header), cơ chế đăng nhập độc quyền trên một thiết bị (*Single-Device Login*) qua Socket.IO `EventsGateway`, phân quyền 5 vai trò nội bộ (`ADMIN`, `ACCOUNTANT`, `SALES`, `WAREHOUSE_KEEPER`, `DRIVER`) với 38 quyền chi tiết, quản trị người dùng, quản lý đa NPP (`distributorId`), duyệt hồ sơ khách hàng Web Shop, quản trị banner/sản phẩm hiển thị & cấu hình ngân hàng VietQR.
2. **Danh mục sản phẩm & Đề xuất hàng mẫu `[S]` (`F-03`):** Quản lý ngành hàng, sản phẩm, đơn vị tính, quy cách đóng gói và luồng đề xuất/duyệt sản phẩm mẫu `[S]` giữa NPP và `ADMIN`.
3. **Quản lý Kho bãi WMS & Kiểm kê kho (`F-04`, `F-05`):** Theo dõi tồn kho chi tiết theo từng lô (`StockLot` gồm NSX, HSD, trạng thái lô), tách bạch 4 kho logic và sơ đồ kho 2D dạng pallet, cảnh báo hàng cận hạn FEFO, điều chỉnh/tách lô, điều chuyển kho, đề xuất đặt hàng bổ sung, ghi sổ cái kho bất biến (`InventoryTransaction`) và quy trình Kiểm kê định kỳ (`DRAFT → WAITING_APPROVAL → COMPLETED/REJECTED`) có đối chiếu chênh lệch và in biên bản A4.
4. **Đơn đặt hàng mua `PO` & Nhập kho Inbound (`F-06`):** Lập PO, áp dụng cấn trừ tiền mặt và hàng tặng từ phiếu thu hồi khuyến mãi đã duyệt, luồng phê duyệt PO 2 cấp bởi `ADMIN` (duyệt hoặc từ chối kèm lý do) và nhập kho theo chuyến xe `INBOUND D+3` cập nhật trực tiếp `StockLot`.
5. **Đơn bán hàng `SO`, Đổi trả hàng & Hóa đơn/Công nợ `AR` (`F-07`):** Tạo và quản lý vòng đời đơn bán hàng (`PENDING → SUBMITTED → ALLOCATED → SHIPPED → DELIVERED / DELIVERY_FAILED → INVOICED → PAID / CANCELLED`), kiểm tra thiếu tồn `RPT005`, phân bổ giữ chỗ FEFO tự động, đổi trả hàng bán và quản lý hóa đơn/thu tiền công nợ phải thu (`AR`).
6. **Khuyến mãi thương mại & Thu hồi – Bù trừ khuyến mãi (`F-08`):** Hỗ trợ 4 loại hình khuyến mãi (`PERCENTAGE`, `COMBO`, `BUY_N_GET_M`, `INVOICE_DISCOUNT`), động cơ đánh giá khuyến mãi tự động kèm gợi ý mua thêm (`upsellHints`), công văn khuyến mãi, tạo khuyến mãi tự động theo tồn kho/mục tiêu và quy trình gom đơn `PAID` lập hồ sơ thu hồi khuyến mãi (`PromotionClaim`) cuối tháng để bù trừ vào PO.
7. **Giao nhận Outbound, Tối ưu tuyến CVRP & Tuyến bán hàng (`F-09`, `F-10`):** Tạo chuyến xe giao hàng, kiểm soát tải trọng xe, kết nối microservice `vrp-engine` (FastAPI + Google OR-Tools) và bản đồ Leaflet/OSRM để tối ưu thứ tự điểm giao, xác nhận giao đủ/một phần/thất bại kèm tính lại khuyến mãi và COD, in chứng từ `RPT002`, `RPT004`, `RPT006`, quản lý tuyến bán hàng tuần (`MCP`), biểu đồ tiến độ (`Gantt`) và thông báo thời gian thực.
8. **Báo cáo Vận hành & Tài chính đa NPP (`F-11`):** Báo cáo tồn kho theo lô `RPT083` xuất file Excel `.xlsx` theo biểu mẫu chuẩn, báo cáo doanh số `RPT005`, `RPT057`, `RPT061`, tuổi nợ `RPT084 AR Aging`, kết quả kinh doanh `P&L`, dòng tiền `Cash Flow` và so sánh hiệu suất đa NPP kèm biểu đồ Recharts.
9. **Cổng Web Bán hàng B2B/B2C & Thanh toán trực tuyến (`F-12`):** Giao diện `/shop` cho điểm bán `STORE` (chiết khấu giá sỉ -12%) và khách lẻ `CONSUMER`, quy trình đăng ký 3 bước kèm ghim tọa độ bản đồ GPS & upload ảnh Cloudinary, giỏ hàng tính khuyến mãi theo thời gian thực, thanh toán **COD** hoặc **VietQR / PayOS** (kèm chế độ Sandbox mô phỏng webhook cập nhật Socket.IO).

### 1.6.2. Ngoài phạm vi (giới hạn phù hợp với quy mô 2 sinh viên)
- Không phát triển ứng dụng di động gốc (Native iOS/Android App) cho nhân viên bán hàng hoặc tài xế; toàn bộ người dùng tương tác qua giao diện Web ứng dụng đáp ứng (Responsive Web Application).
- Không tích hợp xuất hóa đơn điện tử kết nối trực tiếp tới Tổng cục Thuế hay các phần mềm kế toán hạch toán sổ cái chuẩn Thông tư 200/133 đầy đủ (như MISA, FAST).
- Thanh toán trực tuyến VietQR/PayOS vận hành trên luồng tạo mã VietQR và webhook Sandbox/kiểm thử; không ký kết hợp đồng thương mại trực tiếp với cổng thanh toán ngân hàng thật trong phạm vi đề tài học thuật.
- Không triển khai các mô hình học sâu (Deep Learning) dự báo nhu cầu tiêu dùng quy mô dữ liệu lớn (Big Data), mà dừng ở đề xuất đặt hàng bổ sung dựa trên ngưỡng tồn kho và nhu cầu lịch sử ngắn hạn.

---

## 1.7. PHƯƠNG PHÁP THỰC HIỆN

1. **Quy trình phát triển phần mềm:** Nhóm áp dụng mô hình **phát triển lặp tăng trưởng theo Sprint (Agile/Scrum rút gọn)**, chia theo từng phân hệ nghiệp vụ độc lập nhưng có điểm tích hợp rõ ràng (CSDL & Auth → Kho & Danh mục → Mua hàng & Nhập kho → Bán hàng & Hóa đơn → Khuyến mãi & Bù trừ → Giao nhận & VRP → Báo cáo tài chính → Web Shop B2B/B2C → Tự động hóa CI/CD & Kiểm thử Staging). Mỗi Sprint kéo dài 1–2 tuần, kết thúc bằng một bản build tích hợp chạy được trên nhánh chính.
2. **Quản lý công việc và Backlog:** Yêu cầu chức năng và lỗi phát hiện được phân rã theo từng phân hệ, đối chiếu với kế hoạch tuần và bộ tài liệu kỹ thuật trong `docs/`.
3. **Quy trình mã nguồn, Branch/PR & Code Review:** Quản lý mã nguồn tập trung trên GitHub (`main` là nhánh ổn định kích hoạt CD; các nhánh phát triển và kiểm thử gồm `Phan-he-ban-hang`, `phan-he-ton-kho`, `Trang-Quan-Ly`, `Module---Promotion--Khuyenmai`, `feat/wms-vrp-and-coverage`, `test`, `kiem-thu-tu-dong`), áp dụng Pull Request (`PR #1`..`PR #5`) có kiểm tra chéo giữa hai thành viên và kiểm tra tự động qua GitHub Actions (`CI`) trước khi hợp nhất. Trong quá trình làm việc có sử dụng trợ lý AI lập trình kèm bộ quy tắc kiểm soát nghiêm ngặt (`.agents/AGENTS.md`, `check-secrets.mjs`).
4. **Cơ chế làm việc với Giảng viên hướng dẫn:** Hai thành viên báo cáo tiến độ định kỳ với GVHD tối thiểu 1 lần/tuần thông qua biểu mẫu theo dõi (Mẫu 4C), chốt phạm vi và bộ metric tại Bản cam kết sản phẩm (Mẫu 4B) trước mốc 50% thời gian thực hiện và rà soát kết quả thực nghiệm người dùng trước khi hoàn thiện báo cáo.

---

## 1.8. SẢN PHẨM CAM KẾT VÀ BỘ METRIC ĐÁNH GIÁ

Sản phẩm cuối cùng của đề tài được cam kết cụ thể tại **Bản cam kết sản phẩm cuối cùng và bộ metric đánh giá (Mẫu 4B)** dự kiến ký xác nhận trước mốc **50% thời gian thực hiện** (`[CẦN ĐIỀN: Ngày ký Mẫu 4B]`), gồm **12 nhóm chức năng cốt lõi (`F-01` đến `F-12`)** đã liệt kê tại Mục 1.6.1 cùng môi trường chạy thử nghiệm công khai trên Render (`https://dms-tradeledger-frontend-staging.onrender.com`).

Bộ metric đánh giá chất lượng toàn diện theo 7 nhóm tiêu chí (`TC2.1` – `TC2.7`) được nhóm cam kết như sau:

| Tiêu chí | Metric đánh giá | Ngưỡng cam kết (Mức 5) | Nguồn minh chứng / Cách kiểm chứng |
| :---: | :--- | :--- | :--- |
| **TC2.1** | Tỷ lệ user story / use case có tiêu chí chấp nhận (Acceptance Criteria) | **100%** | Bảng đặc tả `F-01..F-12` (Mẫu 4B), Chương 3 SRS & `testing/test-cases/` |
| **TC2.1** | Số loại sơ đồ thiết kế hệ thống | **≥ 4 loại** *(Use Case, ERD 57 bảng, Sequence, Kiến trúc/Deployment)* | Chương 4 SDD & tài liệu `docs/01..05` |
| **TC2.1** | Số yêu cầu phi chức năng có ràng buộc định lượng | **≥ 5 yêu cầu** *(hiệu năng phản hồi, coverage, bảo mật secret, uptime/rollout, SUS)* | Chương 3 (NFR) & KPI-01..05 |
| **TC2.2** | Tỷ lệ chức năng cốt lõi đã cam kết hoạt động đúng trên môi trường triển khai | **100%** *(12/12 chức năng `F-01..F-12`)* | Giao diện Staging công khai & video/ảnh chụp kiểm thử |
| **TC2.2** | Môi trường sản phẩm đang chạy | **Staging công khai trên Render** *(sẵn sàng CD lên Production qua phê duyệt thủ công)* | URL Staging & workflow `.github/workflows/cd.yml` |
| **TC2.3** | Nhật ký sử dụng AI (*AI Usage Log*) | Đủ các mục sử dụng và đối chiếu được với lịch sử commit Git | Phụ lục AI Usage Log, `.agents/AGENTS.md` & `git log` (71 commits) |
| **TC2.4** | Số lỗi lint trên 1.000 dòng mã | **0 lỗi** *(ESLint ở Backend, Oxlint ở Frontend)* | Job `Lint` trong `.github/workflows/ci.yml` (`backend/eslint.config.mjs`, `frontend/.oxlintrc.json`) |
| **TC2.4** | Số issue Blocker/Critical từ phân tích tĩnh | **0 issue** | Báo cáo phân tích tĩnh / ESLint + Oxlint & log CI |
| **TC2.4** | Tỷ lệ mã trùng lặp | **≤ 3%** | Tái cấu trúc qua Repository/Helper dùng chung (`purchase-receiving.helper.ts`, `excel-generator.ts`) & kết quả đo [CẦN ĐIỀN: công cụ đo SonarQube/jscpd] |
| **TC2.4** | Tỷ lệ tuần có commit trong kỳ | **≥ 90%** | Thống kê lịch sử `git log` theo tuần trên GitHub |
| **TC2.4** | Tỷ lệ thay đổi đi qua Pull Request có review | **≥ 90%** | Lịch sử Pull Requests & review chéo giữa 2 thành viên trên GitHub |
| **TC2.4** | Số secret / khóa API lộ trong repository | **0** | Job `Security` chạy `Gitleaks` & `node .agents/skills/safe-git-commit/scripts/check-secrets.mjs --all` |
| **TC2.5** | Độ phủ dòng lệnh của các mô-đun cốt lõi (Unit Test) | **≥ 70%** | `backend/jest.config.mjs` khóa `coverageThreshold >= 70%`; đo thực tế trên 11 specs đạt **93,99%** dòng lệnh (`1.547/1.646` lines trong `backend/coverage/lcov.info`) |
| **TC2.5** | Tỷ lệ test case được tự động hóa | **≥ 70%** | 11 bộ Unit Test Jest + **1.287 test cases** Playwright (`testing/automation/` trên 12 batches) |
| **TC2.5** | Tỷ lệ test pass ở lần chạy CI cuối cùng | **100%** | Job `Test & Coverage (MySQL Service)` trong GitHub Actions CI |
| **TC2.5** | Số defect Critical/Blocker còn tồn khi nghiệm thu | **0 defect còn mở chưa xử lý** | Báo cáo kiểm thử `testing/reports/batch-001..012/` & nhật ký khắc phục lỗi |
| **TC2.5** | Số tầng kiểm thử đã triển khai | **≥ 4 tầng** *(Unit Test Jest, API Integration/RBAC Playwright, E2E UI Playwright, Static/Security Scan)* | `backend/src/**/*.spec.ts`, `testing/automation/playwright/tests/` (`api/` & `e2e/`), `.github/workflows/ci.yml` |
| **TC2.6** | Số chặng trong pipeline CI/CD | **≥ 6 chặng** *(thực tế: **7 chặng** — Build, Lint, Test+MySQL, Security, Docker GHCR, Deploy Staging+HealthCheck, Deploy Production)* | `.github/workflows/ci.yml`, `cd.yml`, `rollback.yml` |
| **TC2.6** | Tỷ lệ pipeline chạy thành công | **≥ 90%** | Lịch sử chạy GitHub Actions (`Actions` tab trên repo) |
| **TC2.6** | Số lần triển khai tự động trong kỳ | **≥ 10 lần** | Lịch sử GitHub Actions CD & deploy logs trên Render |
| **TC2.6** | Thời gian từ commit đến khi lên Staging | **≤ 15 phút** | Thời lượng thực thi workflow `ci.yml` + `cd.yml` |
| **TC2.6** | Cơ chế giám sát và phục hồi sau triển khai | **Có Health Check & Auto-Rollback** | Endpoint `/api/health` (`@nestjs/terminus`), bước `Verify Staging Health Check`, `Auto-rollback Staging` trong `cd.yml` & `rollback.yml` |
| **TC2.7** | Số người dùng thuộc nhóm mục tiêu tham gia thực nghiệm | **≥ 10 người** *(bao gồm nhân sự vận hành NPP & điểm bán/khách hàng)* | [CẦN ĐIỀN: Biên bản thực nghiệm người dùng — Chương 8 & Phụ lục] |
| **TC2.7** | Tỷ lệ hoàn thành tác vụ trong thực nghiệm | **≥ 90%** | [CẦN ĐIỀN: Bảng tổng hợp kết quả thực hiện kịch bản tác vụ của người dùng] |
| **TC2.7** | Điểm đánh giá khả năng sử dụng hệ thống (SUS) | **≥ 80 điểm** | [CẦN ĐIỀN: Kết quả khảo sát thang đo SUS trước và sau cải tiến] |
| **TC2.7** | Số vòng cải tiến có đo lại trước – sau | **≥ 1 vòng cải tiến** | [CẦN ĐIỀN: So sánh kết quả SUS/lỗi thao tác trước và sau cải tiến ở Chương 8] |

*Bảng 1.5: Bộ metric đánh giá cam kết theo các tiêu chí TC2.1–TC2.7.*

---

## 1.9. KẾ HOẠCH THỰC HIỆN VÀ PHÂN CÔNG CÔNG VIỆC

### 1.9.1. Kế hoạch thực hiện theo tuần (dự kiến 17 tuần đối chiếu theo tiến độ `git log`)

| Tuần | Mốc thời gian | Nội dung công việc chính | Sản phẩm / Mốc bàn giao | Người phụ trách |
| :---: | :--- | :--- | :--- | :--- |
| **1–2** | Tuần 1–2 *(14/08 – 28/08/2026)* | Khởi tạo repository, khảo sát nghiệp vụ phân phối FMCG, phỏng vấn bên liên quan, phân tích giải pháp hiện có và lập Đề cương đề tài (Mẫu 4) | Hoàn thành khảo sát (Phụ lục D), Đề cương Mẫu 4 & cấu trúc CSDL sơ bộ | Cả nhóm |
| **3–4** | Tuần 3–4 *(29/08 – 11/09/2026)* | Thiết kế kiến trúc hệ thống, mô hình CSDL Prisma MySQL; dựng khung Bán hàng (`SO`), Đặt hàng mua (`PO`), Giao diện workspace ERPNext & Cổng Web Shop đầu tiên (`R-` orders) | Kiến trúc tổng thể, schema Prisma, module Bán hàng, Đặt hàng PO & Web Shop v1 | Nguyễn Phước Tài, Trình Văn Lưu |
| **5–6** | Tuần 5–6 *(12/09 – 25/09/2026)* | Hoàn thiện phân hệ Chuyến xe vận chuyển, kiểm soát tải trọng/lô, điều phối giao nhanh nhiều đơn, chuẩn hóa CSDL ERP & index, bổ sung dữ liệu sản phẩm FMCG | Module Giao nhận (Delivery Trip), CSDL chuẩn hóa & dữ liệu mẫu 33+ SKU | Nguyễn Phước Tài, Trình Văn Lưu |
| **7–8** | Tuần 7–8 *(26/09 – 09/10/2026)* | Hoàn thiện xác thực JWT kép (`httpOnly` cookie), **Single-Device Login** qua Socket.IO; xây dựng phân hệ Tồn kho – Kiểm kê kho; **Chốt & ký Bản cam kết Mẫu 4B (trước mốc 50%)** | Module Auth/RBAC, Inventory/Stocktake & **Mốc 50%: Ký Mẫu 4B** (`[CẦN ĐIỀN: ngày ký]`) | Cả nhóm |
| **9–10** | Tuần 9–10 *(10/10 – 25/10/2026)* | Phát triển quy trình sản phẩm thử / hàng mẫu `[S]`, cập nhật trạng thái tài xế, mở rộng trang Quản trị Admin (người dùng, phân quyền, NPP) và điều chỉnh giao diện | Module Hàng mẫu `[S]`, giao diện Admin & cập nhật quy trình Tài xế | Trình Văn Lưu, Nguyễn Phước Tài |
| **11–12** | Tuần 11–12 *(26/10 – 15/11/2026)* | Phát triển phân hệ Tài chính, Lịch tuyến bán hàng tuần (`MCP`), khởi tạo & hoàn thiện **4 loại Khuyến mãi thương mại**, tích hợp tọa độ bản đồ giao hàng & đồng bộ tồn kho/kiểm kê | Module Sales Route, Promotion Engine, tích hợp SO–Khuyến mãi–Bản đồ | Nguyễn Phước Tài, Trình Văn Lưu |
| **13–14** | Tuần 13–14 *(16/11 – 29/11/2026)* | Hoàn thiện hệ thống báo cáo (`RPT002/004/006`, `RPT057`, `RPT061`, `RPT083`, `P&L`, `Cash Flow`, `AR Aging`), **Thu hồi & bù trừ Khuyến mãi**, duyệt PO 2 cấp, luồng Thủ kho–Thông báo, xử lý giao hàng 1 phần/hàng rớt | Đầy đủ 12 nhóm chức năng nghiệp vụ `F-01..F-12` trên hệ thống | Nguyễn Phước Tài, Trình Văn Lưu |
| **15** | Tuần 15 *(30/11 – 06/12/2026)* | Hoàn thiện B2B2C Web Shop + VietQR + Cloudinary; tách `.env` bảo mật; xây dựng `vrp-engine` (Google OR-Tools); thiết lập **CI/CD GitHub Actions (7 chặng) + Docker/Render**, viết Unit Test Jest (`> 70%`) và khắc phục toàn bộ cảnh báo Oxlint/CVE | Hệ thống chạy ổn định trên Staging Render, pipeline CI/CD xanh 100% | Nguyễn Phước Tài, Trình Văn Lưu |
| **16** | Tuần 16 *(07/12 – 12/12/2026)* | Xây dựng bộ **Kiểm thử tự động Playwright (12 batches = 1.287 TCs API & E2E)** trên Staging, vá lỗi Auth/UI phát hiện qua kiểm thử; thực hiện **thực nghiệm người dùng mục tiêu (SUS & tỷ lệ hoàn thành tác vụ)** + vòng cải tiến | Bộ test 12 batches, báo cáo lỗi `batch-001..012` & **Mốc thực nghiệm người dùng** (`[CẦN ĐIỀN: thời gian]`) | Trình Văn Lưu, Nguyễn Phước Tài |
| **17** | Tuần 17 *(13/12 – [CẦN ĐIỀN: ngày nộp])* | Phân tích kết quả thực nghiệm trước–sau cải tiến, tổng hợp minh chứng `TC1–TC4`, viết hoàn chỉnh báo cáo (Chương 1–9), rà soát định dạng và chuẩn bị bảo vệ | Báo cáo Tiểu luận chuyên ngành hoàn chỉnh & Slide trình bày | Cả nhóm |

*Bảng 1.6: Kế hoạch thực hiện đề tài theo tuần.*

### 1.9.2. Phân công công việc giữa các thành viên

| STT | Thành viên | Vai trò | Nhiệm vụ chính (đối chiếu từ lịch sử commit) | Sản phẩm bàn giao chính | Tỷ lệ đóng góp dự kiến |
| :---: | :--- | :--- | :--- | :--- | :---: |
| 1 | **Nguyễn Phước Tài** *(MSSV: [CẦN ĐIỀN])* | Nhóm trưởng / Full-stack & DevOps Lead | - Thiết kế kiến trúc tổng thể NestJS 11, chuẩn hóa CSDL Prisma MySQL (57 models, 25 enums).<br>- Phát triển Auth JWT/Single-Device Login, Đặt hàng mua (`PO` 2 cấp), Khuyến mãi & Thu hồi bù trừ, Điều phối giao nhận + tính lại KM/COD khi rớt hàng, hệ thống Báo cáo tài chính đa NPP (`RPT002..084`, `P&L`, `Cash Flow`), Web Shop B2B/B2C + VietQR/Cloudinary.<br>- Xây dựng microservice `vrp-engine` (Python FastAPI + Google OR-Tools), thiết lập Docker, GitHub Actions CI/CD/Rollback & triển khai Render. | Backend lõi NestJS, `vrp-engine`, Web Shop & Báo cáo tài chính, Pipeline CI/CD & môi trường Staging Render | [CẦN ĐIỀN: VD: 50% — chốt theo nhóm] |
| 2 | **Trình Văn Lưu** *(MSSV: [CẦN ĐIỀN])* | Backend/Frontend & QA Lead | - Phát triển Backend & Frontend phân hệ Bán hàng (`SO`, gán nhanh chuyến xe), Tồn kho & Kiểm kê kho (`InventoryCount`), Hàng mẫu (`[S]`), Quy trình Thủ kho & Thông báo, khởi tạo Khuyến mãi.<br>- Chuẩn hóa quy tắc lập trình (`.agents/AGENTS.md`), xử lý bảo mật `.env` (`safe-git-commit`), sửa các cảnh báo Oxlint/CVE/Jest teardown và lỗi Auth/UI.<br>- Xây dựng bộ Test Plan, Test Case và **12 batches kiểm thử tự động Playwright (1.287 TCs API & E2E)** trên Staging. | Phân hệ Bán hàng–Kho–Kiểm kê–Hàng mẫu, bộ quy chuẩn kiểm tra bảo mật mã nguồn & toàn bộ hồ sơ/mã kiểm thử tự động Playwright | [CẦN ĐIỀN: VD: 50% — chốt theo nhóm] |

*Bảng 1.7: Bảng phân công công việc trong nhóm.*

---

## 1.10. THEO DÕI TIẾN ĐỘ VÀ CÁC THAY ĐỔI SO VỚI ĐỀ CƯƠNG

Trong suốt quá trình thực hiện đề tài, nhóm thực hiện báo cáo tiến độ định kỳ cho Giảng viên hướng dẫn **tối thiểu 1 lần/tuần** thông qua Nhật ký tiến độ (Mẫu 4C) kèm liên kết commit trên GitHub và kết quả chạy pipeline CI/CD. Tổng số buổi báo cáo / họp hướng dẫn đã ghi nhận đến hiện tại: [CẦN ĐIỀN: Số buổi họp với GVHD].

Các điều chỉnh kỹ thuật và phạm vi phát sinh trong quá trình triển khai thực tế đều được ghi nhận minh bạch tại Bảng 1.8:

| Ngày | Nội dung thay đổi so với đề cương ban đầu | Lý do thay đổi | Người phê duyệt |
| :--- | :--- | :--- | :--- |
| 16/09/2026 | Chuyển đổi và chuẩn hóa backend từ Express JS thuần (`backend/server/`) sang kiến trúc phân lớp **NestJS 11 + TypeScript** (`backend/src/`), chuẩn hóa schema Prisma lên 49 rồi 57 models | Đảm bảo khả năng mở rộng, phân tách Controller–Service–Repository rõ ràng, hỗ trợ DTO validation, Global Guards và Unit Testing bằng Jest | [CẦN ĐIỀN: GVHD / Nhóm trưởng] |
| 03/12/2026 | Thiết lập bộ pipeline CI/CD đa chặng trên GitHub Actions (`ci.yml`, `cd.yml`, `rollback.yml`), bổ sung `vrp-engine` (Google OR-Tools) và gỡ bỏ module quản lý sản phẩm rời không cần thiết trên UI | Tự động hóa kiểm soát chất lượng (Build/Lint/Test/Security/HealthCheck), tối ưu lộ trình giao hàng CVRP thực tế và tập trung vào quy trình kho–bán hàng | [CẦN ĐIỀN: GVHD / Nhóm trưởng] |
| 09–10/12/2026 | Mở rộng kiểm thử tự động từ 59 TCs ban đầu lên **12 batches (1.287 Test Cases)** tách riêng 2 thư mục `api/` và `e2e/` trên Staging | Tăng độ phủ kịch bản hộp đen, hộp trắng, bảng quyết định, kiểm thử biên/lỗi, RBAC và cách ly đa NPP mà không làm biến đổi dữ liệu Staging | [CẦN ĐIỀN: GVHD / Nhóm trưởng] |
| [CẦN ĐIỀN: Ngày khác nếu có] | [CẦN ĐIỀN: Thay đổi bổ sung (nếu có)] | [CẦN ĐIỀN: Lý do] | [CẦN ĐIỀN: Người duyệt] |

*Bảng 1.8: Nhật ký theo dõi và điều chỉnh đề cương.*

---

## 1.11. BỐ CỤC CỦA BÁO CÁO

Ngoài Chương 1 trình bày đề cương, mục tiêu, phạm vi và kế hoạch tổng thể của đề tài, nội dung các chương tiếp theo của báo cáo được tổ chức như sau:

- **Chương 2. Cơ sở lý thuyết và công nghệ:** Trình bày cơ sở nghiệp vụ quản trị phân phối FMCG (tồn kho theo lô, nguyên tắc FEFO, bài toán định tuyến xe có tải trọng CVRP, thang đo trải nghiệm người dùng SUS) và phân tích lựa chọn bộ công nghệ (NestJS, Prisma/MySQL, React 19, Socket.IO, FastAPI/OR-Tools, Docker, Playwright).
- **Chương 3. Phân tích nghiệp vụ và đặc tả yêu cầu:** Mô tả chi tiết các tác nhân, biểu đồ Use Case, đặc tả luồng nghiệp vụ và quy tắc ràng buộc của 12 nhóm chức năng (`F-01..F-12`) kèm bộ tiêu chí chấp nhận (Acceptance Criteria) và các yêu cầu phi chức năng định lượng.
- **Chương 4. Thiết kế hệ thống:** Trình bày thiết kế kiến trúc phân lớp, thiết kế cơ sở dữ liệu quan hệ (ERD 57 bảng và 25 enum trong Prisma), các sơ đồ tuần tự (Sequence Diagram) cho các luồng giao dịch phức tạp (`SO–FEFO`, `Delivery–Rớt hàng–COD`, `PO–Claim bù trừ`, `Shop–VietQR`), và thiết kế giao diện người dùng.
- **Chương 5. Xây dựng sản phẩm và quản lý chất lượng mã nguồn:** Trình bày quá trình hiện thực các module Backend, Frontend và `vrp-engine`, áp dụng các mẫu thiết kế (Facade, Repository, Strategy, Guard Clause, Shared Transaction Helper), quản lý phiên bản Git/PR, áp dụng công cụ kiểm soát mã nguồn tĩnh (ESLint, Oxlint) và nhật ký kiểm soát AI (*AI Usage Log*).
- **Chương 6. Kiểm thử phần mềm:** Trình bày chiến lược kiểm thử 4 tầng, kết quả Unit Test với Jest (đạt độ phủ 93,99% dòng lệnh trên các service cốt lõi), kết quả kiểm thử tự động 1.287 kịch bản API & E2E Playwright trên 12 batches tại Staging, phân tích và khắc phục các lỗi phát hiện.
- **Chương 7. Triển khai CI/CD và vận hành:** Trình bày quy trình đóng gói Docker đa tầng, cấu hình 7 chặng pipeline CI/CD và cơ chế Rollback tự động/thủ công trên GitHub Actions, GitHub Container Registry (GHCR) và Render cùng cấu hình Health Check giám sát sau triển khai.
- **Chương 8. Thực nghiệm với người dùng và cải tiến:** Trình bày kịch bản thực nghiệm trên nhóm người dùng mục tiêu, đo lường các KPI nghiệp vụ, tỷ lệ hoàn thành tác vụ, điểm SUS trước và sau vòng cải tiến sản phẩm.
- **Chương 9. Kết luận và hướng phát triển:** Tổng kết các kết quả đạt được so với mục tiêu và bảng metric cam kết ở Chương 1, đánh giá hạn chế còn tồn tại và đề xuất hướng mở rộng hệ thống trong tương lai.
- **Tài liệu tham khảo và Phụ lục:** Danh mục tài liệu tham khảo chuẩn IEEE cùng các phụ lục minh chứng (Phụ lục khảo sát bên liên quan, Nhật ký AI, Nhật ký tiến độ Mẫu 4C, kết quả kiểm thử chi tiết).

