import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Gift,
  Package,
  Receipt,
  RefreshCw,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import {
  approvePromotionClaim,
  createPromotionClaim,
  getAvailablePromotionRecovery,
  getPromotionClaims,
  previewPromotionClaim,
  rejectPromotionClaim,
} from '../../services/api';
import {
  getActiveDistributorId,
  getCurrentUser,
  isAdminUser,
} from '../../utils/activeDistributor';
import { useNotification } from '../../components/Common/NotificationContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import './PromotionClaimList.css';

const formatCurrency = (val) =>
  new Intl.NumberFormat('vi-VN').format(Math.round(Number(val || 0))) + ' đ';

const getDefaultClaimMonth = () => {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
};

const CLAIM_STATUS_MAP = {
  PENDING_APPROVAL: { label: 'Chờ Chủ quản duyệt', cls: 'pending' },
  APPROVED: { label: 'Đã duyệt (Chờ trừ PO)', cls: 'approved' },
  PARTIALLY_APPLIED: { label: 'Đang bù trừ PO', cls: 'partial' },
  SETTLED: { label: 'Đã thu hồi hết', cls: 'settled' },
  REJECTED: { label: 'Từ chối', cls: 'rejected' },
};

const PromotionClaimList = () => {
  const navigate = useNavigate();
  const { notify, confirm } = useNotification();
  const currentUser = getCurrentUser();
  const isAdmin = isAdminUser(currentUser);
  const canDemoOverride =
    isAdmin || String(currentUser?.roleCode || '').toUpperCase() === 'ACCOUNTANT';
  const specificDistId = getActiveDistributorId(undefined, { allowAll: false });
  const listFilterDistId = getActiveDistributorId(undefined, { allowAll: true });

  const [claimMonth, setClaimMonth] = useState(getDefaultClaimMonth);
  const [allowOverride, setAllowOverride] = useState(false);
  const [notes, setNotes] = useState('');

  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [balance, setBalance] = useState(null);
  const [claims, setClaims] = useState([]);
  const [claimsLoading, setClaimsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [selectedClaim, setSelectedClaim] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [processingId, setProcessingId] = useState(null);

  useEscapeKey(Boolean(rejectTarget), () => setRejectTarget(null));
  useEscapeKey(Boolean(selectedClaim) && !rejectTarget, () => setSelectedClaim(null));

  const loadClaimsAndBalance = useCallback(async () => {
    try {
      setClaimsLoading(true);
      const [claimsRes, balRes] = await Promise.all([
        getPromotionClaims({
          distributorId: listFilterDistId || 'ALL',
          status: statusFilter,
        }),
        specificDistId
          ? getAvailablePromotionRecovery(specificDistId)
          : Promise.resolve(null),
      ]);
      setClaims(Array.isArray(claimsRes) ? claimsRes : claimsRes?.data || []);
      setBalance(balRes);
    } catch (err) {
      notify.error(err.message || 'Lỗi khi tải dữ liệu thu hồi khuyến mãi');
    } finally {
      setClaimsLoading(false);
    }
  }, [listFilterDistId, specificDistId, statusFilter, notify]);

  const loadPreview = useCallback(async () => {
    if (!specificDistId) {
      setPreview(null);
      setPreviewError('');
      return;
    }
    try {
      setPreviewLoading(true);
      setPreviewError('');
      const res = await previewPromotionClaim(specificDistId, claimMonth);
      setPreview(res);
    } catch (err) {
      setPreview(null);
      setPreviewError(err.message || 'Không thể tổng hợp dữ liệu đơn đã đóng');
    } finally {
      setPreviewLoading(false);
    }
  }, [specificDistId, claimMonth]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadClaimsAndBalance();
    });
    return () => {
      active = false;
    };
  }, [loadClaimsAndBalance]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadPreview();
    });
    return () => {
      active = false;
    };
  }, [loadPreview]);

  const handleCreateClaim = async () => {
    if (!specificDistId) {
      notify.error('Vui lòng chọn một Nhà Phân Phối cụ thể ở thanh trên trước khi lập hồ sơ');
      return;
    }
    try {
      setSubmitting(true);
      const created = await createPromotionClaim({
        distributorId: Number(specificDistId),
        claimMonth,
        notes: notes.trim(),
        allowOverride: canDemoOverride ? allowOverride : false,
        user: currentUser,
      });
      notify.success(`Đã lập hồ sơ thu hồi ${created.claimCode} và gửi Công ty chủ quản duyệt!`);
      setNotes('');
      await Promise.all([loadClaimsAndBalance(), loadPreview()]);
    } catch (err) {
      notify.error(err.message || 'Không thể lập hồ sơ thu hồi');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveClaim = async (claim) => {
    const ok = await confirm({
      title: 'Phê duyệt hồ sơ thu hồi KM',
      message: `Bạn có chắc chắn muốn phê duyệt hồ sơ ${claim.claimCode} (${formatCurrency(claim.totalCashAmount)})? Giá trị đã duyệt sẽ tự động cấn trừ vào các đơn PO tiếp theo của NPP.`,
      confirmText: 'Xác nhận duyệt',
      variant: 'primary',
    });
    if (!ok) return;
    try {
      setProcessingId(claim.id);
      await approvePromotionClaim(claim.id, currentUser);
      notify.success(`Đã duyệt hồ sơ ${claim.claimCode}. Giá trị KM sẽ tự động trừ khi NPP đặt đơn PO!`);
      await loadClaimsAndBalance();
      if (selectedClaim?.id === claim.id) {
        setSelectedClaim(null);
      }
    } catch (err) {
      notify.error(err.message || 'Lỗi khi phê duyệt hồ sơ');
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      notify.error('Vui lòng nhập lý do từ chối hồ sơ thu hồi khuyến mãi');
      return;
    }
    try {
      setProcessingId(rejectTarget.id);
      await rejectPromotionClaim(rejectTarget.id, rejectReason.trim(), currentUser);
      notify.success(`Đã từ chối hồ sơ ${rejectTarget.claimCode}`);
      setRejectTarget(null);
      setRejectReason('');
      await loadClaimsAndBalance();
    } catch (err) {
      notify.error(err.message || 'Lỗi khi từ chối hồ sơ');
    } finally {
      setProcessingId(null);
    }
  };

  const pendingCount = useMemo(
    () => claims.filter((c) => c.status === 'PENDING_APPROVAL').length,
    [claims],
  );

  return (
    <div className="claim-page">
      <div className="claim-header">
        <div className="claim-header-left">
          <button type="button" className="claim-back-btn" onClick={() => navigate('/promotions')}>
            <ArrowLeft size={15} />
            <span>Công văn KM</span>
          </button>
          <div>
            <h1>Thu hồi Khuyến mãi & Bù trừ Đơn đặt hàng (PO)</h1>
            <p>
              Tổng hợp tiền chiết khấu và hàng khuyến mãi đã trả cửa hàng từ các đơn <strong>ĐÃ ĐÓNG (PAID)</strong> tháng trước, lập thu hồi từ ngày 01–10 tháng sau để tự động trừ vào PO.
            </p>
          </div>
        </div>
        <button type="button" className="claim-refresh-btn" onClick={() => { loadClaimsAndBalance(); loadPreview(); }}>
          <RefreshCw size={14} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Số dư thu hồi sẵn sàng bù trừ PO */}
      <div className="claim-kpi-row">
        <div className="claim-kpi-card highlight">
          <div className="claim-kpi-label">Tiền KM đã duyệt chờ trừ vào PO</div>
          <div className="claim-kpi-val">
            {specificDistId ? formatCurrency(balance?.totalRemainingCash || 0) : 'Chọn 1 NPP cụ thể'}
          </div>
          <div className="claim-kpi-sub">
            {specificDistId
              ? `${balance?.claimsCount || 0} hồ sơ đang còn số dư bù trừ`
              : 'Chọn NPP trên thanh topbar để xem số dư trừ PO'}
          </div>
        </div>

        <div className="claim-kpi-card">
          <div className="claim-kpi-label">Hàng KM đã duyệt chờ bù vào PO</div>
          <div className="claim-free-chips">
            {!specificDistId ? (
              <span className="claim-muted">Chọn 1 NPP cụ thể để xem tồn hàng KM</span>
            ) : (balance?.freeItemsBalance || []).length === 0 ? (
              <span className="claim-muted">Không còn hàng khuyến mãi chờ bù</span>
            ) : (
              balance.freeItemsBalance.map((it) => (
                <span key={it.productId} className="claim-free-chip">
                  <Package size={12} />
                  {it.sku}: <strong>{it.remainingQuantity}</strong> {it.unit}
                </span>
              ))
            )}
          </div>
        </div>

        <div className="claim-kpi-card">
          <div className="claim-kpi-label">Hồ sơ chờ Công ty chủ quản duyệt</div>
          <div className="claim-kpi-val">{pendingCount}</div>
          <div className="claim-kpi-sub">Tổng cộng {claims.length} phiếu thu hồi</div>
        </div>
      </div>

      {/* Khu vực Lập Hồ sơ Thu hồi tháng */}
      <div className="claim-builder-card">
        <div className="claim-builder-top">
          <div className="claim-builder-title">
            <Receipt size={18} color="#0066da" />
            <div>
              <h2>Tổng hợp & Lập Phiếu Thu hồi Khuyến mãi theo tháng</h2>
              <span>Chỉ ghi nhận đơn hàng ở trạng thái ĐÃ ĐÓNG (PAID) và chưa từng thu hồi trước đó.</span>
            </div>
          </div>

          <div className="claim-month-picker">
            <Calendar size={15} color="#0066da" />
            <label htmlFor="claim-month-input">Tháng phát sinh KM:</label>
            <input
              id="claim-month-input"
              type="month"
              value={claimMonth}
              onChange={(e) => setClaimMonth(e.target.value)}
            />
          </div>
        </div>

        {!specificDistId ? (
          <div className="claim-alert info">
            <AlertTriangle size={16} />
            <span>
              Bạn đang ở chế độ <strong>Toàn hệ thống (Tất cả NPP)</strong>. Hãy chọn một Nhà Phân Phối cụ thể ở góc trái trên để tổng hợp đơn đã đóng và lập phiếu thu hồi cho NPP đó.
            </span>
          </div>
        ) : previewLoading ? (
          <div className="claim-loading-box">Đang quét các đơn hàng đã đóng trong tháng {claimMonth}...</div>
        ) : previewError ? (
          <div className="claim-alert error">{previewError}</div>
        ) : preview ? (
          <div className="claim-preview-body">
            <div className={`claim-alert ${preview.windowInfo?.isInWindow ? 'success' : 'warning'}`}>
              {preview.windowInfo?.isInWindow ? <CheckCircle2 size={16} /> : <Clock size={16} />}
              <div style={{ flex: 1 }}>
                <strong>Kỳ nộp thu hồi ({preview.windowInfo?.windowStart} → {preview.windowInfo?.windowEnd}): </strong>
                <span>{preview.windowInfo?.message}</span>
              </div>
              {canDemoOverride && !preview.windowInfo?.isInWindow && (
                <button
                  type="button"
                  className={`claim-demo-btn ${allowOverride ? 'active' : ''}`}
                  onClick={() => setAllowOverride((prev) => !prev)}
                >
                  {allowOverride ? <CheckCircle2 size={14} /> : <Clock size={14} />}
                  <span>
                    {allowOverride
                      ? 'Đang bật Demo (Lập ngoài ngày 01–10)'
                      : 'Bật Demo (Cho phép lập ngoài ngày 01–10)'}
                  </span>
                </button>
              )}
            </div>

            {preview.unclosedPromoOrdersCount > 0 && (
              <div className="claim-alert warning">
                <AlertTriangle size={16} />
                <span>
                  Có <strong>{preview.unclosedPromoOrdersCount}</strong> đơn hàng có khuyến mãi trong tháng {claimMonth} nhưng <strong>chưa ở trạng thái ĐÃ ĐÓNG (PAID)</strong> ({preview.unclosedPromoOrders.map((o) => o.orderCode).slice(0, 5).join(', ')}{preview.unclosedPromoOrdersCount > 5 ? '...' : ''}) nên chưa được đưa vào phiếu thu hồi.
                </span>
              </div>
            )}

            <div className="claim-preview-summary">
              <div className="claim-sum-item">
                <span>Đơn đã đóng hợp lệ</span>
                <strong>{preview.eligibleOrdersCount} đơn</strong>
              </div>
              <div className="claim-sum-item">
                <span>Tiền chiết khấu NPP đã ứng</span>
                <strong className="blue">{formatCurrency(preview.totalCashAmount)}</strong>
              </div>
              <div className="claim-sum-item">
                <span>Tổng SL hàng KM đã xuất</span>
                <strong className="green">{preview.totalFreeQty} ĐVT</strong>
              </div>
              <div className="claim-sum-item">
                <span>Giá trị hàng KM quy đổi</span>
                <strong>{formatCurrency(preview.estimatedGoodsValue)}</strong>
              </div>
            </div>

            {preview.freeItemsSummary?.length > 0 && (
              <div className="claim-free-summary-box">
                <div className="claim-subhead">
                  <Gift size={14} color="#059669" />
                  <span>Chi tiết hàng khuyến mãi cần thu hồi bù lại kho NPP:</span>
                </div>
                <div className="claim-free-chips">
                  {preview.freeItemsSummary.map((fi) => (
                    <span key={fi.productId} className="claim-free-chip">
                      <strong>{fi.sku}</strong> — {fi.productName}: <strong>{fi.freeQuantity} {fi.unit}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {preview.eligibleOrders?.length > 0 && (
              <div className="claim-orders-preview-wrap">
                <table className="claim-mini-table">
                  <thead>
                    <tr>
                      <th>Mã đơn SO (Đã đóng)</th>
                      <th>Cửa hàng nhận KM</th>
                      <th>CTKM áp dụng</th>
                      <th className="text-right">Tiền CK đã trả</th>
                      <th>Hàng tặng (0đ)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.eligibleOrders.map((ord) => (
                      <tr key={ord.salesOrderId}>
                        <td><strong>{ord.orderCode}</strong></td>
                        <td>{ord.retailerName || ord.retailerCode || 'Khách lẻ'}</td>
                        <td>{ord.promotionNames?.join(', ') || 'Chiết khấu hóa đơn'}</td>
                        <td className="text-right">{formatCurrency(ord.cashAmount)}</td>
                        <td>
                          {ord.freeItems?.length > 0
                            ? ord.freeItems.map((fi) => `${fi.sku} x${fi.quantity}`).join(', ')
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="claim-submit-bar">
              <input
                type="text"
                className="claim-notes-input"
                placeholder="Ghi chú hồ sơ thu hồi gửi Công ty chủ quản (không bắt buộc)..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              <button
                type="button"
                className="claim-submit-btn"
                disabled={
                  submitting ||
                  preview.eligibleOrdersCount === 0 ||
                  (!preview.windowInfo?.isInWindow && !(canDemoOverride && allowOverride))
                }
                title={
                  !preview.windowInfo?.isInWindow && !allowOverride
                    ? 'Ngoài kỳ ngày 01–10. Bấm nút "Bật Demo" ở trên để gửi hồ sơ.'
                    : undefined
                }
                onClick={handleCreateClaim}
              >
                <Send size={15} />
                <span>{submitting ? 'Đang gửi hồ sơ...' : 'Gửi Hồ sơ Thu hồi KM'}</span>
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Lịch sử Phiếu Thu hồi Khuyến mãi */}
      <div className="claim-ledger-card">
        <div className="claim-ledger-header">
          <h2>Danh sách Hồ sơ Thu hồi Khuyến mãi</h2>
          <select
            className="claim-status-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="PENDING_APPROVAL">Chờ duyệt</option>
            <option value="APPROVED">Đã duyệt (Chờ trừ PO)</option>
            <option value="PARTIALLY_APPLIED">Đang bù trừ PO</option>
            <option value="SETTLED">Đã thu hồi hết</option>
            <option value="REJECTED">Đã từ chối</option>
          </select>
        </div>

        <div className="claim-table-wrap">
          <table className="claim-table">
            <thead>
              <tr>
                <th>Mã hồ sơ</th>
                <th>Nhà Phân Phối</th>
                <th>Kỳ tháng</th>
                <th>Số đơn PAID</th>
                <th className="text-right">Tiền KM được duyệt</th>
                <th className="text-right">Đã trừ PO / Còn lại</th>
                <th>Hàng KM bù trừ</th>
                <th>Trạng thái</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {claimsLoading ? (
                <tr>
                  <td colSpan="9" className="claim-empty-cell">Đang tải danh sách phiếu thu hồi...</td>
                </tr>
              ) : claims.length === 0 ? (
                <tr>
                  <td colSpan="9" className="claim-empty-cell">Chưa có hồ sơ thu hồi khuyến mãi nào.</td>
                </tr>
              ) : (
                claims.map((c) => {
                  const st = CLAIM_STATUS_MAP[c.status] || { label: c.status, cls: 'pending' };
                  const totalFree = (c.items || []).reduce((s, it) => s + it.freeQuantity, 0);
                  const usedFree = (c.items || []).reduce((s, it) => s + it.usedQuantity, 0);
                  return (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.claimCode}</strong>
                        {c.isWindowOverride && <div className="claim-override-tag">Ngoài ngày 1-10</div>}
                      </td>
                      <td>
                        {c.distributor ? `${c.distributor.code} — ${c.distributor.name}` : `#${c.distributorId}`}
                      </td>
                      <td>{c.claimMonth}</td>
                      <td>{c.totalOrdersCount} đơn</td>
                      <td className="text-right"><strong>{formatCurrency(c.totalCashAmount)}</strong></td>
                      <td className="text-right">
                        <div className="claim-used-text">Đã trừ: {formatCurrency(c.usedCashAmount)}</div>
                        <div className="claim-rem-text">Còn: {formatCurrency(c.remainingCashAmount)}</div>
                      </td>
                      <td>
                        {totalFree > 0 ? `${usedFree}/${totalFree} ĐVT` : 'Không có'}
                      </td>
                      <td>
                        <span className={`claim-status-badge ${st.cls}`}>{st.label}</span>
                        {c.status === 'REJECTED' && c.rejectionReason && (
                          <div style={{ fontSize: 11.5, color: '#b91c1c', marginTop: 3, maxWidth: 200 }}>
                            Lý do: {c.rejectionReason}
                          </div>
                        )}
                      </td>
                      <td className="text-right">
                        <div className="claim-row-actions">
                          <button
                            type="button"
                            className="claim-icon-btn"
                            title="Xem chi tiết đơn PAID & lịch sử trừ PO"
                            onClick={() => setSelectedClaim(c)}
                          >
                            <Eye size={14} />
                          </button>
                          {isAdmin && c.status === 'PENDING_APPROVAL' && (
                            <>
                              <button
                                type="button"
                                className="claim-approve-btn"
                                disabled={processingId === c.id}
                                onClick={() => handleApproveClaim(c)}
                              >
                                <CheckCircle2 size={13} />
                                <span>Duyệt</span>
                              </button>
                              <button
                                type="button"
                                className="claim-reject-btn"
                                disabled={processingId === c.id}
                                onClick={() => {
                                  setRejectTarget(c);
                                  setRejectReason('');
                                }}
                              >
                                <XCircle size={13} />
                                <span>Từ chối</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Chi tiết Hồ sơ & Đối soát PO */}
      {selectedClaim && (
        <div className="claim-modal-overlay" onClick={() => setSelectedClaim(null)}>
          <div className="claim-modal-box wide" onClick={(e) => e.stopPropagation()}>
            <div className="claim-modal-header">
              <h3>Chi tiết Hồ sơ Thu hồi: {selectedClaim.claimCode}</h3>
              <button type="button" className="claim-modal-close" onClick={() => setSelectedClaim(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="claim-modal-body">
              <div className="claim-detail-meta">
                <div><strong>NPP:</strong> {selectedClaim.distributor?.name}</div>
                <div><strong>Kỳ tháng:</strong> {selectedClaim.claimMonth}</div>
                <div><strong>Tiền được duyệt:</strong> {formatCurrency(selectedClaim.totalCashAmount)}</div>
                <div><strong>Còn lại chờ trừ PO:</strong> {formatCurrency(selectedClaim.remainingCashAmount)}</div>
              </div>
              {selectedClaim.status === 'REJECTED' && selectedClaim.rejectionReason && (
                <div className="claim-alert error">
                  <XCircle size={16} />
                  <span>
                    <strong>Lý do từ chối:</strong> {selectedClaim.rejectionReason}
                  </span>
                </div>
              )}

              {selectedClaim.items?.length > 0 && (
                <div>
                  <h4>Hàng khuyến mãi bù trừ trên PO</h4>
                  <table className="claim-mini-table">
                    <thead>
                      <tr>
                        <th>SKU</th>
                        <th>Tên sản phẩm</th>
                        <th className="text-right">SL ứng trước</th>
                        <th className="text-right">Đã bù qua PO</th>
                        <th className="text-right">Còn lại</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedClaim.items.map((it) => (
                        <tr key={it.id}>
                          <td><strong>{it.sku}</strong></td>
                          <td>{it.productName}</td>
                          <td className="text-right">{it.freeQuantity} {it.unit}</td>
                          <td className="text-right">{it.usedQuantity} {it.unit}</td>
                          <td className="text-right"><strong>{it.remainingQuantity} {it.unit}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div>
                <h4>Lịch sử đã tự động cấn trừ vào Đơn PO ({selectedClaim.deductions?.length || 0} PO)</h4>
                {!selectedClaim.deductions?.length ? (
                  <div className="claim-muted">Chưa có đơn PO nào áp dụng cấn trừ từ hồ sơ này.</div>
                ) : (
                  <table className="claim-mini-table">
                    <thead>
                      <tr>
                        <th>Mã đơn PO</th>
                        <th className="text-right">Tiền KM đã trừ</th>
                        <th className="text-right">Giá trị hàng KM bù</th>
                        <th>Ngày áp dụng</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedClaim.deductions.map((d) => (
                        <tr key={d.id}>
                          <td><strong>{d.poCode || `#${d.purchaseOrderId}`}</strong></td>
                          <td className="text-right">{formatCurrency(d.cashDeducted)}</td>
                          <td className="text-right">{formatCurrency(d.freeGoodsValueDeducted)}</td>
                          <td>{new Date(d.createdAt).toLocaleString('vi-VN')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div>
                <h4>Danh sách đơn hàng ĐÃ ĐÓNG (PAID) thuộc kỳ thu hồi ({selectedClaim.orders?.length || 0} đơn)</h4>
                <div className="claim-orders-preview-wrap">
                  <table className="claim-mini-table">
                    <thead>
                      <tr>
                        <th>Mã đơn bán (SO)</th>
                        <th className="text-right">Tiền CK ghi nhận</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(selectedClaim.orders || []).map((o) => (
                        <tr key={o.id}>
                          <td><strong>{o.orderCode}</strong></td>
                          <td className="text-right">{formatCurrency(o.cashAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Từ chối */}
      {rejectTarget && (
        <div className="claim-modal-overlay" onClick={() => setRejectTarget(null)}>
          <div className="claim-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="claim-modal-header">
              <h3>Từ chối hồ sơ {rejectTarget.claimCode}</h3>
              <button type="button" className="claim-modal-close" onClick={() => setRejectTarget(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleConfirmReject}>
              <div className="claim-modal-body">
                <label style={{ fontSize: 13, fontWeight: 600 }}>Lý do từ chối *</label>
                <textarea
                  rows="3"
                  className="claim-notes-input"
                  style={{ width: '100%', boxSizing: 'border-box' }}
                  placeholder="Nhập lý do để Kế toán NPP điều chỉnh..."
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  required
                />
              </div>
              <div className="claim-modal-footer">
                <button type="button" className="claim-refresh-btn" onClick={() => setRejectTarget(null)}>
                  Hủy
                </button>
                <button type="submit" className="claim-reject-btn" disabled={processingId === rejectTarget.id}>
                  Xác nhận từ chối
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default PromotionClaimList;
