import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Loader2,
  MapPin,
  Navigation,
  Package,
  Plus,
  Route,
  Scale,
  Sparkles,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  applyAutoDispatchCvrp,
  getDispatchableOrders,
  getDriverAvailability,
  getRouteOptimizerHealth,
  getWarehouses,
  previewAutoDispatchCvrp,
} from '../../services/api';
import { useNotification } from '../../components/Common/NotificationContext';
import './AutoDispatchCvrpModal.css';

const ROUTE_COLORS = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#dc2626', '#0891b2', '#be185d'];

const formatMoney = (val) =>
  `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Number(val) || 0)} đ`;

const TILE_PRIMARY_URL = 'https://mt{s}.google.com/vt/lyrs=m&hl=vi&x={x}&y={y}&z={z}';
const TILE_FALLBACK_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';

function MultiRoutePreviewMap({ depot, routes, roundTrip = true }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return undefined;
    const map = L.map(mapContainerRef.current, {
      center: [10.7769, 106.7009],
      zoom: 12,
      scrollWheelZoom: true,
    });

    let switchedFallback = false;
    const primaryTiles = L.tileLayer(TILE_PRIMARY_URL, {
      attribution: '&copy; Google Maps',
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
    }).addTo(map);

    primaryTiles.on('tileerror', () => {
      if (switchedFallback) return;
      switchedFallback = true;
      map.removeLayer(primaryTiles);
      L.tileLayer(TILE_FALLBACK_URL, {
        attribution: '&copy; Esri World Street Map',
        maxZoom: 19,
      }).addTo(map);
    });

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return undefined;

    let cancelled = false;
    group.clearLayers();
    const boundsPoints = [];

    if (depot?.lat != null && depot?.lng != null) {
      const depotLatLng = [Number(depot.lat), Number(depot.lng)];
      boundsPoints.push(depotLatLng);
      const depotIcon = L.divIcon({
        className: 'cvrp-depot-pin',
        html: `<div class="cvrp-pin-depot">KHO</div>`,
        iconSize: [44, 26],
        iconAnchor: [22, 13],
      });
      L.marker(depotLatLng, { icon: depotIcon, zIndexOffset: 500 })
        .bindPopup('<strong>Kho xuất hàng (Depot)</strong>')
        .addTo(group);
    }

    const osrmRequests = [];

    (routes || []).forEach((route, rIdx) => {
      const color = ROUTE_COLORS[rIdx % ROUTE_COLORS.length];
      const waypoints = [];
      if (depot?.lat != null && depot?.lng != null) {
        waypoints.push([Number(depot.lat), Number(depot.lng)]);
      }

      (route.stops || []).forEach((stop) => {
        if (stop.lat == null || stop.lng == null) return;
        const pt = [Number(stop.lat), Number(stop.lng)];
        waypoints.push(pt);
        boundsPoints.push(pt);

        const icon = L.divIcon({
          className: 'cvrp-stop-pin',
          html: `<div class="cvrp-pin-stop" style="background:${color}">${stop.stopSequence}</div>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        });

        L.marker(pt, { icon, zIndexOffset: 200 })
          .bindPopup(
            `<div style="font-size:12.5px;line-height:1.45">
              <strong style="color:${color}">${route.label} • Điểm #${stop.stopSequence}</strong><br/>
              <strong>${stop.retailerName}</strong> (${stop.orderCode})<br/>
              <span>ETA: <strong>${stop.etaLabel || '-'}</strong> • ${stop.weightKg} kg</span><br/>
              <span style="color:#64748b">${stop.address || ''}</span>
            </div>`,
          )
          .addTo(group);
      });

      if (roundTrip && depot?.lat != null && depot?.lng != null && waypoints.length > 1) {
        waypoints.push([Number(depot.lat), Number(depot.lng)]);
      }

      if (waypoints.length > 1) {
        // Draw initial dashed line immediately while OSRM road geometry loads
        const tempLine = L.polyline(waypoints, {
          color,
          weight: 3.5,
          opacity: 0.55,
          dashArray: '6, 6',
          lineJoin: 'round',
        }).addTo(group);

        const coordsStr = waypoints.map(([lat, lng]) => `${lng},${lat}`).join(';');
        const url = `https://router.project-osrm.org/route/v1/driving/${coordsStr}?overview=full&geometries=geojson`;
        osrmRequests.push({ url, color, tempLine });
      }
    });

    const fitMapProperly = () => {
      if (cancelled || !mapInstanceRef.current) return;
      map.invalidateSize(false);
      if (boundsPoints.length > 1) {
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [24, 24], maxZoom: 15 });
      } else if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], 14);
      }
    };

    fitMapProperly();
    const timer = setTimeout(fitMapProperly, 220);

    // Replace straight preview lines with real OSRM street routes
    osrmRequests.forEach(({ url, color, tempLine }) => {
      fetch(url)
        .then((r) => r.json())
        .then((data) => {
          if (cancelled || !group) return;
          const coords = data?.routes?.[0]?.geometry?.coordinates;
          if (Array.isArray(coords) && coords.length > 1) {
            group.removeLayer(tempLine);
            const roadLatLngs = coords.map(([lng, lat]) => [lat, lng]);
            L.polyline(roadLatLngs, {
              color,
              weight: 4.5,
              opacity: 0.88,
              lineJoin: 'round',
            }).addTo(group);
          }
        })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [depot, routes, roundTrip]);

  return <div ref={mapContainerRef} className="cvrp-map-canvas" />;
}

