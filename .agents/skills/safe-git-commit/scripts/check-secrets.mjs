#!/usr/bin/env node
/**
 * Secret & Sensitive File Scanner for safe Git commits.
 * Usage:
 *   node .agents/skills/safe-git-commit/scripts/check-secrets.mjs --staged
 *   node .agents/skills/safe-git-commit/scripts/check-secrets.mjs --all
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { basename } from 'node:path';

const mode = process.argv.includes('--all') ? 'all' : 'staged';

const FORBIDDEN_FILE_PATTERNS = [
  { name: 'Environment file (.env)', regex: /(^|\/)\.env($|\.(?!(example|sample|template)$).+)/i },
  { name: 'Private key / certificate', regex: /\.(pem|key|p12|pfx|jks|keystore)$/i },
  { name: 'SSH private key', regex: /(^|\/)(id_rsa|id_ed25519|id_ecdsa|id_dsa)(\..*)?$/i },
  { name: 'Credentials / service account JSON', regex: /(credentials|service[-_]?account).*\.json$/i },
  { name: 'Secrets config file', regex: /(^|\/)secrets\.(json|ya?ml|toml)$/i },
  { name: 'Local database file', regex: /\.(sqlite|sqlite3|db)$/i },
];

const SKIP_CONTENT_EXTENSIONS = /\.(png|jpe?g|gif|webp|ico|svg|woff2?|ttf|eot|pdf|docx?|xlsx?|zip|tar|gz|lock)$/i;
const SKIP_CONTENT_FILES = new Set(['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock']);

const PLACEHOLDER_REGEX =
  /(your[-_]|example|placeholder|changeme|replace[-_]?me|dummy|sample|test[-_]?secret|username:password|user:pass|<[^>]+>|\$\{[^}]+\}|^\*+$)/i;

const SECRET_LINE_RULES = [
  {
    name: 'Private Key Block',
    regex: /-----BEGIN\s+(?:[A-Z0-9 ]+\s+)?PRIVATE KEY-----/,
  },
  {
    name: 'AWS Access Key ID',
    regex: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/,
  },
  {
    name: 'Google API Key',
    regex: /\bAIza[0-9A-Za-z\-_]{35}\b/,
  },
  {
    name: 'GitHub Token',
    regex: /\b(ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{22,}|gho_[A-Za-z0-9]{36}|ghs_[A-Za-z0-9]{36})\b/,
  },
  {
    name: 'OpenAI / Anthropic / Stripe Secret Key',
    regex: /\b(sk-proj-[A-Za-z0-9_-]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|sk_live_[A-Za-z0-9]{16,}|rk_live_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9]{32,})\b/,
  },
  {
    name: 'Slack Token',
    regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/,
  },
  {
    name: 'Hardcoded JWT Token',
    regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  },
  {
    name: 'Database Connection URI with Credentials',
    regex: /\b(?:mysql|postgres(?:ql)?|mongodb(?:\+srv)?|redis|amqp):\/\/[^/\s:@'"]+:[^/\s@'"]+@[^\s'"]+/i,
    ignoreIfPlaceholder: true,
  },
  {
    name: 'Hardcoded Secret / API Key Assignment',
    regex: /\b(?:JWT_SECRET|DB_PASSWORD|DATABASE_PASSWORD|API_SECRET|SECRET_KEY|OPENAI_API_KEY|GEMINI_API_KEY|AWS_SECRET_ACCESS_KEY|STRIPE_SECRET_KEY)\s*[:=]\s*['"`]([^'"`\r\n]{6,})['"`]/i,
    ignoreIfPlaceholder: true,
  },
];

function runGit(args) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
  } catch (error) {
    if (error.status === 1 && typeof error.stdout === 'string') {
      return error.stdout;
    }
    throw error;
  }
}

function maskSnippet(line) {
  const trimmed = line.trim();
  if (trimmed.length <= 24) return '[REDACTED]';
  return `${trimmed.slice(0, 12)}...${trimmed.slice(-6)}`;
}

function isSelfScript(filePath) {
  return filePath.replace(/\\/g, '/').endsWith('safe-git-commit/scripts/check-secrets.mjs');
}

function checkFileName(filePath, findings) {
  const normalized = filePath.replace(/\\/g, '/');
  for (const rule of FORBIDDEN_FILE_PATTERNS) {
    if (rule.regex.test(normalized)) {
      findings.push({
        type: 'FORBIDDEN_FILE',
        rule: rule.name,
        file: normalized,
        line: 0,
        snippet: 'Sensitive file must not be tracked or committed',
      });
    }
  }
}

function checkLineContent(filePath, lineNumber, lineText, findings) {
  const normalized = filePath.replace(/\\/g, '/');
  const isExampleFile = /\.env\.(example|sample|template)$/i.test(normalized);

  for (const rule of SECRET_LINE_RULES) {
    const match = lineText.match(rule.regex);
    if (!match) continue;

    const matchedValue = match[1] || match[0];
    if (rule.ignoreIfPlaceholder && PLACEHOLDER_REGEX.test(matchedValue)) {
      continue;
    }
    if (isExampleFile && PLACEHOLDER_REGEX.test(lineText)) {
      continue;
    }
    if (/\b(process\.env|configService\.get|import\.meta\.env)\b/.test(lineText) && !matchedValue.includes('://')) {
      continue;
    }

    findings.push({
      type: 'SECRET_CONTENT',
      rule: rule.name,
      file: normalized,
      line: lineNumber,
      snippet: maskSnippet(lineText),
    });
  }
}

function scanStaged() {
  const findings = [];
  const stagedOutput = runGit(['diff', '--cached', '--name-only', '--diff-filter=ACMR']);
  const stagedFiles = stagedOutput
    .split(/\r?\n/)
    .map((f) => f.trim())
    .filter(Boolean);

  if (stagedFiles.length === 0) {
    console.log('[safe-git-commit] No staged files to check.');
    return findings;
  }

  for (const file of stagedFiles) {
    checkFileName(file, findings);
  }

  const diffOutput = runGit(['diff', '--cached', '-U0', '--no-color']);
  let currentFile = '';
  let currentLine = 0;

  for (const rawLine of diffOutput.split(/\r?\n/)) {
    if (rawLine.startsWith('+++ b/')) {
      currentFile = rawLine.slice(6).trim();
      continue;
    }
    const hunkMatch = rawLine.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunkMatch) {
      currentLine = Number.parseInt(hunkMatch[1], 10) - 1;
      continue;
    }
    if (!currentFile || isSelfScript(currentFile)) continue;
    if (SKIP_CONTENT_EXTENSIONS.test(currentFile) || SKIP_CONTENT_FILES.has(basename(currentFile))) {
      continue;
    }
    if (rawLine.startsWith('+') && !rawLine.startsWith('+++')) {
      currentLine += 1;
      checkLineContent(currentFile, currentLine, rawLine.slice(1), findings);
    }
  }

  return findings;
}

function scanAllTracked() {
  const findings = [];
  const trackedOutput = runGit(['ls-files']);
  const trackedFiles = trackedOutput
    .split(/\r?\n/)
    .map((f) => f.trim())
    .filter(Boolean);

  for (const file of trackedFiles) {
    checkFileName(file, findings);
    if (isSelfScript(file)) continue;
    if (SKIP_CONTENT_EXTENSIONS.test(file) || SKIP_CONTENT_FILES.has(basename(file))) {
      continue;
    }
    if (!existsSync(file)) continue;

    let content = '';
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }

    const lines = content.split(/\r?\n/);
    for (let idx = 0; idx < lines.length; idx += 1) {
      checkLineContent(file, idx + 1, lines[idx], findings);
    }
  }

  return findings;
}

function main() {
  const findings = mode === 'all' ? scanAllTracked() : scanStaged();

  if (findings.length === 0) {
    console.log(`[safe-git-commit] PASS (${mode}): No secrets or forbidden files detected.`);
    process.exit(0);
  }

  console.error(`[safe-git-commit] BLOCKED (${mode}): Found ${findings.length} potential security issue(s):`);
  for (const item of findings) {
    const loc = item.line > 0 ? `${item.file}:${item.line}` : item.file;
    console.error(`  - [${item.type}] ${item.rule} -> ${loc} (${item.snippet})`);
  }
  console.error('\nFix or unstage these items before committing/pushing.');
  process.exit(1);
}

main();
