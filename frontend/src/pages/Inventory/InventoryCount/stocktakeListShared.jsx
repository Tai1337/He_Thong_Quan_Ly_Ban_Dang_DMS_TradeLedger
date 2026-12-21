import { StatusBadge } from '../../../components/shared';

export const COUNT_TYPE_LABELS = {
  MONTHLY: 'Định kỳ tháng',
  BY_SKU: 'Đột xuất SKU',
  CYCLE: 'Luân phiên theo Khu',
};

export const DEFAULT_STOCKTAKE_FILTERS = {
  search: '',
  warehouseId: '',
  status: '',
  countType: '',
  fromDate: '',
  toDate: '',
  page: 1,
  limit: 10,
};

export const formatSyncTimestamp = (date = new Date()) => {
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const ampm = date.getHours() >= 12 ? 'CH' : 'SA';
  return `${hours}:${minutes} ${ampm}`;
};

export const toggleCurrentMonthFilter = (prev) => {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
  return {
    ...prev,
    fromDate: prev.fromDate ? '' : from,
    toDate: prev.toDate ? '' : to,
    page: 1,
  };
};

export const buildStocktakeCommonColumns = ({
  defaultWarehouseCode = 'KHO',
  defaultAuthorName = 'Quản trị viên',
  dateLocaleOptions,
} = {}) => [
  {
    title: 'KHO KIỂM KÊ',
    key: 'warehouse',
    render: (_, row) => (
      <div className="erp-warehouse-cell">
        <span className="wh-name">{row.warehouse?.name || 'Kho NPP mặc định'}</span>
        <span className="wh-code">{row.warehouse?.code || defaultWarehouseCode}</span>
      </div>
    ),
  },
  {
    title: 'HÌNH THỨC',
    key: 'countType',
    render: (_, row) => (
      <StatusBadge
        variant="neutral"
        dot={false}
        label={COUNT_TYPE_LABELS[row.countType] || 'Đột xuất SKU'}
      />
    ),
  },
  {
    title: 'NGÀY TẠO',
    key: 'createdAt',
    render: (_, row) => {
      const dateObj = new Date(row.createdAt);
      return (
        <div className="erp-date-cell">
          <span className="date-part">
            {dateLocaleOptions
              ? dateObj.toLocaleDateString('vi-VN', dateLocaleOptions)
              : dateObj.toLocaleDateString('vi-VN')}
          </span>
          <span className="time-part">
            {dateObj.toLocaleTimeString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            })}
          </span>
        </div>
      );
    },
  },
  {
    title: 'NGƯỜI LẬP',
    key: 'createdBy',
    render: (_, row) => (
      <span className="erp-author-text">{row.createdBy?.fullName || defaultAuthorName}</span>
    ),
  },
  {
    title: 'SỐ LƯỢNG SKU',
    key: 'skuCount',
    align: 'center',
    render: (_, row) => (
      <span className="erp-sku-number">{row.summary?.totalSkus || row._count?.items || 0}</span>
    ),
  },
  {
    title: 'KẾT QUẢ ĐỐI SOÁT',
    key: 'auditResult',
    render: (_, row) => {
      const summary = row.summary || {};
      if (
        row.status === 'DRAFT' &&
        !summary.hasVariance &&
        (!summary.totalSkus || summary.uncountedCount > 0)
      ) {
        return <StatusBadge variant="secondary" dot={false} label="Chưa kiểm đếm" />;
      }
      if (summary.hasVariance) {
        return (
          <StatusBadge
            variant="danger"
            dot
            label={`Lệch: +${summary.surplusCount || 0} / -${summary.deficitCount || 0}`}
          />
        );
      }
      return <StatusBadge variant="success" dot label="Đã khớp 100%" />;
    },
  },
];
