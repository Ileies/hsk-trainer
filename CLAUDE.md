# HSK Trainer - Project Guide

## What this is

A self-hosted SvelteKit flashcard app for learning Chinese vocabulary from the official HSK word lists (levels 1-6, ~5,000 words). The core loop: show an English meaning, the user types pinyin without tone marks, the app checks the answer. OpenAI integrates as an optional layer for typo tolerance, wrong-answer explanations, and flashcard repair.

## Tech stack

- **Runtime / package manager:** Bun
- **Framework:** SvelteKit 2 with **Svelte 5 Runes** enforced project-wide (`runes: true` in `svelte.config.js`) - never use legacy stores or Svelte 4 patterns
- **Styling:** Tailwind CSS v4 + DaisyUI v5
- **Database:** SQLite via Drizzle ORM + `bun:sqlite`; database file is `DATA_DIR/local.db` (`DATA_DIR` defaults to `./data`)
- **AI:** OpenAI SDK (`openai` package), using `openai.responses.create` (not `chat.completions`)
- **Adapter:** `@sveltejs/adapter-bun` - builds to `build/` as a standalone Bun server
- **Imports:** always use `#lib/` aliases, never relative paths from `src/`

## Database schema

All tables are defined in `src/lib/server/db/schema.ts`.

**`users`** - registered accounts
| Column | Type | Notes |
|---|---|---|
| `id` | integer PK | auto-increment |
| `email` | text | unique |
| `created_at` | timestamp | |

**`auth_tokens`** - login tokens (magic link + PIN)
| Column | Type | Notes |
|---|---|---|
| `id` | integer PK | |
| `user_id` | integer | FK to users |
| `token` | text | 64-char hex; used in magic link URL |
| `pin` | text nullable | 6-digit numeric PIN sent in same email |
| `expires_at` | timestamp | 15 minutes from issue |
| `used` | boolean | set to `true` on first use |

**`sessions`**
| Column | Type | Notes |
|---|---|---|
| `id` | text PK | 64-char hex |
| `user_id` | integer | FK to users |
| `expires_at` | timestamp | 30 days from login |

**`user_identities`** - RizinOS accounts that can sign in as a user
| Column | Type | Notes |
|---|---|---|
| `iss` | text | composite PK with `sub`; issuer, `https://api.rizinos.com` |
| `sub` | text | the person's id at RizinOS, never changes |
| `user_id` | integer | FK to users; one RizinOS account per user (unique with `iss`) |
| `created_at` | timestamp | |

**`vocabulary`** - the HSK word list
| Column | Type | Notes |
|---|---|---|
| `id` | integer PK | auto-increment |
| `hanzi` | text | Chinese characters |
| `pinyin` | text | with tone diacritics (e.g. `nǐ hǎo`) |
| `pinyin_plain` | text | stripped tones, lowercase (e.g. `ni hao`) - this is what answers are checked against |
| `english` | text | definition; multiple meanings separated by `, ` |
| `hsk_level` | integer | 1-6 |
| `example_sentences` | text nullable | AI-generated sentences (pinyin + english pairs, `\n`-separated) |

**`user_word_state`** - per-user progress (one row per user+word pair)
| Column | Type | Notes |
|---|---|---|
| `user_id` | integer | composite PK with `vocab_id` |
| `vocab_id` | integer | FK into vocabulary |
| `learned` | boolean | |
| `learned_at` | timestamp nullable | |
| `starred` | boolean | user bookmark |
| `mistake_count` | integer | incremented on wrong answers |
| `seen_at` | timestamp nullable | first time the card was shown; null means the word is new |
| `hanzi_learned` | boolean | can read the characters; set in the story reader |
| `hanzi_learned_at` | timestamp nullable | |

**`user_story_progress`** - finished story chapters (for the stories themselves see Stories)
| Column | Type | Notes |
|---|---|---|
| `user_id` | integer | composite PK with `story_id` and `chapter` |
| `story_id` | text | file name in `src/lib/server/stories/content` without `.json`, or `stories.id` |
| `chapter` | integer | 0-based |
| `completed_at` | timestamp | |

