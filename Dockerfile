FROM node:22-bookworm-slim

WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10.30.3 --activate

# Install the complete workspace so Prisma and shared packages resolve consistently.
COPY . .
RUN pnpm install --no-frozen-lockfile
RUN pnpm --filter @microfin360/api build

ENV NODE_ENV=production
ENV PORT=4000
EXPOSE 4000

CMD ["pnpm", "--filter", "@microfin360/api", "start:prod"]
