import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ReportDataService } from './report-data.service';

const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  RENT: 'Thuê kho & Mặt bằng',
  SALARY: 'Lương nhân sự & Hoa hồng',
  MARKETING: 'Marketing & Trưng bày',
  LOGISTICS: 'Vận chuyển & Xăng dầu',
  UTILITY: 'Điện nước & Vận hành',
  OTHER: 'Chi phí khác',
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Tiền mặt (COD)',
  BANK_TRANSFER: 'Chuyển khoản ngân hàng',
  VIETQR: 'Chuyển khoản VietQR',
  CHECK: 'Séc / Khác',
};

@Injectable()
export class FinanceReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reportDataService: ReportDataService,
  ) {}

  private buildDateRange(filters: { dateFrom?: string; dateTo?: string; fiscalYear?: any }) {
    if (filters.dateFrom || filters.dateTo) {
      const start = filters.dateFrom ? new Date(`${filters.dateFrom}T00:00:00`) : new Date(2020, 0, 1);
      const end = filters.dateTo ? new Date(`${filters.dateTo}T23:59:59.999`) : new Date();
      return { start, end };
    }
    const fy = Number(filters.fiscalYear) || new Date().getFullYear();
    return {
      start: new Date(fy, 0, 1, 0, 0, 0, 0),
      end: new Date(fy, 11, 31, 23, 59, 59, 999),
      fiscalYear: fy,
    };
  }

  /**
   * 1. Báo cáo Công nợ Phải thu & Tuổi nợ Đại lý (RPT084)
   */
  async getArAgingReport(distributorId: string | number | bigint, filters: any = {}) {
    const distId = this.reportDataService.parseDistId(distributorId);
    const { start, end } = this.buildDateRange(filters);

    const where: any = {
      ...(distId ? { distributorId: distId } : {}),
      ...(filters.dateFrom || filters.dateTo ? { invoiceDate: { gte: start, lte: end } } : {}),
    };
    if (filters.status && filters.status !== 'ALL') {
      where.status = filters.status;
    }

    const invoices = await this.prisma.invoice.findMany({
      where,
      include: {
        distributor: { select: { id: true, code: true, name: true } },
        salesOrder: {
          include: {
            retailer: { select: { id: true, code: true, name: true, phone: true } },
            createdBy: { select: { id: true, fullName: true } },
          },
        },
        payments: { orderBy: { paymentDate: 'desc' } },
      },
      orderBy: { dueDate: 'asc' },
    });

    const today = new Date();
    const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    const qSearch = (filters.search || '').trim().toLowerCase();

    const bucketTotals = {
      CURRENT: { key: 'CURRENT', label: 'Chưa đến hạn / Đã tất toán', amount: 0, count: 0 },
      BUCKET_1_15: { key: 'BUCKET_1_15', label: 'Quá hạn 1–15 ngày', amount: 0, count: 0 },
      BUCKET_16_30: { key: 'BUCKET_16_30', label: 'Quá hạn 16–30 ngày', amount: 0, count: 0 },
      BUCKET_OVER_30: { key: 'BUCKET_OVER_30', label: 'Quá hạn > 30 ngày', amount: 0, count: 0 },
    };

    const statusCounts: Record<string, { label: string; count: number; amount: number }> = {
      PAID: { label: 'Đã thanh toán', count: 0, amount: 0 },
      PARTIALLY_PAID: { label: 'Thanh toán 1 phần', count: 0, amount: 0 },
      UNPAID: { label: 'Chưa thanh toán', count: 0, amount: 0 },
      OVERDUE: { label: 'Quá hạn', count: 0, amount: 0 },
    };

    const retailerAgg = new Map<string, any>();
    const rows: any[] = [];

    let totalInvoiced = 0;
    let totalCollected = 0;
    let totalReceivable = 0;
    let totalOverdue = 0;
    let overdueInvoicesCount = 0;

    for (const inv of invoices) {
      const retailerName = inv.salesOrder?.retailer?.name || 'Khách lẻ';
      const retailerCode = inv.salesOrder?.retailer?.code || '-';
      const orderCode = inv.salesOrder?.orderCode || '-';
      if (qSearch) {
        const hay = `${inv.invoiceCode} ${orderCode} ${retailerName} ${retailerCode}`.toLowerCase();
        if (!hay.includes(qSearch)) continue;
      }

      const totalAmt = Math.round(Number(inv.totalAmount || 0));
      const paidAmt = Math.round(Number(inv.paidAmount || 0));
      const remainingDebt = Math.max(0, totalAmt - paidAmt);

      const due = new Date(inv.dueDate);
      const dueUtc = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
      const daysOverdue =
        remainingDebt > 0 ? Math.max(0, Math.floor((todayUtc - dueUtc) / 86400000)) : 0;

      let agingBucket: keyof typeof bucketTotals = 'CURRENT';
      if (remainingDebt > 0 && daysOverdue > 30) agingBucket = 'BUCKET_OVER_30';
      else if (remainingDebt > 0 && daysOverdue >= 16) agingBucket = 'BUCKET_16_30';
      else if (remainingDebt > 0 && daysOverdue >= 1) agingBucket = 'BUCKET_1_15';

      bucketTotals[agingBucket].amount += remainingDebt;
      if (remainingDebt > 0 || agingBucket === 'CURRENT') {
        bucketTotals[agingBucket].count += 1;
      }

      const effectiveStatus =
        remainingDebt === 0 ? 'PAID' : daysOverdue > 0 ? 'OVERDUE' : inv.status;
      if (statusCounts[effectiveStatus]) {
        statusCounts[effectiveStatus].count += 1;
        statusCounts[effectiveStatus].amount += remainingDebt > 0 ? remainingDebt : totalAmt;
      }

      totalInvoiced += totalAmt;
      totalCollected += paidAmt;
      totalReceivable += remainingDebt;
      if (daysOverdue > 0 && remainingDebt > 0) {
        totalOverdue += remainingDebt;
        overdueInvoicesCount += 1;
      }

      const retId = inv.salesOrder?.retailerId?.toString() || 'GUEST';
      const prevRet = retailerAgg.get(retId) || {
        retailerId: retId,
        retailerCode,
        retailerName,
        phone: inv.salesOrder?.retailer?.phone || '',
        invoiceCount: 0,
        totalInvoiced: 0,
        totalPaid: 0,
        remainingDebt: 0,
        overdueDebt: 0,
        maxDaysOverdue: 0,
      };
      prevRet.invoiceCount += 1;
      prevRet.totalInvoiced += totalAmt;
      prevRet.totalPaid += paidAmt;
      prevRet.remainingDebt += remainingDebt;
      if (daysOverdue > 0 && remainingDebt > 0) {
        prevRet.overdueDebt += remainingDebt;
        prevRet.maxDaysOverdue = Math.max(prevRet.maxDaysOverdue, daysOverdue);
      }
      retailerAgg.set(retId, prevRet);

      rows.push({
        id: inv.id.toString(),
        invoiceCode: inv.invoiceCode,
        orderCode,
        distributorName: inv.distributor?.name || '-',
        retailerCode,
        retailerName,
        salesRepName: inv.salesOrder?.createdBy?.fullName || '-',
        invoiceDate: inv.invoiceDate.toISOString().slice(0, 10),
        dueDate: inv.dueDate.toISOString().slice(0, 10),
        totalAmount: totalAmt,
        paidAmount: paidAmt,
        remainingDebt,
        daysOverdue,
        agingBucket,
        agingLabel: bucketTotals[agingBucket].label,
        status: effectiveStatus,
      });
    }

    const collectionRate =
      totalInvoiced > 0 ? Number(((totalCollected / totalInvoiced) * 100).toFixed(1)) : 0;

    return {
      summary: {
        totalInvoices: rows.length,
        totalInvoiced,
        totalCollected,
        totalReceivable,
        totalOverdue,
        overdueInvoicesCount,
        collectionRate,
      },
      agingBuckets: Object.values(bucketTotals),
      statusBreakdown: Object.entries(statusCounts).map(([key, v]) => ({
        status: key,
        name: v.label,
        count: v.count,
        value: v.amount,
      })),
      retailerSummary: Array.from(retailerAgg.values())
        .sort((a, b) => b.remainingDebt - a.remainingDebt || b.maxDaysOverdue - a.maxDaysOverdue)
        .slice(0, 15),
      rows,
    };
  }

  /**
   * 2. Báo cáo Dòng tiền & Chi phí vận hành (Cash Flow & Expense)
   */
  async getCashFlowAndExpenseReport(distributorId: string | number | bigint, filters: any = {}) {
    const distId = this.reportDataService.parseDistId(distributorId);
    const fiscalYear = Number(filters.fiscalYear) || new Date().getFullYear();
    const start = new Date(fiscalYear, 0, 1, 0, 0, 0, 0);
    const end = new Date(fiscalYear, 11, 31, 23, 59, 59, 999);

    const [payments, expenses, purchaseOrders, promoClaims] = await Promise.all([
      this.prisma.payment.findMany({
        where: {
          paymentDate: { gte: start, lte: end },
          ...(distId ? { invoice: { distributorId: distId } } : {}),
        },
        include: {
          invoice: { select: { invoiceCode: true, distributor: { select: { name: true } } } },
        },
        orderBy: { paymentDate: 'desc' },
      }),
      this.prisma.expense.findMany({
        where: {
          ...(distId ? { distributorId: distId } : {}),
          expenseDate: { gte: start, lte: end },
        },
        include: {
          distributor: { select: { code: true, name: true } },
          createdBy: { select: { fullName: true } },
        },
        orderBy: { expenseDate: 'desc' },
      }),
      this.prisma.purchaseOrder.findMany({
        where: {
          ...(distId ? { distributorId: distId } : {}),
          status: { in: ['WAITING_RECEIVE', 'PARTIALLY_RECEIVED', 'COMPLETED'] },
          createdAt: { gte: start, lte: end },
        },
        include: { items: true },
      }),
      this.prisma.promotionClaim.findMany({
        where: {
          ...(distId ? { distributorId: distId } : {}),
          status: { in: ['APPROVED', 'PARTIALLY_APPLIED', 'SETTLED'] },
          createdAt: { gte: start, lte: end },
        },
      }),
    ]);

    const monthly = Array.from({ length: 12 }, (_, idx) => ({
      monthIndex: idx,
      period: `T${idx + 1}/${fiscalYear}`,
      cashIn: 0,
      poOut: 0,
      expenseOut: 0,
      totalOut: 0,
      netCashFlow: 0,
      cumulativeCashFlow: 0,
    }));

    const methodMap = new Map<string, number>();
    let totalCashIn = 0;
    for (const p of payments) {
      const amt = Math.round(Number(p.amount || 0));
      const m = new Date(p.paymentDate).getUTCMonth();
      if (monthly[m]) monthly[m].cashIn += amt;
      totalCashIn += amt;
      methodMap.set(p.paymentMethod, (methodMap.get(p.paymentMethod) || 0) + amt);
    }

    const catMap = new Map<string, number>();
    let totalExpenseOut = 0;
    for (const e of expenses) {
      const amt = Math.round(Number(e.amount || 0));
      const m = new Date(e.expenseDate).getUTCMonth();
      if (monthly[m]) monthly[m].expenseOut += amt;
      totalExpenseOut += amt;
      catMap.set(e.category, (catMap.get(e.category) || 0) + amt);
    }

    let totalPoOut = 0;
    let totalPromoSavings = 0;
    for (const po of purchaseOrders) {
      const gross = (po.items || []).reduce(
        (s, it) => s + Number(it.quantity || 0) * Number(it.unitPrice || 0),
        0,
      );
      const promoDeduct = Number(po.promoCashDeducted || 0) + Number(po.promoGoodsDeducted || 0);
      const payable = Math.max(0, Math.round(gross - promoDeduct));
      const m = new Date(po.createdAt).getMonth();
      if (monthly[m]) monthly[m].poOut += payable;
      totalPoOut += payable;
      totalPromoSavings += Math.round(promoDeduct);
    }

    let running = 0;
    for (const row of monthly) {
      row.totalOut = row.poOut + row.expenseOut;
      row.netCashFlow = row.cashIn - row.totalOut;
      running += row.netCashFlow;
      row.cumulativeCashFlow = running;
    }

    const totalCashOut = totalPoOut + totalExpenseOut;
    const totalApprovedClaimsCash = promoClaims.reduce(
      (s, c) => s + Math.round(Number(c.totalCashAmount || 0)),
      0,
    );

    return {
      fiscalYear,
      summary: {
        totalCashIn,
        totalPoOut,
        totalExpenseOut,
        totalCashOut,
        netCashFlow: totalCashIn - totalCashOut,
        totalPromoSavings,
        totalApprovedClaimsCash,
        paymentsCount: payments.length,
        expensesCount: expenses.length,
      },
      monthlySeries: monthly,
      paymentMethodBreakdown: Array.from(methodMap.entries()).map(([method, val]) => ({
        method,
        name: PAYMENT_METHOD_LABELS[method] || method,
        value: val,
      })),
      expenseCategoryBreakdown: Array.from(catMap.entries()).map(([category, val]) => ({
        category,
        name: EXPENSE_CATEGORY_LABELS[category] || category,
        value: val,
      })),
      expenses: expenses.map((e) => ({
        id: e.id.toString(),
        expenseCode: e.expenseCode,
        distributorName: e.distributor?.name || '-',
        category: e.category,
        categoryLabel: EXPENSE_CATEGORY_LABELS[e.category] || e.category,
        amount: Math.round(Number(e.amount || 0)),
        expenseDate: e.expenseDate.toISOString().slice(0, 10),
        description: e.description || '',
        createdBy: e.createdBy?.fullName || 'Hệ thống',
      })),
    };
  }

  async createOperatingExpense(distributorId: any, body: any, user?: any) {
    const distId = this.reportDataService.parseDistId(body?.distributorId || distributorId);
    if (!distId) {
      throw new BadRequestException('Vui lòng chọn một Nhà Phân Phối cụ thể để ghi nhận chi phí');
    }
    const amount = Number(body?.amount || 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Số tiền chi phí phải lớn hơn 0');
    }
    const category = String(body?.category || 'OTHER').toUpperCase();
    const expenseDate = body?.expenseDate ? new Date(`${body.expenseDate}T00:00:00`) : new Date();
    const code = `CP-${expenseDate.toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const created = await this.prisma.expense.create({
      data: {
        distributorId: distId,
        expenseCode: code,
        category,
        amount,
        expenseDate,
        description: body?.description?.trim() || EXPENSE_CATEGORY_LABELS[category] || category,
        createdById: user?.id ? BigInt(user.id) : null,
      },
    });

    return {
      id: created.id.toString(),
      expenseCode: created.expenseCode,
      category: created.category,
      amount: Math.round(Number(created.amount)),
      expenseDate: created.expenseDate.toISOString().slice(0, 10),
      description: created.description,
    };
  }

  async deleteOperatingExpense(id: string, distributorId?: any) {
    const distId = this.reportDataService.parseDistId(distributorId);
    const existing = await this.prisma.expense.findFirst({
      where: {
        id: BigInt(id),
        ...(distId ? { distributorId: distId } : {}),
      },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy khoản chi phí');
    }
    await this.prisma.expense.delete({ where: { id: existing.id } });
    return { success: true };
  }

  /**
   * 3. Báo cáo Mua hàng & Bù trừ Khuyến mãi (PO & Promo Settlement)
   */
  async getPurchasePromoReport(distributorId: string | number | bigint, filters: any = {}) {
    const distId = this.reportDataService.parseDistId(distributorId);
    const { start, end } = this.buildDateRange(filters);

    const poWhere: any = {
      ...(distId ? { distributorId: distId } : {}),
      ...(filters.dateFrom || filters.dateTo ? { createdAt: { gte: start, lte: end } } : {}),
      ...(filters.supplierId ? { supplierId: BigInt(filters.supplierId) } : {}),
      ...(filters.status && filters.status !== 'ALL' ? { status: filters.status } : {}),
    };

    const [orders, claims] = await Promise.all([
      this.prisma.purchaseOrder.findMany({
        where: poWhere,
        include: {
          distributor: { select: { id: true, code: true, name: true } },
          supplier: { select: { id: true, code: true, name: true } },
          approvedBy: { select: { id: true, fullName: true } },
          items: true,
          promoDeductions: {
            include: { claim: { select: { claimCode: true, claimMonth: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.promotionClaim.findMany({
        where: distId ? { distributorId: distId } : {},
        include: {
          items: true,
        },
      }),
    ]);

    const supplierMap = new Map<string, any>();
    const statusMap = new Map<string, number>();

    let grossPoAmount = 0;
    let promoCashDeducted = 0;
    let promoGoodsDeducted = 0;
    let netPayableAmount = 0;
    let pendingApprovalCount = 0;
    let rejectedCount = 0;
    let approvedOrReceivedCount = 0;

    const rows = orders.map((po) => {
      const gross = Math.round(
        (po.items || []).reduce((s, it) => s + Number(it.quantity || 0) * Number(it.unitPrice || 0), 0),
      );
      const cashDed = Math.round(Number(po.promoCashDeducted || 0));
      const goodsDed = Math.round(Number(po.promoGoodsDeducted || 0));
      const totalDed = cashDed + goodsDed;
      const netPayable = Math.max(0, gross - totalDed);

      statusMap.set(po.status, (statusMap.get(po.status) || 0) + 1);
      if (po.status === 'PENDING_APPROVAL') pendingApprovalCount += 1;
      if (po.status === 'REJECTED') rejectedCount += 1;
      if (['WAITING_RECEIVE', 'PARTIALLY_RECEIVED', 'COMPLETED'].includes(po.status)) {
        approvedOrReceivedCount += 1;
      }

      if (po.status !== 'CANCELLED' && po.status !== 'REJECTED') {
        grossPoAmount += gross;
        promoCashDeducted += cashDed;
        promoGoodsDeducted += goodsDed;
        netPayableAmount += netPayable;

        const supKey = po.supplierId ? po.supplierId.toString() : 'NONE';
        const prevSup = supplierMap.get(supKey) || {
          supplierId: supKey,
          supplierName: po.supplier?.name || 'Chưa chọn NCC',
          poCount: 0,
          grossAmount: 0,
          promoDeducted: 0,
          netPayable: 0,
        };
        prevSup.poCount += 1;
        prevSup.grossAmount += gross;
        prevSup.promoDeducted += totalDed;
        prevSup.netPayable += netPayable;
        supplierMap.set(supKey, prevSup);
      }

      return {
        id: po.id.toString(),
        poCode: po.poCode,
        distributorName: po.distributor?.name || '-',
        supplierName: po.supplier?.name || 'Chưa chọn NCC',
        createdAt: po.createdAt.toISOString().slice(0, 10),
        status: po.status,
        grossAmount: gross,
        promoCashDeducted: cashDed,
        promoGoodsDeducted: goodsDed,
        totalPromoDeducted: totalDed,
        netPayableAmount: netPayable,
        claimCodes: (po.promoDeductions || []).map((pd) => pd.claim?.claimCode).filter(Boolean).join(', '),
        approvedByName: po.approvedBy?.fullName || '',
        rejectionReason: po.rejectionReason || '',
      };
    });

    let remainingClaimCash = 0;
    let remainingClaimFreeQty = 0;
    let approvedClaimCashTotal = 0;
    for (const c of claims) {
      if (['APPROVED', 'PARTIALLY_APPLIED', 'SETTLED'].includes(c.status)) {
        approvedClaimCashTotal += Math.round(Number(c.totalCashAmount || 0));
      }
      if (c.status === 'APPROVED' || c.status === 'PARTIALLY_APPLIED') {
        remainingClaimCash += Math.max(0, Math.round(Number(c.totalCashAmount) - Number(c.usedCashAmount)));
        for (const it of c.items || []) {
          remainingClaimFreeQty += Math.max(0, Number(it.freeQuantity) - Number(it.usedQuantity));
        }
      }
    }

    const totalPromoDeducted = promoCashDeducted + promoGoodsDeducted;
    const savingsRate =
      grossPoAmount > 0 ? Number(((totalPromoDeducted / grossPoAmount) * 100).toFixed(1)) : 0;

    return {
      summary: {
        totalPoCount: orders.length,
        pendingApprovalCount,
        rejectedCount,
        approvedOrReceivedCount,
        grossPoAmount,
        promoCashDeducted,
        promoGoodsDeducted,
        totalPromoDeducted,
        netPayableAmount,
        savingsRate,
        approvedClaimCashTotal,
        remainingClaimCash,
        remainingClaimFreeQty,
      },
      bySupplier: Array.from(supplierMap.values()).sort((a, b) => b.grossAmount - a.grossAmount),
      statusBreakdown: Array.from(statusMap.entries()).map(([status, count]) => ({
        status,
        name: status,
        value: count,
      })),
      rows,
    };
  }

  /**
   * 4. Báo cáo Hiệu suất Toàn hệ thống Đa NPP (Multi-NPP Benchmarking)
   */
  async getDistributorPerformanceReport(filters: any = {}) {
    const fiscalYear = Number(filters.fiscalYear) || new Date().getFullYear();
    const start = filters.dateFrom ? new Date(`${filters.dateFrom}T00:00:00`) : new Date(fiscalYear, 0, 1);
    const end = filters.dateTo ? new Date(`${filters.dateTo}T23:59:59.999`) : new Date(fiscalYear, 11, 31, 23, 59, 59, 999);

    const [distributors, salesOrders, invoices, purchaseOrders, expenses, claims, { lotCostMap, productCostMap }] =
      await Promise.all([
        this.prisma.distributor.findMany({
          include: {
            _count: { select: { retailers: true, users: true } },
          },
          orderBy: { id: 'asc' },
        }),
        this.prisma.salesOrder.findMany({
          where: {
            createdAt: { gte: start, lte: end },
            status: { not: 'CANCELLED' },
          },
          include: {
            items: { include: { product: true, allocations: true } },
            invoice: true,
          },
        }),
        this.prisma.invoice.findMany({
          where: { status: { not: 'PAID' } },
        }),
        this.prisma.purchaseOrder.findMany({
          where: {
            createdAt: { gte: start, lte: end },
            status: { in: ['WAITING_RECEIVE', 'PARTIALLY_RECEIVED', 'COMPLETED'] },
          },
          include: { items: true },
        }),
        this.prisma.expense.findMany({
          where: { expenseDate: { gte: start, lte: end } },
        }),
        this.prisma.promotionClaim.findMany({
          where: { status: { in: ['APPROVED', 'PARTIALLY_APPLIED', 'SETTLED'] } },
        }),
        this.reportDataService.buildInboundCostMaps('ALL'),
      ]);

    const distStatsMap = new Map<string, any>();
    for (const d of distributors) {
      distStatsMap.set(d.id.toString(), {
        distributorId: d.id.toString(),
        code: d.code,
        name: d.name,
        region: d.region || 'Toàn quốc',
        channel: d.channel || 'GT',
        status: d.status,
        retailersCount: d._count.retailers,
        usersCount: d._count.users,
        totalOrders: 0,
        closedOrders: 0,
        netRevenue: 0,
        cogs: 0,
        grossProfit: 0,
        operatingExpense: 0,
        netProfit: 0,
        profitMargin: 0,
        receivableDebt: 0,
        poSpend: 0,
        promoRecovered: 0,
      });
    }

    const realizedStatuses = new Set(['SHIPPED', 'DELIVERED', 'INVOICED', 'PAID']);
    for (const so of salesOrders) {
      const row = distStatsMap.get(so.distributorId.toString());
      if (!row) continue;
      row.totalOrders += 1;
      if (so.status === 'PAID') row.closedOrders += 1;

      if (!realizedStatuses.has(so.status)) continue;

      let orderGross = 0;
      let orderLineDiscounts = 0;
      let orderCogs = 0;
      for (const it of so.items || []) {
        const effQty = this.reportDataService.resolveDeliveredQuantity(it);
        if (effQty <= 0) continue;
        const { unitCost } = this.reportDataService.resolveItemUnitCost(it, lotCostMap, productCostMap);
        orderCogs += effQty * unitCost;
        if (!it.isPromotion) {
          orderGross += effQty * Number(it.unitPrice || 0);
          const ordered = Math.max(1, Number(it.quantity || 1));
          orderLineDiscounts += (Number(it.discountAmount || 0) * Math.min(1, effQty / ordered));
        }
      }
      const invDisc = Number(so.invoice?.invoiceDiscountAmount || 0);
      row.netRevenue += Math.max(0, orderGross - orderLineDiscounts - invDisc);
      row.cogs += orderCogs;
    }

    for (const inv of invoices) {
      const row = distStatsMap.get(inv.distributorId.toString());
      if (row) {
        row.receivableDebt += Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount));
      }
    }

    for (const po of purchaseOrders) {
      const row = distStatsMap.get(po.distributorId.toString());
      if (!row) continue;
      const gross = (po.items || []).reduce((s, it) => s + Number(it.quantity) * Number(it.unitPrice), 0);
      const ded = Number(po.promoCashDeducted || 0) + Number(po.promoGoodsDeducted || 0);
      row.poSpend += Math.max(0, gross - ded);
    }

    for (const exp of expenses) {
      const row = distStatsMap.get(exp.distributorId.toString());
      if (row) row.operatingExpense += Number(exp.amount || 0);
    }

    for (const c of claims) {
      const row = distStatsMap.get(c.distributorId.toString());
      if (row) row.promoRecovered += Number(c.totalCashAmount || 0);
    }

    const rows = Array.from(distStatsMap.values())
      .map((r) => {
        r.netRevenue = Math.round(r.netRevenue);
        r.cogs = Math.round(r.cogs);
        r.grossProfit = r.netRevenue - r.cogs;
        r.operatingExpense = Math.round(r.operatingExpense);
        r.netProfit = r.grossProfit - r.operatingExpense;
        r.profitMargin = r.netRevenue > 0 ? Number(((r.netProfit / r.netRevenue) * 100).toFixed(1)) : 0;
        r.receivableDebt = Math.round(r.receivableDebt);
        r.poSpend = Math.round(r.poSpend);
        r.promoRecovered = Math.round(r.promoRecovered);
        return r;
      })
      .sort((a, b) => b.netRevenue - a.netRevenue);

    const summary = rows.reduce(
      (acc, r) => ({
        totalDistributors: acc.totalDistributors + 1,
        totalNetRevenue: acc.totalNetRevenue + r.netRevenue,
        totalGrossProfit: acc.totalGrossProfit + r.grossProfit,
        totalNetProfit: acc.totalNetProfit + r.netProfit,
        totalReceivableDebt: acc.totalReceivableDebt + r.receivableDebt,
        totalPoSpend: acc.totalPoSpend + r.poSpend,
      }),
      {
        totalDistributors: 0,
        totalNetRevenue: 0,
        totalGrossProfit: 0,
        totalNetProfit: 0,
        totalReceivableDebt: 0,
        totalPoSpend: 0,
      },
    );

    return {
      fiscalYear,
      summary,
      rows,
    };
  }
}
