FROM node:22-alpine

WORKDIR /app

COPY package.json server.mjs intent-parser.mjs ./
COPY public ./public

RUN mkdir -p /app/data

ENV PORT=3456
ENV HTTPS_PORT=3443
ENV DATA_DIR=/app/data
EXPOSE 3456 3443

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3456/api/status >/dev/null || exit 1

CMD ["node", "server.mjs"]
