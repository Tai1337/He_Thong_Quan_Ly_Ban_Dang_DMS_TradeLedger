import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, 
  Send, 
  PackageCheck, 
  CheckSquare, 
  Truck, 
  AlertCircle,
  Printer,
  Heart,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Share2,
  Boxes,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { 
  getPurchaseOrderById, 
  sendPurchaseOrderToSupplier,
  approvePurchaseOrder,
} from '../../../services/api';
import CancelCloseModal from '../PurchaseOrderList/CancelCloseModal';
import PrintPurchaseOrderModal from '../PurchaseOrderList/PrintPurchaseOrderModal';
import { useNotification } from '../../../components/Common/NotificationContext';
import { numberToVietnameseWords } from '../../../utils/chartFormatters';
import { getActiveDistributorId, getCurrentUser, isAdminUser } from '../../../utils/activeDistributor';
import { hasPermission } from '../../../utils/authPermission';
import './PurchaseOrderDetail.css';

const formatCurrency = (val) => new Intl.NumberFormat('vi-VN').format(val || 0);

const PO_STATUS_LABELS = {
  DRAFT: 'Nháp',
  PENDING_APPROVAL: 'Chờ Admin duyệt',
  WAITING_RECEIVE: 'Admin đã duyệt — Chờ hàng',
  PARTIALLY_RECEIVED: 'Nhận một phần',
  COMPLETED: 'Hoàn tất',
  REJECTED: 'Không duyệt',
  CANCELLED: 'Đã huỷ',
};

