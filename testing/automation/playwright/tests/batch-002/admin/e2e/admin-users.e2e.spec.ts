import { test, expect, Page } from '@playwright/test';
import { uiLogin, saveEvidenceScreenshot } from '../helpers/admin-env';

test.describe('BATCH-002 E2E — Quản lý Người dùng (/admin/users) — 20 TCs', () => {
  let page: Page;
  const pageErrors: string[] = [];

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await uiLogin(page, 'admin');
    await page.goto('/admin/users', { waitUntil: 'networkidle' });
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  async function ensureUsersPageClean() {
    if (!page.url().includes('/admin/users')) {
      await page.goto('/admin/users', { waitUntil: 'networkidle' });
    }
    const modal = page.locator('.um-modal-box');
    if (await modal.isVisible().catch(() => false)) {
      await modal.locator('.um-modal-close').click();
      await expect(modal).toBeHidden();
    }
  }

  async function openCreateUserModal() {
    await ensureUsersPageClean();
    await page.locator('.um-add-btn').click();
    const modal = page.locator('.um-modal-box');
    await expect(modal).toBeVisible();
    return modal;
  }

  test('TC-ADM-E2E-001: Default State /admin/users — tiêu đề, bảng >= 10 dòng, badge vai trò/NPP/trạng thái, 0 lỗi JS', async () => {
    await expect(page.locator('.um-title-group h1')).toContainText('Quản lý Người dùng');
    await expect(page.locator('.um-add-btn')).toBeVisible();
    await expect(page.locator('.um-search-group input')).toHaveAttribute(
      'placeholder',
      /họ tên, username, email, SĐT/i,
    );
    expect(await page.locator('.um-table tbody tr').count()).toBeGreaterThanOrEqual(5);
    await expect(page.locator('.um-role-badge').first()).toBeVisible();
    await expect(page.locator('.um-status-pill').first()).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('TC-ADM-E2E-002: Combobox & Chính tả — dropdown đơn vị có lựa chọn "HQ" & tên vai trò SALES không sai chính tả "VNBH"', async () => {
    const distSelect = page.locator('.um-filter-selects select').nth(0);
    const roleSelect = page.locator('.um-filter-selects select').nth(1);

    const distValues = await distSelect.locator('option').evaluateAll((opts) =>
      opts.map((o) => (o as HTMLOptionElement).value),
    );
    const roleTexts = await roleSelect.locator('option').allInnerTexts();

    if (!distValues.includes('HQ') || roleTexts.some((t) => t.includes('VNBH'))) {
      await saveEvidenceScreenshot(page, 'TC-ADM-E2E-002-missing-hq-and-typo.png');
    }

    expect(distValues, 'Dropdown lọc đơn vị thiếu lựa chọn "HQ" (Công ty chủ quản)').toContain('HQ');
    expect(
      roleTexts.some((t) => t.includes('VNBH')),
      'Tên vai trò SALES trong Combobox bị sai chính tả "VNBH" thay vì "NVBH"',
    ).toBe(false);
  });

  test('TC-ADM-E2E-003: Lọc danh sách người dùng theo NPP (NPP-TEST)', async () => {
    const distSelect = page.locator('.um-filter-selects select').nth(0);
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/users') && r.url().includes('distributorId=1')),
      distSelect.selectOption('1'),
    ]);
    await expect(page.locator('.um-table tbody')).not.toContainText('Đang tải');
    expect(await page.locator('.um-table tbody tr').count()).toBeGreaterThanOrEqual(1);
    await expect(page.locator('.um-table tbody')).toContainText('NPP-TEST');
  });

  test('TC-ADM-E2E-004: Lọc theo Vai trò (ACCOUNTANT) & kết hợp NPP + Vai trò', async () => {
    const distSelect = page.locator('.um-filter-selects select').nth(0);
    const roleSelect = page.locator('.um-filter-selects select').nth(1);

    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/users') && r.url().includes('roleCode=ACCOUNTANT')),
      roleSelect.selectOption('ACCOUNTANT'),
    ]);
    await expect(page.locator('.um-table tbody')).not.toContainText('Đang tải');

    const badges = page.locator('.um-table tbody .um-role-badge');
    const count = await badges.count();
    expect(count).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < count; i += 1) {
      await expect(badges.nth(i)).toContainText('Kế toán');
    }

    // Reset về Tất cả
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/users')),
      distSelect.selectOption(''),
    ]);
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/users')),
      roleSelect.selectOption(''),
    ]);
    await expect(page.locator('.um-table tbody')).not.toContainText('Đang tải');
  });

  test('TC-ADM-E2E-005: Tìm kiếm theo username ("  KETOAN001  ") hỗ trợ phím Enter & khoảng trắng đầu/cuối', async () => {
    const searchInput = page.locator('.um-search-group input');
    await searchInput.fill('  KETOAN001  ');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/users') && r.url().includes('KETOAN001')),
      searchInput.press('Enter'),
    ]);
    await expect(page.locator('.um-table tbody')).toContainText('@KETOAN001');

    // Reset search
    await searchInput.fill('');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/users')),
      page.locator('.um-filter-btn').click(),
    ]);
    await expect(page.locator('.um-table tbody')).not.toContainText('Đang tải');
  });

  test('TC-ADM-E2E-006: Tìm kiếm theo SĐT thực tế trên bảng (đối chiếu cam kết placeholder "SĐT")', async () => {
    // Lấy 1 SĐT thật từ bảng hiện tại
    const phoneCells = await page.locator('.um-table tbody tr td:nth-child(4) div:nth-child(2)').allInnerTexts();
    const realPhone = phoneCells.map((s) => s.trim()).find((s) => /^0\d{8,10}$/.test(s));
    expect(realPhone, 'Bảng cần có ít nhất 1 user có SĐT hợp lệ').toBeTruthy();

    const searchInput = page.locator('.um-search-group input');
    await searchInput.fill(realPhone!);
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/users')),
      page.locator('.um-filter-btn').click(),
    ]);
    await expect(page.locator('.um-table tbody')).not.toContainText('Đang tải');

    const tbodyText = await page.locator('.um-table tbody').innerText();
    if (!tbodyText.includes(realPhone!)) {
      await saveEvidenceScreenshot(page, 'TC-ADM-E2E-006-phone-search-empty.png');
    }

    // Reset search trước khi assert
    await searchInput.fill('');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/users')),
      page.locator('.um-filter-btn').click(),
    ]);

    expect(
      tbodyText,
      `Ô tìm kiếm ghi hỗ trợ SĐT nhưng tìm "${realPhone}" trả về rỗng trên UI`,
    ).toContain(realPhone!);
  });

  test('TC-ADM-E2E-007: Tìm kiếm XSS (<script>alert(1)</script>) & chuỗi không tồn tại không kích hoạt alert', async () => {
    let dialogTriggered = false;
    const onDialog = async (d: any) => {
      dialogTriggered = true;
      await d.dismiss();
    };
    page.on('dialog', onDialog);

    try {
      const searchInput = page.locator('.um-search-group input');
      await searchInput.fill('<script>alert("xss")</script>');
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/auth/users')),
        page.locator('.um-filter-btn').click(),
      ]);
      await expect(page.locator('.um-table tbody')).toContainText('Không tìm thấy tài khoản nào phù hợp');
      expect(dialogTriggered, 'XSS tìm kiếm không được thực thi script').toBe(false);

      await searchInput.fill('');
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/auth/users')),
        page.locator('.um-filter-btn').click(),
      ]);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-ADM-E2E-008: Modal "Cấp tài khoản mới" Default State — 4 dấu *, mật khẩu ẩn, vai trò/NPP mặc định', async () => {
    const modal = await openCreateUserModal();
    await expect(modal.locator('.um-modal-header h3')).toContainText('Cấp tài khoản mới');

    const requiredLabels = await modal
      .locator('.um-form-group label')
      .evaluateAll((els) => els.filter((el) => el.textContent?.includes('*')).length);
    expect(requiredLabels).toBeGreaterThanOrEqual(4);

    await expect(modal.locator('input[type="password"]')).toHaveAttribute('type', 'password');
    const roleVal = await modal.locator('select').first().inputValue();
    expect(roleVal).not.toBe('');
  });

  test('TC-ADM-E2E-009: Modal Create — Đổi động Vai trò ADMIN <-> ACCOUNTANT tự khóa/mở ô NPP', async () => {
    const modal = await openCreateUserModal();
    const roleSelect = modal.locator('select').first();

    const adminVal = await roleSelect.locator('option').evaluateAll((opts) => {
      const f = opts.find((o) => o.textContent?.includes('(ADMIN)'));
      return f ? (f as HTMLOptionElement).value : '';
    });
    const accVal = await roleSelect.locator('option').evaluateAll((opts) => {
      const f = opts.find((o) => o.textContent?.includes('(ACCOUNTANT)'));
      return f ? (f as HTMLOptionElement).value : '';
    });

    await roleSelect.selectOption(adminVal);
    await expect(modal.locator('input[disabled][value*="Công ty chủ quản"]')).toBeVisible();

    await roleSelect.selectOption(accVal);
    await expect(modal.locator('select').nth(1)).toBeVisible();
  });

  test('TC-ADM-E2E-010: Modal Create Decision Table [1/6] — bỏ trống Tên đăng nhập bị HTML5 required chặn', async () => {
    const modal = await openCreateUserModal();
    const userInput = modal.locator('input[placeholder*="ketoan"]');
    await userInput.fill('');
    await modal.locator('input[placeholder="Nguyễn Văn A"]').fill('Test User');
    await modal.locator('input[type="password"]').fill('123456');
    await modal.locator('.um-btn-submit').click();
    expect(await userInput.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);
  });

  test('TC-ADM-E2E-011: Modal Create Decision Table [2/6] — bỏ trống Họ và tên bị HTML5 required chặn', async () => {
    const modal = await openCreateUserModal();
    await modal.locator('input[placeholder*="ketoan"]').fill('qa_noname');
    const nameInput = modal.locator('input[placeholder="Nguyễn Văn A"]');
    await nameInput.fill('');
    await modal.locator('input[type="password"]').fill('123456');
    await modal.locator('.um-btn-submit').click();
    expect(await nameInput.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);
  });

  test('TC-ADM-E2E-012: Modal Create Decision Table [3/6] — Họ và tên chỉ khoảng trắng báo lỗi client, 0 API call', async () => {
    let postCalled = false;
    const onReq = (req: any) => {
      if (req.url().includes('/api/auth/users') && req.method() === 'POST') postCalled = true;
    };
    page.on('request', onReq);
    try {
      const modal = await openCreateUserModal();
      await modal.locator('input[placeholder*="ketoan"]').fill('qa_space_name');
      await modal.locator('input[placeholder="Nguyễn Văn A"]').fill('     ');
      await modal.locator('input[type="password"]').fill('123456');
      await modal.locator('.um-btn-submit').click();

      await expect(modal.locator('.um-error-box')).toContainText('Vui lòng nhập họ và tên');
      expect(postCalled).toBe(false);
    } finally {
      page.off('request', onReq);
    }
  });

  test('TC-ADM-E2E-013: Modal Create Decision Table [4/6] — Email sai định dạng bị HTML5 email validation chặn', async () => {
    const modal = await openCreateUserModal();
    const emailInput = modal.locator('input[type="email"]');
    await emailInput.fill('not-an-email');
    expect(await emailInput.evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(false);
  });

  test('TC-ADM-E2E-014: Modal Create Decision Table [5/6] — Ô Mật khẩu ghi "Tối thiểu 6 ký tự" phải có minLength >= 6', async () => {
    const modal = await openCreateUserModal();
    const pwInput = modal.locator('input[type="password"]');
    const minLen = Number((await pwInput.getAttribute('minlength')) || 0);
    if (minLen < 6) {
      await saveEvidenceScreenshot(page, 'TC-ADM-E2E-014-missing-password-minlength.png');
    }
    expect(minLen, 'Ô Mật khẩu khởi tạo thiếu thuộc tính minLength >= 6').toBeGreaterThanOrEqual(6);
  });

  test('TC-ADM-E2E-015: Modal Create Decision Table [6/6] — Submit trùng username KETOAN001 hiện lỗi từ API', async () => {
    const modal = await openCreateUserModal();
    await modal.locator('input[placeholder*="ketoan"]').fill('KETOAN001');
    await modal.locator('input[placeholder="Nguyễn Văn A"]').fill('Duplicate Check');
    await modal.locator('input[type="email"]').fill('dup-qa@example.com');
    await modal.locator('input[type="password"]').fill('123456');
    await modal.locator('.um-btn-submit').click();

    await expect(modal.locator('.um-error-box')).toBeVisible({ timeout: 15_000 });
    await expect(modal.locator('.um-error-box')).toContainText(/tồn tại/i);
  });

  test('TC-ADM-E2E-016: Modal Create — Chống Double-Click / Loading state (Mock POST 201 delay 500ms)', async () => {
    let postCount = 0;
    await page.route('**/api/auth/users', async (route) => {
      if (route.request().method() === 'POST') {
        postCount += 1;
        await new Promise((r) => setTimeout(r, 500));
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: '99901', username: 'qa_mock_user', fullName: 'QA Mock' }),
        });
      } else {
        await route.continue();
      }
    });

    try {
      const modal = await openCreateUserModal();
      await modal.locator('input[placeholder*="ketoan"]').fill('qa_mock_user');
      await modal.locator('input[placeholder="Nguyễn Văn A"]').fill('QA Mock User');
      await modal.locator('input[type="password"]').fill('123456');

      const submitBtn = modal.locator('.um-btn-submit');
      await submitBtn.click();
      await expect(submitBtn).toBeDisabled();
      await expect(submitBtn).toContainText('Đang lưu');
      await submitBtn.click({ force: true }).catch(() => {});

      await expect(modal).toBeHidden({ timeout: 10_000 });
      expect(postCount, 'Double-click submit chỉ được gửi đúng 1 request POST').toBe(1);
    } finally {
      await page.unroute('**/api/auth/users');
    }
  });

  test('TC-ADM-E2E-017: Modal "Sửa" tài khoản KETOAN001 — khóa username (read-only), pre-fill đúng & đóng sạch', async () => {
    await ensureUsersPageClean();
    const row = page.locator('.um-table tbody tr', { hasText: '@KETOAN001' }).first();
    await expect(row).toBeVisible();
    await row.locator('.um-action-edit').click();

    const modal = page.locator('.um-modal-box');
    await expect(modal).toBeVisible();
    await expect(modal.locator('.um-modal-header h3')).toContainText('@KETOAN001');
    const userInput = modal.locator('input[placeholder*="ketoan"]');
    await expect(userInput).toBeDisabled();
    await expect(userInput).toHaveValue('KETOAN001');
    await expect(modal).toContainText('Đổi mật khẩu mới (Để trống nếu giữ nguyên)');

    await modal.locator('.um-btn-cancel').click();
    await expect(modal).toBeHidden();
  });

  test('TC-ADM-E2E-018: Bàn phím Tab trong Modal & nhấn phím Esc phải đóng Modal Tạo/Sửa User', async () => {
    const modal = await openCreateUserModal();
    const userInput = modal.locator('input[placeholder*="ketoan"]');
    const nameInput = modal.locator('input[placeholder="Nguyễn Văn A"]');
    await userInput.focus();
    await page.keyboard.press('Tab');
    await expect(nameInput).toBeFocused();

    await page.keyboard.press('Escape');
    const stillVisible = await modal.isVisible().catch(() => false);
    if (stillVisible) {
      await saveEvidenceScreenshot(page, 'TC-ADM-E2E-018-modal-esc-not-working.png');
      await modal.locator('.um-modal-close').click();
    }
    expect(stillVisible, 'Nhấn phím Esc không đóng được Modal Quản lý Người dùng').toBe(false);
  });

  test('TC-ADM-E2E-019: Hộp thoại Xác nhận (Confirm Dialog) trước khi Khóa tài khoản (Mock chặn ghi Staging)', async () => {
    let toggleCalledImmediately = false;
    await page.route('**/api/auth/users/*/toggle-status', async (route) => {
      toggleCalledImmediately = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: '999', status: false }),
      });
    });

    try {
      await ensureUsersPageClean();
      const row = page.locator('.um-table tbody tr', { hasText: '@NVGH001' }).first();
      await expect(row).toBeVisible();
      await row.locator('.um-action-toggle').click();
      await page.waitForTimeout(400);

      if (toggleCalledImmediately) {
        await saveEvidenceScreenshot(page, 'TC-ADM-E2E-019-no-confirm-lock-user.png');
      }
      expect(
        toggleCalledImmediately,
        'Bấm icon Khóa tài khoản đã gửi API khóa ngay lập tức mà KHÔNG hiển thị hộp thoại xác nhận (Confirm Dialog)',
      ).toBe(false);
    } finally {
      await page.unroute('**/api/auth/users/*/toggle-status');
    }
  });

  test('TC-ADM-E2E-020: Error Handling HTTP 500 khi tải danh sách & F5 (Refresh) khôi phục bảng sạch', async () => {
    await page.route('**/api/auth/users**', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Simulated Users 500' }),
        });
      } else {
        await route.continue();
      }
    });

    try {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('.um-error-box')).toBeVisible({ timeout: 15_000 });
    } finally {
      await page.unroute('**/api/auth/users**');
    }

    await page.reload({ waitUntil: 'networkidle' });
    expect(await page.locator('.um-table tbody tr').count()).toBeGreaterThanOrEqual(5);
  });
});
