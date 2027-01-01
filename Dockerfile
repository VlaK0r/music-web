# syntax=docker/dockerfile:1

FROM node:22-alpine AS build
WORKDIR /workspace

COPY package.json ./
COPY apps/admin/package.json apps/admin/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/api-client/package.json packages/api-client/package.json
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run typecheck
RUN npm run build

FROM nginx:stable-alpine AS runtime
ENV MUSIC_SERVER_UPSTREAM=http://host.docker.internal:8080
COPY --from=build /workspace/apps/admin/dist/ /usr/share/nginx/html/
COPY apps/admin/nginx.conf.template /etc/nginx/templates/default.conf.template

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
