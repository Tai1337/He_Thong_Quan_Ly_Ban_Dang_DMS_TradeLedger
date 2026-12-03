import { Test, TestingModule } from '@nestjs/testing';
import { HealthCheckService, PrismaHealthIndicator } from '@nestjs/terminus';
import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller';
import { PrismaService } from '../../prisma/prisma.service';

describe('HealthController', () => {
  let controller: HealthController;
  let healthCheckService: { check: jest.Mock };
  let prismaHealth: { pingCheck: jest.Mock };
  let prisma: Record<string, unknown>;

  beforeEach(async () => {
    healthCheckService = {
      check: jest.fn((indicators: Array<() => Promise<any>>) =>
        Promise.all(indicators.map((fn) => fn())).then((results) => ({
          status: 'ok',
          details: Object.assign({}, ...results),
        })),
      ),
    };
    prismaHealth = {
      pingCheck: jest.fn().mockResolvedValue({ database: { status: 'up' } }),
    };
    prisma = {};

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: HealthCheckService, useValue: healthCheckService },
        { provide: PrismaHealthIndicator, useValue: prismaHealth },
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('should return ok status when database ping succeeds', async () => {
    const result = await controller.check();

    expect(healthCheckService.check).toHaveBeenCalledTimes(1);
    expect(prismaHealth.pingCheck).toHaveBeenCalledWith('database', prisma);
    expect(result).toEqual({
      status: 'ok',
      details: { database: { status: 'up' } },
    });
  });

  it('should propagate error when database ping fails', async () => {
    prismaHealth.pingCheck.mockRejectedValueOnce(
      new ServiceUnavailableException('Database unavailable'),
    );

    await expect(controller.check()).rejects.toThrow(ServiceUnavailableException);
  });
});
