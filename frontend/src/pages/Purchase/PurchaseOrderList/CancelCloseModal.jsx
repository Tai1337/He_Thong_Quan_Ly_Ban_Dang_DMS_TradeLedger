import { useState, useEffect } from 'react';
import { X, Ban, CheckSquare, AlertCircle } from 'lucide-react';
import { cancelPurchaseOrder, closePartialPurchaseOrder, rejectPurchaseOrder } from '../../../services/api';
import { getActiveDistributorId } from '../../../utils/activeDistributor';
import './CancelCloseModal.css';

const CancelCloseModal = ({ isOpen, onClose, onSuccess, order, actionType = 'CANCEL' }) => {
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setReason('');
      setError('');
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !order) return null;

  const isCancel = actionType === 'CANCEL';
  const isReject = actionType === 'REJECT';

  const handleSubmit = async () => {
    if (!reason.trim()) {
      setError(
        `Vui lòng nhập lý do ${
          isReject ? 'không duyệt đơn hàng' : isCancel ? 'huỷ đơn hàng' : 'đóng đơn thiếu hàng'
        }`,
      );
      return;
    }

    setLoading(true);
    setError('');
    try {
      const distId = order.distributorId || getActiveDistributorId(undefined, { allowAll: false });
      let res;
      if (isReject) {
        res = await rejectPurchaseOrder(order.id, {
          distributorId: distId,
          reason: reason.trim(),
        });
      } else if (isCancel) {
        res = await cancelPurchaseOrder(order.id, {
          distributorId: distId,
          reason: reason.trim(),
        });
      } else {
        res = await closePartialPurchaseOrder(order.id, {
          distributorId: distId,
          reason: reason.trim(),
        });
      }

      onSuccess(res);
      onClose();
    } catch (err) {
      setError(err.message || 'Lỗi khi xử lý thao tác');
    } finally {
      setLoading(false);
    }
  };

  const titleText = isReject
    ? `Không duyệt đơn PO: ${order.poCode}`
    : isCancel
      ? `Huỷ đơn đặt hàng: ${order.poCode}`
      : `Đóng đơn thiếu hàng: ${order.poCode}`;

  const subtitleText = isReject
    ? 'Đơn PO sẽ bị từ chối và gửi lại lý do rõ ràng để Kế toán NPP chỉnh sửa trước khi gửi duyệt lại'
    : isCancel
      ? 'Đơn hàng sẽ chuyển sang trạng thái Huỷ và không thể thao tác tiếp'
      : 'Đơn hàng sẽ chuyển sang trạng thái Hoàn tất dù chưa nhận đủ số lượng ban đầu';

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="po-create-modal reason-modal-container">
        <div className="modal-header">
          <div className="modal-title-group">
            <div className={`modal-icon-badge ${isCancel || isReject ? 'reason-icon-cancel' : 'reason-icon-close'}`}>
              {isCancel || isReject ? <Ban size={20} /> : <CheckSquare size={20} />}
            </div>
            <div>
              <h2>{titleText}</h2>
              <p className="modal-subtitle">{subtitleText}</p>
            </div>
          </div>
          <button className="modal-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          {error && (
            <div className="error-banner">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          <div className="form-field">
            <label>
              Lý do {isReject ? 'không duyệt đơn PO' : isCancel ? 'huỷ đơn đặt hàng' : 'đóng đơn thiếu hàng'}{' '}
              <span className="req">*</span>:
            </label>
            <textarea
              rows={3}
              placeholder={
                isReject
                  ? 'VD: Số lượng nhập vượt định mức tháng, đề nghị giảm số lượng SKU X...'
                  : isCancel
                    ? 'VD: Nhà cung cấp báo hết hàng tạm thời...'
                    : 'VD: Nhà cung cấp chỉ giao được đợt 1 và huỷ phần còn lại...'
              }
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              autoFocus
            />
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-cancel" onClick={onClose} disabled={loading}>
            Quay lại
          </button>
          <button
            type="button"
            className={isCancel || isReject ? 'btn-danger-confirm' : 'btn-warning-confirm'}
            onClick={handleSubmit}
            disabled={loading}
          >
            {isCancel || isReject ? <Ban size={16} /> : <CheckSquare size={16} />}
            <span>
              {loading
                ? 'Đang xử lý...'
                : isReject
                  ? 'Xác nhận Không duyệt'
                  : isCancel
                    ? 'Xác nhận Huỷ đơn'
                    : 'Xác nhận Đóng đơn'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default CancelCloseModal;
