# Multi-stage Dockerfile for DMS TradeLedger NestJS Backend
# Build from monorepo root: docker build -f backend/Dockerfile -t dms-backend .

FROM node:22-bookworm-slim AS builder

WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@12.23.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json

RUN pnpm install --frozen-lockfile --filter dms-npp-backend...

COPY backend ./backend
RUN pnpm --filter dms-npp-backend exec prisma generate
RUN pnpm --filter dms-npp-backend run build

FROM node:22-bookworm-slim AS runner

WORKDIR /app
ENV NODE_ENV=production

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@12.23.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json

RUN pnpm install --prod --frozen-lockfile --filter dms-npp-backend...

COPY --from=builder /app/backend/prisma ./backend/prisma
COPY --from=builder /app/backend/dist ./backend/dist
COPY --from=builder /app/backend/templates ./backend/templates
COPY --from=builder /app/backend/*.xlsx ./backend/
RUN pnpm --filter dms-npp-backend exec prisma generate

WORKDIR /app/backend
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -f http://localhost:${PORT:-3001}/api/health || exit 1

CMD ["sh", "-c", "node prisma/sync-schema-names.mjs && pnpm exec prisma db push --skip-generate && node dist/main.js"]
