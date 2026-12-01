FROM oven/bun:1-slim

# Take the current security fixes for the system packages. The scan in the release workflow fails on any fixable critical or high one.
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json bun.lock tsconfig.json ./
RUN bun install --production --frozen-lockfile
COPY src ./src
COPY migrations ./migrations

ENV PORT=3001
EXPOSE 3001

USER bun
CMD ["bun", "run", "src/index.ts"]
