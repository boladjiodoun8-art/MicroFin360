# Build from the repository root:
# docker build -f apps/api/Dockerfile -t microfin360-api .
FROM node:22-alpine AS app

WORKDIR /app
ENV NODE_ENV=production

RUN apk add --no-cache openssl \
 && corepack enable \
 && corepack prepare pnpm@11.0.0 --activate

# Copy manifests first to improve Docker layer caching.
COPY package.json pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY packages/database/package.json ./packages/database/package.json

# Copy application and shared database sources.
COPY apps/api ./apps/api
COPY packages/database ./packages/database

# The workspace currently has no committed lockfile. Keep installation explicit;
# once pnpm-lock.yaml is committed, switch to --frozen-lockfile.
RUN pnpm install --no-frozen-lockfile \
 && pnpm --filter @microfin360/database db:generate \
 && pnpm --filter @microfin360/api build \
 && chown -R node:node /app

EXPOSE 4000

# Liveness endpoint does not require the database; readiness is /api/v1/health/ready.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/api/v1/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

USER node
CMD ["pnpm", "--filter", "@microfin360/api", "start:prod"]
