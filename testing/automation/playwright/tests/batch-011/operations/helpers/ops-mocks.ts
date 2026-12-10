import type { Page } from '@playwright/test';

export const MOCK_SALES_REPS = [
  { id: '10', fullName: 'Nguyễn Văn Sale 1', username: 'NVBH001', roleCode: 'SALES' },
  { id: '11', fullName: 'Trần Thị Sale 2', username: 'NVBH002', roleCode: 'SALES' },
];

export const MOCK_RETAILERS = [
  { id: '101', code: 'CH-001', name: 'Tạp hóa Minh Anh', address: '12 Nguyễn Huệ, Q1', phone: '0901111222' },
  { id: '102', code: 'CH-002', name: 'Siêu thị Mini Lan Chi', address: '45 Lê Lợi, Q1', phone: '0903333444' },
  { id: '103', code: 'CH-003', name: 'Cửa hàng Bình An', address: '88 Võ Văn Tần, Q3', phone: '0905555666' },
];

export function buildMockRoutes() {
  return [
    {
      id: '301',
      code: 'RT-001',
      name: 'Tuyến Quận 1 - Thứ 2',
      salesRep: MOCK_SALES_REPS[0],
      status: true,
      stops: [
        { id: '1', weekday: 1, visitOrder: 1, retailer: MOCK_RETAILERS[0] },
        { id: '2', weekday: 1, visitOrder: 2, retailer: MOCK_RETAILERS[1] },
      ],
    },
    {
      id: '302',
      code: 'RT-002',
      name: 'Tuyến Quận 3 - Thứ 4',
      salesRep: MOCK_SALES_REPS[1],
      status: true,
      stops: [
        { id: '3', weekday: 3, visitOrder: 1, retailer: MOCK_RETAILERS[2] },
      ],
    },
  ];
}

export function buildMockWeekly(salesRepId?: string) {
  const routes = buildMockRoutes().filter((r) => !salesRepId || r.salesRep.id === String(salesRepId));
  const weekly: Record<number, any[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
  for (const r of routes) {
    const byWd = new Map<number, any[]>();
    for (const s of r.stops) {
      if (!byWd.has(s.weekday)) byWd.set(s.weekday, []);
      byWd.get(s.weekday)!.push(s);
    }
    for (const [wd, stops] of byWd.entries()) {
      weekly[wd].push({
        routeId: r.id,
        routeCode: r.code,
        routeName: r.name,
        salesRep: r.salesRep,
        stops,
      });
    }
  }
  return weekly;
}

export function buildMockGanttData(month = '2026-12', type = 'ALL') {
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, '0');
  const allTasks = [
    {
      id: 'po-501',
      type: 'PO_INBOUND',
      typeLabel: 'Nhập hàng NCC (PO)',
      code: 'PO-2026-501',
      title: 'Nhập hàng Unilever Việt Nam',
      subtitle: 'Kho Chính NPP 1 · 120 thùng',
      assignee: 'Kho Chính NPP 1',
      startDate: `${y}-${mm}-03`,
      endDate: `${y}-${mm}-06`,
      status: 'APPROVED',
      statusLabel: 'Đã duyệt',
      progress: 60,
      color: '#059669',
      linkPath: '/purchase/purchase-orders/501',
      meta: { notes: 'Giao cổng B trước 10h' },
    },
    {
      id: 'trip-601',
      type: 'DELIVERY_OUTBOUND',
      typeLabel: 'Chuyến xe giao (D+1)',
      code: 'TRIP-2026-601',
      title: 'Chuyến giao Q1 - Tài xế Hùng',
      subtitle: '2 đơn hàng · 51C-888.99',
      assignee: 'Nguyễn Văn Hùng',
      startDate: `${y}-${mm}-08`,
      endDate: `${y}-${mm}-09`,
      status: 'IN_TRANSIT',
      statusLabel: 'Đang giao',
      progress: 50,
      color: '#0066da',
      linkPath: '/logistics/delivery-trips/601',
      meta: { orderCodes: ['SO-2026-901', 'SO-2026-902'] },
    },
    {
      id: 'so-grp-1',
      type: 'SALES_UNASSIGNED',
      typeLabel: 'Đơn chờ xếp chuyến',
      code: 'SO-WAIT-10',
      title: 'Nhóm 2 đơn chờ xếp chuyến (10/' + mm + ')',
      subtitle: 'Kho Chính NPP 1',
      assignee: 'Bộ phận Điều phối',
      startDate: `${y}-${mm}-10`,
      endDate: `${y}-${mm}-10`,
      status: 'PENDING',
      statusLabel: 'Chờ xếp chuyến',
      progress: 0,
      color: '#d97706',
      linkPath: '/sales/sales-orders',
      meta: {
        orders: [
          { id: '905', orderCode: 'SO-2026-905', retailerName: 'Tạp hóa Minh Anh', totalQty: 12, status: 'CONFIRMED' },
          { id: '906', orderCode: 'SO-2026-906', retailerName: 'Siêu thị Mini Lan Chi', totalQty: 20, status: 'CONFIRMED' },
        ],
      },
    },
    {
      id: 'count-auto-1',
      type: 'INVENTORY_COUNT',
      typeLabel: 'Kiểm kê đầu tháng',
      code: 'KK-AUTO-01',
      title: 'Kiểm kê định kỳ Kho Chính NPP 1',
      subtitle: 'Tự động gợi ý đầu tháng',
      assignee: 'Kho Chính NPP 1',
      startDate: `${y}-${mm}-01`,
      endDate: `${y}-${mm}-02`,
      status: 'PLANNED',
      statusLabel: 'Chưa khởi tạo',
      progress: 0,
      color: '#7c3aed',
      isAutoMonthly: true,
      linkPath: '/inventory/counts',
      meta: { warehouseId: '1', notes: 'Kiểm kê tồn đầu tháng theo kế hoạch' },
    },
  ];

  const tasks = type && type !== 'ALL' ? allTasks.filter((t) => t.type === type) : allTasks;
  return {
    month,
    monthLabel: `Tháng ${mm}/${y}`,
    daysInMonth,
    monthStartDate: `${y}-${mm}-01`,
    monthEndDate: `${y}-${mm}-${String(daysInMonth).padStart(2, '0')}`,
    todayStr: `${y}-${mm}-10`,
    summary: {
      total: allTasks.length,
      poCount: 1,
      tripCount: 1,
      unassignedSoCount: 1,
      countTaskCount: 1,
    },
    tasks,
  };
}

