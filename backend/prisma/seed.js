import pkg from '@prisma/client';
const { PrismaClient } = pkg;
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log("Đang tạo dữ liệu mẫu hệ thống DMS-NPP...");

  // 1. Roles
  const rolesList = [
    { code: 'ADMIN', name: 'Quản trị viên hệ thống' },
    { code: 'ACCOUNTANT', name: 'Kế toán viên NPP' },
    { code: 'SALES', name: 'Đại diện kinh doanh (NVBH)' },
    { code: 'DRIVER', name: 'Nhân viên giao hàng (NVGH/Tài xế)' },
    { code: 'WAREHOUSE_KEEPER', name: 'Thủ kho' }
  ];

  const roleMap = {};
  for (const r of rolesList) {
    let role = await prisma.role.findUnique({ where: { code: r.code } });
    if (!role) {
      role = await prisma.role.create({ data: r });
    } else if (role.name !== r.name) {
      role = await prisma.role.update({ where: { id: role.id }, data: { name: r.name } });
    }
    roleMap[r.code] = role;
  }
  console.log("✓ Đã khởi tạo Roles");

  // 2. Distributor
  let distributor = await prisma.distributor.findUnique({ where: { code: 'NPP-TEST' } });
  if (!distributor) {
    distributor = await prisma.distributor.create({
      data: {
        code: 'NPP-TEST',
        name: 'Nhà Phân Phối Test',
        address: '123 Nguyễn Văn Cừ, Quận 5, TP. Hồ Chí Minh',
        phone: '02838999999',
        channel: 'GT',
        region: 'Miền Nam'
      }
    });
  }

  // 3. Warehouse
  let warehouse = await prisma.warehouse.findUnique({
    where: {
      distributorId_code: {
        distributorId: distributor.id,
        code: 'KHO-TEST'
      }
    }
  });
  if (!warehouse) {
    warehouse = await prisma.warehouse.create({
      data: {
        distributorId: distributor.id,
        code: 'KHO-TEST',
        name: 'Kho NPP Test',
        type: 'SALES',
        latitude: 10.8027100,
        longitude: 106.6645200
      }
    });
  } else if (warehouse.latitude == null) {
    warehouse = await prisma.warehouse.update({
      where: { id: warehouse.id },
      data: { latitude: 10.8027100, longitude: 106.6645200 }
    });
  }

  const passwordHash = await bcrypt.hash('123456', 10);

  // 4. Admin User
  let admin = await prisma.user.findUnique({ where: { username: 'admin@example.com' } });
  if (!admin) {
    admin = await prisma.user.create({
      data: {
        username: 'admin@example.com',
        passwordHash,
        fullName: 'Nguyễn Phước Admin',
        roleId: roleMap.ADMIN.id
      }
    });
  }

  // 5. Sales Reps (NVBH)
  const salesUsers = [
    { username: 'NVBH001', fullName: 'Nguyễn Văn An', phone: '0908111222', email: 'an.nguyen@dms.vn' },
    { username: 'NVBH002', fullName: 'Trần Thị Mai', phone: '0908333444', email: 'mai.tran@dms.vn' },
    { username: 'NVBH003', fullName: 'Lê Hoàng Phúc', phone: '0908555666', email: 'phuc.le@dms.vn' }
  ];

  const salesMap = {};
  for (const s of salesUsers) {
    let u = await prisma.user.findUnique({ where: { username: s.username } });
    if (!u) {
      u = await prisma.user.create({
        data: {
          username: s.username,
          passwordHash,
          fullName: s.fullName,
          phone: s.phone,
          email: s.email,
          roleId: roleMap.SALES.id,
          distributorId: distributor.id
        }
      });
    }
    salesMap[s.username] = u;
  }
  console.log("✓ Đã khởi tạo Sales Reps (NVBH)");

  // 6. Drivers (NVGH)
  const driverUsers = [
    { username: 'NVGH001', fullName: 'Phạm Văn Tài (Tài xế xe 1)', phone: '0912111222' },
    { username: 'NVGH002', fullName: 'Đỗ Quốc Bảo (Tài xế xe 2)', phone: '0912333444' }
  ];

  const driverMap = {};
  for (const d of driverUsers) {
    let u = await prisma.user.findUnique({ where: { username: d.username } });
    if (!u) {
      u = await prisma.user.create({
        data: {
          username: d.username,
          passwordHash,
          fullName: d.fullName,
          phone: d.phone,
          roleId: roleMap.DRIVER.id,
          distributorId: distributor.id
        }
      });
    }
    driverMap[d.username] = u;
  }
  console.log("✓ Đã khởi tạo Drivers (NVGH)");

  // 6.1 Accountants & Warehouse Keepers
  const backofficeUsers = [
    {
      username: 'KETOAN001',
      fullName: 'Trần Minh Kế Toán',
      phone: '0909111333',
      email: 'ketoan@dms.vn',
      roleCode: 'ACCOUNTANT'
    },
    {
      username: 'THUKHO001',
      fullName: 'Lê Hoàng Thủ Kho',
      phone: '0909222444',
      email: 'thukho@dms.vn',
      roleCode: 'WAREHOUSE_KEEPER'
    }
  ];

  for (const bo of backofficeUsers) {
    let u = await prisma.user.findUnique({ where: { username: bo.username } });
    if (!u) {
      await prisma.user.create({
        data: {
          username: bo.username,
          passwordHash,
          fullName: bo.fullName,
          phone: bo.phone,
          email: bo.email,
          roleId: roleMap[bo.roleCode].id,
          distributorId: distributor.id
        }
      });
    }
  }
  console.log("✓ Đã khởi tạo Kế toán (KETOAN001) & Thủ kho (THUKHO001)");

  // 7. Retailers (Đại lý / Cửa hàng)
  const retailersList = [
    { code: 'DL-001', name: 'Tạp Hóa Minh Phát', address: '124 Hai Bà Trưng, Phường Đa Kao, Quận 1, TP.HCM', phone: '0901234567', latitude: 10.7875300, longitude: 106.6952100 },
    { code: 'DL-002', name: 'Cửa Hàng Bách Hóa Cô Ba', address: '45 Lê Văn Sỹ, Phường 13, Quận 3, TP.HCM', phone: '0912345678', latitude: 10.7834500, longitude: 106.6781200 },
    { code: 'DL-003', name: 'Siêu Thị Mini Tiện Lợi', address: '789 Nguyễn Thị Thập, Phường Tân Phong, Quận 7, TP.HCM', phone: '0923456789', latitude: 10.7430100, longitude: 106.7167500 },
    { code: 'DL-004', name: 'Đại Lý Nước Giải Khát Hòa Bình', address: '22 Bạch Đằng, Phường 24, Quận Bình Thạnh, TP.HCM', phone: '0934567890', latitude: 10.8018700, longitude: 106.7213400 },
    { code: 'DL-005', name: 'Cửa Hàng Tiện Ích 24/7 An Lộc', address: '56 Trường Chinh, Phường 15, Quận Tân Bình, TP.HCM', phone: '0945678901', latitude: 10.8045600, longitude: 106.6548300 }
  ];

  const retailerMap = {};
  for (const ret of retailersList) {
    let r = await prisma.retailer.findUnique({
      where: {
        distributorId_code: {
          distributorId: distributor.id,
          code: ret.code
        }
      }
    });
    if (!r) {
      r = await prisma.retailer.create({
        data: {
          distributorId: distributor.id,
          code: ret.code,
          name: ret.name,
          address: ret.address,
          phone: ret.phone,
          latitude: ret.latitude,
          longitude: ret.longitude
        }
      });
    } else if (r.latitude == null) {
      r = await prisma.retailer.update({
        where: { id: r.id },
        data: { latitude: ret.latitude, longitude: ret.longitude }
      });
    }
    retailerMap[ret.code] = r;
  }
  console.log("✓ Đã khởi tạo Retailers");

  // 7b. Tuyến bán hàng mẫu (sale ghé cửa hàng theo thứ trong tuần)
  const routesList = [
    {
      code: 'RT-001', name: 'Tuyến Quận 1 - 3', salesUsername: 'NVBH001',
      stops: [
        { retailer: 'DL-001', weekday: 1, visitOrder: 1 },
        { retailer: 'DL-002', weekday: 1, visitOrder: 2 },
        { retailer: 'DL-001', weekday: 4, visitOrder: 1 },
        { retailer: 'DL-002', weekday: 4, visitOrder: 2 },
      ]
    },
    {
      code: 'RT-002', name: 'Tuyến Quận 7 - Bình Thạnh', salesUsername: 'NVBH002',
      stops: [
        { retailer: 'DL-003', weekday: 2, visitOrder: 1 },
        { retailer: 'DL-004', weekday: 2, visitOrder: 2 },
        { retailer: 'DL-003', weekday: 5, visitOrder: 1 },
        { retailer: 'DL-004', weekday: 5, visitOrder: 2 },
      ]
    },
    {
      code: 'RT-003', name: 'Tuyến Tân Bình', salesUsername: 'NVBH003',
      stops: [
        { retailer: 'DL-005', weekday: 3, visitOrder: 1 },
        { retailer: 'DL-005', weekday: 6, visitOrder: 1 },
        { retailer: 'DL-001', weekday: 6, visitOrder: 2 },
      ]
    },
  ];

  await prisma.salesRouteStop.deleteMany({ where: { route: { code: { in: routesList.map((r) => r.code) } } } });
  for (const rt of routesList) {
    const rep = salesMap[rt.salesUsername];
    const route = await prisma.salesRoute.upsert({
      where: { code: rt.code },
      update: { name: rt.name, salesRepId: rep.id },
      create: {
        code: rt.code,
        name: rt.name,
        distributorId: distributor.id,
        salesRepId: rep.id,
      },
    });
    await prisma.salesRouteStop.createMany({
      data: rt.stops.map((s) => ({
        routeId: route.id,
        retailerId: retailerMap[s.retailer].id,
        weekday: s.weekday,
        visitOrder: s.visitOrder,
      })),
    });
  }
  console.log("✓ Đã khởi tạo Tuyến bán hàng");

  // 8. Delivery Trips (Chuyến xe giao hàng)
  const tripsList = [
    { tripCode: 'TRIP-20260909-001', driverId: driverMap['NVGH001']?.id, status: 'WAITING_SHIP' },
    { tripCode: 'TRIP-20260909-002', driverId: driverMap['NVGH002']?.id, status: 'WAITING_CONFIRM' }
  ];

  const tripMap = {};
  for (const t of tripsList) {
    let trip = await prisma.deliveryTrip.findUnique({ where: { tripCode: t.tripCode } });
    if (!trip) {
      trip = await prisma.deliveryTrip.create({
        data: {
          tripCode: t.tripCode,
          distributorId: distributor.id,
          warehouseId: warehouse.id,
          driverId: t.driverId,
          status: t.status
        }
      });
    }
    tripMap[t.tripCode] = trip;
  }
  console.log("✓ Đã khởi tạo Delivery Trips");

  // 9. Lấy 6 sản phẩm đầu tiên từ kho (nếu chưa có thì tạo dữ liệu sản phẩm mẫu)
  let products = await prisma.product.findMany({ take: 6 });
  if (products.length === 0) {
    const sampleProducts = [
      { sku: 'SKU-NUOC-001', name: 'Trà Xanh Không Độ 455ml (Thùng 24 chai)', unit: 'THÙNG', retailUnit: 'CHAI', conversionRate: 24, basePrice: 185000 },
      { sku: 'SKU-NUOC-002', name: 'Nước Tăng Lực Number 1 330ml (Thùng 24 lon)', unit: 'THÙNG', retailUnit: 'LON', conversionRate: 24, basePrice: 210000 },
      { sku: 'SKU-SUA-003', name: 'Sữa Tươi Vinamilk Ít Đường 180ml (Thùng 48 hộp)', unit: 'THÙNG', retailUnit: 'HỘP', conversionRate: 48, basePrice: 320000 },
      { sku: 'SKU-MI-004', name: 'Mì Omachi Xốt Bò Hầm (Thùng 30 gói)', unit: 'THÙNG', retailUnit: 'GÓI', conversionRate: 30, basePrice: 240000 },
      { sku: 'SKU-GIAT-005', name: 'Nước Giặt OMO Matic Cửa Trước 3.6kg (Thùng 4 túi)', unit: 'THÙNG', retailUnit: 'TÚI', conversionRate: 4, basePrice: 680000 },
      { sku: 'SKU-CAFE-006', name: 'Cà Phê Sữa Đá G7 3in1 (Thùng 24 hộp)', unit: 'THÙNG', retailUnit: 'HỘP', conversionRate: 24, basePrice: 540000 },
    ];
    for (const sp of sampleProducts) {
      await prisma.product.upsert({
        where: { sku: sp.sku },
        update: {},
        create: { ...sp, status: true },
      });
    }
    products = await prisma.product.findMany({ take: 6 });
  }

  // Đảm bảo các lô GOOD có HSD hợp lệ trong tương lai
  await prisma.stockLot.updateMany({
    where: { status: 'GOOD' },
    data: { expiryDate: new Date('2027-12-31T00:00:00Z') }
  });

  // Reset đơn hàng cũ để tạo mới đồng bộ
  await prisma.salesOrder.deleteMany();

  // 9b. Tạo lô hàng & tồn kho mẫu cho KHO-TEST để phục vụ kiểm kê và xuất kho
  for (let i = 0; i < products.length; i++) {
    const prod = products[i];
    const lotNumber = `LOT-TEST-${String(i + 1).padStart(2, '0')}`;
    const lot = await prisma.stockLot.upsert({
      where: {
        productId_warehouseId_lotNumber_status: {
          productId: prod.id,
          warehouseId: warehouse.id,
          lotNumber,
          status: 'GOOD',
        },
      },
      update: {
        status: 'GOOD',
        expiryDate: new Date('2027-12-31T00:00:00Z'),
      },
      create: {
        productId: prod.id,
        warehouseId: warehouse.id,
        lotNumber,
        manufactureDate: new Date('2026-01-15T00:00:00Z'),
        expiryDate: new Date('2027-12-31T00:00:00Z'),
        status: 'GOOD',
        locationCode: `A1-0${i + 1}`,
        locationName: `Kệ A1 - Ô 0${i + 1}`,
      },
    });

    await prisma.stockBalance.upsert({
      where: { lotId: lot.id },
      update: {
        quantityOnHand: 100,
        quantityReserved: 0,
      },
      create: {
        lotId: lot.id,
        quantityOnHand: 100,
        quantityReserved: 0,
      },
    });
  }
  console.log(`✓ Đã khởi tạo ${products.length} lô hàng & tồn kho mẫu cho ${warehouse.code}`);

  // 10. Tạo các Sales Orders với nhiều trạng thái
  const ordersToSeed = [
    {
      orderCode: 'SO-20260909-0001',
      retailerCode: 'DL-001',
      salesUsername: 'NVBH001',
      status: 'PENDING',
      orderType: 'LATER',
      createdAt: new Date('2026-09-09T08:15:00Z'),
      items: [
        { productId: products[1].id, quantity: 2, unitPrice: products[1].basePrice || 105000 },
        { productId: products[3].id, quantity: 2, unitPrice: products[3].basePrice || 120000 }
      ]
    },
    {
      orderCode: 'SO-20260909-0002',
      retailerCode: 'DL-002',
      salesUsername: 'NVBH002',
      status: 'PENDING', // Đơn hàng cố tình có số lượng lớn hơn tồn để test RPT005 thiếu tồn
      orderType: 'LATER',
      createdAt: new Date('2026-09-09T09:00:00Z'),
      items: [
        { productId: products[2].id, quantity: 9999, unitPrice: products[2].basePrice || 180000 }, // Thiếu tồn
        { productId: products[3].id, quantity: 2, unitPrice: products[3].basePrice || 320000 }
      ]
    },
    {
      orderCode: 'SO-20260909-0003',
      retailerCode: 'DL-003',
      salesUsername: 'NVBH001',
      status: 'ALLOCATED',
      orderType: 'LATER',
      createdAt: new Date('2026-09-08T14:30:00Z'),
      items: [
        { productId: products[0].id, quantity: 4, unitPrice: products[0].basePrice || 120000 },
        { productId: products[4]?.id || products[1].id, quantity: 6, unitPrice: products[4]?.basePrice || 150000 }
      ]
    },
    {
      orderCode: 'SO-20260909-0004',
      retailerCode: 'DL-004',
      salesUsername: 'NVBH003',
      status: 'SHIPPED',
      tripCode: 'TRIP-20260909-001',
      orderType: 'LATER',
      createdAt: new Date('2026-09-08T10:00:00Z'),
      items: [
        { productId: products[1].id, quantity: 8, unitPrice: products[1].basePrice || 250000 },
        { productId: products[3].id, quantity: 5, unitPrice: products[3].basePrice || 320000 }
      ]
    },
    {
      orderCode: 'SO-20260909-0005',
      retailerCode: 'DL-005',
      salesUsername: 'NVBH002',
      status: 'DELIVERED',
      tripCode: 'TRIP-20260909-001',
      orderType: 'LATER',
      createdAt: new Date('2026-09-07T11:20:00Z'),
      items: [
        { productId: products[0].id, quantity: 12, unitPrice: products[0].basePrice || 120000 }
      ]
    },
    {
      orderCode: 'SO-20260909-0006',
      retailerCode: 'DL-001',
      salesUsername: 'NVBH001',
      status: 'PAID',
      tripCode: 'TRIP-20260909-002',
      orderType: 'IMMEDIATE',
      createdAt: new Date('2026-09-06T09:10:00Z'),
      items: [
        { productId: products[2].id, quantity: 15, unitPrice: products[2].basePrice || 180000 }
      ]
    },
    {
      orderCode: 'SO-20260909-0007',
      retailerCode: 'DL-002',
      salesUsername: 'NVBH003',
      status: 'CANCELLED',
      orderType: 'LATER',
      createdAt: new Date('2026-09-08T16:00:00Z'),
      items: [
        { productId: products[3].id, quantity: 3, unitPrice: products[3].basePrice || 320000 }
      ]
    }
  ];

  for (const o of ordersToSeed) {
    const existing = await prisma.salesOrder.findUnique({ where: { orderCode: o.orderCode } });
    if (!existing) {
      const retailer = retailerMap[o.retailerCode];
      const salesUser = salesMap[o.salesUsername];
      const trip = o.tripCode ? tripMap[o.tripCode] : null;

      const order = await prisma.salesOrder.create({
        data: {
          orderCode: o.orderCode,
          distributorId: distributor.id,
          warehouseId: warehouse.id,
          retailerId: retailer.id,
          createdById: salesUser?.id,
          deliveryTripId: trip?.id || null,
          status: o.status,
          orderType: o.orderType,
          createdAt: o.createdAt,
          items: {
            create: o.items.map(it => ({
              productId: it.productId,
              quantity: it.quantity,
              unitPrice: it.unitPrice
            }))
          }
        },
        include: { items: true }
      });

      // Tạo log lịch sử trạng thái
      await prisma.orderStatusHistory.create({
        data: {
          salesOrderId: order.id,
          fromStatus: null,
          toStatus: 'PENDING',
          changedById: salesUser?.id || admin.id,
          changedAt: o.createdAt,
          notes: 'Tạo mới đơn hàng bởi ĐDKD'
        }
      });

      if (o.status !== 'PENDING') {
        await prisma.orderStatusHistory.create({
          data: {
            salesOrderId: order.id,
            fromStatus: 'PENDING',
            toStatus: o.status,
            changedById: admin.id,
            changedAt: new Date(o.createdAt.getTime() + 3600000),
            reason: o.status === 'CANCELLED' ? 'Khách hàng đổi ý, yêu cầu huỷ đơn' : null,
            notes: `Chuyển trạng thái sang ${o.status}`
          }
        });
      }

      // Nếu trạng thái ALLOCATED, phân bổ lô FEFO thử nghiệm
      if (o.status === 'ALLOCATED') {
        for (const item of order.items) {
          const lots = await prisma.stockLot.findMany({
            where: {
              productId: item.productId,
              warehouseId: warehouse.id,
              status: 'GOOD'
            },
            include: { stockBalance: true },
            orderBy: { expiryDate: 'asc' },
            take: 1
          });

          if (lots.length > 0) {
            await prisma.salesOrderItemAllocation.create({
              data: {
                salesOrderItemId: item.id,
                lotId: lots[0].id,
                quantity: item.quantity
              }
            });

            // Tăng quantityReserved
            await prisma.stockBalance.update({
              where: { lotId: lots[0].id },
              data: {
                quantityReserved: {
                  increment: item.quantity
                }
              }
            });
          }
        }
      }
    }
  }

  // 10. Suppliers (Nhà cung cấp)
  const sampleSuppliers = [
    { code: 'NCC-THP', name: 'Công ty Cổ phần Tập đoàn Tân Hiệp Phát', address: '219 Đại lộ Bình Dương, Thuận An, Bình Dương', phone: '02743755999' },
    { code: 'NCC-VINAMILK', name: 'Công ty Cổ phần Sữa Việt Nam (Vinamilk)', address: '10 Tân Trào, Tân Phú, Quận 7, TP. HCM', phone: '02854155555' },
    { code: 'NCC-MASAN', name: 'Công ty Cổ phần Hàng tiêu dùng Masan', address: 'Tầng 12, MPlaza Saigon, 39 Lê Duẩn, Quận 1, TP. HCM', phone: '02862563862' },
    { code: 'NCC-UNILEVER', name: 'Công ty TNHH Quốc tế Unilever Việt Nam', address: 'A2-3, KCN Tây Bắc Củ Chi, TP. HCM', phone: '02838236655' }
  ];

  for (const s of sampleSuppliers) {
    let sup = await prisma.supplier.findUnique({ where: { code: s.code } });
    if (!sup) {
      await prisma.supplier.create({ data: s });
    }
  }
  console.log("✓ Đã khởi tạo các Nhà cung cấp mẫu (Suppliers)");

  console.log("✓ Đã khởi tạo các Đơn hàng mẫu (Sales Orders) với đầy đủ trạng thái và line items!");
  console.log("Hoàn tất nạp dữ liệu mẫu!");
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
