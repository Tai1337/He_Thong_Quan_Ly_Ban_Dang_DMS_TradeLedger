import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import {
  XSS_PAYLOAD,
  saveEvidenceScreenshot,
  uiLogin,
} from '../helpers/wms-env';
import {
  MOCK_ADJUSTMENTS_LIST,
  MOCK_EXPIRY_MULTI_TIER,
  MOCK_WAREHOUSES_TWO,
} from '../helpers/wms-mocks';

test.describe('BATCH-004 E2E — Phiếu Điều Chỉnh Kho & Tách Trạng Thái Lô (/inventory/adjustments)', () => {
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    await uiLogin(page, 'accountant');
    await page.goto('/inventory/adjustments', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.adj-page h2')).toBeVisible({ timeout: 25_000 });
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    const closeBtn = page.locator('.adj-modal .adj-modal-head button');
    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click().catch(() => {});
    }
  });

  test('TC-WMS-E2E-057: Trạng thái mặc định & kiểm tra nhất quán mô tả subtitle với quy tắc Admin duyệt', async () => {
    await expect(page.locator('.adj-page h2')).toContainText('Phiếu Điều Chỉnh Kho');
    await expect(page.locator('.adj-filter-bar select')).toHaveCount(2);
    // Code/UI discrepancy check: backend requires ADMIN approval for STATUS_CHANGE too, subtitle must NOT claim "(hoàn tất ngay)"
    await expect(
      page.locator('.adj-page .dms-page-subtitle'),
      'Subtitle đang ghi sai "(hoàn tất ngay)" cho tách lô trong khi thực tế cả 3 loại đều chờ Admin duyệt!',
    ).not.toContainText('hoàn tất ngay');
  });

  test('TC-WMS-E2E-058: Lọc theo Loại phiếu và Trạng thái gọi đúng query API', async () => {
    const selects = page.locator('.adj-filter-bar select');
    const [r1] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/adjustments') && r.url().includes('adjustmentType=EXPORT')),
      selects.nth(0).selectOption('EXPORT'),
    ]);
    expect(r1.status()).toBe(200);

    const [r2] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/adjustments') && r.url().includes('status=WAITING_APPROVAL')),
      selects.nth(1).selectOption('WAITING_APPROVAL'),
    ]);
    expect(r2.status()).toBe(200);

    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/adjustments')),
      selects.nth(0).selectOption('ALL'),
    ]);
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/adjustments')),
      selects.nth(1).selectOption('ALL'),
    ]);
  });

  test('TC-WMS-E2E-059: Hiển thị đủ 3 loại phiếu (mock) + lý do từ chối & ẩn cột Phê duyệt với ACCOUNTANT', async () => {
    await page.route(/\/api\/inventory\/adjustments(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_ADJUSTMENTS_LIST) }),
    );
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/adjustments')),
      page.getByRole('button', { name: 'Làm mới' }).click(),
    ]);
    await expect(page.locator('table.dms-ledger-table tbody tr')).toHaveCount(3, { timeout: 10_000 });
    await expect(page.locator('table.dms-ledger-table')).toContainText('GOOD → DEFECTIVE');
    await expect(page.locator('.adj-reject-note')).toContainText('Thiếu biên bản kiểm kê');
    await expect(page.locator('table.dms-ledger-table thead')).not.toContainText('Phê duyệt');
    await saveEvidenceScreenshot(page, 'b4-e2e-adjustments-table.png');
  });

  test('TC-WMS-E2E-060: Đổi Loại phiếu trong Modal ẩn/hiện đúng trường Trạng thái đích', async () => {
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chỉnh' }).click();
    const modal = page.locator('.adj-modal');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('Trạng thái đích *');

    const typeSelect = modal.locator('select').nth(1);
    await typeSelect.selectOption('EXPORT');
    await expect(modal).not.toContainText('Trạng thái đích *');

    await typeSelect.selectOption('IMPORT');
    await expect(modal).not.toContainText('Trạng thái đích *');

    await typeSelect.selectOption('STATUS_CHANGE');
    await expect(modal).toContainText('Trạng thái đích *');
  });

  test('TC-WMS-E2E-061: SearchableSelect chọn Lô — lọc từ khóa, ArrowDown+Enter & nút xóa X', async () => {
    await page.route('**/api/inventory/expiry/monitor**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_EXPIRY_MULTI_TIER) }),
    );
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chỉnh' }).click();
    const ssInput = page.locator('.adj-modal .ss-input');
    await ssInput.click();
    await ssInput.fill('SKU-SAFE-004');
    await expect(page.locator('.adj-modal .ss-item')).toHaveCount(1);
    await ssInput.press('Enter');
    await expect(ssInput).toHaveValue(/SKU-SAFE-004/);
    await page.locator('.adj-modal .ss-clear-btn').click();
    await expect(ssInput).toHaveValue('');
  });

  test('TC-WMS-E2E-062: Xem trước quy đổi ĐVT động (qtyBig * conversionRate + qtySmall)', async () => {
    await page.route('**/api/inventory/expiry/monitor**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_EXPIRY_MULTI_TIER) }),
    );
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chỉnh' }).click();
    const ssInput = page.locator('.adj-modal .ss-input');
    await ssInput.click();
    await ssInput.fill('SKU-SAFE-004');
    await ssInput.press('Enter');

    const nums = page.locator('.adj-modal input[type="number"]');
    await nums.nth(0).fill('2');
    await nums.nth(1).fill('5');
    // conversionRate of SKU-SAFE-004 is 24 -> 2*24 + 5 = 53
    await expect(page.locator('.adj-uom-preview')).toContainText('53');
    await expect(page.locator('.adj-uom-preview')).toContainText('Khả dụng hiện tại: 120');
  });

  test('TC-WMS-E2E-063: Decision Table #1 — Chưa chọn Lô hàng báo toast lỗi', async () => {
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chỉnh' }).click();
    const clearBtn = page.locator('.adj-modal .ss-clear-btn');
    if (await clearBtn.isVisible().catch(() => false)) await clearBtn.click();
    await page.locator('.adj-modal input[type="text"]').last().fill('Lý do test');
    await page.locator('.adj-modal button[type="submit"]').click();
    await expect(page.getByText('Vui lòng chọn Kho và Lô hàng cần điều chỉnh')).toBeVisible({ timeout: 5_000 });
  });

  test('TC-WMS-E2E-064: Decision Table #2 — Đã chọn Lô nhưng SL=0 báo toast lỗi', async () => {
    await page.route('**/api/inventory/expiry/monitor**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_EXPIRY_MULTI_TIER) }),
    );
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chỉnh' }).click();
    const ssInput = page.locator('.adj-modal .ss-input');
    await ssInput.click();
    await ssInput.fill('SKU-SAFE-004');
    await ssInput.press('Enter');
    const nums = page.locator('.adj-modal input[type="number"]');
    await nums.nth(0).fill('0');
    await nums.nth(1).fill('0');
    await page.locator('.adj-modal input[type="text"]').last().fill('Lý do test');
    await page.locator('.adj-modal button[type="submit"]').click();
    await expect(page.getByText('Vui lòng nhập số lượng (Chẵn hoặc Lẻ) lớn hơn 0')).toBeVisible({ timeout: 5_000 });
  });

  test('TC-WMS-E2E-065: Decision Table #3 — Nhập số âm (-2) bị chặn không gửi POST', async () => {
    let posted = false;
    await page.route('**/api/inventory/expiry/monitor**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_EXPIRY_MULTI_TIER) }),
    );
    await page.route('**/api/inventory/adjustments', (route) => {
      if (route.request().method() === 'POST') {
        posted = true;
        return route.fulfill({ status: 201, contentType: 'application/json', body: '{}' });
      }
      return route.continue();
    });

    await page.getByRole('button', { name: 'Lập Phiếu Điều Chỉnh' }).click();
    const ssInput = page.locator('.adj-modal .ss-input');
    await ssInput.click();
    await ssInput.fill('SKU-SAFE-004');
    await ssInput.press('Enter');
    await page.locator('.adj-modal input[type="number"]').nth(0).fill('-2');
    await page.locator('.adj-modal input[type="text"]').last().fill('Test âm');
    await page.locator('.adj-modal button[type="submit"]').click();
    await page.waitForTimeout(300);
    expect(posted).toBe(false);
  });

  test('TC-WMS-E2E-066: Decision Table #4 — Lý do toàn khoảng trắng báo toast lỗi', async () => {
    await page.route('**/api/inventory/expiry/monitor**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_EXPIRY_MULTI_TIER) }),
    );
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chỉnh' }).click();
    const ssInput = page.locator('.adj-modal .ss-input');
    await ssInput.click();
    await ssInput.fill('SKU-SAFE-004');
    await ssInput.press('Enter');
    await page.locator('.adj-modal input[type="number"]').nth(0).fill('1');
    await page.locator('.adj-modal input[type="text"]').last().fill('     ');
    await page.locator('.adj-modal button[type="submit"]').click();
    await expect(page.getByText('Vui lòng nhập lý do điều chỉnh')).toBeVisible({ timeout: 5_000 });
  });

  test('TC-WMS-E2E-067: Decision Table #5 — Submit hợp lệ STATUS_CHANGE (mock POST) + Double-Click Guard', async () => {
    let postCount = 0;
    let payload: Record<string, unknown> | null = null;
    await page.route('**/api/inventory/expiry/monitor**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_EXPIRY_MULTI_TIER) }),
    );
    await page.route('**/api/inventory/adjustments', async (route) => {
      if (route.request().method() === 'POST') {
        postCount++;
        payload = route.request().postDataJSON();
        await new Promise((r) => setTimeout(r, 500));
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: '900', adjustmentCode: 'ADJ-MOCK-01', message: 'Đã gửi phiếu ADJ-MOCK-01 chờ Admin duyệt' }),
        });
      }
      return route.continue();
    });

    await page.getByRole('button', { name: 'Lập Phiếu Điều Chỉnh' }).click();
    const ssInput = page.locator('.adj-modal .ss-input');
    await ssInput.click();
    await ssInput.fill('SKU-SAFE-004');
    await ssInput.press('Enter');
    await page.locator('.adj-modal input[type="number"]').nth(0).fill('1');
    await page.locator('.adj-modal input[type="number"]').nth(1).fill('2');
    await page.locator('.adj-modal input[type="text"]').last().fill('Rách thùng khi bốc');

    const submitBtn = page.locator('.adj-modal button[type="submit"]');
    await submitBtn.click();
    await expect(submitBtn).toBeDisabled();
    await expect(submitBtn).toContainText('Đang gửi duyệt...');
    await submitBtn.click({ force: true }).catch(() => {});
    await expect(page.getByText('Đã gửi phiếu ADJ-MOCK-01 chờ Admin duyệt')).toBeVisible({ timeout: 8_000 });
    expect(postCount).toBe(1);
    expect(payload).toMatchObject({ adjustmentType: 'STATUS_CHANGE', reason: 'Rách thùng khi bốc' });
  });

  test('TC-WMS-E2E-068: Decision Table #6 — Backend trả 400 vượt tồn khả dụng giữ mở modal & toast lỗi', async () => {
    await page.route('**/api/inventory/expiry/monitor**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_EXPIRY_MULTI_TIER) }),
    );
    await page.route('**/api/inventory/adjustments', (route) => {
      if (route.request().method() === 'POST') {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Lô chỉ còn 120 khả dụng. Không thể xử lý 999.' }),
        });
      }
      return route.continue();
    });

    await page.getByRole('button', { name: 'Lập Phiếu Điều Chỉnh' }).click();
    const ssInput = page.locator('.adj-modal .ss-input');
    await ssInput.click();
    await ssInput.fill('SKU-SAFE-004');
    await ssInput.press('Enter');
    await page.locator('.adj-modal input[type="number"]').nth(0).fill('50');
    await page.locator('.adj-modal input[type="text"]').last().fill('Vượt tồn');
    await page.locator('.adj-modal button[type="submit"]').click();

    await expect(page.getByText(/chỉ còn 120 khả dụng/)).toBeVisible({ timeout: 6_000 });
    await expect(page.locator('.adj-modal')).toBeVisible();
  });

  test('TC-WMS-E2E-069: Chống XSS trong Lý do điều chỉnh khi hiển thị bảng', async () => {
    let dialogFired = false;
    const onDialog = () => {
      dialogFired = true;
    };
    page.on('dialog', onDialog);
    try {
      const xssList = structuredClone(MOCK_ADJUSTMENTS_LIST);
      xssList.data[0].reason = XSS_PAYLOAD;
      await page.route('**/api/inventory/adjustments**', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(xssList) }),
      );
      await page.getByRole('button', { name: 'Làm mới' }).click();
      await expect(page.locator('table.dms-ledger-table')).toContainText(XSS_PAYLOAD);
      expect(dialogFired).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-WMS-E2E-070: ADMIN phê duyệt phiếu — Confirm Dialog nhánh Hủy vs Phê duyệt (mock POST)', async ({ browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await uiLogin(adminPage, 'admin');
      let approveCalls = 0;
      await adminPage.route('**/api/inventory/adjustments**', (route) => {
        if (route.request().method() === 'GET') {
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_ADJUSTMENTS_LIST) });
        }
        return route.continue();
      });
      await adminPage.route('**/api/inventory/adjustments/*/approve', (route) => {
        approveCalls++;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Đã phê duyệt phiếu điều chỉnh ADJ-STS-20261209-1001' }),
        });
      });

      await adminPage.goto('/inventory/adjustments', { waitUntil: 'domcontentloaded' });
      await expect(adminPage.locator('.adj-btn-ok').first()).toBeVisible({ timeout: 15_000 });

      // Cancel
      await adminPage.locator('.adj-btn-ok').first().click();
      await adminPage.getByRole('button', { name: 'Hủy', exact: true }).click();
      expect(approveCalls).toBe(0);

      // Confirm
      await adminPage.locator('.adj-btn-ok').first().click();
      await adminPage.getByRole('button', { name: 'Phê duyệt' }).click();
      await expect(adminPage.getByText('Đã phê duyệt phiếu điều chỉnh ADJ-STS-20261209-1001')).toBeVisible({ timeout: 6_000 });
      expect(approveCalls).toBe(1);
    } finally {
      await adminCtx.close();
    }
  });

  test('TC-WMS-E2E-071: ADMIN từ chối phiếu — prompt nhánh Cancel/trống (0 API) vs lý do hợp lệ (mock POST)', async ({ browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await uiLogin(adminPage, 'admin');
      let rejectCalls = 0;
      let rejectReason = '';
      await adminPage.route('**/api/inventory/adjustments**', (route) => {
        if (route.request().method() === 'GET') {
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_ADJUSTMENTS_LIST) });
        }
        return route.continue();
      });
      await adminPage.route('**/api/inventory/adjustments/*/reject', (route) => {
        rejectCalls++;
        rejectReason = route.request().postDataJSON()?.reason || '';
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Đã từ chối phiếu' }),
        });
      });

      await adminPage.goto('/inventory/adjustments', { waitUntil: 'domcontentloaded' });
      await expect(adminPage.locator('.adj-btn-no').first()).toBeVisible({ timeout: 15_000 });

      // Dismiss prompt
      adminPage.once('dialog', (d) => d.dismiss());
      await adminPage.locator('.adj-btn-no').first().click();
      await adminPage.waitForTimeout(250);
      expect(rejectCalls).toBe(0);

      // Accept with valid reason
      adminPage.once('dialog', (d) => d.accept('Thiếu chứng từ kiểm kê'));
      await adminPage.locator('.adj-btn-no').first().click();
      await expect(adminPage.getByText('Đã từ chối phiếu')).toBeVisible({ timeout: 6_000 });
      expect(rejectCalls).toBe(1);
      expect(rejectReason).toBe('Thiếu chứng từ kiểm kê');
    } finally {
      await adminCtx.close();
    }
  });

  test('TC-WMS-E2E-072: Đóng Modal Lập Phiếu Điều Chỉnh bằng phím Esc', async () => {
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chỉnh' }).click();
    await expect(page.locator('.adj-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(
      page.locator('.adj-modal'),
      'Nhấn phím Esc phải đóng được Modal Lập Phiếu Điều Chỉnh',
    ).toBeHidden({ timeout: 2_500 });
  });

  test('TC-WMS-E2E-073: Stale Modal State — Nhập dở lý do & SL -> Hủy -> mở lại phải trống sạch', async () => {
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chỉnh' }).click();
    await page.locator('.adj-modal input[type="number"]').nth(0).fill('4');
    await page.locator('.adj-modal input[type="text"]').last().fill('Dữ liệu nháp chưa lưu');
    await page.locator('.adj-modal-foot button', { hasText: 'Hủy' }).click();

    await page.getByRole('button', { name: 'Lập Phiếu Điều Chỉnh' }).click();
    await expect(
      page.locator('.adj-modal input[type="text"]').last(),
      'Mở lại Modal sau khi Hủy không được giữ lại lý do nháp cũ',
    ).toHaveValue('');
  });

  test('TC-WMS-E2E-074: F5 reload & xử lý HTTP 500 khi tải danh sách điều chỉnh', async () => {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.adj-page h2')).toBeVisible({ timeout: 15_000 });

    await page.route(/\/api\/inventory\/adjustments(\?|$)/, (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Adjustments 500 (QA Mock)' }),
      }),
    );
    await page.getByRole('button', { name: 'Làm mới' }).click();
    await expect(page.getByText('Adjustments 500 (QA Mock)').first()).toBeVisible({ timeout: 6_000 });
  });

  test('TC-WMS-E2E-138: Đổi Kho hàng trong Modal tự động reset lotId cũ & tải lại lô của kho mới', async () => {
    const expiryUrls: string[] = [];
    await page.route(/\/api\/inventory\/warehouses(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_WAREHOUSES_TWO) }),
    );
    await page.route(/\/api\/inventory\/adjustments(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_ADJUSTMENTS_LIST) }),
    );
    await page.route(/\/api\/inventory\/expiry\/monitor(\?|$)/, (route) => {
      expiryUrls.push(route.request().url());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_EXPIRY_MULTI_TIER) });
    });

    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/warehouses')),
      page.getByRole('button', { name: 'Làm mới' }).click(),
    ]);
    await page.getByRole('button', { name: 'Lập Phiếu Điều Chỉnh' }).click();
    await expect(page.locator('.adj-modal select').nth(0).locator('option')).toHaveCount(2, { timeout: 10_000 });
    const ssInput = page.locator('.adj-modal .ss-input');
    await ssInput.click();
    await expect(page.locator('.adj-modal .ss-item').first()).toBeVisible({ timeout: 10_000 });
    await ssInput.fill('SKU-SAFE-004');
    await ssInput.press('Enter');
    await expect(ssInput).toHaveValue(/SKU-SAFE-004/);

    await page.locator('.adj-modal select').nth(0).selectOption('102');
    await expect(ssInput).toHaveValue('');
    await page.waitForTimeout(300);
    expect(expiryUrls.some((u) => u.includes('warehouseId=102'))).toBe(true);
  });
});

