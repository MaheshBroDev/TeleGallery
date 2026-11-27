# Your own Telegram account

The account path is the product's front door: a person signs in with their own Telegram account, asks
for their chats with a button, and browses what is inside them as a media gallery.

## What a person sees

1. `/connect` — phone number with country code, then the code Telegram sends, then the two-step
   password if the account uses one.
2. `/chats` — a **Fetch chats** button with visible progress, then the chat list. A chat the account
   can no longer reach is listed as unavailable and cannot be opened.
3. `/chats/<id>` — a paginated gallery, newest first (or oldest), filtered by Photos, Videos, Audio,
   Files or Archives. The filter, order and page live in the URL, so any view can be bookmarked.
4. `/saved` — every file marked with the star, across chats.

Unavailable media is shown greyed with an *Unavailable* badge and refuses to download (409).

## Two providers, one contract

`src/lib/server/tg/provider.js` defines the functions every provider implements. The routes and every
screen are written once against it.

| Provider | When it is used | What it does |
| --- | --- | --- |
| `gramjs` | `MT_API_ID` **and** `MT_API_HASH` are set | Real MTProto user session through `teleproto`: `sendCode`, `signIn`, `signInWithPassword`, `getDialogs`, `getMessages`, `downloadMedia` |
| `simulated` | default when those two are missing | Nine deterministic sample chats with real pagination, so every screen and every test can run without credentials |

`TG_PROVIDER=simulated|gramjs` forces one.

## Enabling real accounts

1. Create an application at <https://my.telegram.org> → API development tools, and keep its
   `api_id` and `api_hash`.
2. Set both in the server environment:

   ```dotenv
   MT_API_ID=123456
   MT_API_HASH=0123456789abcdef0123456789abcdef
   SESSION_SECRET=<a long random string>
   ```

   `SESSION_SECRET` matters: each account's session string is stored sealed with it
   (AES-256-GCM). Changing the secret makes existing sign-ins unusable and everyone connects again.
3. Restart. `/connect` now talks to Telegram directly; the sign-in code arrives in the person's
   Telegram app.

Optional: `MTPROXY_LIST=host:port:secret,host:port:secret` is parsed already and reserved for routing
per-session traffic through MTProxy when an uplink blocks Telegram.

## What is verified, and what is not

Verified against the simulated provider, in a real browser and over HTTP: sign-in with a wrong code
refused in plain words, chat fetch with progress, the unavailable chat disabled, pagination without
overlap, every type filter, favorites that survive a reload, the unavailable download refused with
409, bookmarkable filter/order state, desktop and mobile layouts, and zero contrast failures.

Not verified here: the `gramjs` path end to end. It needs the `api_id`/`api_hash` pair and a phone
that can receive a Telegram code, neither of which this environment has. The adapter is written
against the maintained `teleproto` fork's documented API; the first real sign-in is the step that
proves it.

Two known limits of the real path:

- **Thumbnails** come from Telegram only for the simulated provider (generated tiles). For a real
  account the gallery shows a type glyph until a thumbnail download is wired in.
- **Oldest first** is exact on the simulated provider. On the real provider it reverses each fetched
  page; walking a real chat from its oldest message needs `minId` paging that has not been exercised.
