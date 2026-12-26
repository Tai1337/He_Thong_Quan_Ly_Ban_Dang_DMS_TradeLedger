import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import { AlertService } from './alert.service';

jest.mock('nodemailer', () => ({
  __esModule: true,
  default: {
    createTransport: jest.fn(),
  },
}));

describe('AlertService', () => {
  let service: AlertService;
  let sendMailMock: jest.Mock;
  let envMap: Record<string, string | undefined>;

  beforeEach(async () => {
    envMap = {
      ALERT_EMAIL_ENABLED: 'true',
      ALERT_ENV_NAME: 'STAGING',
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: '587',
      SMTP_USER: 'monitor@example.com',
      SMTP_PASS: 'app-password-sample',
      ALERT_EMAIL_TO: 'admin@example.com, ops@example.com',
      ALERT_COOLDOWN_MINUTES: '15',
    };

    sendMailMock = jest.fn().mockResolvedValue({ messageId: '<msg-001@example.com>' });
    (nodemailer.createTransport as jest.Mock).mockReset();
    (nodemailer.createTransport as jest.Mock).mockReturnValue({
      sendMail: sendMailMock,
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AlertService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => envMap[key]),
          },
        },
      ],
    }).compile();

    service = module.get<AlertService>(AlertService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reports configured status without leaking SMTP password', () => {
    expect(service.isConfigured()).toBe(true);
    const status = service.getStatus();
    expect(status.configured).toBe(true);
    expect(status.recipients).toEqual(['admin@example.com', 'ops@example.com']);
    expect(JSON.stringify(status)).not.toContain('app-password-sample');
  });

  it('skips sending when SMTP configuration is incomplete', async () => {
    envMap.SMTP_PASS = '';
    expect(service.isConfigured()).toBe(false);

    const result = await service.sendAlert({
      severity: 'CRITICAL',
      category: 'DATABASE',
      title: 'DB down',
      message: 'Connection lost',
    });

    expect(result).toEqual({ sent: false, reason: 'SMTP_NOT_CONFIGURED' });
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('sends escaped HTML email and deduplicates repeated alerts within cooldown', async () => {
    const first = await service.sendAlert({
      severity: 'CRITICAL',
      category: 'SERVER_ERROR',
      title: 'Lỗi 500 <script>alert(1)</script>',
      message: 'Unexpected failure',
      dedupeKey: '5xx:GET:/api/orders',
      metadata: { url: '/api/orders?a=1&b=2' },
    });

    expect(first.sent).toBe(true);
    expect(first.messageId).toBe('<msg-001@example.com>');
    expect(sendMailMock).toHaveBeenCalledTimes(1);

    const mailArg = sendMailMock.mock.calls[0][0];
    expect(mailArg.to).toBe('admin@example.com, ops@example.com');
    expect(mailArg.subject).toContain('[DMS-NPP][STAGING][CRITICAL]');
    expect(mailArg.html).not.toContain('<script>');
    expect(mailArg.html).toContain('&lt;script&gt;');

    // Second alert with same dedupeKey inside cooldown window is suppressed
    const second = await service.sendAlert({
      severity: 'CRITICAL',
      category: 'SERVER_ERROR',
      title: 'Lỗi 500 lặp lại',
      message: 'Repeated failure',
      dedupeKey: '5xx:GET:/api/orders',
    });

    expect(second).toEqual({ sent: false, reason: 'COOLDOWN_SUPPRESSED' });
    expect(sendMailMock).toHaveBeenCalledTimes(1);
    expect(service.getStatus().stats.suppressedCount).toBe(1);
  });

  it('sends RECOVERY alert immediately and clears cooldown for subsequent incidents', async () => {
    await service.sendAlert({
      severity: 'CRITICAL',
      category: 'DATABASE',
      title: 'DB down',
      message: 'Lost connection',
      dedupeKey: 'health:database',
    });

    const recovery = await service.sendAlert({
      severity: 'RECOVERY',
      category: 'DATABASE',
      title: 'DB up',
      message: 'Recovered',
      dedupeKey: 'health:database',
    });
    expect(recovery.sent).toBe(true);

    // Next CRITICAL incident after recovery must not be suppressed
    const nextCritical = await service.sendAlert({
      severity: 'CRITICAL',
      category: 'DATABASE',
      title: 'DB down again',
      message: 'Lost connection again',
      dedupeKey: 'health:database',
    });
    expect(nextCritical.sent).toBe(true);
    expect(sendMailMock).toHaveBeenCalledTimes(3);
  });

  it('catches SMTP errors gracefully without throwing', async () => {
    sendMailMock.mockRejectedValueOnce(new Error('SMTP auth failed'));

    const res = await service.sendTestAlert('admin');

    expect(res).toEqual({ sent: false, reason: 'SMTP auth failed' });
    expect(service.getStatus().stats.failedCount).toBe(1);
  });
});
