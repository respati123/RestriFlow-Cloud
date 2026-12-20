FROM oven/bun:1-slim

# Take the current security fixes for the system packages. The scan in the release workflow fails on any fixable critical or high one.
# The date is echoed so that a changed value runs the upgrade again instead of reusing a cached layer with older packages.
ARG SECURITY_REFRESH=2026-12-20
RUN echo "security refresh ${SECURITY_REFRESH}" && apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json bun.lock tsconfig.json ./
RUN bun install --production --frozen-lockfile
COPY src ./src
COPY shared ./shared
COPY migrations ./migrations

ENV PORT=3001
EXPOSE 3001

USER bun
CMD ["bun", "run", "src/index.ts"]
