import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const addDays = (base, days) => {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
};

async function main() {
  console.log('--- Đang nạp dữ liệu mẫu phong phú cho Đa NPP, Tài chính, Công nợ, PO & Thu hồi KM ---');

  const passwordHash = await bcrypt.hash('123456', 10);

  // 1. Dọn user test bị mồ côi nếu tồn tại
  await prisma.user.deleteMany({
    where: { username: { startsWith: 'kt_npp-e2e-' } },
  });

  // Lấy Roles, Products, Suppliers, Promotions sẵn có
  const roles = await prisma.role.findMany();
  const roleMap = new Map(roles.map((r) => [r.code, r]));

  const products = await prisma.product.findMany({
    where: { status: true },
    orderBy: { id: 'asc' },
    take: 10,
  });
  if (products.length < 4) {
    throw new Error('Cần ít nhất 4 sản phẩm trong DB trước khi chạy seed-demo-rich.js');
  }

  const suppliers = await prisma.supplier.findMany({ orderBy: { id: 'asc' } });
  const supMasan = suppliers.find((s) => s.code === 'NCC-MASAN') || suppliers[0];
  const supThp = suppliers.find((s) => s.code === 'NCC-THP') || suppliers[0];

  const promotions = await prisma.promotion.findMany({ orderBy: { id: 'asc' } });
  const promoPct = promotions.find((p) => p.promotionType === 'PERCENTAGE') || promotions[0];
  const promoBuyGet = promotions.find((p) => p.promotionType === 'BUY_N_GET_M') || promotions[0];
  const promoInv = promotions.find((p) => p.promotionType === 'INVOICE_DISCOUNT') || promotions[0];

  // Đánh dấu các Công văn KM đã ban hành nếu chưa gửi
  const adminUser = await prisma.user.findFirst({ where: { role: { code: 'ADMIN' } } });
  for (const pr of promotions) {
    if (!pr.circularSentAt) {
      await prisma.promotion.update({
        where: { id: pr.id },
        data: {
          circularSentAt: pr.createdAt || new Date(),
          issuedById: adminUser?.id || null,
          scope: 'ALL',
        },
      });
    }
  }

  // 2. Đảm bảo 3 Nhà Phân Phối (NPP) + Kho + Nhân sự + Cửa hàng
  const npp1 = await prisma.distributor.findUnique({ where: { code: 'NPP-TEST' } });
  const npp2 = await prisma.distributor.upsert({
    where: { code: 'G-10KF1292' },
    update: { region: 'Miền Bắc', channel: 'GT', phone: '02438889999', address: 'KCN Quang Minh, Mê Linh, Hà Nội' },
    create: {
      code: 'G-10KF1292',
      name: 'Nhà Phân Phối G KF1292',
      region: 'Miền Bắc',
      channel: 'GT',
      phone: '02438889999',
      address: 'KCN Quang Minh, Mê Linh, Hà Nội',
      status: true,
    },
  });
  const npp3 = await prisma.distributor.upsert({
    where: { code: 'NPP-DN-01' },
    update: {},
    create: {
      code: 'NPP-DN-01',
      name: 'NPP Hoàng Long Đà Nẵng',
      region: 'Miền Trung',
      channel: 'MT',
      phone: '02363777888',
      address: '45 Nguyễn Tất Thành, Liên Chiểu, Đà Nẵng',
      status: true,
    },
  });

  const ensureWarehouse = async (dist, code, name) => {
    let wh = await prisma.warehouse.findFirst({ where: { distributorId: dist.id } });
    if (!wh) {
      wh = await prisma.warehouse.create({
        data: {
          distributorId: dist.id,
          code,
          name,
          type: 'SALES',
          category: 'Hàng tiêu dùng',
          status: true,
        },
      });
    }
    return wh;
  };

  const wh1 = await ensureWarehouse(npp1, 'KHO-TEST', 'Kho NPP Test');
  const wh2 = await ensureWarehouse(npp2, 'G-10KF1292', 'Kho NPP Miền Bắc');
  const wh3 = await ensureWarehouse(npp3, 'KHO-NPP-DN-01', 'Kho Chính Đà Nẵng');

  const ensureUser = async (username, fullName, roleCode, distributorId, phone) => {
    const role = roleMap.get(roleCode);
    if (!role) return null;
    return prisma.user.upsert({
      where: { username },
      update: { fullName, roleId: role.id, distributorId, status: true },
      create: {
        username,
        passwordHash,
        fullName,
        phone,
        email: `${username}@dms.vn`,
        roleId: role.id,
        distributorId,
        status: true,
      },
    });
  };

  const kt1 = await prisma.user.findUnique({ where: { username: 'KETOAN001' } });
  const thukho1 = await prisma.user.findUnique({ where: { username: 'THUKHO001' } });
  const kt2 = await ensureUser('kt_kf1292', 'Lê Thị Thu Hà (KT Miền Bắc)', 'ACCOUNTANT', npp2.id, '0912333444');
  const nvbh2 = await ensureUser('nvbh_kf1292', 'Phạm Quốc Tuấn (NVBH Bắc)', 'SALES', npp2.id, '0912333555');
  const kt3 = await ensureUser('kt_hoanglong', 'Trần Minh Quang (KT Đà Nẵng)', 'ACCOUNTANT', npp3.id, '0905666777');
  const nvbh3 = await ensureUser('nvbh_hoanglong', 'Võ Thị Lan (NVBH Trung)', 'SALES', npp3.id, '0905666888');
  await ensureUser('thukho_hoanglong', 'Đặng Văn Hùng (Thủ kho ĐN)', 'WAREHOUSE_KEEPER', npp3.id, '0905666999');

  const ensureRetailer = async (distributorId, code, name, address, phone) => {
    let r = await prisma.retailer.findFirst({ where: { distributorId, code } });
    if (!r) {
      r = await prisma.retailer.create({
        data: { distributorId, code, name, address, phone, creditLimit: 50000000, paymentTermDays: 15, status: true },
      });
    }
    return r;
  };

  const ret1List = await prisma.retailer.findMany({ where: { distributorId: npp1.id }, orderBy: { id: 'asc' } });
  const ret2A = await ensureRetailer(npp2.id, 'DL-MB-01', 'Siêu Thị Mini Hải Đăng', 'Cầu Giấy, Hà Nội', '0981111222');
  const ret2B = await ensureRetailer(npp2.id, 'DL-MB-02', 'Tạp Hóa Lan Anh', 'Đống Đa, Hà Nội', '0982222333');
  const ret3A = await ensureRetailer(npp3.id, 'DL-MT-01', 'Chuỗi Cửa Hàng Sông Hàn', 'Hải Châu, Đà Nẵng', '0935111222');
  const ret3B = await ensureRetailer(npp3.id, 'DL-MT-02', 'Đại Lý Hùng Vương', 'Thanh Khê, Đà Nẵng', '0935222333');

  // Nạp tồn kho cho Kho 2 & Kho 3 để đặt/bán hàng mượt
  const ensureStockLots = async (warehouseId, tag) => {
    for (let i = 0; i < 4; i++) {
      const prd = products[i];
      const lotNo = `LOT-${tag}-0${i + 1}`;
      let lot = await prisma.stockLot.findUnique({
        where: { productId_warehouseId_lotNumber: { productId: prd.id, warehouseId, lotNumber: lotNo } },
      });
      if (!lot) {
        lot = await prisma.stockLot.create({
          data: {
            productId: prd.id,
            warehouseId,
            lotNumber: lotNo,
            manufactureDate: new Date('2026-08-01'),
            expiryDate: new Date('2027-08-01'),
            status: 'GOOD',
            locationCode: 'KHO-A1',
          },
        });
        await prisma.stockBalance.create({
          data: { lotId: lot.id, quantityOnHand: 250, quantityReserved: 0 },
        });
      }
    }
  };
  await ensureStockLots(wh2.id, 'MB');
  await ensureStockLots(wh3.id, 'MT');

  const today = new Date();

  // Helper tạo SO + Invoice + Payments idempotent
  const ensureSalesAndInvoice = async ({
    orderCode,
    distributorId,
    warehouseId,
    retailerId,
    createdById,
    status = 'PAID',
    orderDate,
    dueOffsetDays,
    items,
    invoiceCode,
    invoiceDiscountAmount = 0,
    payments = [],
  }) => {
    let so = await prisma.salesOrder.findUnique({ where: { orderCode } });
    if (!so) {
      so = await prisma.salesOrder.create({
        data: {
          orderCode,
          distributorId,
          warehouseId,
          retailerId,
          createdById,
          status,
          createdAt: orderDate,
          items: {
            create: items.map((it) => ({
              productId: it.product.id,
              quantity: it.qty,
              deliveredQuantity: it.qty,
              unitPrice: it.isPromotion ? 0 : Number(it.unitPrice ?? it.product.basePrice),
              discountAmount: it.discountAmount || 0,
              isPromotion: Boolean(it.isPromotion),
              appliedPromotionId: it.appliedPromotionId || null,
            })),
          },
        },
      });
    }

    if (invoiceCode) {
      const existingInv = await prisma.invoice.findUnique({ where: { invoiceCode } });
      if (!existingInv) {
        const subtotal = items.reduce((s, it) => {
          if (it.isPromotion) return s;
          const line = it.qty * Number(it.unitPrice ?? it.product.basePrice) - Number(it.discountAmount || 0);
          return s + Math.max(0, line);
        }, 0);
        const netBeforeVat = Math.max(0, subtotal - invoiceDiscountAmount);
        const vatAmount = Math.round(netBeforeVat * 0.1);
        const totalAmount = netBeforeVat + vatAmount;
        const paidAmount = payments.reduce((s, p) => s + p.amount, 0);
        const dueDate = addDays(orderDate, dueOffsetDays);
        const isOverdue = paidAmount < totalAmount && dueDate < today;
        const invStatus =
          paidAmount >= totalAmount
            ? 'PAID'
            : isOverdue
              ? 'OVERDUE'
              : paidAmount > 0
                ? 'PARTIALLY_PAID'
                : 'UNPAID';

        const createdInv = await prisma.invoice.create({
          data: {
            invoiceCode,
            salesOrderId: so.id,
            distributorId,
            invoiceDate: orderDate,
            dueDate,
            subtotal,
            vatRate: 0.1,
            vatAmount,
            totalAmount,
            paidAmount,
            status: invStatus,
            invoiceDiscountAmount,
            appliedInvoicePromotionId: invoiceDiscountAmount > 0 ? promoInv?.id || null : null,
          },
        });

        for (const p of payments) {
          await prisma.payment.create({
            data: {
              invoiceId: createdInv.id,
              amount: p.amount,
              paymentMethod: p.method,
              paymentDate: p.date,
              note: p.note || 'Thanh toán công nợ hóa đơn',
            },
          });
        }
      }
    }
    return so;
  };

  // Backfill Invoice cho các đơn PAID sẵn có của NPP #1 (nếu chưa có)
  const existingPaidSos = await prisma.salesOrder.findMany({
    where: { distributorId: npp1.id, status: { in: ['PAID', 'DELIVERED'] }, invoice: { is: null } },
    include: { items: true },
  });
  for (let i = 0; i < existingPaidSos.length; i++) {
    const so = existingPaidSos[i];
    const subtotal = so.items.reduce(
      (s, it) => (it.isPromotion ? s : s + Math.max(0, Number(it.quantity) * Number(it.unitPrice) - Number(it.discountAmount || 0))),
      0,
    );
    const vat = Math.round(subtotal * 0.1);
    const totalAmt = subtotal + vat;
    const isPaid = so.status === 'PAID';
    const inv = await prisma.invoice.create({
      data: {
        invoiceCode: `HD-AUTO-${so.id}`,
        salesOrderId: so.id,
        distributorId: so.distributorId,
        invoiceDate: so.createdAt,
        dueDate: addDays(so.createdAt, 15),
        subtotal,
        vatRate: 0.1,
        vatAmount: vat,
        totalAmount: totalAmt,
        paidAmount: isPaid ? totalAmt : 0,
        status: isPaid ? 'PAID' : 'UNPAID',
      },
    });
    if (isPaid && totalAmt > 0) {
      await prisma.payment.create({
        data: {
          invoiceId: inv.id,
          amount: totalAmt,
          paymentMethod: i % 2 === 0 ? 'BANK_TRANSFER' : 'CASH',
          paymentDate: addDays(so.createdAt, 2),
          note: `Thu tiền đơn ${so.orderCode}`,
        },
      });
    }
  }

  // 3. Tạo đơn bán hàng đa tháng (T9, T10, T11) + Hóa đơn đa nhóm Tuổi nợ & Thanh toán
  const p1 = products[1]; // 265,000
  const p2 = products[2]; // 8,000
  const p3 = products[3]; // 2,733

  // NPP #1: Đơn tháng 09/2026 (đã đóng & đã thu hồi KM kỳ 2026-09)
  const so1Sep = await ensureSalesAndInvoice({
    orderCode: 'SO-202609-1001',
    distributorId: npp1.id,
    warehouseId: wh1.id,
    retailerId: ret1List[0].id,
    createdById: kt1?.id || null,
    status: 'PAID',
    orderDate: new Date('2026-09-12T09:00:00Z'),
    dueOffsetDays: 15,
    items: [
      { product: p1, qty: 20, unitPrice: 265000, discountAmount: 280000, appliedPromotionId: promoPct?.id },
      { product: p1, qty: 1, isPromotion: true, appliedPromotionId: promoBuyGet?.id },
    ],
    invoiceCode: 'HD-202609-1001',
    payments: [{ amount: 5522000, method: 'BANK_TRANSFER', date: new Date('2026-09-20') }],
  });

  // NPP #1: 2 đơn PAID tháng 10/2026 (cho Claim APPROVED 2026-10)
  const so1OctA = await ensureSalesAndInvoice({
    orderCode: 'SO-202610-1002',
    distributorId: npp1.id,
    warehouseId: wh1.id,
    retailerId: ret1List[1]?.id || ret1List[0].id,
    createdById: kt1?.id || null,
    status: 'PAID',
    orderDate: new Date('2026-10-10T09:30:00Z'),
    dueOffsetDays: 15,
    items: [
      { product: p1, qty: 15, unitPrice: 265000, discountAmount: 225000, appliedPromotionId: promoPct?.id },
      { product: p1, qty: 2, isPromotion: true, appliedPromotionId: promoBuyGet?.id },
    ],
    invoiceCode: 'HD-202610-1002',
    payments: [{ amount: 4125000, method: 'CASH', date: new Date('2026-10-18') }],
  });

  const so1OctB = await ensureSalesAndInvoice({
    orderCode: 'SO-202610-1003',
    distributorId: npp1.id,
    warehouseId: wh1.id,
    retailerId: ret1List[2]?.id || ret1List[0].id,
    createdById: kt1?.id || null,
    status: 'PAID',
    orderDate: new Date('2026-10-20T14:00:00Z'),
    dueOffsetDays: 15,
    items: [{ product: p1, qty: 18, unitPrice: 265000, discountAmount: 0 }],
    invoiceDiscountAmount: 160000,
    invoiceCode: 'HD-202610-1003',
    payments: [{ amount: 5071000, method: 'BANK_TRANSFER', date: new Date('2026-10-28') }],
  });

  // NPP #1: Hóa đơn QUÁ HẠN > 30 ngày & 16-30 ngày cho Báo cáo Tuổi nợ (RPT084)
  await ensureSalesAndInvoice({
    orderCode: 'SO-202610-AR35',
    distributorId: npp1.id,
    warehouseId: wh1.id,
    retailerId: ret1List[3]?.id || ret1List[0].id,
    createdById: kt1?.id || null,
    status: 'INVOICED',
    orderDate: addDays(today, -55),
    dueOffsetDays: 15, // quá hạn 40 ngày
    items: [{ product: p1, qty: 12, unitPrice: 265000 }],
    invoiceCode: 'HD-202610-AR35',
    payments: [{ amount: 1000000, method: 'CASH', date: addDays(today, -35), note: 'Trả trước 1 triệu' }],
  });

  await ensureSalesAndInvoice({
    orderCode: 'SO-202611-AR20',
    distributorId: npp1.id,
    warehouseId: wh1.id,
    retailerId: ret1List[4]?.id || ret1List[0].id,
    createdById: kt1?.id || null,
    status: 'INVOICED',
    orderDate: addDays(today, -36),
    dueOffsetDays: 15, // quá hạn 21 ngày
    items: [{ product: p1, qty: 10, unitPrice: 265000 }],
    invoiceCode: 'HD-202611-AR20',
    payments: [],
  });

  // NPP #2 (Miền Bắc): Đơn PAID tháng 10 (thuộc Claim PENDING_APPROVAL) + đơn quá hạn 1-15 ngày + đơn T11
  const so2Oct = await ensureSalesAndInvoice({
    orderCode: 'SO-202610-2001',
    distributorId: npp2.id,
    warehouseId: wh2.id,
    retailerId: ret2A.id,
    createdById: nvbh2?.id || null,
    status: 'PAID',
    orderDate: new Date('2026-10-14T10:00:00Z'),
    dueOffsetDays: 15,
    items: [
      { product: p1, qty: 24, unitPrice: 265000, discountAmount: 360000, appliedPromotionId: promoPct?.id },
      { product: p2, qty: 100, unitPrice: 8000, discountAmount: 0 },
      { product: p1, qty: 1, isPromotion: true, appliedPromotionId: promoBuyGet?.id },
    ],
    invoiceCode: 'HD-202610-2001',
    payments: [{ amount: 7480000, method: 'BANK_TRANSFER', date: new Date('2026-10-24') }],
  });

  await ensureSalesAndInvoice({
    orderCode: 'SO-202611-AR08',
    distributorId: npp2.id,
    warehouseId: wh2.id,
    retailerId: ret2B.id,
    createdById: nvbh2?.id || null,
    status: 'INVOICED',
    orderDate: addDays(today, -23),
    dueOffsetDays: 15, // quá hạn 8 ngày (bucket 1-15)
    items: [{ product: p1, qty: 14, unitPrice: 265000 }],
    invoiceCode: 'HD-202611-AR08',
    payments: [{ amount: 1500000, method: 'CHECK', date: addDays(today, -10) }],
  });

  // NPP #3 (Đà Nẵng - Miền Trung): 2 đơn PAID tháng 10 CHƯA lập phiếu thu hồi (để test Thu hồi KM!) + 1 đơn chưa đến hạn
  await ensureSalesAndInvoice({
    orderCode: 'SO-202610-3001',
    distributorId: npp3.id,
    warehouseId: wh3.id,
    retailerId: ret3A.id,
    createdById: nvbh3?.id || null,
    status: 'PAID',
    orderDate: new Date('2026-10-16T08:45:00Z'),
    dueOffsetDays: 15,
    items: [
      { product: p1, qty: 20, unitPrice: 265000, discountAmount: 318000, appliedPromotionId: promoPct?.id },
      { product: p1, qty: 2, isPromotion: true, appliedPromotionId: promoBuyGet?.id },
    ],
    invoiceCode: 'HD-202610-3001',
    payments: [{ amount: 5480200, method: 'BANK_TRANSFER', date: new Date('2026-10-25') }],
  });

  await ensureSalesAndInvoice({
    orderCode: 'SO-202611-3002',
    distributorId: npp3.id,
    warehouseId: wh3.id,
    retailerId: ret3B.id,
    createdById: nvbh3?.id || null,
    status: 'INVOICED',
    orderDate: addDays(today, -3),
    dueOffsetDays: 15, // chưa đến hạn
    items: [{ product: p1, qty: 16, unitPrice: 265000 }, { product: p3, qty: 200, unitPrice: 2733 }],
    invoiceCode: 'HD-202611-3002',
    payments: [{ amount: 2000000, method: 'CASH', date: addDays(today, -1) }],
  });

  // NPP #1: Bổ sung thêm đơn sỉ T11 để doanh thu & lợi nhuận thực dương đẹp
  await ensureSalesAndInvoice({
    orderCode: 'SO-202611-1009',
    distributorId: npp1.id,
    warehouseId: wh1.id,
    retailerId: ret1List[0].id,
    createdById: kt1?.id || null,
    status: 'PAID',
    orderDate: new Date('2026-11-15T09:00:00Z'),
    dueOffsetDays: 15,
    items: [
      { product: p1, qty: 120, unitPrice: 265000 },
      { product: p2, qty: 500, unitPrice: 8000 },
    ],
    invoiceCode: 'HD-202611-1009',
    payments: [{ amount: 39380000, method: 'BANK_TRANSFER', date: new Date('2026-11-22') }],
  });

  // NPP #2 (Miền Bắc): Đơn sỉ T11 để lợi nhuận dương
  await ensureSalesAndInvoice({
    orderCode: 'SO-202611-2009',
    distributorId: npp2.id,
    warehouseId: wh2.id,
    retailerId: ret2A.id,
    createdById: nvbh2?.id || null,
    status: 'PAID',
    orderDate: new Date('2026-11-14T09:00:00Z'),
    dueOffsetDays: 15,
    items: [{ product: p1, qty: 90, unitPrice: 265000 }],
    invoiceCode: 'HD-202611-2009',
    payments: [{ amount: 26235000, method: 'BANK_TRANSFER', date: new Date('2026-11-21') }],
  });

  // NPP #3 (Đà Nẵng - Miền Trung): Đơn sỉ T11 để lợi nhuận dương
  await ensureSalesAndInvoice({
    orderCode: 'SO-202611-3009',
    distributorId: npp3.id,
    warehouseId: wh3.id,
    retailerId: ret3A.id,
    createdById: nvbh3?.id || null,
    status: 'PAID',
    orderDate: new Date('2026-11-18T09:00:00Z'),
    dueOffsetDays: 15,
    items: [{ product: p1, qty: 65, unitPrice: 265000 }],
    invoiceCode: 'HD-202611-3009',
    payments: [{ amount: 18947500, method: 'CASH', date: new Date('2026-11-24') }],
  });

  // 4. Chi phí vận hành (Expense) cho cả 3 NPP trên nhiều tháng năm 2026 (cân đối với doanh thu demo)
  const sampleExpenses = [
    { code: 'CP-202609-01', distId: npp1.id, cat: 'RENT', amt: 1500000, date: '2026-09-05', desc: 'Chi phí thuê mặt bằng kho T09/2026', userId: kt1?.id },
    { code: 'CP-202609-02', distId: npp1.id, cat: 'SALARY', amt: 2200000, date: '2026-09-28', desc: 'Phụ cấp nhân sự giao nhận T09', userId: kt1?.id },
    { code: 'CP-202610-01', distId: npp1.id, cat: 'RENT', amt: 1500000, date: '2026-10-05', desc: 'Chi phí thuê mặt bằng kho T10/2026', userId: kt1?.id },
    { code: 'CP-202610-02', distId: npp1.id, cat: 'LOGISTICS', amt: 1100000, date: '2026-10-19', desc: 'Nhiên liệu & bảo trì xe giao hàng T10', userId: kt1?.id },
    { code: 'CP-202611-01', distId: npp1.id, cat: 'MARKETING', amt: 950000, date: '2026-11-10', desc: 'Chi phí trưng bày POSM tại điểm bán', userId: kt1?.id },
    { code: 'CP-202611-02', distId: npp1.id, cat: 'UTILITY', amt: 650000, date: '2026-11-18', desc: 'Điện nước & phần mềm kho T11', userId: kt1?.id },
    { code: 'CP-202610-03', distId: npp2.id, cat: 'RENT', amt: 1200000, date: '2026-10-06', desc: 'Thuê kho Miền Bắc tháng 10/2026', userId: kt2?.id },
    { code: 'CP-202611-03', distId: npp2.id, cat: 'SALARY', amt: 1800000, date: '2026-11-20', desc: 'Hoa hồng đội ngũ bán hàng & kho Miền Bắc', userId: kt2?.id },
    { code: 'CP-202610-04', distId: npp3.id, cat: 'LOGISTICS', amt: 850000, date: '2026-10-22', desc: 'Vận chuyển tuyến miền Trung T10', userId: kt3?.id },
    { code: 'CP-202611-04', distId: npp3.id, cat: 'RENT', amt: 1100000, date: '2026-11-05', desc: 'Thuê kho Đà Nẵng tháng 11/2026', userId: kt3?.id },
  ];

  for (const exp of sampleExpenses) {
    await prisma.expense.upsert({
      where: { expenseCode: exp.code },
      update: { amount: exp.amt, description: exp.desc },
      create: {
        distributorId: exp.distId,
        expenseCode: exp.code,
        category: exp.cat,
        amount: exp.amt,
        expenseDate: new Date(`${exp.date}T00:00:00Z`),
        description: exp.desc,
        createdById: exp.userId || null,
      },
    });
  }

  // 5. Hồ sơ Thu hồi Khuyến mãi (SETTLED, APPROVED, PENDING_APPROVAL) + PO qua các trạng thái
  let claimSep = await prisma.promotionClaim.findUnique({ where: { claimCode: 'THKM-202609-9001' } });
  if (!claimSep) {
    claimSep = await prisma.promotionClaim.create({
      data: {
        claimCode: 'THKM-202609-9001',
        distributorId: npp1.id,
        claimMonth: '2026-09',
        totalOrdersCount: 1,
        totalCashAmount: 280000,
        usedCashAmount: 280000,
        status: 'SETTLED',
        notes: 'Thu hồi KM tháng 09/2026 (đã cấn trừ hết vào PO-202610-9001)',
        createdById: kt1?.id || null,
        approvedById: adminUser?.id || null,
        approvedAt: new Date('2026-10-04T09:00:00Z'),
        items: { create: [{ productId: p1.id, freeQuantity: 1, usedQuantity: 1 }] },
        orders: { create: [{ salesOrderId: so1Sep.id, cashAmount: 280000 }] },
      },
    });
  }

  let claimOctApproved = await prisma.promotionClaim.findUnique({ where: { claimCode: 'THKM-202610-9002' } });
  if (!claimOctApproved) {
    claimOctApproved = await prisma.promotionClaim.create({
      data: {
        claimCode: 'THKM-202610-9002',
        distributorId: npp1.id,
        claimMonth: '2026-10',
        totalOrdersCount: 2,
        totalCashAmount: 385000,
        usedCashAmount: 0,
        status: 'APPROVED',
        notes: 'Thu hồi KM tháng 10/2026 NPP Test — Sẵn sàng bù trừ khi lập PO',
        createdById: kt1?.id || null,
        approvedById: adminUser?.id || null,
        approvedAt: new Date('2026-11-05T10:15:00Z'),
        items: { create: [{ productId: p1.id, freeQuantity: 2, usedQuantity: 0 }] },
        orders: {
          create: [
            { salesOrderId: so1OctA.id, cashAmount: 225000 },
            { salesOrderId: so1OctB.id, cashAmount: 160000 },
          ],
        },
      },
    });
  }

  let claimOctPending = await prisma.promotionClaim.findUnique({ where: { claimCode: 'THKM-202610-9003' } });
  if (!claimOctPending) {
    claimOctPending = await prisma.promotionClaim.create({
      data: {
        claimCode: 'THKM-202610-9003',
        distributorId: npp2.id,
        claimMonth: '2026-10',
        totalOrdersCount: 1,
        totalCashAmount: 360000,
        usedCashAmount: 0,
        status: 'PENDING_APPROVAL',
        notes: 'NPP Miền Bắc gửi thu hồi KM tháng 10/2026 chờ Admin duyệt',
        createdById: kt2?.id || null,
        items: { create: [{ productId: p1.id, freeQuantity: 1, usedQuantity: 0 }] },
        orders: { create: [{ salesOrderId: so2Oct.id, cashAmount: 360000 }] },
      },
    });
  }

  // Purchase Orders đa trạng thái + đã bù trừ KM
  const existingPo9001 = await prisma.purchaseOrder.findUnique({ where: { poCode: 'PO-202610-9001' } });
  if (!existingPo9001) {
    const po9001 = await prisma.purchaseOrder.create({
      data: {
        poCode: 'PO-202610-9001',
        distributorId: npp1.id,
        warehouseId: wh1.id,
        supplierId: supMasan.id,
        status: 'COMPLETED',
        expectedDate: new Date('2026-10-12'),
        notes: 'Đơn nhập tháng 10 đã đối soát bù trừ thu hồi KM tháng 09',
        promoCashDeducted: 280000,
        promoGoodsDeducted: 212000,
        createdById: kt1?.id || null,
        approvedById: adminUser?.id || null,
        approvedAt: new Date('2026-10-08T10:00:00Z'),
        items: {
          create: [
            { productId: p1.id, quantity: 30, quantityReceived: 30, unitPrice: 212000, promoCompensatedQty: 1 },
            { productId: p2.id, quantity: 200, quantityReceived: 200, unitPrice: 6400, promoCompensatedQty: 0 },
          ],
        },
        statusHistory: {
          create: [
            { fromStatus: null, toStatus: 'PENDING_APPROVAL', changedById: kt1?.id || null, notes: 'Gửi Admin duyệt' },
            { fromStatus: 'PENDING_APPROVAL', toStatus: 'WAITING_RECEIVE', changedById: adminUser?.id || null, notes: 'Admin phê duyệt & bù trừ THKM-202609-9001' },
            { fromStatus: 'WAITING_RECEIVE', toStatus: 'COMPLETED', changedById: thukho1?.id || null, notes: 'Hoàn tất nhập kho' },
          ],
        },
      },
    });
    await prisma.promotionClaimPoDeduction.create({
      data: {
        claimId: claimSep.id,
        purchaseOrderId: po9001.id,
        cashDeducted: 280000,
        freeGoodsValueDeducted: 212000,
        freeItemsJson: JSON.stringify([{ productId: p1.id.toString(), sku: p1.sku, productName: p1.name, qty: 1, unitPrice: 212000, value: 212000 }]),
      },
    });
  }

  // PO WAITING_RECEIVE (NPP #2 đã duyệt)
  const existingPo9002 = await prisma.purchaseOrder.findUnique({ where: { poCode: 'PO-202611-9002' } });
  if (!existingPo9002) {
    const trip2 = await prisma.deliveryTrip.create({
      data: {
        tripCode: 'INB-202611-9002',
        tripType: 'INBOUND',
        distributorId: npp2.id,
        warehouseId: wh2.id,
        supplierId: supMasan.id,
        status: 'WAITING_SHIP',
        expectedDeliveryDate: addDays(today, 2),
        notes: 'Chuyến xe nhập kho NPP Miền Bắc',
      },
    });
    await prisma.purchaseOrder.create({
      data: {
        poCode: 'PO-202611-9002',
        distributorId: npp2.id,
        warehouseId: wh2.id,
        supplierId: supMasan.id,
        deliveryTripId: trip2.id,
        status: 'WAITING_RECEIVE',
        expectedDate: addDays(today, 2),
        notes: 'Admin đã duyệt đơn nhập bổ sung Miền Bắc',
        createdById: kt2?.id || null,
        approvedById: adminUser?.id || null,
        approvedAt: addDays(today, -1),
        items: {
          create: [
            { productId: p1.id, quantity: 25, quantityReceived: 0, unitPrice: 212000 },
            { productId: p2.id, quantity: 300, quantityReceived: 0, unitPrice: 6400 },
          ],
        },
        statusHistory: {
          create: [
            { fromStatus: null, toStatus: 'PENDING_APPROVAL', changedById: kt2?.id || null, notes: 'Gửi Admin duyệt' },
            { fromStatus: 'PENDING_APPROVAL', toStatus: 'WAITING_RECEIVE', changedById: adminUser?.id || null, notes: 'Admin phê duyệt đặt hàng NCC' },
          ],
        },
      },
    });
  }

  // PO PENDING_APPROVAL cho Admin test duyệt/không duyệt
  for (const pendingPo of [
    { code: 'PO-202611-9003', distId: npp1.id, whId: wh1.id, supId: supMasan.id, creatorId: kt1?.id, qty1: 20, notes: 'Đơn nhập bổ sung tháng 11 NPP Test (sẽ tự trừ THKM-202610-9002 khi Admin duyệt)' },
    { code: 'PO-202611-9004', distId: npp3.id, whId: wh3.id, supId: supThp.id, creatorId: kt3?.id, qty1: 35, notes: 'NPP Đà Nẵng đề xuất nhập đợt 1 tháng 11' },
  ]) {
    const exist = await prisma.purchaseOrder.findUnique({ where: { poCode: pendingPo.code } });
    if (!exist) {
      await prisma.purchaseOrder.create({
        data: {
          poCode: pendingPo.code,
          distributorId: pendingPo.distId,
          warehouseId: pendingPo.whId,
          supplierId: pendingPo.supId,
          status: 'PENDING_APPROVAL',
          expectedDate: addDays(today, 3),
          notes: pendingPo.notes,
          createdById: pendingPo.creatorId || null,
          items: {
            create: [
              { productId: p1.id, quantity: pendingPo.qty1, unitPrice: 212000 },
              { productId: p3.id, quantity: 400, unitPrice: 2180 },
            ],
          },
          statusHistory: {
            create: [
              { fromStatus: null, toStatus: 'PENDING_APPROVAL', changedById: pendingPo.creatorId || null, notes: 'NPP gửi đơn lên Công ty chủ quản (Admin) phê duyệt' },
            ],
          },
        },
      });
    }
  }

  // PO REJECTED với lý do rõ ràng
  const existingPo9005 = await prisma.purchaseOrder.findUnique({ where: { poCode: 'PO-202611-9005' } });
  if (!existingPo9005) {
    await prisma.purchaseOrder.create({
      data: {
        poCode: 'PO-202611-9005',
        distributorId: npp2.id,
        warehouseId: wh2.id,
        supplierId: supMasan.id,
        status: 'REJECTED',
        expectedDate: addDays(today, 4),
        notes: 'Đơn đề xuất nhập số lượng lớn cuối tháng',
        rejectionReason: 'Số lượng đặt vượt định mức tồn kho an toàn khu vực Miền Bắc 30%, đề nghị giảm SL để tránh đọng vốn.',
        createdById: kt2?.id || null,
        approvedById: adminUser?.id || null,
        approvedAt: addDays(today, -1),
        items: {
          create: [{ productId: p1.id, quantity: 120, unitPrice: 212000 }],
        },
        statusHistory: {
          create: [
            { fromStatus: null, toStatus: 'PENDING_APPROVAL', changedById: kt2?.id || null, notes: 'NPP gửi Admin duyệt' },
            { fromStatus: 'PENDING_APPROVAL', toStatus: 'REJECTED', changedById: adminUser?.id || null, notes: 'Admin không duyệt đơn PO. Lý do: Số lượng đặt vượt định mức tồn kho an toàn khu vực Miền Bắc 30%, đề nghị giảm SL để tránh đọng vốn.' },
          ],
        },
      },
    });
  }

  // 6. Phiếu kiểm kê kho WAITING_APPROVAL để Admin test duyệt cân kho
  const existCount = await prisma.inventoryCount.findUnique({ where: { countCode: 'KK-202611-9001' } });
  if (!existCount) {
    const lot1 = await prisma.stockLot.findFirst({
      where: { warehouseId: wh1.id, status: 'GOOD' },
      include: { stockBalance: true },
    });
    if (lot1) {
      const sysQty = Number(lot1.stockBalance?.quantityOnHand || 50);
      await prisma.inventoryCount.create({
        data: {
          countCode: 'KK-202611-9001',
          distributorId: npp1.id,
          warehouseId: wh1.id,
          countType: 'MONTHLY',
          status: 'WAITING_APPROVAL',
          notes: 'Kiểm kê định kỳ cuối tháng 11/2026 — Chờ Admin phê duyệt cân kho',
          createdById: thukho1?.id || null,
          items: {
            create: [
              {
                lotId: lot1.id,
                systemQuantity: sysQty,
                actualQuantity: Math.max(0, sysQty - 1),
                variance: -1,
                reason: 'Hư hỏng / Bể vỡ trong quá trình bốc xếp',
              },
            ],
          },
        },
      });
    }
  }

  console.log('✓ Hoàn tất nạp dữ liệu mẫu phong phú!');
}

main()
  .catch((e) => {
    console.error('Lỗi seed-demo-rich:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
