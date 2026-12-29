FROM node:22-bookworm-slim

WORKDIR /app
RUN corepack enable && corepack prepare pnpm@12.31.0 --activate

# Install the complete workspace so Prisma and shared packages resolve consistently.
COPY . .
RUN pnpm install --no-frozen-lockfile
RUN pnpm --filter @microfin360/api build

ENV NODE_ENV=production
ENV PORT=4000
EXPOSE 4000

CMD ["pnpm", "--filter", "@microfin360/api", "start:prod"]
