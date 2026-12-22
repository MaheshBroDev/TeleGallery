# TeleDrive — Unlimited Personal Cloud

Built with **Node.js**, **SvelteKit**, **Svelte 5**, **Tailwind CSS 4** and **SQLite**. Users log in with their Telegram account and their files are stored as documents inside Telegram itself — so the drive really is unlimited.

The interface follows what is loosely called the **Fable 5.2** design direction: warm paper-and-ink neutrals, hairline rules instead of stacked cards, a high-contrast serif for display type, Inter for UI copy and mono for data and labels, with colour reserved for meaning (action, danger, status) and a separately tuned dark theme rather than an inverted light one.

```
Landing page  →  Login with Telegram  →  File manager  →  Files live in Telegram
```

## Download

Prebuilt releases — the container image tarball, the CLI bundle and `SHA256SUMS` — are public:

<https://github.com/MaheshBroDev/TeleDrive-releases/releases>

The release carries the image as a tarball for `docker load`, the CLI bundle, and `SHA256SUMS`. The
release workflow also targets `ghcr.io/maheshbrodev/teledrive` once Actions is available.

The source repository is private; the public mirror carries only built artifacts and checksums.

## Features

| | |
|---|---|
| **Telegram login** | Official Telegram Login Widget, verified with HMAC-SHA256 against the bot token (replay-protected with `auth_date`). |
| **Unlimited storage** | Every upload is split into 8 MB parts and stored as a Telegram document in your private storage chat. Nothing is kept on the server. |
| **Streamed downloads** | Files are reassembled on the fly with `Range` support, so video/audio seek and large downloads stream. |
| **Full file manager** | Folders, breadcrumbs, rename, move, star, trash, restore, delete forever, global search, grid + list views. |
| **Preview** | Images, video, audio and PDFs preview inline. |
| **Dashboard** | Storage usage, per-type breakdown, Telegram connection status, drag-and-drop uploads with live progress. |
| **Demo mode** | Works — and stores files locally — before you even create a bot. |
| **Multiple sessions** | Every device gets its own session. Settings lists them with device, IP and last activity, and you can sign one out — or all others — without touching the rest. |
| **Streamable video** | Proper RFC 7233 ranges: `206` with `Content-Range`, `416` when unsatisfiable, and `HEAD` for metadata. Seeking works in browsers and `ffmpeg`. |
| **Direct links** | Share a file with an expiring, revocable, unguessable token (`/s/<token>`) — no sign-in needed to stream or download. |
| **Downloads & save a copy** | Attachment downloads, plus "Save a copy" which re-encodes the filename server-side. |
| **Import from a link** | Paste a `t.me/...` post link and the file is **copied in place** with `copyMessage` — no re-upload, so a 1.5 GB import is instant. Duplicate links are detected. |
| **Audit log** | Every import, upload, download, share, rename, trash and sign-in is recorded with target, IP and time, and filterable at `/drive/activity`. |
| **One-click link copying** | "Copy both links" puts the Telegram post link and the TeleDrive share link on the clipboard together. |
| **Full player** | Bookmarkable `/drive/watch/<id>` queue player: keyboard control, resume position, speed, volume, fullscreen, seek bar, next/previous, loop. |
| **Two palettes** | Light "paper" and a hand-tuned "ink" dark theme, toggled in the UI and remembered. Set before first paint, so no flash. |

## Quick start

```bash
npm install
cp .env.example .env      # optional: fill in your bot credentials
npm run dev               # http://localhost:5173
```

Without a bot token the app runs in **demo storage mode**: you can sign in with the *Try the demo account* button and everything (upload, preview, trash, search) works against local disk. This is the fastest way to click through the UI.

### Docker (recommended)

```bash
cp .env.example .env      # fill in the Telegram values you need
docker compose up -d --build
```

The app is then on <http://localhost:3000>. State lives in the `teledrive-data`
volume at `/data` (SQLite database + blob cache); the container runs as the
unprivileged `node` user and has a healthcheck on `/api/health`.

