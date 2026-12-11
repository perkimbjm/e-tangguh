# syntax=docker/dockerfile:1
# API NestJS untuk produksi. Bangun dari akar repositori:
#   docker build -f infra/docker/api.Dockerfile -t etangguh-api .
# Jaringan dengan proxy TLS kantor: tambahkan `--secret id=extra_ca,src=<berkas-CA.pem>` saat build.
FROM node:22-bookworm-slim AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
WORKDIR /repo
COPY . .
RUN --mount=type=secret,id=extra_ca,required=false \
    if [ -s /run/secrets/extra_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca npm_config_cafile=/run/secrets/extra_ca; fi \
 && corepack enable && corepack prepare pnpm@10.28.0 --activate \
 && pnpm install --frozen-lockfile \
 && pnpm --filter @etangguh/shared build \
 && pnpm --filter @etangguh/api build \
 && pnpm deploy --filter @etangguh/api --prod --legacy /out \
 && rm -rf /out/src /out/test

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=3000 FILE_STORAGE_DIR=/data/files
WORKDIR /app
COPY --from=build --chown=node:node /out /app
RUN mkdir -p /data/files && chown -R node:node /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Migrasi dijalankan setiap start (idempoten), lalu API.
CMD ["sh", "-c", "node dist/db/migrate.js && exec node dist/main.js"]