**`user_story_word`** - what the user knows of the story words outside `vocabulary` (names, 哪儿, 说); not part of the HSK progress
| Column | Type | Notes |
|---|---|---|
| `user_id` | integer | composite PK with `word` |
| `word` | text | characters and pinyin (`哪儿 nǎr`), built by `wordKey` in `src/lib/stories.ts` |
| `learned` | boolean | |
| `hanzi_learned` | boolean | |

**`stories`** - stories written in the app, by the community or the admin (see Stories)
| Column | Type | Notes |
|---|---|---|
| `id` | text PK | part of the URL; the id of a file in `content/` for a changed version of that story |
| `author_id` | integer | FK to users; stays the same when the admin edits the story |
| `author_name` | text | pen name, the only thing readers see of the author |
| `official` | boolean | shown in the library instead of the community, only the admin can set it |
| `content` | text (JSON) | a `StoryFile`, drafts may be incomplete |
| `published_at` | timestamp nullable | null means draft |
| `updated_at` | timestamp (ms) | also detects that somebody else saved in the meantime (409) |

**`explains`** - saved AI explanations for wrong answers (shared across users, de-duped by vocab+answer)
| Column | Type | Notes |
|---|---|---|
| `id` | integer PK | |
| `vocabulary_id` | integer | |
| `hanzi/pinyin/english` | text | snapshot at time of explanation |
| `user_answer` | text | what the user typed |
| `explanation` | text | AI-generated Markdown |
| `created_at` | timestamp | |

**`explains_users`** - junction table: which users have seen which explain
| Column | Type | Notes |
|---|---|---|
| `explain_id` | integer | composite PK with `user_id` |
| `user_id` | integer | |

**`explains_cache`** - one cached explanation per vocabulary word
| Column | Type | Notes |
|---|---|---|
| `vocab_id` | integer PK | |
| `explanation` | text | |
| `created_at` | timestamp | |

## Authentication

`src/hooks.server.ts` checks the `session` cookie on every request and redirects to `/login` if the session is missing or expired. Only `/` and `/privacy` (exactly these paths) and the login routes are public. `/` shows the start page to visitors and the dashboard to users, so an action on `/` would be reachable without a login: do not add one there.

**Login flow:**

1. User enters their email on `/login`
2. Server creates an `auth_tokens` row (token + 6-digit PIN, 15-minute expiry) and sends an email via Nodemailer
3. User either clicks the magic link (`/auth/verify?token=...`) or enters the PIN on the next screen
4. A 30-day session is created and stored in `sessions`; the `session` cookie is set

New users are automatically created on first login - there is no separate registration step.

A PIN can be guessed, so an address gets 5 attempts in 15 minutes (`src/lib/server/attempt-limit.ts`, in memory) and only the newest PIN works. The magic link is not limited, so nobody can lock a user out by typing wrong PINs.

**Login with RizinOS:** RizinOS (`~/Documents/rizinos`, guide in its `apps/backend/docs/oauth-provider.md`) is an OpenID Connect provider, this app is a confidential client. `openid-client` does the protocol.

- `src/lib/server/rizinos.ts` talks to RizinOS and the database, `rizinos-login.ts` holds the rules (`decideLogin`) and the messages, free of I/O and tested. Logins on their way to RizinOS are kept in memory, so a restart ends them.
- `/auth/rizinos` starts a login, `/auth/rizinos/callback` finishes it. If somebody is signed in at the start, it connects the accounts instead (button in the settings).
- People are recognized by `(iss, sub)`. On the first login, an existing user with the same address is connected automatically, otherwise a new one is created. An account here belongs to whoever reads the mailbox, and RizinOS only signs in people whose address is confirmed, so `email_verified` is not checked here. An answer without an address counts as broken (`failed`). A user who is connected to a different RizinOS account is never switched over. This trust applies to RizinOS only because it is ours, do not copy it for other providers.
- Results are shown on `/login` or `/settings` through `?rizinos=<key>`, a key of `RIZINOS_MESSAGES`.
- Without `RIZINOS_CLIENT_ID` and `RIZINOS_CLIENT_SECRET` the button is hidden and the routes answer 404. The startup log says `rizinos_login=on|off`. The app is registered at `https://rizinos.com/admin`, tab Login Apps, with the callback `https://hsk-trainer.ileies.de/auth/rizinos/callback`. RizinOS compares it as text, so logins only work on that host (or on others that are registered too).

