# Large Print Word Search Generator

Make your own large-print word search puzzles, play them on screen, save
them, and print a clean puzzle page plus solution page. Built with a
senior-friendly UI: 20px base type, high contrast, big touch targets, and
an easy level where words only run across and down, never backwards.

**Live demo:** https://monitacodes.github.io/large-print-word-search-generator/

![Demo: choosing a theme and finding a word](screenshots/demo.gif)

| Desktop | Mobile |
| --- | --- |
| ![Desktop view](screenshots/desktop.png) | ![Mobile view, Medium level](screenshots/mobile.png) |

## Features

- Five themes (Garden, Faith, 1950s Nostalgia, Travel, Kitchen) or your
  own custom word list, with friendly validation messages.
- Three levels: Easy 12x12 / 10 words / across and down only, Medium
  14x14 / 14 words / diagonals too, Hard 16x16 / 18 words / backwards too.
- Play on screen: click each letter of a word in order, or its first and
  last letter, to mark it found, with a progress count and a show/hide solution toggle.
- Print or save as PDF: two large-print pages, puzzle first, solution
  second, via a print stylesheet.
- Accounts with hashed passwords and JWT login; save, reopen, and delete
  puzzles per user.
- Works with or without a backend (see [Two modes](#two-modes)).

## Two modes

The frontend detects what is available and adapts, with no confusing
setup for the person using it:

1. **Full-stack mode** - when the Express API is reachable (same origin,
   or `VITE_API_URL` set at build time), puzzles are generated
   server-side and accounts save puzzles to the database.
2. **Standalone mode** - on static hosting such as GitHub Pages, where
   there is no backend, the same shared generator code runs in the
   browser and saved puzzles are kept in `localStorage` on the device.
   The UI simply says saved puzzles stay on this device; there is no
   login form to puzzle over.

## Architecture

```
client/   React + Vite frontend (large-print UI, print stylesheet)
server/   Node.js + Express REST API (auth, saved puzzles)
shared/   Puzzle generator + theme word lists, used by BOTH the API
          and the browser so standalone mode behaves identically
```

- **Generator** (`shared/generator.mjs`): longest words placed first with
  overlap on matching letters, whole-grid retries, common-letter filler,
  optional seed for reproducible puzzles. Pure functions, fully tested.
- **Storage** (`server/src/store.js`): MongoDB via Mongoose when
  `MONGO_URI` is set; otherwise a local JSON file store
  (`server/data/store.json`, gitignored) so the demo runs anywhere with
  zero setup. `DATA_FILE=:memory:` gives an ephemeral store for tests.
- **Auth**: bcrypt-hashed passwords, JWT bearer tokens (7-day expiry).

## Run it locally

Requires Node.js 20.19 or newer (22 recommended).

```bash
npm install
npm run dev        # API on :4000, web app on :5173 (proxies /api)
```

Or run the production build, where Express serves the built frontend:

```bash
npm run build
npm start          # everything on http://localhost:4000
```

Copy `.env.example` to `.env` to set `PORT`, `JWT_SECRET`, and
optionally `MONGO_URI` for MongoDB. Without `MONGO_URI` the local JSON
store is used automatically. Never commit a real `.env`.

## Tests

```bash
npm test
```

Node's built-in test runner covers the generator (every word placed,
solution coordinates spell each word in the grid, easy mode has no
backwards or diagonal words, custom-word validation, seeded
reproducibility) and the API (health, themes, generate, register, login,
save, list, delete).

## API routes

| Method | Route                    | Auth | Purpose                              |
| ------ | ------------------------ | ---- | ------------------------------------ |
| GET    | `/api/health`            | no   | Service and store status             |
| GET    | `/api/themes`            | no   | Available themes                     |
| POST   | `/api/puzzles/generate`  | no   | Generate a puzzle                    |
| POST   | `/api/auth/register`     | no   | Create account, returns JWT          |
| POST   | `/api/auth/login`        | no   | Log in, returns JWT                  |
| GET    | `/api/auth/me`           | yes  | Current user                         |
| POST   | `/api/puzzles`           | yes  | Save a puzzle                        |
| GET    | `/api/puzzles`           | yes  | List your saved puzzles              |
| DELETE | `/api/puzzles/:id`       | yes  | Delete a saved puzzle                |

Generate example:

```bash
curl -X POST http://localhost:4000/api/puzzles/generate \
  -H 'Content-Type: application/json' \
  -d '{"theme":"garden","difficulty":"easy"}'
# or your own words:
curl -X POST http://localhost:4000/api/puzzles/generate \
  -H 'Content-Type: application/json' \
  -d '{"customWords":["apple","banana","pear"],"difficulty":"easy"}'
```

## Deploying

### GitHub Pages (frontend demo, independent site)

The built frontend lives in `docs/` (`index.html` plus assets), the same
way my earlier static projects were published. One-time setup: repo
**Settings -> Pages -> Build and deployment -> Source: Deploy from a
branch -> `main` / `/docs`**. The site then lives at
https://monitacodes.github.io/large-print-word-search-generator/

To rebuild `docs/` after changing the frontend:
`VITE_BASE=/large-print-word-search-generator/ npm run build:pages`

Pages is static-only, so that demo runs in standalone mode. To turn on
accounts there, host the API (below) and rebuild with
`VITE_API_URL=https://your-api-host`.

### API + database (full-stack mode)

1. Create a free MongoDB Atlas cluster and copy its connection string.
2. Deploy `server/` to any Node host (Render, Railway, Fly.io, a VPS):
   build command `npm install`, start command `npm start` from the repo
   root, Node 22.
3. Set environment variables on the host: `MONGO_URI`, a long random
   `JWT_SECRET`, and `PORT` if the host requires it.
4. Point the frontend at it with `VITE_API_URL=https://your-api-host`
   at build time (or serve the built frontend from the API host itself,
   which `npm start` already does).

## CI

`.github/workflows/ci.yml` runs the test suite and the production build
on every push and pull request.

## License

MIT. See [LICENSE](LICENSE).
