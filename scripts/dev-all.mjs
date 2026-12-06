import { spawn, execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const rootDir = process.cwd();
const isWin = process.platform === 'win32';

const COLORS = {
  reset: '\x1b[0m',
  blue: '\x1b[36m',
  green: '\x1b[32m',
  magenta: '\x1b[35m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
};

const children = [];
let shuttingDown = false;

function prefixStream(stream, tag, color) {
  if (!stream) return;
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.trim().length === 0) continue;
      process.stdout.write(`${color}[${tag}]${COLORS.reset} ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buffer.trim().length > 0) {
      process.stdout.write(`${color}[${tag}]${COLORS.reset} ${buffer}\n`);
    }
  });
}

function launchProcess({ name, color, command, args, shell = false }) {
  const child = spawn(command, args, {
    cwd: rootDir,
    shell,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, FORCE_COLOR: '1' },
  });

  prefixStream(child.stdout, name, color);
  prefixStream(child.stderr, name, color);

  child.on('exit', (code, signal) => {
    if (!shuttingDown) {
      process.stdout.write(
        `${COLORS.yellow}[${name}]${COLORS.reset} đã dừng (code=${code ?? 'null'}, signal=${signal ?? 'none'})\n`,
      );
    }
  });

  children.push({ name, child });
  return child;
}

function shutdownAll() {
  if (shuttingDown) return;
  shuttingDown = true;
  process.stdout.write(`\n${COLORS.yellow}[DEV]${COLORS.reset} Đang dừng tất cả dịch vụ...\n`);

  for (const { child } of children) {
    if (!child || child.killed || !child.pid) continue;
    try {
      if (isWin) {
        execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' });
      } else {
        child.kill('SIGTERM');
      }
    } catch {
      // process already exited
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdownAll);
process.on('SIGTERM', shutdownAll);

process.stdout.write(
  `${COLORS.blue}[DEV]${COLORS.reset} Khởi động DMS-NPP TradeLedger (Backend :3001 + Frontend :5173 + VRP Engine :8001)...\n`,
);

// 1. NestJS Backend
launchProcess({
  name: 'BACKEND',
  color: COLORS.blue,
  command: isWin ? 'cmd.exe' : 'pnpm',
  args: isWin
    ? ['/d', '/s', '/c', 'pnpm --filter dms-npp-backend dev']
    : ['--filter', 'dms-npp-backend', 'dev'],
  shell: false,
});

// 2. React Frontend
launchProcess({
  name: 'FRONTEND',
  color: COLORS.green,
  command: isWin ? 'cmd.exe' : 'pnpm',
  args: isWin
    ? ['/d', '/s', '/c', 'pnpm --filter dms-npp-frontend dev']
    : ['--filter', 'dms-npp-frontend', 'dev'],
  shell: false,
});

// 3. Google OR-Tools VRP Engine (Python FastAPI :8001)
const venvUvicorn = isWin
  ? path.join(rootDir, 'vrp-engine', '.venv', 'Scripts', 'uvicorn.exe')
  : path.join(rootDir, 'vrp-engine', '.venv', 'bin', 'uvicorn');

if (existsSync(venvUvicorn)) {
  launchProcess({
    name: 'VRP-ENGINE',
    color: COLORS.magenta,
    command: venvUvicorn,
    args: ['main:app', '--app-dir', 'vrp-engine', '--host', '0.0.0.0', '--port', '8001', '--reload'],
    shell: false,
  });
} else {
  process.stdout.write(
    `${COLORS.yellow}[VRP-ENGINE]${COLORS.reset} Không tìm thấy ${venvUvicorn}. Bỏ qua VRP Engine (xem vrp-engine/README.md để cài venv).\n`,
  );
}