Every login ends in `createSession` (`src/lib/server/auth.ts`).

`locals.user` is `{ id, email }` or `null` on every server load/action. The layout server passes `user` to the client as `data.user`.

**Admin-only endpoints:** `POST /api/repair` and `POST /api/repair-hint` change the vocabulary for all users, so they call `requireAdmin` (`src/lib/server/admin.ts`). Only the email in the `ADMIN_MAIL` env var may use them, nobody if it is unset. The admin can also edit every story, `canEdit` in `src/lib/server/stories/store.ts` decides that.

## Route map

| Route                    | Purpose                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------- | ----------- |
| `/login`                 | Passwordless login: enter email, then magic link or PIN                                           |
| `/auth/verify`           | Magic link callback - validates token, creates session; a bad link leads to `/login?link=invalid` |
| `/auth/rizinos`          | Login with RizinOS: redirects to RizinOS, `/auth/rizinos/callback` finishes the login             |
| `/auth/logout`           | Destroys session cookie and redirects to `/`                                                      |
| `/`                      | Start page for visitors (`Landing.svelte`), dashboard for users (`Dashboard.svelte`)              |
| `/privacy`               | Privacy policy, public. Update it with every change to what is stored, sent or logged             |
| `/practice`              | Flashcard loop (main feature - see below)                                                         |
| `/finished`              | Learned words, or with `?all=1` every word of a level; allows un-learning                         |
| `/search`                | Full-text search (hanzi / pinyin / english); word detail view                                     |
| `/starred`               | Starred words                                                                                     |
| `/map`                   | Force-directed word graph (canvas)                                                                |
| `/explains`              | History of saved AI explanations                                                                  |
| `/stories`               | Story list with recommendation, level and length filters                                          |
| `/stories/community`     | Stories of the community, newest first                                                            |
| `/stories/mine`          | The stories and drafts of the user                                                                |
| `/stories/write/[[id]]`  | Story writer, without an id for a new story                                                       |
| `/stories/[id]`          | Story reader (`?chapter=N`, 1-based), published stories only                                      |
| `/settings`              | Connect or disconnect RizinOS; progress reset (danger zone)                                       |
| `GET /api/search`        | Typeahead search used by navbar and word map (`?q=&limit=`)                                       |
| `POST /api/check-answer` | AI typo check - returns `{valid: 0                                                                | 1, reason}` |
| `POST /api/explain`      | AI explanation - body `{wordId, userAnswer}`, saves to DB, streams NDJSON lines                   |
| `POST /api/repair`       | AI flashcard repair (admin only) - updates `vocabulary.english` in DB, returns `{english}`        |
| `POST /api/repair-hint`  | "Fix hint" (admin only) - body `{wordId}`, replaces and returns `{exampleSentences}`              |
| `POST /api/star`         | Toggle star - body `{wordId, starred}`                                                            |
| `GET /api/practice-next` | Next word for client-side session navigation                                                      |

## Practice page - key mechanics

**URL params act as session state:**

- `?hsk=N` - filter to HSK level N; `?hsk=all` leaves a level session. Without the parameter, the running session goes on
- `?exclude=1,2,3` - comma-separated IDs already seen this session (excluded from random pick)
- `?last=N` - ID of the last shown word (also soft-excluded to avoid repeats)

**The level is fixed while a session runs:** the level picker is only there before the first answer and after the last word (`running` in `+page.svelte`). In between, `SessionBar` gets no `onlevel` and shows the level as text. Another level can be started from the dashboard.

**Answer normalization** (`/practice/+page.server.ts`):

