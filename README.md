# HSK Trainer

A self-hosted flashcard web app for learning Chinese vocabulary from the official HSK (Hanyu Shuiping Kaoshi) word lists. Covers all six HSK levels (5,000 words) with AI-assisted grading, interactive word maps, and per-level progress tracking.

## Features

**Multi-user / authentication**

- Passwordless login via email magic link or 6-digit PIN
- Each user has their own progress, starred words, and explanations
- Sessions last 30 days; everything except the start page, the privacy page and the login needs an account
- The start page shows visitors how the app works, with a flashcard and a story to try

**Practice**

- Flashcard loop: English prompt, you type the pinyin (without tone marks)
- AI typo check distinguishes genuine mistakes from slips (wrong key, transposed letter, etc.)
- Filter practice sessions by HSK level (1-6)
- Session progress bar and remaining-word counter
- Skip a card without marking it as learned
- Star any word for later review

**Stories**

- 30 graded stories for HSK 1-6, from three-minute jokes to a mystery in six chapters
- Write your own stories: the words are found while you type, a click links them to the translation, and the community can read them
- Stories start in English and turn into Chinese: every word you know appears in pinyin, then in characters, and a sentence you can read turns into the original Chinese
- Or read in Chinese from the start: in pinyin, characters or both, with meanings under new words
- Tap a word for details, listen to a sentence or the whole chapter, translate or ask the AI
- Questions about the plot and a word review after each chapter; correct answers count as learned

**AI assistance** (requires OpenAI key)

- Smart answer grading: borderline answers are sent to GPT for a second opinion
- Explain button: 2-3 sentence explanation of why your answer was wrong, with a memory tip
- Repair a translation or the example sentences with the AI (admin only)
- All explanations are saved and accessible from the Explanations page

**Word Map**

- Force-directed graph of the entire vocabulary, with nodes connected by shared Chinese characters
- Zoom, pan, click to focus on a word and highlight its character neighbors
- Filter by HSK level; search to locate any word on the map

**Other**

- Dashboard with progress per level, the next story and the words you get wrong most
- Full-text search across Chinese characters, pinyin, and English, from every page with `/`
- Detailed word view with example sentences
- Browse a level word by word, and un-learn individual words
- Settings page with a progress reset option

## Tech Stack

