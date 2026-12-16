# Dashboard image: nginx serving the static dashboard and proxying the rest to
# the API container (docker/nginx.split.conf).

FROM node:22.24.0-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS web-builder
ARG NEXT_PUBLIC_API_BASE_URL="/api"
ARG IMAGE_TAG="latest"
RUN corepack enable && corepack prepare pnpm@10.13.1 --activate

WORKDIR /app

COPY pnpm-workspace.yaml ./
COPY package.json ./
COPY pnpm-lock.yaml ./
COPY patches/ ./patches/

COPY packages/ ./packages/
COPY scripts/ ./scripts/
COPY apps/web/ ./apps/web/
COPY apps/api/package.json ./apps/api/
# --frozen-lockfile compares the lockfile against every workspace project, so
# the apps this stage never builds still need their manifest present.
COPY apps/marketing/package.json ./apps/marketing/
COPY apps/docs/package.json ./apps/docs/
COPY apps/telemetry/package.json ./apps/telemetry/
COPY apps/cloud/server/package.json ./apps/cloud/server/
COPY apps/cloud/web/package.json ./apps/cloud/web/
COPY apps/cloud/admin/package.json ./apps/cloud/admin/

RUN pnpm install --filter web... --frozen-lockfile --prod=false

# "web^..." builds every workspace package web depends on; web itself
# builds below, once its env is set.
RUN pnpm --filter "web^..." build

ENV NODE_ENV=production
# Baked into the static app: "/api" is same-origin, behind nginx.
ENV NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL}
ENV IMAGE_TAG=${IMAGE_TAG}
RUN pnpm --filter web build

FROM nginx:1.27-alpine
COPY docker/nginx.split.conf /etc/nginx/nginx.conf
COPY --from=web-builder /app/apps/web/dist /app/web
EXPOSE 3000
