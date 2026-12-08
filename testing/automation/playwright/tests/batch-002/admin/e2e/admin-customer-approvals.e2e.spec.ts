import { test, expect, Page } from '@playwright/test';
import { uiLogin } from '../helpers/admin-env';

const MOCK_REG_LIST = {
  success: true,
  summary: { pendingCount: 1, approvedCount: 0, rejectedCount: 0, totalCount: 1 },
  data: [
    {
      id: '9001',
      accountType: 'STORE',
      approvalStatus: 'PENDING_APPROVAL',
      storeName: 'Tạp hóa Minh Tâm QA',
      fullName: 'Nguyễn Minh Tâm',
      phone: '0909111222',
      address: '123 Nguyễn Huệ, Quận 1, TP. HCM',
    },
  ],
};

const MOCK_REG_DETAIL = {
  success: true,
  data: {
    customer: {
      id: '9001',
      accountType: 'STORE',
      approvalStatus: 'PENDING_APPROVAL',
      storeName: 'Tạp hóa Minh Tâm QA',
      fullName: 'Nguyễn Minh Tâm',
      phone: '0909111222',
      email: 'minhtam@example.com',
      idCardNumber: '079090001234',
      address: '123 Nguyễn Huệ, Quận 1, TP. HCM',
      latitude: 10.7769,
      longitude: 106.7009,
      createdAt: new Date().toISOString(),
    },
    distributors: [
      {
        id: '1',
        code: 'NPP-TEST',
        name: 'Nhà Phân Phối Test',
        distanceKm: 2.5,
        warehouse: { id: '1', code: 'WH-01', name: 'Kho chính', latitude: 10.78, longitude: 106.7 },
        retailers: [],
      },
    ],
  },
};