Plain Docker, without Compose:

```bash
docker build -t teledrive .
docker run -d --name teledrive \
  -p 3000:3000 \
  -v teledrive-data:/data \
  --env-file .env \
  --restart unless-stopped \
  teledrive
docker logs -f teledrive
```

**Image layout.** Three stages: a `deps` stage with `python3/make/g++` (needed
only if `better-sqlite3` has no prebuilt binary for the platform), a `build`
stage that runs `npm run build` and prunes dev dependencies, and a slim runtime
stage that copies only `build/`, `node_modules/`, `package.json`, `server.js`
and `healthcheck.js`. The toolchain never reaches the runtime image.

**Why Debian slim, not Alpine.** `better-sqlite3` is a native module. Alpine's
musl libc has no prebuilt binaries, so the image would have to compile it on
every build and carry the compiler into the runtime layer to stay upgradeable.
Bookworm ships glibc and gets the prebuild.

**Runtime behaviour.**

| Setting | Default | Notes |
|---|---|---|
| `PORT` | `3000` | Port the server binds inside the container. |
| `HOST` | `0.0.0.0` | Must be `0.0.0.0` in a container, not `127.0.0.1`. |
| `DATA_DIR` | `/data` | Mount a volume here or all state is lost on `docker rm`. |
| `ORIGIN` | – | Set to your public URL when behind a TLS proxy. |

`server.js` handles `SIGTERM`/`SIGINT` by draining open connections (up to 20s)
before exiting, so `docker stop` doesn't truncate an in-flight upload.

