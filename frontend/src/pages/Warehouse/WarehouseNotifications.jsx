import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCheck, Circle } from 'lucide-react';
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../../services/api';
import { useNotification } from '../../components/Common/NotificationContext';
import { Button } from '../../components/ui/button';
import { PageHeader, FilterToolbar, StatusBadge, DataTable } from '../../components/shared';
import '../Inventory/InventoryCount/InventoryCountList.css';

const ROLE_NOTIFICATION_META = {
  WAREHOUSE_KEEPER: {
    breadcrumb: 'DMS-NPP TradeLedger / Thủ kho / Thông báo',
    description:
      'Theo dõi thông báo phiếu kiểm kê được giao, phản hồi duyệt/từ chối và yêu cầu xuất kho.',
  },
  ADMIN: {
    breadcrumb: 'DMS-NPP TradeLedger / Quản trị hệ thống / Thông báo',
    description:
      'Theo dõi thông báo phê duyệt đơn mua (PO), kiểm kê kho, điều chỉnh/điều chuyển kho, thu hồi KM và đăng ký khách hàng.',
  },
  ACCOUNTANT: {
    breadcrumb: 'DMS-NPP TradeLedger / Kế toán NPP / Thông báo',
    description:
      'Theo dõi thông báo đơn mua hàng (PO), phiếu kiểm kê, đối soát công nợ và hồ sơ thu hồi khuyến mãi.',
  },
  SALES: {
    breadcrumb: 'DMS-NPP TradeLedger / Kinh doanh (NVBH) / Thông báo',
    description:
      'Theo dõi thông báo đơn bán hàng (SO), tình trạng giao nhận và các cập nhật chương trình khuyến mãi.',
  },
  DRIVER: {
    breadcrumb: 'DMS-NPP TradeLedger / Giao nhận (NVGH) / Thông báo',
    description:
      'Theo dõi thông báo chuyến xe được phân công, cập nhật lộ trình giao hàng và đối soát COD.',
  },
};

const DEFAULT_NOTIFICATION_META = {
  breadcrumb: 'DMS-NPP TradeLedger / Thông báo',
  description: 'Theo dõi toàn bộ thông báo nghiệp vụ và cập nhật trạng thái xử lý của tài khoản.',
};

const WarehouseNotifications = ({ user }) => {
  const navigate = useNavigate();
  const { notify } = useNotification();

  const currentUser = user || (() => {
    try {
      const saved = localStorage.getItem('current_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  })();
  const roleCode = String(currentUser?.roleCode || '').toUpperCase();
  const pageMeta = ROLE_NOTIFICATION_META[roleCode] || DEFAULT_NOTIFICATION_META;

  const [notifications, setNotifications] = useState([]);
  const [totalAllCount, setTotalAllCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [syncTime, setSyncTime] = useState('');

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getNotifications({
        unread: activeTab === 'unread' ? 'true' : undefined,
        limit: 50,
      });
      const list = res?.data || [];
      const nextUnread = res?.unreadCount ?? 0;
      setNotifications(list);
      setUnreadCount(nextUnread);
      if (activeTab === 'all') {
        setTotalAllCount(res?.total ?? list.length);
      } else if (typeof res?.totalAll === 'number') {
        setTotalAllCount(res.totalAll);
      } else {
        setTotalAllCount((prev) => Math.max(prev, res?.total ?? list.length, nextUnread));
      }
      const now = new Date();
      setSyncTime(
        `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')} ${now.getHours() >= 12 ? 'CH' : 'SA'}`,
      );
    } catch (err) {
      notify.error(err.message || 'Không thể tải thông báo');
    } finally {
      setLoading(false);
    }
  }, [activeTab, notify]);

  useEffect(() => {
    Promise.resolve().then(() => fetchNotifications());
  }, [fetchNotifications]);

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      window.dispatchEvent(new CustomEvent('dms:notifications-updated'));
      notify.success('Đã đánh dấu tất cả thông báo là đã đọc');
    } catch (err) {
      notify.error(err.message || 'Lỗi khi cập nhật thông báo');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleClickItem = async (item) => {
    try {
      if (!item.isRead) {
        await markNotificationRead(item.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
        window.dispatchEvent(new CustomEvent('dms:notifications-updated'));
      }
    } catch {
      // ignore
    }
    if (item.navigateTo) {
      navigate(item.navigateTo);
    }
  };

  const filtered = notifications.filter((n) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (n.title && n.title.toLowerCase().includes(q)) ||
      (n.body && n.body.toLowerCase().includes(q))
    );
  });

  const columns = [
    {
      title: 'TRẠNG THÁI',
      key: 'isRead',
      render: (_, row) =>
        row.isRead ? (
          <StatusBadge variant="neutral" dot={false} label="Đã đọc" />
        ) : (
          <StatusBadge variant="primary" dot label="Chưa đọc" />
        ),
    },
    {
      title: 'TIÊU ĐỀ',
      key: 'title',
      render: (_, row) => (
        <span
          className="erp-count-code"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          onClick={() => handleClickItem(row)}
        >
          {!row.isRead && <Circle size={8} fill="#2563eb" color="#2563eb" />}
          {row.title}
        </span>
      ),
    },
    {
      title: 'NỘI DUNG',
      key: 'body',
      render: (_, row) => <span className="erp-author-text">{row.body}</span>,
    },
    {
      title: 'THỜI GIAN',
      key: 'createdAt',
      render: (_, row) => new Date(row.createdAt).toLocaleString('vi-VN'),
    },
    {
      title: 'THAO TÁC',
      key: 'actions',
      align: 'right',
      render: (_, row) =>
        row.navigateTo ? (
          <button
            type="button"
            className="erp-action-link"
            onClick={() => handleClickItem(row)}
          >
            Mở liên kết
          </button>
        ) : !row.isRead ? (
          <button
            type="button"
            className="erp-action-link"
            onClick={() => handleClickItem(row)}
          >
            Đánh dấu đã đọc
          </button>
        ) : (
          <span className="erp-author-text">—</span>
        ),
    },
  ];

  return (
    <div className="inventory-count-erp-page">
      <PageHeader
        breadcrumb={pageMeta.breadcrumb}
        title="Trung Tâm Thông Báo"
        badge="Realtime"
        description={pageMeta.description}
        actions={
          <Button
            variant="outline"
            onClick={handleMarkAllRead}
            disabled={markingAll || unreadCount === 0}
            className="btn-erp-header-action"
          >
            <CheckCheck size={16} />
            <span>{markingAll ? 'Đang cập nhật...' : 'Đánh dấu tất cả đã đọc'}</span>
          </Button>
        }
      />

      <FilterToolbar
        tabs={[
          { id: 'all', label: 'Tất cả thông báo', count: totalAllCount },
          { id: 'unread', label: 'Chưa đọc', count: unreadCount, variant: 'primary' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        syncTime={syncTime}
        onRefresh={fetchNotifications}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Tìm theo tiêu đề hoặc nội dung thông báo..."
        onReset={() => {
          setActiveTab('all');
          setSearch('');
        }}
      />

      <DataTable
        columns={columns}
        data={filtered}
        loading={loading}
        emptyText="Không có thông báo nào"
      />
    </div>
  );
};

export default WarehouseNotifications;