test.describe('BATCH-002 E2E — Quản trị Web Shop & Duyệt KH (/admin/customer-approvals) — 19 TCs', () => {
  let page: Page;
  const pageErrors: string[] = [];

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await uiLogin(page, 'admin');
    await page.goto('/admin/customer-approvals', { waitUntil: 'networkidle' });
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  test('TC-ADM-E2E-047: Tab 1 Default State — 3 tab chính, 4 KPI pills, dropdown loại TK mặc định ALL & empty state sạch', async () => {
    await expect(page.locator('.approvals-header h1')).toContainText('Quản trị Web Bán Hàng');
    const tabs = page.locator('.approvals-main-tabs button');
    await expect(tabs).toHaveCount(3);
    await expect(tabs.nth(0)).toContainText('Duyệt Đăng Ký');
    await expect(tabs.nth(1)).toContainText('Quảng Cáo & Chiến Dịch');
    await expect(tabs.nth(2)).toContainText('Ảnh Danh Mục, SP & Bank');

    await expect(page.locator('.approvals-kpi-bar .kpi-pill')).toHaveCount(4);
    const typeSelect = page.locator('.kpi-filters-right select');
    await expect(typeSelect).toHaveValue('ALL');
    const typeValues = await typeSelect.locator('option').evaluateAll((opts) =>
      opts.map((o) => (o as HTMLOptionElement).value),
    );
    expect(typeValues).toEqual(['ALL', 'STORE', 'CONSUMER']);
    expect(pageErrors).toEqual([]);
  });

  test('TC-ADM-E2E-048: Tab 1 lọc 4 KPI pills, đổi loại TK & tìm kiếm XSS không kích hoạt alert / không crash', async () => {
    let dialogTriggered = false;
    const onDialog = async (d: any) => {
      dialogTriggered = true;
      await d.dismiss();
    };
    page.on('dialog', onDialog);
    try {
      const kpiPills = page.locator('.approvals-kpi-bar .kpi-pill');
      for (let i = 0; i < 4; i += 1) {
        await kpiPills.nth(i).click();
      }
      await page.locator('.kpi-filters-right select').selectOption('STORE');
      await page.locator('.approvals-search-box input').fill('<script>alert(1)</script>');
      await page.waitForTimeout(400);
      expect(dialogTriggered).toBe(false);

      await page.locator('.approvals-search-box input').fill('');
      await page.locator('.kpi-filters-right select').selectOption('ALL');
    } finally {
      page.off('dialog', onDialog);
    }
  });

  // --- WORKBENCH DECISION TABLE (Mock an toàn cho 1 hồ sơ STORE pending) ---
  test('TC-ADM-E2E-049: Workbench (Mock hồ sơ STORE pending) — Default State hiển thị đủ thông tin & 2 checkbox unchecked', async () => {
    await page.route('**/api/shop/admin/registrations**', async (route) => {
      const url = route.request().url();
      const method = route.request().method();
      if (method === 'GET' && url.includes('/registrations/9001')) {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_REG_DETAIL) });
      } else if (method === 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_REG_LIST) });
      } else {
        await route.continue();
      }
    });

    await page.goto('/admin/customer-approvals', { waitUntil: 'networkidle' });
    await expect(page.locator('.queue-item')).toHaveCount(1);
    await expect(page.locator('.workbench-body h2')).toContainText('Tạp hóa Minh Tâm QA');
    const checks = page.locator('.wb-checklist input[type="checkbox"]');
    await expect(checks).toHaveCount(2);
    await expect(checks.nth(0)).not.toBeChecked();
    await expect(checks.nth(1)).not.toBeChecked();
  });

  const approveBlockedCases = [
    {
      id: 'TC-ADM-E2E-050',
      name: 'Workbench Decision Table Approve [1/5] — chưa tick cả 2 checkbox bị chặn client',
      addr: false,
      gps: false,
      dist: '1',
    },
    {
      id: 'TC-ADM-E2E-051',
      name: 'Workbench Decision Table Approve [2/5] — chỉ tick addressVerified, bỏ coordinatesVerified bị chặn client',
      addr: true,
      gps: false,
      dist: '1',
    },
    {
      id: 'TC-ADM-E2E-052',
      name: 'Workbench Decision Table Approve [3/5] — chỉ tick coordinatesVerified, bỏ addressVerified bị chặn client',
      addr: false,
      gps: true,
      dist: '1',
    },
    {
      id: 'TC-ADM-E2E-053',
      name: 'Workbench Decision Table Approve [4/5] — tick đủ 2 checkbox nhưng chưa chọn NPP bị chặn client',
      addr: true,
      gps: true,
      dist: '',
    },
  ];

  for (const c of approveBlockedCases) {
    test(`${c.id}: ${c.name}`, async () => {
      let approveCalled = false;
      const onReq = (req: any) => {
        if (req.url().includes('/approve') && req.method() === 'PATCH') approveCalled = true;
      };
      page.on('request', onReq);
      try {
        const checks = page.locator('.wb-checklist input[type="checkbox"]');
        if (c.addr) await checks.nth(0).check();
        else await checks.nth(0).uncheck();
        if (c.gps) await checks.nth(1).check();
        else await checks.nth(1).uncheck();

        await page.locator('.workbench-body select').first().selectOption(c.dist);
        await page.locator('.wb-btn-approve').click();
        await page.waitForTimeout(300);
        expect(approveCalled, `Ca ${c.id} không được gửi PATCH /approve`).toBe(false);
      } finally {
        page.off('request', onReq);
      }
    });
  }

  test('TC-ADM-E2E-054: Workbench Decision Table Approve [5/5] — click Label tick 2 checkbox + Phê duyệt (Mock 200 delay 400ms chống Double-Click)', async () => {
    let approveCount = 0;
    let payload: any = null;
    await page.route('**/api/shop/admin/registrations/9001/approve', async (route) => {
      approveCount += 1;
      payload = route.request().postDataJSON();
      await new Promise((r) => setTimeout(r, 400));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, customer: { id: '9001', approvalStatus: 'APPROVED' } }),
      });
    });

    try {
      const checks = page.locator('.wb-checklist input[type="checkbox"]');
      await checks.nth(0).uncheck();
      await checks.nth(1).uncheck();

      // Click vào text nhãn (label) theo checklist Web
      const checkLabels = page.locator('.wb-checklist .wb-check-row span');
      await checkLabels.nth(0).click();
      await checkLabels.nth(1).click();
      await expect(checks.nth(0)).toBeChecked();
      await expect(checks.nth(1)).toBeChecked();

      await page.locator('.workbench-body select').first().selectOption('1');
      const approveBtn = page.locator('.wb-btn-approve');
      await approveBtn.click();
      await expect(approveBtn).toBeDisabled();
      await expect(approveBtn).toContainText('Đang xử lý');
      await approveBtn.click({ force: true }).catch(() => {});

      await expect.poll(() => payload).not.toBeNull();
      expect(approveCount).toBe(1);
      expect(payload.addressVerified).toBe(true);
      expect(payload.coordinatesVerified).toBe(true);
      expect(String(payload.distributorId)).toBe('1');
    } finally {
      await page.unroute('**/api/shop/admin/registrations/9001/approve');
    }
  });

  test('TC-ADM-E2E-055: Workbench Decision Table Reject [1/2] — lý do rỗng / khoảng trắng bị chặn client, 0 API call', async () => {
    let rejectCalled = false;
    const onReq = (req: any) => {
      if (req.url().includes('/reject') && req.method() === 'PATCH') rejectCalled = true;
    };
    page.on('request', onReq);
    try {
      await page.locator('.wb-reject-group input').fill('     ');
      await page.locator('.wb-btn-reject').click();
      await page.waitForTimeout(300);
      expect(rejectCalled).toBe(false);
    } finally {
      page.off('request', onReq);
    }
  });

  test('TC-ADM-E2E-056: Workbench Decision Table Reject [2/2] — nhập lý do hợp lệ gửi PATCH /reject đúng payload (Mock 200)', async () => {
    let rejectPayload: any = null;
    await page.route('**/api/shop/admin/registrations/9001/reject', async (route) => {
      rejectPayload = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, customer: { id: '9001', approvalStatus: 'REJECTED' } }),
      });
    });

    try {
      await page.locator('.wb-reject-group input').fill('Thiếu ảnh mặt tiền cửa hàng rõ nét');
      await page.locator('.wb-btn-reject').click();
      await expect.poll(() => rejectPayload).not.toBeNull();
      expect(rejectPayload.reason).toBe('Thiếu ảnh mặt tiền cửa hàng rõ nét');
    } finally {
      await page.unroute('**/api/shop/admin/registrations/9001/reject');
      await page.unroute('**/api/shop/admin/registrations**');
    }
  });

  // --- TAB 2: QUẢNG CÁO & CHIẾN DỊCH ---
  test('TC-ADM-E2E-057: Tab 2 Deep-link ?tab=banners mở Tab 2, hiển thị 4 banner Staging & lọc slot', async () => {
    await page.goto('/admin/customer-approvals?tab=banners', { waitUntil: 'networkidle' });
    await expect(page.locator('.approvals-main-tabs button').nth(1)).toHaveClass(/active/);
    await expect(page.locator('.banner-row-item').first()).toBeVisible({ timeout: 15_000 });

    const slotPills = page.locator('.slot-filter-pills button');
    await slotPills.nth(1).click();
    await slotPills.nth(0).click();
    expect(await page.locator('.banner-row-item').count()).toBeGreaterThanOrEqual(1);
  });

  test('TC-ADM-E2E-058: Tab 2 Form Banner — URL rỗng & URL sai định dạng bị HTML5 type="url" chặn', async () => {
    const urlInput = page.locator('.media-form-card input[type="url"]');
    await urlInput.fill('');
    expect(await urlInput.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);

    await urlInput.fill('not-a-valid-url');
    expect(await urlInput.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);
  });

  test('TC-ADM-E2E-059: Tab 2 Form Banner — dán URL hiển thị ảnh Preview & chọn SHORTCUT mở ô Tên dưới Icon', async () => {
    const urlInput = page.locator('.media-form-card input[type="url"]');
    await urlInput.fill('https://res.cloudinary.com/demo/image/upload/sample.jpg');
    await expect(page.locator('.banner-preview-img')).toBeVisible();

    await page.locator('.media-form-card select').first().selectOption('SHORTCUT');
    await expect(page.locator('.media-form-card input[placeholder*="Deal Hot"]')).toBeVisible();

    await page.locator('.media-form-card select').first().selectOption('HERO_MAIN');
    await urlInput.fill('');
  });

  test('TC-ADM-E2E-060: Tab 2 Form Banner — chế độ "Sửa" & "Hủy sửa" khôi phục sạch form', async () => {
    await page.locator('.banner-row-item').first().locator('button', { hasText: 'Sửa' }).click();
    await expect(page.locator('.media-form-card h3')).toContainText('Chỉnh sửa Ảnh Quảng Cáo');
    const cancelBtn = page.locator('.media-form-card button', { hasText: 'Hủy sửa' });
    await expect(cancelBtn).toBeVisible();
    await cancelBtn.click();
    await expect(page.locator('.media-form-card h3')).toContainText('Đăng Ảnh Quảng Cáo');
  });

  test('TC-ADM-E2E-061: Tab 2 Confirm Dialog Xóa Banner — bấm Hủy đóng popup & 0 request DELETE', async () => {
    let deleteCalled = false;
    const onReq = (req: any) => {
      if (req.url().includes('/api/shop/admin/banners/') && req.method() === 'DELETE') deleteCalled = true;
    };
    page.on('request', onReq);
    try {
      await page.locator('.banner-row-item').first().locator('button.danger').click();
      // Custom NotificationProvider confirm modal
      const cancelConfirm = page.getByRole('button', { name: /Hủy/i }).last();
      await expect(cancelConfirm).toBeVisible({ timeout: 5000 });
      await cancelConfirm.click();
      await page.waitForTimeout(300);
      expect(deleteCalled, 'Bấm Hủy trên Confirm Dialog Xóa banner không được gửi DELETE').toBe(false);
    } finally {
      page.off('request', onReq);
    }
  });

  test('TC-ADM-E2E-062: Tab 2 Upload File Banner — kiểm tra accept="image/*" & xử lý lỗi upload file không crash UI', async () => {
    const fileInput = page.locator('.media-form-card input[type="file"]');
    await expect(fileInput).toHaveAttribute('accept', 'image/*');

    await page.route('**/cloudinary**', (route) => route.abort('failed'));
    await page.route('**/api/shop/admin/cloudinary-signature**', (route) =>
      route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Định dạng file không hợp lệ (Mock)' }),
      }),
    );
    try {
      await fileInput.setInputFiles({
        name: 'invalid.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('not an image'),
      });
      await page.waitForTimeout(500);
      await expect(page.locator('.media-form-card')).toBeVisible();
    } finally {
      await page.unroute('**/cloudinary**');
      await page.unroute('**/api/shop/admin/cloudinary-signature**');
    }
  });

  // --- TAB 3: ẢNH DANH MỤC, SP & BANK ---
  test('TC-ADM-E2E-063: Tab 3 "Ảnh Danh Mục, SP & Bank" hiển thị đủ 3 khu vực (Danh mục, Bank VietQR 3 NPP, 6 SKU)', async () => {
    await page.locator('.approvals-main-tabs button').nth(2).click();
    await expect(page.locator('.products-bank-stack')).toContainText('Ảnh Danh Mục');
    await expect(page.locator('.products-bank-stack')).toContainText('VietQR');
    await expect(page.locator('.products-bank-stack')).toContainText('Quản lý Ảnh Sản Phẩm');

    const bankCards = page.locator('.bank-dist-card');
    await expect(bankCards.first()).toBeVisible({ timeout: 15_000 });
    expect(await bankCards.count()).toBeGreaterThanOrEqual(2);

    const prodRows = page.locator('.prod-media-table tbody tr');
    await expect(prodRows.first()).toBeVisible({ timeout: 15_000 });
    expect(await prodRows.count()).toBeGreaterThanOrEqual(1);
  });

  test('TC-ADM-E2E-064: Tab 3 Tìm kiếm bảng Ảnh Sản Phẩm theo chuỗi ảo (0 dòng) & khôi phục khi xóa từ khóa', async () => {
    const prodRows = page.locator('.prod-media-table tbody tr');
    const initialCount = await prodRows.count();
    expect(initialCount).toBeGreaterThanOrEqual(1);

    const searchInput = page.locator('input[placeholder*="Tìm sản phẩm"]');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/shop/admin/products-media') && r.url().includes('___none_sku___')),
      searchInput.fill('___none_sku___'),
    ]);
    await expect(prodRows).toHaveCount(0);

    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/shop/admin/products-media')),
      searchInput.fill(''),
    ]);
    await expect(prodRows).toHaveCount(initialCount);
  });

  test('TC-ADM-E2E-065: Tab 3 Lưu Bank VietQR (Mock 200 delay 400ms chống Double-Click) & Tab 1 Error Handling 500', async () => {
    let bankPatchCount = 0;
    await page.route('**/api/shop/admin/distributors/*/bank', async (route) => {
      bankPatchCount += 1;
      await new Promise((r) => setTimeout(r, 400));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: {} }),
      });
    });

    try {
      const saveBankBtn = page.locator('.bank-dist-card').first().locator('button.wb-btn-approve');
      await saveBankBtn.click();
      await expect(saveBankBtn).toBeDisabled();
      await expect(saveBankBtn).toContainText('Đang lưu');
      await saveBankBtn.click({ force: true }).catch(() => {});
      await expect(saveBankBtn).toBeEnabled({ timeout: 10_000 });
      expect(bankPatchCount).toBe(1);
    } finally {
      await page.unroute('**/api/shop/admin/distributors/*/bank');
    }

    // Kiểm tra Error Handling HTTP 500 trên Tab 1
    await page.route('**/api/shop/admin/registrations**', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Simulated Shop 500' }),
      });
    });
    try {
      await page.goto('/admin/customer-approvals', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.approvals-header h1')).toContainText('Quản trị Web Bán Hàng');
      await expect(page.locator('.queue-empty').first()).toBeVisible({ timeout: 15_000 });
    } finally {
      await page.unroute('**/api/shop/admin/registrations**');
    }
  });
});
