import { test, expect, Page } from '@playwright/test';
import { uiLogin, saveEvidenceScreenshot } from '../helpers/admin-env';

test.describe('BATCH-002 E2E — Quản lý Nhà Phân Phối (/admin/distributors) — 15 TCs', () => {
  let page: Page;
  const pageErrors: string[] = [];

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await uiLogin(page, 'admin');
    await page.goto('/admin/distributors', { waitUntil: 'networkidle' });
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  async function ensureDistPageClean() {
    if (!page.url().includes('/admin/distributors')) {
      await page.goto('/admin/distributors', { waitUntil: 'networkidle' });
    }
    const modal = page.locator('.npp-modal-card');
    if (await modal.isVisible().catch(() => false)) {
      await modal.locator('.npp-modal-close').click();
      await expect(modal).toBeHidden();
    }
  }

  async function openCreateNppModal() {
    await ensureDistPageClean();
    await page.locator('button', { hasText: 'Thêm Đại lý NPP mới' }).click();
    const modal = page.locator('.npp-modal-card');
    await expect(modal).toBeVisible();
    return modal;
  }

  test('TC-ADM-E2E-032: Default State — 4 thẻ KPI (định dạng đ), bảng 3 NPP, chip kho hàng, 0 lỗi JS', async () => {
    await expect(page.locator('h1')).toContainText('Nhà Phân Phối');
    await expect(page.locator('.npp-kpi-card')).toHaveCount(4);
    await expect(page.locator('.npp-kpi-grid')).toContainText('đ');
    expect(await page.locator('.npp-table tbody tr').count()).toBeGreaterThanOrEqual(2);
    await expect(page.locator('.npp-table tbody')).toContainText('NPP-TEST');
    await expect(page.locator('.npp-wh-chip').first()).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('TC-ADM-E2E-033: Tìm kiếm NPP theo mã (NPP-TEST) bằng phím Enter và nút "Tìm kiếm"', async () => {
    const searchInput = page.locator('.npp-search-form input');
    await searchInput.fill('NPP-TEST');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/distributors') && r.url().includes('NPP-TEST')),
      searchInput.press('Enter'),
    ]);
    await expect(page.locator('.npp-table tbody tr')).toHaveCount(1);
    await expect(page.locator('.npp-table tbody')).toContainText('NPP-TEST');

    await searchInput.fill('');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/distributors')),
      page.locator('.npp-search-form button[type="submit"]').click(),
    ]);
  });

  test('TC-ADM-E2E-034: Tìm kiếm NPP với XSS (<script>alert(1)</script>) & chuỗi không tồn tại', async () => {
    let dialogTriggered = false;
    const onDialog = async (d: any) => {
      dialogTriggered = true;
      await d.dismiss();
    };
    page.on('dialog', onDialog);
    try {
      const searchInput = page.locator('.npp-search-form input');
      await searchInput.fill('<script>alert(1)</script>');
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/distributors')),
        page.locator('.npp-search-form button[type="submit"]').click(),
      ]);
      await expect(page.locator('.npp-table tbody')).toContainText('Chưa có Nhà Phân Phối phù hợp');
      expect(dialogTriggered).toBe(false);

      await searchInput.fill('');
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/distributors')),
        page.locator('.npp-search-form button[type="submit"]').click(),
      ]);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-ADM-E2E-035: Lọc trạng thái "Đang hoạt động" (true) và "Ngưng hợp tác" (false) độc lập', async () => {
    const statusSelect = page.locator('.npp-filter-select');

    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/distributors') && r.url().includes('status=true')),
      statusSelect.selectOption('true'),
    ]);
    await expect(page.locator('.npp-table tbody')).toContainText('Hoạt động');

    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/distributors') && r.url().includes('status=false')),
      statusSelect.selectOption('false'),
    ]);
    await expect(page.locator('.npp-table tbody')).not.toContainText('Đang tải');
    const txt = await page.locator('.npp-table tbody').innerText();
    expect(txt.includes('Tạm ngưng') || txt.includes('Chưa có Nhà Phân Phối')).toBe(true);

    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/distributors')),
      statusSelect.selectOption(''),
    ]);
  });

  test('TC-ADM-E2E-036: Luồng tích hợp Đa NPP — "Vào NPP" -> đồng bộ Header + nút "Xem Toàn hệ thống" -> sang /admin/users?distributorId=1', async () => {
    const nppRow = page.locator('.npp-table tbody tr', { hasText: 'NPP-TEST' }).first();
    const enterBtn = nppRow.locator('.npp-action-btn').first();
    if ((await enterBtn.innerText()).includes('Vào NPP')) {
      await enterBtn.click();
    }
    await expect(nppRow).toHaveClass(/npp-row-active/);
    await expect(enterBtn).toContainText('Đang chọn');
    await expect(page.locator('button', { hasText: 'Xem Toàn hệ thống' })).toBeVisible();
    await expect(page.locator('select').first()).toHaveValue('1');

    await nppRow.locator('.npp-action-btn', { hasText: 'Tài khoản' }).click();
    await page.waitForURL(/\/admin\/users\?distributorId=1/, { timeout: 20_000 });
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.um-filter-selects select').first()).toHaveValue('1');

    // Trả về Toàn hệ thống & quay lại /admin/distributors
    await page.locator('select').first().selectOption('ALL');
    await page.goto('/admin/distributors', { waitUntil: 'networkidle' });
  });

  test('TC-ADM-E2E-037: Modal "Thêm Đại lý NPP mới" Default State — 2 dấu *, kênh mặc định GT (GT/MT/KA), hiện mục Kho & Kế toán', async () => {
    const modal = await openCreateNppModal();
    const requiredCount = await modal
      .locator('.npp-form-field label')
      .evaluateAll((els) => els.filter((el) => el.textContent?.includes('*')).length);
    expect(requiredCount).toBe(2);

    const channelSelect = modal.locator('select');
    await expect(channelSelect).toHaveValue('GT');
    const channelValues = await channelSelect.locator('option').evaluateAll((opts) =>
      opts.map((o) => (o as HTMLOptionElement).value),
    );
    expect(channelValues).toEqual(['GT', 'MT', 'KA']);
    await expect(modal.locator('.npp-section-divider')).toBeVisible();
  });

  test('TC-ADM-E2E-038: Modal Create — Auto-uppercase ô Mã NPP khi nhập chữ thường', async () => {
    const modal = await openCreateNppModal();
    const codeInput = modal.locator('input[placeholder*="NPP-HCM"]');
    await codeInput.fill('npp-hcm-01');
    await expect(codeInput).toHaveValue('NPP-HCM-01');
  });

  test('TC-ADM-E2E-039: Modal Create Decision Table [1/4] — bỏ trống Mã NPP bị HTML5 required chặn', async () => {
    const modal = await openCreateNppModal();
    const codeInput = modal.locator('input[placeholder*="NPP-HCM"]');
    await codeInput.fill('');
    await modal.locator('input[placeholder*="NPP Minh Phát"]').fill('NPP Test');
    await modal.locator('button[type="submit"]').click();
    expect(await codeInput.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);
  });

  test('TC-ADM-E2E-040: Modal Create Decision Table [2/4] — bỏ trống Tên NPP bị HTML5 required chặn', async () => {
    const modal = await openCreateNppModal();
    await modal.locator('input[placeholder*="NPP-HCM"]').fill('QA-NPP-01');
    const nameInput = modal.locator('input[placeholder*="NPP Minh Phát"]');
    await nameInput.fill('');
    await modal.locator('button[type="submit"]').click();
    expect(await nameInput.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);
  });

  test('TC-ADM-E2E-041: Modal Create Decision Table [3/4] — Tên NPP chỉ khoảng trắng báo lỗi client, 0 API call', async () => {
    let postCalled = false;
    const onReq = (req: any) => {
      if (req.url().includes('/api/distributors') && req.method() === 'POST') postCalled = true;
    };
    page.on('request', onReq);
    try {
      const modal = await openCreateNppModal();
      await modal.locator('input[placeholder*="NPP-HCM"]').fill('QA-SPACE');
      await modal.locator('input[placeholder*="NPP Minh Phát"]').fill('     ');
      await modal.locator('button[type="submit"]').click();
      await expect(modal.locator('.npp-error-banner')).toContainText('Vui lòng nhập Tên Nhà Phân Phối');
      expect(postCalled).toBe(false);
    } finally {
      page.off('request', onReq);
    }
  });

  test('TC-ADM-E2E-042: Modal Create Decision Table [4/4] — Trùng mã NPP-TEST báo lỗi sạch từ API', async () => {
    const modal = await openCreateNppModal();
    await modal.locator('input[placeholder*="NPP-HCM"]').fill('npp-test');
    await modal.locator('input[placeholder*="NPP Minh Phát"]').fill('NPP Dup Check');
    await modal.locator('button[type="submit"]').click();
    await expect(modal.locator('.npp-error-banner')).toBeVisible({ timeout: 15_000 });
    await expect(modal.locator('.npp-error-banner')).toContainText(/tồn tại/i);
  });

  test('TC-ADM-E2E-043: Modal Create — Chống Double-Click / Loading state (Mock POST 201 delay 500ms)', async () => {
    let postCount = 0;
    await page.route('**/api/distributors', async (route) => {
      if (route.request().method() === 'POST') {
        postCount += 1;
        await new Promise((r) => setTimeout(r, 500));
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: '99902', code: 'QA-MOCK-NPP', name: 'QA Mock NPP' }),
        });
      } else {
        await route.continue();
      }
    });

    try {
      const modal = await openCreateNppModal();
      await modal.locator('input[placeholder*="NPP-HCM"]').fill('QA-MOCK-NPP');
      await modal.locator('input[placeholder*="NPP Minh Phát"]').fill('QA Mock NPP');
      const submitBtn = modal.locator('button[type="submit"]');
      await submitBtn.click();
      await expect(submitBtn).toBeDisabled();
      await expect(submitBtn).toContainText('Đang lưu');
      await submitBtn.click({ force: true }).catch(() => {});

      await expect(modal).toBeHidden({ timeout: 10_000 });
      expect(postCount).toBe(1);
    } finally {
      await page.unroute('**/api/distributors');
    }
  });

  test('TC-ADM-E2E-044: Modal "Sửa" NPP-TEST — khóa Mã NPP (read-only), ẩn mục Kho/Kế toán ban đầu', async () => {
    await ensureDistPageClean();
    const row = page.locator('.npp-table tbody tr', { hasText: 'NPP-TEST' }).first();
    await row.locator('button[title="Chỉnh sửa thông tin NPP"]').click();

    const modal = page.locator('.npp-modal-card');
    await expect(modal).toBeVisible();
    await expect(modal.locator('.npp-modal-header h3')).toContainText('NPP-TEST');
    await expect(modal.locator('input[placeholder*="NPP-HCM"]')).toBeDisabled();
    await expect(modal.locator('.npp-section-divider')).toBeHidden();

    await modal.locator('button', { hasText: 'Hủy' }).click();
    await expect(modal).toBeHidden();
  });

  test('TC-ADM-E2E-045: Hộp thoại Xác nhận (Confirm Dialog) trước khi Ngưng hoạt động NPP (Mock chặn ghi Staging)', async () => {
    let toggleCalledImmediately = false;
    await page.route('**/api/distributors/*/toggle-status', async (route) => {
      toggleCalledImmediately = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: '1', status: false }),
      });
    });

    try {
      await ensureDistPageClean();
      const row = page.locator('.npp-table tbody tr', { hasText: 'NPP-TEST' }).first();
      await row.locator('button[title*="Ngưng hoạt động"], button[title*="Kích hoạt lại"]').click();
      await page.waitForTimeout(400);

      if (toggleCalledImmediately) {
        await saveEvidenceScreenshot(page, 'TC-ADM-E2E-045-no-confirm-deactivate-npp.png');
      }
      expect(
        toggleCalledImmediately,
        'Bấm nút Ngưng hoạt động NPP đã gọi API ngay lập tức mà KHÔNG có hộp thoại xác nhận (Confirm Dialog)',
      ).toBe(false);
    } finally {
      await page.unroute('**/api/distributors/*/toggle-status');
    }
  });

  test('TC-ADM-E2E-046: Error Handling HTTP 500 khi tải danh sách NPP & F5 khôi phục bảng sạch', async () => {
    await page.route('**/api/distributors**', async (route) => {
      if (route.request().method() === 'GET' && !route.request().url().includes('/overview')) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Simulated Dist 500' }),
        });
      } else {
        await route.continue();
      }
    });

    try {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('.npp-error-banner')).toBeVisible({ timeout: 15_000 });
    } finally {
      await page.unroute('**/api/distributors**');
    }

    await page.reload({ waitUntil: 'networkidle' });
    expect(await page.locator('.npp-table tbody tr').count()).toBeGreaterThanOrEqual(2);
  });
});