- `v` is treated as `u` (common pinyin shorthand)
- whitespace collapsed; answer also checked without any spaces
- comparison is against `pinyinPlain` (no tones, lowercase)

**AI check flow** (client-side in `+page.svelte`):

1. Form action `?/answer` runs server-side string comparison
2. If wrong AND `aiCheck` is enabled (localStorage toggle), POST to `/api/check-answer`
3. If `valid === 0` (typo), mark as correct + mark learned in DB; show "You could have also typed: ..."
4. If `valid === 1`, show as wrong with optional `reason` text

**`learned` flag is set in two places** (in `user_word_state` for the current user):

- Server action `?/answer` on a correct string match
- `/api/check-answer` when the AI declares a typo

**`mistake_count`** is incremented in `user_word_state` on every wrong answer (including AI-confirmed wrong answers).

**Hint:** the example sentences, with the word hidden by `maskSentences` (`src/lib/example-sentences.ts`) until the answer is revealed. Tones are ignored when looking for the word, because they change in a sentence (yī bān becomes yì bān). "Fix hint" replaces the sentences of a word when they are bad.

## Root layout - important gotcha

`src/routes/+layout.server.ts` loads **the entire vocabulary** (id, hanzi, pinyin, english, hskLevel only) on every page load and passes it as `data.words`. It also passes `data.user` (the current user object). This feeds the `MapCanvas` component, which is always mounted in the layout for signed-in users (hidden via CSS when not on `/map`) to preserve simulation state across navigation. Avoid querying the full vocabulary elsewhere if you can reuse this data.

The load function must not read `url`: SvelteKit would run it again, and send the vocabulary again, on every navigation. It also returns `isAdmin`, which decides whether the admin tools are shown (the API routes check on their own).

The document scrolls, not an inner container, so SvelteKit restores the scroll position. The header is 64 px high from `md` on, sticky elements inside a page need `md:top-16`.

Without a user, the layout skips the vocabulary query and returns no words.

## Design

An exercise book: red cover, white paper, ink. The theme `exercise-book` and all tokens are in `src/routes/layout.css`. There is only a light theme, so no `dark:` classes.

- **Colors have one meaning in the whole app:** `new` (grey) is English or unknown, `pinyin` (blue) is the sound, `hanzi` (green) is the characters. `brand` (red) is for the cover and for corrections, never for a plain button. Buttons are ink (`btn-primary`).
- **The app does not teach handwriting.** Do not use ruled squares, stroke orders or texts that suggest it. It teaches what words mean and how they sound, and in the stories how to recognize them.
- **`HanziWord`** prints a large word like a textbook does: each syllable above its character, optionally with the meaning of each character below. Use it wherever a word is the center of attention.
- **Classes:** `hanzi` for every Chinese text (font and line height, together with `lang="zh-CN"`), `sheet` for a white surface with a border, `page-title` for the `h1`.
- **Shared components** are in `src/lib/components`: `practice/` (`FlashCard`, `AnswerInput`, `SessionBar`, used by the practice page and the start page), `StoryProgress`, `WordRow` (word lists), `WordSearch` (typeahead), `LevelPicker`, `StarButton`, `ListenButton`, `EmptyState`. Use them instead of new variants.
- **Fonts** are self-hosted (the CSP allows no other source). Alegreya Sans has all pinyin letters, most fonts lack ǎ or ǚ. LXGW WenKai is cut into slices by `scripts/build-fonts.py`: run it again when words, stories or the start page bring in new characters, or they appear in a fallback font. The characters of the start page have their own slice.

**Start page:** `src/routes/Landing.svelte` with the demos in `src/lib/components/landing`. The previews are the real components of the app inside of `AppWindow`, never imitations: `FlashCard`, `MixedSentence`, `StoryProgress`, and `MapCanvas` with its `preview` prop. The words and the story come from the database through `src/lib/server/landing.ts`, computed once per server start. Word counts for visitors are the official ones of each level. The database has 3 words less, because they were duplicates, and progress inside the app counts those. Do not advertise the total of 5,000: it scares beginners away, the 150 words of HSK 1 do not. HSK is several exams, not one. The words here are those of HSK 2.0. Since December 13, 2026 the exams follow HSK 3.0, which needs 300 words for HSK 1, so say what a level of the app has, not what an exam needs. The month for level 1 is an estimate: about 5 new words with repetition in 10 minutes a day. Two things must be clear at once: the app is free, and an email address is enough to start. So the email field is at the top (`SignupForm`), and no button only scrolls to another one. Texts are one or two short, plain sentences and say nothing that the demo below them already shows. No slogans, no repetition. It states what is stored and what is sent to OpenAI: keep that true when you change either.

