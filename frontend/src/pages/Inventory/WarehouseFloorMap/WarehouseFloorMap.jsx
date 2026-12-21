import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRightLeft,
  ArrowUpFromLine,
  Box,
  CheckCircle2,
  ClipboardList,
  Flame,
  Layers,
  LayoutGrid,
  Lock,
  Move,
  Package,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  Unlock,
  Wand2,
  X,
} from 'lucide-react';
import {
  autoPutAwayWarehouse,
  createWarehouseZone,
  deleteWarehouseZone,
  getWarehouseFloorMap,
  getWarehousePickList,
  getWmsWarehouses,
  initWarehouseStandardZones,
  placeOrMoveLotToPallet,
  unplaceLotFromPallet,
  updatePalletSlot,
  updateWarehouseZone,
} from '../../../services/api';
import { useNotification } from '../../../components/Common/NotificationContext';
import { getCurrentUser } from '../../../utils/activeDistributor';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import './WarehouseFloorMap.css';

const WMS_WRITE_ROLES = ['ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER'];
const WMS_ADMIN_SLOT_ROLES = ['ADMIN', 'WAREHOUSE_KEEPER'];
const INITIAL_ZONE_FORM = {
  code: '',
  name: '',
  zonePurpose: 'AVAILABLE',
  allowMixedSku: false,
  color: '#2563eb',
  rowsCount: 2,
  colsCount: 5,
  maxCartons: 60,
};

const ZONE_PURPOSE_LABELS = {
  AVAILABLE: 'Hàng Bán (Available)',
  PROMO_POSM: 'KM & POSM',
  QUARANTINE: 'Cách ly Lỗi / Cận date',
  STAGING_ALLOCATED: 'Cửa xuất / Soạn hàng',
};

const ZONE_PURPOSE_SHORT = {
  AVAILABLE: 'Khu Bán',
  PROMO_POSM: 'Khu KM',
  QUARANTINE: 'Cách ly',
  STAGING_ALLOCATED: 'Cửa xuất',
};

const formatNum = (v) =>
  new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(Number(v) || 0);

