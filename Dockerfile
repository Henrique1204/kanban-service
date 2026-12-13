FROM node:24-bookworm-slim
WORKDIR /app

COPY server.mjs ./
USER node
EXPOSE 3001
CMD ["node", "server.mjs"]
