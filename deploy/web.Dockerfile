# syntax=docker/dockerfile:1
# Painel do CRM (Next.js em Bun). Contexto de build: a raiz do repositório.
# A tag do Bun acompanha .bun-version; o build falha se as duas divergirem.

FROM oven/bun:1.5.0-slim AS build
WORKDIR /app
COPY .bun-version package.json bun.lock ./
RUN test "$(bun --version)" = "$(cat .bun-version)" || { echo "Atualize a imagem do Bun para $(cat .bun-version)"; exit 1; }
# O lockfile cobre todos os workspaces; os manifestos precisam estar presentes para --frozen-lockfile.
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/database/package.json packages/database/
COPY packages/domain/package.json packages/domain/
COPY packages/shared/package.json packages/shared/
COPY packages/testing/package.json packages/testing/
COPY tools/ci/package.json tools/ci/
COPY e2e/package.json e2e/
RUN bun install --frozen-lockfile --filter @crm/web
COPY tsconfig.base.json NOVIDADES.md ./
COPY packages/shared/src packages/shared/src
COPY apps/web apps/web
# Variáveis públicas são embutidas no JavaScript do navegador durante o build.
ARG NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
ARG NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID=
ARG NEXT_PUBLIC_SITE_URL=
ARG NEXT_PUBLIC_SENTRY_DSN=
ENV NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=$NEXT_PUBLIC_GOOGLE_MAPS_API_KEY \
    NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID=$NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN \
    NEXT_TELEMETRY_DISABLED=1
RUN cd apps/web && bun --bun next build

FROM oven/bun:1.5.0-slim
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
# Saída standalone: servidor e só as dependências que ele usa (output em apps/web/next.config.ts).
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static apps/web/.next/static
COPY apps/web/public apps/web/public
# O Next grava em .next/cache durante a execução.
RUN mkdir -p apps/web/.next/cache && chown bun:bun apps/web/.next/cache
USER bun
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=3 \
    CMD ["bun", "-e", "fetch('http://127.0.0.1:3000/login').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["bun", "apps/web/server.js"]
