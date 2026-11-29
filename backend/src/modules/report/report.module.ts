import { Module } from '@nestjs/common';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';
import { ReportDataService } from './report-data.service';
import { FinanceReportService } from './finance-report.service';

@Module({
  controllers: [ReportController],
  providers: [ReportService, ReportDataService, FinanceReportService],
  exports: [ReportService, ReportDataService, FinanceReportService],
})
export class ReportModule {}

