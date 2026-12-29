import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { AlertService } from './alert.service';

export interface HealthSnapshot {
  checkedAt: string;
  database: { status: 'up' | 'down'; latencyMs: number; error?: string };
  memory: { status: 'ok' | 'high'; heapUsedMb: number; rssMb: number; thresholdMb: number };
  vrpEngine: { status: 'up' | 'down' | 'skipped'; url: string; error?: string };
}

@Injectable()
export class HealthMonitorService {
  private readonly logger = new Logger(HealthMonitorService.name);

  private dbState: 'up' | 'down' = 'up';
  private memoryState: 'ok' | 'high' = 'ok';
  private vrpState: 'unknown' | 'up' | 'down' = 'unknown';
  private lastSnapshot: HealthSnapshot | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly alertService: AlertService,
  ) {}

  getLastSnapshot(): HealthSnapshot | null {
    return this.lastSnapshot;
  }

  private isCronEnabled(): boolean {
    if (process.env.NODE_ENV === 'test') return false;
    const raw = this.configService.get<string>('ALERT_HEALTH_CRON_ENABLED');
    return raw === undefined || raw === '' || raw.trim().toLowerCase() !== 'false';
  }

  /**
   * Kiểm tra sức khỏe hệ thống tự động mỗi 5 phút (MySQL, RAM, VRP Engine)
   */
  @Cron('*/5 * * * *')
  async scheduledHealthCheck() {
    if (!this.isCronEnabled()) return;
    await this.runHealthCheck({ source: 'CRON_5M' });
  }

  async runHealthCheck(options: { source?: string } = {}): Promise<HealthSnapshot> {
    const checkedAt = new Date().toISOString();
    const source = options.source || 'MANUAL';

    // 1. Kiểm tra kết nối MySQL Database
    const dbStart = Date.now();
    let database: HealthSnapshot['database'];
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      const latencyMs = Date.now() - dbStart;
      database = { status: 'up', latencyMs };

      if (this.dbState === 'down') {
        this.dbState = 'up';
        await this.alertService.sendAlert({
          severity: 'RECOVERY',
          category: 'DATABASE',
          title: 'Kết nối MySQL Database đã khôi phục',
          message: `Cơ sở dữ liệu MySQL đã phản hồi bình thường trở lại (${latencyMs} ms).`,
          dedupeKey: 'health:database',
          metadata: { source, latencyMs },
        });
      }
    } catch (err: any) {
      const latencyMs = Date.now() - dbStart;
      const errMsg = err?.message || String(err);
      database = { status: 'down', latencyMs, error: errMsg };
      this.logger.error(`HealthMonitor: MySQL ping failed (${errMsg})`);

      this.dbState = 'down';
      await this.alertService.sendAlert({
        severity: 'CRITICAL',
        category: 'DATABASE',
        title: 'Mất kết nối MySQL Database',
        message: 'Backend DMS-NPP không thể truy vấn kiểm tra (SELECT 1) tới cơ sở dữ liệu MySQL.',
        dedupeKey: 'health:database',
        metadata: { source, latencyMs, error: errMsg },
      });
    }

    // 2. Kiểm tra mức sử dụng bộ nhớ Heap/RSS
    const thresholdMb = Math.max(
      128,
      Number(this.configService.get<string>('ALERT_MEMORY_HEAP_MB') || 450),
    );
    const mem = process.memoryUsage();
    const heapUsedMb = Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10;
    const rssMb = Math.round((mem.rss / 1024 / 1024) * 10) / 10;
    const isHighMemory = heapUsedMb >= thresholdMb;
    const memory: HealthSnapshot['memory'] = {
      status: isHighMemory ? 'high' : 'ok',
      heapUsedMb,
      rssMb,
      thresholdMb,
    };

    if (isHighMemory) {
      this.memoryState = 'high';
      await this.alertService.sendAlert({
        severity: 'WARNING',
        category: 'MEMORY',
        title: `Cảnh báo sử dụng RAM cao (${heapUsedMb} MB / ngưỡng ${thresholdMb} MB)`,
        message:
          'Mức sử dụng Heap Memory của tiến trình NestJS đã vượt ngưỡng cảnh báo. Nên kiểm tra nguy cơ rò rỉ bộ nhớ hoặc tăng cấu hình container.',
        dedupeKey: 'health:memory',
        metadata: { source, heapUsedMb, rssMb, thresholdMb },
      });
    } else if (this.memoryState === 'high') {
      this.memoryState = 'ok';
      await this.alertService.sendAlert({
        severity: 'RECOVERY',
        category: 'MEMORY',
        title: `Mức sử dụng RAM đã trở về bình thường (${heapUsedMb} MB)`,
        message: `Heap Memory đã giảm xuống dưới ngưỡng ${thresholdMb} MB.`,
        dedupeKey: 'health:memory',
        metadata: { source, heapUsedMb, rssMb, thresholdMb },
      });
    }

    // 3. Kiểm tra VRP Optimization Engine (chỉ bật khi cấu hình ALERT_MONITOR_VRP=true hoặc đã từng up)
    const vrpUrl = (
      this.configService.get<string>('VRP_ENGINE_URL') || 'http://localhost:8001'
    ).replace(/\/+$/, '');
    const monitorVrpExplicit =
      (this.configService.get<string>('ALERT_MONITOR_VRP') || '').trim().toLowerCase() === 'true';

    let vrpEngine: HealthSnapshot['vrpEngine'] = { status: 'skipped', url: vrpUrl };

    if (monitorVrpExplicit || this.vrpState !== 'unknown') {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(`${vrpUrl}/health`, { signal: controller.signal });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        vrpEngine = { status: 'up', url: vrpUrl };
        if (this.vrpState === 'down') {
          await this.alertService.sendAlert({
            severity: 'RECOVERY',
            category: 'VRP_ENGINE',
            title: 'Dịch vụ VRP Engine (OR-Tools) đã hoạt động trở lại',
            message: `Microservice tối ưu tuyến tại ${vrpUrl} đã phản hồi trạng thái khỏe mạnh.`,
            dedupeKey: 'health:vrp-engine',
            metadata: { source, vrpUrl },
          });
        }
        this.vrpState = 'up';
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        vrpEngine = { status: 'down', url: vrpUrl, error: errMsg };
        this.vrpState = 'down';
        await this.alertService.sendAlert({
          severity: 'WARNING',
          category: 'VRP_ENGINE',
          title: 'Dịch vụ VRP Engine (OR-Tools) không phản hồi',
          message: `Không thể kết nối tới VRP Optimization Engine tại ${vrpUrl}/health. Tính năng tối ưu lộ trình CVRP/TSP có thể bị gián đoạn.`,
          dedupeKey: 'health:vrp-engine',
          metadata: { source, vrpUrl, error: errMsg },
        });
      } finally {
        clearTimeout(timeout);
      }
    }

    this.lastSnapshot = { checkedAt, database, memory, vrpEngine };
    return this.lastSnapshot;
  }
}