## Word map

`src/lib/MapCanvas.svelte` - Canvas-based, no DOM nodes per word:

- Force simulation runs once client-side (300 ticks, then frozen)
- Edges connect words that share CJK characters; max 15 edges per node
- BFS from focused node used for depth-based opacity/size rendering
- Camera: pan (drag), zoom (wheel), animated lerp each frame
- Level colors are one red hue from dark (HSK 1) to light (HSK 6), because levels have an order
- The labels use the web font, so the canvas is drawn again when a slice of it has loaded
- Hit-testing via d3-quadtree

`src/lib/mapGraph.ts` - pure graph logic: `buildGraph(words)` returns edges + adjacency map; `bfsDistances(adjacency, startId, maxDepth)` returns a `Map<id, depth>`.

## Stories

Graded reader. The stories of the app are version-controlled JSON in `src/lib/server/stories/content/`. Stories written in the app are in the table `stories`. **A published row with the id of a file replaces the file**, so check for one when a changed file does not show up. Read `src/lib/server/stories/README.md` before writing or changing a story, and run `bun scripts/check-stories.ts` afterwards.

The default view is mixed (`src/lib/components/MixedSentence.svelte`, also used by the start page): the English translation, in which every known word is replaced by its Chinese counterpart (blue pinyin, then green characters). When all linked words are known in characters, the sentence turns into the original Chinese (`unreadWords`). The other views show the Chinese sentence from the start.

- `src/lib/stories/markup.ts` parses the Chinese text into words linked to `vocabulary` (`parseSentence`) and the links in the translation (`parseTranslation`); `src/lib/server/stories/index.ts` loads the stories and adds per-user state
- `src/lib/mastery.ts` - one color per mastery, used in the whole app
- `src/lib/stories.ts` - types and pure helpers shared with the client. `masteryOf` decides how a word appears: `new` (English, or pinyin plus meaning), `pinyin` (pinyin only), `hanzi` (characters). Every word can be marked: vocabulary words in `user_word_state`, all others (`isVocab: false`) in `user_story_word`
- `src/lib/reader.svelte.ts` - display settings (script, meanings, speed) in localStorage; `src/lib/speech.svelte.ts` - browser text-to-speech, hidden when no Chinese voice is installed
- `src/routes/stories/[id]/Chapter.svelte` - the reader; after the text come questions about the plot and a review of the chapter's words
- Story review answers use `recordAnswer` from `practice.ts`, the same function as the practice page
- APIs: `story` (save and delete in the writer), `story-annotate` (AI), `story-word-learned` and `story-hanzi` (vocabulary), `story-word` (other words), `story-review`, `story-progress`, `story-question` (AI)

**Story writer** (`/stories/write`): authors never see the markup. They type plain Chinese and English, `src/lib/stories/edit.ts` turns every change into markup and lets words and links follow. All functions there take a line and return a new one.

- The parser runs in the browser with `data.words` from the layout and the lexicon from the page. The server parses again before it publishes.
- `src/lib/stories/check.ts` has the rules for the writer, the server and `check-stories.ts`. An `error` is something the reader cannot show and blocks publishing, a `hint` is about style.
- Saving a published story changes it for all readers at once. Publishing needs no approval: the admin can edit, take offline or delete every story.
- After every change of a row in `stories`, `forgetStory(id)` must run, because the summaries for the lists are cached.
- Never show the email address of an author, only `author_name`.
- "Link with AI" (`/api/story-annotate`) only uses a reply that the parser accepts and that leaves the author's text as it is.
- The Chinese font only has the characters of the vocabulary and of the files in `content/`. Rare characters in community stories appear in a fallback font.

