# syntax=docker/dockerfile:1
# API do CRM (Express em Bun). Contexto de build: a raiz do repositório (ver deploy/compose.yml).
# A tag do Bun acompanha .bun-version; o build falha se as duas divergirem.

FROM oven/bun:1.4.2-slim AS deps
WORKDIR /app
COPY .bun-version package.json bun.lock ./
RUN test "$(bun --version)" = "$(cat .bun-version)" || { echo "Atualize a imagem do Bun para $(cat .bun-version)"; exit 1; }
# O lockfile cobre todos os workspaces; os manifestos precisam estar presentes para --frozen-lockfile.
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/testing/package.json packages/testing/
COPY tools/ci/package.json tools/ci/
COPY e2e/package.json e2e/
RUN bun install --frozen-lockfile --production --filter @crm/api

FROM oven/bun:1.4.2-slim
ENV NODE_ENV=production \
    PORT=3000 \
    UPLOAD_DIR=/dados/uploads
WORKDIR /app
COPY --from=deps /app ./
COPY packages/shared/src packages/shared/src
COPY packages/database/migrations packages/database/migrations
COPY apps/api/src apps/api/src
COPY apps/api/scripts apps/api/scripts
COPY apps/api/modelos apps/api/modelos
# LibreOffice converte os contratos em PDF (`soffice`, ver conversaoPdf.ts); as fontes são as dos modelos.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libreoffice-writer-nogui fonts-liberation \
    && rm -rf /var/lib/apt/lists/*
# O volume de fotos e documentos herda este dono na primeira montagem.
RUN mkdir -p /dados/uploads /dados/contratos-pdf \
    && chown bun:bun /dados/uploads /dados/contratos-pdf \
    && chmod 700 /dados/contratos-pdf
USER bun
WORKDIR /app/apps/api
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=3 \
    CMD ["bun", "-e", "fetch('http://127.0.0.1:3000/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Aplica as migrações pendentes e só então inicia a API. Banco vazio: rode db:init antes (RUNBOOK).
CMD ["sh", "-c", "bun scripts/migrar.ts && exec bun src/server.ts"]
