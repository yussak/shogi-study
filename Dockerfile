FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi && npm ci --no-audit --fetch-retries=2 --no-fund
COPY --chown=node:node src ./src
COPY tsconfig.json ./
RUN npm run build && npm prune --offline --omit=dev --no-audit --no-fund

FROM node:26-bookworm-slim
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
COPY --chown=node:node src/backend ./src/backend
COPY --chown=node:node src/shared ./src/shared
ENV HOST=0.0.0.0
EXPOSE 3000
USER node
CMD ["node","src/backend/server.ts"]