**Behind a reverse proxy.** Terminate TLS at the proxy and pass `ORIGIN=https://drive.example.com`, then remember to run `/setdomain` in BotFather for the same host — the Telegram login widget refuses a mismatch.

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 0;      # uploads are chunked, but don't cap them
    proxy_request_buffering off; # stream chunks straight through
    proxy_read_timeout 300s;
}
```

### Without Docker

```bash
npm run build
node server.js            # PORT / HOST and .env are respected
```

## Connecting Telegram

1. **Create the bot** — message [@BotFather](https://t.me/BotFather), send `/newbot`, keep the token.
   ```env
   TELEGRAM_BOT_TOKEN=123456789:AA...
   TELEGRAM_BOT_USERNAME=your_bot_name
   ```
2. **Enable the login widget** — in BotFather run `/setdomain`, pick your bot, and set the exact domain you serve the app from (e.g. `drive.example.com`). Telegram's widget only appears for a matching domain, and it requires HTTPS.
3. **Choose the storage chat** — send your bot any message (or create a private channel and add the bot as admin), then read the chat id:
   ```bash
   curl https://api.telegram.org/bot<TOKEN>/getUpdates | grep -o '"chat":{"id":[-0-9]*'
   ```
   ```env
   TELEGRAM_STORAGE_CHAT_ID=-1001234567890
   ```
   Leaving it empty stores files in each user's own chat with the bot instead.
4. **Set a session secret** — `SESSION_SECRET=$(openssl rand -hex 32)`.
5. Restart. The login page now renders the real Telegram widget and the status banner in **Settings** confirms the connection.

> **Size limits.** The public Bot API accepts uploads up to 50 MB and allows downloads up to 20 MB. TeleDrive splits uploads into 8 MB parts (`TELEGRAM_CHUNK_SIZE`) so a part finishes inside an edge proxy's 60s timeout and uploads work out of the box, but to store and retrieve *large* files you should run [Telegram's local Bot API server](https://github.com/tdlib/telegram-bot-api) and point `TELEGRAM_API_BASE` at it — that raises the limits to 2 GB per chunk with no download cap.

## Large files, resume and the cache

Uploads are chunked and resumable across every upload surface:

- **Browser:** the drive keeps a pending summary; after a reload or a dropped connection it shows the pending upload, asks for the same file again, verifies its size and fingerprint, and sends only the missing parts. `GET /api/upload/status?fileId=...` reports received parts and `GET /api/upload/pending` lists pending uploads.
- **API and CLI:** `POST /api/v1/uploads` accepts `{ name, size, mime, parentId, fingerprint }`, lists pending uploads at `GET /api/v1/uploads`, reports progress at `GET /api/v1/uploads/:id`, and aborts at `DELETE /api/v1/uploads/:id`. Part PUTs are idempotent. The CLI fingerprints the first 1 MiB, finds a matching pending upload, resumes only missing parts, and retries transient part failures automatically.
- **WebDAV / rclone:** `PUT` streams into a temp file instead of buffering the whole body in memory. Partial uploads use `Content-Range: bytes start-end/total`; an incomplete range answers `308` with `Range`, `X-TeleDrive-Received`, `X-TeleDrive-Total` and `X-TeleDrive-Upload-Id`, and `HEAD` reports the same progress. Sending the next range resumes the upload, and the finished file replaces the target path atomically.
- **Remote URL:** the import dialog and `POST /api/import` / `POST /api/v1/imports` accept `{ url, parentId?, name? }` and queue a background fetch into Telegram-backed storage. Job status is available at `GET /api/import/:id` (browser) or `GET /api/v1/imports/:id` (token), with `receivedParts` / `totalParts` progress. Only public http(s) URLs are allowed; localhost, private, link-local and reserved addresses are rejected.

Downloads stream from Telegram. A part with no storage reference answers `502` before the body, and a full download uses chunked framing so a mid-stream failure cannot look like a complete short file. Ranges still answer `206` with a `content-range`; `HEAD` still gives the metadata.

Downloaded parts are cached in `DATA_DIR/cache`, apart from permanent local uploads in `DATA_DIR/blobs`. `CACHE_MAX_BYTES` and `CACHE_TTL_MS` bound it, and a part being read is never evicted. An abandoned pending upload is swept after `PENDING_TTL_MS`, seven days by default.

Purging a file waits for Telegram's `deleteMessages`. If Telegram refuses, the row stays and the API answers `502` so the delete can be retried; moving a file to trash does not touch Telegram.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | – | Bot token from BotFather. Enables real storage + login. |
| `TELEGRAM_BOT_USERNAME` | – | Bot username (no `@`) for the login widget. |
| `TELEGRAM_STORAGE_CHAT_ID` | user's chat | Chat/channel where documents are stored. |
| `TELEGRAM_API_BASE` | `https://api.telegram.org` | Point at a self-hosted Bot API server. |
| `SESSION_SECRET` | dev value | Cookie signing secret — change in production. |
| `SITE_NAME` | `TeleDrive` | Branding shown across the UI. |
| `DATA_DIR` | `data` | SQLite database, local blobs and the download cache. |
| `ALLOW_DEMO_LOGIN` | `true` | Show the demo sign-in button. Set to `false` when going live. |
| `MAX_FILE_SIZE` | 4 GiB | Largest accepted upload. |
| `TELEGRAM_CHUNK_SIZE` | 8 MB | Part size for Telegram documents; keep one part inside your proxy's read timeout. |
| `CACHE_MAX_BYTES` | 2 GiB | Cap for downloaded Telegram parts in `DATA_DIR/cache`; the oldest parts are evicted first. |
| `CACHE_TTL_MS` | 604800000 | Age after which a cached part is evicted. |
| `PENDING_TTL_MS` | 604800000 | Age after which an abandoned pending upload is swept. |

## Design system

Built against the `frontend-design` brief: a distinctive point of view rather than a
default template. The full plan, including the self-critique pass, is in
[`docs/design.md`](docs/design.md).

**The idea.** Files in TeleDrive are not in a folder tree — they are documents
threaded through a Telegram chat, and a large file is several of them stitched back
together. So the one memorable device is a **seam**: a single dashed thread running
down the file list, with each file's glyph on it. It encodes the product instead of
decorating the page, and everything around it is deliberately quiet.

**Colour.** Cool mist canvas, petrol ink, one teal accent.

