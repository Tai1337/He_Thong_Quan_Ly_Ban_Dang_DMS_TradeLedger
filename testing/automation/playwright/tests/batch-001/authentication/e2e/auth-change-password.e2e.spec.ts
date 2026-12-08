import { test, expect, Page } from '@playwright/test';
import { getRoleAccounts, screenshotPath } from '../helpers/auth-env';

async function openChangePasswordModal(page: Page) {
  const modal = page.locator('.dms-profile-modal', { hasText: 'ĐỔI MẬT KHẨU CÁ NHÂN' });
  if (await modal.isVisible().catch(() => false)) return modal;
  await page.locator('.dms-user-trigger').click();
  await page.getByRole('button', { name: /Đổi mật khẩu/i }).click();
  await expect(modal).toBeVisible();
  return modal;
}

async function resetModalInputs(page: Page) {
  const modal = await openChangePasswordModal(page);
  const inputs = modal.locator('input[type="password"]');
  await inputs.nth(0).fill('');
  await inputs.nth(1).fill('');
  await inputs.nth(2).fill('');
  return { modal, inputs };
}

test.describe('BATCH-001 E2E | Modal Đổi mật khẩu — Decision Table 3x3+ & Checklist Web (18 TCs)', () => {
  let sharedPage: Page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    sharedPage = await context.newPage();
    const driver = getRoleAccounts().DRIVER;
    await sharedPage.goto('/login', { waitUntil: 'networkidle' });
    await sharedPage.getByPlaceholder('Ví dụ: admin hoặc user@npp.com').fill(driver.username);
    await sharedPage.getByPlaceholder('Nhập mật khẩu của bạn').fill(driver.password);
    await sharedPage.getByRole('button', { name: /Đăng nhập vào hệ thống/i }).click();
    await sharedPage.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 30_000 });
  });

  test.afterAll(async () => {
    await sharedPage?.context().close();
  });

  test('[TC-AUTH-E2E-025] Trạng thái mặc định Modal Đổi mật khẩu: tiêu đề, 3 dấu *, 3 ô password ẩn trống', async () => {
    const modal = await openChangePasswordModal(sharedPage);
    await expect(modal).toContainText('ĐỔI MẬT KHẨU CÁ NHÂN');

    const labels = modal.locator('.dms-form-field label');
    await expect(labels).toHaveCount(3);
    for (let i = 0; i < 3; i += 1) {
      await expect(labels.nth(i)).toContainText('*');
    }

    const inputs = modal.locator('input[type="password"]');
    await expect(inputs).toHaveCount(3);
    for (let i = 0; i < 3; i += 1) {
      await expect(inputs.nth(i)).toHaveValue('');
    }
    await expect(modal.getByRole('button', { name: 'Hủy' })).toBeEnabled();
    await expect(modal.getByRole('button', { name: /Cập nhật mật khẩu/i })).toBeEnabled();
  });

  test('[TC-AUTH-E2E-026] Accessibility Modal Đổi mật khẩu: kiểm tra <label htmlFor> gắn với 3 ô input', async () => {
    const modal = await openChangePasswordModal(sharedPage);
    const boundCount = await modal.locator('label[for]').count();
    if (boundCount < 3) {
      await sharedPage.screenshot({
        path: screenshotPath('BUG-TC-AUTH-E2E-026-changepass-label-binding.png'),
        fullPage: true,
      });
    }
    expect(boundCount, '3 thẻ <label> trong Modal Đổi mật khẩu thiếu thuộc tính htmlFor/id').toBe(3);
  });

  // --- DECISION TABLE NHÓM 1: BỎ TRỐNG CÁC TRƯỜNG BẮT BUỘC (4 ca) ---
  const emptyMatrix = [
    {
      id: 'TC-AUTH-E2E-027',
      desc: 'Decision Table [1/12]: Rỗng MK hiện tại + MK mới hợp lệ + Xác nhận khớp',
      oldP: '',
      newP: 'NewPass123',
      confP: 'NewPass123',
      invalidIdx: 0,
    },
    {
      id: 'TC-AUTH-E2E-028',
      desc: 'Decision Table [2/12]: MK hiện tại đúng + Rỗng MK mới + Rỗng Xác nhận',
      oldP: '123456',
      newP: '',
      confP: '',
      invalidIdx: 1,
    },
    {
      id: 'TC-AUTH-E2E-029',
      desc: 'Decision Table [3/12]: MK hiện tại đúng + MK mới hợp lệ + Rỗng Xác nhận',
      oldP: '123456',
      newP: 'NewPass123',
      confP: '',
      invalidIdx: 2,
    },
    {
      id: 'TC-AUTH-E2E-030',
      desc: 'Decision Table [4/12]: Rỗng MK hiện tại + MK mới hợp lệ + Xác nhận sai',
      oldP: '',
      newP: 'NewPass123',
      confP: 'DiffPass123',
      invalidIdx: 0,
    },
  ];

  for (const row of emptyMatrix) {
    test(`[${row.id}] ${row.desc}`, async () => {
      let apiCalled = false;
      const listener = (req: any) => {
        if (req.url().includes('/change-password')) apiCalled = true;
      };
      sharedPage.on('request', listener);
      try {
        const { modal, inputs } = await resetModalInputs(sharedPage);
        await inputs.nth(0).fill(row.oldP);
        await inputs.nth(1).fill(row.newP);
        await inputs.nth(2).fill(row.confP);
        await modal.getByRole('button', { name: /Cập nhật mật khẩu/i }).click();

        const isValid = await inputs.nth(row.invalidIdx).evaluate((el: HTMLInputElement) => el.checkValidity());
        expect(isValid).toBe(false);
        expect(apiCalled, 'Thiếu trường bắt buộc không được gọi API').toBe(false);
      } finally {
        sharedPage.off('request', listener);
      }
    });
  }

  // --- DECISION TABLE NHÓM 2: TỔ HỢP MISMATCH & BIÊN ĐỘ DÀI < 6 (5 ca) ---
  const clientValidationMatrix = [
    {
      id: 'TC-AUTH-E2E-031',
      desc: 'Decision Table [5/12]: MK hiện tại sai + MK mới hợp lệ + Xác nhận không khớp',
      oldP: 'wrong_old_pass',
      newP: 'NewPass123',
      confP: 'DiffPass123',
      expectedError: 'Mật khẩu xác nhận không khớp',
    },
    {
      id: 'TC-AUTH-E2E-032',
      desc: 'Decision Table [6/12]: MK hiện tại đúng + MK mới hợp lệ + Xác nhận không khớp',
      oldP: '123456',
      newP: 'NewPass123',
      confP: 'DiffPass123',
      expectedError: 'Mật khẩu xác nhận không khớp',
    },
    {
      id: 'TC-AUTH-E2E-033',
      desc: 'Decision Table [7/12]: MK hiện tại sai + MK mới ngắn (5 ký tự) + Xác nhận khớp ngắn',
      oldP: 'wrong_old_pass',
      newP: '12345',
      confP: '12345',
      expectedError: 'Mật khẩu mới phải có ít nhất 6 ký tự',
    },
    {
      id: 'TC-AUTH-E2E-034',
      desc: 'Decision Table [8/12]: MK hiện tại đúng + MK mới ngắn (5 ký tự) + Xác nhận khớp ngắn',
      oldP: '123456',
      newP: '12345',
      confP: '12345',
      expectedError: 'Mật khẩu mới phải có ít nhất 6 ký tự',
    },
    {
      id: 'TC-AUTH-E2E-035',
      desc: 'Decision Table [9/12]: MK hiện tại đúng + MK mới ngắn (5 ký tự) + Xác nhận không khớp',
      oldP: '123456',
      newP: '12345',
      confP: '54321',
      expectedError: 'Mật khẩu xác nhận không khớp',
    },
  ];

  for (const row of clientValidationMatrix) {
    test(`[${row.id}] ${row.desc}`, async () => {
      let apiCalled = false;
      const listener = (req: any) => {
        if (req.url().includes('/change-password')) apiCalled = true;
      };
      sharedPage.on('request', listener);
      try {
        const { modal, inputs } = await resetModalInputs(sharedPage);
        await inputs.nth(0).fill(row.oldP);
        await inputs.nth(1).fill(row.newP);
        await inputs.nth(2).fill(row.confP);
        await modal.getByRole('button', { name: /Cập nhật mật khẩu/i }).click();

        await expect(modal.locator('.dms-pass-alert.error')).toContainText(row.expectedError);
        expect(apiCalled, 'Lỗi validation client không được gọi API').toBe(false);
      } finally {
        sharedPage.off('request', listener);
      }
    });
  }

  test('[TC-AUTH-E2E-036] Decision Table [10/12]: MK hiện tại sai + MK mới hợp lệ + Xác nhận khớp (API thật Staging, KHÔNG logout)', async () => {
    const { modal, inputs } = await resetModalInputs(sharedPage);
    await inputs.nth(0).fill('wrong_old_pass_qa_999');
    await inputs.nth(1).fill('TempPass123');
    await inputs.nth(2).fill('TempPass123');

    const resPromise = sharedPage.waitForResponse(
      (res) => res.url().includes('/change-password') && res.request().method() === 'POST',
    );
    await modal.getByRole('button', { name: /Cập nhật mật khẩu/i }).click();
    await resPromise;
    await sharedPage.waitForTimeout(1200);

    const redirected = sharedPage.url().includes('/login');
    if (redirected) {
      await sharedPage.screenshot({
        path: screenshotPath('BUG-TC-AUTH-E2E-036-wrong-old-pass-logout.png'),
        fullPage: true,
      });
      // Đăng nhập lại để các ca serial phía sau chạy độc lập sạch sẽ
      const driver = getRoleAccounts().DRIVER;
      await sharedPage.getByPlaceholder('Ví dụ: admin hoặc user@npp.com').fill(driver.username);
      await sharedPage.getByPlaceholder('Nhập mật khẩu của bạn').fill(driver.password);
      await sharedPage.getByRole('button', { name: /Đăng nhập vào hệ thống/i }).click();
      await sharedPage.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 30_000 });
    }
    expect(redirected, 'Nhập sai mật khẩu hiện tại đã gây đăng xuất cưỡng bức về /login').toBe(false);
    await expect(modal.locator('.dms-pass-alert.error')).toContainText(/Mật khẩu hiện tại không chính xác/i);
  });

  test('[TC-AUTH-E2E-037] Decision Table [11/12]: MK mới toàn khoảng trắng (6 spaces) phải bị chặn ngay ở client', async () => {
    let apiSent = false;
    await sharedPage.route('**/api/auth/change-password', async (route) => {
      apiSent = true;
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Blocked by safety mock' }),
      });
    });

    try {
      const { modal, inputs } = await resetModalInputs(sharedPage);
      await inputs.nth(0).fill('123456');
      await inputs.nth(1).fill('      ');
      await inputs.nth(2).fill('      ');
      await modal.getByRole('button', { name: /Cập nhật mật khẩu/i }).click();
      await sharedPage.waitForTimeout(400);

      if (apiSent) {
        await sharedPage.screenshot({
          path: screenshotPath('BUG-TC-AUTH-E2E-037-whitespace-newpass.png'),
          fullPage: true,
        });
      }
      expect(apiSent, 'Mật khẩu mới toàn khoảng trắng ("      ") đã lọt qua validation client và gọi API').toBe(false);
    } finally {
      await sharedPage.unroute('**/api/auth/change-password');
    }
  });

  test('[TC-AUTH-E2E-038] Decision Table [12/12]: MK mới trùng hệt MK hiện tại phải bị chặn ở client', async () => {
    let apiSent = false;
    await sharedPage.route('**/api/auth/change-password', async (route) => {
      apiSent = true;
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Blocked by safety mock' }),
      });
    });

    try {
      const { modal, inputs } = await resetModalInputs(sharedPage);
      await inputs.nth(0).fill('123456');
      await inputs.nth(1).fill('123456');
      await inputs.nth(2).fill('123456');
      await modal.getByRole('button', { name: /Cập nhật mật khẩu/i }).click();
      await sharedPage.waitForTimeout(400);

      if (apiSent) {
        await sharedPage.screenshot({
          path: screenshotPath('BUG-TC-AUTH-E2E-038-same-old-new-pass.png'),
          fullPage: true,
        });
      }
      expect(apiSent, 'Mật khẩu mới trùng mật khẩu hiện tại không được chặn ở client trước khi gửi API').toBe(false);
    } finally {
      await sharedPage.unroute('**/api/auth/change-password');
    }
  });

  test('[TC-AUTH-E2E-039] Đổi mật khẩu thành công (Mock 200 delay 500ms): Loading chống Double-Click + Toast thành công', async () => {
    let reqCount = 0;
    let payload: any = null;
    await sharedPage.route('**/api/auth/change-password', async (route) => {
      reqCount += 1;
      payload = route.request().postDataJSON();
      await new Promise((r) => setTimeout(r, 500));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Đổi mật khẩu thành công!' }),
      });
    });

    try {
      const { modal, inputs } = await resetModalInputs(sharedPage);
      await inputs.nth(0).fill('123456');
      await inputs.nth(1).fill('NewPass@2026');
      await inputs.nth(2).fill('NewPass@2026');

      const submitBtn = modal.getByRole('button', { name: /Cập nhật mật khẩu|Đang lưu/i });
      await submitBtn.click();
      await expect(submitBtn).toBeDisabled();
      await expect(submitBtn).toContainText('Đang lưu');
      await submitBtn.click({ force: true }).catch(() => {});

      await expect(modal.locator('.dms-pass-alert.success')).toContainText('Đổi mật khẩu thành công');
      expect(reqCount).toBe(1);
      expect(payload).toMatchObject({ oldPassword: '123456', newPassword: 'NewPass@2026' });

      // Đợi modal tự đóng sau 1.8s
      await expect(modal).toBeHidden({ timeout: 5000 });
    } finally {
      await sharedPage.unroute('**/api/auth/change-password');
    }
  });

  test('[TC-AUTH-E2E-040] Error Handling HTTP 500 khi Đổi mật khẩu: hiện lỗi trong modal & mở khóa nút bấm lại', async () => {
    await sharedPage.route('**/api/auth/change-password', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Lỗi máy chủ đổi mật khẩu (Mock 500)' }),
      });
    });

    try {
      const { modal, inputs } = await resetModalInputs(sharedPage);
      await inputs.nth(0).fill('123456');
      await inputs.nth(1).fill('NewPass@2026');
      await inputs.nth(2).fill('NewPass@2026');
      const submitBtn = modal.getByRole('button', { name: /Cập nhật mật khẩu/i });
      await submitBtn.click();

      await expect(modal.locator('.dms-pass-alert.error')).toBeVisible();
      await expect(submitBtn).toBeEnabled();
    } finally {
      await sharedPage.unroute('**/api/auth/change-password');
    }
  });

  test('[TC-AUTH-E2E-041] Điều hướng bàn phím Tab qua 3 ô input và đóng Modal Đổi mật khẩu bằng phím Esc', async () => {
    const { modal, inputs } = await resetModalInputs(sharedPage);
    await inputs.nth(0).focus();
    await expect(inputs.nth(0)).toBeFocused();
    await sharedPage.keyboard.press('Tab');
    await expect(inputs.nth(1)).toBeFocused();
    await sharedPage.keyboard.press('Tab');
    await expect(inputs.nth(2)).toBeFocused();

    await sharedPage.keyboard.press('Escape');
    await expect(modal).toBeHidden();
  });

  test('[TC-AUTH-E2E-042] State Hygiene: Đóng Modal Đổi mật khẩu bằng Hủy rồi mở lại phải xóa sạch input & alert cũ', async () => {
    const { modal, inputs } = await resetModalInputs(sharedPage);
    await inputs.nth(0).fill('stale_old');
    await inputs.nth(1).fill('NewPass123');
    await inputs.nth(2).fill('Mismatch123');
    await modal.getByRole('button', { name: /Cập nhật mật khẩu/i }).click();
    await expect(modal.locator('.dms-pass-alert.error')).toBeVisible();

    // Đóng bằng nút Hủy và mở lại
    await modal.getByRole('button', { name: 'Hủy' }).click();
    await expect(modal).toBeHidden();

    const reopened = await openChangePasswordModal(sharedPage);
    const oldVal = await reopened.locator('input[type="password"]').nth(0).inputValue();
    const alertStillVisible = await reopened.locator('.dms-pass-alert').isVisible().catch(() => false);

    if (oldVal !== '' || alertStillVisible) {
      await sharedPage.screenshot({
        path: screenshotPath('BUG-TC-AUTH-E2E-042-changepass-stale-state.png'),
        fullPage: true,
      });
    }
    expect(oldVal, 'Đóng modal bằng Hủy rồi mở lại vẫn giữ nguyên giá trị mật khẩu cũ đã nhập').toBe('');
    expect(alertStillVisible, 'Đóng modal bằng Hủy rồi mở lại vẫn dính thông báo lỗi cũ').toBe(false);
  });
});

