# syntax=docker/dockerfile:1
# Antarmuka web (berkas statis) disajikan Caddy, sekaligus reverse proxy /api ke API.
#   docker build -f infra/docker/web.Dockerfile -t etangguh-web .
# Jaringan dengan proxy TLS kantor: tambahkan `--secret id=extra_ca,src=<berkas-CA.pem>` saat build.
FROM node:22-bookworm-slim AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
WORKDIR /repo
COPY . .
RUN --mount=type=secret,id=extra_ca,required=false \
    if [ -s /run/secrets/extra_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca npm_config_cafile=/run/secrets/extra_ca; fi \
 && corepack enable && corepack prepare pnpm@10.28.0 --activate \
 && pnpm install --frozen-lockfile && pnpm --filter @etangguh/web build

FROM caddy:2-alpine AS runtime
COPY --from=build /repo/apps/web/dist /srv
COPY infra/proxy/Caddyfile /etc/caddy/Caddyfile