| Token | Light | Dark | Role |
|---|---|---|---|
| `--mist` | `#e9eeea` | `#101b1d` | page canvas |
| `--shell` | `#fcfdfc` | `#16262a` | panels, rows |
| `--ink` | `#13211f` | `#e8efec` | primary text |
| `--slate` | `#5c6e69` | `#9bb0ab` | secondary text |
| `--thread` | `#0f7c7b` | `#5ad1c8` | actions, active, the seam |
| `--wine` | `#a63d53` | `#e08a9b` | destructive only |

**Type.** Bricolage Grotesque for display (its slightly irregular terminals keep it
from reading as a default grotesque), Instrument Sans for UI at 11–15px. Both are
variable fonts loaded from Google Fonts. No monospace, no all-caps labels.

**Deliberately absent**, because they are the tells of a generated page: tracked
ALL-CAPS eyebrows, `01 / 02 / 03` markers outside genuinely sequential content,
`A · B · C` meta strings, arrows appended to buttons, identical rounded cards for
every block, and a serif italic on one word of a headline. The previous revision of
this UI had four of those; the critique in `docs/design.md` records what was cut.

Motion is one orchestrated moment — the seam draws down once — and disabled under
`prefers-reduced-motion`.

## How it works

```
src/
├─ lib/
│  ├─ server/
│  │  ├─ config.js      env loading + paths
│  │  ├─ db.js          SQLite schema (users, sessions, files, parts)
│  │  ├─ auth.js        sessions, user upsert
│  │  ├─ telegram.js    HMAC login verification, sendDocument, getFile
│  │  ├─ files.js       folder tree, rename/move/star/trash/search/usage
│  │  ├─ upload.js      chunk intake + finalize
│  │  └─ download.js    multipart reassembly with Range support
│  ├─ components/       Sidebar, Topbar, FileGrid, PreviewModal, …
│  ├─ uploader.svelte.js   chunked XHR uploader with live progress
│  └─ drive.svelte.js      shared drive state + API helper
└─ routes/
   ├─ +page.svelte           marketing landing page
   ├─ login/                 Telegram widget + demo login
   ├─ drive/                 file manager (my drive, starred, recent, trash, search, settings)
   └─ api/                   auth, files, upload, trash, status
```

A file is one row in `files` plus one row per chunk in `parts` (Telegram chat id, message id, file id). On download the parts are fetched from Telegram (and cached on disk) and piped to the client in order.

## Importing from Telegram

Paste a link to any post that contains a file:

```
https://t.me/channel/123        public channel post
https://t.me/channel/45/678     post inside a forum topic (trailing id wins)
https://t.me/c/1234567890/42    private chat post → -1001234567890
```

The server calls `copyMessage` to move the message into your storage chat. **The bytes
never pass through the server**, so the import is instant at any size and there is no
50 MB ceiling on it. One `parts` row is then written pointing at the copied document,
which means an imported file downloads through exactly the same path as an upload.

The same import is available as a background job through the token API:
`POST /api/v1/imports` with `{ "link": "https://t.me/...", "chatId": "-100..." }` returns
`202` with a job; poll `GET /api/v1/imports/:id` for `status`, `fileId` and `duplicate`,
or list jobs at `GET /api/v1/imports`. To fetch a file from a public HTTP(S) URL instead,
send `{ "url": "https://example.com/file.zip", "parentId": null, "name": null }` to either
`POST /api/v1/imports` (token) or `POST /api/import` (browser session). The server streams
the download to disk, stores it in chunks up to `MAX_FILE_SIZE`, and records progress on
the job. Private and local network destinations are blocked.

**Requirements and limits.** The bot must be able to read the source chat — a member of
the group, or an admin of the channel. Telegram will not let a bot copy from a private
chat it is not in. `getUpdates` also discovers chats the bot has seen, which populate
the destination picker; if a webhook is set, that list stays empty and the configured
storage chat is used.

## Activity log

