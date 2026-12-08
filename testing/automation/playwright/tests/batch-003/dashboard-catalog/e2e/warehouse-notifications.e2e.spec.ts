import { test, expect, Page } from '@playwright/test';
import { uiLogin, uiClearSession, saveEvidenceScreenshot } from '../helpers/b3-env';

const MOCK_NOTIFS_ALL = [
  {
    id: '5001',
    title: 'Phiếu kiểm kê định kỳ Q4',
    body: 'Vui lòng đếm kho chính trước 17h',
    isRead: false,
    navigateTo: '/warehouse/stocktake',
    createdAt: new Date().toISOString(),
  },
  {
    id: '5002',
    title: 'Chuyến xe CX-2026 chờ xuất',
    body: 'Soạn 20 thùng hàng nước mắm',
    isRead: false,
    navigateTo: null,
    createdAt: new Date().toISOString(),
  },
  {
    id: '5003',
    title: 'Phiếu KK-000 đã được duyệt',
    body: 'Admin đã cân tồn kho thành công',
    isRead: true,
    navigateTo: '/warehouse/stocktake',
    createdAt: new Date().toISOString(),
  },
];

test.describe('BATCH-003 E2E — Trung tâm Thông báo (/warehouse/notifications) — 14 TCs', () => {
  let page: Page;
  const pageErrors: string[] = [];

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await uiLogin(page, 'warehouse');
    await page.goto('/warehouse/notifications', { waitUntil: 'networkidle' });
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  async function installNotifListMock() {
    await page.route('**/api/notifications?*', async (route) => {
      const url = route.request().url();
      const unreadOnly = url.includes('unread=true');
      const items = unreadOnly ? MOCK_NOTIFS_ALL.filter((x) => !x.isRead) : MOCK_NOTIFS_ALL;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: items,
          total: MOCK_NOTIFS_ALL.length,
          unreadCount: MOCK_NOTIFS_ALL.filter((x) => !x.isRead).length,
          page: 1,
          limit: 50,
        }),
      });
    });
  }

  test('TC-B3-E2E-027: Default State /warehouse/notifications — tiêu đề, badge Realtime, 2 tab, ô search, bảng 5 cột', async () => {
    await expect(page.locator('h1')).toContainText('Trung Tâm Thông Báo');
    await expect(page.locator('button', { hasText: 'Đánh dấu tất cả đã đọc' })).toBeVisible();
    await expect(page.locator('.erp-filter-tab-btn')).toHaveCount(2);
    await expect(page.locator('.erp-search-input')).toHaveAttribute('placeholder', /tiêu đề hoặc nội dung/i);
    await expect(page.locator('thead th')).toHaveCount(5);
    expect(pageErrors).toEqual([]);
  });

  test('TC-B3-E2E-028: Độ chính xác bộ đếm Tab — chuyển sang "Chưa đọc" thì badge "Tất cả thông báo" phải giữ nguyên 3 (không tụt về 2)', async () => {
    await installNotifListMock();
    try {
      await page.goto('/warehouse/notifications', { waitUntil: 'networkidle' });
      const allTab = page.locator('.erp-filter-tab-btn').nth(0);
      const unreadTab = page.locator('.erp-filter-tab-btn').nth(1);

      await expect(allTab.locator('.tab-count')).toHaveText('3');
      await expect(unreadTab.locator('.tab-count')).toHaveText('2');

      await unreadTab.click();
      await page.waitForTimeout(300);
      const allTabCountAfterSwitch = (await allTab.locator('.tab-count').innerText()).trim();
      if (allTabCountAfterSwitch !== '3') {
        await saveEvidenceScreenshot(page, 'BUG-TC-B3-E2E-028-all-tab-count-dropped.png');
      }
      expect(
        allTabCountAfterSwitch,
        `Khi chuyển sang tab "Chưa đọc", badge tab "Tất cả thông báo" bị tụt sai từ 3 xuống ${allTabCountAfterSwitch}`,
      ).toBe('3');
    } finally {
      await page.unroute('**/api/notifications?*');
    }
  });

  test('TC-B3-E2E-029: Tìm kiếm theo tiêu đề & nội dung thông báo (không phân biệt hoa/thường)', async () => {
    await installNotifListMock();
    try {
      await page.goto('/warehouse/notifications', { waitUntil: 'networkidle' });
      const searchInput = page.locator('.erp-search-input');

      await searchInput.fill('nước mắm');
      await expect(page.locator('tbody tr')).toHaveCount(1);
      await expect(page.locator('tbody')).toContainText('CX-2026');

      await searchInput.fill('KIỂM KÊ');
      await expect(page.locator('tbody tr')).toHaveCount(1);
      await expect(page.locator('tbody')).toContainText('Phiếu kiểm kê định kỳ Q4');
    } finally {
      await page.unroute('**/api/notifications?*');
    }
  });

  test('TC-B3-E2E-030: Tìm kiếm với khoảng trắng đầu/cuối ("  kiểm kê  ") phải khớp kết quả sau trim', async () => {
    await installNotifListMock();
    try {
      await page.goto('/warehouse/notifications', { waitUntil: 'networkidle' });
      const searchInput = page.locator('.erp-search-input');
      await searchInput.fill('  kiểm kê  ');
      await page.waitForTimeout(200);
      const rowText = await page.locator('tbody').innerText();
      if (!rowText.includes('Phiếu kiểm kê định kỳ Q4')) {
        await saveEvidenceScreenshot(page, 'BUG-TC-B3-E2E-030-search-not-trimmed.png');
      }
      expect(
        rowText,
        'Ô tìm kiếm thông báo không trim khoảng trắng đầu/cuối ("  kiểm kê  ") dẫn tới không tìm thấy kết quả',
      ).toContain('Phiếu kiểm kê định kỳ Q4');
    } finally {
      await page.unroute('**/api/notifications?*');
    }
  });

  test('TC-B3-E2E-031: Tìm kiếm XSS (<script>alert(1)</script>) & chuỗi ảo hiển thị empty state an toàn', async () => {
    await installNotifListMock();
    let dialogTriggered = false;
    const onDialog = async (d: any) => {
      dialogTriggered = true;
      await d.dismiss();
    };
    page.on('dialog', onDialog);
    try {
      await page.goto('/warehouse/notifications', { waitUntil: 'networkidle' });
      await page.locator('.erp-search-input').fill('<script>alert(1)</script>');
      await expect(page.locator('tbody')).toContainText('Không có thông báo nào');
      expect(dialogTriggered).toBe(false);
    } finally {
      page.off('dialog', onDialog);
      await page.unroute('**/api/notifications?*');
    }
  });

  test('TC-B3-E2E-032: Nút Reset bộ lọc đưa về tab "Tất cả" và xóa trống từ khóa tìm kiếm', async () => {
    await installNotifListMock();
    try {
      await page.goto('/warehouse/notifications', { waitUntil: 'networkidle' });
      await page.locator('.erp-filter-tab-btn').nth(1).click();
      await page.locator('.erp-search-input').fill('abc');
      await page.locator('.erp-filter-reset-btn').click();

      await expect(page.locator('.erp-filter-tab-btn').nth(0)).toHaveClass(/active/);
      await expect(page.locator('.erp-search-input')).toHaveValue('');
      await expect(page.locator('tbody tr')).toHaveCount(3);
    } finally {
      await page.unroute('**/api/notifications?*');
    }
  });

  test('TC-B3-E2E-033: Nút Làm mới (Refresh) gọi lại GET /api/notifications & hiển thị syncTime', async () => {
    let fetchCount = 0;
    await page.route('**/api/notifications?*', async (route) => {
      fetchCount += 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: MOCK_NOTIFS_ALL, total: 3, unreadCount: 2 }),
      });
    });
    try {
      await page.goto('/warehouse/notifications', { waitUntil: 'networkidle' });
      const before = fetchCount;
      await page.locator('.erp-refresh-btn').click();
      await expect.poll(() => fetchCount).toBeGreaterThan(before);
      await expect(page.locator('.erp-sync-time')).toContainText('Đồng bộ:');
    } finally {
      await page.unroute('**/api/notifications?*');
    }
  });

  test('TC-B3-E2E-034: Click "Mở liên kết" trên thông báo chưa đọc gửi PATCH /read (Mock) & điều hướng đúng', async () => {
    await installNotifListMock();
    let markedId = '';
    await page.route('**/api/notifications/5001/read', (route) => {
      markedId = '5001';
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: '5001', isRead: true }),
      });
    });

    try {
      await page.goto('/warehouse/notifications', { waitUntil: 'networkidle' });
      const row = page.locator('tbody tr', { hasText: 'Phiếu kiểm kê định kỳ Q4' }).first();
      await row.locator('.erp-action-link').click();
      await page.waitForURL(/\/warehouse\/stocktake/, { timeout: 15_000 });
      expect(markedId).toBe('5001');
    } finally {
      await page.unroute('**/api/notifications?*');
      await page.unroute('**/api/notifications/5001/read');
    }
  });

  test('TC-B3-E2E-035: Khi unreadCount === 0, nút "Đánh dấu tất cả đã đọc" nên bị disabled tránh gọi API thừa', async () => {
    await page.route('**/api/notifications?*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [MOCK_NOTIFS_ALL[2]], total: 1, unreadCount: 0 }),
      }),
    );
    try {
      await page.goto('/warehouse/notifications', { waitUntil: 'networkidle' });
      const markAllBtn = page.locator('button', { hasText: 'Đánh dấu tất cả đã đọc' });
      const isDisabled = await markAllBtn.isDisabled();
      if (!isDisabled) {
        await saveEvidenceScreenshot(page, 'BUG-TC-B3-E2E-035-markall-not-disabled-zero.png');
      }
      expect(isDisabled, 'Khi unreadCount = 0, nút "Đánh dấu tất cả đã đọc" vẫn bật cho phép bấm gọi API vô ích').toBe(
        true,
      );
    } finally {
      await page.unroute('**/api/notifications?*');
    }
  });

  test('TC-B3-E2E-036: Chống Double-Click nút "Đánh dấu tất cả đã đọc" (Mock PATCH /read-all delay 400ms)', async () => {
    await installNotifListMock();
    let patchCount = 0;
    await page.route('**/api/notifications/read-all', async (route) => {
      patchCount += 1;
      await new Promise((r) => setTimeout(r, 400));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ updatedCount: 2 }),
      });
    });

    try {
      await page.goto('/warehouse/notifications', { waitUntil: 'networkidle' });
      const markAllBtn = page.locator('button', { hasText: 'Đánh dấu tất cả đã đọc' });
      await markAllBtn.click();
      await markAllBtn.click();
      await page.waitForTimeout(600);
      if (patchCount > 1) {
        await saveEvidenceScreenshot(page, 'BUG-TC-B3-E2E-036-markall-double-click.png');
      }
      expect(patchCount, `Double-click "Đánh dấu tất cả đã đọc" gửi ${patchCount} request thay vì 1`).toBe(1);
    } finally {
      await page.unroute('**/api/notifications?*');
      await page.unroute('**/api/notifications/read-all');
    }
  });

  test('TC-B3-E2E-037: Click thông báo có navigateTo=null đánh dấu đã đọc sạch sẽ, không lỗi router', async () => {
    await installNotifListMock();
    let marked5002 = false;
    await page.route('**/api/notifications/5002/read', (route) => {
      marked5002 = true;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: '5002', isRead: true }),
      });
    });
    try {
      await page.goto('/warehouse/notifications', { waitUntil: 'networkidle' });
      const row = page.locator('tbody tr', { hasText: 'CX-2026' }).first();
      await row.locator('.erp-action-link').click();
      await expect.poll(() => marked5002).toBe(true);
      await expect(page).toHaveURL(/\/warehouse\/notifications/);
      await expect(row).toContainText('Đã đọc');
    } finally {
      await page.unroute('**/api/notifications?*');
      await page.unroute('**/api/notifications/5002/read');
    }
  });

  test('TC-B3-E2E-038: Error Handling HTTP 500 khi tải /warehouse/notifications không crash trắng trang', async () => {
    await page.route('**/api/notifications?*', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Simulated Notif 500' }),
      }),
    );
    try {
      await page.goto('/warehouse/notifications', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1')).toContainText('Trung Tâm Thông Báo', { timeout: 15_000 });
      await expect(page.locator('tbody')).toContainText('Không có thông báo nào', { timeout: 15_000 });
    } finally {
      await page.unroute('**/api/notifications?*');
    }
  });

  test('TC-B3-E2E-040: F5 Reload & Responsive (1440x900 & 390x844) trên /warehouse/notifications', async () => {
    await page.goto('/warehouse/notifications', { waitUntil: 'networkidle' });
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText('Trung Tâm Thông Báo');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    ).toBeLessThanOrEqual(40);
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test('TC-B3-E2E-039: RBAC /warehouse/notifications — ACCOUNTANT, SALES, DRIVER bị chặn 403 & Anonymous về /login', async ({
    browser,
  }) => {
    const anonCtx = await browser.newContext();
    const anonPage = await anonCtx.newPage();
    try {
      await anonPage.goto('/warehouse/notifications', { waitUntil: 'domcontentloaded' });
      await expect(anonPage).toHaveURL(/\/login/);
    } finally {
      await anonCtx.close();
    }

    for (const rk of ['accountant', 'sales', 'driver'] as const) {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      try {
        await uiLogin(p, rk);
        await p.goto('/warehouse/notifications', { waitUntil: 'networkidle' });
        await expect(p.getByText('403 — Không có quyền truy cập')).toBeVisible();
      } finally {
        await uiClearSession(p);
        await ctx.close();
      }
    }
  });
});

