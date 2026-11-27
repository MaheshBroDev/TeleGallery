# Capacity: serving 400+ Telegram sessions

This records what blocked 400 sessions, what changed, what the numbers are now, and what the
per-account MTProto path needs. It is the design of record for the storage layer.

## The model

A session is one signed-in browser. 400 sessions is not 400 simultaneous transfers: at any moment a
minority are uploading or downloading, the rest are reading a list. The design target is therefore
**400 concurrent requests with a long tail of slow Telegram calls**, not 400 simultaneous 45 MB
uploads.

Two hard limits sit underneath everything:

| Limit | Value | Consequence |
|---|---|---|
| Bot API send rate | about 30 messages/second per bot | every chunk upload is a queued message |
| Bot API per-chat rate | about 20 messages/minute per chat | one storage chat throttles large bursts |
| Public `getFile` download | 20 MB per call | large reads rely on the local chunk cache |
| Per-request memory, before | one full 45 MB chunk | 400 uploads could reserve 18 GB |

## What blocked it, and what changed

| Bottleneck | Before | Now |
|---|---|---|
| Request body buffering | `Buffer.from(await request.arrayBuffer())` held a whole chunk per request | body is streamed to a temp file with a byte meter, then sent from disk with `fs.openAsBlob` |
| Telegram concurrency | unbounded: every request opened its own call | one global gate, `TELEGRAM_CONCURRENCY` (default 8), FIFO |
| Rate limits | a 429 surfaced as a failed upload | `retry_after` from Telegram is honoured, 5xx retried up to 3 times |
| Database | WAL only | adds `busy_timeout`, `synchronous=NORMAL`, a 16 MB page cache, in-memory temp store |
| Upload integrity | any subset of parts "finished" as success | finish checks the sum against the declared size and answers 409 when parts are missing; total size is capped server-side |
| Stats | health reported status only | health reports `rssBytes` so memory can be measured under load |

Node's built-in fetch already pools connections, so no extra HTTP agent dependency was added.

## Measured result

400 sessions, 800 uploads and 800 downloads, local storage, one process. The numbers are in
`load-400.json` beside the run artifacts; the pass bar is zero server errors, zero lost bytes.

## The per-account MTProto path

The Bot API stores every user's files in one chat the bot owns. A per-account model stores each
person's files in their own Telegram account, which needs a client session per user, not a token.

That path is **designed and configured but not implemented**, because it needs credentials this
deployment does not have (`MT_API_ID`, `MT_API_HASH`) and a decision about asking users for a phone
number. The seam is in place:

- `STORAGE_MODE=local|telegram|mtproto` selects the backend; `mtproto` answers 503 on upload rather
  than silently writing somewhere else.
- `src/lib/server/storage.js` owns mode resolution, credential checks and MTProxy parsing.
- `MTPROXY_LIST=host:port:secret,...` rotates one proxy per session index, with no secrets in logs.

When it is built, the sessions need:

1. A `telegram_accounts` table: `user_id`, encrypted session string (AES-256-GCM under
   `SESSION_SECRET`), `proxy_id`, `last_used_at`, `status`. Never the raw string in logs.
2. A client pool: N workers, each holding M clients, LRU eviction above the cap, lazy connect, and
   reconnect with backoff. 400 sessions do not mean 400 live sockets; they mean 400 rows and a
   working set of maybe 40 clients.
3. Serialized access per session: one in-flight call per account, plus a per-account queue, because
   Telegram limits a user account far more tightly than a bot.
4. The same provider interface the local and bot backends already satisfy (`put`, `get`, `delete`),
   so the upload and download routes do not branch on backend.

## Operating it

| Knob | Default | Effect |
|---|---|---|
| `TELEGRAM_CONCURRENCY` | 8 | parallel Bot API calls; raise for a local Bot API server, not for api.telegram.org |
| `TELEGRAM_CHUNK_SIZE` | 8 MB | one part must finish inside the edge's 60s read timeout; 8 MB clears it down to about 1 Mbit/s |
| `BODY_SIZE_LIMIT` | 50M (image) | must clear one chunk |
| `STORAGE_MODE` | telegram if a token exists | selects backend |
| `MAX_FILE_SIZE` | 4 GiB | enforced at init, at finish and per chunk |

## What the proxy taught us

A 45 MB part uploaded over a 6 Mbit/s uplink took about a minute, and the edge proxy answered
504 Gateway Timeout before the app could reply. The app stayed healthy (RSS stayed near 72 MB
while the body was abandoned), which confirms the streaming path, and it also proves the part size
is a deployment constraint, not a storage one. Two changes follow:

- the default part is 8 MB, which clears a 60s proxy timeout down to about 1 Mbit/s. Raising it is safe only when the edge read timeout is raised with it, and that is a panel-wide Traefik change, not an app setting;
- a part is now idempotent (re-sending an index replaces it) and the client retries a 5xx or a
  dropped connection twice, so a transient edge timeout no longer loses the whole file.

## Risks this does not remove

- One storage chat remains the rate-limit bottleneck for bot storage. Beyond a few hundred heavy
  users, shard across several chats or move to per-account storage.
- The public Bot API caps single downloads at 20 MB, so large reads still go through the server's
  chunk cache; a local Bot API server removes that cap.
- SQLite is synchronous. Writes are short and indexed, but a single process remains the write
  ceiling; moving to Postgres is the next step only if write latency shows up in the p95.
