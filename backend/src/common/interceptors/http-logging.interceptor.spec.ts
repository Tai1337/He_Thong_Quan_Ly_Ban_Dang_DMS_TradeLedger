import { ExecutionContext, Logger } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { HttpLoggingInterceptor } from './http-logging.interceptor';

describe('HttpLoggingInterceptor', () => {
  let interceptor: HttpLoggingInterceptor;
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    interceptor = new HttpLoggingInterceptor();
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  const makeContext = (req: any, statusCode = 200): ExecutionContext =>
    ({
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => ({ statusCode }),
      }),
    }) as unknown as ExecutionContext;

  it('logs ERP username, role, distributor code, and forwarded IP', async () => {
    const ctx = makeContext(
      {
        method: 'POST',
        originalUrl: '/api/sales-orders?token=hidden',
        headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' },
        user: {
          id: '2',
          username: 'ketoan01',
          roleCode: 'ACCOUNTANT',
          distributorId: '1',
          distributor: { code: 'NPP-HCM' },
        },
      },
      201,
    );

    await lastValueFrom(interceptor.intercept(ctx, { handle: () => of({ ok: true }) }));

    expect(logSpy).toHaveBeenCalledTimes(1);
    const logged = logSpy.mock.calls[0][0] as string;
    expect(logged).toContain('POST /api/sales-orders -> 201');
    expect(logged).not.toContain('token=hidden');
    expect(logged).toContain('user=ketoan01 role=ACCOUNTANT npp=NPP-HCM');
    expect(logged).toContain('ip=203.0.113.10');
  });

  it('logs Web Shop customer phone, account type, and assigned distributor', async () => {
    const ctx = makeContext(
      {
        method: 'POST',
        originalUrl: '/api/shop/orders',
        ip: '127.0.0.1',
        shopCustomer: {
          id: 9n,
          phone: '0909123456',
          accountType: 'STORE',
          retailer: { distributor: { code: 'NPP-BD' } },
        },
      },
      201,
    );

    await lastValueFrom(interceptor.intercept(ctx, { handle: () => of({ ok: true }) }));

    expect(logSpy).toHaveBeenCalledTimes(1);
    const logged = logSpy.mock.calls[0][0] as string;
    expect(logged).toContain('shop=0909123456 type=STORE npp=NPP-BD');
  });

  it('skips healthy GET /api/health checks to avoid log noise', async () => {
    const ctx = makeContext(
      {
        method: 'GET',
        originalUrl: '/api/health',
        ip: '127.0.0.1',
      },
      200,
    );

    await lastValueFrom(interceptor.intercept(ctx, { handle: () => of({ status: 'ok' }) }));

    expect(logSpy).not.toHaveBeenCalled();
  });
});
