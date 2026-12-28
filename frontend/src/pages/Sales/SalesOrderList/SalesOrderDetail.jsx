import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, 
  Truck, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  Ban, 
  Printer, 
  Check, 
  X, 
  PackageCheck,
  FileText,
  Edit3,
  Save,
  AlertCircle,
  Plus,
  Trash2,
  SlidersHorizontal,
  Gift,
  Sparkles
} from 'lucide-react';
import { 
  getSalesOrderById, 
  confirmSalesOrder, 
  cancelSalesOrder, 
  assignTripSalesOrder, 
  removeOrderFromTrip,
  confirmDeliverySalesOrder, 
  closeSalesOrder,
  getDeliveryTrips,
  updateSalesOrderItemQty,
  syncSalesOrderItems,
  evaluateOrderPromotions,
  getProducts
} from '../../../services/api';
import { MiniDeliveryMap } from '../../../components/Map/DeliveryMap';
import TripDispatchConsoleModal from '../../Logistics/TripDispatchConsoleModal';
import CreateTripModal from '../../Logistics/CreateTripModal';
import TripReportPrintModal from '../../Logistics/TripReportPrintModal';
import { useNotification } from '../../../components/Common/NotificationContext';
import DmsDocumentShell from '../../../components/DmsUi/DmsDocumentShell';
import { numberToVietnameseWords } from '../../../utils/chartFormatters';
import InlineSkuProductPicker from './InlineSkuProductPicker';
import { getActiveDistributorId } from '../../../utils/activeDistributor';
import './SalesOrderDetail.css';

const formatCurrency = (val) => new Intl.NumberFormat('vi-VN').format(val || 0);

const STATUS_LABELS = {
  PENDING: 'Đã gửi đơn',
  SUBMITTED: 'Đã trình duyệt',
  ALLOCATED: 'Chờ giao',
  SHIPPED: 'Đang giao',
  DELIVERED: 'Đã giao',
  DELIVERY_FAILED: 'Giao thất bại',
  INVOICED: 'Đã xuất HĐ',
  PAID: 'Đã đóng',
  CANCELLED: 'Đã huỷ'
};

const getHistoryActionTitle = (h) => {
  const toLabel = STATUS_LABELS[h.toStatus] || h.toStatus;
  if (!h.fromStatus) {
    return `Khởi tạo đơn hàng (${toLabel})`;
  }
  if (h.fromStatus !== h.toStatus) {
    const fromLabel = STATUS_LABELS[h.fromStatus] || h.fromStatus;
    return `${fromLabel} → ${toLabel}`;
  }
  const note = h.notes || '';
  if (note.startsWith('Chỉnh sửa đơn hàng')) {
    return `Chỉnh sửa đơn & Khuyến mãi (${toLabel})`;
  }
  if (note.startsWith('Cập nhật khuyến mãi')) {
    return `Cập nhật khuyến mãi đơn (${toLabel})`;
  }
  if (note.startsWith('Thêm sản phẩm')) {
    return `Thêm sản phẩm vào đơn (${toLabel})`;
  }
  if (note.startsWith('Điều chỉnh số lượng')) {
    return `Điều chỉnh số lượng sản phẩm (${toLabel})`;
  }
  if (note.startsWith('Xoá sản phẩm')) {
    return `Xoá sản phẩm khỏi đơn (${toLabel})`;
  }
  return `Cập nhật đơn hàng (${toLabel})`;
};

const SalesOrderDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { confirm } = useNotification();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Modals
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [selectedTripId, setSelectedTripId] = useState('');
  const [trips, setTrips] = useState([]);
  const [deliveryModalOpen, setDeliveryModalOpen] = useState(false);
  const [deliverySuccess, setDeliverySuccess] = useState(true);
  const [deliveryNote, setDeliveryNote] = useState('');
  const [isDispatchConsoleOpen, setIsDispatchConsoleOpen] = useState(false);
  const [isCreateTripModalOpen, setIsCreateTripModalOpen] = useState(false);
  const [isRpt004PrintOpen, setIsRpt004PrintOpen] = useState(false);
  const [printDate] = useState(() => new Date().toLocaleString('vi-VN'));

  // Sửa số lượng sản phẩm trong đơn
  const [editingItemId, setEditingItemId] = useState(null);
  const [editQty, setEditQty] = useState('');
  const [editReason, setEditReason] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  // Chế độ chỉnh sửa đơn hàng toàn diện (PENDING / SUBMITTED / ALLOCATED chưa gán xe)
  const [isEditingOrder, setIsEditingOrder] = useState(false);
  const [editItems, setEditItems] = useState([]);
  const [savingOrder, setSavingOrder] = useState(false);
  const [evaluatingPromo, setEvaluatingPromo] = useState(false);
  const [promoConfirmModal, setPromoConfirmModal] = useState(null);
  const [availableProducts, setAvailableProducts] = useState([]);
  const [editingSkuRowId, setEditingSkuRowId] = useState(null);

  const loadOrderDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getSalesOrderById(id);
      setOrder(data);
    } catch (err) {
      setError(err.message || 'Lỗi khi tải chi tiết đơn hàng');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    Promise.resolve().then(() => loadOrderDetail());
  }, [loadOrderDetail]);

  // Chỉ tải danh sách chuyến xe khi mở modal "Gán chuyến xe" (giảm request thừa khi xem chi tiết đơn)
  useEffect(() => {
    if (!tripModalOpen) return undefined;
    let active = true;
    getDeliveryTrips({ distributorId: order?.distributorId || getActiveDistributorId() })
      .then((res) => {
        if (active) setTrips(res || []);
      })
      .catch(console.error);
    return () => {
      active = false;
    };
  }, [tripModalOpen, order?.distributorId]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (cancelModalOpen) {
        setCancelModalOpen(false);
        setCancelError('');
      } else if (tripModalOpen) {
        setTripModalOpen(false);
      } else if (deliveryModalOpen) {
        setDeliveryModalOpen(false);
      } else if (promoConfirmModal && !savingOrder) {
        setPromoConfirmModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cancelModalOpen, tripModalOpen, deliveryModalOpen, promoConfirmModal, savingOrder]);

  useEffect(() => {
    if (successMsg) {
      const t = setTimeout(() => setSuccessMsg(''), 4000);
      return () => clearTimeout(t);
    }
  }, [successMsg]);

  // Tính danh sách sản phẩm thiếu tồn kho theo tổng nhu cầu từng productId (gồm cả hàng bán + quà tặng)
  const shortageItems = (() => {
    if (!order?.items) return [];
    const byProd = new Map();
    for (const it of order.items) {
      const qty = Number(it.quantity || 0);
      if (qty <= 0) continue;
      const pid = String(it.productId);
      const prev = byProd.get(pid);
      if (prev) {
        prev.requiredQty += qty;
      } else {
        byProd.set(pid, {
          productId: pid,
          sku: it.productSku,
          name: it.productName,
          unit: it.unit || 'Thu',
          requiredQty: qty,
          availableStock: Number(it.availableStock || 0),
        });
      }
    }
    return [...byProd.values()]
      .filter((p) => p.requiredQty > p.availableStock)
      .map((p) => ({ ...p, shortageQty: p.requiredQty - p.availableStock }));
  })();

  const hasInventoryShortage =
    Boolean(order) &&
    (order.status === 'PENDING' || order.status === 'SUBMITTED') &&
    shortageItems.length > 0;

  // Lifecycle Actions
  const handleConfirmAction = async () => {
    if (hasInventoryShortage) {
      alert(
        `Không thể xác nhận đơn hàng vì đang thiếu tồn kho:\n${shortageItems
          .map((s) => `- [${s.sku}] ${s.name}: cần ${s.requiredQty}, tồn khả dụng ${s.availableStock} (thiếu ${s.shortageQty})`)
          .join('\n')}`,
      );
      return;
    }
    setActionLoading(true);
    try {
      const res = await confirmSalesOrder(id, { distributorId: order?.distributorId });
      setSuccessMsg(res.message || 'Xác nhận đơn hàng và phân bổ lô FEFO thành công');
      await loadOrderDetail();
    } catch (err) {
      alert(err.message || 'Lỗi khi xác nhận đơn hàng');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelSubmit = async () => {
    if (!cancelReason || !cancelReason.trim()) {
      setCancelError('Vui lòng nhập lý do huỷ đơn hàng trước khi bấm Xác nhận!');
      return;
    }
    setCancelError('');
    setActionLoading(true);
    try {
      const res = await cancelSalesOrder(id, { reason: cancelReason.trim() });
      setSuccessMsg(res.message || 'Huỷ đơn hàng thành công');
      setCancelModalOpen(false);
      setCancelReason('');
      await loadOrderDetail();
    } catch (err) {
      alert(err.message || 'Lỗi khi huỷ đơn');
    } finally {
      setActionLoading(false);
    }
  };

  // Logic Sửa số lượng sản phẩm
  const _handleStartEditItem = (item) => {
    setEditingItemId(item.id);
    setEditQty(item.quantity);
    setEditReason('Kế toán/NPP điều chỉnh số lượng đơn hàng');
  };

  const handleCancelEditItem = () => {
    setEditingItemId(null);
    setEditQty('');
    setEditReason('');
  };

  const handleSaveEditItem = async (item) => {
    const num = Number(editQty);
    if (isNaN(num) || num < 0) {
      alert('Số lượng không hợp lệ (phải từ 0 trở lên)');
      return;
    }
    if (num === 0) {
      const confirmZero = await confirm({
        title: 'Cắt giảm sản phẩm về 0',
        message: `Bạn có chắc chắn muốn cắt giảm số lượng sản phẩm "${item.productName}" về 0 (do hết hàng)?`,
        confirmText: 'Xác nhận cắt giảm',
        variant: 'warning'
      });
      if (!confirmZero) return;
    }
    setSavingItem(true);
    try {
      await updateSalesOrderItemQty(id, item.id, {
        newQuantity: num,
        reason: editReason || (num === 0 ? 'Cắt giảm về 0 do hết hàng' : 'Điều chỉnh số lượng đơn hàng')
      });
      setSuccessMsg(`Đã cập nhật số lượng sản phẩm [${item.productSku}] thành ${num}`);
      setEditingItemId(null);
      await loadOrderDetail();
    } catch (err) {
      alert(err.message || 'Lỗi khi cập nhật số lượng');
    } finally {
      setSavingItem(false);
    }
  };

  // --- Chế độ chỉnh sửa đơn hàng (chỉ cho PENDING, SUBMITTED hoặc ALLOCATED khi CHƯA gán chuyến xe) ---
  const hasAssignedTrip = Boolean(order?.deliveryTrip || order?.deliveryTripId);
  const canRemoveFromTrip =
    hasAssignedTrip &&
    ['WAITING_CONFIRM', 'WAITING_SHIP'].includes(order?.deliveryTrip?.status);
  const canEditOrder =
    order &&
    (order.status === 'PENDING' || order.status === 'SUBMITTED' || order.status === 'ALLOCATED') &&
    !hasAssignedTrip;

  const ensureProductsLoaded = async () => {
    if (availableProducts.length > 0) return;
    try {
      const prodRes = await getProducts();
      setAvailableProducts(prodRes.data || prodRes || []);
    } catch (err) {
      console.error('Lỗi tải danh mục sản phẩm:', err);
    }
  };

  const handleStartEditOrder = async () => {
    if (hasAssignedTrip) {
      alert('Đơn hàng đã được gán vào chuyến xe. Không thể chỉnh sửa — chỉ chỉnh sửa được sau khi xoá khỏi chuyến xe!');
      return;
    }
    setIsEditingOrder(true);
    setEditingSkuRowId(null);
    setEditItems(
      (order.items || []).map((it) => ({
        id: it.id,
        productId: it.productId,
        productSku: it.productSku,
        productName: it.productName,
        unit: it.unit,
        quantity: Number(it.quantity),
        originalQuantity: Number(it.quantity),
        unitPrice: Number(it.unitPrice),
        totalAmount: Number(it.totalAmount),
        discountAmount: Number(it.discountAmount || 0),
        isPromotion: Boolean(it.isPromotion),
        promotionName: it.promotionName || '',
        allocations: it.allocations || [],
        isShortage: it.isShortage,
        availableStock: it.availableStock,
        isNew: false,
        isDeleted: false
      }))
    );

    await ensureProductsLoaded();
  };

  const handleCancelEditOrder = () => {
    setIsEditingOrder(false);
    setEditItems([]);
    setEditingSkuRowId(null);
    setPromoConfirmModal(null);
  };

  const handleItemQtyChange = (idx, newQtyStr) => {
    const val = Number(newQtyStr);
    setEditItems((prev) => {
      const updated = [...prev];
      const item = { ...updated[idx] };
      const safeQty = isNaN(val) || val < 0 ? 0 : val;
      item.quantity = safeQty;
      item.totalAmount = safeQty * item.unitPrice;
      item.isDeleted = safeQty === 0;
      updated[idx] = item;
      return updated;
    });
  };

  const handleItemRemove = (idx) => {
    setEditItems((prev) => {
      const updated = [...prev];
      const item = { ...updated[idx] };
      if (item.isNew) {
        if (editingSkuRowId === item.id) setEditingSkuRowId(null);
        return updated.filter((_, i) => i !== idx);
      }
      item.quantity = 0;
      item.isDeleted = true;
      item.totalAmount = 0;
      updated[idx] = item;
      return updated;
    });
  };

  const handleAddInlineProductRow = () => {
    if (hasAssignedTrip) {
      alert('Đơn hàng đã được gán vào chuyến xe, không thể thêm sản phẩm!');
      return;
    }
    const newRowId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setEditItems((prev) => [
      ...prev,
      {
        id: newRowId,
        productId: '',
        productSku: '',
        productName: '',
        unit: 'Thu',
        quantity: 1,
        originalQuantity: 0,
        unitPrice: 0,
        totalAmount: 0,
        discountAmount: 0,
        isPromotion: false,
        promotionName: '',
        allocations: [],
        isShortage: false,
        availableStock: 0,
        isNew: true,
        isDeleted: false
      }
    ]);
    setEditingSkuRowId(newRowId);
    ensureProductsLoaded();
  };

  const handleSelectInlineProduct = (rowIdx, prod) => {
    if (!prod) return;
    const currentRow = editItems[rowIdx];
    const currentQty = Math.max(1, Number(currentRow?.quantity) || 1);

    const existingIdx = editItems.findIndex(
      (it, idx) =>
        idx !== rowIdx &&
        !it.isDeleted &&
        !it.isPromotion &&
        (it.productId?.toString() === prod.id?.toString() || it.productSku === prod.sku),
    );

    if (existingIdx !== -1) {
      setEditItems((prev) =>
        prev
          .map((it, idx) => {
            if (idx !== existingIdx) return it;
            const mergedQty = Number(it.quantity || 0) + currentQty;
            return {
              ...it,
              quantity: mergedQty,
              totalAmount: mergedQty * Number(it.unitPrice || 0),
              isDeleted: false,
            };
          })
          .filter((_, idx) => idx !== rowIdx),
      );
      setSuccessMsg(`Đã cộng thêm ${currentQty} ${prod.unit || 'Thu'} vào mã [${prod.sku}] đang có trong đơn.`);
    } else {
      const price = Number(prod.basePrice || prod.price || 0);
      setEditItems((prev) =>
        prev.map((it, idx) => {
          if (idx !== rowIdx) return it;
          return {
            ...it,
            productId: prod.id,
            productSku: prod.sku,
            productName: prod.name,
            unit: prod.unit || 'Thu',
            quantity: currentQty,
            unitPrice: price,
            totalAmount: currentQty * price,
            isDeleted: false,
          };
        }),
      );
    }

    setEditingSkuRowId(null);
  };

  const handleSaveOrderChanges = async () => {
    if (hasAssignedTrip) {
      alert('Đơn hàng đã được gán vào chuyến xe. Chỉ chỉnh sửa được sau khi xoá khỏi chuyến xe!');
      setIsEditingOrder(false);
      return;
    }
    const unselectedNewRows = editItems.filter((it) => it.isNew && !it.isDeleted && !it.productId);
    if (unselectedNewRows.length > 0) {
      alert('Có dòng mới chưa chọn sản phẩm. Vui lòng nhập mã SP để chọn sản phẩm hoặc xoá dòng trống trước khi lưu!');
      return;
    }

    const activePaidItems = editItems.filter(
      (it) => !it.isDeleted && !it.isPromotion && it.productId && Number(it.quantity) > 0,
    );
    if (activePaidItems.length === 0) {
      alert('Đơn hàng phải có ít nhất 1 sản phẩm đặt mua. Không thể xoá tất cả sản phẩm khỏi đơn!');
      return;
    }

    const paidItemsPayload = activePaidItems.map((it) => ({
      productId: it.productId,
      name: it.productName,
      quantity: Number(it.quantity),
      unitPrice: Number(it.unitPrice),
    }));

    // Tổng hợp danh sách thay đổi so với đơn ban đầu để hiển thị ở bước xác nhận khuyến mãi
    const oldPaidItems = (order.items || []).filter((it) => !it.isPromotion);
    const oldByPid = new Map(oldPaidItems.map((it) => [String(it.productId), it]));
    const newByPid = new Map(activePaidItems.map((it) => [String(it.productId), it]));
    const changesSummary = [];

    for (const it of activePaidItems) {
      const oldIt = oldByPid.get(String(it.productId));
      if (!oldIt) {
        changesSummary.push({
          type: 'ADD',
          label: `Thêm [${it.productSku}] ${it.productName} (SL: ${it.quantity})`,
        });
      } else if (Number(oldIt.quantity) !== Number(it.quantity)) {
        changesSummary.push({
          type: 'UPDATE',
          label: `Sửa SL [${it.productSku}] ${it.productName}: ${Number(oldIt.quantity)} → ${Number(it.quantity)}`,
        });
      }
    }
    for (const oldIt of oldPaidItems) {
      if (!newByPid.has(String(oldIt.productId))) {
        changesSummary.push({
          type: 'REMOVE',
          label: `Xoá [${oldIt.productSku}] ${oldIt.productName} (SL cũ: ${Number(oldIt.quantity)})`,
        });
      }
    }

    setEvaluatingPromo(true);
    try {
      const evalResult = await evaluateOrderPromotions({
        distributorId: order?.distributorId,
        items: paidItemsPayload,
      });

      const oldSubtotal = oldPaidItems.reduce(
        (sum, it) => sum + Number(it.quantity || 0) * Number(it.unitPrice || 0),
        0,
      );
      const oldDiscount = Number(order.totalDiscountAmount || 0);
      const oldGifts = (order.items || []).filter((it) => it.isPromotion);

      setPromoConfirmModal({
        evalResult,
        paidItemsPayload,
        changesSummary,
        oldSubtotal,
        oldDiscount,
        oldGifts,
      });
    } catch (err) {
      alert(err.message || 'Lỗi khi kiểm tra khuyến mãi trước khi lưu');
    } finally {
      setEvaluatingPromo(false);
    }
  };

  const handleConfirmSaveWithPromotions = async () => {
    if (!promoConfirmModal) return;
    if (hasAssignedTrip) {
      alert('Đơn hàng đã được gán vào chuyến xe. Không thể lưu chỉnh sửa!');
      setPromoConfirmModal(null);
      setIsEditingOrder(false);
      return;
    }
    setSavingOrder(true);
    try {
      const res = await syncSalesOrderItems(id, {
        items: promoConfirmModal.paidItemsPayload,
        distributorId: order?.distributorId,
      });
      setPromoConfirmModal(null);
      setSuccessMsg(res.message || 'Đã lưu thay đổi đơn hàng và cập nhật khuyến mãi thành công!');
      setIsEditingOrder(false);
      setEditItems([]);
      setEditingSkuRowId(null);
      await loadOrderDetail();
    } catch (err) {
      alert(err.message || 'Lỗi khi lưu thay đổi đơn hàng');
    } finally {
      setSavingOrder(false);
    }
  };

  const handleTripSubmit = async () => {
    if (!selectedTripId) {
      alert('Vui lòng chọn chuyến xe');
      return;
    }
    setActionLoading(true);
    try {
      const res = await assignTripSalesOrder(id, { tripId: selectedTripId });
      setSuccessMsg(res.message || 'Gán chuyến xe thành công');
      setTripModalOpen(false);
      await loadOrderDetail();
    } catch (err) {
      alert(err.message || 'Lỗi khi gán xe');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemoveOrderFromTrip = async () => {
    if (!order?.deliveryTrip?.id) return;
    const ok = await confirm({
      title: 'Xoá đơn khỏi chuyến xe',
      message: `Xác nhận xoá đơn [${order.orderCode}] khỏi chuyến xe [${order.deliveryTrip.tripCode}]? Sau khi xoá, đơn sẽ quay về trạng thái Chờ giao (ALLOCATED) và có thể chỉnh sửa lại sản phẩm.`,
      confirmText: 'Xoá khỏi chuyến xe',
      variant: 'danger',
    });
    if (!ok) return;

    setActionLoading(true);
    try {
      const res = await removeOrderFromTrip(
        order.deliveryTrip.id,
        order.id,
        'Xoá khỏi chuyến xe để chỉnh sửa đơn hàng',
        order.distributorId,
      );
      setSuccessMsg(res.message || `Đã xoá đơn ${order.orderCode} khỏi chuyến xe. Bạn có thể bấm "Sửa đơn hàng" ngay bây giờ.`);
      await loadOrderDetail();
    } catch (err) {
      alert(err.message || 'Không thể xoá đơn khỏi chuyến xe');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeliverySubmit = async () => {
    setActionLoading(true);
    try {
      const res = await confirmDeliverySalesOrder(id, { isSuccess: deliverySuccess, note: deliveryNote });
      setSuccessMsg(res.message || 'Xác nhận giao hàng thành công');
      setDeliveryModalOpen(false);
      await loadOrderDetail();
    } catch (err) {
      alert(err.message || 'Lỗi xác nhận giao hàng');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCloseAction = async () => {
    setActionLoading(true);
    try {
      const res = await closeSalesOrder(id);
      setSuccessMsg(res.message || 'Đóng đơn hàng thành công');
      await loadOrderDetail();
    } catch (err) {
      alert(err.message || 'Lỗi khi đóng đơn');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return <div className="detail-loading">Đang tải thông tin đơn hàng...</div>;
  }

  if (error || !order) {
    return (
      <div className="detail-error-container">
        <AlertTriangle size={32} color="#dc2626" />
        <p>{error || 'Không tìm thấy đơn hàng'}</p>
        <Link to="/sales/sales-orders" className="btn-secondary">
          <ArrowLeft size={16} /> Quay lại danh sách
        </Link>
      </div>
    );
  }

  const activeEditDiscount = editItems
    .filter((it) => !it.isDeleted)
    .reduce((sum, it) => sum + Number(it.discountAmount || 0), 0);
  const displayTotalAmount = isEditingOrder
    ? editItems
        .filter((it) => !it.isDeleted && !it.isPromotion && it.productId)
        .reduce((sum, it) => sum + Number(it.totalAmount || 0), 0)
    : Number(order.totalAmount || 0);
  const displayDiscountAmount = isEditingOrder
    ? activeEditDiscount > 0
      ? activeEditDiscount
      : Number(order.totalDiscountAmount || 0)
    : Number(order.totalDiscountAmount || 0);
  const finalPayableAmount = isEditingOrder
    ? Math.max(0, displayTotalAmount - displayDiscountAmount)
    : order.finalAmount != null
      ? Number(order.finalAmount)
      : Math.max(0, Number(order.totalAmount || 0) - Number(order.totalDiscountAmount || 0));

  const promoBenefits = (isEditingOrder ? editItems : order.items).filter(
    (it) => !it.isDeleted && (it.isPromotion || Number(it.discountAmount) > 0),
  );

  return (
    <div className="sales-order-detail-page">
      {successMsg && (
        <div className="detail-toast-success">
          <CheckCircle2 size={16} /> {successMsg}
        </div>
      )}

      <div className="so-detail-top-nav">
        <Link to="/sales/sales-orders" className="dms-btn dms-btn-outline">
          <ArrowLeft size={14} /> Quay lại danh sách đơn hàng
        </Link>
        <div className="so-detail-top-badges">
          <span className={`status-badge-lg ${order.status.toLowerCase()}`}>
            {STATUS_LABELS[order.status] || order.status}
          </span>
        </div>
      </div>

      {/* Main Document Shell (Image 3 Style: CHI TIẾT ĐƠN ĐẶT HÀNG) */}
      <DmsDocumentShell
        title={`Chi tiết đơn bán hàng • ${order.orderCode}`}
        icon={FileText}
        metaFields={[
          { label: 'Số phiếu', value: order.orderCode, highlight: true },
          {
            label: 'Ngày giao DK',
            value: new Date(order.expectedDate).toLocaleDateString('vi-VN'),
          },
          {
            label: 'Ngày tạo',
            value: new Date(order.createdAt).toLocaleString('vi-VN'),
          },
          {
            label: 'Khách hàng',
            value: `[${order.retailerCode}] ${order.retailerName}`,
            highlight: true,
          },
          { label: 'Điện thoại', value: order.retailerPhone || 'Chưa cập nhật' },
          {
            label: 'Nhân viên QL',
            value: `${order.vnbhName || '—'} ${order.vnbhCode ? `(${order.vnbhCode})` : ''}`,
          },
          { label: 'Địa chỉ', value: order.retailerAddress, fullWidth: true },
          {
            label: 'Kho xuất / Loại',
            value: `${order.warehouseName} (${order.orderType === 'IMMEDIATE' ? 'Giao ngay' : 'Giao sau'})`,
          },
          {
            label: 'Chuyến xe',
            value: order.deliveryTrip ? (
              <Link to={`/logistics/delivery-trips/${order.deliveryTrip.id}`} className="order-trip-link">
                {order.deliveryTrip.tripCode} ({order.deliveryTrip.driverName || 'Chưa gán tài xế'})
              </Link>
            ) : (
              'Chưa điều phối'
            ),
          },
          {
            label: 'Tình trạng',
            value: STATUS_LABELS[order.status] || order.status,
            highlight: true,
          },
        ]}
        footerActions={
          <>
            <button type="button" className="dms-btn dms-btn-outline" onClick={() => window.print()}>
              <Printer size={14} /> In phiếu đơn
            </button>

            {order.deliveryTrip && (
              <>
                <button
                  type="button"
                  className="dms-btn dms-btn-outline"
                  onClick={() => setIsRpt004PrintOpen(true)}
                >
                  <Printer size={14} /> In RPT004
                </button>
                <button
                  type="button"
                  className="dms-btn dms-btn-outline"
                  onClick={() => setIsDispatchConsoleOpen(true)}
                >
                  <SlidersHorizontal size={14} /> Điều phối xe
                </button>
              </>
            )}

            {!isEditingOrder && canEditOrder && (
              <button
                type="button"
                className="dms-btn dms-btn-blue"
                onClick={handleStartEditOrder}
              >
                <Edit3 size={14} /> Sửa đơn hàng
              </button>
            )}

            {isEditingOrder && (
              <>
                <button
                  type="button"
                  className="dms-btn dms-btn-outline"
                  onClick={handleAddInlineProductRow}
                  disabled={savingOrder}
                >
                  <Plus size={14} /> Thêm sản phẩm
                </button>
                <button
                  type="button"
                  className="dms-btn dms-btn-green"
                  onClick={handleSaveOrderChanges}
                  disabled={savingOrder || evaluatingPromo}
                >
                  <Save size={14} />{' '}
                  {evaluatingPromo
                    ? 'Đang kiểm tra KM...'
                    : savingOrder
                      ? 'Đang lưu...'
                      : 'Lưu thay đổi'}
                </button>
                <button
                  type="button"
                  className="dms-btn dms-btn-outline"
                  onClick={handleCancelEditOrder}
                  disabled={savingOrder}
                >
                  <X size={14} /> Huỷ sửa
                </button>
              </>
            )}

            {(order.status === 'PENDING' || order.status === 'SUBMITTED') && !isEditingOrder && (
              <>
                <button
                  type="button"
                  className="dms-btn dms-btn-navy"
                  onClick={handleConfirmAction}
                  disabled={actionLoading || hasInventoryShortage}
                  title={
                    hasInventoryShortage
                      ? 'Không thể xác nhận: đơn hàng đang có sản phẩm thiếu tồn kho'
                      : 'Duyệt đơn và tự động phân bổ giữ chỗ theo FEFO'
                  }
                >
                  <Check size={14} />{' '}
                  {hasInventoryShortage ? 'Không thể xác nhận (Thiếu tồn)' : 'Duyệt & Xác nhận (FEFO)'}
                </button>
                <button
                  type="button"
                  className="dms-btn dms-btn-danger"
                  onClick={() => setCancelModalOpen(true)}
                  disabled={actionLoading}
                >
                  <Ban size={14} /> Huỷ đơn
                </button>
              </>
            )}

            {order.status === 'ALLOCATED' && !hasAssignedTrip && (
              <>
                <button
                  type="button"
                  className="dms-btn dms-btn-navy"
                  onClick={() => setTripModalOpen(true)}
                  disabled={actionLoading}
                >
                  <Truck size={14} /> Gán chuyến xe
                </button>
                <button
                  type="button"
                  className="dms-btn dms-btn-danger"
                  onClick={() => setCancelModalOpen(true)}
                  disabled={actionLoading}
                >
                  <Ban size={14} /> Huỷ đơn
                </button>
              </>
            )}

            {canRemoveFromTrip && !isEditingOrder && (
              <button
                type="button"
                className="dms-btn dms-btn-danger"
                onClick={handleRemoveOrderFromTrip}
                disabled={actionLoading}
              >
                <Trash2 size={14} /> Xoá khỏi chuyến xe
              </button>
            )}

            {order.status === 'SHIPPED' && (
              <button
                type="button"
                className="dms-btn dms-btn-green"
                onClick={() => setDeliveryModalOpen(true)}
                disabled={actionLoading}
              >
                <PackageCheck size={14} /> Xác nhận giao hàng
              </button>
            )}

            {order.status === 'DELIVERED' && (
              <button
                type="button"
                className="dms-btn dms-btn-green"
                onClick={handleCloseAction}
                disabled={actionLoading}
              >
                <CheckCircle2 size={14} /> Đối soát & Đóng đơn
              </button>
            )}

            <button
              type="button"
              className="dms-btn dms-btn-danger"
              onClick={() => navigate('/sales/sales-orders')}
            >
              Đóng
            </button>
          </>
        }
      >
        <div className="dms-doc-split-grid">
          {/* Left: Product Line Items & Summary (with Bằng chữ) */}
          <div className="so-doc-left-pane">
            <div className="so-section-head-row">
              <h4 className="dms-doc-subhead">
                Danh sách sản phẩm đặt hàng ({(isEditingOrder ? editItems.filter((it) => !it.isDeleted) : order.items).length} dòng)
              </h4>
              {isEditingOrder && canEditOrder && (
                <button
                  type="button"
                  className="so-btn-inline-add"
                  onClick={handleAddInlineProductRow}
                  disabled={savingOrder}
                >
                  <Plus size={13} /> Thêm sản phẩm
                </button>
              )}
            </div>
            {hasAssignedTrip && (
              <div className="so-trip-lock-banner">
                <div className="so-trip-lock-text">
                  <AlertCircle size={15} />
                  <span>
                    Đơn đã gán chuyến xe <strong>{order.deliveryTrip?.tripCode}</strong> — không thể chỉnh sửa sản phẩm.{' '}
                    {canRemoveFromTrip
                      ? 'Chỉ chỉnh sửa được sau khi xoá đơn khỏi chuyến xe.'
                      : 'Chuyến xe đang vận chuyển hoặc đã hoàn tất nên không thể chỉnh sửa.'}
                  </span>
                </div>
                {canRemoveFromTrip && (
                  <button
                    type="button"
                    className="so-btn-unlock-trip"
                    onClick={handleRemoveOrderFromTrip}
                    disabled={actionLoading}
                  >
                    <Trash2 size={13} /> Xoá khỏi chuyến xe để sửa
                  </button>
                )}
              </div>
            )}
            <div className="dms-ledger-table-wrap">
              <table className="dms-ledger-table">
                <thead>
                  <tr>
                    <th className="text-center" style={{ width: '40px' }}>TT</th>
                    <th>Mã SP</th>
                    <th>Tên SP</th>
                    <th className="text-center">Đvt</th>
                    <th className="text-right">SL</th>
                    <th className="text-right">Đơn giá</th>
                    <th className="text-right">Thành tiền</th>
                    <th className="text-right">Chiết khấu</th>
                    <th>Lô FEFO & Tồn</th>
                    {isEditingOrder && <th className="text-center">Xoá</th>}
                  </tr>
                </thead>
                <tbody>
                  {(isEditingOrder ? editItems : order.items).map((item, idx) => {
                    const showInlinePicker =
                      isEditingOrder &&
                      item.isNew &&
                      (!item.productId || editingSkuRowId === item.id);

                    return (
                      <tr
                        key={item.id || idx}
                        className={`${item.isDeleted ? 'row-will-delete' : ''} ${item.isPromotion ? 'promo-row-highlight' : ''} ${item.isNew ? 'so-row-new' : ''}`}
                      >
                        <td className="text-center">{idx + 1}</td>
                        {showInlinePicker ? (
                          <td colSpan={2}>
                            <div className="so-inline-picker-cell">
                              <InlineSkuProductPicker
                                products={availableProducts}
                                existingItems={editItems}
                                currentRowId={item.id}
                                initialQuery={item.productSku || ''}
                                autoOpen
                                onSelect={(prod) => handleSelectInlineProduct(idx, prod)}
                                onCancelChange={() => setEditingSkuRowId(null)}
                              />
                              {!item.productId && (
                                <span className="so-badge-new">Mới</span>
                              )}
                            </div>
                          </td>
                        ) : (
                          <>
                            <td>
                              <div className="so-sku-cell">
                                <code>{item.productSku}</code>
                                {item.isNew && (
                                  <>
                                    <span className="so-badge-new">Mới</span>
                                    {isEditingOrder && (
                                      <button
                                        type="button"
                                        className="so-btn-change-sku"
                                        onClick={() => setEditingSkuRowId(item.id)}
                                        title="Đổi mã sản phẩm"
                                      >
                                        Đổi
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                            <td>
                              <div style={{ fontWeight: 600 }}>
                                <span style={item.isDeleted ? { textDecoration: 'line-through', color: '#dc2626' } : {}}>
                                  {item.productName}
                                </span>
                              </div>
                              {item.isPromotion && (
                                <div className="so-inline-promo">
                                  🎁 Hàng tặng 0đ{item.promotionName ? `: ${item.promotionName}` : ''}
                                </div>
                              )}
                            </td>
                          </>
                        )}
                        <td className="text-center">{item.unit}</td>
                        <td className="text-right" style={{ fontWeight: 600 }}>
                          {isEditingOrder ? (
                            item.isPromotion ? (
                              <span className="so-muted-italic">{item.quantity} (tự tính lại)</span>
                            ) : (
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <input
                                  type="number"
                                  min={item.isNew ? 1 : 0}
                                  className={`edit-order-qty-input ${item.isDeleted ? 'deleted' : ''}`}
                                  value={item.quantity}
                                  onChange={(e) => handleItemQtyChange(idx, e.target.value)}
                                />
                                {item.isDeleted && <span className="badge-will-delete">Xoá</span>}
                              </div>
                            )
                          ) : editingItemId === item.id ? (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <input
                                type="number"
                                min="0"
                                className="dms-input"
                                style={{ width: '64px', textAlign: 'right' }}
                                value={editQty}
                                onChange={(e) => setEditQty(e.target.value)}
                                autoFocus
                              />
                              <button
                                type="button"
                                className="dms-btn dms-btn-green"
                                style={{ padding: '4px 6px' }}
                                onClick={() => handleSaveEditItem(item)}
                                disabled={savingItem}
                              >
                                <Check size={12} />
                              </button>
                              <button
                                type="button"
                                className="dms-btn dms-btn-outline"
                                style={{ padding: '4px 6px' }}
                                onClick={handleCancelEditItem}
                                disabled={savingItem}
                              >
                                <X size={12} />
                              </button>
                            </div>
                          ) : (
                            <span style={Number(item.quantity) === 0 ? { color: '#dc2626', textDecoration: 'line-through' } : {}}>
                              {item.quantity}
                            </span>
                          )}
                        </td>
                        <td className="text-right">
                          {item.isPromotion ? '0' : item.productId ? formatCurrency(item.unitPrice) : '—'}
                        </td>
                        <td className="text-right" style={{ fontWeight: 600 }}>
                          {item.isPromotion ? '0' : item.productId ? formatCurrency(item.totalAmount) : '—'}
                        </td>
                        <td className="text-right" style={{ color: Number(item.discountAmount) > 0 ? '#7c3aed' : undefined }}>
                          {Number(item.discountAmount) > 0 ? formatCurrency(item.discountAmount) : '0'}
                        </td>
                        <td>
                          {isEditingOrder ? (
                            <span className="so-muted-italic">Tự phân bổ lại khi lưu</span>
                          ) : (
                            <div className="so-lot-stack">
                              {item.allocations && item.allocations.length > 0 ? (
                                item.allocations.map((a) => (
                                  <span key={a.id} className="lot-badge">
                                    {a.lotNumber} ({a.quantity})
                                    {a.expiryDate && ` · ${new Date(a.expiryDate).toLocaleDateString('vi-VN')}`}
                                  </span>
                                ))
                              ) : (
                                <span className="so-muted-italic">
                                  {order.status === 'PENDING' ? 'FEFO khi duyệt' : 'Chưa phân bổ'}
                                </span>
                              )}
                              <span className={`item-stock-tag ${item.isShortage ? 'shortage' : 'enough'}`}>
                                {item.isShortage ? `Thiếu (${item.availableStock})` : `Đủ (${item.availableStock})`}
                              </span>
                            </div>
                          )}
                        </td>
                        {isEditingOrder && (
                          <td className="text-center">
                            {item.isPromotion ? (
                              <span className="so-muted-italic">—</span>
                            ) : (
                              <button
                                type="button"
                                className="btn-remove-row-item"
                                onClick={() => handleItemRemove(idx)}
                                title={item.isDeleted ? 'Đã đánh dấu xoá' : 'Xoá sản phẩm'}
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={6} className="text-right" style={{ color: '#0f172a' }}>
                      Tổng cộng (1):
                    </td>
                    <td className="text-right" style={{ color: '#0f172a' }}>
                      {formatCurrency(displayTotalAmount)} đ
                    </td>
                    <td className="text-right" style={{ color: '#7c3aed' }}>
                      {formatCurrency(displayDiscountAmount)} đ
                    </td>
                    <td colSpan={isEditingOrder ? 2 : 1} />
                  </tr>
                  <tr>
                    <td colSpan={6} className="text-right" style={{ color: '#152b44' }}>
                      Phải thanh toán = (1) - Chiết khấu:
                    </td>
                    <td colSpan={2} className="text-right" style={{ fontSize: '14px', color: '#b91c1c' }}>
                      {formatCurrency(finalPayableAmount)} đ
                    </td>
                    <td colSpan={isEditingOrder ? 2 : 1} />
                  </tr>
                  <tr>
                    <td colSpan={isEditingOrder ? 10 : 9} className="so-words-row">
                      <span>Bằng chữ:</span>{' '}
                      <em>{numberToVietnameseWords(finalPayableAmount)}</em>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="so-promo-below-items">
              <h4 className="dms-doc-subhead">
                Danh sách chương trình KM nhận được ({promoBenefits.length})
              </h4>
              <div className="dms-ledger-table-wrap">
                <table className="dms-ledger-table">
                  <thead>
                    <tr>
                      <th>Tên chương trình / Cơ chế</th>
                      <th>Sản phẩm KM</th>
                      <th className="text-right">SL / Giá trị</th>
                    </tr>
                  </thead>
                  <tbody>
                    {promoBenefits.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="text-center" style={{ color: '#64748b', padding: '16px' }}>
                          Đơn hàng không áp dụng chương trình khuyến mãi
                        </td>
                      </tr>
                    ) : (
                      promoBenefits.map((pb, pIdx) => (
                        <tr key={pb.id || pIdx}>
                          <td>{pb.promotionName || (pb.isPromotion ? 'Tặng hàng FOC (0đ)' : 'Chiết khấu dòng hàng')}</td>
                          <td>{pb.productName}</td>
                          <td className="text-right" style={{ fontWeight: 600 }}>
                            {pb.isPromotion
                              ? `${pb.quantity} ${pb.unit || ''}`
                              : `-${formatCurrency(pb.discountAmount)} đ`}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right: Delivery Map */}
          <div className="so-doc-right-pane">
            <h4 className="dms-doc-subhead">Vị trí giao hàng & Điều phối</h4>
            <div className="so-map-card">
              <MiniDeliveryMap
                lat={order.retailerLatitude}
                lng={order.retailerLongitude}
                retailerName={order.retailerName}
                address={order.retailerAddress}
                phone={order.retailerPhone}
              />
              <div className="so-map-actions">
                {order.deliveryTrip ? (
                  <button
                    type="button"
                    className="dms-btn dms-btn-steel"
                    style={{ width: '100%' }}
                    onClick={() => setIsDispatchConsoleOpen(true)}
                  >
                    <SlidersHorizontal size={14} /> Mở bàn điều phối & bốc xếp xe
                  </button>
                ) : (
                  order.status === 'ALLOCATED' && (
                    <button
                      type="button"
                      className="dms-btn dms-btn-steel"
                      style={{ width: '100%' }}
                      onClick={() => setTripModalOpen(true)}
                    >
                      <Truck size={14} /> Điều phối / Gán chuyến xe
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      </DmsDocumentShell>

      {/* Status History Timeline (Audit Trail) */}
      <div id="order-history" className="detail-table-card">
        <div className="card-title-bar">
          <h3>Lịch sử đơn hàng & chuyển trạng thái ({(order.statusHistory || []).length})</h3>
        </div>
        <div className="timeline-container">
          {(!order.statusHistory || order.statusHistory.length === 0) ? (
            <div className="so-muted-italic">Chưa có bản ghi lịch sử nào cho đơn hàng này.</div>
          ) : (
            order.statusHistory.map((h) => (
              <div key={h.id} className="timeline-step">
                <div className="timeline-marker"></div>
                <div className="timeline-content">
                  <div className="timeline-header">
                    <span className="timeline-status">
                      {getHistoryActionTitle(h)}
                    </span>
                    <span className="timeline-time">
                      <Clock size={12} /> {new Date(h.changedAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <div className="timeline-user">
                    Thực hiện bởi: <strong>{h.changedBy}</strong>
                  </div>
                  {h.reason && (
                    <div className="timeline-reason">
                      <strong>Lý do:</strong> {h.reason}
                    </div>
                  )}
                  {h.notes && (
                    <div className="timeline-notes">
                      {h.notes}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Modal Xác nhận Khuyến mãi trước khi lưu thay đổi đơn hàng */}
      {promoConfirmModal && (
        <div
          className="modal-overlay"
          onClick={() => !savingOrder && setPromoConfirmModal(null)}
        >
          <div
            className="action-modal-container so-promo-confirm-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div className="so-promo-confirm-title">
                <Sparkles size={18} color="#0066da" />
                <h3>Xác nhận khuyến mãi trước khi lưu • {order.orderCode}</h3>
              </div>
              <button
                type="button"
                className="btn-close"
                disabled={savingOrder}
                onClick={() => setPromoConfirmModal(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body so-promo-confirm-body">
              {promoConfirmModal.changesSummary.length > 0 && (
                <div className="so-promo-block">
                  <div className="so-promo-block-title">Thay đổi sản phẩm vừa chỉnh sửa</div>
                  <ul className="so-promo-changes-list">
                    {promoConfirmModal.changesSummary.map((ch, i) => (
                      <li key={i} className={`ch-${ch.type.toLowerCase()}`}>
                        {ch.label}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(() => {
                const res = promoConfirmModal.evalResult || {};
                const newSubtotal = Number(res.subtotal ?? displayTotalAmount);
                const newDiscount = Number(res.totalDiscountAmount || 0);
                const newFinal = Number(res.finalAmount ?? Math.max(0, newSubtotal - newDiscount));
                const newGifts = res.freeItems || [];
                const appliedPromos = res.appliedPromotions || [];
                const upsellHints = res.upsellHints || [];
                const lostDiscount = promoConfirmModal.oldDiscount > 0 && newDiscount < promoConfirmModal.oldDiscount;
                const lostGifts = promoConfirmModal.oldGifts.length > 0 && newGifts.length < promoConfirmModal.oldGifts.length;

                return (
                  <>
                    {(lostDiscount || lostGifts) && (
                      <div className="so-promo-warning-box">
                        <AlertTriangle size={16} />
                        <div>
                          <strong>Lưu ý thay đổi quyền lợi khuyến mãi:</strong>
                          <span>
                            {lostDiscount &&
                              ` Chiết khấu giảm từ ${formatCurrency(promoConfirmModal.oldDiscount)} đ xuống ${formatCurrency(newDiscount)} đ.`}
                            {lostGifts &&
                              ` Quà tặng thay đổi từ ${promoConfirmModal.oldGifts.length} dòng xuống ${newGifts.length} dòng do thay đổi điều kiện đơn hàng.`}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="so-promo-summary-grid">
                      <div className="so-promo-metric">
                        <span>Tổng tiền hàng mới</span>
                        <strong>{formatCurrency(newSubtotal)} đ</strong>
                      </div>
                      <div className="so-promo-metric is-discount">
                        <span>Chiết khấu KM mới (trước: {formatCurrency(promoConfirmModal.oldDiscount)} đ)</span>
                        <strong>- {formatCurrency(newDiscount)} đ</strong>
                      </div>
                      <div className="so-promo-metric is-final">
                        <span>Phải thanh toán sau KM</span>
                        <strong>{formatCurrency(newFinal)} đ</strong>
                      </div>
                    </div>

                    <div className="so-promo-block">
                      <div className="so-promo-block-title">
                        Chương trình khuyến mãi đạt điều kiện ({appliedPromos.length})
                      </div>
                      {appliedPromos.length === 0 ? (
                        <div className="so-promo-empty">
                          Đơn hàng sau chỉnh sửa hiện chưa đủ điều kiện áp dụng chương trình khuyến mãi nào.
                        </div>
                      ) : (
                        <div className="so-promo-applied-list">
                          {appliedPromos.map((p, idx) => (
                            <div key={p.id || idx} className="so-promo-applied-item">
                              <div>
                                <div className="so-promo-name">{p.name}</div>
                                {p.description && (
                                  <div className="so-promo-desc">{p.description}</div>
                                )}
                              </div>
                              <div className="so-promo-val">
                                {Number(p.discountAmount) > 0
                                  ? `- ${formatCurrency(p.discountAmount)} đ`
                                  : 'Tặng hàng'}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {newGifts.length > 0 && (
                      <div className="so-promo-block">
                        <div className="so-promo-block-title">
                          <Gift size={14} /> Quà tặng 0đ đi kèm sau chỉnh sửa ({newGifts.length} dòng)
                        </div>
                        <div className="so-promo-gifts-list">
                          {newGifts.map((g, idx) => (
                            <div key={idx} className="so-promo-gift-row">
                              <span>
                                <code>{g.sku || `SP #${g.productId}`}</code> {g.productName || g.name}
                              </span>
                              <strong>+ {g.quantity} {g.unit || 'Thu'} (0 đ)</strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {upsellHints.length > 0 && (
                      <div className="so-promo-upsell-box">
                        <div className="so-promo-upsell-title">Gợi ý để nhận thêm ưu đãi:</div>
                        <ul>
                          {upsellHints.map((hint, idx) => (
                            <li key={idx}>{hint.message || hint.description || hint}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="dms-btn dms-btn-outline"
                disabled={savingOrder}
                onClick={() => setPromoConfirmModal(null)}
              >
                Quay lại sửa tiếp
              </button>
              <button
                type="button"
                className="dms-btn dms-btn-green"
                disabled={savingOrder}
                onClick={handleConfirmSaveWithPromotions}
              >
                <Check size={14} /> {savingOrder ? 'Đang lưu...' : 'Xác nhận KM & Lưu đơn hàng'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Huỷ đơn */}
      {cancelModalOpen && (
        <div className="modal-overlay">
          <div className="action-modal-container">
            <div className="modal-header">
              <h3>Huỷ đơn hàng {order.orderCode}</h3>
              <button className="btn-close" onClick={() => { setCancelModalOpen(false); setCancelError(''); }}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              {cancelError && (
                <div style={{ background: '#fef2f2', border: '1px solid #f87171', color: '#b91c1c', padding: '10px 12px', borderRadius: '6px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                  <AlertCircle size={16} />
                  <span>{cancelError}</span>
                </div>
              )}
              <p className="modal-desc">
                {order.status === 'ALLOCATED' 
                  ? 'Đơn hàng đang ở trạng thái Chờ giao (đã giữ chỗ lô). Khi huỷ đơn, tồn kho giữ chỗ sẽ tự động được hoàn trả về kho.' 
                  : 'Vui lòng nhập lý do huỷ đơn hàng:'}
              </p>
              <div className="form-group">
                <label>Lý do huỷ <span style={{ color: 'red' }}>*</span></label>
                <textarea 
                  rows="3"
                  className="modal-textarea"
                  style={cancelError ? { borderColor: '#ef4444', background: '#fff5f5' } : {}}
                  value={cancelReason}
                  onChange={(e) => {
                    setCancelReason(e.target.value);
                    if (cancelError) setCancelError('');
                  }}
                  placeholder="Nhập lý do huỷ đơn..."
                  autoFocus
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => { setCancelModalOpen(false); setCancelError(''); }}>
                Đóng
              </button>
              <button className="btn-danger" onClick={handleCancelSubmit} disabled={actionLoading}>
                <Ban size={15} /> Xác nhận Huỷ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Gán xe */}
      {tripModalOpen && (
        <div className="modal-overlay">
          <div className="action-modal-container">
            <div className="modal-header">
              <h3>Gán chuyến xe giao hàng</h3>
              <button className="btn-close" onClick={() => setTripModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Chọn chuyến xe có sẵn <span style={{ color: 'red' }}>*</span></label>
                <select 
                  className="modal-select"
                  value={selectedTripId}
                  onChange={(e) => setSelectedTripId(e.target.value)}
                >
                  <option value="">-- Chọn chuyến xe --</option>
                  {trips.map(t => (
                    <option key={t.id} value={t.id}>
                      [{t.tripCode}] - Tài xế: {t.driverName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="trip-create-inline-box">
                <span>Hoặc khởi tạo chuyến xe mới và xếp đơn này lên xe ngay:</span>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => {
                    setTripModalOpen(false);
                    setIsCreateTripModalOpen(true);
                  }}
                >
                  <Plus size={14} /> Tạo chuyến xe mới cho đơn này
                </button>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setTripModalOpen(false)}>
                Đóng
              </button>
              <button className="btn-primary" onClick={handleTripSubmit} disabled={actionLoading}>
                <Truck size={15} /> Xác nhận Gán xe
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Giao hàng */}
      {deliveryModalOpen && (
        <div className="modal-overlay">
          <div className="action-modal-container">
            <div className="modal-header">
              <h3>Xác nhận giao hàng</h3>
              <button className="btn-close" onClick={() => setDeliveryModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group radio-group">
                <label>
                  <input 
                    type="radio" 
                    name="deliv" 
                    checked={deliverySuccess} 
                    onChange={() => setDeliverySuccess(true)}
                  /> Giao thành công (Xuất kho vật lý)
                </label>
                <label>
                  <input 
                    type="radio" 
                    name="deliv" 
                    checked={!deliverySuccess} 
                    onChange={() => setDeliverySuccess(false)}
                  /> Giao thất bại (Quay về Chờ giao)
                </label>
              </div>
              <div className="form-group">
                <label>Ghi chú</label>
                <input 
                  type="text"
                  className="modal-input"
                  value={deliveryNote}
                  onChange={(e) => setDeliveryNote(e.target.value)}
                  placeholder="Ghi chú người nhận hoặc nguyên nhân giao thất bại..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setDeliveryModalOpen(false)}>
                Đóng
              </button>
              <button className="btn-primary" onClick={handleDeliverySubmit} disabled={actionLoading}>
                <CheckCircle2 size={15} /> Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* KHUNG IN PHIẾU BÁN HÀNG CHUẨN A4 (CHỈ HIỂN THỊ KHI IN) */}
      {/* ============================================================ */}
      <div className="printable-order-sheet">
        <div className="print-header">
          <div className="print-company-info">
            <h2 className="company-name">HỆ THỐNG PHÂN PHỐI DMS - TRADE LEDGER</h2>
            <p>Địa chỉ kho: {order.warehouseName || 'Kho chính'}</p>
            <p>Hotline: 1900-0000 | Email: support@tradeledger.dms</p>
          </div>
          <div className="print-order-badge">
            <h1 className="print-title">PHIẾU BÁN HÀNG & GIAO HÀNG</h1>
            <p className="print-code">Mã đơn: <strong>{order.orderCode}</strong></p>
            <p className="print-date">Ngày tạo: {new Date(order.createdAt).toLocaleDateString('vi-VN')} {new Date(order.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</p>
          </div>
        </div>

        <div className="print-divider"></div>

        <div className="print-meta-grid">
          <div className="print-meta-col">
            <p><strong>Khách hàng / Đại lý:</strong> {order.retailerName} ({order.retailerCode})</p>
            <p><strong>Người liên hệ:</strong> {order.retailerPhone || 'N/A'}</p>
            <p><strong>Địa chỉ giao:</strong> {order.retailerAddress || 'Tại kho'}</p>
          </div>
          <div className="print-meta-col">
            <p><strong>Hình thức đơn:</strong> {order.orderType === 'IMMEDIATE' ? 'Giao ngay' : 'Giao sau'}</p>
            <p><strong>Chuyến xe:</strong> {order.deliveryTrip?.tripCode || 'Chưa gán xe'}</p>
            <p><strong>Tài xế/NVGH:</strong> {order.deliveryTrip?.driverName || 'N/A'}</p>
            <p><strong>Trạng thái đơn:</strong> {STATUS_LABELS[order.status] || order.status}</p>
          </div>
        </div>

        <table className="print-items-table">
          <thead>
            <tr>
              <th style={{ width: '40px', textAlign: 'center' }}>STT</th>
              <th style={{ width: '100px' }}>Mã SKU</th>
              <th>Tên sản phẩm</th>
              <th style={{ width: '60px', textAlign: 'center' }}>ĐVT</th>
              <th style={{ width: '80px', textAlign: 'right' }}>Số lượng</th>
              <th style={{ width: '110px', textAlign: 'right' }}>Đơn giá</th>
              <th style={{ width: '120px', textAlign: 'right' }}>Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            {(order.items || []).filter(item => !item.isDeleted && Number(item.quantity) > 0).map((item, idx) => (
              <tr key={item.id || idx} style={item.isPromotion ? { backgroundColor: '#f0fdf4' } : {}}>
                <td style={{ textAlign: 'center' }}>{idx + 1}</td>
                <td><code>{item.productSku}</code></td>
                <td>
                  <strong>{item.productName}</strong>
                  {item.isPromotion && (
                    <span style={{ color: '#15803d', fontSize: '11px', marginLeft: '6px', fontWeight: 600 }}>
                      [🎁 Hàng tặng 0đ{item.promotionName ? ` - ${item.promotionName}` : ''}]
                    </span>
                  )}
                  {Number(item.discountAmount) > 0 && (
                    <span style={{ color: '#7c3aed', fontSize: '11px', marginLeft: '6px', fontWeight: 600 }}>
                      [🏷️ Giảm: -{formatCurrency(item.discountAmount)} đ]
                    </span>
                  )}
                </td>
                <td style={{ textAlign: 'center' }}>{item.unit}</td>
                <td style={{ textAlign: 'right', fontWeight: 600 }}>{item.quantity}</td>
                <td style={{ textAlign: 'right' }}>
                  {item.isPromotion ? '0 đ' : `${formatCurrency(item.unitPrice)} đ`}
                </td>
                <td style={{ textAlign: 'right', fontWeight: 600 }}>
                  {item.isPromotion ? '0 đ' : `${formatCurrency(Number(item.quantity) * Number(item.unitPrice))} đ`}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan="4" style={{ textAlign: 'right', fontWeight: 700 }}>Tổng số lượng:</td>
              <td style={{ textAlign: 'right', fontWeight: 700 }}>
                {(order.items || []).filter(i => !i.isDeleted).reduce((acc, it) => acc + (Number(it.quantity) || 0), 0)}
              </td>
              <td style={{ textAlign: 'right', fontWeight: 700 }}>Tiền hàng:</td>
              <td style={{ textAlign: 'right', fontWeight: 700, fontSize: '13px', color: '#000' }}>
                {formatCurrency(order.totalAmount)} đ
              </td>
            </tr>
            {Number(order.totalDiscountAmount) > 0 && (
              <tr>
                <td colSpan="6" style={{ textAlign: 'right', fontWeight: 700, color: '#7c3aed' }}>
                  Chiết khấu bậc thang:
                </td>
                <td style={{ textAlign: 'right', fontWeight: 700, fontSize: '13px', color: '#7c3aed' }}>
                  -{formatCurrency(order.totalDiscountAmount)} đ
                </td>
              </tr>
            )}
            <tr>
              <td colSpan="6" style={{ textAlign: 'right', fontWeight: 700, fontSize: '14px' }}>
                Tổng thanh toán:
              </td>
              <td style={{ textAlign: 'right', fontWeight: 700, fontSize: '15px', color: '#000' }}>
                {formatCurrency(order.finalAmount != null ? order.finalAmount : (order.totalAmount - (order.totalDiscountAmount || 0)))} đ
              </td>
            </tr>
          </tfoot>
        </table>

        {order.notes && (
          <div className="print-notes">
            <strong>Ghi chú đơn hàng:</strong> {order.notes}
          </div>
        )}

        <div className="print-signatures">
          <div className="sig-block">
            <p className="sig-title">Người lập phiếu</p>
            <p className="sig-sub">(Ký, ghi rõ họ tên)</p>
            <div className="sig-space"></div>
          </div>
          <div className="sig-block">
            <p className="sig-title">Thủ kho xuất</p>
            <p className="sig-sub">(Ký, ghi rõ họ tên)</p>
            <div className="sig-space"></div>
          </div>
          <div className="sig-block">
            <p className="sig-title">Nhân viên giao nhận</p>
            <p className="sig-sub">(Ký, ghi rõ họ tên)</p>
            <div className="sig-space"></div>
          </div>
          <div className="sig-block">
            <p className="sig-title">Người nhận hàng</p>
            <p className="sig-sub">(Ký, ghi rõ họ tên)</p>
            <div className="sig-space"></div>
          </div>
        </div>

        <div className="print-footer">
          <p>Chứng từ in tự động từ Hệ thống DMS-TradeLedger - Ngày in: {printDate}</p>
        </div>
      </div>

      {/* Modal Bàn Điều Phối Chuyến Xe trực tiếp trong Chi tiết đơn */}
      {isDispatchConsoleOpen && order.deliveryTrip?.id && (
        <TripDispatchConsoleModal
          tripId={order.deliveryTrip.id}
          isOpen={isDispatchConsoleOpen}
          onClose={() => {
            setIsDispatchConsoleOpen(false);
            loadOrderDetail();
          }}
          onRefreshList={loadOrderDetail}
        />
      )}

      {/* Modal Tạo Chuyến Xe Mới trực tiếp từ Chi tiết đơn */}
      {isCreateTripModalOpen && (
        <CreateTripModal
          isOpen={isCreateTripModalOpen}
          onClose={() => setIsCreateTripModalOpen(false)}
          onSuccess={loadOrderDetail}
          initialOrderIds={[order.id]}
        />
      )}

      {/* Modal In Phiếu Giao Nhận RPT004 từ Chi tiết đơn */}
      {isRpt004PrintOpen && order.deliveryTrip?.id && (
        <TripReportPrintModal
          isOpen={isRpt004PrintOpen}
          onClose={() => setIsRpt004PrintOpen(false)}
          reportType="rpt004"
          tripId={order.deliveryTrip.id}
          initialOrder={{ id: order.id }}
        />
      )}
    </div>
  );
};

export default SalesOrderDetail;
