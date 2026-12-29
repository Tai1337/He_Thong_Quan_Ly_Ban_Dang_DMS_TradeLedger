import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SalesOrderService } from './sales-order.service';
import { SalesOrderRepository } from './sales-order.repository';
import { PrismaService } from '../../prisma/prisma.service';
import { PromotionService } from '../promotion/promotion.service';

describe('SalesOrderService (full lifecycle)', () => {
  let service: SalesOrderService;
  let prisma: any;
  let repo: any;
  let promotionService: any;

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn(async (arg: any) => {
        if (typeof arg === 'function') return arg(prisma);
        return Promise.all(arg);
      }),
      $queryRawUnsafe: jest.fn().mockResolvedValue([]),
      salesOrder: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      salesOrderItem: {
        findUnique: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: 99n }),
        update: jest.fn().mockResolvedValue({ id: 99n }),
        delete: jest.fn().mockResolvedValue({}),
        deleteMany: jest.fn().mockResolvedValue({}),
      },
      salesOrderItemAllocation: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({}),
        deleteMany: jest.fn().mockResolvedValue({}),
      },
      stockLot: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      stockBalance: {
        findUnique: jest.fn(),
        create: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockResolvedValue({}),
      },
      inventoryTransaction: {
        create: jest.fn().mockResolvedValue({}),
      },
      orderStatusHistory: {
        create: jest.fn().mockResolvedValue({}),
      },
      deliveryTrip: {
        findUnique: jest.fn(),
      },
      product: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    repo = {
      findSalesOrdersByDistributor: jest.fn(),
      getTotalAvailableStock: jest.fn(),
      findSalesOrderById: jest.fn(),
      findAvailableDeliveryTrips: jest.fn(),
      findSalesOrderMetaOptions: jest.fn(),
      getSalesSummaryAnalytics: jest.fn(),
    };

    promotionService = {
      evaluateOrderPromotions: jest.fn(),
      allocateDiscountsToOrderLines: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SalesOrderService,
        { provide: PrismaService, useValue: prisma },
        { provide: SalesOrderRepository, useValue: repo },
        { provide: PromotionService, useValue: promotionService },
      ],
    }).compile();

    service = module.get<SalesOrderService>(SalesOrderService);
  });

  describe('getSalesOrdersWithKPIs & getOrderDetail', () => {
    it('supports stockFilter enough/shortage and unclosed orders KPI', async () => {
      repo.findSalesOrdersByDistributor.mockResolvedValue({
        total: 2,
        orders: [
          {
            id: 1n,
            orderCode: 'SO-1',
            retailerId: 10n,
            warehouseId: 2n,
            status: 'PENDING',
            orderType: 'IMMEDIATE',
            createdAt: new Date('2026-03-01'),
            invoice: { totalAmount: 500000 },
            items: [{ productId: 100n, quantity: 10, unitPrice: 50000, discountAmount: 0, isPromotion: false }],
          },
          {
            id: 2n,
            orderCode: 'SO-2',
            retailerId: 11n,
            warehouseId: 2n,
            status: 'ALLOCATED',
            orderType: 'LATER',
            createdAt: new Date('2026-03-01'),
            items: [
              { productId: 101n, quantity: 5, unitPrice: 20000, allocations: [{ quantity: 3 }] },
            ],
          },
        ],
      });
      repo.getTotalAvailableStock.mockResolvedValue(20);
      prisma.salesOrder.findMany.mockResolvedValue([
        { invoice: { totalAmount: 300000 }, items: [] },
        { invoice: null, items: [{ quantity: 2, unitPrice: 50000 }] },
      ]);

      const enough = await service.getSalesOrdersWithKPIs(1, { stockFilter: 'enough' } as any);
      expect(enough.data).toHaveLength(1);
      expect(enough.data[0].id).toBe('1');
      expect(enough.kpis.unclosedOrdersCount).toBe(2);
      expect(enough.kpis.unclosedOrdersAmount).toBe(400000);

      const shortage = await service.getSalesOrdersWithKPIs(1, { stockFilter: 'shortage' } as any);
      expect(shortage.data).toHaveLength(1);
      expect(shortage.data[0].id).toBe('2');
    });

    it('uses bulk stock lookup and SQL unclosed summary when repository provides them', async () => {
      repo.getBulkAvailableStock = jest.fn().mockResolvedValue(new Map([['2_100', 5]]));
      repo.getUnclosedOrdersSummary = jest.fn().mockResolvedValue({ count: 3, amount: 750000 });
      repo.findSalesOrdersByDistributor.mockResolvedValue({
        total: 1,
        orders: [
          {
            id: 1n,
            orderCode: 'SO-BULK',
            retailerId: 10n,
            warehouseId: 2n,
            status: 'PENDING',
            orderType: 'IMMEDIATE',
            createdAt: new Date('2026-03-01'),
            items: [
              { productId: 100n, quantity: 4, unitPrice: 10000, discountAmount: 0, isPromotion: false },
              { productId: 100n, quantity: 2, unitPrice: 0, discountAmount: 0, isPromotion: true },
            ],
          },
        ],
      });

      const res = await service.getSalesOrdersWithKPIs(1, { page: 1, limit: 10 } as any);
      expect(repo.getBulkAvailableStock).toHaveBeenCalledTimes(1);
      expect(repo.getTotalAvailableStock).not.toHaveBeenCalled();
      expect(repo.getUnclosedOrdersSummary).toHaveBeenCalledWith(1);
      expect(res.data[0].isShortage).toBe(true);
      expect(res.kpis.unclosedOrdersCount).toBe(3);
      expect(res.kpis.unclosedOrdersAmount).toBe(750000);
    });

    it('formats full order detail with allocations, deliveryTrip, and statusHistory', async () => {
      repo.findSalesOrderById.mockResolvedValue({
        id: 1n,
        orderCode: 'SO-001',
        distributorId: 1n,
        warehouseId: 2n,
        warehouse: { name: 'Kho 1' },
        retailerId: 5n,
        retailer: { code: 'DL1', name: 'ĐL 1', phone: '090', address: 'HCM', latitude: 10.7, longitude: 106.6 },
        createdBy: { username: 'sales1', fullName: 'NV 1' },
        createdAt: new Date('2026-03-01'),
        status: 'ALLOCATED',
        orderType: 'IMMEDIATE',
        deliveryTrip: { id: 8n, tripCode: 'TR-1', status: 'PLANNING', driver: { fullName: 'TX 1', phone: '091' } },
        items: [
          {
            id: 50n,
            productId: 10n,
            product: { sku: 'S1', name: 'SP 1', unit: 'Thùng' },
            quantity: 5,
            unitPrice: 100000,
            isPromotion: false,
            discountAmount: 20000,
            appliedPromotionId: 3n,
            appliedPromotion: { name: 'KM 3' },
            allocations: [
              { id: 1n, lotId: 2n, quantity: 5, stockLot: { lotNumber: 'L1', expiryDate: new Date('2027-01-01') } },
            ],
          },
        ],
        statusHistory: [
          { id: 1n, fromStatus: 'PENDING', toStatus: 'ALLOCATED', changedBy: { fullName: 'KT' }, changedAt: new Date() },
        ],
      });
      repo.getTotalAvailableStock.mockResolvedValue(20);

      const detail = await service.getOrderDetail(1, 1);
      expect(detail.finalAmount).toBe(480000);
      expect(detail.deliveryTrip?.tripCode).toBe('TR-1');
      expect(detail.items[0].allocations).toHaveLength(1);
      expect(detail.statusHistory).toHaveLength(1);
    });
  });

  describe('confirmOrder & bulkConfirmOrders (FEFO)', () => {
    it('validates order existence, status, items, and stock shortage', async () => {
      prisma.salesOrder.findFirst.mockResolvedValueOnce(null);
      await expect(service.confirmOrder(99, 1)).rejects.toThrow('không tồn tại');

      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'DELIVERED', items: [] });
      await expect(service.confirmOrder(1, 1)).rejects.toThrow('chỉ có thể xác nhận');

      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'PENDING', items: [] });
      await expect(service.confirmOrder(1, 1)).rejects.toThrow('không có sản phẩm');

      prisma.salesOrder.findFirst.mockResolvedValueOnce({
        id: 1n,
        status: 'PENDING',
        items: [{ productId: 10n, quantity: 0 }],
      });
      await expect(service.confirmOrder(1, 1)).rejects.toThrow('số lượng > 0');

      // Insufficient stock
      prisma.salesOrder.findFirst.mockResolvedValueOnce({
        id: 1n,
        warehouseId: 2n,
        status: 'PENDING',
        items: [{ id: 5n, productId: 10n, quantity: 10, product: { name: 'SP 1', sku: 'S1' } }],
      });
      prisma.stockLot.findMany.mockResolvedValueOnce([
        { id: 100n, stockBalance: { quantityOnHand: 5, quantityReserved: 2 } }, // avail 3 < 10
      ]);
      await expect(service.confirmOrder(1, 1)).rejects.toThrow('không đủ tồn kho khả dụng');
    });

    it('allocates across multiple lots in FEFO order and handles bulkConfirmOrders', async () => {
      const orderMock = {
        id: 1n,
        warehouseId: 2n,
        status: 'PENDING',
        items: [{ id: 5n, productId: 10n, quantity: 10, product: { name: 'SP 1', sku: 'S1' } }],
      };
      const lotsMock = [
        { id: 100n, stockBalance: { quantityOnHand: 6, quantityReserved: 0 } },
        { id: 101n, stockBalance: { quantityOnHand: 10, quantityReserved: 2 } },
      ];
      prisma.salesOrder.findFirst.mockResolvedValueOnce(orderMock);
      prisma.stockLot.findMany
        .mockResolvedValueOnce(lotsMock) // pre-check
        .mockResolvedValueOnce(lotsMock); // allocation
      prisma.$queryRawUnsafe.mockResolvedValueOnce([
        { lot_id: 100n, quantity_on_hand: 6, quantity_reserved: 0 },
        { lot_id: 101n, quantity_on_hand: 10, quantity_reserved: 2 },
      ]);

      const res = await service.confirmOrder(1, 1, 9);
      expect(res.status).toBe('ALLOCATED');
      expect(prisma.salesOrderItemAllocation.create).toHaveBeenCalledTimes(2);
      expect(prisma.stockBalance.update).toHaveBeenCalledWith({
        where: { lotId: 100n },
        data: { quantityReserved: { increment: 6 } },
      });
      expect(prisma.stockBalance.update).toHaveBeenCalledWith({
        where: { lotId: 101n },
        data: { quantityReserved: { increment: 4 } },
      });

      // bulkConfirmOrders
      await expect(service.bulkConfirmOrders([], 1)).rejects.toThrow('ít nhất một đơn hàng');
      jest
        .spyOn(service, 'confirmOrder')
        .mockResolvedValueOnce({ success: true } as any)
        .mockRejectedValueOnce(new Error('Thiếu tồn'));
      const bulk = await service.bulkConfirmOrders([1, 2], 1, 9);
      expect(bulk.successCount).toBe(1);
      expect(bulk.failedCount).toBe(1);
    });
  });

  describe('cancelOrder, assignDeliveryTrip, unassignDeliveryTrip, submitOrder, closeOrder', () => {
    it('cancels ALLOCATED order and releases reserved stock', async () => {
      await expect(service.cancelOrder(1, 1, 9, '  ')).rejects.toThrow('lý do huỷ');

      prisma.salesOrder.findFirst.mockResolvedValueOnce(null);
      await expect(service.cancelOrder(1, 1, 9, 'Khách hủy')).rejects.toThrow('không tồn tại');

      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'SHIPPED', items: [] });
      await expect(service.cancelOrder(1, 1, 9, 'Khách hủy')).rejects.toThrow('Không thể huỷ');

      prisma.salesOrder.findFirst.mockResolvedValueOnce({
        id: 1n,
        status: 'ALLOCATED',
        items: [{ id: 5n, allocations: [{ lotId: 100n, quantity: 6 }] }],
      });
      const res = await service.cancelOrder(1, 1, 9, 'Khách hủy');
      expect(res.status).toBe('CANCELLED');
      expect(prisma.stockBalance.update).toHaveBeenCalledWith({
        where: { lotId: 100n },
        data: { quantityReserved: { decrement: 6 } },
      });
    });

    it('assigns and unassigns delivery trip, submits order, and closes order', async () => {
      await expect(service.assignDeliveryTrip(1, 1, undefined)).rejects.toThrow('chọn chuyến xe');
      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'PENDING' });
      await expect(service.assignDeliveryTrip(1, 1, 10)).rejects.toThrow('ALLOCATED');

      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'ALLOCATED' });
      prisma.deliveryTrip.findUnique.mockResolvedValueOnce(null);
      await expect(service.assignDeliveryTrip(1, 1, 10)).rejects.toThrow('không tồn tại');

      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'ALLOCATED' });
      prisma.deliveryTrip.findUnique.mockResolvedValueOnce({ id: 10n, tripCode: 'TR-10', driver: { fullName: 'TX' } });
      expect((await service.assignDeliveryTrip(1, 1, 10, 9)).status).toBe('SHIPPED');

      // unassignDeliveryTrip
      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'ALLOCATED' });
      await expect(service.unassignDeliveryTrip(1, 1, 9)).rejects.toThrow('SHIPPED');
      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'SHIPPED', deliveryTrip: { tripCode: 'TR-10' } });
      expect((await service.unassignDeliveryTrip(1, 1, 9, 'Đổi xe')).status).toBe('ALLOCATED');

      // submitOrder
      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'ALLOCATED' });
      await expect(service.submitOrder(1, 1)).rejects.toThrow('PENDING');
      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'PENDING' });
      expect((await service.submitOrder(1, 1, 9)).status).toBe('SUBMITTED');

      // closeOrder
      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'SHIPPED' });
      await expect(service.closeOrder(1, 1)).rejects.toThrow('DELIVERED');
      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'DELIVERED' });
      expect((await service.closeOrder(1, 1, 9)).status).toBe('PAID');
    });
  });

  describe('confirmDelivery', () => {
    it('handles delivery failure (reverts to ALLOCATED) and delivery success (deducts allocated & fallback lots)', async () => {
      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'PENDING', items: [] });
      await expect(service.confirmDelivery(1, 1)).rejects.toThrow('SHIPPED');

      // Failure branch
      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'SHIPPED', items: [] });
      const failRes = await service.confirmDelivery(1, 1, 9, false, 'Đóng cửa');
      expect(failRes.status).toBe('ALLOCATED');

      // Success branch: item 1 has allocation, item 2 has fallback existing lot, item 3 creates fallback lot
      prisma.salesOrder.findFirst.mockResolvedValueOnce({
        id: 1n,
        warehouseId: 2n,
        status: 'SHIPPED',
        items: [
          { id: 10n, productId: 1n, quantity: 5, unitPrice: 10000, allocations: [{ lotId: 100n, quantity: 5 }] },
          { id: 11n, productId: 2n, quantity: 3, unitPrice: 20000, allocations: [] },
          { id: 12n, productId: 3n, quantity: 2, unitPrice: 30000, allocations: [] },
        ],
      });
      prisma.stockLot.findFirst
        .mockResolvedValueOnce({ id: 200n }) // fallback lot exists
        .mockResolvedValueOnce(null); // fallback lot missing -> create
      prisma.stockBalance.findUnique.mockResolvedValueOnce({ lotId: 200n, quantityOnHand: 10 });
      prisma.stockLot.create.mockResolvedValueOnce({ id: 300n });

      const okRes = await service.confirmDelivery(1, 1, 9, true);
      expect(okRes.status).toBe('DELIVERED');
      expect(prisma.inventoryTransaction.create).toHaveBeenCalledTimes(3);
    });
  });

  describe('createNewSalesOrder, updateOrderItemQuantity, addOrderItem, removeOrderItem', () => {
    it('validates and creates a new sales order', async () => {
      await expect(service.createNewSalesOrder({ warehouseId: 1, items: [] } as any, 1)).rejects.toThrow('khách hàng');
      await expect(service.createNewSalesOrder({ retailerId: 1, items: [] } as any, 1)).rejects.toThrow('kho xuất');
      await expect(service.createNewSalesOrder({ retailerId: 1, warehouseId: 1, items: [] } as any, 1)).rejects.toThrow('1 sản phẩm');
      await expect(
        service.createNewSalesOrder(
          { retailerId: 1, warehouseId: 'abc', items: [{ productId: 10, quantity: 1, unitPrice: 1000 }] } as any,
          1,
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.createNewSalesOrder(
          { retailerId: 1, warehouseId: 1, items: [{ productId: 10, quantity: 0, unitPrice: 1000 }] } as any,
          1,
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.createNewSalesOrder(
          { retailerId: 1, warehouseId: 1, items: [{ productId: 10, quantity: -2, unitPrice: 1000 }] } as any,
          1,
        ),
      ).rejects.toThrow(BadRequestException);

      prisma.salesOrder.create.mockResolvedValueOnce({
        id: 77n,
        orderCode: 'SO-20260301-12345',
        status: 'PENDING',
        items: [{ quantity: 5, unitPrice: 10000 }],
      });

      const created = await service.createNewSalesOrder(
        {
          retailerId: 1,
          warehouseId: 2,
          notes: 'Giao sáng',
          items: [
            { productId: 10, quantity: 5, unitPrice: 10000 },
            { productId: 11, quantity: 1, unitPrice: 10000, isPromotion: true },
          ],
        },
        1,
        9,
      );
      expect(created.success).toBe(true);
      expect(created.data.totalAmount).toBe(50000);
    });

    it('updates item quantity, adds item, and removes item including ALLOCATED FEFO reallocation', async () => {
      await expect(service.updateOrderItemQuantity(1, 10, -1, 1)).rejects.toThrow('không hợp lệ');

      // Update ALLOCATED order item qty -> triggers reallocateLotsForOrder
      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, warehouseId: 2n, status: 'ALLOCATED', deliveryTripId: null });
      prisma.salesOrderItem.findUnique.mockResolvedValueOnce({ id: 10n, quantity: 5, product: { name: 'SP 1' } });
      prisma.salesOrder.findUnique.mockResolvedValueOnce({
        id: 1n,
        warehouseId: 2n,
        items: [
          { id: 10n, productId: 100n, quantity: 3, product: { name: 'SP 1', sku: 'S1' }, allocations: [{ lotId: 50n, quantity: 5 }] },
        ],
      });
      prisma.stockLot.findMany.mockResolvedValueOnce([
        { id: 50n, stockBalance: { quantityOnHand: 10, quantityReserved: 0 } },
      ]);

      const upd = await service.updateOrderItemQuantity(1, 10, 3, 1, 9, 'Điều chỉnh');
      expect(upd.newQuantity).toBe(3);

      // addOrderItem (existing + new)
      await expect(service.addOrderItem(1, 1, 9, { quantity: 1 })).rejects.toThrow('chọn sản phẩm');
      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'PENDING', deliveryTripId: null });
      prisma.product.findUnique.mockResolvedValueOnce({ id: 100n, name: 'SP 1', basePrice: 15000 });
      prisma.salesOrderItem.findUnique.mockResolvedValueOnce({ id: 10n });
      await service.addOrderItem(1, 1, 9, { productId: 100, quantity: 2 });
      expect(prisma.salesOrderItem.update).toHaveBeenCalled();

      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'PENDING', deliveryTripId: null });
      prisma.product.findUnique.mockResolvedValueOnce({ id: 101n, name: 'SP 2', basePrice: 20000 });
      prisma.salesOrderItem.findUnique.mockResolvedValueOnce(null);
      await service.addOrderItem(1, 1, 9, { productId: 101, quantity: 1 });
      expect(prisma.salesOrderItem.create).toHaveBeenCalled();

      // removeOrderItem (guard <=1 item, then ALLOCATED remove)
      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'PENDING', items: [{ id: 10n }] });
      await expect(service.removeOrderItem(1, 10, 1, 9)).rejects.toThrow('ít nhất 1 sản phẩm');

      prisma.salesOrder.findFirst.mockResolvedValueOnce({ id: 1n, status: 'ALLOCATED', items: [{ id: 10n }, { id: 11n }] });
      prisma.salesOrderItem.findUnique.mockResolvedValueOnce({ id: 10n, salesOrderId: 1n, product: { name: 'SP 1' } });
      prisma.salesOrderItemAllocation.findMany.mockResolvedValueOnce([{ lotId: 50n, quantity: 2 }]);
      prisma.salesOrder.findUnique.mockResolvedValueOnce({
        id: 1n,
        warehouseId: 2n,
        items: [{ id: 11n, productId: 101n, quantity: 1, product: { name: 'SP 2', sku: 'S2' }, allocations: [] }],
      });
      prisma.stockLot.findMany.mockResolvedValueOnce([
        { id: 51n, stockBalance: { quantityOnHand: 5, quantityReserved: 0 } },
      ]);
      const rem = await service.removeOrderItem(1, 10, 1, 9);
      expect(rem.success).toBe(true);
    });
  });

  describe('syncOrderItemsAndPromotions & metadata/analytics', () => {
    it('syncs paid items, free gifts, discounts, and reallocates FEFO on ALLOCATED order', async () => {
      await expect(service.syncOrderItemsAndPromotions(1, 1, 9, { items: [] })).rejects.toThrow('ít nhất 1 sản phẩm');

      prisma.product.findMany.mockResolvedValueOnce([
        { id: 1n, sku: 'S1', name: 'SP 1', basePrice: 100000 },
        { id: 2n, sku: 'S2', name: 'SP 2', basePrice: 50000 },
      ]);
      prisma.salesOrder.findFirst.mockResolvedValueOnce({
        id: 1n,
        distributorId: 1n,
        warehouseId: 2n,
        status: 'ALLOCATED',
        deliveryTripId: null,
        items: [
          {
            id: 10n,
            productId: 1n,
            quantity: 2,
            isPromotion: false,
            product: { sku: 'S1', name: 'SP 1' },
            allocations: [{ lotId: 50n, quantity: 2 }],
          },
          {
            id: 11n,
            productId: 3n,
            quantity: 1,
            isPromotion: false,
            product: { sku: 'S3', name: 'SP 3' },
            allocations: [],
          },
        ],
      });
      promotionService.evaluateOrderPromotions.mockResolvedValueOnce({
        appliedPromotions: [{ name: 'KM 10%' }],
        totalDiscountAmount: 50000,
        finalAmount: 500000,
        freeItems: [{ productId: '5', quantity: 1, appliedPromotionId: '30', productName: 'Quà 5' }],
      });
      promotionService.allocateDiscountsToOrderLines.mockReturnValueOnce([
        { key: '1', discountAmount: 50000, appliedPromotionId: '10' },
        { key: '2', discountAmount: 0, appliedPromotionId: null },
      ]);
      prisma.salesOrder.findUnique.mockResolvedValueOnce({
        id: 1n,
        warehouseId: 2n,
        items: [{ id: 10n, productId: 1n, quantity: 5, product: { name: 'SP 1', sku: 'S1' }, allocations: [] }],
      });
      prisma.stockLot.findMany.mockResolvedValueOnce([
        { id: 50n, stockBalance: { quantityOnHand: 20, quantityReserved: 0 } },
      ]);

      const synced = await service.syncOrderItemsAndPromotions(1, 1, 9, {
        items: [
          { productId: '1', quantity: 5, unitPrice: 100000 },
          { productId: '2', quantity: 1, unitPrice: 50000 },
        ],
      });
      expect(synced.success).toBe(true);
      expect(synced.totalDiscountAmount).toBe(50000);
      expect(prisma.salesOrderItem.deleteMany).toHaveBeenCalled();
      expect(prisma.salesOrderItem.create).toHaveBeenCalled();
    });

    it('returns available delivery trips, order metadata with stock, and sales analytics', async () => {
      repo.findAvailableDeliveryTrips.mockResolvedValue([
        { id: 1n, tripCode: 'TR-1', status: 'PLANNING', driver: { fullName: 'TX 1', phone: '090' }, warehouse: { name: 'Kho 1' }, salesOrders: [{}] },
      ]);
      const trips = await service.getAvailableDeliveryTrips(1, 2);
      expect(trips[0].orderCount).toBe(1);

      repo.findSalesOrderMetaOptions.mockResolvedValue({
        retailers: [{ id: 1n, code: 'R1', name: 'ĐL 1', phone: '090', address: 'HCM' }],
        warehouses: [{ id: 2n, code: 'K1', name: 'Kho 1', type: 'SALES' }],
        products: [{ id: 10n, sku: 'S1', name: 'SP 1', unit: 'Thùng', basePrice: 10000 }],
      });
      repo.getTotalAvailableStock.mockResolvedValue(50);
      const meta = await service.getSalesOrderMetadata(1);
      expect(meta.products[0].availableStock).toBe(50);

      repo.findSalesOrderById.mockResolvedValueOnce(null);
      await expect(service.getOrderDetail(999, 1)).rejects.toThrow(NotFoundException);

      repo.getSalesSummaryAnalytics.mockResolvedValue({
        statusCounts: [{ status: 'PAID', _count: { id: 5 } }],
        totalRevenueAgg: { _sum: { totalAmount: 1000000, paidAmount: 600000 } },
      });
      const analytics = await service.getSalesAnalytics(1, {});
      expect(analytics).toEqual({
        statusCounts: { PAID: 5 },
        totalRevenue: 1000000,
        totalPaid: 600000,
        totalDebt: 400000,
      });
    });
  });
});
