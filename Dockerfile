# syntax=docker/dockerfile:1.7
FROM node:22-alpine AS runtime

WORKDIR /app

ENV NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/app/docs

# Copy only runtime files with non-root ownership (node = UID 1000).
COPY --chown=node:node package.json crawl.mjs server.mjs ./
COPY --chown=node:node docs ./docs

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.mjs"]
