import { Injectable } from '@nestjs/common';
import { ReportDataService, ExcelExportOptions } from './report-data.service';
import { FinanceReportService } from './finance-report.service';
import { findSalesOrdersByDistributor } from '../sales/sales-order.repository';

@Injectable()
export class ReportService {
  constructor(
    private readonly reportDataService: ReportDataService,
    private readonly financeReportService: FinanceReportService,
  ) {}

  async getRpt005Data(distributorId: any, query: any) {
    return this.reportDataService.getRpt005Data(distributorId, query);
  }

  async getRpt057Data(distributorId: any, query: any) {
    return this.reportDataService.getRpt057Data(distributorId, query);
  }

  async getRpt006Data(distributorId: any, query: any) {
    return this.reportDataService.getRpt006Data(distributorId, query);
  }

  async getRpt061Data(distributorId: any, query: any) {
    return this.reportDataService.getRpt061Data(distributorId, query);
  }

  async exportReportToExcel(options: ExcelExportOptions) {
    return this.reportDataService.exportReportToExcel(options);
  }

  async getSalesOrdersForExport(distributorId: any, query: any) {
    return findSalesOrdersByDistributor(distributorId, {
      ...query,
      page: 1,
      limit: 5000,
    });
  }

  async getProfitLossStatement(distributorId: any, query: any) {
    return this.reportDataService.getProfitLossStatement(distributorId, query);
  }

  async exportProfitLossExcel(distributorId: any, query: any) {
    return this.reportDataService.exportProfitLossExcel(distributorId, query);
  }

  async getOperationsGanttData(distributorId: any, query: any) {
    return this.reportDataService.getOperationsGanttData(distributorId, query);
  }

  async getArAgingReport(distributorId: any, query: any) {
    return this.financeReportService.getArAgingReport(distributorId, query);
  }

  async getCashFlowReport(distributorId: any, query: any) {
    return this.financeReportService.getCashFlowAndExpenseReport(distributorId, query);
  }

  async createOperatingExpense(distributorId: any, body: any, user?: any) {
    return this.financeReportService.createOperatingExpense(distributorId, body, user);
  }

  async deleteOperatingExpense(id: string, distributorId?: any) {
    return this.financeReportService.deleteOperatingExpense(id, distributorId);
  }

  async getPurchasePromoReport(distributorId: any, query: any) {
    return this.financeReportService.getPurchasePromoReport(distributorId, query);
  }

  async getDistributorPerformanceReport(query: any) {
    return this.financeReportService.getDistributorPerformanceReport(query);
  }
}

