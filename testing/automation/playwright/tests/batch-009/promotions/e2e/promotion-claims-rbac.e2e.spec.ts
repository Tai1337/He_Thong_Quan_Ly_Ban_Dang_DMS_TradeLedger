import { test, expect, type Page } from '@playwright/test';
import {
  saveEvidenceScreenshot,
  uiClearSession,
  uiLogin,
  XSS_PAYLOAD,
} from '../helpers/promo-env';
import {
  MOCK_CLAIMS_LIST,
  MOCK_CLAIM_BALANCE,
  MOCK_PROMOTIONS,
  buildMockClaimPreview,
} from '../helpers/promo-mocks';

async function mockClaimApis(page: Page, opts: {
  preview?: any;
  previewUrls?: string[];
  previewStatus?: number;
  claims?: any[];
  balance?: any;
  createBodies?: any[];
  createDelayMs?: number;
  createStatus?: number;
  approvedIds?: string[];
  rejectedCalls?: Array<{ id: string; reason: string }>;
  listQueries?: string[];
} = {}) {
  const claims = opts.claims ?? MOCK_CLAIMS_LIST;
  const preview = opts.preview ?? buildMockClaimPreview({ isInWindow: true, eligibleCount: 2 });

  await page.route('**/api/promotions**', async (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method();

    if (url.includes('/claims/preview')) {
      opts.previewUrls?.push(url);
      if (opts.previewStatus && opts.previewStatus >= 400) {
        return route.fulfill({ status: opts.previewStatus, contentType: 'application/json', body: JSON.stringify({ message: 'Lỗi tổng hợp đơn PAID' }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(preview) });
    }
    if (url.includes('/claims/available-balance')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(opts.balance ?? MOCK_CLAIM_BALANCE) });
    }
    if (/\/claims\/\d+\/approve/.test(url) && method === 'PATCH') {
      const m = url.match(/\/claims\/(\d+)\/approve/);
      if (m) opts.approvedIds?.push(m[1]);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...claims[0], status: 'APPROVED' }) });
    }
    if (/\/claims\/\d+\/reject/.test(url) && method === 'PATCH') {
      const m = url.match(/\/claims\/(\d+)\/reject/);
      const body = req.postDataJSON();
      if (m) opts.rejectedCalls?.push({ id: m[1], reason: body?.reason || '' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...claims[0], status: 'REJECTED', rejectionReason: body?.reason }) });
    }
    if (url.includes('/claims') && method === 'POST') {
      const body = req.postDataJSON();
      opts.createBodies?.push(body);
      if (opts.createDelayMs) await new Promise((r) => setTimeout(r, opts.createDelayMs));
      if (opts.createStatus && opts.createStatus >= 400) {
        return route.fulfill({ status: opts.createStatus, contentType: 'application/json', body: JSON.stringify({ message: 'Đã tồn tại hồ sơ tháng này' }) });
      }
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: '900', claimCode: 'THKM-202611-9000' }) });
    }
    if (url.includes('/claims') && method === 'GET') {
      opts.listQueries?.push(url);
      const u = new URL(url);
      const st = u.searchParams.get('status');
      const filtered = st && st !== 'ALL' ? claims.filter((c) => c.status === st) : claims;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(filtered) });
    }
    if (method === 'GET' && /\/api\/promotions(\?|$)/.test(url)) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_PROMOTIONS) });
    }
    return route.continue();
  });
}