export async function installOperationsMocks(
  page: Page,
  options?: {
    forceCalendar500?: boolean;
    forceGantt500?: boolean;
    postDelayMs?: number;
    onPostRoute?: (body: any, url: string) => void;
    onPutRoute?: (body: any, url: string) => void;
    onDeleteRoute?: (url: string) => void;
    onCreateCount?: (body: any, url: string) => void;
    onWeeklyQuery?: (url: string) => void;
    onGanttQuery?: (url: string) => void;
  },
) {
  await page.route('**/api/master/sales-reps**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SALES_REPS) });
  });

  await page.route('**/api/master/retailers**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_RETAILERS) });
  });

  await page.route('**/api/sales-routes/weekly**', async (route) => {
    const url = route.request().url();
    options?.onWeeklyQuery?.(url);
    if (options?.forceCalendar500) {
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Lỗi máy chủ lịch phân luồng' }) });
      return;
    }
    const parsed = new URL(url);
    const repId = parsed.searchParams.get('salesRepId') || undefined;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(buildMockWeekly(repId)),
    });
  });

  await page.route(/\/api\/sales-routes(\?.*)?$/, async (route) => {
    const method = route.request().method();
    const url = route.request().url();
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(buildMockRoutes()),
      });
      return;
    }
    if (method === 'POST') {
      const body = route.request().postDataJSON?.() ?? {};
      options?.onPostRoute?.(body, url);
      if (options?.postDelayMs) await new Promise((r) => setTimeout(r, options.postDelayMs));
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ id: '399', code: 'RT-399', ...body }),
      });
      return;
    }
    await route.continue();
  });

  await page.route(/\/api\/sales-routes\/[^/?]+(\?.*)?$/, async (route) => {
    const url = route.request().url();
    if (url.includes('/sales-routes/weekly')) {
      await route.fallback();
      return;
    }
    const method = route.request().method();
    if (method === 'PUT') {
      const body = route.request().postDataJSON?.() ?? {};
      options?.onPutRoute?.(body, url);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: '301', ...body }),
      });
      return;
    }
    if (method === 'DELETE') {
      options?.onDeleteRoute?.(url);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true }),
      });
      return;
    }
    await route.continue();
  });

  await page.route('**/api/reports/operations-gantt**', async (route) => {
    const url = route.request().url();
    options?.onGanttQuery?.(url);
    if (options?.forceGantt500) {
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Lỗi máy chủ Gantt' }) });
      return;
    }
    const parsed = new URL(url);
    const month = parsed.searchParams.get('month') || '2026-12';
    const type = parsed.searchParams.get('type') || 'ALL';
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(buildMockGanttData(month, type)),
    });
  });

  await page.route('**/api/inventory/counts**', async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON?.() ?? {};
      options?.onCreateCount?.(body, route.request().url());
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ id: '8801', countCode: 'KK-2026-8801', status: 'DRAFT' }),
      });
      return;
    }
    await route.continue();
  });
}

