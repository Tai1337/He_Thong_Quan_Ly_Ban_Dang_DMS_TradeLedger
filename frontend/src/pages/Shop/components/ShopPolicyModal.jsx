import { useEffect, useState } from 'react';
import { FileText, ShieldCheck, Truck, X, Check } from 'lucide-react';
import './ShopPolicyModal.css';

const POLICY_TABS = [
  { id: 'terms', label: 'Điều khoản dịch vụ', icon: FileText },
  { id: 'privacy', label: 'Bảo mật & Dữ liệu cá nhân', icon: ShieldCheck },
  { id: 'shipping', label: 'Giao hàng & Đổi trả', icon: Truck },
];

export default function ShopPolicyModal({
  isOpen,
  initialTab = 'terms',
  onClose,
  onAccept,
  showAcceptAction = false,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    Promise.resolve().then(() => {
      if (active) setActiveTab(initialTab || 'terms');
    });
    return () => {
      active = false;
    };
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="sp-policy-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="sp-policy-modal" onClick={(e) => e.stopPropagation()}>
        <div className="sp-policy-header">
          <div>
            <h3>Chính sách &amp; Điều khoản TradeLedger Shop</h3>
            <p className="sp-policy-subtitle">
              Tài liệu học thuật mô phỏng tuân thủ quy định TMĐT &amp; Nghị định 13/2023/NĐ-CP
            </p>
          </div>
          <button
            type="button"
            className="sp-policy-close-btn"
            onClick={onClose}
            aria-label="Đóng cửa sổ chính sách"
          >
            <X size={18} />
          </button>
        </div>

        <div className="sp-policy-tabs" role="tablist">
          {POLICY_TABS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`sp-policy-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => setActiveTab(item.id)}
              >
                <Icon size={15} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="sp-policy-body">
          {activeTab === 'terms' && (
            <div className="sp-policy-content">
              <div className="sp-policy-notice">
                <strong>Lưu ý phạm vi:</strong> DMS-NPP TradeLedger là hệ thống mô phỏng phục vụ
                tiểu luận và khóa luận tốt nghiệp ngành Công nghệ Thông tin. Các điều khoản dưới đây
                được xây dựng theo khung quy định thương mại điện tử hiện hành tại Việt Nam.
              </div>

              <h4>1. Giới thiệu nền tảng &amp; Phạm vi áp dụng</h4>
              <p>
                Cổng đặt hàng TradeLedger Shop hỗ trợ kết nối giữa Nhà phân phối (NPP) hàng tiêu
                dùng nhanh (FMCG) với Cửa hàng / Đại lý (B2B) và Khách hàng cá nhân (B2C). Việc tạo
                tài khoản và sử dụng dịch vụ đồng nghĩa bạn đã đọc, hiểu và đồng ý với toàn bộ điều
                khoản này.
              </p>

              <h4>2. Đăng ký, Xác minh hồ sơ &amp; Bảo mật tài khoản</h4>
              <ul>
                <li>
                  Người dùng cam kết cung cấp thông tin trung thực, chính xác (số điện thoại, họ tên,
                  tên bảng hiệu/điểm bán, địa chỉ và tọa độ nhận hàng).
                </li>
                <li>
                  Tài khoản mới ở trạng thái <strong>Chờ duyệt</strong> và chỉ có thể đặt hàng sau
                  khi Quản trị viên NPP xác minh thông tin, địa chỉ và tọa độ GPS giao nhận.
                </li>
                <li>
                  Người dùng có trách nhiệm tự bảo mật mật khẩu đăng nhập và thông báo ngay cho bộ
                  phận hỗ trợ khi phát hiện truy cập trái phép.
                </li>
              </ul>

              <h4>3. Đặt hàng, Giá bán, Khuyến mãi &amp; Thanh toán</h4>
              <ul>
                <li>
                  Giá bán và chương trình khuyến mãi (chiết khấu bậc thang, hàng tặng 0đ) được áp
                  dụng theo nhóm tài khoản (B2B/B2C) và tồn kho khả dụng tại kho NPP phụ trách.
                </li>
                <li>
                  Hệ thống hỗ trợ thanh toán khi nhận hàng (COD) và chuyển khoản tự động qua mã
                  VietQR / SePay / PayOS (môi trường thử nghiệm học thuật).
                </li>
                <li>
                  Đơn hàng có thể bị từ chối hoặc điều chỉnh số lượng nếu sản phẩm không còn đủ tồn
                  kho thực tế theo nguyên tắc FEFO.
                </li>
              </ul>

              <h4>4. Quyền và nghĩa vụ các bên</h4>
              <ul>
                <li>
                  Người dùng không được lợi dụng nền tảng để tạo đơn ảo, cung cấp thông tin giả mạo
                  hoặc can thiệp trái phép vào dữ liệu hệ thống.
                </li>
                <li>
                  NPP có quyền tạm khóa hoặc từ chối duyệt tài khoản vi phạm điều khoản hoặc có dấu
                  hiệu gian lận.
                </li>
              </ul>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="sp-policy-content">
              <div className="sp-policy-notice">
                Nội dung này được trình bày theo định hướng tuân thủ{' '}
                <strong>Nghị định 13/2023/NĐ-CP</strong> về bảo vệ dữ liệu cá nhân (tại Việt Nam)
                trong phạm vi hệ thống khóa luận <strong>DMS-NPP TradeLedger</strong>.
              </div>

              <h4>1. Loại dữ liệu cá nhân &amp; định danh được thu thập</h4>
              <ul>
                <li>Thông tin liên hệ: Số điện thoại đăng nhập, SĐT phụ, địa chỉ email.</li>
                <li>
                  Thông tin định danh &amp; kinh doanh: Họ và tên, số CCCD/CMND (bắt buộc với tài
                  khoản Cửa hàng/Đại lý B2B), mã số thuế/GPKD (nếu có), ảnh mặt tiền cửa hàng.
                </li>
                <li>
                  Thông tin vị trí: Tỉnh/Thành, Quận/Huyện, Phường/Xã, số nhà/tên đường và tọa độ GPS
                  nhận hàng do người dùng chủ động ghim trên bản đồ.
                </li>
              </ul>

              <h4>2. Mục đích xử lý dữ liệu</h4>
              <ul>
                <li>Xác minh tính hợp lệ của hồ sơ điểm bán và tránh tạo trùng tài khoản.</li>
                <li>Phân bổ Nhà phân phối (NPP) gần nhất phục vụ giao hàng và chăm sóc đại lý.</li>
                <li>
                  Tối ưu lộ trình vận chuyển (OSRM/CVRP), liên hệ giao nhận và lập chứng từ/hóa đơn
                  đối soát.
                </li>
                <li>Gửi thông báo về trạng thái duyệt hồ sơ, đơn hàng và giao hàng.</li>
              </ul>

              <h4>3. Biện pháp bảo vệ &amp; Lưu trữ dữ liệu</h4>
              <ul>
                <li>
                  Mật khẩu được băm bảo mật một chiều (bcrypt); truy cập API được kiểm soát bằng
                  JWT, phân quyền theo vai trò (RBAC) và cách ly dữ liệu theo từng Nhà phân phối.
                </li>
                <li>
                  Hệ thống không mua bán hoặc chia sẻ dữ liệu cá nhân cho bên thứ ba ngoài mục đích
                  vận hành đơn hàng và yêu cầu hợp pháp của cơ quan nhà nước có thẩm quyền.
                </li>
                <li>
                  Dữ liệu chỉ được lưu trữ trong thời gian tài khoản còn hoạt động hoặc theo yêu cầu
                  lưu trữ chứng từ nghiệp vụ của đề tài/doanh nghiệp.
                </li>
              </ul>

              <h4>4. Quyền của chủ thể dữ liệu (NĐ 13/2023/NĐ-CP)</h4>
              <ul>
                <li>Quyền được biết và đồng ý trước khi dữ liệu cá nhân được thu thập, xử lý.</li>
                <li>Quyền truy cập, xem lại và yêu cầu chỉnh sửa thông tin hồ sơ không chính xác.</li>
                <li>
                  Quyền rút lại sự đồng ý, hạn chế xử lý hoặc yêu cầu khóa/xóa dữ liệu cá nhân bằng
                  cách liên hệ Quản trị viên NPP qua tổng đài hỗ trợ <strong>1900-8888</strong>.
                </li>
              </ul>
            </div>
          )}

          {activeTab === 'shipping' && (
            <div className="sp-policy-content">
              <h4>1. Nguyên tắc xuất kho FEFO &amp; Thời gian giao dự kiến</h4>
              <ul>
                <li>
                  Toàn bộ hàng hóa FMCG được phân bổ theo lô có hạn sử dụng gần nhất xuất trước
                  (<strong>FEFO — First Expired, First Out</strong>) và đảm bảo còn hạn sử dụng hợp
                  lệ khi rời kho.
                </li>
                <li>
                  Thời gian giao hàng dự kiến mặc định là <strong>D+1</strong> (ngày làm việc kế tiếp
                  sau khi đơn được xác nhận và xếp chuyến xe).
                </li>
              </ul>

              <h4>2. Kiểm đếm tại điểm giao hàng</h4>
              <ul>
                <li>
                  Khách hàng / chủ cửa hàng vui lòng kiểm tra đúng mã sản phẩm, số lượng thùng, tình
                  trạng bao bì và hạn sử dụng ngay khi tài xế giao hàng.
                </li>
                <li>
                  Hệ thống ghi nhận minh bạch 3 kết quả giao nhận: <strong>Giao đủ 100%</strong>,{' '}
                  <strong>Giao một phần</strong> (ghi nhận số lượng thực nhận và hàng rớt) hoặc{' '}
                  <strong>Giao thất bại</strong>.
                </li>
              </ul>

              <h4>3. Chính sách đổi trả &amp; Đối soát</h4>
              <ul>
                <li>
                  Hàng hóa bị móp méo, hư hỏng trong quá trình vận chuyển, giao sai mặt hàng hoặc
                  cận hạn ngoài cam kết sẽ được hỗ trợ lập phiếu đổi trả hàng điểm bán.
                </li>
                <li>
                  Đối với đơn giao một phần hoặc đã thanh toán chuyển khoản trước, phần giá trị hàng
                  rớt/đổi trả sẽ được Kế toán NPP đối soát và cập nhật công nợ/hoàn tiền theo chứng
                  từ thực tế.
                </li>
              </ul>
            </div>
          )}
        </div>

        <div className="sp-policy-footer">
          <button type="button" className="sp-policy-btn-secondary" onClick={onClose}>
            Đóng
          </button>
          {showAcceptAction && onAccept && (
            <button type="button" className="sp-policy-btn-primary" onClick={onAccept}>
              <Check size={15} />
              <span>Tôi đã đọc và đồng ý</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

