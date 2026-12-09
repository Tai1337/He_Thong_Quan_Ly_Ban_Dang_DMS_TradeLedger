import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import {
  XSS_IMG_PAYLOAD,
  XSS_PAYLOAD,
  saveEvidenceScreenshot,
  uiLogin,
} from '../helpers/wms-env';

test.describe('BATCH-004 E2E — Quản Lý Kho Vật Lý & 4 Kho Logic (/inventory/warehouses)', () => {
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    await uiLogin(page, 'accountant');
    await page.goto('/inventory/warehouses', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wm-page h2')).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('.wm-empty', { hasText: 'Đang tải' })).toHaveCount(0, { timeout: 20_000 });
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    const closeBtn = page.locator('.wm-modal .wm-close-btn');
    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click().catch(() => {});
    }
  });

  test('TC-WMS-E2E-001: Trạng thái mặc định màn hình Quản lý Kho & 4 thẻ Kho Logic', async () => {
    await expect(page.locator('.wm-page h2')).toContainText('Quản Lý Kho Vật Lý');
    const cards = page.locator('.wm-logical-card');
    await expect(cards).toHaveCount(4);
    await expect(cards.nth(0)).toHaveClass(/active/);
    await expect(page.locator('a[href="/inventory/floor-map"]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Làm mới' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thêm Kho Mới' })).toBeVisible();
    await expect(page.locator('table.dms-ledger-table').last()).toContainText('KHO-TEST');
    await saveEvidenceScreenshot(page, 'b4-e2e-warehouses-default.png');
  });

  test('TC-WMS-E2E-002: Chuyển đổi lần lượt 4 thẻ Kho Logic (Available -> KM/POSM -> Lỗi -> Giữ chỗ)', async () => {
    const cards = page.locator('.wm-logical-card');
    const panelTitle = page.locator('.wm-page .dms-section-panel').first();

    await cards.nth(1).click();
    await expect(cards.nth(1)).toHaveClass(/active/);
    await expect(panelTitle).toContainText('Khuyến Mãi & POSM');

    await cards.nth(2).click();
    await expect(cards.nth(2)).toHaveClass(/active/);
    await expect(panelTitle).toContainText('Lỗi & Hết Hạn');

    await cards.nth(3).click();
    await expect(cards.nth(3)).toHaveClass(/active/);
    await expect(panelTitle).toContainText('Giữ Chỗ Theo Đơn Hàng');
    // If allocated has items, table shows Mã Đơn SO column & link
    const allocTable = panelTitle.locator('table.dms-ledger-table');
    if (await allocTable.isVisible().catch(() => false)) {
      await expect(allocTable.locator('thead')).toContainText('Mã Đơn SO');
      await expect(allocTable.locator('a[href^="/sales/sales-orders/"]').first()).toBeVisible();
    }

    await cards.nth(0).click();
    await expect(cards.nth(0)).toHaveClass(/active/);
  });

  test('TC-WMS-E2E-003: Nút Làm mới gọi lại đồng thời /warehouses & /logical-overview', async () => {
    const [whResp, logResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/inventory/warehouses') && r.request().method() === 'GET'),
      page.waitForResponse((r) => r.url().includes('/api/inventory/logical-overview') && r.request().method() === 'GET'),
      page.getByRole('button', { name: 'Làm mới' }).click(),
    ]);
    expect(whResp.status()).toBe(200);
    expect(logResp.status()).toBe(200);
  });

  test('TC-WMS-E2E-004: Trạng thái mặc định Modal Thêm Kho Mới (* bắt buộc, type=SALES, checkboxes, GPS map)', async () => {
    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    const modal = page.locator('.wm-modal');
    await expect(modal).toBeVisible();
    await expect(modal.locator('.wm-modal-head h3')).toContainText('Thêm Kho Mới');
    await expect(modal).toContainText('Mã kho *');
    await expect(modal).toContainText('Phân loại Kho Logic *');
    await expect(modal).toContainText('Tên kho *');

    const codeInput = modal.locator('input[placeholder*="KHO-CACH-LY"]');
    await expect(codeInput).toBeEnabled();
    await expect(codeInput).toHaveValue('');
    await expect(modal.locator('select')).toHaveValue('SALES');
    const checkboxes = modal.locator('input[type="checkbox"]');
    await expect(checkboxes).toHaveCount(2);
    await expect(checkboxes.nth(0)).toBeChecked();
    await expect(checkboxes.nth(1)).toBeChecked();
    await expect(modal.locator('.wm-map-block')).toBeVisible();
  });

  test('TC-WMS-E2E-005: Auto-uppercase khi nhập chữ thường vào ô Mã kho', async () => {
    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    const codeInput = page.locator('.wm-modal input[placeholder*="KHO-CACH-LY"]');
    await codeInput.fill('kho-qa-auto-01');
    await expect(codeInput).toHaveValue('KHO-QA-AUTO-01');
  });

  test('TC-WMS-E2E-006: Decision Table Tạo kho #1 — Bỏ trống Mã kho, nhập Tên kho', async () => {
    let posted = false;
    await page.route('**/api/inventory/warehouses', async (route) => {
      if (route.request().method() === 'POST') {
        posted = true;
        await route.fulfill({ status: 201, contentType: 'application/json', body: '{}' });
      } else {
        await route.continue();
      }
    });

    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    await page.locator('.wm-modal input[placeholder*="Kho Cách Ly"]').fill('Kho QA Test');
    await page.locator('.wm-modal button[type="submit"]').click();
    await page.waitForTimeout(300);
    expect(posted).toBe(false);
    await expect(page.locator('.wm-modal')).toBeVisible();
  });

  test('TC-WMS-E2E-007: Decision Table Tạo kho #2 — Nhập Mã kho, bỏ trống Tên kho', async () => {
    let posted = false;
    await page.route('**/api/inventory/warehouses', async (route) => {
      if (route.request().method() === 'POST') {
        posted = true;
        await route.fulfill({ status: 201, contentType: 'application/json', body: '{}' });
      } else {
        await route.continue();
      }
    });

    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    await page.locator('.wm-modal input[placeholder*="KHO-CACH-LY"]').fill('KHO-QA-02');
    await page.locator('.wm-modal button[type="submit"]').click();
    await page.waitForTimeout(300);
    expect(posted).toBe(false);
    await expect(page.locator('.wm-modal')).toBeVisible();
  });

  test('TC-WMS-E2E-008: Decision Table Tạo kho #3 — Toàn khoảng trắng vào Mã kho & Tên kho báo lỗi toast', async () => {
    let posted = false;
    await page.route('**/api/inventory/warehouses', async (route) => {
      if (route.request().method() === 'POST') {
        posted = true;
        await route.fulfill({ status: 201, contentType: 'application/json', body: '{}' });
      } else {
        await route.continue();
      }
    });

    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    await page.locator('.wm-modal input[placeholder*="KHO-CACH-LY"]').fill('   ');
    await page.locator('.wm-modal input[placeholder*="Kho Cách Ly"]').fill('   ');
    await page.locator('.wm-modal button[type="submit"]').click();
    await expect(page.getByText('Vui lòng nhập đầy đủ Mã kho và Tên kho')).toBeVisible({ timeout: 5_000 });
    expect(posted).toBe(false);
  });

  test('TC-WMS-E2E-009: Decision Table Tạo kho #4 — Submit hợp lệ (mock POST 201) đóng modal & toast thành công', async () => {
    let capturedBody: Record<string, unknown> | null = null;
    await page.route('**/api/inventory/warehouses', async (route) => {
      if (route.request().method() === 'POST') {
        capturedBody = route.request().postDataJSON();
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: '999', code: 'KHO-MOCK-01', name: 'Kho Mock QA' }),
        });
      } else {
        await route.continue();
      }
    });

    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    await page.locator('.wm-modal input[placeholder*="KHO-CACH-LY"]').fill('kho-mock-01');
    await page.locator('.wm-modal input[placeholder*="Kho Cách Ly"]').fill('Kho Mock QA');
    await page.locator('.wm-modal select').selectOption('HOLDING');
    await page.locator('.wm-modal button[type="submit"]').click();

    await expect(page.getByText('Đã khởi tạo kho mới "Kho Mock QA"')).toBeVisible({ timeout: 8_000 });
    await expect(page.locator('.wm-modal')).toBeHidden();
    expect(capturedBody).toMatchObject({
      code: 'KHO-MOCK-01',
      name: 'Kho Mock QA',
      type: 'HOLDING',
      autoInitStandardZones: true,
    });
  });

  test('TC-WMS-E2E-010: Decision Table Tạo kho #5 — Backend trả 400 trùng mã hiển thị toast lỗi & giữ mở modal', async () => {
    await page.route('**/api/inventory/warehouses', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Mã kho "KHO-TEST" đã tồn tại trong Nhà phân phối này' }),
        });
      } else {
        await route.continue();
      }
    });

    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    await page.locator('.wm-modal input[placeholder*="KHO-CACH-LY"]').fill('KHO-TEST');
    await page.locator('.wm-modal input[placeholder*="Kho Cách Ly"]').fill('Kho Trùng');
    await page.locator('.wm-modal button[type="submit"]').click();

    await expect(page.getByText('Mã kho "KHO-TEST" đã tồn tại')).toBeVisible({ timeout: 8_000 });
    await expect(page.locator('.wm-modal')).toBeVisible();
  });

  test('TC-WMS-E2E-011: Chống XSS trong tên kho khi hiển thị bảng và nhập liệu', async () => {
    let dialogFired = false;
    const onDialog = () => {
      dialogFired = true;
    };
    page.on('dialog', onDialog);
    try {
      await page.route('**/api/inventory/warehouses**', async (route) => {
        if (route.request().method() === 'GET') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: [
                {
                  id: '991',
                  code: 'KHO-XSS',
                  name: `${XSS_PAYLOAD} ${XSS_IMG_PAYLOAD}`,
                  type: 'SALES',
                  status: true,
                  zonesCount: 0,
                  palletSlotsCount: 0,
                  totalOnHand: 0,
                  totalReserved: 0,
                  totalValue: 0,
                },
              ],
            }),
          });
        } else {
          await route.continue();
        }
      });

      await page.getByRole('button', { name: 'Làm mới' }).click();
      await expect(page.locator('table.dms-ledger-table').last()).toContainText('KHO-XSS');
      await expect(page.locator('table.dms-ledger-table').last()).toContainText("<script>alert('xss-wms')</script>");
      expect(dialogFired).toBe(false);
    } finally {
      page.off('dialog', onDialog);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await page.getByRole('button', { name: 'Làm mới' }).click();
      await expect(page.locator('table.dms-ledger-table').last()).toContainText('KHO-TEST');
    }
  });

  test('TC-WMS-E2E-012: Chống gửi trùng (Double-Click / Loading Guard) khi tạo kho', async () => {
    let postCount = 0;
    await page.route('**/api/inventory/warehouses', async (route) => {
      if (route.request().method() === 'POST') {
        postCount++;
        await new Promise((r) => setTimeout(r, 700));
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: '998', code: 'KHO-DBL', name: 'Kho Double' }),
        });
      } else {
        await route.continue();
      }
    });

    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    await page.locator('.wm-modal input[placeholder*="KHO-CACH-LY"]').fill('KHO-DBL');
    await page.locator('.wm-modal input[placeholder*="Kho Cách Ly"]').fill('Kho Double');
    const submitBtn = page.locator('.wm-modal button[type="submit"]');
    await submitBtn.click();
    await expect(submitBtn).toBeDisabled();
    await expect(submitBtn).toContainText('Đang lưu...');
    await submitBtn.click({ force: true }).catch(() => {});
    await expect(page.locator('.wm-modal')).toBeHidden({ timeout: 8_000 });
    expect(postCount).toBe(1);
  });

  test('TC-WMS-E2E-013: Modal Chỉnh sửa kho — Mã kho disabled, bỏ tick Đang hoạt động trên kho còn tồn hiện cảnh báo', async () => {
    await page.locator('.wm-row-btns button', { hasText: 'Sửa' }).first().click();
    const modal = page.locator('.wm-modal');
    await expect(modal).toBeVisible();
    await expect(modal.locator('.wm-modal-head h3')).toContainText('Chỉnh sửa kho KHO-TEST');
    await expect(modal.locator('input[placeholder*="KHO-CACH-LY"]')).toBeDisabled();
    await expect(modal.locator('input[type="checkbox"]')).toHaveCount(1);

    await modal.locator('input[type="checkbox"]').uncheck();
    await expect(modal.locator('.wm-warn-box')).toBeVisible();
    await expect(modal.locator('.wm-warn-box')).toContainText('Kho này đang còn tồn kho');
  });

  test('TC-WMS-E2E-014: Click <label> bật/tắt checkbox & thao tác Copy/Paste (Ctrl+C/Ctrl+V) trong modal', async () => {
    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    const modal = page.locator('.wm-modal');
    const statusCheckbox = modal.locator('input[type="checkbox"]').first();
    await expect(statusCheckbox).toBeChecked();
    await modal.locator('.wm-check-row span', { hasText: 'Đang hoạt động' }).click();
    await expect(statusCheckbox).not.toBeChecked();

    const nameInput = modal.locator('input[placeholder*="Kho Cách Ly"]');
    const catInput = modal.locator('input[placeholder*="Thực phẩm"]');
    await nameInput.fill('Nhom Hang Nuoc Giai Khat');
    await nameInput.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Control+C');
    await catInput.click();
    await page.keyboard.press('Control+V');
    await expect(catInput).toHaveValue('Nhom Hang Nuoc Giai Khat');
  });

  test('TC-WMS-E2E-015: Đóng modal bằng Hủy, X, click overlay và phím Esc', async () => {
    // 1. Hủy
    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    await page.locator('.wm-modal-foot button', { hasText: 'Hủy' }).click();
    await expect(page.locator('.wm-modal')).toBeHidden();

    // 2. X
    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    await page.locator('.wm-modal .wm-close-btn').click();
    await expect(page.locator('.wm-modal')).toBeHidden();

    // 3. Overlay click
    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    await page.locator('.wm-modal-overlay').click({ position: { x: 10, y: 10 } });
    await expect(page.locator('.wm-modal')).toBeHidden();

    // 4. Escape key (assert expected Web UX behavior)
    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    await expect(page.locator('.wm-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(
      page.locator('.wm-modal'),
      'Nhấn phím Esc phải đóng được Modal Thêm Kho Mới',
    ).toBeHidden({ timeout: 2_500 });
  });

  test('TC-WMS-E2E-016: Mở lại Thêm Kho Mới sau khi nhập dở & Hủy phải reset sạch dữ liệu', async () => {
    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    await page.locator('.wm-modal input[placeholder*="KHO-CACH-LY"]').fill('KHO-TEMP-99');
    await page.locator('.wm-modal input[placeholder*="Kho Cách Ly"]').fill('Tên tạm');
    await page.locator('.wm-modal-foot button', { hasText: 'Hủy' }).click();

    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    await expect(page.locator('.wm-modal input[placeholder*="KHO-CACH-LY"]')).toHaveValue('');
    await expect(page.locator('.wm-modal input[placeholder*="Kho Cách Ly"]')).toHaveValue('');
  });

  test('TC-WMS-E2E-017: Nhấn F5 (Reload) giữ nguyên trang & hiển thị lại dữ liệu kho', async () => {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wm-page h2')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('table.dms-ledger-table').last()).toContainText('KHO-TEST');
  });

  test('TC-WMS-E2E-018: Xử lý lỗi HTTP 500 khi tải dữ liệu kho bãi', async () => {
    await page.route('**/api/inventory/warehouses**', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Internal Server Error (QA Mock)' }),
      }),
    );
    await page.getByRole('button', { name: 'Làm mới' }).click();
    await expect(page.getByText('Internal Server Error (QA Mock)')).toBeVisible({ timeout: 8_000 });
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.getByRole('button', { name: 'Làm mới' }).click();
    await expect(page.locator('table.dms-ledger-table').last()).toContainText('KHO-TEST');
  });

  test('TC-WMS-E2E-135: Chỉnh sửa kho — submit hợp lệ (mock PATCH 200) & bị chặn tắt kho còn tồn (mock PATCH 400)', async () => {
    // Branch 1: PATCH 400
    await page.route('**/api/inventory/warehouses/*', (route) => {
      if (route.request().method() === 'PATCH') {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Không thể ngưng hoạt động kho vì đang còn tồn kho > 0' }),
        });
      }
      return route.continue();
    });
    await page.locator('.wm-row-btns button', { hasText: 'Sửa' }).first().click();
    await page.locator('.wm-modal input[type="checkbox"]').uncheck();
    await page.locator('.wm-modal button[type="submit"]').click();
    await expect(page.getByText('Không thể ngưng hoạt động kho vì đang còn tồn kho')).toBeVisible({ timeout: 8_000 });
    await expect(page.locator('.wm-modal')).toBeVisible();

    // Branch 2: PATCH 200
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.route('**/api/inventory/warehouses/*', (route) => {
      if (route.request().method() === 'PATCH') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ id: '1', name: 'Kho Đã Sửa' }),
        });
      }
      return route.continue();
    });
    await page.locator('.wm-modal input[type="checkbox"]').check();
    await page.locator('.wm-modal input[placeholder*="Kho Cách Ly"]').fill('Kho Đã Sửa');
    await page.locator('.wm-modal button[type="submit"]').click();
    await expect(page.getByText('Đã cập nhật kho "Kho Đã Sửa"')).toBeVisible({ timeout: 8_000 });
    await expect(page.locator('.wm-modal')).toBeHidden();
  });

  test('TC-WMS-E2E-136: Điều hướng bàn phím Tab / Shift+Tab tuần tự trong Modal Thêm Kho Mới', async () => {
    await page.getByRole('button', { name: 'Thêm Kho Mới' }).click();
    const codeInput = page.locator('.wm-modal input[placeholder*="KHO-CACH-LY"]');
    const typeSelect = page.locator('.wm-modal select');
    const nameInput = page.locator('.wm-modal input[placeholder*="Kho Cách Ly"]');

    await codeInput.focus();
    await expect(codeInput).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(typeSelect).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(nameInput).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(typeSelect).toBeFocused();
  });
});

