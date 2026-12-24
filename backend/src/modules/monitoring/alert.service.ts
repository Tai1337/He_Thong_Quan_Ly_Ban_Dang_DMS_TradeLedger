import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';

export type AlertSeverity = 'CRITICAL' | 'WARNING' | 'INFO' | 'RECOVERY';

export type AlertCategory =
  | 'SERVER_ERROR'
  | 'DATABASE'
  | 'VRP_ENGINE'
  | 'MEMORY'
  | 'SECURITY'
  | 'PAYMENT_WEBHOOK'
  | 'CRON_JOB'
  | 'TEST';

export interface SystemAlertPayload {
  severity: AlertSeverity;
  category: AlertCategory;
  title: string;
  message: string;
  dedupeKey?: string;
  force?: boolean;
  metadata?: Record<string, unknown>;
}

export interface AlertSendResult {
  sent: boolean;
  reason?: string;
  recipients?: string[];
  messageId?: string;
}

interface AlertHistoryEntry {
  timestamp: string;
  severity: AlertSeverity;
  category: AlertCategory;
  title: string;
  dedupeKey: string;
  sent: boolean;
  reason?: string;
}

const SEVERITY_STYLES: Record<
  AlertSeverity,
  { badgeBg: string; badgeText: string; border: string; label: string }
> = {
  CRITICAL: {
    badgeBg: '#dc2626',
    badgeText: '#ffffff',
    border: '#dc2626',
    label: 'CRITICAL',
  },
  WARNING: {
    badgeBg: '#d97706',
    badgeText: '#ffffff',
    border: '#d97706',
    label: 'WARNING',
  },
  RECOVERY: {
    badgeBg: '#16a34a',
    badgeText: '#ffffff',
    border: '#16a34a',
    label: 'RECOVERY',
  },
  INFO: {
    badgeBg: '#0066da',
    badgeText: '#ffffff',
    border: '#0066da',
    label: 'INFO',
  },
};

const MAX_HISTORY_SIZE = 20;

@Injectable()
export class AlertService {
  private readonly logger = new Logger(AlertService.name);
  private transporter: Transporter | null = null;
  private transporterSignature: string | null = null;
  private readonly lastSentByKey = new Map<string, number>();
  private readonly history: AlertHistoryEntry[] = [];
  private sentCount = 0;
  private suppressedCount = 0;
  private failedCount = 0;

  constructor(private readonly configService: ConfigService) {}

