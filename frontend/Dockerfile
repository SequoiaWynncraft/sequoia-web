FROM oven/bun:1.4.5-alpine@sha256:da816670775f4c2b4e990b6b1847cf5540dcdc721a42033dd331ce7a88ba6a3b AS deps
WORKDIR /app

COPY package.json bun.lock bunfig.toml ./
COPY frontend/package.json frontend/package.json
COPY frontend/bunfig.toml frontend/bunfig.toml
RUN bun install --frozen-lockfile

FROM deps AS build
COPY frontend frontend
RUN bun run --cwd frontend build

FROM deps AS production-deps
RUN bun prune --production

FROM oven/bun:1.4.5-alpine@sha256:da816670775f4c2b4e990b6b1847cf5540dcdc721a42033dd331ce7a88ba6a3b AS runtime
WORKDIR /app/frontend
ENV NODE_ENV=production
ENV PORT=3000
ENV BODY_SIZE_LIMIT=14M
STOPSIGNAL SIGUSR2
ENV PROTOCOL_HEADER=x-forwarded-proto
ENV HOST_HEADER=x-forwarded-host

RUN addgroup -S -g 10001 sequoia \
    && adduser -S -D -H -h /nonexistent -s /sbin/nologin -u 10001 -G sequoia sequoia \
    && mkdir .data \
    && chown 10001:10001 .data

COPY --from=production-deps /app/node_modules /app/node_modules
COPY --from=production-deps /app/frontend/node_modules /app/frontend/node_modules
COPY --from=build /app/frontend/build build
COPY --from=build /app/frontend/package.json package.json
COPY frontend/retirement.js retirement.js
COPY frontend/server.js server.js

USER 10001:10001
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=2s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/healthz" || exit 1
CMD ["bun", "./server.js"]
