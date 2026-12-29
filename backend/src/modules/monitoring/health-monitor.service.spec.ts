import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { AlertService } from './alert.service';
import { HealthMonitorService } from './health-monitor.service';

describe('HealthMonitorService', () => {
  let service: HealthMonitorService;
  let prisma: { $queryRaw: jest.Mock };
  let alertService: { sendAlert: jest.Mock };

  beforeEach(async () => {
    prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
    };
    alertService = {
      sendAlert: jest.fn().mockResolvedValue({ sent: true }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthMonitorService,
        { provide: PrismaService, useValue: prisma },
        { provide: AlertService, useValue: alertService },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'ALERT_MEMORY_HEAP_MB') return '2048';
              if (key === 'ALERT_MONITOR_VRP') return 'false';
              return undefined;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<HealthMonitorService>(HealthMonitorService);
  });

  it('sends CRITICAL alert when DB fails and RECOVERY alert when DB comes back up', async () => {
    prisma.$queryRaw.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const downSnap = await service.runHealthCheck({ source: 'TEST' });

    expect(downSnap.database.status).toBe('down');
    expect(alertService.sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'CRITICAL',
        category: 'DATABASE',
        dedupeKey: 'health:database',
      }),
    );

    prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);
    const upSnap = await service.runHealthCheck({ source: 'TEST' });

    expect(upSnap.database.status).toBe('up');
    expect(alertService.sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'RECOVERY',
        category: 'DATABASE',
        dedupeKey: 'health:database',
      }),
    );
  });
});
