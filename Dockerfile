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

FROM base AS production
WORKDIR /app
ENV NODE_ENV=production

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod

COPY --from=build /app/dist ./dist
COPY --from=build /app/database/migrations ./database/migrations
USER node
EXPOSE 3001
CMD ["node", "dist/server.js"]
