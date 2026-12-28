FROM node:24-bookworm-slim AS base
RUN corepack enable pnpm && corepack install -g pnpm@12.16.1

FROM base AS development
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json ./
COPY database/migrations ./database/migrations
COPY src ./src
CMD ["pnpm", "run", "dev:local"]

FROM development AS build
RUN pnpm run build

FROM node:24-alpine3.25@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS runtime
RUN apk add --no-cache busybox=1.38.0-r13 busybox-binsh=1.38.0-r13 ssl_client=1.38.0-r13

FROM runtime AS prod-deps
RUN corepack enable pnpm && corepack install -g pnpm@12.16.1
WORKDIR /app
ENV NODE_ENV=production

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod

FROM runtime AS production
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-* \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
WORKDIR /app
ENV NODE_ENV=production
COPY --from=prod-deps /app/node_modules ./node_modules
COPY package.json ./
COPY --from=build /app/dist ./dist
COPY --from=build /app/database/migrations ./database/migrations
USER node
EXPOSE 3001
CMD ["node", "dist/server.js"]