`audit_log` is append-only and per-user: action, target id, target name, a free-text
detail (the source URL for an import, the path for a share), the client IP and a
timestamp. `GET /api/activity?action=import&limit=50` returns entries plus a total, and
`/drive/activity` renders them as a timeline with filters. Nothing is pruned
automatically; `prune(userId, days)` is available if you want a retention policy.

## The player

`/drive/watch/<fileId>` is a real page, so every position in a queue is bookmarkable and
shareable as a URL. The queue is the other playable files in the same folder. Controls:

| Key | Action |
|---|---|
| `space` / `k` | play or pause |
| `←` `→` | seek 5s (`shift` = 30s) |
| `↑` `↓` | volume |
| `1`–`9` | jump to that tenth of the file |
| `n` / `p` | next / previous in the queue |
| `f` | fullscreen |
| `m` | mute |

Playback position is saved per file every few seconds, so reopening a video resumes
where you stopped — that state lives in `localStorage`, not on the server.

## Sessions, sharing and streaming

**Sessions.** A row per device in `sessions` (user agent, IP, last seen). `GET /api/sessions` lists them, `DELETE /api/sessions` with `{ id }` revokes one or `{ all: true }` keeps only the caller. Revocation is scoped by `user_id`, so an id belonging to someone else is inert.

**Share links.** `POST /api/files/:id/shares` with `{ days }` (0 = never) returns a token; `/s/<token>` is the public page and `/s/<token>/file` the raw bytes. Tokens are 24 random bytes (base64url). This is a capability URL: anyone with it can read the file, so treat it like a password and revoke when done. Links stop working when revoked, expired, or when the file is trashed.

**Streaming.** `streamFile()` parses `Range` via `parseRange()` in `naming.js` and answers `206`/`416`/`200` per RFC 7233, with `HEAD` handled without touching storage. Telegram chunks are cached to disk on first read, so a second seek costs nothing.

**A note on the Bot API ceiling.** Public `api.telegram.org` refuses `getFile` above 20 MB, so files past that are assembled chunk by chunk through this server. Point `TELEGRAM_API_BASE` at a self-hosted Bot API server and the ceiling goes away (and a single-chunk file can be redirected straight to Telegram's CDN, which `download.js` already supports via `directTelegramUrl`).

> **Demo accounts are per-visitor.** Each demo sign-in creates a unique throwaway account, so two people clicking "Try the demo" never see each other's files. Set `ALLOW_DEMO_LOGIN=false` in production.

## Testing

```bash
npm test        # unit tests (node:test) — auth signing, file tree, search, paths
npm run smoke   # end-to-end against a running server: npm run dev, then npm run smoke
```

`tests/security.test.mjs` covers the Telegram HMAC verifier (valid, tampered, wrong secret, replay, missing hash), blob-path containment and the `Content-Disposition` filename parser. `tests/files.test.mjs` covers folder de-duplication, move-cycle rejection, trash cascade/restore, usage accounting and LIKE escaping in search. Both defects found this way — `createFolder` ignoring de-duplication, and `%`/`_` acting as SQL wildcards in search — have named regression tests that were verified to fail before the fix.

## Notes

- Sessions are httpOnly cookies, 30 days, stored in SQLite — rotate them by deleting rows from `sessions`.
- Files in trash keep their Telegram messages; *delete forever* removes them from Telegram as well.
- `data/` is git-ignored; back it up if you rely on the local blob cache.

### Accounts and sharing

In Settings, choose **Add another account** to sign in to another Telegram account on the same browser. Switch accounts there; each account keeps its own separate drive. Saved sign-ins are browser-local sessions and can expire or be revoked. Account linking into a single drive is not supported.

Use **Share link** on a file or folder to create an expiring or non-expiring link. Choose **Anyone with link** for public access, or **Approval required** to require recipients to sign in and request access. Open the item's Share dialog to approve, deny, or remove each recipient's access; recipients can revisit the link to check its status. Revoking a link removes access for everyone using that link. Folder links include live descendants; they do not grant access outside that folder. There are currently no email or push notifications for requests.
