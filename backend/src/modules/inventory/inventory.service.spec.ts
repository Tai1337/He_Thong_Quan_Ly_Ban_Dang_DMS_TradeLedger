import { Test, TestingModule } from '@nestjs/testing';
import { InventoryService } from './inventory.service';
import { InventoryRepository } from './inventory.repository';

describe('InventoryService', () => {
  let service: InventoryService;
  let inventoryRepository: {
    getInventoryLotsRpt083: jest.Mock;
    getInventoryTransactions: jest.Mock;
  };

  beforeEach(async () => {
    inventoryRepository = {
      getInventoryLotsRpt083: jest.fn(),
      getInventoryTransactions: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InventoryService,
        { provide: InventoryRepository, useValue: inventoryRepository },
      ],
    }).compile();

    service = module.get<InventoryService>(InventoryService);
  });

  describe('getInventoryRpt083Service', () => {
    it('calculates big/small unit split and amount per stock lot', async () => {
      inventoryRepository.getInventoryLotsRpt083.mockResolvedValue({
        lots: [
          {
            id: 101n,
            lotNumber: 'LOT-001',
            status: 'GOOD',
            manufactureDate: new Date('2026-01-15'),
            stockBalance: { quantityOnHand: 55 },
            product: {
              sku: 'SKU-01',
              name: 'Mì Omachi',
              productType: 'FG',
              conversionRate: 24,
              basePrice: 10000,
              unit: 'Thùng',
              retailUnit: 'Gói',
            },
          },
          {
            id: 102n,
            lotNumber: 'LOT-002',
            status: 'DEFECTIVE',
            manufactureDate: null,
            stockBalance: null,
            product: {
              sku: 'SKU-02',
              name: 'Nước mắm Chin-su',
              productType: null,
              conversionRate: 0,
              basePrice: 0,
              unit: null,
              retailUnit: null,
            },
          },
        ],
        total: 2,
      });

      const res = await service.getInventoryRpt083Service(1, { page: '1', limit: '20' });

      expect(res.data).toHaveLength(2);
      expect(res.data[0]).toMatchObject({
        id: '101',
        index: 1,
        productCode: 'SKU-01',
        qtyBig: 2,
        qtySmall: 7,
        totalSmall: 55,
        amount: 550000,
        status: 'GOOD',
      });
      expect(res.data[1]).toMatchObject({
        id: '102',
        qtyBig: 0,
        qtySmall: 0,
        unitBig: 'Thùng',
        unitSmall: 'Gói',
        mfgDate: '',
      });
      expect(res.pagination).toEqual({ total: 2, page: 1, limit: 20 });
    });
  });

  describe('getInventoryRpt083ExportService', () => {
    it('overrides pagination limit to 100000 and maps warehouse/status labels', async () => {
      inventoryRepository.getInventoryLotsRpt083.mockResolvedValue({
        lots: [
          {
            id: 1n,
            status: 'GOOD',
            lotNumber: 'L1',
            manufactureDate: new Date('2026-02-01'),
            expiryDate: new Date('2027-02-01'),
            stockBalance: { quantityOnHand: 30 },
            warehouse: {
              code: 'KHO-1',
              name: 'Kho chính',
              type: 'SALES',
              distributor: { code: 'NPP-1', name: 'NPP 1', channel: 'GT', region: 'MN' },
            },
            product: {
              sku: 'SKU-1',
              name: 'SP 1',
              conversionRate: 12,
              basePrice: 5000,
              status: true,
              category: { name: 'Gia vị' },
            },
          },
          {
            id: 2n,
            status: 'DEFECTIVE',
            lotNumber: 'L2',
            manufactureDate: null,
            expiryDate: null,
            stockBalance: { quantityOnHand: 5 },
            warehouse: { type: 'VANSALE' },
            product: { sku: 'SKU-2', name: 'SP 2', conversionRate: 1, basePrice: 2000, status: false },
          },
        ],
      });

      const rows = await service.getInventoryRpt083ExportService(1, { page: 2, limit: 10 });

      expect(inventoryRepository.getInventoryLotsRpt083).toHaveBeenCalledWith(1, { limit: 100000 });
      expect(rows[0]).toMatchObject({
        distCode: 'NPP-1',
        status: 'Good',
        locationType: 'Kho hàng bán',
        saleStatus: 'Đang bán',
        qtyBig: 2,
        qtySmall: 6,
      });
      expect(rows[1]).toMatchObject({
        status: 'Defective',
        locationType: 'Kho hàng NVBH',
        saleStatus: 'Ngừng bán',
      });
    });
  });

  describe('getTransactionsService & exportTransactionsExcelService', () => {
    const sampleTransactions = [
      {
        id: 50n,
        transactionCode: 'TXN-IN-01',
        direction: 'IN',
        quantity: 20,
        unitPrice: 15000,
        referenceType: 'PURCHASE_ORDER',
        referenceId: 9n,
        referenceCode: 'PO-001',
        createdAt: new Date('2026-03-01T08:00:00Z'),
        stockLot: {
          id: 5n,
          lotNumber: 'LOT-A',
          manufactureDate: new Date('2026-01-01'),
          expiryDate: new Date('2027-01-01'),
          status: 'GOOD',
          product: { id: 1n, sku: 'SKU-A', name: 'SP A', unit: 'Thùng', retailUnit: 'Gói', conversionRate: 12 },
        },
        warehouse: { id: 2n, code: 'KHO-A', name: 'Kho A' },
        createdBy: { id: 3n, fullName: 'Thủ kho A', email: 'tk@npp.vn' },
      },
      {
        id: 51n,
        transactionCode: 'TXN-OUT-01',
        direction: 'OUT',
        quantity: 5,
        unitPrice: 15000,
        referenceType: 'SALES_ORDER',
        referenceId: null,
        referenceCode: 'SO-001',
        createdAt: new Date('2026-03-02T09:00:00Z'),
        stockLot: null,
        warehouse: null,
        createdBy: null,
      },
    ];

    it('formats paginated inventory transactions and totals', async () => {
      inventoryRepository.getInventoryTransactions.mockResolvedValue({
        transactions: sampleTransactions,
        total: 2,
        summary: { totalIn: 20, totalOut: 5 },
      });

      const res = await service.getTransactionsService(1, { page: '1', limit: '25' });

      expect(res.data[0]).toMatchObject({
        id: '50',
        transactionCode: 'TXN-IN-01',
        totalAmount: 300000,
        referenceId: '9',
      });
      expect(res.data[1].createdBy.fullName).toBe('Hệ thống');
      expect(res.pagination.totalPages).toBe(1);
    });

    it('generates a valid Excel buffer for transactions export', async () => {
      inventoryRepository.getInventoryTransactions.mockResolvedValue({
        transactions: [
          ...sampleTransactions,
          { id: 52n, transactionCode: 'TXN-3', direction: 'IN', quantity: 1, referenceType: 'INVENTORY_COUNT' },
          { id: 53n, transactionCode: 'TXN-4', direction: 'OUT', quantity: 1, referenceType: 'INVENTORY_ADJUSTMENT' },
          { id: 54n, transactionCode: 'TXN-5', direction: 'IN', quantity: 1, referenceType: 'STOCK_TRANSFER' },
          { id: 55n, transactionCode: 'TXN-6', direction: 'OUT', quantity: 1, referenceType: 'PURCHASE_RETURN' },
          { id: 56n, transactionCode: 'TXN-7', direction: 'IN', quantity: 1, referenceType: '' },
        ],
      });

      const buffer = await service.exportTransactionsExcelService(1, {});

      expect(Buffer.isBuffer(buffer) || buffer instanceof Uint8Array).toBe(true);
      expect(buffer.byteLength).toBeGreaterThan(1000);
    });
  });
});
