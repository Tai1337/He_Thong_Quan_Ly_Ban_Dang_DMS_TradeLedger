import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  ArrowLeft,
  Banknote,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import ShopShell from './components/ShopShell';
import { useNotification } from '../../components/Common/NotificationContext';
import {
  getOrderPaymentInfo,
  regenerateOrderVietQr,
  simulateVietQrSandboxPaid,
} from '../../services/api';
import './ShopPayment.css';

const formatCurrency = (val) => `${new Intl.NumberFormat('vi-VN').format(Math.round(val || 0))} đ`;

function formatCountdown(ms) {
  if (ms <= 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function ShopPayment() {
  const { orderCode } = useParams();
  const { notify } = useNotification();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [remainingMs, setRemainingMs] = useState(0);

  const loadPayment = useCallback(async () => {
    try {
      const res = await getOrderPaymentInfo(orderCode);
      setData(res.data);
      setError('');
      if (res.data?.transaction?.expiredAt) {
        setRemainingMs(
          Math.max(0, new Date(res.data.transaction.expiredAt).getTime() - Date.now()),
        );
      }
    } catch (err) {
      setError(err.message || 'Không tìm thấy đơn hàng');
    } finally {
      setLoading(false);
    }
  }, [orderCode]);

  useEffect(() => {
    Promise.resolve().then(() => loadPayment());
  }, [loadPayment]);

  // Countdown timer for VietQR
  useEffect(() => {
    if (!data?.transaction?.expiredAt || data?.order?.paymentStatus === 'PAID') return undefined;
    const timer = setInterval(() => {
      const diff = Math.max(0, new Date(data.transaction.expiredAt).getTime() - Date.now());
      setRemainingMs(diff);
    }, 1000);
    return () => clearInterval(timer);
  }, [data?.transaction?.expiredAt, data?.order?.paymentStatus]);

  // Real-time Socket.IO confirmation listener
  useEffect(() => {
    if (!orderCode) return undefined;
    const socket = io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:3001');
    const subscribe = () => {
      socket.emit('payment:subscribe', { orderCode });
    };
    subscribe();
    socket.on('connect', subscribe);
    socket.on('payment:confirmed', (payload) => {
      if (payload?.orderCode === orderCode) {
        notify.success('Hệ thống đã nhận được thanh toán VietQR của bạn!');
        loadPayment();
      }
    });
    return () => {
      socket.disconnect();
    };
  }, [orderCode, loadPayment, notify]);

  const handleCopy = (key, value) => {
    if (!value) return;
    navigator.clipboard.writeText(String(value));
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const handleRegenerateQr = async () => {
    setRegenerating(true);
    try {
      const res = await regenerateOrderVietQr(orderCode);
      setData(res.data);
      notify.success('Đã tạo mã VietQR mới');
    } catch (err) {
      notify.error(err.message || 'Không thể tạo lại mã QR');
    } finally {
      setRegenerating(false);
    }
  };

  const handleSimulateSandbox = async () => {
    setSimulating(true);
    try {
      await simulateVietQrSandboxPaid(orderCode);
      await loadPayment();
      notify.success('Đã mô phỏng webhook VietQR thành công!');
    } catch (err) {
      notify.error(err.message || 'Giả lập thanh toán thất bại');
    } finally {
      setSimulating(false);
    }
  };

  const order = data?.order;
  const txn = data?.transaction;
  const isPaid = order?.paymentStatus === 'PAID' || txn?.status === 'PAID';
  const isVietQr = order?.paymentMethod === 'VIETQR';
  const isExpired = isVietQr && !isPaid && (txn?.status === 'EXPIRED' || (txn?.expiredAt && remainingMs === 0));

  return (
    <ShopShell>
      <div className="tl-shop-container shop-payment-page">
        <Link to="/shop/account" className="pay-back-link">
          <ArrowLeft size={15} />
          <span>Quay lại đơn hàng của tôi</span>
        </Link>

        {loading ? (
          <div className="pay-center-card">
            <Loader2 size={28} className="loc-spin" color="#0066da" />
            <p>Đang tải thông tin thanh toán đơn hàng...</p>
          </div>
        ) : error || !order ? (
          <div className="pay-center-card">
            <h2>{error || 'Không tìm thấy đơn hàng'}</h2>
            <Link to="/shop" className="tl-btn-primary">
              Về trang chủ cửa hàng
            </Link>
          </div>
        ) : (
          <div className="pay-layout-grid">
            {/* Left Payment Status / QR Stage */}
            <section className="pay-main-card">
              {isPaid ? (
                <div className="pay-success-box">
                  <div className="pay-success-badge">
                    <CheckCircle2 size={38} />
                  </div>
                  <h1>Thanh toán VietQR thành công!</h1>
                  <p>
                    Đơn hàng <strong>{order.orderCode}</strong> đã được tự động đối soát &amp; ghi
                    nhận thanh toán vào hệ thống DMS (tiền COD tài xế cần thu = <strong>0 đ</strong>).
                  </p>
                  <div className="pay-receipt-grid">
                    <div>
                      <span>Số tiền đã thanh toán</span>
                      <strong className="text-blue">{formatCurrency(txn?.amount || order.payableAmount)}</strong>
                    </div>
                    <div>
                      <span>Mã hóa đơn DMS</span>
                      <strong>{order.invoiceCode || 'Đang đồng bộ'}</strong>
                    </div>
                    <div>
                      <span>Mã giao dịch</span>
                      <strong>{txn?.providerTxnId || txn?.transactionCode}</strong>
                    </div>
                    <div>
                      <span>Thời gian xác nhận</span>
                      <strong>
                        {txn?.paidAt ? new Date(txn.paidAt).toLocaleString('vi-VN') : 'Vừa xong'}
                      </strong>
                    </div>
                  </div>
                  <div className="pay-success-actions">
                    <Link to="/shop/account" className="tl-btn-primary">
                      Theo dõi tiến độ giao hàng
                    </Link>
                    <Link to="/shop" className="tl-btn-outline">
                      Tiếp tục đặt hàng
                    </Link>
                  </div>
                </div>
              ) : isVietQr ? (
                <div className="pay-vietqr-panel">
                  <div className="vietqr-head">
                    <div>
                      <span className="vietqr-tag">
                        <QrCode size={14} /> VietQR 24/7 Tự động đối soát
                      </span>
                      <h1>Quét mã QR để thanh toán đơn {order.orderCode}</h1>
                    </div>
                    <div className={`vietqr-timer ${isExpired ? 'expired' : ''}`}>
                      <Clock size={15} />
                      <span>{isExpired ? 'Hết hạn' : formatCountdown(remainingMs)}</span>
                    </div>
                  </div>

                  <div className="vietqr-content-grid">
                    <div className="vietqr-code-box">
                      {txn?.qrImageUrl ? (
                        <img
                          src={txn.qrImageUrl}
                          alt={`Mã VietQR đơn ${order.orderCode}`}
                          className="vietqr-img"
                        />
                      ) : (
                        <div className="vietqr-fallback">Chưa tạo được mã QR</div>
                      )}
                      <div className="vietqr-live-status">
                        <Loader2 size={14} className="loc-spin" />
                        <span>Đang chờ hệ thống ngân hàng báo có tự động...</span>
                      </div>
                      {txn?.checkoutUrl && (
                        <a
                          href={txn.checkoutUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="tl-btn-outline"
                        >
                          <ExternalLink size={14} />
                          <span>Mở cổng PayOS</span>
                        </a>
                      )}
                    </div>

                    <div className="vietqr-details">
                      <div className="bank-info-row">
                        <span>Ngân hàng thụ hưởng</span>
                        <strong>{txn?.bankName || txn?.bankCode}</strong>
                      </div>
                      <div className="bank-info-row">
                        <span>Chủ tài khoản</span>
                        <strong>{txn?.bankAccountName}</strong>
                      </div>
                      <div className="bank-info-row">
                        <span>Số tài khoản</span>
                        <div className="copy-val-row">
                          <strong>{txn?.bankAccountNo}</strong>
                          <button
                            type="button"
                            onClick={() => handleCopy('acc', txn?.bankAccountNo)}
                          >
                            {copiedKey === 'acc' ? <Check size={13} /> : <Copy size={13} />}
                            <span>{copiedKey === 'acc' ? 'Đã chép' : 'Chép'}</span>
                          </button>
                        </div>
                      </div>
                      <div className="bank-info-row">
                        <span>Số tiền chính xác</span>
                        <div className="copy-val-row">
                          <strong className="text-blue">{formatCurrency(txn?.amount || order.payableAmount)}</strong>
                          <button
                            type="button"
                            onClick={() => handleCopy('amt', txn?.amount || order.payableAmount)}
                          >
                            {copiedKey === 'amt' ? <Check size={13} /> : <Copy size={13} />}
                            <span>{copiedKey === 'amt' ? 'Đã chép' : 'Chép'}</span>
                          </button>
                        </div>
                      </div>
                      <div className="bank-info-row highlight">
                        <span>Nội dung chuyển khoản (Bắt buộc giữ nguyên)</span>
                        <div className="copy-val-row">
                          <strong className="transfer-code">{txn?.transferContent}</strong>
                          <button
                            type="button"
                            onClick={() => handleCopy('memo', txn?.transferContent)}
                          >
                            {copiedKey === 'memo' ? <Check size={13} /> : <Copy size={13} />}
                            <span>{copiedKey === 'memo' ? 'Đã chép' : 'Chép'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="vietqr-btn-group">
                        <button type="button" className="tl-btn-outline" onClick={loadPayment}>
                          <RefreshCw size={14} />
                          <span>Kiểm tra trạng thái</span>
                        </button>
                        {isExpired && (
                          <button
                            type="button"
                            className="tl-btn-primary"
                            onClick={handleRegenerateQr}
                            disabled={regenerating}
                          >
                            {regenerating ? 'Đang tạo mới...' : 'Tạo lại mã QR'}
                          </button>
                        )}
                      </div>

                      {data?.sandboxEnabled && (
                        <div className="sandbox-panel">
                          <div className="sandbox-head">
                            <Sparkles size={15} />
                            <strong>Chế độ Sandbox / Test Webhook (Môi trường phát triển)</strong>
                          </div>
                          <p>
                            Chưa gắn tài khoản ngân hàng thật? Bấm nút bên dưới để mô phỏng webhook
                            SePay/PayOS báo tiền vào — hệ thống sẽ tự động tạo Invoice, Payment và
                            cập nhật màn hình này theo thời gian thực qua Socket.IO.
                          </p>
                          <button
                            type="button"
                            className="sandbox-trigger-btn"
                            onClick={handleSimulateSandbox}
                            disabled={simulating}
                          >
                            {simulating
                              ? 'Đang gửi webhook giả lập...'
                              : 'Giả lập chuyển khoản VietQR thành công'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="pay-cod-box">
                  <div className="pay-cod-badge">
                    <Banknote size={34} />
                  </div>
                  <h1>Đặt hàng COD thành công!</h1>
                  <p>
                    Đơn hàng <strong>{order.orderCode}</strong> đã được chuyển thẳng tới Nhà Phân
                    Phối <strong>{order.distributor?.name}</strong> để phân bổ lô FEFO và xếp chuyến
                    xe giao hàng.
                  </p>
                  <div className="pay-receipt-grid">
                    <div>
                      <span>Hình thức thanh toán</span>
                      <strong>COD — Thanh toán tiền mặt khi nhận hàng</strong>
                    </div>
                    <div>
                      <span>Số tiền dự kiến thanh toán</span>
                      <strong className="text-blue">{formatCurrency(order.payableAmount)}</strong>
                    </div>
                  </div>
                  <div className="pay-cod-switch">
                    <ShieldCheck size={16} />
                    <span>Muốn chuyển sang thanh toán trước bằng VietQR?</span>
                    <button
                      type="button"
                      className="tl-btn-outline"
                      onClick={handleRegenerateQr}
                      disabled={regenerating}
                    >
                      {regenerating ? 'Đang tạo QR...' : 'Tạo mã VietQR cho đơn này'}
                    </button>
                  </div>
                  <div className="pay-success-actions">
                    <Link to="/shop/account" className="tl-btn-primary">
                      Xem lịch sử đơn hàng
                    </Link>
                    <Link to="/shop" className="tl-btn-outline">
                      Tiếp tục mua sắm
                    </Link>
                  </div>
                </div>
              )}
            </section>

            {/* Right Order Breakdown */}
            <aside className="pay-order-summary">
              <h3>Chi tiết đơn {order.orderCode}</h3>
              <div className="pay-meta-list">
                <div>
                  <span>Trạng thái xử lý:</span>
                  <strong>{order.status}</strong>
                </div>
                <div>
                  <span>Nhà Phân Phối:</span>
                  <strong>{order.distributor?.name || 'DMS-NPP'}</strong>
                </div>
                <div>
                  <span>Giao tới:</span>
                  <strong>{order.shippingAddress || 'Theo hồ sơ điểm bán'}</strong>
                </div>
              </div>

              <div className="pay-items-list">
                {(order.items || []).map((it) => (
                  <div key={it.id} className="pay-item-line">
                    <div>
                      <strong>
                        {it.isPromotion && <em className="gift-tag">[Tặng] </em>}
                        {it.productName}
                      </strong>
                      <small>
                        {it.quantity} {it.unit} × {formatCurrency(it.unitPrice)}
                      </small>
                    </div>
                    <span>
                      {it.isPromotion
                        ? '0 đ'
                        : formatCurrency(it.quantity * it.unitPrice - (it.discountAmount || 0))}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pay-summary-total">
                <span>Tổng thanh toán</span>
                <strong>{formatCurrency(order.payableAmount)}</strong>
              </div>
            </aside>
          </div>
        )}
      </div>
    </ShopShell>
  );
}