## AI integration

Every AI call goes through `generateText(op, params)` in `src/lib/server/openai.ts`. It wraps `openai.responses.create` (not `chat.completions`) with `store: false`. Never build `new OpenAI(...)` in a route: the wrapper resolves the key, fixes the model, and logs and maps every failure.

- **Model:** `AI_MODEL` in `src/lib/server/ai-config.ts` (`gpt-6-luna`), used by all routes and by `scripts/generate-sentences.ts`. The model reasons by default, so calls with a small `max_output_tokens` must set `reasoning: { effort: 'none' }`, otherwise reasoning eats the budget and the reply is empty.
- **Key:** `OPENAI_API_KEY` (the standard name; the agenix secret `ol-openaikey` on the prod host defines exactly this). Resolved by `resolveOpenAIKey` in `ai-config.ts`. Variables must also be declared in `src/env.ts`, or `$app/env/private` will not expose them.
- **Streaming:** `streamText(op, params)` is the streaming variant of `generateText`. It waits for the first piece of text, so failures before that are still real HTTP errors. The route sends `TextStreamMessage` lines, the client reads them with `readTextStream` (both in `src/lib/api.ts`). Set `x-accel-buffering: no`, otherwise nginx on the prod host holds the response back.
- **Changing the explain prompt:** move `PROMPT_CHANGED_AT` in `explain-prompt.ts` forward. Saved explanations older than that are generated again when requested.

| Route                 | Notes                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------- |
| `/api/check-answer`   | Ultra-fast; `max_output_tokens: 32`; replies `"0"` for typos, short reason otherwise            |
| `/api/explain`        | Streamed; prompt in `src/lib/server/explain-prompt.ts`; stored to `explains` table              |
| `/api/repair`         | Returns `{english: "..."}` JSON; updates `vocabulary.english` in DB                             |
| `/api/repair-hint`    | Prompt and checks in `src/lib/server/sentence-prompt.ts`; up to 3 attempts                      |
| `/api/story-question` | Answers a question about a sentence or word in a story                                          |
| `/api/story-annotate` | Words, meanings and links for a sentence in the writer; up to 3 attempts, 300 per user and hour |

Failures become real HTTP errors (and are logged): `503` no key configured, `429` provider rate limit, `504` timeout, `502` anything else (provider error, empty reply, invalid JSON from the model). `check-answer` only needs the key when it actually has to ask the AI, so heuristic typo acceptance works without one. The UI logs the server's message and request id to the browser console and degrades gracefully.

## Logging

All server logging goes through `src/lib/server/logger.ts`: `const log = createLogger('scope'); log.info('what happened', { wordId, ms })`. Do not use bare `console.log` in server code.

- Output is logfmt on stdout/stderr, so `journalctl -u hsk-trainer` shows it. Under systemd every line carries a priority prefix, so `journalctl -u hsk-trainer -p warning` filters by level.
- `LOG_LEVEL=debug|info|warn|error` (default `info`). `debug` adds every SQL query (text only, never params) and typed answers.
- Every request gets a `rid`, set in `hooks.server.ts` and carried through `AsyncLocalStorage`, so all lines of one request (including the OpenAI call) share it. It is returned as the `x-request-id` header and printed in the browser console when an AI call fails: `journalctl -u hsk-trainer | grep rid=<id>`.
- `hooks.server.ts`: `init` logs a startup summary (AI key source or `MISSING`, model, SMTP host) and makes uncaught exceptions and unhandled rejections show up in the journal before the process exits, `handle` writes one access line per request (pathname only, query strings can carry magic-link tokens), `handleError` logs `error()` calls and unexpected exceptions. SvelteKit does not log `error(...)` on its own, which is what hid the missing key on prod.
- Never log secrets, login tokens, PINs or email addresses (log the user id). API keys are redacted automatically as a safety net.

## Scripts

