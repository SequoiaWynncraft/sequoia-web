# Sequoia

Wynncraft guild website for player and guild statistics, community posts and events, Discord tools, and account settings.

## Run locally

Uses Bun only, no Node. `mise` pins Bun and gitleaks. `mise run setup` installs locked dependencies and copies `frontend/.env.example` to `frontend/.env` when absent.

```sh
mise trust
mise run setup
mise run dev
```

The dev server listens on http://localhost:5173. Edit `frontend/.env` to point at local or hosted API services.

## Test and build

```sh
mise run test
mise run check
mise run build
```

`mise run test` runs frontend unit tests. `mise run check` runs the lockfile audit, dependency advisories, svelte-check and secret scan. `mise run build` builds the production frontend.

CI runs the same checks plus a production image smoke test in `.github/workflows/frontend.yml`. The secret scan runs in `.github/workflows/secrets.yml`.

## Layout

- `frontend/`: SvelteKit app. Routes and server loaders live in `frontend/src/routes/`. Components, API clients, events, Discord logic and server modules live in `frontend/src/lib/`. `frontend/src/lib/server/` holds server-only code and SQLite storage.
- `frontend/static/assets/`: images, fonts and emoji.
- `frontend/Dockerfile`, `frontend/server.js`: production image and runtime server.
- `scripts/`: lockfile audit, secret scan report template, tracker archive export files.
- `docs/`: operational notes.
- `.github/workflows/`: CI checks, image build and secret scan.
- `mise.toml`: tool versions, tasks and dependency install command.
- `frontend/src/lib/api/generated/public-api.ts`: generated API types. Regenerate with `mise run api:types` from a neighboring `sequoia-backend` checkout.

## Assets

Give a replacement picture under `/assets/` a new filename and update its links. Cloudflare can serve the old picture at the same URL for up to a day.

Code and documentation: [MIT](LICENSE). Images and fonts are excluded.