  private getConfig() {
    const enabledRaw = this.configService.get<string>('ALERT_EMAIL_ENABLED');
    const smtpHost = this.configService.get<string>('SMTP_HOST')?.trim() || '';
    const smtpPort = Number(this.configService.get<string>('SMTP_PORT') || 587);
    const smtpSecureRaw = this.configService.get<string>('SMTP_SECURE')?.trim().toLowerCase();
    const smtpSecure =
      smtpSecureRaw === 'true'
        ? true
        : smtpSecureRaw === 'false'
          ? false
          : smtpPort === 465;
    const smtpUser = this.configService.get<string>('SMTP_USER')?.trim() || '';
    const smtpPass = this.configService.get<string>('SMTP_PASS') || '';
    const smtpFrom =
      this.configService.get<string>('SMTP_FROM')?.trim() ||
      (smtpUser ? `DMS-NPP Monitor <${smtpUser}>` : 'DMS-NPP Monitor <no-reply@dms-npp.local>');
    const recipients = (this.configService.get<string>('ALERT_EMAIL_TO') || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    const cooldownMinutes = Math.max(
      1,
      Number(this.configService.get<string>('ALERT_COOLDOWN_MINUTES') || 15),
    );
    const envName = (
      this.configService.get<string>('ALERT_ENV_NAME') ||
      this.configService.get<string>('NODE_ENV') ||
      'development'
    )
      .trim()
      .toUpperCase();

    const explicitlyDisabled =
      enabledRaw !== undefined &&
      enabledRaw !== '' &&
      enabledRaw.trim().toLowerCase() === 'false';

    return {
      explicitlyDisabled,
      smtpHost,
      smtpPort,
      smtpSecure,
      smtpUser,
      smtpPass,
      smtpFrom,
      recipients,
      cooldownMinutes,
      envName,
    };
  }

  isConfigured(): boolean {
    const cfg = this.getConfig();
    if (cfg.explicitlyDisabled) return false;
    return Boolean(cfg.smtpHost && cfg.smtpUser && cfg.smtpPass && cfg.recipients.length > 0);
  }

  getStatus() {
    const cfg = this.getConfig();
    return {
      enabled: !cfg.explicitlyDisabled,
      configured: this.isConfigured(),
      environment: cfg.envName,
      smtpHost: cfg.smtpHost || null,
      smtpPort: cfg.smtpPort,
      smtpSecure: cfg.smtpSecure,
      smtpUser: cfg.smtpUser || null,
      from: cfg.smtpFrom,
      recipients: cfg.recipients,
      cooldownMinutes: cfg.cooldownMinutes,
      stats: {
        sentCount: this.sentCount,
        suppressedCount: this.suppressedCount,
        failedCount: this.failedCount,
        activeCooldownKeys: this.lastSentByKey.size,
      },
      recentAlerts: [...this.history],
    };
  }

  private getOrCreateTransporter(cfg: ReturnType<AlertService['getConfig']>): Transporter {
    const sig = `${cfg.smtpHost}:${cfg.smtpPort}:${cfg.smtpSecure}:${cfg.smtpUser}`;
    if (this.transporter && this.transporterSignature === sig) {
      return this.transporter;
    }

    this.transporter = nodemailer.createTransport({
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      secure: cfg.smtpSecure,
      auth: {
        user: cfg.smtpUser,
        pass: cfg.smtpPass,
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    this.transporterSignature = sig;
    return this.transporter;
  }

  private recordHistory(entry: AlertHistoryEntry) {
    this.history.unshift(entry);
    if (this.history.length > MAX_HISTORY_SIZE) {
      this.history.length = MAX_HISTORY_SIZE;
    }
  }

  private escapeHtml(value: unknown): string {
    const raw =
      typeof value === 'string'
        ? value
        : value === null || value === undefined
          ? ''
          : JSON.stringify(value, null, 2);

    return raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private buildEmailContent(payload: SystemAlertPayload, envName: string) {
    const style = SEVERITY_STYLES[payload.severity];
    const timestampIso = new Date().toISOString();
    const subject = `[DMS-NPP][${envName}][${style.label}] ${payload.title}`;

    const metadataEntries = Object.entries(payload.metadata || {}).filter(
      ([, v]) => v !== undefined && v !== null && v !== '',
    );

    const metadataRowsHtml = metadataEntries
      .map(
        ([k, v]) => `
          <tr>
            <td style="padding:8px 12px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:600;width:180px;vertical-align:top;color:#334155;">${this.escapeHtml(k)}</td>
            <td style="padding:8px 12px;border:1px solid #e2e8f0;font-family:monospace;white-space:pre-wrap;word-break:break-word;color:#0f172a;">${this.escapeHtml(v)}</td>
          </tr>`,
      )
      .join('');

    const html = `
      <div style="font-family:Arial,Helvetica,sans-serif;max-width:680px;margin:0 auto;border:1px solid #cbd5e1;border-top:4px solid ${style.border};border-radius:6px;overflow:hidden;background:#ffffff;">
        <div style="padding:16px 20px;background:#f8fafc;border-bottom:1px solid #e2e8f0;">
          <span style="display:inline-block;padding:4px 10px;border-radius:4px;background:${style.badgeBg};color:${style.badgeText};font-size:12px;font-weight:700;letter-spacing:0.5px;">${style.label}</span>
          <span style="margin-left:8px;font-size:12px;color:#475569;font-weight:600;">${this.escapeHtml(payload.category)} · ${this.escapeHtml(envName)}</span>
          <h2 style="margin:10px 0 0;font-size:18px;color:#0f172a;">${this.escapeHtml(payload.title)}</h2>
        </div>
        <div style="padding:18px 20px;color:#1e293b;line-height:1.6;">
          <p style="margin:0 0 14px;white-space:pre-wrap;">${this.escapeHtml(payload.message)}</p>
          <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:10px;">
            <tr>
              <td style="padding:8px 12px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:600;width:180px;color:#334155;">Thời điểm (UTC)</td>
              <td style="padding:8px 12px;border:1px solid #e2e8f0;font-family:monospace;color:#0f172a;">${this.escapeHtml(timestampIso)}</td>
            </tr>
            ${metadataRowsHtml}
          </table>
        </div>
        <div style="padding:12px 20px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
          Cảnh báo tự động từ hệ thống giám sát <strong>DMS-NPP TradeLedger</strong>.
        </div>
      </div>
    `;

    const textLines = [
      `[${style.label}] [${payload.category}] [${envName}] ${payload.title}`,
      `Thời điểm: ${timestampIso}`,
      '',
      payload.message,
      '',
      ...metadataEntries.map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`),
    ];

    return { subject, html, text: textLines.join('\n') };
  }

  async sendAlert(payload: SystemAlertPayload): Promise<AlertSendResult> {
    const cfg = this.getConfig();
    const dedupeKey = payload.dedupeKey || `${payload.category}:${payload.title}`;
    const now = Date.now();

    if (cfg.explicitlyDisabled) {
      return { sent: false, reason: 'ALERT_EMAIL_ENABLED=false' };
    }

    if (!this.isConfigured()) {
      this.logger.warn(
        `Bỏ qua gửi email cảnh báo [${payload.severity}/${payload.category}] "${payload.title}" vì chưa cấu hình đầy đủ SMTP/ALERT_EMAIL_TO.`,
      );
      this.recordHistory({
        timestamp: new Date(now).toISOString(),
        severity: payload.severity,
        category: payload.category,
        title: payload.title,
        dedupeKey,
        sent: false,
        reason: 'SMTP_NOT_CONFIGURED',
      });
      return { sent: false, reason: 'SMTP_NOT_CONFIGURED' };
    }

    const cooldownMs = cfg.cooldownMinutes * 60 * 1000;
    const isRecovery = payload.severity === 'RECOVERY';

    if (!payload.force && !isRecovery) {
      const lastSentAt = this.lastSentByKey.get(dedupeKey);
      if (lastSentAt && now - lastSentAt < cooldownMs) {
        this.suppressedCount += 1;
        this.recordHistory({
          timestamp: new Date(now).toISOString(),
          severity: payload.severity,
          category: payload.category,
          title: payload.title,
          dedupeKey,
          sent: false,
          reason: 'COOLDOWN_SUPPRESSED',
        });
        return { sent: false, reason: 'COOLDOWN_SUPPRESSED' };
      }
    }

    try {
      const transporter = this.getOrCreateTransporter(cfg);
      const { subject, html, text } = this.buildEmailContent(payload, cfg.envName);

      const info = await transporter.sendMail({
        from: cfg.smtpFrom,
        to: cfg.recipients.join(', '),
        subject,
        text,
        html,
      });

      if (isRecovery) {
        this.lastSentByKey.delete(dedupeKey);
      } else {
        this.lastSentByKey.set(dedupeKey, now);
      }

      this.sentCount += 1;
      this.recordHistory({
        timestamp: new Date(now).toISOString(),
        severity: payload.severity,
        category: payload.category,
        title: payload.title,
        dedupeKey,
        sent: true,
      });

      this.logger.log(
        `Đã gửi email cảnh báo [${payload.severity}/${payload.category}] tới ${cfg.recipients.join(', ')} (messageId=${info?.messageId || 'n/a'})`,
      );

      return {
        sent: true,
        recipients: cfg.recipients,
        messageId: info?.messageId,
      };
    } catch (err: any) {
      this.failedCount += 1;
      const errMsg = err?.message || String(err);
      this.logger.error(
        `Gửi email cảnh báo thất bại [${payload.severity}/${payload.category}] "${payload.title}": ${errMsg}`,
      );
      this.recordHistory({
        timestamp: new Date(now).toISOString(),
        severity: payload.severity,
        category: payload.category,
        title: payload.title,
        dedupeKey,
        sent: false,
        reason: errMsg,
      });
      return { sent: false, reason: errMsg };
    }
  }

  async sendTestAlert(triggeredBy?: string): Promise<AlertSendResult> {
    return this.sendAlert({
      severity: 'INFO',
      category: 'TEST',
      title: 'Kiểm tra kết nối cảnh báo Email thành công',
      message:
        'Đây là email thử nghiệm xác nhận hệ thống giám sát DMS-NPP TradeLedger đã kết nối SMTP thành công và sẵn sàng gửi cảnh báo tự động.',
      dedupeKey: 'test:manual',
      force: true,
      metadata: {
        triggeredBy: triggeredBy || 'ADMIN',
        nodeVersion: process.version,
        uptimeSeconds: Math.round(process.uptime()),
      },
    });
  }
}
