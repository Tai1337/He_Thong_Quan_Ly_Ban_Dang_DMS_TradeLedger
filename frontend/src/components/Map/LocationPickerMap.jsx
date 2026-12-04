import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, ExternalLink, Loader2, MapPin, Search } from 'lucide-react';
import './LocationPickerMap.css';

const DEFAULT_CENTER = [10.7769, 106.7009];

const createCustomerPinIcon = () =>
  L.divIcon({
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="44" viewBox="0 0 34 44">
      <path d="M17 0 C7.6 0 0 7.6 0 17 C0 29.7 17 44 17 44 C17 44 34 29.7 34 17 C34 7.6 26.4 0 17 0 Z" fill="#0066da" stroke="#ffffff" stroke-width="2"/>
      <circle cx="17" cy="17" r="7" fill="#ffffff"/>
    </svg>`,
    iconSize: [34, 44],
    iconAnchor: [17, 44],
    popupAnchor: [0, -44],
    className: '',
  });

const createReferencePinIcon = () =>
  L.divIcon({
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <circle cx="16" cy="16" r="14" fill="#0f172a" stroke="#ffffff" stroke-width="2.5"/>
      <rect x="9" y="13" width="14" height="10" rx="1.5" fill="#ffffff"/>
      <path d="M7 14 L16 8 L25 14" stroke="#ffffff" stroke-width="2" fill="none"/>
    </svg>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -18],
    className: '',
  });

function calcDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export default function LocationPickerMap({
  latitude,
  longitude,
  onChange,
  searchQuery = '',
  defaultCenter = DEFAULT_CENTER,
  height = '320px',
  readOnly = false,
  referencePoint = null, // { lat, lng, label }
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const refMarkerRef = useRef(null);
  const refLineRef = useRef(null);
  const onChangeRef = useRef(onChange);

  const [geoLoading, setGeoLoading] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [helperMsg, setHelperMsg] = useState('');

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const parsedLat =
    latitude !== null && latitude !== undefined && latitude !== '' ? Number(latitude) : null;
  const parsedLng =
    longitude !== null && longitude !== undefined && longitude !== '' ? Number(longitude) : null;
  const hasCoords =
    parsedLat !== null && parsedLng !== null && !Number.isNaN(parsedLat) && !Number.isNaN(parsedLng);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;

    const initialCenter = hasCoords ? [parsedLat, parsedLng] : defaultCenter || DEFAULT_CENTER;
    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: hasCoords ? 16 : 13,
      zoomControl: true,
    });

    let switchedFallback = false;
    const primaryTiles = L.tileLayer(
      'https://mt{s}.google.com/vt/lyrs=m&hl=vi&x={x}&y={y}&z={z}',
      {
        attribution: '&copy; Google Maps',
        subdomains: ['0', '1', '2', '3'],
        maxZoom: 20,
      },
    ).addTo(map);

    primaryTiles.on('tileerror', () => {
      if (switchedFallback) return;
      switchedFallback = true;
      map.removeLayer(primaryTiles);
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: '&copy; Esri World Street Map',
          maxZoom: 19,
        },
      ).addTo(map);
    });

    if (!readOnly) {
      map.on('click', (e) => {
        const nextLat = Number(e.latlng.lat.toFixed(6));
        const nextLng = Number(e.latlng.lng.toFixed(6));
        onChangeRef.current?.({ latitude: nextLat, longitude: nextLng });
        setHelperMsg('');
      });
    }

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      refMarkerRef.current = null;
      refLineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pan map when defaultCenter changes and user hasn't picked coords yet
  useEffect(() => {
    if (!mapRef.current || hasCoords || !defaultCenter) return;
    mapRef.current.setView(defaultCenter, 13, { animate: true });
  }, [defaultCenter, hasCoords]);

  // Sync customer marker + optional warehouse reference marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (hasCoords) {
      const latLng = [parsedLat, parsedLng];
      if (!markerRef.current) {
        const marker = L.marker(latLng, {
          icon: createCustomerPinIcon(),
          draggable: !readOnly,
        }).addTo(map);
        if (!readOnly) {
          marker.on('dragend', () => {
            const pos = marker.getLatLng();
            onChangeRef.current?.({
              latitude: Number(pos.lat.toFixed(6)),
              longitude: Number(pos.lng.toFixed(6)),
            });
          });
        }
        markerRef.current = marker;
      } else {
        markerRef.current.setLatLng(latLng);
      }
      map.setView(latLng, Math.max(map.getZoom(), 15), { animate: true });
    } else if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }

    if (refMarkerRef.current) {
      refMarkerRef.current.remove();
      refMarkerRef.current = null;
    }
    if (refLineRef.current) {
      refLineRef.current.remove();
      refLineRef.current = null;
    }

    if (
      referencePoint &&
      referencePoint.lat !== null &&
      referencePoint.lat !== undefined &&
      referencePoint.lng !== null &&
      referencePoint.lng !== undefined
    ) {
      const rLat = Number(referencePoint.lat);
      const rLng = Number(referencePoint.lng);
      if (!Number.isNaN(rLat) && !Number.isNaN(rLng)) {
        refMarkerRef.current = L.marker([rLat, rLng], {
          icon: createReferencePinIcon(),
        })
          .addTo(map)
          .bindPopup(referencePoint.label || 'Kho Nhà Phân Phối');

        if (hasCoords) {
          refLineRef.current = L.polyline(
            [
              [parsedLat, parsedLng],
              [rLat, rLng],
            ],
            {
              color: '#0066da',
              weight: 2.5,
              dashArray: '6, 6',
              opacity: 0.75,
            },
          ).addTo(map);
          map.fitBounds(
            L.latLngBounds([
              [parsedLat, parsedLng],
              [rLat, rLng],
            ]),
            { padding: [45, 45], maxZoom: 15 },
          );
        }
      }
    }
  }, [hasCoords, parsedLat, parsedLng, readOnly, referencePoint]);

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setHelperMsg('Trình duyệt không hỗ trợ định vị GPS. Vui lòng chấm trực tiếp trên bản đồ.');
      return;
    }
    setGeoLoading(true);
    setHelperMsg('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        onChange?.({ latitude: nextLat, longitude: nextLng });
        setGeoLoading(false);
      },
      () => {
        setHelperMsg('Không thể lấy GPS thiết bị (chưa cấp quyền). Bạn hãy chấm trực tiếp trên bản đồ.');
        setGeoLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleGeocodeAddress = async () => {
    const q = (searchQuery || '').trim();
    if (!q) {
      setHelperMsg('Vui lòng nhập địa chỉ (Tỉnh, Quận, Phường, Đường) trước khi định vị.');
      return;
    }
    setSearchLoading(true);
    setHelperMsg('');
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=vn&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const nextLat = Number(Number(data[0].lat).toFixed(6));
        const nextLng = Number(Number(data[0].lon).toFixed(6));
        onChange?.({ latitude: nextLat, longitude: nextLng });
      } else {
        setHelperMsg('Không tìm thấy chính xác số nhà trên OpenStreetMap. Vui lòng kéo ghim tới đúng vị trí.');
      }
    } catch {
      setHelperMsg('Lỗi kết nối dịch vụ định vị địa chỉ. Bạn có thể kéo ghim thủ công trên bản đồ.');
    } finally {
      setSearchLoading(false);
    }
  };

  const distanceKm =
    hasCoords && referencePoint?.lat != null && referencePoint?.lng != null
      ? calcDistanceKm(parsedLat, parsedLng, Number(referencePoint.lat), Number(referencePoint.lng))
      : null;

  return (
    <div className="loc-picker-wrap">
      {!readOnly && (
        <div className="loc-picker-toolbar">
          <button
            type="button"
            className="loc-picker-btn primary"
            onClick={handleGeocodeAddress}
            disabled={searchLoading}
          >
            {searchLoading ? <Loader2 size={14} className="loc-spin" /> : <Search size={14} />}
            <span>Định vị theo địa chỉ</span>
          </button>
          <button
            type="button"
            className="loc-picker-btn"
            onClick={handleUseCurrentGps}
            disabled={geoLoading}
          >
            {geoLoading ? <Loader2 size={14} className="loc-spin" /> : <Crosshair size={14} />}
            <span>Lấy GPS hiện tại</span>
          </button>
          <span className="loc-picker-hint">Hoặc chạm / kéo ghim xanh tới đúng vị trí cửa hàng</span>
        </div>
      )}

      {helperMsg && <div className="loc-picker-alert">{helperMsg}</div>}

      <div ref={containerRef} className="loc-picker-canvas" style={{ height }} />

      <div className="loc-picker-footer">
        <div className="loc-coords-pill">
          <MapPin size={14} />
          {hasCoords ? (
            <span>
              Tọa độ: <strong>{parsedLat.toFixed(6)}</strong>, <strong>{parsedLng.toFixed(6)}</strong>
            </span>
          ) : (
            <span className="loc-coords-empty">Chưa ghim tọa độ GPS</span>
          )}
        </div>

        <div className="loc-footer-right">
          {distanceKm !== null && (
            <span className="loc-distance-badge">
              Cách kho NPP: <strong>~{distanceKm} km</strong>
            </span>
          )}
          {hasCoords && (
            <a
              href={`https://www.google.com/maps?q=${parsedLat},${parsedLng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="loc-gmaps-link"
            >
              <ExternalLink size={13} />
              <span>Đối chiếu Google Maps</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