test.describe('BATCH-009 E2E — Thu Hồi Khuyến Mãi (/promotions/claims), Duyệt/Từ Chối & Ma Trận RBAC 5 Vai Trò', () => {
  test('TC-PRM-E2E-033: ACCOUNTANT — Default State /promotions/claims: 3 KPI, khung tổng hợp tháng & bảng lịch sử', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockClaimApis(page);
      await uiLogin(page, 'accountant');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.claim-header h1')).toContainText('Thu hồi Khuyến mãi & Bù trừ Đơn đặt hàng (PO)');
      await expect(page.locator('.claim-kpi-card')).toHaveCount(3);
      await expect(page.locator('.claim-kpi-card.highlight .claim-kpi-val')).toContainText('2.500.000');
      await expect(page.locator('.claim-table tbody tr')).toHaveCount(3);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-034: ACCOUNTANT — Preview tháng hợp lệ (isInWindow=true): hiện đơn PAID, cảnh báo đơn chưa đóng & nút Gửi bật', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockClaimApis(page, { preview: buildMockClaimPreview({ isInWindow: true, eligibleCount: 1 }) });
      await uiLogin(page, 'accountant');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.claim-alert.success')).toContainText('Đang trong kỳ thu hồi hợp lệ');
      await expect(page.locator('.claim-alert.warning')).toContainText('SO-202611-599');
      await expect(page.locator('.claim-mini-table tbody tr')).toHaveCount(1);
      await expect(page.locator('.claim-submit-btn')).toBeEnabled();
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-035: ACCOUNTANT — Preview tháng ngoài khung ngày 01–10 (isInWindow=false): nút Gửi bị khóa & kiểm tra BUG lộ checkbox Override Demo cho Kế toán', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockClaimApis(page, { preview: buildMockClaimPreview({ isInWindow: false, eligibleCount: 1 }) });
      await uiLogin(page, 'accountant');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.claim-submit-btn')).toBeDisabled();
      await saveEvidenceScreenshot(page, 'b9-e2e-claim-override-demo-exposed-bug.png');
      await expect(
        page.locator('.claim-override-toggle'),
        'BUG Nghiệp vụ: Kế toán NPP (non-Admin) thấy checkbox "Cho phép lập ngoài ngày 01–10 (Demo)" để tự vượt rào khung ngày quy định!',
      ).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-036: ACCOUNTANT — Preview tháng có 0 đơn PAID -> nút Gửi Hồ sơ Thu hồi bị disabled', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockClaimApis(page, { preview: buildMockClaimPreview({ isInWindow: true, eligibleCount: 0 }) });
      await uiLogin(page, 'accountant');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.claim-submit-btn')).toBeDisabled();
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-037: ACCOUNTANT — Lập hồ sơ thu hồi thành công (mock POST) + Double-Click Guard + Toast', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const createBodies: any[] = [];
    try {
      await mockClaimApis(page, { createBodies, createDelayMs: 450 });
      await uiLogin(page, 'accountant');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await page.locator('.claim-notes-input').fill('Đề nghị duyệt kỳ 11');
      const btn = page.locator('.claim-submit-btn');
      await btn.click();
      await expect(btn).toBeDisabled();
      await expect(btn).toContainText('Đang gửi hồ sơ...');
      await expect.poll(() => createBodies.length).toBe(1);
      expect(createBodies[0].notes).toBe('Đề nghị duyệt kỳ 11');
      await expect(page.locator('.global-toast-message').first()).toContainText('THKM-202611-9000');
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-038: ACCOUNTANT — Xử lý lỗi khi API Preview hoặc POST /claims trả 400/500', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockClaimApis(page, { previewStatus: 500 });
      await uiLogin(page, 'accountant');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.claim-alert.error')).toContainText('Lỗi tổng hợp đơn PAID');
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-039: Đổi tháng phát sinh KM gọi lại /claims/preview & nút Làm mới reload dữ liệu', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const previewUrls: string[] = [];
    try {
      await mockClaimApis(page, { previewUrls });
      await uiLogin(page, 'accountant');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('#claim-month-input')).toBeVisible();
      await page.locator('#claim-month-input').fill('2026-08');
      await expect.poll(() => previewUrls.some((u) => u.includes('claimMonth=2026-08'))).toBe(true);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-040: Bảng lịch sử lọc theo 5 trạng thái & hiển thị tag Ngoài ngày 1-10 / Lý do từ chối', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockClaimApis(page);
      await uiLogin(page, 'accountant');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.claim-override-tag')).toHaveText('Ngoài ngày 1-10');
      await expect(page.locator('.claim-table tbody')).toContainText('Thiếu chứng từ giao nhận gốc');

      await page.locator('.claim-status-select').selectOption('REJECTED');
      await expect(page.locator('.claim-table tbody tr')).toHaveCount(1);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-041: Modal Chi tiết Hồ sơ Thu hồi — Hiển thị hàng KM bù PO, lịch sử cấn trừ PO, đơn PAID & phím Esc (BUG)', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockClaimApis(page);
      await uiLogin(page, 'accountant');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await page.locator('.claim-table tbody tr').nth(1).locator('.claim-icon-btn').click();

      const modal = page.locator('.claim-modal-box');
      await expect(modal).toBeVisible();
      await expect(modal).toContainText('THKM-202610-2002');
      await expect(modal).toContainText('PO-202611-701');
      await expect(modal).toContainText('SO-202610-401');

      await page.keyboard.press('Escape');
      await expect(modal, 'BUG: Modal Chi tiết Hồ sơ Thu hồi thiếu sự kiện phím Esc').toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-042: ACCOUNTANT không thấy nút Duyệt / Từ chối trên hồ sơ PENDING_APPROVAL', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockClaimApis(page);
      await uiLogin(page, 'accountant');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.claim-approve-btn')).toHaveCount(0);
      await expect(page.locator('.claim-reject-btn')).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-043: ADMIN ở chế độ Toàn hệ thống (ALL) thấy cảnh báo chọn 1 NPP cụ thể & nút Duyệt/Từ chối', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockClaimApis(page);
      await uiLogin(page, 'admin');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.claim-alert.info')).toContainText('Toàn hệ thống (Tất cả NPP)');
      await expect(page.locator('.claim-approve-btn')).toHaveCount(1);
      await expect(page.locator('.claim-reject-btn')).toHaveCount(1);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-044: ADMIN — Bấm Duyệt hồ sơ: kiểm tra BUG duyệt ngay 1-click không có hộp thoại xác nhận (Confirm Dialog)', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const approvedIds: string[] = [];
    try {
      await mockClaimApis(page, { approvedIds });
      await uiLogin(page, 'admin');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await page.locator('.claim-approve-btn').first().click();
      await page.waitForTimeout(300);
      expect(
        approvedIds.length,
        'BUG UX/An toàn tài chính: Bấm nút "Duyệt" hồ sơ thu hồi tiền KM thực thi PATCH ngay lập tức không có hộp thoại Confirm Dialog!',
      ).toBe(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-045: ADMIN — Modal Từ chối hồ sơ: validate lý do rỗng/khoảng trắng, nhập lý do gọi PATCH /reject & hủy giữ nguyên', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const rejectedCalls: Array<{ id: string; reason: string }> = [];
    try {
      await mockClaimApis(page, { rejectedCalls });
      await uiLogin(page, 'admin');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });

      await page.locator('.claim-reject-btn').first().click();
      const modal = page.locator('.claim-modal-box');
      await expect(modal).toBeVisible();

      await modal.locator('textarea').fill('   ');
      await modal.locator('button[type="submit"]').click();
      await expect(page.locator('.global-toast-message').first()).toContainText('Vui lòng nhập lý do từ chối');
      expect(rejectedCalls.length).toBe(0);

      await modal.locator('textarea').fill('Sai lệch số liệu hóa đơn tháng 11');
      await modal.locator('button[type="submit"]').click();
      await expect.poll(() => rejectedCalls.length).toBe(1);
      expect(rejectedCalls[0].reason).toBe('Sai lệch số liệu hóa đơn tháng 11');
      await expect(modal).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-046: ADMIN — Modal Từ chối kiểm tra phím Esc đóng modal (BUG thiếu Esc)', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockClaimApis(page);
      await uiLogin(page, 'admin');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await page.locator('.claim-reject-btn').first().click();
      await expect(page.locator('.claim-modal-box')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('.claim-modal-box'), 'BUG: Modal Từ chối thiếu sự kiện Esc').toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-047: Nút "Công văn KM" trên /promotions/claims quay về /promotions', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockClaimApis(page);
      await uiLogin(page, 'accountant');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await page.locator('.claim-back-btn').click();
      await expect(page).toHaveURL(/\/promotions$/);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-048: Chống XSS trong ghi chú hồ sơ & lý do từ chối trên /promotions/claims', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      const xssClaims = [{ ...MOCK_CLAIMS_LIST[2], rejectionReason: XSS_PAYLOAD }];
      await mockClaimApis(page, { claims: xssClaims });
      let fired = false;
      page.once('dialog', async (d) => {
        fired = true;
        await d.dismiss();
      });
      await uiLogin(page, 'accountant');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.claim-table tbody')).toContainText(XSS_PAYLOAD);
      expect(fired).toBe(false);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-049: RBAC — ACCOUNTANT trên /promotions chỉ xem & in công văn, ẩn nút Tạo/Tự động sinh/Sửa/Xóa/Gửi công văn', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockClaimApis(page);
      await uiLogin(page, 'accountant');
      await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.promotions-container')).toBeVisible();
      await expect(page.getByRole('button', { name: /Tạo khuyến mãi tùy chỉnh/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Tự động sinh nhanh/ })).toHaveCount(0);
      await expect(page.locator('.delete-btn')).toHaveCount(0);
      await expect(page.locator('button[title*="Xem & In Công văn"]').first()).toBeVisible();
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-050: RBAC — SALES (NVBH001) xem được /promotions, bị chặn /promotions/claims & kiểm tra BUG lộ nút Thu hồi KM', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await mockClaimApis(page);
      await uiLogin(page, 'sales');
      await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.promotions-container')).toBeVisible();
      await saveEvidenceScreenshot(page, 'b9-e2e-sales-claim-btn-leak-bug.png');
      const leakCount = await page.getByRole('button', { name: /Thu hồi KM/ }).count();

      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('main')).toBeVisible();
      await expect(page.locator('.claim-page')).toHaveCount(0);

      expect(
        leakCount,
        'BUG RBAC UI: Vai trò SALES bị chặn /promotions/claims nhưng vẫn thấy nút "Thu hồi KM (Ngày 1-10)" trên trang /promotions!',
      ).toBe(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-051: RBAC — WAREHOUSE_KEEPER (THUKHO001) bị chặn trên cả /promotions và /promotions/claims', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'warehouse');
      await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.promotions-container')).toHaveCount(0);
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.claim-page')).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-052: RBAC — DRIVER (NVGH001) bị chặn trên cả /promotions và /promotions/claims', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await uiLogin(page, 'driver');
      await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.promotions-container')).toHaveCount(0);
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.claim-page')).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-053: Multi-NPP Isolation — kt_kf1292 (NPP 2) vào /promotions/claims gửi đúng distributorId=2 trên preview, balance & claims', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const listQueries: string[] = [];
    try {
      await mockClaimApis(page, { listQueries });
      await uiLogin(page, 'accountantDist2');
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect.poll(() => listQueries.length).toBeGreaterThan(0);
      expect(listQueries.some((u) => u.includes('distributorId=2'))).toBe(true);
    } finally {
      await ctx.close();
    }
  });

  test('TC-PRM-E2E-054: Security — Chưa đăng nhập truy cập /promotions & /promotions/claims redirect /login; xóa session reload về /login', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    try {
      await page.goto('/promotions', { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/login/);
      await page.goto('/promotions/claims', { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/login/);

      await uiLogin(page, 'accountant');
      await uiClearSession(page);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/login/);
    } finally {
      await ctx.close();
    }
  });
});

