# RestriFlow Cloud

Cloud side of RestriFlow. It has two apps that run independently:

- `web-new-2/`: the browser portal (React, Vite).
- `server/`: the API (Bun, PostgreSQL), including the tree merge in `server/shared/desktop/`.

The portal's design rules are in `web-new-2/DESIGN_RULES.md`, and the server's guide is `server/AGENTS.md`.

## Local development

```
bun install --cwd web-new-2
bun install --cwd server
cp .env.example .env
docker compose up -d postgres mailpit
bun run api:dev       # API on http://localhost:3001
bun run cloud:dev     # web portal on http://localhost:5176
```

## Checks

```
bun run cloud:typecheck
bun run api:typecheck
bun run api:test
bun run cloud:build
```

`server/shared/desktop/` is the tree merge of the desktop app, used when an API branch is merged. Do not edit it here: change it in the desktop app, then run `bun scripts/copy-desktop-merge.ts` in `server/`. With the desktop repo checked out next to this one, the server tests fail while the copy is stale.

## Docker

`docker compose up -d --build` starts PostgreSQL, Mailpit, the API, and the web portal (nginx on port 3000 by default). The web image is built from `web-new-2/` and the API image from `server/`.
