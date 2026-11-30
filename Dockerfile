# syntax=docker/dockerfile:1.7
# Mise – production image (linux/amd64 and linux/arm64).
#
#   docker build -t mise .
#   docker run -p 3000:3000 -e DATABASE_URL=postgres://… mise
#
# NODE_IMAGE can point to a registry mirror if Docker Hub is rate limited. Behind a
# TLS-intercepting proxy, pass its CA as build secret: --secret id=ca,src=/path/ca.crt
ARG NODE_IMAGE=node:22-alpine

# ---------------------------------------------------------------- dependencies
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
# pnpm version is pinned here (not via package.json "packageManager").
COPY package.json pnpm-lock.yaml .npmrc ./
RUN --mount=type=secret,id=ca,required=false \
    --mount=type=cache,id=pnpm,target=/pnpm-store \
    if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca npm_config_cafile=/run/secrets/ca; fi \
    && npm install -g pnpm@10.28.0 \
    && pnpm config set store-dir /pnpm-store \
    && pnpm install --frozen-lockfile --ignore-scripts

# ----------------------------------------------------------------------- build
FROM deps AS build
COPY . .
# postinstall (nuxt prepare) was skipped above; build runs prepare itself.
RUN pnpm rebuild esbuild && NODE_OPTIONS=--max-old-space-size=4096 pnpm build \
    && cp server/db/migrate.ts .output/server/migrate.ts \
    && cp server/cli/admin.ts .output/server/admin.ts

# --------------------------------------------------------------------- runtime
FROM ${NODE_IMAGE} AS runtime
ARG VERSION=0.0.0-dev
ARG REVISION=unknown
ARG CREATED=unknown
LABEL org.opencontainers.image.title="Mise" \
      org.opencontainers.image.description="Personal recipe library with collaborative cookbooks, structured recipes, PWA support and MCP integration" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${REVISION}" \
      org.opencontainers.image.created="${CREATED}" \
      org.opencontainers.image.licenses="LicenseRef-PolyForm-Strict-1.0.0"

WORKDIR /app
COPY --from=build --chown=node:node /app/.output ./.output
# Local media storage (mount a volume here; not needed with MISE_STORAGE=s3).
RUN mkdir -p /app/data/media && chown -R node:node /app/data

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    MISE_MEDIA_PATH=/app/data/media \
    MISE_VERSION=${VERSION}
USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health/ready" >/dev/null || exit 1

# Nitro installs its own SIGTERM/SIGINT handlers for a graceful shutdown (also as PID 1).
CMD ["node", ".output/server/index.mjs"]
