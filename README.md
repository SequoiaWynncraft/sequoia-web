# Sequoia

Wynncraft guild website for player and guild statistics, community posts and events, Discord tools, and account settings.

## Run locally

Mise installs Bun and the Rust toolchain for the raid tracker. Setup copies
`frontend/.env.example` to `frontend/.env` if it is missing.

```sh
mise trust
mise run setup
mise run dev
```

The dev server listens on http://localhost:5173. Edit `frontend/.env` to point at local or hosted API services.

## Test and build

```sh
mise run check
mise run test
mise run build
```

These tasks cover the frontend and the Rust tracker. To check just the website, use
`mise run check:web`, `mise run test:web` and `mise run build:web`.
The tracker integration tests need a separate disposable PostgreSQL instance and
`TEST_DATABASE_URL` with a role that can create databases. Run them with `mise run test:integration`.

## Layout

- The SvelteKit app lives in `frontend/`. Routes and server loaders live in `frontend/src/routes/`. Components, API clients, events, Discord logic and server modules live in `frontend/src/lib/`. `frontend/src/lib/server/` holds server-only code and SQLite storage.
- The Rust raid tracker lives in `backend/`. See [raid tracking](docs/raid-tracking.md).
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
