FROM node:24-bookworm-slim AS development
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=bind,source=.npmrc,target=/app/.npmrc npm ci
COPY tsconfig.json ./
COPY database/migrations ./database/migrations
COPY src ./src
CMD ["npm", "run", "dev"]

FROM development AS build
RUN npm run build

FROM node:24-bookworm-slim AS production
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN --mount=type=bind,source=.npmrc,target=/app/.npmrc npm ci --omit=dev

COPY --from=build /app/dist ./dist
COPY --from=build /app/database/migrations ./database/migrations
USER node
EXPOSE 3001
CMD ["node", "dist/server.js"]