export default function WarehouseFloorMap({ user }) {
  const { notify, confirm } = useNotification();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = user || getCurrentUser();
  const roleCode = String(currentUser?.roleCode || '').toUpperCase();
  const canManageLayout = WMS_WRITE_ROLES.includes(roleCode);
  const canAdminSlotOrDeleteZone = WMS_ADMIN_SLOT_ROLES.includes(roleCode);

  const [warehouses, setWarehouses] = useState([]);
  const [selectedWhId, setSelectedWhId] = useState(() => searchParams.get('warehouseId') || '');
  const [floorMap, setFloorMap] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Visual overlay mode: 'CAPACITY' | 'FEFO_HEATMAP' | 'PICK_LIST'
  const [viewMode, setViewMode] = useState('CAPACITY');
  const [zonePurposeFilter, setZonePurposeFilter] = useState('ALL');

  // Pick-list overlay state
  const [pickTargetKey, setPickTargetKey] = useState('ALL_ALLOCATED'); // 'ALL_ALLOCATED' | 'TRIP:<id>' | 'ORDER:<id>'
  const [pickData, setPickData] = useState(null);
  const [loadingPick, setLoadingPick] = useState(false);
  const [checkedStops, setCheckedStops] = useState(() => new Set());

  // Interactive selection & move state
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [editingMaxCartons, setEditingMaxCartons] = useState('');
  const [movingLot, setMovingLot] = useState(null);
  const [placingBusy, setPlacingBusy] = useState(false);

  // Quantity split modal when placing/moving a lot onto a pallet
  const [moveModal, setMoveModal] = useState(null); // { lot, targetSlot, targetZone, qtyBig, qtySmall, note }

  // Add Zone Modal
  const [zoneModalOpen, setZoneModalOpen] = useState(false);
  const [zoneForm, setZoneForm] = useState(INITIAL_ZONE_FORM);
  const [creatingZone, setCreatingZone] = useState(false);

  const closeMoveModal = useCallback(() => {
    setMoveModal(null);
  }, []);

  const closeZoneModal = useCallback(() => {
    setZoneModalOpen(false);
    setZoneForm(INITIAL_ZONE_FORM);
  }, []);

  useEscapeKey(Boolean(moveModal), closeMoveModal);
  useEscapeKey(zoneModalOpen, closeZoneModal);

  const loadWarehouses = useCallback(async () => {
    try {
      const res = await getWmsWarehouses();
      const list = res?.data || [];
      setWarehouses(list);
      setSelectedWhId((prev) => {
        if (prev && list.some((w) => String(w.id) === String(prev))) return prev;
        // Ưu tiên kho chính đã có sơ đồ zones
        const withZones = list.find((w) => w.zonesCount > 0);
        return withZones?.id ? String(withZones.id) : list[0]?.id ? String(list[0].id) : '';
      });
    } catch (err) {
      notify.error(err.message || 'Không thể tải danh sách kho');
    }
  }, [notify]);

  const loadFloorMap = useCallback(
    async (whId) => {
      if (!whId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const data = await getWarehouseFloorMap(whId);
        setFloorMap(data);
        setSelectedSlot((prev) => {
          if (!prev) return null;
          for (const z of data.zones || []) {
            const found = (z.slots || []).find((s) => s.id === prev.id);
            if (found) {
              setEditingMaxCartons(String(found.maxCartons));
              return {
                ...found,
                zoneName: z.name,
                zonePurpose: z.zonePurpose,
                allowMixedSku: z.allowMixedSku,
              };
            }
          }
          return null;
        });
      } catch (err) {
        notify.error(err.message || 'Không thể tải sơ đồ kho');
      } finally {
        setLoading(false);
      }
    },
    [notify],
  );

  const loadPickList = useCallback(
    async (whId, targetKey) => {
      if (!whId) return;
      setLoadingPick(true);
      try {
        const params = {};
        if (targetKey.startsWith('TRIP:')) {
          params.tripId = targetKey.slice(5);
        } else if (targetKey.startsWith('ORDER:')) {
          params.salesOrderId = targetKey.slice(6);
        } else {
          params.mode = 'ALL_ALLOCATED';
        }
        const data = await getWarehousePickList(whId, params);
        setPickData(data);
        setCheckedStops(new Set());
      } catch (err) {
        notify.error(err.message || 'Không thể tải danh sách soạn hàng');
      } finally {
        setLoadingPick(false);
      }
    },
    [notify],
  );

  useEffect(() => {
    Promise.resolve().then(() => loadWarehouses());
  }, [loadWarehouses]);

  useEffect(() => {
    if (!selectedWhId) return;
    Promise.resolve().then(() => loadFloorMap(selectedWhId));
  }, [selectedWhId, loadFloorMap]);

  useEffect(() => {
    if (viewMode !== 'PICK_LIST' || !selectedWhId) return;
    Promise.resolve().then(() => loadPickList(selectedWhId, pickTargetKey));
  }, [viewMode, selectedWhId, pickTargetKey, loadPickList]);

  const handleChangeWarehouse = (whId) => {
    setSelectedWhId(whId);
    setSelectedSlot(null);
    setMovingLot(null);
    setPickData(null);
    setSearchParams(whId ? { warehouseId: whId } : {});
  };

  // Search / Locator highlight matching pallet slot IDs
  const matchedSlotIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !floorMap?.zones) return new Set();
    const ids = new Set();
    for (const z of floorMap.zones) {
      for (const s of z.slots) {
        if (s.code.toLowerCase().includes(q)) {
          ids.add(s.id);
          continue;
        }
        const hitLot = (s.lots || []).some(
          (l) =>
            l.sku.toLowerCase().includes(q) ||
            l.productName.toLowerCase().includes(q) ||
            l.lotNumber.toLowerCase().includes(q) ||
            (l.allocations || []).some((a) => a.orderCode.toLowerCase().includes(q)),
        );
        if (hitLot) ids.add(s.id);
      }
    }
    return ids;
  }, [searchQuery, floorMap]);

  // Visible zones filtered by purpose
  const visibleZones = useMemo(() => {
    const list = floorMap?.zones || [];
    if (zonePurposeFilter === 'ALL') return list;
    return list.filter((z) => z.zonePurpose === zonePurposeFilter);
  }, [floorMap, zonePurposeFilter]);

  // Open quantity confirmation modal when moving/placing a lot onto a target pallet
  const openMoveConfirmation = (lotObj, targetSlot, targetZone) => {
    if (targetSlot.isLocked) {
      notify.error(`Khối pallet ${targetSlot.code} đang bị khóa`);
      return;
    }
    if (lotObj.fromPalletSlotId && String(lotObj.fromPalletSlotId) === String(targetSlot.id)) {
      notify.error('Khối pallet đích trùng với khối pallet nguồn');
      return;
    }

    const conv = Math.max(1, Number(lotObj.conversionRate) || 1);
    const availBase = Number(lotObj.availableToMove || 0);
    const maxBaseSlot = Math.max(0, Number(targetSlot.freeCartons || 0)) * conv;
    const suggestedBase = maxBaseSlot > 0 ? Math.min(availBase, maxBaseSlot) : availBase;
    const sugBig = Math.floor(suggestedBase / conv);
    const sugSmall = Math.round((suggestedBase - sugBig * conv) * 100) / 100;

    setMoveModal({
      lot: lotObj,
      targetSlot,
      targetZone,
      qtyBig: sugBig,
      qtySmall: sugSmall,
      note: '',
    });
  };

  const handleConfirmMoveModal = async (e) => {
    e.preventDefault();
    if (!moveModal) return;
    setPlacingBusy(true);
    try {
      const res = await placeOrMoveLotToPallet({
        lotId: moveModal.lot.id,
        toPalletSlotId: moveModal.targetSlot.id,
        fromPalletSlotId: moveModal.lot.fromPalletSlotId || null,
        qtyBig: moveModal.qtyBig,
        qtySmall: moveModal.qtySmall,
        note: moveModal.note || undefined,
      });
      notify.success(res.message || `Đã xếp lô ${moveModal.lot.lotNumber} vào ${moveModal.targetSlot.code}`);
      setMoveModal(null);
      setMovingLot(null);
      await loadFloorMap(selectedWhId);
      if (viewMode === 'PICK_LIST') await loadPickList(selectedWhId, pickTargetKey);
    } catch (err) {
      notify.error(err.message || 'Không thể xếp / di chuyển lô vào khối pallet');
    } finally {
      setPlacingBusy(false);
    }
  };

  const handleSlotClick = (slot, zone) => {
    if (movingLot) {
      openMoveConfirmation(movingLot, slot, zone);
      return;
    }
    setEditingMaxCartons(String(slot.maxCartons));
    setSelectedSlot({
      ...slot,
      zoneName: zone.name,
      zonePurpose: zone.zonePurpose,
      allowMixedSku: zone.allowMixedSku,
    });
  };

  const handleDropOnSlot = (e, slot, zone) => {
    e.preventDefault();
    if (!canManageLayout) return;
    const raw = e.dataTransfer.getData('application/json');
    if (!raw) return;
    try {
      const lotObj = JSON.parse(raw);
      if (lotObj?.id) openMoveConfirmation(lotObj, slot, zone);
    } catch {
      // ignore invalid drag payload
    }
  };

  const handleUnplaceLot = async (lot, slot) => {
    const ok = await confirm({
      title: `Rút lô ${lot.lotNumber} khỏi pallet ${slot.code}?`,
      message: `Số lượng ${lot.qtyBig} ${lot.unit}${lot.qtySmall > 0 ? ` + ${lot.qtySmall} ${lot.retailUnit}` : ''} sẽ được chuyển về danh sách Chờ xếp Pallet (Dock).`,
      confirmText: 'Rút khỏi pallet',
      cancelText: 'Hủy',
    });
    if (!ok) return;
    setPlacingBusy(true);
    try {
      const res = await unplaceLotFromPallet({
        lotId: lot.id,
        palletSlotId: slot.id,
      });
      notify.success(res.message || 'Đã rút hàng khỏi pallet');
      await loadFloorMap(selectedWhId);
    } catch (err) {
      notify.error(err.message || 'Không thể rút hàng khỏi pallet');
    } finally {
      setPlacingBusy(false);
    }
  };

  const handleAutoPutAway = async (lotId = null) => {
    setPlacingBusy(true);
    try {
      const res = await autoPutAwayWarehouse(selectedWhId, lotId ? { lotId } : {});
      notify.success(res.message || 'Đã tự động xếp hàng lên pallet');
      await loadFloorMap(selectedWhId);
    } catch (err) {
      notify.error(err.message || 'Không thể tự động xếp hàng');
    } finally {
      setPlacingBusy(false);
    }
  };

  const handleInitStandardZones = async () => {
    setPlacingBusy(true);
    try {
      const res = await initWarehouseStandardZones(selectedWhId);
      notify.success(res.message || 'Đã khởi tạo mặt bằng chuẩn 5 khu vực');
      await loadFloorMap(selectedWhId);
      await loadWarehouses();
    } catch (err) {
      notify.error(err.message || 'Không thể khởi tạo mặt bằng chuẩn');
    } finally {
      setPlacingBusy(false);
    }
  };

  const handleToggleLock = async (slot) => {
    try {
      await updatePalletSlot(slot.id, { isLocked: !slot.isLocked });
      notify.success(slot.isLocked ? `Đã mở khóa pallet ${slot.code}` : `Đã khóa pallet ${slot.code}`);
      await loadFloorMap(selectedWhId);
    } catch (err) {
      notify.error(err.message || 'Không thể cập nhật trạng thái pallet');
    }
  };

  const handleSaveSlotCapacity = async (slot) => {
    const val = Math.max(1, Number(editingMaxCartons) || 60);
    try {
      await updatePalletSlot(slot.id, { maxCartons: val });
      notify.success(`Đã cập nhật sức chứa pallet ${slot.code} = ${val} thùng`);
      await loadFloorMap(selectedWhId);
    } catch (err) {
      notify.error(err.message || 'Không thể cập nhật sức chứa pallet');
    }
  };

  const handleToggleZoneMixed = async (zone) => {
    try {
      await updateWarehouseZone(zone.id, { allowMixedSku: !zone.allowMixedSku });
      notify.success(
        !zone.allowMixedSku
          ? `Khu "${zone.code}": Cho phép xếp Mixed Pallet (nhiều SKU/lô)`
          : `Khu "${zone.code}": Áp dụng chuẩn Pure Pallet (1 SKU × 1 Lô)`,
      );
      await loadFloorMap(selectedWhId);
    } catch (err) {
      notify.error(err.message || 'Không thể cập nhật quy tắc khu vực');
    }
  };

  const handleCreateZone = async (e) => {
    e.preventDefault();
    if (!zoneForm.code.trim() || !zoneForm.name.trim()) {
      notify.error('Vui lòng nhập Mã khu và Tên khu vực');
      return;
    }
    setCreatingZone(true);
    try {
      const res = await createWarehouseZone(selectedWhId, zoneForm);
      notify.success(`Đã tạo khu "${res.name}" với ${res.slotsCreated} khối pallet`);
      setZoneModalOpen(false);
      setZoneForm({
        code: '',
        name: '',
        zonePurpose: 'AVAILABLE',
        allowMixedSku: false,
        color: '#2563eb',
        rowsCount: 2,
        colsCount: 5,
        maxCartons: 60,
      });
      await loadFloorMap(selectedWhId);
    } catch (err) {
      notify.error(err.message || 'Không thể tạo khu vực mới');
    } finally {
      setCreatingZone(false);
    }
  };

  const handleDeleteZone = async (zone) => {
    const ok = await confirm({
      title: `Xóa khu vực "${zone.name}"?`,
      message: 'Chỉ xóa được khu vực không còn hàng xếp trên pallet.',
      confirmText: 'Xóa khu vực',
      cancelText: 'Hủy',
    });
    if (!ok) return;
    try {
      await deleteWarehouseZone(zone.id);
      notify.success(`Đã xóa khu vực "${zone.name}"`);
      await loadFloorMap(selectedWhId);
    } catch (err) {
      notify.error(err.message || 'Không thể xóa khu vực');
    }
  };

  const toggleStopCheck = (slotId) => {
    setCheckedStops((prev) => {
      const next = new Set(prev);
      if (next.has(slotId)) next.delete(slotId);
      else next.add(slotId);
      return next;
    });
  };

  return (
    <div className="wfm-page">
      <div className="dms-page-title-bar">
        <div>
          <h2>Sơ Đồ Mặt Bằng Kho Vật Lý 2D (Phân Khu Logic • Hàng • Khối Pallet)</h2>
          <p className="dms-page-subtitle">
            Mô hình 1 kho vật lý phân chia thành các khu logic (Hàng Bán • KM/POSM • Cách Ly • Cửa Xuất). Hỗ trợ 1 lô trải nhiều pallet, chuẩn Pure Pallet chống lẫn FEFO, Auto Put-away và Bản đồ Soạn Hàng.
          </p>
        </div>
        <div className="wfm-head-actions">
          <select
            className="wfm-wh-select"
            value={selectedWhId}
            onChange={(e) => handleChangeWarehouse(e.target.value)}
          >
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                [{w.code}] {w.name} ({w.zonesCount} khu)
              </option>
            ))}
          </select>
          <button
            type="button"
            className="dms-btn dms-btn-outline"
            onClick={() => loadFloorMap(selectedWhId)}
          >
            <RefreshCw size={14} /> Làm mới
          </button>
          {canManageLayout && (
            <button
              type="button"
              className="dms-btn dms-btn-steel"
              onClick={() => setZoneModalOpen(true)}
              disabled={!selectedWhId}
            >
              <Plus size={15} /> Thêm Khu Vực
            </button>
          )}
        </div>
      </div>

      {/* KPI + VIEW MODE SWITCHER + SEARCH */}
      <div className="wfm-toolbar">
        <div className="wfm-kpis">
          <div className="wfm-kpi">
            <span>Khối Pallet</span>
            <strong>
              {floorMap?.summary?.occupiedSlots || 0}/{floorMap?.summary?.totalSlots || 0}
            </strong>
          </div>
          <div className="wfm-kpi blue">
            <span>Độ phủ TB</span>
            <strong>{floorMap?.summary?.avgOccupancyPercent || 0}%</strong>
          </div>
          <div className="wfm-kpi green">
            <span>Pallet trống</span>
            <strong>{floorMap?.summary?.emptySlots || 0}</strong>
          </div>
          <div className="wfm-kpi amber">
            <span>Chờ xếp Dock</span>
            <strong>
              {floorMap?.summary?.unplacedLotsCount || 0} lô ({formatNum(floorMap?.summary?.totalUnplacedCartons || 0)} th)
            </strong>
          </div>
          <div className="wfm-kpi red">
            <span>Cảnh báo HSD/Lỗi</span>
            <strong>{floorMap?.summary?.totalAlertSlots || 0} ô</strong>
          </div>
        </div>

        <div className="wfm-controls-right">
          {/* 3 VISUAL MODES */}
          <div className="wfm-mode-switch" role="tablist">
            <button
              type="button"
              className={`wfm-mode-btn ${viewMode === 'CAPACITY' ? 'active' : ''}`}
              onClick={() => setViewMode('CAPACITY')}
            >
              <LayoutGrid size={14} /> Mật độ & Vị trí
            </button>
            <button
              type="button"
              className={`wfm-mode-btn heat ${viewMode === 'FEFO_HEATMAP' ? 'active' : ''}`}
              onClick={() => setViewMode('FEFO_HEATMAP')}
            >
              <Flame size={14} /> Bản đồ nhiệt FEFO
            </button>
            <button
              type="button"
              className={`wfm-mode-btn pick ${viewMode === 'PICK_LIST' ? 'active' : ''}`}
              onClick={() => setViewMode('PICK_LIST')}
            >
              <ClipboardList size={14} /> Bản đồ Soạn hàng
            </button>
          </div>

          <div className="wfm-search-wrap">
            <Search size={15} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm nhanh SKU, tên SP, số lô, đơn SO hoặc mã pallet..."
            />
            {searchQuery && (
              <button type="button" className="wfm-search-clear" onClick={() => setSearchQuery('')}>
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* SUB-BAR: ZONE FILTER PILLS + MODE-SPECIFIC LEGEND / PICK-LIST SELECTOR */}
      <div className="wfm-subbar">
        <div className="wfm-zone-filters">
          {[
            { key: 'ALL', label: 'Tất cả phân khu' },
            { key: 'AVAILABLE', label: 'Khu Hàng Bán' },
            { key: 'PROMO_POSM', label: 'Khu KM & POSM' },
            { key: 'QUARANTINE', label: 'Khu Cách Ly' },
            { key: 'STAGING_ALLOCATED', label: 'Khu Cửa Xuất' },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              className={`wfm-zfilter-pill ${zonePurposeFilter === f.key ? 'active' : ''}`}
              onClick={() => setZonePurposeFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>

        {viewMode === 'FEFO_HEATMAP' && (
          <div className="wfm-legend">
            <span className="wfm-leg-item"><i className="wfm-leg-box red" /> Quá hạn / Lỗi</span>
            <span className="wfm-leg-item"><i className="wfm-leg-box orange" /> Cận date ≤ 30d</span>
            <span className="wfm-leg-item"><i className="wfm-leg-box yellow" /> Chú ý 31–60d</span>
            <span className="wfm-leg-item"><i className="wfm-leg-box green" /> An toàn &gt; 60d</span>
          </div>
        )}

        {viewMode === 'PICK_LIST' && (
          <div className="wfm-pick-selector">
            <span>Soạn hàng cho:</span>
            <select
              value={pickTargetKey}
              onChange={(e) => setPickTargetKey(e.target.value)}
            >
              <option value="ALL_ALLOCATED">
                Tất cả đơn đang giữ chỗ ({floorMap?.pickSources?.orders?.length || 0} đơn)
              </option>
              {(floorMap?.pickSources?.trips || []).length > 0 && (
                <optgroup label="Theo Chuyến Xe Giao Hàng (Outbound Trip)">
                  {floorMap.pickSources.trips.map((t) => (
                    <option key={`trip-${t.id}`} value={`TRIP:${t.id}`}>
                      🚚 {t.tripCode} — {t.driverName} ({t.ordersCount} đơn)
                    </option>
                  ))}
                </optgroup>
              )}
              {(floorMap?.pickSources?.orders || []).length > 0 && (
                <optgroup label="Theo Đơn Hàng Lẻ (ALLOCATED)">
                  {floorMap.pickSources.orders.map((o) => (
                    <option key={`so-${o.id}`} value={`ORDER:${o.id}`}>
                      📦 {o.orderCode} — {o.retailerName} ({o.itemsCount} SP)
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {pickData && (
              <span className="wfm-pick-summary-tag">
                {pickData.totalStops} vị trí • {formatNum(pickData.totalPickCartons)} thùng cần nhặt
              </span>
            )}
          </div>
        )}
      </div>

      {/* ACTIVE MOVE MODE BANNER */}
      {movingLot && (
        <div className="wfm-move-banner">
          <div className="wfm-move-left">
            <Move size={16} />
            <span>
              Đang chọn lô <strong>{movingLot.lotNumber}</strong> ({movingLot.sku} — {movingLot.productName})
              {movingLot.fromCode ? ` từ [${movingLot.fromCode}]` : ' từ Khu chờ xếp (Dock)'} • Còn{' '}
              <strong>
                {movingLot.qtyBig} {movingLot.unit}
                {movingLot.qtySmall > 0 ? ` + ${movingLot.qtySmall} ${movingLot.retailUnit}` : ''}
              </strong>
              . <strong>Bấm vào khối Pallet đích trên sơ đồ để chọn số lượng xếp!</strong>
            </span>
          </div>
          <button type="button" className="wfm-cancel-move" onClick={() => setMovingLot(null)}>
            Hủy chọn
          </button>
        </div>
      )}

      {/* MAIN 2-COLUMN WORKSPACE */}
      <div className="wfm-workspace">
        {/* LEFT: VISUAL 2D PHYSICAL FLOOR PLAN */}
        <div className="wfm-canvas">
          {/* PHYSICAL INBOUND DOCK HEADER */}
          {floorMap?.zones?.length > 0 && (
            <div className="wfm-dock-strip inbound">
              <ArrowDownToLine size={14} />
              <span>CỔNG NHẬP HÀNG (INBOUND DOCK) — Tiếp nhận từ NCC & Đổi trả điểm bán</span>
              <span className="wfm-dock-badge">
                {floorMap?.summary?.unplacedLotsCount || 0} lô đang chờ xếp lên pallet
              </span>
            </div>
          )}

          {loading ? (
            <div className="wfm-empty-box">Đang tải sơ đồ mặt bằng kho 2D...</div>
          ) : !floorMap?.zones?.length ? (
            <div className="wfm-empty-box">
              <Layers size={36} />
              <strong>Kho này chưa được thiết lập sơ đồ Khu vực & Khối Pallet</strong>
              <span>
                Bấm nút bên dưới để tự động dựng nhanh Mặt bằng Chuẩn 1 Kho Vật Lý gồm 5 khu logic (Khu A, Khu B, Khu KM/POSM, Khu Cách Ly, Khu Cửa Xuất).
              </span>
              {canManageLayout && (
                <div className="wfm-empty-actions">
                  <button
                    type="button"
                    className="dms-btn dms-btn-steel"
                    disabled={placingBusy}
                    onClick={handleInitStandardZones}
                  >
                    <Sparkles size={15} /> Khởi tạo Mặt bằng Chuẩn (5 Khu • 58 Pallet)
                  </button>
                  <button
                    type="button"
                    className="dms-btn dms-btn-outline"
                    onClick={() => setZoneModalOpen(true)}
                  >
                    <Plus size={15} /> Tự tạo Khu thủ công
                  </button>
                </div>
              )}
            </div>
          ) : (
            visibleZones.map((zone) => {
              const rowsMap = new Map();
              for (const s of zone.slots || []) {
                if (!rowsMap.has(s.rowIndex)) rowsMap.set(s.rowIndex, []);
                rowsMap.get(s.rowIndex).push(s);
              }
              const rowNumbers = Array.from(rowsMap.keys()).sort((a, b) => a - b);
              const occupiedInZone = (zone.slots || []).filter((s) => !s.isEmpty).length;

              return (
                <div
                  key={zone.id}
                  className="wfm-zone-card"
                  style={{ borderTopColor: zone.color || '#2563eb' }}
                >
                  <div className="wfm-zone-head">
                    <div className="wfm-zone-title">
                      <span
                        className="wfm-zone-dot"
                        style={{ backgroundColor: zone.color || '#2563eb' }}
                      />
                      <h3>{zone.name}</h3>
                      <span className="wfm-zone-code">{zone.code}</span>
                      <span className={`wfm-zone-purpose purpose-${String(zone.zonePurpose).toLowerCase()}`}>
                        {ZONE_PURPOSE_LABELS[zone.zonePurpose] || zone.zonePurpose}
                      </span>
                      {canManageLayout ? (
                        <button
                          type="button"
                          className={`wfm-rule-pill ${zone.allowMixedSku ? 'mixed' : 'pure'}`}
                          onClick={() => handleToggleZoneMixed(zone)}
                          title="Bấm để chuyển đổi quy tắc Pure Pallet (1 SKU × 1 Lô) / Mixed Pallet"
                        >
                          {zone.allowMixedSku ? 'Mixed Pallet' : 'Pure Pallet (1 SKU × 1 Lô)'}
                        </button>
                      ) : (
                        <span className={`wfm-rule-pill ${zone.allowMixedSku ? 'mixed' : 'pure'}`}>
                          {zone.allowMixedSku ? 'Mixed Pallet' : 'Pure Pallet (1 SKU × 1 Lô)'}
                        </span>
                      )}
                      <span className="wfm-zone-occ">
                        {occupiedInZone}/{zone.slots.length} ô
                      </span>
                    </div>
                    {canAdminSlotOrDeleteZone && (
                      <button
                        type="button"
                        className="wfm-zone-del-btn"
                        onClick={() => handleDeleteZone(zone)}
                        title="Xóa khu vực này"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  <div className="wfm-rows-stack">
                    {rowNumbers.map((rowIdx, rPos) => {
                      const rowSlots = rowsMap.get(rowIdx) || [];
                      return (
                        <div key={rowIdx} className="wfm-row-group">
                          <div className="wfm-pallet-row">
                            <div className="wfm-row-label">Hàng {rowIdx}</div>
                            <div
                              className="wfm-pallet-grid"
                              style={{
                                gridTemplateColumns: `repeat(${Math.max(rowSlots.length, zone.colsCount || 4)}, minmax(122px, 1fr))`,
                              }}
                            >
                              {rowSlots.map((slot) => {
                                const isHighlighted = matchedSlotIds.has(slot.id);
                                const isSelected = selectedSlot?.id === slot.id;
                                const pickInfo =
                                  viewMode === 'PICK_LIST' ? pickData?.slotPicks?.[slot.id] : null;
                                const pickStepObj =
                                  viewMode === 'PICK_LIST'
                                    ? pickData?.walkSequence?.find((w) => w.slotId === slot.id)
                                    : null;
                                const isDimmedForPick =
                                  viewMode === 'PICK_LIST' && !pickInfo;
                                const isCheckedPick = checkedStops.has(slot.id);

                                const fefoClass =
                                  viewMode === 'FEFO_HEATMAP' && !slot.isEmpty
                                    ? `fefo-${String(slot.fefoTier).toLowerCase()}`
                                    : '';

                                return (
                                  <div
                                    key={slot.id}
                                    className={`wfm-pallet-cell ${slot.isEmpty ? 'empty' : 'occupied'} ${
                                      slot.isLocked ? 'locked' : ''
                                    } ${
                                      viewMode === 'CAPACITY'
                                        ? slot.hasExpired || slot.hasDefective
                                          ? 'alert-red'
                                          : slot.hasNearExpiry
                                          ? 'alert-orange'
                                          : ''
                                        : ''
                                    } ${fefoClass} ${isSelected ? 'selected' : ''} ${
                                      isHighlighted ? 'highlighted' : ''
                                    } ${movingLot && !slot.isLocked ? 'drop-ready' : ''} ${
                                      pickInfo ? 'pick-active' : ''
                                    } ${isCheckedPick ? 'pick-done' : ''} ${
                                      isDimmedForPick ? 'pick-dimmed' : ''
                                    }`}
                                    onClick={() => handleSlotClick(slot, zone)}
                                    onDragOver={(e) => {
                                      if (!slot.isLocked) e.preventDefault();
                                    }}
                                    onDrop={(e) => handleDropOnSlot(e, slot, zone)}
                                  >
                                    <div className="wfm-cell-top">
                                      <span className="wfm-cell-code">{slot.code}</span>
                                      <div className="wfm-cell-icons">
                                        {pickStepObj && (
                                          <span className="wfm-pick-step-num">#{pickStepObj.step}</span>
                                        )}
                                        {slot.isLocked && <Lock size={11} title="Đang khóa" />}
                                        {slot.hasReserved && viewMode !== 'PICK_LIST' && (
                                          <span className="wfm-dot reserved" title="Đang có đơn giữ chỗ" />
                                        )}
                                        {(slot.hasExpired || slot.hasDefective) && (
                                          <span className="wfm-dot danger" title="Có hàng hết hạn / lỗi" />
                                        )}
                                        {!slot.hasExpired && !slot.hasDefective && slot.hasNearExpiry && (
                                          <span className="wfm-dot warn" title="Có hàng cận date ≤ 30 ngày" />
                                        )}
                                      </div>
                                    </div>

                                    {pickInfo ? (
                                      <div className="wfm-pick-badge-box">
                                        <strong>
                                          {isCheckedPick ? '✓ ĐÃ NHẶT' : `LẤY ${formatNum(pickInfo.totalPickCartons)} TH`}
                                        </strong>
                                        <span>
                                          {pickInfo.lines[0]?.sku}
                                          {pickInfo.lines.length > 1 ? ` (+${pickInfo.lines.length - 1})` : ''}
                                        </span>
                                      </div>
                                    ) : slot.isEmpty ? (
                                      <div className="wfm-cell-empty-txt">
                                        {slot.isLocked ? 'Đã khóa' : 'Trống'}
                                      </div>
                                    ) : (
                                      <>
                                        <div className="wfm-cell-sku" title={slot.primaryProductName || ''}>
                                          {slot.primarySku}
                                          {slot.lotsCount > 1 ? ` +${slot.lotsCount - 1}` : ''}
                                        </div>
                                        <div className="wfm-cell-name" title={slot.primaryProductName || ''}>
                                          {slot.primaryProductName}
                                        </div>
                                        {viewMode === 'FEFO_HEATMAP' ? (
                                          <div className="wfm-fefo-meta">
                                            <span>HSD: {slot.primaryExpDate || 'N/A'}</span>
                                            <strong>
                                              {slot.minDaysUntilExpiry === null
                                                ? ''
                                                : slot.minDaysUntilExpiry < 0
                                                ? `Quá ${Math.abs(slot.minDaysUntilExpiry)}d`
                                                : `Còn ${slot.minDaysUntilExpiry}d`}
                                            </strong>
                                          </div>
                                        ) : (
                                          <>
                                            <div className="wfm-cell-bar">
                                              <div
                                                className={`wfm-cell-bar-fill ${slot.isOverCapacity ? 'over' : ''}`}
                                                style={{
                                                  width: `${slot.fillPercent}%`,
                                                  backgroundColor: slot.isOverCapacity ? '#dc2626' : zone.color,
                                                }}
                                              />
                                            </div>
                                            <div className="wfm-cell-cap">
                                              <span>
                                                {formatNum(slot.currentCartons)}/{slot.maxCartons} th
                                              </span>
                                              <span>{slot.fillPercent}%</span>
                                            </div>
                                          </>
                                        )}
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                          {rPos < rowNumbers.length - 1 && (
                            <div className="wfm-aisle-divider">
                              <span>Lối đi xe nâng (Forklift Aisle)</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}

          {/* PHYSICAL OUTBOUND DOCK FOOTER */}
          {floorMap?.zones?.length > 0 && (
            <div className="wfm-dock-strip outbound">
              <ArrowUpFromLine size={14} />
              <span>CỬA XUẤT HÀNG & BỐC XE (OUTBOUND LOADING BAY) — Bốc hàng theo thứ tự tuyến giao</span>
              <span className="wfm-dock-badge">
                {floorMap?.pickSources?.trips?.length || 0} chuyến xe đang mở
              </span>
            </div>
          )}
        </div>

        {/* RIGHT SIDEBAR: PICK-LIST WALK SEQUENCE OR PALLET INSPECTOR + UNPLACED QUEUE */}
        <aside className="wfm-sidebar">
          {viewMode === 'PICK_LIST' && (
            <div className="wfm-side-card wfm-pick-card">
              <div className="wfm-side-head">
                <strong>
                  <ClipboardList size={15} /> Lộ Trình Nhặt Hàng ({pickData?.totalStops || 0} điểm)
                </strong>
                {pickData?.totalStops > 0 && (
                  <span className="wfm-pick-progress">
                    {checkedStops.size}/{pickData.totalStops}
                  </span>
                )}
              </div>
              <div className="wfm-pick-list-body">
                {loadingPick ? (
                  <div className="wfm-side-empty">Đang tính lộ trình nhặt hàng FEFO...</div>
                ) : !pickData?.walkSequence?.length ? (
                  <div className="wfm-side-empty">
                    Không có phân bổ hàng nào trên pallet cho đối tượng đang chọn.
                  </div>
                ) : (
                  pickData.walkSequence.map((stop) => {
                    const done = checkedStops.has(stop.slotId);
                    return (
                      <div
                        key={stop.slotId}
                        className={`wfm-pick-stop ${done ? 'done' : ''}`}
                        onClick={() => toggleStopCheck(stop.slotId)}
                      >
                        <div className="wfm-pick-stop-head">
                          <span className="wfm-pick-step-badge">#{stop.step}</span>
                          <strong>{stop.palletCode}</strong>
                          <span className="wfm-pick-zone-mini">{stop.zoneCode}</span>
                          <span className="wfm-pick-qty-pill">
                            Lấy {formatNum(stop.totalPickCartons)} th
                          </span>
                        </div>
                        <div className="wfm-pick-stop-lines">
                          {stop.lines.map((ln, idx) => (
                            <div key={`${ln.orderId}-${ln.lotId}-${idx}`} className="wfm-pick-line">
                              <span>
                                <strong>{ln.sku}</strong> • Lô <code>{ln.lotNumber}</code> ({ln.orderCode})
                              </span>
                              <strong>
                                {ln.pickQtyBig} {ln.unit}
                                {ln.pickQtySmall > 0 ? ` + ${ln.pickQtySmall} ${ln.retailUnit}` : ''}
                              </strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}

                {pickData?.unplacedPicks?.length > 0 && (
                  <div className="wfm-pick-warn">
                    <AlertTriangle size={14} />
                    <div>
                      <strong>{pickData.unplacedPicks.length} dòng chưa xếp lên pallet!</strong>
                      <div>
                        {pickData.unplacedPicks
                          .slice(0, 3)
                          .map((u) => `${u.sku} (${u.lotNumber})`)
                          .join(', ')}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Selected Pallet Details */}
          <div className="wfm-side-card">
            <div className="wfm-side-head">
              <strong>
                <Box size={15} />{' '}
                {selectedSlot ? `Pallet ${selectedSlot.code}` : 'Chọn 1 khối Pallet trên sơ đồ'}
              </strong>
              {selectedSlot && canAdminSlotOrDeleteZone && (
                <button
                  type="button"
                  className="wfm-lock-btn"
                  onClick={() => handleToggleLock(selectedSlot)}
                  title={selectedSlot.isLocked ? 'Mở khóa khối pallet' : 'Khóa khối pallet'}
                >
                  {selectedSlot.isLocked ? <Unlock size={13} /> : <Lock size={13} />}
                  <span>{selectedSlot.isLocked ? 'Mở khóa' : 'Khóa'}</span>
                </button>
              )}
            </div>

            {!selectedSlot ? (
              <div className="wfm-side-empty">
                Bấm vào bất kỳ khối Pallet nào bên trái để xem chi tiết số lượng trên ô, hạn dùng FEFO, đơn giữ chỗ hoặc tách/chuyển hàng sang pallet khác.
              </div>
            ) : (
              <div className="wfm-side-body">
                <div className="wfm-slot-meta">
                  <div>
                    <div className="wfm-slot-zname">{selectedSlot.zoneName}</div>
                    <small className="wfm-slot-sub">
                      {selectedSlot.allowMixedSku ? 'Mixed Pallet' : 'Pure Pallet (1 SKU × 1 Lô)'} • Trống:{' '}
                      <strong>{selectedSlot.freeCartons} thùng</strong>
                    </small>
                  </div>
                  {canAdminSlotOrDeleteZone && (
                    <div className="wfm-cap-editor">
                      <input
                        type="number"
                        min="1"
                        max="500"
                        value={editingMaxCartons}
                        onChange={(e) => setEditingMaxCartons(e.target.value)}
                        title="Sức chứa tối đa (thùng)"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveSlotCapacity(selectedSlot)}
                        title="Lưu sức chứa pallet"
                      >
                        Lưu
                      </button>
                    </div>
                  )}
                </div>

                {selectedSlot.lots?.length === 0 ? (
                  <div className="wfm-side-empty">
                    Khối pallet đang trống ({selectedSlot.maxCartons} thùng). Chọn 1 lô ở &ldquo;Chờ xếp Pallet&rdquo; bên dưới để xếp vào ô này.
                  </div>
                ) : (
                  <div className="wfm-lot-stack">
                    {selectedSlot.lots.map((lot) => (
                      <div
                        key={`${selectedSlot.id}-${lot.id}`}
                        className="wfm-lot-card"
                        draggable={canManageLayout}
                        onDragStart={(e) => {
                          if (!canManageLayout) return;
                          e.dataTransfer.setData(
                            'application/json',
                            JSON.stringify({
                              id: lot.id,
                              lotNumber: lot.lotNumber,
                              sku: lot.sku,
                              productName: lot.productName,
                              unit: lot.unit,
                              retailUnit: lot.retailUnit,
                              conversionRate: lot.conversionRate,
                              availableToMove: lot.placedQty,
                              qtyBig: lot.qtyBig,
                              qtySmall: lot.qtySmall,
                              fromCode: selectedSlot.code,
                              fromPalletSlotId: selectedSlot.id,
                            }),
                          );
                        }}
                      >
                        <div className="wfm-lot-top">
                          <strong>{lot.sku}</strong>
                          <div className="wfm-lot-badges">
                            {lot.otherPalletsCount > 0 && (
                              <span className="wfm-multi-tag">+{lot.otherPalletsCount} pallet khác</span>
                            )}
                            <span className={`wfm-st-pill ${String(lot.status).toLowerCase()}`}>
                              {lot.status}
                            </span>
                          </div>
                        </div>
                        <div className="wfm-lot-name">{lot.productName}</div>
                        <div className="wfm-lot-info">
                          <span>Lô: <code>{lot.lotNumber}</code></span>
                          <span>HSD: <strong>{lot.expDate || 'N/A'}</strong></span>
                        </div>
                        <div className="wfm-lot-qty">
                          <span>
                            Trên ô này: <strong>{lot.qtyBig}</strong> {lot.unit}
                            {lot.qtySmall > 0 ? ` + ${lot.qtySmall} ${lot.retailUnit}` : ''}
                          </span>
                          {lot.quantityReserved > 0 && (
                            <span className="wfm-res-tag">Giữ chỗ lô: {formatNum(lot.quantityReserved)}</span>
                          )}
                        </div>
                        {lot.allocations?.length > 0 && (
                          <div className="wfm-alloc-list">
                            {lot.allocations.map((a) => (
                              <Link
                                key={`${a.orderId}-${lot.id}`}
                                to={`/sales/sales-orders/${a.orderId}`}
                                className="wfm-alloc-chip"
                              >
                                {a.orderCode}: {formatNum(a.quantity)}
                              </Link>
                            ))}
                          </div>
                        )}
                        {canManageLayout && (
                          <div className="wfm-lot-actions">
                            <button
                              type="button"
                              className="wfm-move-lot-btn"
                              disabled={placingBusy}
                              onClick={() =>
                                setMovingLot({
                                  id: lot.id,
                                  lotNumber: lot.lotNumber,
                                  sku: lot.sku,
                                  productName: lot.productName,
                                  unit: lot.unit,
                                  retailUnit: lot.retailUnit,
                                  conversionRate: lot.conversionRate,
                                  availableToMove: lot.placedQty,
                                  qtyBig: lot.qtyBig,
                                  qtySmall: lot.qtySmall,
                                  fromCode: selectedSlot.code,
                                  fromPalletSlotId: selectedSlot.id,
                                })
                              }
                            >
                              <ArrowRightLeft size={12} /> Chuyển / Tách
                            </button>
                            <button
                              type="button"
                              className="wfm-unplace-btn"
                              disabled={placingBusy}
                              onClick={() => handleUnplaceLot(lot, selectedSlot)}
                              title="Rút về danh sách chờ xếp (Dock)"
                            >
                              <Undo2 size={12} /> Rút về Dock
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Unplaced Lots Queue (Receiving Dock / Remaining unplaced portions) */}
          <div className="wfm-side-card">
            <div className="wfm-side-head">
              <strong>
                <Package size={15} /> Chờ xếp Pallet ({floorMap?.unplacedLots?.length || 0} lô)
              </strong>
              {canManageLayout && (floorMap?.unplacedLots?.length || 0) > 0 && (
                <button
                  type="button"
                  className="wfm-auto-all-btn"
                  disabled={placingBusy}
                  onClick={() => handleAutoPutAway(null)}
                  title="Tự động xếp nhanh tất cả lô chờ vào các pallet trống đúng khu vực"
                >
                  <Wand2 size={12} /> Xếp tự động
                </button>
              )}
            </div>
            <div className="wfm-unplaced-list">
              {!floorMap?.unplacedLots?.length ? (
                <div className="wfm-side-empty">
                  <CheckCircle2 size={16} color="#059669" /> 100% tồn kho đã được xếp vị trí pallet!
                </div>
              ) : (
                floorMap.unplacedLots.slice(0, 30).map((lot) => (
                  <div
                    key={lot.id}
                    className={`wfm-unplaced-item ${movingLot?.id === lot.id && !movingLot?.fromPalletSlotId ? 'picking' : ''}`}
                    draggable={canManageLayout}
                    onDragStart={(e) => {
                      if (!canManageLayout) return;
                      e.dataTransfer.setData(
                        'application/json',
                        JSON.stringify({
                          id: lot.id,
                          lotNumber: lot.lotNumber,
                          sku: lot.sku,
                          productName: lot.productName,
                          unit: lot.unit,
                          retailUnit: lot.retailUnit,
                          conversionRate: lot.conversionRate,
                          availableToMove: lot.unplacedQty,
                          qtyBig: lot.qtyBig,
                          qtySmall: lot.qtySmall,
                          fromCode: null,
                          fromPalletSlotId: null,
                        }),
                      );
                    }}
                  >
                    <div className="wfm-unp-info">
                      <div className="wfm-unp-head">
                        <strong>{lot.sku}</strong> — <code>{lot.lotNumber}</code>
                        <span className={`wfm-sug-tag sug-${String(lot.suggestedZonePurpose).toLowerCase()}`}>
                          → {ZONE_PURPOSE_SHORT[lot.suggestedZonePurpose] || 'Khu Bán'}
                        </span>
                      </div>
                      <div className="wfm-unp-name">{lot.productName}</div>
                      <small>
                        Chưa xếp: <strong>{lot.qtyBig} {lot.unit}</strong>
                        {lot.qtySmall > 0 ? ` + ${lot.qtySmall} ${lot.retailUnit}` : ''} • HSD: {lot.expDate || '-'}
                      </small>
                      {lot.existingPallets?.length > 0 && (
                        <div className="wfm-unp-existing">
                          Đã xếp 1 phần tại: {lot.existingPallets.join(', ')}
                        </div>
                      )}
                    </div>
                    {canManageLayout && (
                      <div className="wfm-unp-btns">
                        <button
                          type="button"
                          className="wfm-auto-one-btn"
                          disabled={placingBusy}
                          onClick={() => handleAutoPutAway(lot.id)}
                          title="Tự động chia & xếp lô này lên pallet trống"
                        >
                          <Wand2 size={12} />
                        </button>
                        <button
                          type="button"
                          className="wfm-putaway-btn"
                          onClick={() =>
                            setMovingLot({
                              id: lot.id,
                              lotNumber: lot.lotNumber,
                              sku: lot.sku,
                              productName: lot.productName,
                              unit: lot.unit,
                              retailUnit: lot.retailUnit,
                              conversionRate: lot.conversionRate,
                              availableToMove: lot.unplacedQty,
                              qtyBig: lot.qtyBig,
                              qtySmall: lot.qtySmall,
                              fromCode: null,
                              fromPalletSlotId: null,
                            })
                          }
                        >
                          Xếp vào
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* QUANTITY SPLIT / PUT-AWAY CONFIRMATION MODAL */}
      {moveModal && (
        <div className="wfm-modal-overlay" onClick={() => setMoveModal(null)}>
          <div className="wfm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="wfm-modal-head">
              <h3>
                {moveModal.lot.fromCode
                  ? `Chuyển / Tách hàng sang Pallet ${moveModal.targetSlot.code}`
                  : `Xếp hàng lên Pallet ${moveModal.targetSlot.code}`}
              </h3>
              <button type="button" onClick={() => setMoveModal(null)}>
                <X size={18} />
              </button>
            </div>
            <form className="wfm-modal-body" onSubmit={handleConfirmMoveModal}>
              <div className="wfm-move-summary-box">
                <div>
                  <strong>{moveModal.lot.sku}</strong> — {moveModal.lot.productName}
                </div>
                <div className="wfm-move-route">
                  <span>
                    Lô: <code>{moveModal.lot.lotNumber}</code>
                  </span>
                  <span>
                    {moveModal.lot.fromCode || 'Khu chờ xếp (Dock)'} →{' '}
                    <strong>{moveModal.targetSlot.code}</strong> ({moveModal.targetZone?.name})
                  </span>
                </div>
                <div className="wfm-move-caps">
                  <span>
                    Nguồn khả dụng:{' '}
                    <strong>
                      {moveModal.lot.qtyBig} {moveModal.lot.unit}
                      {moveModal.lot.qtySmall > 0
                        ? ` + ${moveModal.lot.qtySmall} ${moveModal.lot.retailUnit}`
                        : ''}
                    </strong>
                  </span>
                  <span>
                    Pallet đích còn trống:{' '}
                    <strong>
                      {moveModal.targetSlot.freeCartons}/{moveModal.targetSlot.maxCartons} thùng
                    </strong>
                  </span>
                </div>
              </div>

              <div className="wfm-form-grid">
                <label className="wfm-field">
                  <span>Số lượng chẵn ({moveModal.lot.unit})</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={moveModal.qtyBig}
                    onChange={(e) =>
                      setMoveModal((p) => ({ ...p, qtyBig: Math.max(0, Number(e.target.value)) }))
                    }
                  />
                </label>
                {Number(moveModal.lot.conversionRate || 1) > 1 ? (
                  <label className="wfm-field">
                    <span>
                      Số lượng lẻ ({moveModal.lot.retailUnit} — 1 {moveModal.lot.unit} ={' '}
                      {moveModal.lot.conversionRate})
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={moveModal.qtySmall}
                      onChange={(e) =>
                        setMoveModal((p) => ({ ...p, qtySmall: Math.max(0, Number(e.target.value)) }))
                      }
                    />
                  </label>
                ) : (
                  <div className="wfm-field">
                    <span>Thao tác nhanh</span>
                    <button
                      type="button"
                      className="dms-btn dms-btn-outline"
                      onClick={() => {
                        const fit = Math.min(
                          Number(moveModal.lot.qtyBig || 0),
                          Number(moveModal.targetSlot.freeCartons || 0),
                        );
                        setMoveModal((p) => ({ ...p, qtyBig: fit, qtySmall: 0 }));
                      }}
                    >
                      Điền tối đa vừa pallet ({Math.min(Number(moveModal.lot.qtyBig || 0), Number(moveModal.targetSlot.freeCartons || 0))})
                    </button>
                  </div>
                )}

                <label className="wfm-field wfm-span-2">
                  <span>Ghi chú điều chuyển (tùy chọn)</span>
                  <input
                    type="text"
                    value={moveModal.note}
                    onChange={(e) => setMoveModal((p) => ({ ...p, note: e.target.value }))}
                    placeholder="VD: Xếp hàng nhập PO mới / Tách pallet dọn lối đi..."
                  />
                </label>
              </div>

              <div className="wfm-modal-foot">
                <button
                  type="button"
                  className="dms-btn dms-btn-outline"
                  onClick={() => setMoveModal(null)}
                >
                  Hủy
                </button>
                <button type="submit" className="dms-btn dms-btn-steel" disabled={placingBusy}>
                  {placingBusy ? 'Đang xử lý...' : 'Xác nhận xếp lên Pallet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD ZONE MODAL */}
      {zoneModalOpen && (
        <div className="wfm-modal-overlay" onClick={closeZoneModal}>
          <div className="wfm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="wfm-modal-head">
              <h3>Thêm Khu Vực (Zone) & Tự Động Sinh Khối Pallet</h3>
              <button type="button" onClick={closeZoneModal}>
                <X size={18} />
              </button>
            </div>
            <form className="wfm-modal-body" onSubmit={handleCreateZone}>
              <div className="wfm-form-grid">
                <label className="wfm-field">
                  <span>Mã khu (VD: C, D, VIP) *</span>
                  <input
                    type="text"
                    value={zoneForm.code}
                    onChange={(e) =>
                      setZoneForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))
                    }
                    placeholder="C"
                    required
                  />
                </label>
                <label className="wfm-field">
                  <span>Mục đích phân khu logic</span>
                  <select
                    value={zoneForm.zonePurpose}
                    onChange={(e) => {
                      const nextPurpose = e.target.value;
                      setZoneForm((p) => ({
                        ...p,
                        zonePurpose: nextPurpose,
                        allowMixedSku: nextPurpose !== 'AVAILABLE',
                      }));
                    }}
                  >
                    <option value="AVAILABLE">Hàng Bán (Available)</option>
                    <option value="PROMO_POSM">Hàng KM & POSM</option>
                    <option value="QUARANTINE">Khu Cách Ly Lỗi / Cận Date</option>
                    <option value="STAGING_ALLOCATED">Khu Cửa Xuất / Soạn Hàng</option>
                  </select>
                </label>
                <label className="wfm-field wfm-span-2">
                  <span>Tên khu vực *</span>
                  <input
                    type="text"
                    value={zoneForm.name}
                    onChange={(e) => setZoneForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="VD: Khu C — Gia vị & Nước chấm"
                    required
                  />
                </label>
                <label className="wfm-field">
                  <span>Số hàng (1–12)</span>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={zoneForm.rowsCount}
                    onChange={(e) => setZoneForm((p) => ({ ...p, rowsCount: Number(e.target.value) }))}
                  />
                </label>
                <label className="wfm-field">
                  <span>Số khối Pallet / hàng (1–12)</span>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={zoneForm.colsCount}
                    onChange={(e) => setZoneForm((p) => ({ ...p, colsCount: Number(e.target.value) }))}
                  />
                </label>
                <label className="wfm-field">
                  <span>Sức chứa mỗi Pallet (thùng)</span>
                  <input
                    type="number"
                    min="1"
                    value={zoneForm.maxCartons}
                    onChange={(e) => setZoneForm((p) => ({ ...p, maxCartons: Number(e.target.value) }))}
                  />
                </label>
                <label className="wfm-field">
                  <span>Màu nhận diện khu</span>
                  <input
                    type="color"
                    value={zoneForm.color}
                    onChange={(e) => setZoneForm((p) => ({ ...p, color: e.target.value }))}
                  />
                </label>
                <label className="wfm-field wfm-span-2 wfm-checkbox-row">
                  <input
                    type="checkbox"
                    checked={zoneForm.allowMixedSku}
                    onChange={(e) =>
                      setZoneForm((p) => ({ ...p, allowMixedSku: e.target.checked }))
                    }
                  />
                  <span>
                    Cho phép xếp nhiều SKU/Lô trên cùng 1 pallet (Mixed Pallet). Bỏ tick để áp dụng chuẩn{' '}
                    <strong>Pure Pallet (1 SKU × 1 Lô)</strong>.
                  </span>
                </label>
              </div>
              <div className="wfm-preview-note">
                <AlertTriangle size={14} /> Sẽ tự động sinh{' '}
                <strong>{(zoneForm.rowsCount || 1) * (zoneForm.colsCount || 1)}</strong> khối pallet (VD:{' '}
                <code>{zoneForm.code || 'C'}-H1-P01</code> →{' '}
                <code>
                  {zoneForm.code || 'C'}-H{zoneForm.rowsCount}-P
                  {String(zoneForm.colsCount).padStart(2, '0')}
                </code>
                ).
              </div>
              <div className="wfm-modal-foot">
                <button
                  type="button"
                  className="dms-btn dms-btn-outline"
                  onClick={closeZoneModal}
                >
                  Hủy
                </button>
                <button type="submit" className="dms-btn dms-btn-steel" disabled={creatingZone}>
                  {creatingZone ? 'Đang tạo...' : 'Tạo Khu & Sinh Pallet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
