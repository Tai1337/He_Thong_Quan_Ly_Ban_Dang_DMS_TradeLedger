import { useState } from 'react';
import { Printer, Send, X } from 'lucide-react';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import './PromotionCircularPrintModal.css';

const formatDate = (val) => {
  if (!val) return '—';
  return new Date(val).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

const formatCurrency = (val) =>
  new Intl.NumberFormat('vi-VN').format(Math.round(Number(val || 0))) + ' đ';

const renderMechanismLines = (promo) => {
  if (!promo) return [];
  const type = promo.promotionType;
  if (type === 'PERCENTAGE') {
    const cfg = promo.percentageDiscount || promo.percentageConfig || {};
    const productRows = cfg.products || promo.itemTargets || [];
    const skus = productRows
      .map((t) => [t.product?.sku, t.product?.name].filter(Boolean).join(' - '))
      .filter(Boolean);
    return [
      `Hình thức: Giảm ${Number(cfg.discountPercent || 0)}% trên đơn giá sản phẩm.`,
      `Điều kiện số lượng tối thiểu: từ ${Number(cfg.minQuantity || 1)} sản phẩm trở lên.`,
      cfg.maxQuantityPerOrder ? `Giới hạn tối đa: ${Number(cfg.maxQuantityPerOrder)} sản phẩm/đơn.` : null,
      skus.length > 0 ? `Sản phẩm áp dụng: ${skus.join('; ')}.` : 'Áp dụng cho tất cả sản phẩm chỉ định.',
    ].filter(Boolean);
  }
  if (type === 'COMBO') {
    const cfg = promo.combo || promo.comboConfig || {};
    const comboRows = cfg.items || promo.comboItems || [];
    const items = comboRows.map(
      (ci) => `${ci.quantity} x ${ci.product?.name || ci.product?.sku || 'SKU'}`,
    );
    return [
      `Hình thức: Gói Combo giá ưu đãi cố định ${formatCurrency(cfg.comboPrice || 0)}.`,
      items.length > 0 ? `Thành phần gói Combo: ${items.join(' + ')}.` : null,
    ].filter(Boolean);
  }
  if (type === 'BUY_N_GET_M') {
    const cfg = promo.buyNGetM || promo.buyNGetMConfig || {};
    const buyQty = Number(cfg.buyQuantity || 0);
    const freeQty = Number(cfg.freeQuantity || 0);
    const itemPairs = cfg.items || promo.buyNGetMItems || [];
    const pairs = itemPairs.map(
      (pair) =>
        `Mua ${buyQty} ${pair.buyProduct?.name || pair.buyProduct?.sku || ''} → Tặng ${freeQty} ${pair.freeProduct?.name || pair.freeProduct?.sku || ''} (0đ)`,
    );
    return [
      'Hình thức: Tặng hàng khuyến mãi (FOC).',
      ...(pairs.length > 0 ? pairs : [`Mua ${buyQty} tặng ${freeQty}`]),
    ];
  }
  if (type === 'INVOICE_DISCOUNT') {
    const cfg = promo.invoiceDiscount || {};
    const discountPct = Number(cfg.discountPercent || 0);
    const benefit =
      discountPct > 0
        ? `Giảm ${discountPct}% tổng hóa đơn`
        : `Trừ trực tiếp ${formatCurrency(cfg.discountAmount || 0)}`;
    return [
      'Hình thức: Chiết khấu bậc thang theo tổng giá trị hóa đơn.',
      `Áp dụng cho đơn hàng từ ${formatCurrency(cfg.minOrderAmount || 0)}: ${benefit}.`,
    ];
  }
  return [];
};

const PromotionCircularPrintModal = ({
  isOpen,
  promotion,
  isAdmin = false,
  onSendCircular,
  sending = false,
  onClose,
}) => {
  const [fallbackDate] = useState(() => new Date());
  useEscapeKey(Boolean(isOpen && promotion), onClose);
  if (!isOpen || !promotion) return null;

  const isAllScope = promotion.scope === 'ALL' || !promotion.distributor;
  const recipientText = isAllScope
    ? 'Toàn bộ Hệ thống Đại lý Nhà Phân Phối (NPP) trực thuộc'
    : `Nhà Phân Phối ${promotion.distributor.code} — ${promotion.distributor.name}`;
  const mechanismLines = renderMechanismLines(promotion);

  return (
    <div className="cv-modal-backdrop" onClick={onClose}>
      <div className="cv-modal-shell" onClick={(e) => e.stopPropagation()}>
        <div className="cv-toolbar no-print">
          <div className="cv-toolbar-title">
            Công văn Chương trình Khuyến mãi: <strong>{promotion.circularCode || `#${promotion.id}`}</strong>
          </div>
          <div className="cv-toolbar-actions">
            {isAdmin && onSendCircular && (
              <button
                type="button"
                className="cv-btn-secondary"
                disabled={sending}
                onClick={() => onSendCircular(promotion)}
              >
                <Send size={14} />
                <span>{sending ? 'Đang gửi...' : promotion.circularSentAt ? 'Gửi lại Công văn' : 'Gửi Công văn tới NPP'}</span>
              </button>
            )}
            <button type="button" className="cv-btn-primary" onClick={() => window.print()}>
              <Printer size={14} />
              <span>In Công văn (A4)</span>
            </button>
            <button type="button" className="cv-btn-close" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="cv-sheet-viewport">
          <div className="cv-paper">
            <div className="cv-top-header">
              <div className="cv-company-col">
                <div className="cv-company-name">CÔNG TY CỔ PHẦN HÀNG TIÊU DÙNG MASAN</div>
                <div className="cv-dept-name">KHỐI TRADE MARKETING & QUẢN LÝ PHÂN PHỐI</div>
                <div className="cv-line-short" />
                <div className="cv-doc-no">
                  Số: <strong>{promotion.circularCode || `CV-KM-${promotion.id}`}</strong>
                </div>
              </div>
              <div className="cv-nation-col">
                <div className="cv-nation-title">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                <div className="cv-nation-sub">Độc lập - Tự do - Hạnh phúc</div>
                <div className="cv-line-short" />
                <div className="cv-doc-date">
                  Ngày ban hành: {formatDate(promotion.circularSentAt || promotion.createdAt || fallbackDate)}
                </div>
              </div>
            </div>

            <div className="cv-main-title">
              <h1>CÔNG VĂN THÔNG BÁO CHƯƠNG TRÌNH KHUYẾN MÃI</h1>
              <div className="cv-subject">V/v: Triển khai & hướng dẫn thu hồi chương trình "{promotion.name}"</div>
            </div>

            <div className="cv-recipient-box">
              <strong>Kính gửi:</strong> {recipientText}
            </div>

            <div className="cv-section">
              <h3>I. THÔNG TIN CHUNG CHƯƠNG TRÌNH</h3>
              <table className="cv-info-table">
                <tbody>
                  <tr>
                    <td className="cv-label">Tên chương trình:</td>
                    <td><strong>{promotion.name}</strong></td>
                  </tr>
                  <tr>
                    <td className="cv-label">Mã Công văn:</td>
                    <td>{promotion.circularCode || `CV-KM-${promotion.id}`}</td>
                  </tr>
                  <tr>
                    <td className="cv-label">Thời gian áp dụng:</td>
                    <td>
                      Từ ngày <strong>{formatDate(promotion.startDate)}</strong> đến hết ngày{' '}
                      <strong>{formatDate(promotion.endDate)}</strong>
                    </td>
                  </tr>
                  <tr>
                    <td className="cv-label">Phạm vi áp dụng:</td>
                    <td>{recipientText}</td>
                  </tr>
                  {promotion.description && (
                    <tr>
                      <td className="cv-label">Mô tả:</td>
                      <td>{promotion.description}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="cv-section">
              <h3>II. THỂ LỆ VÀ CƠ CHẾ TRẢ THƯỞNG</h3>
              <ul className="cv-rule-list">
                {mechanismLines.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>

            <div className="cv-section">
              <h3>III. QUY ĐỊNH THỰC HIỆN & THU HỒI KHUYẾN MÃI</h3>
              <ol className="cv-rule-list">
                <li>
                  Các Nhà Phân Phối (NPP) chịu trách nhiệm triển khai đúng mức chiết khấu / hàng tặng khuyến mãi cho các điểm bán (Cửa hàng) trong suốt thời gian hiệu lực của Công văn này.
                </li>
                <li>
                  Toàn bộ số tiền chiết khấu và hàng khuyến mãi (hàng tặng 0đ) NPP đã ứng trước để trả cho cửa hàng trong tháng sẽ được tổng hợp từ <strong>các đơn hàng đã đóng hoàn tất (trạng thái ĐÃ ĐÓNG / PAID)</strong>. Các đơn hàng chưa đóng, đang giao hoặc đã hủy không được tính vào hồ sơ thu hồi.
                </li>
                <li>
                  Thời hạn NPP lập và gửi Hồ sơ Thu hồi Khuyến mãi về Công ty Chủ quản: <strong>từ ngày 01 đến ngày 10 của tháng kế tiếp</strong>.
                </li>
                <li>
                  Sau khi Công ty Chủ quản phê duyệt Hồ sơ Thu hồi, giá trị tiền khuyến mãi và số lượng hàng khuyến mãi được duyệt sẽ được <strong>tự động bù trừ trực tiếp vào các Đơn đặt hàng mua (PO)</strong> của NPP.
                </li>
              </ol>
            </div>

            <div className="cv-signatures">
              <div className="cv-sign-col">
                <div className="cv-sign-title">ĐẠI DIỆN NHÀ PHÂN PHỐI</div>
                <div className="cv-sign-note">(Ký nhận & triển khai)</div>
              </div>
              <div className="cv-sign-col">
                <div className="cv-sign-title">TM. CÔNG TY CHỦ QUẢN (MASAN)</div>
                <div className="cv-sign-note">(Ký tên & đóng dấu)</div>
                <div className="cv-sign-stamp">ĐÃ BAN HÀNH ĐIỆN TỬ</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PromotionCircularPrintModal;
