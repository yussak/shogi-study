FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi && npm ci --omit=dev --no-audit --no-fund
COPY --chown=node:node src ./src
ENV HOST=0.0.0.0
EXPOSE 3000
USER node
CMD ["node","src/server.ts"]
