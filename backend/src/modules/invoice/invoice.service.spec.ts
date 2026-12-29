import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { InvoiceService } from './invoice.service';
import { InvoiceRepository } from './invoice.repository';

describe('InvoiceService', () => {
  let service: InvoiceService;
  let invoiceRepo: {
    getInvoices: jest.Mock;
    getInvoiceById: jest.Mock;
    recordPayment: jest.Mock;
  };

  beforeEach(async () => {
    invoiceRepo = {
      getInvoices: jest.fn(),
      getInvoiceById: jest.fn(),
      recordPayment: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InvoiceService,
        { provide: InvoiceRepository, useValue: invoiceRepo },
      ],
    }).compile();

    service = module.get<InvoiceService>(InvoiceService);
  });

  const sampleInvoices = [
    {
      id: 1n,
      invoiceCode: 'INV-001',
      salesOrderId: 10n,
      invoiceDate: new Date('2025-01-01'),
      dueDate: new Date('2025-01-15'), // past => overdue
      subtotal: 1000000,
      vatRate: 10,
      vatAmount: 100000,
      invoiceDiscountAmount: 50000,
      totalAmount: 1050000,
      paidAmount: 0,
      status: 'UNPAID',
      salesOrder: {
        orderCode: 'SO-001',
        retailer: { id: 5n, code: 'DL01', name: 'Đại lý A', phone: '090', address: 'HCM' },
        items: [{ id: 100n, quantity: 10, unitPrice: 100000, product: { name: 'SP 1', sku: 'S1', unit: 'Thùng' } }],
      },
      payments: [],
    },
    {
      id: 2n,
      invoiceCode: 'INV-002',
      salesOrderId: 11n,
      invoiceDate: new Date('2026-01-01'),
      dueDate: new Date('2099-01-01'),
      subtotal: 500000,
      vatRate: 0,
      vatAmount: 0,
      invoiceDiscountAmount: 0,
      totalAmount: 500000,
      paidAmount: 500000,
      status: 'PAID',
      salesOrder: { orderCode: 'SO-002', retailer: null, items: [] },
      payments: [{ id: 20n, amount: 500000, paymentMethod: 'CASH', paymentDate: new Date(), note: 'Đủ', createdAt: new Date() }],
    },
  ];

  it('lists invoices, flags OVERDUE status, and calculates remaining debt', async () => {
    invoiceRepo.getInvoices.mockResolvedValue({
      invoices: sampleInvoices,
      total: 2,
      summary: { totalDebt: 1050000 },
    });

    const res = await service.getInvoices(1, { page: '1', limit: '25' });

    expect(res.data[0]).toMatchObject({
      id: '1',
      status: 'OVERDUE',
      isOverdue: true,
      remainingDebt: 1050000,
    });
    expect(res.data[1]).toMatchObject({
      id: '2',
      status: 'PAID',
      isOverdue: false,
      remainingDebt: 0,
      paymentCount: 1,
    });
  });

  it('returns detailed invoice by id or throws NotFoundException when not found', async () => {
    invoiceRepo.getInvoiceById.mockResolvedValueOnce(null);
    await expect(service.getInvoiceById(99, 1)).rejects.toThrow(NotFoundException);

    invoiceRepo.getInvoiceById.mockResolvedValueOnce(sampleInvoices[0]);
    const detail = await service.getInvoiceById(1, 1);
    expect(detail?.orderItems).toHaveLength(1);
    expect(detail?.status).toBe('OVERDUE');
  });

  it('records payment and serializes response', async () => {
    invoiceRepo.recordPayment.mockResolvedValue({
      payment: { id: 30n, amount: 200000, paymentMethod: 'BANK_TRANSFER', paymentDate: new Date(), note: 'Đợt 1' },
      invoice: { id: 1n, paidAmount: 200000, status: 'PARTIALLY_PAID' },
    });

    const res = await service.recordPayment(1, 1, { amount: 200000, paymentMethod: 'BANK_TRANSFER' });

    expect(res.success).toBe(true);
    expect(res.payment.id).toBe('30');
    expect(res.invoice.status).toBe('PARTIALLY_PAID');
  });

  it('exports invoices Excel buffer', async () => {
    invoiceRepo.getInvoices.mockResolvedValue({
      invoices: [
        ...sampleInvoices,
        { ...sampleInvoices[1], id: 3n, status: 'PARTIALLY_PAID', paidAmount: 100000 },
        { ...sampleInvoices[1], id: 4n, status: 'OTHER' },
      ],
    });

    const buf = await service.exportInvoicesExcel(1, {});
    expect(Buffer.isBuffer(buf) || buf instanceof Uint8Array).toBe(true);
    expect(buf.byteLength).toBeGreaterThan(1000);
  });
});
