import { test, expect, Page } from '@playwright/test';
import { uiLogin, saveEvidenceScreenshot } from '../helpers/admin-env';

test.describe('BATCH-002 E2E — Ma trận Phân quyền (/admin/roles-permissions) — 11 TCs', () => {
  let page: Page;
  const pageErrors: string[] = [];

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await uiLogin(page, 'admin');
    await page.goto('/admin/roles-permissions', { waitUntil: 'networkidle' });
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  async function selectRoleByCode(code: string) {
    const roleItem = page.locator('.rp-role-item', {
      has: page.locator('.rp-role-code', { hasText: new RegExp(`^${code}$`) }),
    });
    const isActive = await roleItem.evaluate((el) => el.classList.contains('active'));
    if (!isActive) {
      await Promise.all([
        page.waitForResponse(
          (r) => r.url().includes('/api/auth/roles/') && r.url().includes('/permissions') && r.request().method() === 'GET',
        ),
        roleItem.click(),
      ]);
    }
    await expect(roleItem).toHaveClass(/active/);
    return roleItem;
  }

  test('TC-ADM-E2E-021: Default State — 5 vai trò, 38 quyền gom nhóm, nút Lưu disabled & nút Khôi phục ẩn', async () => {
    await expect(page.locator('.rp-title-group h1')).toContainText('Quản lý Vai trò & Ma trận Phân quyền');
    await expect(page.locator('.rp-role-item')).toHaveCount(5);
    const total = await page.locator('.rp-perm-checkbox').count();
    expect(total).toBeGreaterThanOrEqual(30);
    await expect(page.locator('.rp-role-summary')).toContainText(`/ ${total} quyền`);
    await expect(page.locator('.rp-save-btn')).toBeDisabled();
    await expect(page.locator('.rp-tool-btn', { hasText: 'Khôi phục' })).toBeHidden();
    expect(pageErrors).toEqual([]);
  });

  test('TC-ADM-E2E-022: Chính tả danh sách Vai trò bên trái không chứa typo "VNBH"', async () => {
    const roleNames = await page.locator('.rp-role-name').allInnerTexts();
    if (roleNames.some((n) => n.includes('VNBH'))) {
      await saveEvidenceScreenshot(page, 'TC-ADM-E2E-022-role-name-typo-vnbh.png');
    }
    expect(
      roleNames.some((n) => n.includes('VNBH')),
      'Tên vai trò SALES trên Ma trận Phân quyền bị sai chính tả "VNBH" thay vì "NVBH"',
    ).toBe(false);
  });

  test('TC-ADM-E2E-023: Chuyển đổi liên tiếp các vai trò (ADMIN -> ACCOUNTANT -> DRIVER) đồng bộ bộ đếm & checkbox', async () => {
    const counts: Record<string, number> = {};
    for (const code of ['ADMIN', 'ACCOUNTANT', 'DRIVER']) {
      await selectRoleByCode(code);
      await expect(page.locator('.rp-save-btn')).toBeDisabled();
      const summaryNum = Number((await page.locator('.rp-role-summary strong').innerText()).trim());
      const checkedCount = await page.locator('.rp-perm-checkbox:checked').count();
      expect(summaryNum).toBe(checkedCount);
      counts[code] = checkedCount;
    }
    expect(counts.ADMIN).toBeGreaterThan(counts.DRIVER);
  });

  test('TC-ADM-E2E-024: Click vào text nhãn quyền (.rp-perm-name) bật/tắt checkbox & kích hoạt isDirty', async () => {
    await selectRoleByCode('DRIVER');
    const firstCard = page.locator('.rp-perm-card').first();
    const beforeChecked = await firstCard.locator('.rp-perm-checkbox').isChecked();

    await firstCard.locator('.rp-perm-name').click();
    expect(await firstCard.locator('.rp-perm-checkbox').isChecked()).toBe(!beforeChecked);
    await expect(page.locator('.rp-save-btn')).toBeEnabled();
    await expect(page.locator('.rp-tool-btn', { hasText: 'Khôi phục' })).toBeVisible();
  });

  test('TC-ADM-E2E-025: Nút "Chọn tất cả" (38/38) và "Bỏ chọn tất cả" (0/38)', async () => {
    const total = await page.locator('.rp-perm-checkbox').count();
    await page.locator('.rp-tool-btn', { hasText: /^Chọn tất cả$/ }).click();
    await expect(page.locator('.rp-role-summary strong')).toHaveText(String(total));

    await page.locator('.rp-tool-btn', { hasText: /^Bỏ chọn tất cả$/ }).click();
    await expect(page.locator('.rp-role-summary strong')).toHaveText('0');
  });

  test('TC-ADM-E2E-026: Nút "Chọn toàn bộ nhóm" <-> "Bỏ chọn nhóm" đồng bộ bộ đếm từng nhóm', async () => {
    const firstGroup = page.locator('.rp-resource-group').first();
    const groupSize = await firstGroup.locator('.rp-perm-checkbox').count();

    await firstGroup.locator('.rp-select-all-btn').click();
    await expect(firstGroup.locator('.rp-select-all-btn')).toContainText('Bỏ chọn nhóm');
    expect(await firstGroup.locator('.rp-perm-checkbox:checked').count()).toBe(groupSize);

    await firstGroup.locator('.rp-select-all-btn').click();
    await expect(firstGroup.locator('.rp-select-all-btn')).toContainText('Chọn toàn bộ nhóm');
    expect(await firstGroup.locator('.rp-perm-checkbox:checked').count()).toBe(0);
  });

  test('TC-ADM-E2E-027: Nút "Khôi phục" đưa toàn bộ quyền về trạng thái gốc & vô hiệu hóa nút Lưu', async () => {
    const resetBtn = page.locator('.rp-tool-btn', { hasText: 'Khôi phục' });
    await expect(resetBtn).toBeVisible();
    await resetBtn.click();
    await expect(page.locator('.rp-save-btn')).toBeDisabled();
    await expect(resetBtn).toBeHidden();
  });

  test('TC-ADM-E2E-028: Chuyển vai trò khi đang có thay đổi chưa lưu (isDirty=true) không trộn quyền giữa các vai trò', async () => {
    await selectRoleByCode('DRIVER');
    await page.locator('.rp-tool-btn', { hasText: /^Chọn tất cả$/ }).click();
    await expect(page.locator('.rp-save-btn')).toBeEnabled();

    await selectRoleByCode('ACCOUNTANT');
    await expect(page.locator('.rp-save-btn')).toBeDisabled();
    const total = await page.locator('.rp-perm-checkbox').count();
    const accCount = Number((await page.locator('.rp-role-summary strong').innerText()).trim());
    expect(accCount).toBeLessThan(total);
  });

  test('TC-ADM-E2E-029: Chống Double-Click & Lưu thành công (Mock PUT 200 delay 500ms)', async () => {
    let putCount = 0;
    await page.route('**/api/auth/roles/*/permissions', async (route) => {
      if (route.request().method() === 'PUT') {
        putCount += 1;
        await new Promise((r) => setTimeout(r, 500));
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Đã cập nhật quyền thành công' }),
        });
      } else {
        await route.continue();
      }
    });

    try {
      await selectRoleByCode('DRIVER');
      await page.locator('.rp-perm-card').first().click();
      const saveBtn = page.locator('.rp-save-btn');
      await saveBtn.click();
      await expect(saveBtn).toBeDisabled();
      await expect(saveBtn).toContainText('Đang lưu');
      await saveBtn.click({ force: true }).catch(() => {});

      await expect(page.locator('.rp-alert.success')).toContainText('Đã lưu cấu hình phân quyền thành công');
      await expect(saveBtn).toBeDisabled();
      expect(putCount).toBe(1);
    } finally {
      await page.unroute('**/api/auth/roles/*/permissions');
    }
  });

  test('TC-ADM-E2E-030: Lưu thất bại (Mock PUT 500) hiện alert lỗi & giữ nguyên trạng thái đang sửa', async () => {
    await page.route('**/api/auth/roles/*/permissions', async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Simulated Save 500' }),
        });
      } else {
        await route.continue();
      }
    });

    try {
      await page.locator('.rp-perm-card').first().click();
      const saveBtn = page.locator('.rp-save-btn');
      await saveBtn.click();
      await expect(page.locator('.rp-alert.error')).toBeVisible();
      await expect(saveBtn).toBeEnabled();
    } finally {
      await page.unroute('**/api/auth/roles/*/permissions');
    }
  });

  test('TC-ADM-E2E-031: Nhấn F5 (Refresh) khi đang sửa dở (isDirty=true) tải lại dữ liệu sạch từ Server', async () => {
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('.rp-role-item')).toHaveCount(5);
    await expect(page.locator('.rp-save-btn')).toBeDisabled();
  });
});