export default function AutoDispatchCvrpModal({ isOpen, onClose, onSuccess }) {
  const { notify } = useNotification();
  const [engineHealth, setEngineHealth] = useState(null);
  const [warehouses, setWarehouses] = useState([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const [orders, setOrders] = useState([]);
  const [selectedOrderIds, setSelectedOrderIds] = useState([]);
  const [vehicles, setVehicles] = useState([]);

  const [departureTime, setDepartureTime] = useState('08:00');
  const [serviceTimeMin, setServiceTimeMin] = useState(10);
  const [roundTrip, setRoundTrip] = useState(true);
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );

  const [loadingInit, setLoadingInit] = useState(false);
  const [solving, setSolving] = useState(false);
  const [applying, setApplying] = useState(false);
  const [previewResult, setPreviewResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !solving && !applying) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, solving, applying, onClose]);

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;

    Promise.resolve().then(() => {
      if (active) {
        setLoadingInit(true);
        setErrorMsg('');
        setPreviewResult(null);
      }
    });

    Promise.all([
      getRouteOptimizerHealth().catch(() => ({ online: false })),
      getWarehouses().catch(() => []),
      getDriverAvailability().catch(() => []),
    ])
      .then(([healthRes, whRes, driverRes]) => {
        if (!active) return;
        setEngineHealth(healthRes);
        const whList = Array.isArray(whRes) ? whRes : whRes?.data || [];
        setWarehouses(whList);
        const firstWhId = whList[0]?.id ? String(whList[0].id) : '';
        setSelectedWarehouseId(firstWhId);

        const drivers = Array.isArray(driverRes) ? driverRes : driverRes?.data || [];
        const available = drivers.filter((d) => d.availabilityStatus === 'AVAILABLE');
        const seedDrivers = available.length > 0 ? available : drivers;

        if (seedDrivers.length > 0) {
          setVehicles(
            seedDrivers.slice(0, 4).map((d, idx) => ({
              id: `veh-${d.id}`,
              driverId: String(d.id),
              driverName: d.fullName,
              licensePlate: d.defaultVehicle?.licensePlate || `51C-${24501 + idx * 137}`,
              maxWeightKg: Number(d.defaultVehicle?.maxWeightKg) || 1500,
              maxDurationMin: 480,
            })),
          );
        } else {
          setVehicles([
            {
              id: 'veh-1',
              driverId: null,
              driverName: 'Tài xế #1',
              licensePlate: '51C-24501',
              maxWeightKg: 1500,
              maxDurationMin: 480,
            },
            {
              id: 'veh-2',
              driverId: null,
              driverName: 'Tài xế #2',
              licensePlate: '51C-24638',
              maxWeightKg: 2000,
              maxDurationMin: 480,
            },
          ]);
        }
      })
      .finally(() => {
        if (active) setLoadingInit(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !selectedWarehouseId) return undefined;
    let active = true;
    getDispatchableOrders(selectedWarehouseId)
      .then((list) => {
        if (!active) return;
        const arr = Array.isArray(list) ? list : list?.data || [];
        setOrders(arr);
        setSelectedOrderIds(arr.filter((o) => o.hasCoords).map((o) => o.id));
        setPreviewResult(null);
      })
      .catch(() => {
        if (active) {
          setOrders([]);
          setSelectedOrderIds([]);
        }
      });
    return () => {
      active = false;
    };
  }, [isOpen, selectedWarehouseId]);

  const totalSelectedWeight = useMemo(
    () =>
      orders
        .filter((o) => selectedOrderIds.includes(o.id))
        .reduce((s, o) => s + Number(o.orderWeightKg || 0), 0),
    [orders, selectedOrderIds],
  );

  const totalFleetCapacity = useMemo(
    () => vehicles.reduce((s, v) => s + Number(v.maxWeightKg || 0), 0),
    [vehicles],
  );

  if (!isOpen) return null;

  const toggleOrder = (orderId) => {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId],
    );
  };

  const handleAddVehicle = () => {
    const idx = vehicles.length + 1;
    setVehicles((prev) => [
      ...prev,
      {
        id: `veh-custom-${Date.now()}`,
        driverId: null,
        driverName: `Xe tăng cường #${idx}`,
        licensePlate: `51C-${30000 + idx * 123}`,
        maxWeightKg: 1500,
        maxDurationMin: 480,
      },
    ]);
  };

  const handleUpdateVehicle = (id, field, value) => {
    setVehicles((prev) =>
      prev.map((v) => (v.id === id ? { ...v, [field]: value } : v)),
    );
  };

  const handleRemoveVehicle = (id) => {
    if (vehicles.length <= 1) return;
    setVehicles((prev) => prev.filter((v) => v.id !== id));
  };

  const handleRunCvrp = async () => {
    if (selectedOrderIds.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 đơn hàng đã có tọa độ GPS.');
      return;
    }
    if (vehicles.length === 0) {
      setErrorMsg('Vui lòng cấu hình ít nhất 1 xe tải.');
      return;
    }
    setSolving(true);
    setErrorMsg('');
    try {
      const res = await previewAutoDispatchCvrp({
        warehouseId: selectedWarehouseId,
        orderIds: selectedOrderIds,
        vehicles: vehicles.map((v) => ({
          id: v.id,
          label: `${v.licensePlate}${v.driverName ? ` (${v.driverName})` : ''}`,
          driverId: v.driverId || null,
          driverName: v.driverName || null,
          licensePlate: v.licensePlate,
          maxWeightKg: Number(v.maxWeightKg) || 1500,
          maxDurationMin: Number(v.maxDurationMin) || 480,
        })),
        roundTrip,
        departureTime,
        serviceTimeMin: Number(serviceTimeMin) || 10,
        expectedDeliveryDate,
      });
      setPreviewResult(res);
      notify.success(
        `Google OR-Tools đã tối ưu xong trong ${res.solveTimeMs}ms (${res.summary?.totalVehiclesUsed || 0} xe).`,
      );
    } catch (err) {
      setErrorMsg(err.message || 'Không thể chạy tối ưu CVRP');
      notify.error(err.message || 'Lỗi khi gọi VRP Optimization Engine');
    } finally {
      setSolving(false);
    }
  };

  const handleApplyPlan = async () => {
    if (!previewResult?.routes?.length) return;
    setApplying(true);
    setErrorMsg('');
    try {
      const res = await applyAutoDispatchCvrp({
        warehouseId: selectedWarehouseId || previewResult.warehouse?.id,
        expectedDeliveryDate,
        engineLabel: `${previewResult.engine || 'google-ortools'} ${previewResult.engineVersion || ''}`.trim(),
        routes: previewResult.routes.map((r) => ({
          driverId: r.driverId || null,
          licensePlate: r.licensePlate || null,
          maxWeightKg: r.maxWeightKg,
          totalWeightKg: r.totalWeightKg,
          totalDistanceKm: r.totalDistanceKm,
          totalDurationMin: r.totalDurationMin,
          stops: (r.stops || []).map((st) => ({
            orderId: st.orderId,
            stopSequence: st.stopSequence,
            distanceFromPrevKm: st.distanceFromPrevKm,
            estimatedArrivalAt: st.estimatedArrivalAt,
          })),
        })),
      });
      notify.success(res.message || 'Đã tạo các chuyến xe theo lộ trình tối ưu!');
      onSuccess?.();
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Không thể áp dụng phương án điều phối');
      notify.error(err.message || 'Không thể áp dụng phương án điều phối');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="cvrp-modal-overlay" onClick={onClose}>
      <div className="cvrp-modal-dialog" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="cvrp-modal-header">
          <div className="cvrp-header-left">
            <div className="cvrp-header-icon">
              <Cpu size={20} />
            </div>
            <div>
              <h3>Điều Phối Tự Động Nhiều Xe (CVRP — Google OR-Tools)</h3>
              <p>
                Tự động gom cụm đơn hàng theo vùng địa lý, chia xe tôn trọng tải trọng tối đa và tính ETA từng điểm giao.
              </p>
            </div>
          </div>

          <div className="cvrp-header-right">
            <span
              className={`cvrp-engine-pill ${engineHealth?.online ? 'online' : 'offline'}`}
              title={engineHealth?.url || ''}
            >
              <span className="cvrp-engine-dot" />
              {engineHealth?.online
                ? `OR-Tools v${engineHealth.engineVersion} Online`
                : 'Engine rời chưa khởi động'}
            </span>
            <button type="button" className="cvrp-close-btn" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="cvrp-modal-body">
          {/* Left Config Column */}
          <div className="cvrp-config-col">
            {loadingInit ? (
              <div className="cvrp-loading-box">
                <Loader2 size={20} className="cvrp-spin" /> Đang tải dữ liệu kho, đơn hàng và đội xe...
              </div>
            ) : (
              <>
                <div className="cvrp-section">
                  <div className="cvrp-section-title">1. Tham số điều phối</div>
                  <div className="cvrp-form-grid">
                    <label className="cvrp-field">
                      <span>Kho xuất phát (Depot)</span>
                      <select
                        value={selectedWarehouseId}
                        onChange={(e) => setSelectedWarehouseId(e.target.value)}
                      >
                        {warehouses.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({w.code})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="cvrp-field">
                      <span>Ngày giao dự kiến</span>
                      <input
                        type="date"
                        value={expectedDeliveryDate}
                        onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                      />
                    </label>
                    <label className="cvrp-field">
                      <span>Giờ xuất bến</span>
                      <input
                        type="time"
                        value={departureTime}
                        onChange={(e) => setDepartureTime(e.target.value)}
                      />
                    </label>
                    <label className="cvrp-field">
                      <span>Bốc dỡ / điểm (phút)</span>
                      <input
                        type="number"
                        min="0"
                        max="60"
                        value={serviceTimeMin}
                        onChange={(e) => setServiceTimeMin(e.target.value)}
                      />
                    </label>
                  </div>
                  <label className="cvrp-checkbox-row">
                    <input
                      type="checkbox"
                      checked={roundTrip}
                      onChange={(e) => setRoundTrip(e.target.checked)}
                    />
                    <span>Tính khứ hồi quay về kho sau điểm giao cuối</span>
                  </label>
                </div>

                {/* Fleet Config */}
                <div className="cvrp-section">
                  <div className="cvrp-section-head">
                    <span className="cvrp-section-title">
                      2. Đội xe tham gia ({vehicles.length} xe • Tổng tải {totalFleetCapacity.toLocaleString('vi-VN')} kg)
                    </span>
                    <button type="button" className="cvrp-add-veh-btn" onClick={handleAddVehicle}>
                      <Plus size={13} /> Thêm xe
                    </button>
                  </div>
                  <div className="cvrp-vehicle-list">
                    {vehicles.map((v) => (
                      <div key={v.id} className="cvrp-vehicle-row">
                        <Truck size={15} className="cvrp-veh-ico" />
                        <input
                          type="text"
                          value={v.licensePlate}
                          onChange={(e) => handleUpdateVehicle(v.id, 'licensePlate', e.target.value)}
                          placeholder="Biển số xe"
                          className="cvrp-veh-plate"
                        />
                        <span className="cvrp-veh-driver" title={v.driverName || ''}>
                          {v.driverName || 'Chưa gán TX'}
                        </span>
                        <div className="cvrp-veh-cap-wrap">
                          <input
                            type="number"
                            min="100"
                            step="100"
                            value={v.maxWeightKg}
                            onChange={(e) => handleUpdateVehicle(v.id, 'maxWeightKg', e.target.value)}
                          />
                          <span>kg</span>
                        </div>
                        <button
                          type="button"
                          className="cvrp-veh-del"
                          disabled={vehicles.length <= 1}
                          onClick={() => handleRemoveVehicle(v.id)}
                          title="Xóa xe"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Orders Selection */}
                <div className="cvrp-section cvrp-orders-section">
                  <div className="cvrp-section-head">
                    <span className="cvrp-section-title">
                      3. Đơn chờ giao ({selectedOrderIds.length}/{orders.length} đơn • {Math.round(totalSelectedWeight * 10) / 10} kg)
                    </span>
                    {orders.length > 0 && (
                      <button
                        type="button"
                        className="cvrp-link-btn"
                        onClick={() =>
                          setSelectedOrderIds(
                            selectedOrderIds.length === orders.filter((o) => o.hasCoords).length
                              ? []
                              : orders.filter((o) => o.hasCoords).map((o) => o.id),
                          )
                        }
                      >
                        {selectedOrderIds.length === orders.filter((o) => o.hasCoords).length
                          ? 'Bỏ chọn tất cả'
                          : 'Chọn tất cả có GPS'}
                      </button>
                    )}
                  </div>

                  {orders.length === 0 ? (
                    <div className="cvrp-empty-orders">
                      Không có đơn hàng ALLOCATED nào chưa xếp xe ở kho này.
                    </div>
                  ) : (
                    <div className="cvrp-order-list">
                      {orders.map((o) => (
                        <label
                          key={o.id}
                          className={`cvrp-order-item ${!o.hasCoords ? 'no-gps' : ''}`}
                        >
                          <input
                            type="checkbox"
                            disabled={!o.hasCoords}
                            checked={selectedOrderIds.includes(o.id)}
                            onChange={() => toggleOrder(o.id)}
                          />
                          <div className="cvrp-order-meta">
                            <div className="cvrp-order-top">
                              <strong>{o.orderCode}</strong>
                              <span>{o.orderWeightKg} kg</span>
                            </div>
                            <div className="cvrp-order-sub">
                              {o.retailer?.name} • {o.retailer?.address || 'Chưa có địa chỉ'}
                            </div>
                          </div>
                          {o.hasCoords ? (
                            <span className="cvrp-gps-ok">
                              <MapPin size={11} /> GPS
                            </span>
                          ) : (
                            <span className="cvrp-gps-miss">Thiếu GPS</span>
                          )}
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {errorMsg && (
                  <div className="cvrp-error-banner">
                    <AlertTriangle size={15} />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  type="button"
                  className="cvrp-solve-btn"
                  disabled={solving || selectedOrderIds.length === 0 || !engineHealth?.online}
                  onClick={handleRunCvrp}
                >
                  {solving ? (
                    <>
                      <Loader2 size={16} className="cvrp-spin" /> Đang giải CVRP bằng Google OR-Tools...
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} /> Chạy tối ưu điều phối (Google OR-Tools)
                    </>
                  )}
                </button>
              </>
            )}
          </div>

          {/* Right Preview Column */}
          <div className="cvrp-preview-col">
            {!previewResult ? (
              <div className="cvrp-preview-empty">
                <Route size={42} />
                <h4>Xem trước lộ trình nhiều xe trên bản đồ</h4>
                <p>
                  Chọn các đơn hàng <code>ALLOCATED</code> và cấu hình đội xe bên trái, sau đó bấm{' '}
                  <strong>Chạy tối ưu điều phối</strong>. Engine Google OR-Tools sẽ tự động gom cụm địa lý và chia tuyến tối ưu theo tải trọng.
                </p>
                {!engineHealth?.online && (
                  <div className="cvrp-offline-hint">
                    <AlertTriangle size={15} />
                    <span>
                      Dịch vụ tối ưu lộ trình (VRP Engine) hiện tạm gián đoạn hoặc chưa kết nối. Vui lòng thử lại sau hoặc liên hệ quản trị viên hệ thống.
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* KPI Bar */}
                <div className="cvrp-kpi-strip">
                  <div className="cvrp-kpi-box">
                    <span>Số xe sử dụng</span>
                    <strong>
                      {previewResult.summary?.totalVehiclesUsed} / {previewResult.summary?.totalVehiclesAvailable} xe
                    </strong>
                  </div>
                  <div className="cvrp-kpi-box">
                    <span>Đơn đã phân bổ</span>
                    <strong>
                      {previewResult.summary?.totalOrdersAssigned} / {previewResult.summary?.totalOrdersInput} đơn
                    </strong>
                  </div>
                  <div className="cvrp-kpi-box">
                    <span>Tổng quãng đường</span>
                    <strong>{previewResult.summary?.totalDistanceKm} km</strong>
                  </div>
                  <div className="cvrp-kpi-box highlight">
                    <span>Tiết kiệm quãng đường</span>
                    <strong>
                      -{previewResult.summary?.savedDistanceKm} km ({previewResult.summary?.savedDistancePercent}%)
                    </strong>
                  </div>
                  <div className="cvrp-kpi-box">
                    <span>Thời gian giải</span>
                    <strong>{previewResult.solveTimeMs} ms</strong>
                  </div>
                </div>

                {/* Multi-Route Leaflet Map */}
                <MultiRoutePreviewMap
                  depot={previewResult.depot}
                  routes={previewResult.routes}
                  roundTrip={previewResult.roundTrip}
                />

                {/* Unassigned Warning */}
                {previewResult.unassignedOrders?.length > 0 && (
                  <div className="cvrp-unassigned-alert">
                    <AlertTriangle size={15} />
                    <span>
                      Có <strong>{previewResult.unassignedOrders.length}</strong> đơn không thể xếp do vượt tải trọng đội xe:{' '}
                      {previewResult.unassignedOrders.map((u) => `${u.orderCode} (${u.weightKg}kg)`).join(', ')}
                    </span>
                  </div>
                )}

                {/* Per-Vehicle Route Cards */}
                <div className="cvrp-routes-list">
                  {previewResult.routes.map((route, rIdx) => {
                    const color = ROUTE_COLORS[rIdx % ROUTE_COLORS.length];
                    return (
                      <div key={route.vehicleId} className="cvrp-route-card">
                        <div className="cvrp-route-card-head" style={{ borderLeftColor: color }}>
                          <div className="cvrp-route-title">
                            <span className="cvrp-route-dot" style={{ background: color }} />
                            <strong>{route.label}</strong>
                            <span className="cvrp-route-badge">
                              <Package size={12} /> {route.ordersCount} đơn
                            </span>
                            <span className="cvrp-route-badge">
                              <Scale size={12} /> {route.totalWeightKg}/{route.maxWeightKg} kg ({route.loadPercent}%)
                            </span>
                          </div>
                          <div className="cvrp-route-metrics">
                            <span>
                              <Navigation size={12} /> {route.totalDistanceKm} km
                            </span>
                            <span>
                              <Clock size={12} /> ~{route.totalDurationMin} phút
                            </span>
                            <strong>{formatMoney(route.totalAmount)}</strong>
                          </div>
                        </div>

                        <div className="cvrp-route-stops">
                          {route.stops.map((st) => (
                            <div key={st.orderId} className="cvrp-route-stop-chip">
                              <span className="cvrp-stop-num" style={{ background: color }}>
                                {st.stopSequence}
                              </span>
                              <div className="cvrp-stop-text">
                                <strong>{st.retailerName}</strong>
                                <small>
                                  {st.orderCode} • {st.weightKg}kg • ETA {st.etaLabel} (+{st.distanceFromPrevKm}km)
                                </small>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="cvrp-modal-footer">
          <div className="cvrp-footer-note">
            {previewResult
              ? `Thuật toán: ${previewResult.algorithm} • Ma trận: ${
                  previewResult.matrixSource === 'osrm' ? 'OSRM đường bộ thực tế' : 'Haversine × 1.32'
                }`
              : 'Engine rời Google OR-Tools chạy trên CPU, đảm bảo tuân thủ 100% tải trọng xe.'}
          </div>
          <div className="cvrp-footer-actions">
            <button type="button" className="cvrp-btn-cancel" onClick={onClose}>
              Đóng
            </button>
            <button
              type="button"
              className="cvrp-btn-apply"
              disabled={!previewResult?.routes?.length || applying}
              onClick={handleApplyPlan}
            >
              {applying ? (
                <>
                  <Loader2 size={15} className="cvrp-spin" /> Đang tạo chuyến xe...
                </>
              ) : (
                <>
                  <CheckCircle2 size={15} /> Xác nhận tạo {previewResult?.routes?.length || 0} chuyến & gán đơn
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