| Layer         | Technology                                                                                                        |
| ------------- | ----------------------------------------------------------------------------------------------------------------- |
| Framework     | [SvelteKit](https://kit.svelte.dev) + Svelte 5 Runes                                                              |
| Runtime       | [Bun](https://bun.sh)                                                                                             |
| Styling       | [Tailwind CSS v4](https://tailwindcss.com) + [DaisyUI v5](https://daisyui.com)                                    |
| Database      | SQLite via [Drizzle ORM](https://orm.drizzle.team) + [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) |
| AI            | [OpenAI SDK](https://github.com/openai/openai-node) (gpt-6-luna for grading, explanations and repairs)            |
| Email         | [Nodemailer](https://nodemailer.com) (magic link + PIN delivery)                                                  |
| Visualisation | [d3-force](https://d3js.org/d3-force) + [d3-quadtree](https://d3js.org/d3-quadtree), rendered on Canvas           |
| Adapter       | `@sveltejs/adapter-bun` (standalone Bun server)                                                                   |

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) >= 1.0
- An OpenAI API key (only required for AI features; the app works without one)

### Setup

```bash
# Install dependencies
bun install

# Create your environment file
cp .env.example .env
# Edit .env and set OPENAI_API_KEY=<your-key>

# Create the database schema and seed the vocabulary
bun run db:push
bun run db:seed

# Start the dev server
bun run dev
```

Open [http://localhost:5173](http://localhost:5173).

### Environment Variables

| Variable                | Required | Description                                                          |
| ----------------------- | -------- | -------------------------------------------------------------------- |
| `DATA_DIR`              | No       | Persistent data directory (default: `./data`), containing `local.db` |
| `OPENAI_API_KEY`        | No       | OpenAI API key. AI features return `503` when unset.                 |
| `LOG_LEVEL`             | No       | `debug`, `info` (default), `warn` or `error`                         |
| `SMTP_HOST`             | Yes      | SMTP server hostname for sending login emails                        |
| `SMTP_PORT`             | No       | SMTP port (default: `587`)                                           |
| `SMTP_SECURE`           | No       | Set to `true` for TLS (port 465); default `false`                    |
| `SMTP_USER`             | No       | SMTP auth username (omit for unauthenticated relay)                  |
| `SMTP_PASS`             | No       | SMTP auth password                                                   |
| `SMTP_FROM`             | No       | From address (defaults to `noreply@<hostname>`)                      |
| `ADMIN_MAIL`            | No       | Email address that may repair flashcards and edit all stories        |
| `RIZINOS_CLIENT_ID`     | No       | Client id for "Login with RizinOS". The button is hidden when unset. |
| `RIZINOS_CLIENT_SECRET` | No       | Client secret for "Login with RizinOS"                               |

Relative `DATA_DIR` paths resolve from the working directory. The directory is created automatically. The app, Drizzle commands, and database scripts use the same setting.

For an existing installation, stop the app and move `local.db` and any `local.db-wal` / `local.db-shm` files into `DATA_DIR` before restarting. Set `DATA_DIR=.` to keep using a database in the project root.

For production, use `./data` (preserved by deployment) or an absolute path outside the deployment directory.

## Scripts

| Command             | Description                             |
| ------------------- | --------------------------------------- |
| `bun run dev`       | Start the Vite dev server               |
| `bun run build`     | Build for production                    |
| `bun run preview`   | Preview the production build locally    |
| `bun run check`     | Type-check with `svelte-check`          |
| `bun run lint`      | Run Prettier and ESLint                 |
| `bun run format`    | Auto-format all files                   |
| `bun run test`      | Run unit tests with Vitest              |
| `bun run db:push`   | Push schema changes to the database     |
| `bun run db:seed`   | Seed vocabulary from `scripts/seed.ts`  |
| `bun run db:studio` | Open Drizzle Studio (visual DB browser) |
| `bun run deploy`    | Deploy to the production server via SSH |

## Project Structure

```
src/
  hooks.server.ts           # Session validation; redirects unauthenticated requests to /login, except for / and /privacy
  lib/
    MapCanvas.svelte        # Canvas-based force-directed word graph
    mapGraph.ts             # Graph construction and BFS for the word map
    components/             # Shared components, landing/ has the demos of the start page
    fonts/                  # Self-hosted fonts, see scripts/build-fonts.py
    app.svelte.ts           # Module-level $state for cross-navigation session data
    stories/                # Story format, parser, checks and editing, used on both sides
    server/
      auth.ts               # Token / PIN / session generation helpers
      email.ts              # Nodemailer - sends magic link + PIN emails
      db/
        index.ts            # Drizzle client
        schema.ts           # All DB tables (see Database schema below)
      practice.ts           # Practice query logic (word selection, progress counts)
      stories/              # Story files, loading and saving (see the README there)
  routes/
    layout.css              # Theme, colors and fonts
    +page                   # Landing.svelte for visitors, Dashboard.svelte for users
    login/                  # Passwordless login (email -> magic link or PIN)
    auth/
      verify/               # Magic link callback - creates session
      rizinos/              # Login with RizinOS (OpenID Connect) and its callback
      logout/               # Destroys session cookie
    practice/               # Flashcard practice
    finished/               # Review learned words
    search/                 # Vocabulary search
    starred/                # Starred words
    map/                    # Interactive word map
    explains/               # Saved AI explanations
    stories/                # Library, community, reader, and the story writer (write/)
    privacy/                # Privacy policy
    settings/               # Connected RizinOS account, progress reset
    api/
      check-answer/         # AI typo vs. genuine mistake grading
      explain/              # AI explanation for a wrong answer
      repair/               # AI flashcard repair (admin only)
      practice-next/        # Next word for the practice session
      search/               # Search endpoint (used by the word map)
      star/                 # Toggle star on a word
scripts/
  build-fonts.py            # Builds the slices of the Chinese font
  check-stories.ts          # Validates the story files against the vocabulary
  generate-sentences.ts     # AI-generates example sentences and writes them to the DB
  deploy.ts                 # Rsync deploy to production with systemd restart
```

## Production Deployment

Build and deploy to the remote server in one step:

```bash
bun run build
bun run deploy
```

`deploy` copies `package.json` and `bun.lock` into `build/` and installs production dependencies there with `bun install --production --frozen-lockfile --ignore-scripts`. It then rsyncs the output to `home:/var/www/hsk-trainer`, preserving the server's `.env`, `local.db` (including SQLite sidecars), and `data/`. Finally, it restarts `hsk-trainer.service` via systemd and checks that the service is active.

The SQLite file is the only persistent state; back it up to preserve study progress.

## License

Private — not licensed for redistribution.
