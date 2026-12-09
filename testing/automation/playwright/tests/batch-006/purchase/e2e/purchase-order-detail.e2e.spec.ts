import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { saveEvidenceScreenshot, uiLogin, XSS_PAYLOAD } from '../helpers/po-env';
import { makePo } from '../helpers/po-mocks';

test.describe('BATCH-006 E2E — Chi Tiết Đơn Đặt Hàng Mua (/purchase/purchase-orders/:id)', () => {
  let ctx: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    ctx = await browser.newContext();
    page = await ctx.newPage();
    await uiLogin(page, 'accountant');
  });

  test.afterEach(async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test.afterAll(async () => {
    await ctx.close();
  });

  async function openMockDetail(targetPage: Page, poData: Record<string, unknown>, id = '901') {
    await targetPage.route(new RegExp(`/api/purchase-orders/${id}(\\?|$)`), (r) => {
      if (r.request().method() === 'GET') {
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(poData) });
      }
      return r.continue();
    });
    await targetPage.goto(`/purchase/purchase-orders/${id}`, { waitUntil: 'domcontentloaded' });
    await expect(targetPage.locator('.erp-doc-page')).toBeVisible({ timeout: 20_000 });
    await expect(targetPage.locator('.erp-doc-loading')).toHaveCount(0, { timeout: 15_000 });
  }

  test('TC-PO-E2E-049: Trạng thái mặc định trang chi tiết (header, 4 accordion mở sẵn, bảng dòng hàng, sidebar)', async () => {
    await openMockDetail(page, makePo({ id: '901', poCode: 'PO-202612-DRAFT', status: 'DRAFT' }));
    await expect(page.locator('.erp-sidebar-doc-code')).toContainText('PO-202612-DRAFT');
    await expect(page.locator('.erp-accordion-card.expanded')).toHaveCount(4);
    await expect(page.locator('table.erp-data-table tbody tr')).toHaveCount(2);
    await expect(page.locator('.erp-doc-sidebar')).toContainText('285 kg');
  });

  test('TC-PO-E2E-050: Đóng/mở 4 Accordion trên trang chi tiết', async () => {
    await openMockDetail(page, makePo({ id: '901', status: 'DRAFT' }));
    const headers = page.locator('.erp-accordion-header');
    await headers.nth(0).click();
    await expect(page.locator('.erp-accordion-card.expanded')).toHaveCount(3);
    await headers.nth(0).click();
    await expect(page.locator('.erp-accordion-card.expanded')).toHaveCount(4);
  });

  test('TC-PO-E2E-051: Hiển thị khấu trừ thu hồi KM & dòng Bằng chữ tiếng Việt ở footer bảng', async () => {
    await openMockDetail(page, makePo({ id: '901', status: 'WAITING_RECEIVE' }));
    await expect(page.locator('table.erp-data-table tbody')).toContainText('Bù trừ hàng KM: -2 Thùng');
    await expect(page.locator('table.erp-data-table tfoot')).toContainText('-720.000 đ');
    await expect(page.locator('table.erp-data-table tfoot')).toContainText('-500.000 đ');
    await expect(page.locator('table.erp-data-table tfoot')).toContainText('8.180.000 đ');
    await expect(page.locator('table.erp-data-table tfoot')).toContainText('Bằng chữ:');
  });

  test('TC-PO-E2E-052: Trạng thái DRAFT — hiển thị đúng nút Chỉnh sửa, Gửi Admin duyệt đặt, Hủy đơn, Nhân bản, In', async () => {
    await openMockDetail(page, makePo({ id: '901', status: 'DRAFT' }));
    await expect(page.getByRole('button', { name: 'Chỉnh sửa' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Gửi Admin duyệt đặt/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hủy đơn' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Nhận hàng nhập kho/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Phê duyệt & Đặt hàng/ })).toHaveCount(0);
  });

  test('TC-PO-E2E-053: Trạng thái PENDING_APPROVAL — ACCOUNTANT ẩn nút Duyệt/Không duyệt; ADMIN thấy đầy đủ', async ({ browser }) => {
    await openMockDetail(page, makePo({ id: '902', status: 'PENDING_APPROVAL' }), '902');
    await expect(page.getByRole('button', { name: /Phê duyệt & Đặt hàng/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Không duyệt/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Hủy đơn' })).toBeVisible();

    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await uiLogin(adminPage, 'admin');
      await openMockDetail(adminPage, makePo({ id: '902', status: 'PENDING_APPROVAL' }), '902');
      await expect(adminPage.getByRole('button', { name: /Phê duyệt & Đặt hàng/ })).toBeVisible();
      await expect(adminPage.getByRole('button', { name: /Không duyệt/ })).toBeVisible();
    } finally {
      await adminCtx.close();
    }
  });

  test('TC-PO-E2E-054: Trạng thái WAITING_RECEIVE — hiện Nhận hàng nhập kho & Hủy đơn, ẩn Chỉnh sửa', async () => {
    await openMockDetail(page, makePo({ id: '903', status: 'WAITING_RECEIVE' }), '903');
    await expect(page.getByRole('button', { name: /Nhận hàng nhập kho/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hủy đơn' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Chỉnh sửa' })).toHaveCount(0);
  });

  test('TC-PO-E2E-055: Trạng thái PARTIALLY_RECEIVED — hiện Tiếp tục nhận đợt tiếp & Đóng đơn thiếu, ẩn Hủy đơn', async () => {
    await openMockDetail(page, makePo({ id: '904', status: 'PARTIALLY_RECEIVED' }), '904');
    await expect(page.getByRole('button', { name: /Tiếp tục nhận đợt tiếp/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Đóng đơn thiếu/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hủy đơn' })).toHaveCount(0);
  });

  test('TC-PO-E2E-056: Trạng thái REJECTED — hiện banner đỏ lý do từ chối + tên Admin & nút Gửi Admin duyệt lại', async () => {
    await openMockDetail(page, makePo({ id: '906', status: 'REJECTED' }), '906');
    await expect(page.locator('.erp-doc-page')).toContainText('Đơn PO không được Admin duyệt');
    await expect(page.locator('.erp-doc-page')).toContainText('Vượt định mức nhập hàng tháng 12');
    await expect(page.getByRole('button', { name: /Gửi Admin duyệt lại/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Chỉnh sửa' })).toBeVisible();
  });

  test('TC-PO-E2E-057: Trạng thái COMPLETED & CANCELLED — hiện lý do & ẩn toàn bộ nút mutation', async () => {
    await openMockDetail(page, makePo({ id: '905', status: 'COMPLETED', closeReason: 'Đóng thiếu đợt 2' }), '905');
    await expect(page.locator('.erp-doc-page')).toContainText('Đóng thiếu đợt 2');
    await expect(page.getByRole('button', { name: 'Hủy đơn' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Nhận hàng/ })).toHaveCount(0);

    await openMockDetail(page, makePo({ id: '907', status: 'CANCELLED' }), '907');
    await expect(page.locator('.erp-doc-page')).toContainText('NCC báo hết hàng đợt này');
    await expect(page.getByRole('button', { name: 'Chỉnh sửa' })).toHaveCount(0);
  });

  test('TC-PO-E2E-058: Gửi duyệt từ trang chi tiết (DRAFT) — ConfirmDialog Hủy bỏ vs Gửi duyệt (mock PATCH /send)', async () => {
    let sendCalls = 0;
    await openMockDetail(page, makePo({ id: '901', status: 'DRAFT' }));
    await page.route('**/api/purchase-orders/901/send**', (r) => {
      sendCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '901', status: 'PENDING_APPROVAL' })) });
    });

    await page.getByRole('button', { name: /Gửi Admin duyệt đặt/ }).click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
    expect(sendCalls).toBe(0);

    await page.getByRole('button', { name: /Gửi Admin duyệt đặt/ }).click();
    await page.locator('.global-confirm-footer').getByRole('button', { name: 'Gửi duyệt', exact: true }).click();
    await expect(page.locator('.global-toast-message').filter({ hasText: /Đã gửi đơn PO/ }).first()).toBeVisible({ timeout: 6_000 });
    expect(sendCalls).toBe(1);
  });

  test('TC-PO-E2E-059: ADMIN Phê duyệt từ trang chi tiết (PENDING_APPROVAL) — ConfirmDialog Hủy bỏ vs Phê duyệt', async ({ browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await uiLogin(adminPage, 'admin');
      let approveCalls = 0;
      await openMockDetail(adminPage, makePo({ id: '902', status: 'PENDING_APPROVAL' }), '902');
      await adminPage.route('**/api/purchase-orders/902/approve**', (r) => {
        approveCalls++;
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '902', status: 'WAITING_RECEIVE' })) });
      });

      await adminPage.getByRole('button', { name: /Phê duyệt & Đặt hàng/ }).click();
      await adminPage.locator('.global-confirm-footer').getByRole('button', { name: 'Hủy bỏ', exact: true }).click();
      expect(approveCalls).toBe(0);

      await adminPage.getByRole('button', { name: /Phê duyệt & Đặt hàng/ }).click();
      await adminPage.locator('.global-confirm-footer').getByRole('button', { name: 'Phê duyệt & Đặt hàng', exact: true }).click();
      await expect(adminPage.locator('.global-toast-message').filter({ hasText: /Đã phê duyệt đơn PO/ }).first()).toBeVisible({ timeout: 6_000 });
      expect(approveCalls).toBe(1);
    } finally {
      await adminCtx.close();
    }
  });

  test('TC-PO-E2E-060: ADMIN Không duyệt (REJECT) từ trang chi tiết qua CancelCloseModal', async ({ browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await uiLogin(adminPage, 'admin');
      let rejectCalls = 0;
      await openMockDetail(adminPage, makePo({ id: '902', status: 'PENDING_APPROVAL' }), '902');
      await adminPage.route('**/api/purchase-orders/902/reject**', (r) => {
        rejectCalls++;
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '902', status: 'REJECTED' })) });
      });

      await adminPage.getByRole('button', { name: /Không duyệt/ }).click();
      const modal = adminPage.locator('.reason-modal-container');
      await modal.locator('textarea').fill('Đề nghị giảm 50% số lượng đặt');
      await modal.getByRole('button', { name: /Xác nhận Không duyệt/ }).click();
      await expect(modal).toBeHidden({ timeout: 5_000 });
      expect(rejectCalls).toBe(1);
    } finally {
      await adminCtx.close();
    }
  });

  test('TC-PO-E2E-061: Hủy đơn (CANCEL) & Đóng đơn thiếu (CLOSE) từ trang chi tiết qua CancelCloseModal', async () => {
    let cancelCalls = 0;
    let closeCalls = 0;
    await openMockDetail(page, makePo({ id: '901', status: 'DRAFT' }), '901');
    await page.route('**/api/purchase-orders/901/cancel**', (r) => {
      cancelCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '901', status: 'CANCELLED' })) });
    });
    await page.getByRole('button', { name: 'Hủy đơn' }).click();
    await page.locator('.reason-modal-container textarea').fill('Hủy từ trang chi tiết');
    await page.locator('.reason-modal-container').getByRole('button', { name: /Xác nhận Huỷ đơn/ }).click();
    await expect(page.locator('.reason-modal-container')).toBeHidden({ timeout: 5_000 });
    expect(cancelCalls).toBe(1);

    await openMockDetail(page, makePo({ id: '904', status: 'PARTIALLY_RECEIVED' }), '904');
    await page.route('**/api/purchase-orders/904/close-partial**', (r) => {
      closeCalls++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makePo({ id: '904', status: 'COMPLETED' })) });
    });
    await page.getByRole('button', { name: /Đóng đơn thiếu/ }).click();
    await page.locator('.reason-modal-container textarea').fill('Đóng thiếu từ trang chi tiết');
    await page.locator('.reason-modal-container').getByRole('button', { name: /Xác nhận Đóng đơn/ }).click();
    await expect(page.locator('.reason-modal-container')).toBeHidden({ timeout: 5_000 });
    expect(closeCalls).toBe(1);
  });

  test('TC-PO-E2E-062: Tab Liên kết (Connections) hiển thị Chuyến xe INBOUND & bảng Giao dịch nhập kho (IN)', async () => {
    await openMockDetail(page, makePo({ id: '904', status: 'PARTIALLY_RECEIVED' }), '904');
    await page.getByRole('button', { name: /Liên kết/ }).click();
    await expect(page.locator('.erp-connections-view')).toContainText('TRIP-IN-20261209-7001');
    await expect(page.locator('.erp-connections-view')).toContainText('TXN-IN-20261209-801001');
    await expect(page.locator('.erp-connections-view')).toContainText('LOT-NUOC-20261209');
  });

  test('TC-PO-E2E-063: Nút Nhân bản, Chỉnh sửa & Nhận hàng từ trang chi tiết điều hướng đúng URL', async () => {
    await openMockDetail(page, makePo({ id: '901', status: 'DRAFT' }), '901');
    await page.getByRole('button', { name: /Nhân bản/ }).click();
    await expect(page).toHaveURL(/\/purchase\/purchase-orders\/create\?duplicateFrom=901/);

    await openMockDetail(page, makePo({ id: '901', status: 'DRAFT' }), '901');
    await page.getByRole('button', { name: 'Chỉnh sửa' }).click();
    await expect(page).toHaveURL(/\/purchase\/purchase-orders\/901\/edit/);

    await openMockDetail(page, makePo({ id: '903', status: 'WAITING_RECEIVE' }), '903');
    await page.getByRole('button', { name: /Nhận hàng nhập kho/ }).click();
    await expect(page).toHaveURL(/\/purchase\/purchase-orders\/903\/receive/);
  });

  test('TC-PO-E2E-064: Nút In chứng từ mở PrintPurchaseOrderModal & nút Yêu thích (Heart) toggle', async () => {
    await openMockDetail(page, makePo({ id: '901', status: 'DRAFT' }), '901');
    await page.getByRole('button', { name: /In chứng từ/ }).first().click();
    await expect(page.locator('#po-printable-sheet')).toBeVisible();
    await page.locator('.btn-print-close').click();

    const favBtn = page.locator('button[title="Đánh dấu yêu thích"]');
    await expect(favBtn).not.toHaveClass(/favorite/);
    await favBtn.click();
    await expect(favBtn).toHaveClass(/favorite/);
  });

  test('TC-PO-E2E-065: Nút Sao chép liên kết trên sidebar hiển thị toast thành công', async () => {
    await openMockDetail(page, makePo({ id: '901', status: 'DRAFT' }), '901');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.resolve() },
        configurable: true,
      });
    });
    await page.locator('.erp-sidebar-action-item', { hasText: 'Sao chép liên kết' }).click();
    await expect(page.locator('.global-toast-message').filter({ hasText: /Đã sao chép liên kết/ }).first()).toBeVisible({ timeout: 5_000 });
  });

  test('TC-PO-E2E-066: Khung Bình luận — nút Gửi disabled khi rỗng, gửi hợp lệ hiện bubble & chống XSS', async () => {
    await openMockDetail(page, makePo({ id: '901', status: 'DRAFT' }), '901');
    const sendBtn = page.locator('.erp-comment-btn');
    await expect(sendBtn).toBeDisabled();

    let xssFired = false;
    const onDialog = () => { xssFired = true; };
    page.on('dialog', onDialog);
    try {
      await page.locator('.erp-comment-input').fill(XSS_PAYLOAD);
      await expect(sendBtn).toBeEnabled();
      await sendBtn.click();
      await expect(page.locator('.erp-comment-bubble')).toHaveCount(1);
      await expect(page.locator('.erp-comment-text').first()).toContainText("<script>alert('xss-po')</script>");
      expect(xssFired).toBe(false);
    } finally {
      page.off('dialog', onDialog);
    }
  });

  test('TC-PO-E2E-067: Khung Bình luận — ACCOUNTANT bình luận KHÔNG được hardcode tác giả "Administrator"', async () => {
    await openMockDetail(page, makePo({ id: '901', status: 'DRAFT' }), '901');
    await page.locator('.erp-comment-input').fill('Kế toán NPP ghi chú giao hàng');
    await page.locator('.erp-comment-btn').click();
    const author = (await page.locator('.erp-comment-meta strong').first().textContent()) || '';
    await saveEvidenceScreenshot(page, 'b6-e2e-detail-comment-hardcoded-admin-bug.png');
    expect(
      author.trim(),
      'PurchaseOrderDetail.jsx:141 hardcode author="Administrator" kể cả khi tài khoản đang đăng nhập là ACCOUNTANT!',
    ).not.toBe('Administrator');
  });

  test('TC-PO-E2E-068: Đồng nhất tiếng Việt trên trang chi tiết (KHÔNG trộn "Printing Settings & Additional Info" / "created this document")', async () => {
    await openMockDetail(page, makePo({ id: '901', status: 'DRAFT' }), '901');
    const bodyText = (await page.locator('.erp-doc-page').textContent()) || '';
    expect(
      bodyText,
      'PurchaseOrderDetail.jsx trộn nhãn tiếng Anh chưa Việt hóa ("Printing Settings & Additional Info" / "created this document")!',
    ).not.toContain('Printing Settings & Additional Info');
  });

  test('TC-PO-E2E-069: Timeline Lịch sử xử lý chứng từ hiển thị đầy đủ các bản ghi statusHistory', async () => {
    await openMockDetail(page, makePo({ id: '901', status: 'DRAFT' }), '901');
    await expect(page.locator('.erp-timeline-container')).toContainText('Khởi tạo đơn đặt hàng mua (Nháp)');
    await expect(page.locator('.erp-timeline-container')).toContainText('Nguyễn Thị Kế Toán');
  });

  test('TC-PO-E2E-070: Mở /purchase/purchase-orders/999999999 (404) hiện .error-banner & link quay lại danh sách', async () => {
    await page.route(/\/api\/purchase-orders\/999999999/, (r) =>
      r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Không tìm thấy đơn đặt hàng mua' }) }),
    );
    await page.goto('/purchase/purchase-orders/999999999', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.error-banner')).toContainText('Không tìm thấy đơn đặt hàng mua', { timeout: 15_000 });
    await page.locator('a.back-link').click();
    await expect(page).toHaveURL(/\/purchase\/purchase-orders$/);
  });
});