const getSavedComments = (orderId) => {
  try {
    const raw = localStorage.getItem(`po_comments_${orderId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const PurchaseOrderDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { notify, confirm } = useNotification();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // ERPNext Accordion Section States
  const [accordionState, setAccordionState] = useState({
    status: true,
    supplier: true,
    items: true,
    additional: true
  });

  // ERPNext Tab State
  const [activeTab, setActiveTab] = useState('details');

  // Comments state (persisted per PO in localStorage)
  const [comments, setComments] = useState(() => getSavedComments(id));
  const [newComment, setNewComment] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setComments(getSavedComments(id));
    });
    return () => {
      active = false;
    };
  }, [id]);

  // Modals
  const [isReasonModalOpen, setIsReasonModalOpen] = useState(false);
  const [reasonActionType, setReasonActionType] = useState('CANCEL');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  const fetchOrderDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getPurchaseOrderById(id, getActiveDistributorId());
      setOrder(data);
    } catch (err) {
      setError(err.message || 'Lỗi khi tải chi tiết đơn hàng mua');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchOrderDetail();
    });
    return () => {
      active = false;
    };
  }, [fetchOrderDetail]);

  const toggleAccordion = (section) => {
    setAccordionState(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  const currentUser = getCurrentUser();
  const isAdmin = isAdminUser(currentUser);
  const canCreatePo = hasPermission(currentUser, 'purchase_orders:create');
  const canSendPo = hasPermission(currentUser, 'purchase_orders:send') || canCreatePo;
  const canCancelPo = hasPermission(currentUser, 'purchase_orders:cancel');
  const canReceivePo = hasPermission(currentUser, 'purchase_orders:receive') || canCreatePo;
  const canClosePo = hasPermission(currentUser, 'purchase_orders:discrepancy') || canCreatePo;
  const currentAuthorName =
    currentUser?.fullName || currentUser?.username || currentUser?.email || 'Người dùng';
  const currentAuthorInitial = currentAuthorName.trim().charAt(0).toUpperCase() || 'U';

  const handleSendPO = async () => {
    const ok = await confirm({
      title: 'Gửi đơn PO lên Admin duyệt',
      message: 'Xác nhận gửi đơn đặt hàng này lên Công ty chủ quản (Admin) phê duyệt trước khi đặt?',
      confirmText: 'Gửi duyệt'
    });
    if (!ok) return;
    try {
      await sendPurchaseOrderToSupplier(order.id, {
        distributorId: order.distributorId || getActiveDistributorId(),
        notes: 'NPP gửi đơn hàng mua lên Admin phê duyệt'
      });
      notify.success('Đã gửi đơn PO lên Công ty chủ quản chờ phê duyệt!');
      fetchOrderDetail();
    } catch (err) {
      notify.error(err.message || 'Lỗi khi gửi duyệt đơn hàng');
    }
  };

  const handleApprovePO = async () => {
    const ok = await confirm({
      title: 'Phê duyệt đơn đặt hàng (PO)',
      message: `Xác nhận phê duyệt đơn ${order.poCode}? Hệ thống sẽ tự động khấu trừ số dư thu hồi KM (nếu có) và phát hành chuyến nhập kho.`,
      confirmText: 'Phê duyệt & Đặt hàng'
    });
    if (!ok) return;
    try {
      await approvePurchaseOrder(order.id, {
        distributorId: order.distributorId || getActiveDistributorId(),
      });
      notify.success(`Đã phê duyệt đơn PO ${order.poCode}!`);
      fetchOrderDetail();
    } catch (err) {
      notify.error(err.message || 'Lỗi khi phê duyệt đơn PO');
    }
  };

  const handleAddComment = (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    const nextComment = {
      id: Date.now(),
      author: currentAuthorName,
      content: newComment.trim(),
      createdAt: new Date().toISOString(),
    };
    setComments((prev) => {
      const next = [...prev, nextComment];
      try {
        localStorage.setItem(`po_comments_${id}`, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
    setNewComment('');
  };

  const handlePrint = () => {
    setIsPrintModalOpen(true);
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    notify.success('Đã sao chép liên kết chứng từ vào clipboard!');
  };

  if (loading) {
    return (
      <div className="erp-doc-page">
        <div className="erp-doc-loading">
          Đang tải thông tin chi tiết đơn đặt hàng mua...
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="erp-doc-page">
        <div className="error-banner">
          <AlertCircle size={18} />
          <span>{error || 'Không tìm thấy đơn đặt hàng'}</span>
        </div>
        <Link to="/purchase/purchase-orders" className="back-link">
          <ArrowLeft size={16} />
          <span>Quay lại danh sách đơn mua</span>
        </Link>
      </div>
    );
  }

  const percent = order.metrics?.receivedPercentage || 0;

  return (
    <div className="erp-doc-page">
      {/* 1. DOCUMENT TOP BAR (ERPNext Style) */}
      <div className="erp-doc-header">
        <div className="erp-doc-title-row">
          <div className="erp-doc-title-wrap">
            <h1 className="erp-doc-title">{order.supplier?.name || 'Đơn hàng mua'}</h1>
            {order.status === 'DRAFT' && (
              <span className="erp-status-badge badge-draft">
                <span className="erp-badge-dot"></span> Nháp
              </span>
            )}
            {order.status === 'PENDING_APPROVAL' && (
              <span className="erp-status-badge" style={{ background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a' }}>
                <span className="erp-badge-dot" style={{ background: '#d97706' }}></span> Chờ Admin duyệt
              </span>
            )}
            {order.status === 'WAITING_RECEIVE' && (
              <span className="erp-status-badge badge-waiting">
                <span className="erp-badge-dot"></span> Admin đã duyệt — Chờ hàng
              </span>
            )}
            {order.status === 'PARTIALLY_RECEIVED' && (
              <span className="erp-status-badge badge-partial">
                <span className="erp-badge-dot"></span> Nhận một phần
              </span>
            )}
            {order.status === 'COMPLETED' && (
              <span className="erp-status-badge badge-completed">
                <span className="erp-badge-dot"></span> Hoàn tất
              </span>
            )}
            {order.status === 'REJECTED' && (
              <span className="erp-status-badge badge-cancelled">
                <span className="erp-badge-dot"></span> Không duyệt
              </span>
            )}
            {order.status === 'CANCELLED' && (
              <span className="erp-status-badge badge-cancelled">
                <span className="erp-badge-dot"></span> Đã hủy
              </span>
            )}
          </div>

          <div className="erp-doc-controls">
            <div className="erp-pager-btns">
              <button 
                type="button" 
                className="erp-ctrl-btn" 
                title="Quay lại danh sách PO"
                onClick={() => navigate('/purchase/purchase-orders')}
              >
                <ChevronLeft size={16} />
              </button>
              <button 
                type="button" 
                className="erp-ctrl-btn" 
                title="Đi tới Nhập kho mua hàng"
                onClick={() => navigate('/purchase/receiving')}
              >
                <ChevronRight size={16} />
              </button>
            </div>

            {canCreatePo && (
              <button
                type="button"
                className="erp-btn-secondary"
                title="Nhân bản thành đơn mua mới"
                onClick={() => navigate(`/purchase/purchase-orders/create?duplicateFrom=${order.id}`)}
              >
                <Copy size={15} />
                <span>Nhân bản</span>
              </button>
            )}

            {/* Quick Action Buttons */}
            {(order.status === 'DRAFT' || order.status === 'REJECTED') && (
              <>
                {canCreatePo && (
                  <button 
                    type="button" 
                    className="erp-btn-secondary"
                    onClick={() => navigate(`/purchase/purchase-orders/${order.id}/edit`)}
                  >
                    Chỉnh sửa
                  </button>
                )}
                {canSendPo && (
                  <button 
                    type="button" 
                    className="erp-btn-primary"
                    onClick={handleSendPO}
                  >
                    <Send size={15} />
                    <span>{order.status === 'REJECTED' ? 'Gửi Admin duyệt lại' : 'Gửi Admin duyệt đặt'}</span>
                  </button>
                )}
                {canCancelPo && (
                  <button 
                    type="button" 
                    className="erp-btn-danger-outline"
                    onClick={() => {
                      setReasonActionType('CANCEL');
                      setIsReasonModalOpen(true);
                    }}
                  >
                    Hủy đơn
                  </button>
                )}
              </>
            )}

            {order.status === 'PENDING_APPROVAL' && (
              <>
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      className="erp-btn-primary success"
                      onClick={handleApprovePO}
                    >
                      <CheckCircle2 size={15} />
                      <span>Phê duyệt & Đặt hàng</span>
                    </button>
                    <button
                      type="button"
                      className="erp-btn-danger-outline"
                      onClick={() => {
                        setReasonActionType('REJECT');
                        setIsReasonModalOpen(true);
                      }}
                    >
                      <XCircle size={15} />
                      <span>Không duyệt (Ghi lý do)</span>
                    </button>
                  </>
                )}
                {canCancelPo && (
                  <button
                    type="button"
                    className="erp-btn-danger-outline"
                    onClick={() => {
                      setReasonActionType('CANCEL');
                      setIsReasonModalOpen(true);
                    }}
                  >
                    Hủy đơn
                  </button>
                )}
              </>
            )}

            {order.status === 'WAITING_RECEIVE' && (
              <>
                {canReceivePo && (
                  <button 
                    type="button" 
                    className="erp-btn-primary success"
                    onClick={() => navigate(`/purchase/purchase-orders/${order.id}/receive`)}
                  >
                    <PackageCheck size={15} />
                    <span>Nhận hàng nhập kho</span>
                  </button>
                )}
                {canCancelPo && (
                  <button 
                    type="button" 
                    className="erp-btn-danger-outline"
                    onClick={() => {
                      setReasonActionType('CANCEL');
                      setIsReasonModalOpen(true);
                    }}
                  >
                    Hủy đơn
                  </button>
                )}
              </>
            )}

            {order.status === 'PARTIALLY_RECEIVED' && (
              <>
                {canReceivePo && (
                  <button 
                    type="button" 
                    className="erp-btn-primary success"
                    onClick={() => navigate(`/purchase/purchase-orders/${order.id}/receive`)}
                  >
                    <PackageCheck size={15} />
                    <span>Tiếp tục nhận đợt tiếp</span>
                  </button>
                )}
                {canClosePo && (
                  <button 
                    type="button" 
                    className="erp-btn-secondary"
                    onClick={() => {
                      setReasonActionType('CLOSE');
                      setIsReasonModalOpen(true);
                    }}
                  >
                    <CheckSquare size={15} color="#d97706" />
                    <span>Đóng đơn thiếu</span>
                  </button>
                )}
              </>
            )}

            <button 
              type="button" 
              className="erp-btn-secondary"
              onClick={handlePrint}
              title="In chứng từ Đơn đặt hàng mua (PO)"
            >
              <Printer size={15} />
              <span>In chứng từ</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs (Details / Connections) */}
        <div className="erp-doc-tabs">
          <button 
            type="button" 
            className={`erp-tab-item ${activeTab === 'details' ? 'active' : ''}`}
            onClick={() => setActiveTab('details')}
          >
            Chi tiết đơn hàng
          </button>
          <button 
            type="button" 
            className={`erp-tab-item ${activeTab === 'connections' ? 'active' : ''}`}
            onClick={() => setActiveTab('connections')}
          >
            Chứng từ liên kết
          </button>
        </div>
      </div>

      {order.status === 'REJECTED' && order.rejectionReason && (
        <div
          style={{
            marginBottom: 14,
            padding: '12px 16px',
            borderRadius: 6,
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
            fontSize: 13.5,
          }}
        >
          <XCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Đơn PO không được Admin duyệt</strong>
            {order.approvedBy?.fullName ? ` (${order.approvedBy.fullName})` : ''}:{' '}
            <span>{order.rejectionReason}</span>
            <div style={{ fontSize: 12, color: '#b91c1c', marginTop: 3 }}>
              Kế toán NPP có thể bấm Chỉnh sửa để điều chỉnh đơn và gửi duyệt lại.
            </div>
          </div>
        </div>
      )}

      {/* 2. BODY CONTENT: 2 COLUMNS (Main Form Left + Document Sidebar Right) */}
      <div className="erp-doc-layout-body">
        {/* CỘT CHÍNH (MAIN FORM & ACTIVITY) */}
        <div className="erp-form-canvas">
          {activeTab === 'details' ? (
            <>
              {/* SECTION 1: TRẠNG THÁI ĐƠN HÀNG (ORDER STATUS) */}
              <div className={`erp-accordion-card ${accordionState.status ? 'expanded' : ''}`}>
                <div 
                  className="erp-accordion-header"
                  onClick={() => toggleAccordion('status')}
                >
                  <span className="erp-accordion-title">Thông tin & Trạng thái đơn</span>
                  <ChevronDown size={16} className="erp-accordion-chevron" />
                </div>

                <div className="erp-accordion-collapse-wrapper">
                  <div className="erp-accordion-content-inner">
                    <div className="erp-accordion-content">
                      <div className="erp-form-grid-2">
                        <div className="erp-field-pair">
                          <label className="erp-field-label">Kho nhận hàng</label>
                          <div className="erp-field-value bold">
                            {order.warehouse?.name || '-'} ({order.warehouse?.code})
                          </div>
                        </div>

                        <div className="erp-field-pair">
                          <label className="erp-field-label">Ngày giao dự kiến</label>
                          <div className="erp-field-value">
                            {order.expectedDate ? new Date(order.expectedDate).toLocaleDateString('vi-VN') : 'Chưa xác định'}
                          </div>
                        </div>

                        <div className="erp-field-pair">
                          <label className="erp-field-label">Người tạo đơn</label>
                          <div className="erp-field-value">
                            {order.createdBy?.fullName || 'Hệ thống'}
                          </div>
                        </div>

                        <div className="erp-field-pair">
                          <label className="erp-field-label">Tiến độ nhận hàng</label>
                          <div className="erp-field-value">
                            <div className="erp-mini-progress-wrap">
                              <div className="erp-mini-progress-bar">
                                <div 
                                  className="erp-mini-progress-fill" 
                                  style={{ 
                                    width: `${percent}%`,
                                    backgroundColor: percent === 100 ? '#16a34a' : '#2563eb'
                                  }}
                                />
                              </div>
                              <span className="erp-mini-progress-text">{percent}% ({order.metrics?.totalReceivedQty || 0}/{order.metrics?.totalOrderedQty || 0} SP)</span>
                            </div>
                          </div>
                        </div>

                        <div className="erp-field-pair full-width">
                          <label className="erp-field-label">Ghi chú đơn hàng</label>
                          <div className="erp-field-value text-muted">
                            {order.notes || '(Không có ghi chú)'}
                          </div>
                        </div>

                        {order.cancelReason && (
                          <div className="erp-field-pair full-width danger-highlight">
                            <label className="erp-field-label text-danger">Lý do hủy đơn</label>
                            <div className="erp-field-value text-danger bold">{order.cancelReason}</div>
                          </div>
                        )}

                        {order.closeReason && (
                          <div className="erp-field-pair full-width warning-highlight">
                            <label className="erp-field-label text-warning">Lý do đóng thiếu</label>
                            <div className="erp-field-value text-warning bold">{order.closeReason}</div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 2: THÔNG TIN NHÀ CUNG CẤP (SUPPLIER INFO) */}
              <div className={`erp-accordion-card ${accordionState.supplier ? 'expanded' : ''}`}>
                <div 
                  className="erp-accordion-header"
                  onClick={() => toggleAccordion('supplier')}
                >
                  <span className="erp-accordion-title">Thông tin Nhà cung cấp</span>
                  <ChevronDown size={16} className="erp-accordion-chevron" />
                </div>

                <div className="erp-accordion-collapse-wrapper">
                  <div className="erp-accordion-content-inner">
                    <div className="erp-accordion-content">
                      <div className="erp-form-grid-2">
                        <div className="erp-field-pair">
                          <label className="erp-field-label">Tên Nhà cung cấp</label>
                          <div className="erp-field-value bold">{order.supplier?.name || '-'}</div>
                        </div>

                        <div className="erp-field-pair">
                          <label className="erp-field-label">Mã NCC</label>
                          <div className="erp-field-value">{order.supplier?.code || '-'}</div>
                        </div>

                        <div className="erp-field-pair">
                          <label className="erp-field-label">Số điện thoại</label>
                          <div className="erp-field-value">{order.supplier?.phone || '-'}</div>
                        </div>

                        <div className="erp-field-pair">
                          <label className="erp-field-label">Địa chỉ kho gửi</label>
                          <div className="erp-field-value">{order.supplier?.address || '-'}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 3: DANH SÁCH MẶT HÀNG ĐẶT MUA (LINE ITEMS TABLE) */}
              <div className={`erp-accordion-card ${accordionState.items ? 'expanded' : ''}`}>
                <div 
                  className="erp-accordion-header"
                  onClick={() => toggleAccordion('items')}
                >
                  <span className="erp-accordion-title">
                    Danh sách mặt hàng đặt mua ({order.items?.length || 0})
                  </span>
                  <ChevronDown size={16} className="erp-accordion-chevron" />
                </div>

                <div className="erp-accordion-collapse-wrapper">
                  <div className="erp-accordion-content-inner">
                    <div className="erp-accordion-content no-padding">
                      <div className="dms-ledger-table-wrap" style={{ border: 'none' }}>
                        <table className="dms-ledger-table erp-data-table">
                          <thead>
                            <tr>
                              <th className="text-center" style={{ width: '40px' }}>STT</th>
                              <th style={{ width: '130px' }}>Mã SKU</th>
                              <th>Tên sản phẩm</th>
                              <th className="text-center" style={{ width: '80px' }}>ĐVT</th>
                              <th className="text-right" style={{ width: '110px' }}>Đơn giá (đ)</th>
                              <th className="text-right" style={{ width: '90px' }}>SL đặt</th>
                              <th className="text-right" style={{ width: '100px' }}>Đã nhận</th>
                              <th className="text-right" style={{ width: '100px' }}>Còn lại</th>
                              <th className="text-right" style={{ width: '130px' }}>Thành tiền</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(order.items || []).map((item, idx) => (
                              <tr key={item.id}>
                                <td className="text-center" style={{ color: '#64748b' }}>{idx + 1}</td>
                                <td className="erp-sku-cell">{item.product?.sku}</td>
                                <td className="erp-name-cell">
                                  <div>{item.product?.name}</div>
                                  {Number(item.promoCompensatedQty || 0) > 0 && (
                                    <div style={{ fontSize: 11.5, color: '#059669', fontWeight: 600, marginTop: 2 }}>
                                      Bù trừ hàng KM: -{item.promoCompensatedQty} {item.product?.unit} (Tính tiền: {item.chargeableQty})
                                    </div>
                                  )}
                                </td>
                                <td className="text-center" style={{ color: '#64748b' }}>{item.product?.unit}</td>
                                <td className="text-right">{formatCurrency(item.unitPrice)}</td>
                                <td className="text-right" style={{ fontWeight: 600 }}>{item.quantity}</td>
                                <td className="text-right" style={{ fontWeight: 600, color: item.quantityReceived > 0 ? '#16a34a' : '#64748b' }}>
                                  {item.quantityReceived}
                                </td>
                                <td className="text-right" style={{ color: item.quantityRemaining > 0 ? '#d97706' : '#64748b' }}>
                                  {item.quantityRemaining}
                                </td>
                                <td className="text-right" style={{ fontWeight: 600, color: '#111827' }}>
                                  {formatCurrency(item.lineTotal)} đ
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr>
                              <td colSpan={5} className="text-right" style={{ fontWeight: 700, color: '#0f172a' }}>Tổng giá trị đơn hàng (PO):</td>
                              <td className="text-right" style={{ fontWeight: 700, color: '#0f172a' }}>{order.metrics?.totalOrderedQty || 0}</td>
                              <td className="text-right" style={{ fontWeight: 700, color: '#059669' }}>{order.metrics?.totalReceivedQty || 0}</td>
                              <td colSpan={2} className="text-right" style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>
                                {formatCurrency(order.metrics?.totalAmount)} đ
                              </td>
                            </tr>
                            {Number(order.promoGoodsDeducted || 0) > 0 && (
                              <tr>
                                <td colSpan={7} className="text-right" style={{ fontWeight: 600, color: '#059669' }}>
                                  Trừ hàng khuyến mãi thu hồi bù trực tiếp:
                                </td>
                                <td colSpan={2} className="text-right" style={{ fontWeight: 700, color: '#059669' }}>
                                  -{formatCurrency(order.promoGoodsDeducted)} đ
                                </td>
                              </tr>
                            )}
                            {Number(order.promoCashDeducted || 0) > 0 && (
                              <tr>
                                <td colSpan={7} className="text-right" style={{ fontWeight: 600, color: '#059669' }}>
                                  Trừ tiền khuyến mãi thu hồi đã duyệt:
                                </td>
                                <td colSpan={2} className="text-right" style={{ fontWeight: 700, color: '#059669' }}>
                                  -{formatCurrency(order.promoCashDeducted)} đ
                                </td>
                              </tr>
                            )}
                            <tr>
                              <td colSpan={7} className="text-right" style={{ fontWeight: 700, color: '#0066da' }}>
                                Thực thanh toán Nhà cung cấp:
                              </td>
                              <td colSpan={2} className="text-right" style={{ fontWeight: 700, fontSize: '15px', color: '#0066da' }}>
                                {formatCurrency(order.finalPayableAmount ?? order.metrics?.totalAmount)} đ
                              </td>
                            </tr>
                            <tr>
                              <td colSpan={9} style={{ backgroundColor: '#ffffff', color: '#334155', fontWeight: 500 }}>
                                <strong>Bằng chữ:</strong> <em>{numberToVietnameseWords(order.finalPayableAmount ?? order.metrics?.totalAmount)}</em>
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 4: ADDITIONAL INFO */}
              <div className={`erp-accordion-card ${accordionState.additional ? 'expanded' : ''}`}>
                <div 
                  className="erp-accordion-header"
                  onClick={() => toggleAccordion('additional')}
                >
                  <span className="erp-accordion-title">Cài đặt in ấn &amp; Thông tin bổ sung</span>
                  <ChevronDown size={16} className="erp-accordion-chevron" />
                </div>

                <div className="erp-accordion-collapse-wrapper">
                  <div className="erp-accordion-content-inner">
                    <div className="erp-accordion-content">
                      <div className="erp-form-grid-2">
                        <div className="erp-field-pair">
                          <label className="erp-field-label">Tiền tệ & Tỷ giá</label>
                          <div className="erp-field-value">VND (Việt Nam Đồng)</div>
                        </div>
                        <div className="erp-field-pair">
                          <label className="erp-field-label">Chính sách vận chuyển</label>
                          <div className="erp-field-value">Giao trực tiếp kho NPP (D+3)</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 5: COMMENTS & ACTIVITY (ERPNext Style Stream) */}
              <div className="erp-activity-section">
                {/* Comments box */}
                <div className="erp-comments-container">
                  <h3 className="erp-section-heading">Bình luận &amp; Ghi chú nội bộ</h3>
                  <form onSubmit={handleAddComment} className="erp-comment-form">
                    <div className="erp-comment-avatar">{currentAuthorInitial}</div>
                    <div className="erp-comment-input-wrap">
                      <input 
                        type="text" 
                        placeholder="Nhập nội dung bình luận hoặc ghi chú..."
                        className="erp-comment-input"
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                      />
                      <button type="submit" className="erp-comment-btn" disabled={!newComment.trim()}>
                        Gửi
                      </button>
                    </div>
                  </form>

                  {comments.length > 0 && (
                    <div className="erp-comment-list">
                      {comments.map(c => (
                        <div key={c.id} className="erp-comment-bubble">
                          <div className="erp-comment-avatar small">
                            {(c.author || 'U').trim().charAt(0).toUpperCase()}
                          </div>
                          <div className="erp-comment-body">
                            <div className="erp-comment-meta">
                              <strong>{c.author}</strong>
                              <span>{new Date(c.createdAt).toLocaleTimeString('vi-VN')}</span>
                            </div>
                            <div className="erp-comment-text">{c.content}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Activity Feed */}
                <div className="erp-timeline-container">
                  <div className="erp-timeline-header">
                    <h3 className="erp-section-heading">Lịch sử xử lý chứng từ</h3>
                  </div>

                  <div className="erp-vertical-timeline">
                    {/* Status History Items */}
                    {(order.statusHistory || []).map((h, idx) => (
                      <div key={h.id || idx} className="erp-timeline-row">
                        <div className="erp-timeline-marker"></div>
                        <div className="erp-timeline-details">
                          <span className="erp-timeline-text">
                            <strong>{h.changedBy?.fullName || 'Hệ thống'}</strong>
                            {' '}chuyển trạng thái sang{' '}
                            <span className="erp-highlight-status">
                              {PO_STATUS_LABELS[h.toStatus] || h.toStatus}
                            </span>
                            {h.notes && ` - "${h.notes}"`}
                          </span>
                          <span className="erp-timeline-date">
                            {new Date(h.changedAt).toLocaleString('vi-VN')}
                          </span>
                        </div>
                      </div>
                    ))}

                    {/* Initial Creation Event */}
                    <div className="erp-timeline-row">
                      <div className="erp-timeline-marker"></div>
                      <div className="erp-timeline-details">
                        <span className="erp-timeline-text">
                          <strong>{order.createdBy?.fullName || 'Hệ thống'}</strong> đã khởi tạo chứng từ này
                        </span>
                        <span className="erp-timeline-date">
                          {new Date(order.createdAt).toLocaleString('vi-VN')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* Tab: CONNECTIONS */
            <div className="erp-connections-view">
              <div className="erp-conn-card">
                <h4>Chuyến xe Nhập kho & Chứng từ liên quan</h4>
                <div className="erp-conn-grid">
                  <div className="erp-conn-box">
                    <Truck size={20} color="#2563eb" />
                    <div>
                      <div className="erp-conn-title">
                        {order.deliveryTrip ? `Chuyến xe ${order.deliveryTrip.tripCode}` : 'Chuyến xe giao hàng (D+3)'}
                      </div>
                      <div className="erp-conn-desc">
                        {order.deliveryTrip
                          ? `Trạng thái: ${order.deliveryTrip.status} • Dự kiến: ${order.deliveryTrip.expectedDeliveryDate || 'Chưa đặt'}`
                          : 'Chưa phát hành (sẽ tự tạo sau khi Admin phê duyệt đơn PO)'}
                      </div>
                    </div>
                    {order.deliveryTrip && (
                      <button className="erp-conn-link" onClick={() => navigate('/purchase/receiving')}>
                        Mở Nhập kho
                      </button>
                    )}
                  </div>

                  <div className="erp-conn-box">
                    <Boxes size={20} color="#059669" />
                    <div>
                      <div className="erp-conn-title">Giao dịch nhập kho (IN)</div>
                      <div className="erp-conn-desc">
                        {order.inboundTransactions?.length > 0
                          ? `${order.inboundTransactions.length} lần ghi nhận nhập kho`
                          : 'Chưa có phiếu nhập kho'}
                      </div>
                    </div>
                    <button className="erp-conn-link" onClick={() => navigate('/inventory/transactions')}>
                      Nhật ký kho
                    </button>
                  </div>
                </div>

                {order.inboundTransactions && order.inboundTransactions.length > 0 && (
                  <div className="erp-table-responsive" style={{ marginTop: 18 }}>
                    <table className="erp-data-table">
                      <thead>
                        <tr>
                          <th>Mã giao dịch</th>
                          <th>Số Lô</th>
                          <th>NSX / HSD</th>
                          <th>Vị trí kho</th>
                          <th style={{ textAlign: 'right' }}>SL nhập</th>
                          <th>Người nhập</th>
                          <th>Thời gian</th>
                        </tr>
                      </thead>
                      <tbody>
                        {order.inboundTransactions.map((txn) => (
                          <tr key={txn.id}>
                            <td className="erp-sku-cell">{txn.transactionCode}</td>
                            <td>{txn.stockLot?.lotNumber || '-'}</td>
                            <td>
                              {txn.stockLot?.manufactureDate || '-'} → {txn.stockLot?.expiryDate || '-'}
                            </td>
                            <td>{txn.stockLot?.locationCode || 'KHO-A1'}</td>
                            <td style={{ textAlign: 'right', fontWeight: 600, color: '#059669' }}>
                              +{txn.quantity}
                            </td>
                            <td>{txn.createdBy?.fullName || 'Hệ thống'}</td>
                            <td>{new Date(txn.createdAt).toLocaleString('vi-VN')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* CỘT PHẢI: DOCUMENT SIDEBAR */}
        <div className="erp-doc-sidebar">
          {/* Header mã chứng từ & hành động */}
          <div className="erp-doc-sidebar-header">
            <div>
              <div className="erp-sidebar-sub-title">{order.supplier?.name || 'Chưa chọn NCC'}</div>
              <div className="erp-sidebar-doc-code">{order.poCode}</div>
            </div>
            <div className="erp-sidebar-header-actions">
              <button 
                type="button" 
                className="erp-sidebar-icon-btn" 
                title="In chứng từ"
                onClick={handlePrint}
              >
                <Printer size={16} />
              </button>
              <button 
                type="button" 
                className={`erp-sidebar-icon-btn ${isFavorite ? 'favorite' : ''}`}
                title="Đánh dấu yêu thích"
                onClick={() => setIsFavorite(!isFavorite)}
              >
                <Heart size={16} fill={isFavorite ? '#ef4444' : 'none'} color={isFavorite ? '#ef4444' : 'currentColor'} />
              </button>
            </div>
          </div>

          <div className="erp-sidebar-actions-list">
            <div className="erp-sidebar-action-item" onClick={handleShare} style={{ cursor: 'pointer' }}>
              <div className="erp-sidebar-action-left">
                <Share2 size={15} />
                <span>Sao chép liên kết</span>
              </div>
              <button type="button" className="erp-sidebar-plus-btn">→</button>
            </div>
          </div>

          {/* Audit Trail Metadata */}
          <div className="erp-sidebar-audit-section">
            <div className="erp-audit-block">
              <div className="erp-audit-label">Chuyến xe INBOUND (D+3)</div>
              <div className="erp-audit-val">
                {order.deliveryTrip ? `${order.deliveryTrip.tripCode} (${order.deliveryTrip.status})` : 'Chưa phát hành'}
              </div>
            </div>

            <div className="erp-audit-block">
              <div className="erp-audit-label">Cập nhật gần nhất</div>
              <div className="erp-audit-val">
                {order.updatedAt ? new Date(order.updatedAt).toLocaleString('vi-VN') : '-'}
              </div>
            </div>

            <div className="erp-audit-block">
              <div className="erp-audit-label">Ngày tạo đơn</div>
              <div className="erp-audit-val">
                {new Date(order.createdAt).toLocaleDateString('vi-VN')}
              </div>
            </div>

            <div className="erp-audit-block">
              <div className="erp-audit-label">Kho nhận hàng</div>
              <div className="erp-audit-val">
                {order.warehouse?.name}
              </div>
            </div>

            <div className="erp-audit-block">
              <div className="erp-audit-label">Tổng trọng lượng ước tính</div>
              <div className="erp-audit-val">
                {order.metrics?.totalWeightKg || 0} kg
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Submodals */}
      {isReasonModalOpen && (
        <CancelCloseModal
          isOpen={isReasonModalOpen}
          order={order}
          actionType={reasonActionType}
          onClose={() => setIsReasonModalOpen(false)}
          onSuccess={() => fetchOrderDetail()}
        />
      )}

      {/* Modal In chứng từ PO */}
      {isPrintModalOpen && order && (
        <PrintPurchaseOrderModal
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          order={order}
        />
      )}
    </div>
  );
};

export default PurchaseOrderDetail;
