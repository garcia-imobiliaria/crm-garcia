# syntax=docker/dockerfile:1
# API do CRM (Express em Bun). Contexto de build: a raiz do repositório.
# A tag do Bun acompanha .bun-version; o build falha se as duas divergirem.

FROM oven/bun:1.5.0-slim AS deps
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
RUN bun install --frozen-lockfile --production --filter @crm/api

FROM oven/bun:1.5.0-slim
ENV NODE_ENV=production \
    PORT=3000 \
    UPLOAD_DIR=/dados/uploads
WORKDIR /app
COPY --from=deps /app ./
COPY packages/shared/src packages/shared/src
COPY packages/database/src packages/database/src
COPY packages/database/migrations packages/database/migrations
COPY apps/api/src apps/api/src
COPY apps/api/scripts apps/api/scripts
COPY packages/domain/src packages/domain/src
COPY packages/domain/modelos packages/domain/modelos
# LibreOffice converte em PDF os contratos (Writer) e a planilha de vistoria (Calc), com `soffice` (ver
# conversaoPdf.ts); as fontes são as dos modelos.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        libreoffice-writer-nogui libreoffice-calc-nogui fonts-liberation \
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
# Aplica as migrações pendentes (num banco vazio, cria o esquema) e só então inicia a API.
CMD ["sh", "-c", "bun ../../packages/database/src/cli/migrar.ts && exec bun src/server.ts"]