**`scripts/generate-sentences.ts`** - AI-generates example sentences for vocabulary words that have none. Uses OpenAI (`AI_MODEL`, key from `OPENAI_API_KEY`) with concurrency 20, writes results back to `vocabulary.example_sentences`. Shares prompt and checks with "Fix hint". Run with `bun scripts/generate-sentences.ts [--limit N]`.

**`scripts/deploy.ts`** - installs production dependencies in `build/`, rsyncs to `home:/var/www/hsk-trainer`, and restarts `hsk-trainer.service` via systemd. Preserves the server's `.env`, `local.db` (including SQLite sidecars), and `data/`. Run via `bun run deploy`.

**`scripts/check-stories.ts`** - validates all stories against the local vocabulary (read-only), exits 1 on problems. Run with `bun scripts/check-stories.ts [story-id] [--glosses] [--links]`.

**`scripts/build-fonts.py`** - builds the slices of the Chinese font and `src/lib/fonts/wenkai.css`. Needs Python with fonttools and the font, the `nix-shell` command is at the top of the file.

**Migration scripts** (one-time, keep for reference):

- `scripts/migrate-multiuser.ts` - added users/sessions/userWordState tables
- `scripts/migrate-user-identities.ts` - added `user_identities`, with a backup next to the database
- `scripts/migrate-stories-table.ts` - added `stories`, with a backup next to the database
- `scripts/migrate-explains-junction.ts` - replaced `explains.user_id` column with `explains_users` junction table

## Common tasks

**Add a new column to `vocabulary`:**

1. Edit `src/lib/server/db/schema.ts`
2. Run `bun run db:push`
3. Update `serializePracticeWord` in `src/lib/server/practice.ts` if it needs to reach the client

**Add a new per-user state column:**
Add it to `user_word_state` in `schema.ts`, then `bun run db:push`. The `wordWithStateSelect` helper in `practice.ts` uses `coalesce(column, default)` so left-joining users without a row still works.

**Add a new API endpoint:**
Create `src/routes/api/<name>/+server.ts`, export named handlers (`GET`, `POST`, etc.)

**Add a new page:**
Create `src/routes/<name>/+page.svelte` and optionally `+page.server.ts` for the load function or form actions

**Run type-check:**

```bash
bun run check
```

**Run the dev server:**

```bash
bun run dev
```

**Deploy to production:**

```bash
bun run build && bun run deploy
```

Copies `package.json` and `bun.lock` into `build/`, runs `bun install --production --frozen-lockfile --ignore-scripts` there, then rsyncs to `home:/var/www/hsk-trainer`. Preserves the server's `.env`, `local.db` (including SQLite sidecars), and `data/`. Restarts `hsk-trainer.service` via systemd and checks that it is active. Configured in `scripts/deploy.ts`.

**Required env vars for production:** `SMTP_HOST`, and at least `SMTP_FROM`. Optional: `DATA_DIR` (defaults to `./data`), `OPENAI_API_KEY`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, `ADMIN_MAIL`, `LOG_LEVEL`, `RIZINOS_CLIENT_ID` and `RIZINOS_CLIENT_SECRET` (both, for "Login with RizinOS"). On the prod host the environment comes from the NixOS systemd unit (`EnvironmentFile=/run/agenix/ol-openaikey` and `/run/agenix/smtp-ileies-de`), not from a `.env` file. After changing a secret, restart `hsk-trainer.service`: the environment is read at process start.

**Inspect the database:**

```bash
bun run db:studio
```

## Conventions to follow

- Svelte 5 Runes everywhere: `$state`, `$derived`, `$effect`, `$props` - no `writable()`, no `$:`, no `export let`
- Server-only code lives under `src/lib/server/` - never import from there in `.svelte` files directly (only via load functions or API routes)
- English translations use `, ` to separate meanings (not `;` or `/`)
- Pinyin with tones = `pinyin` column; without tones lowercase = `pinyinPlain` column - keep both in sync
- All protected routes rely on `locals.user` being populated by `hooks.server.ts`; never bypass this check manually
- Per-user progress always reads from / writes to `user_word_state`, never directly on `vocabulary`
