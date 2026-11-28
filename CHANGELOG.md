# Changelog

## 1.1.0 — 2026-11-28

### Added

- **Media viewer.** Tiles now open: photos, video and audio play in an overlay, documents offer a
  download, and unavailable files explain themselves. Escape closes.
- **Thumbnails.** Telegram preview sizes are cached on disk for thirty days and served with a month
  of `cache-control`, so a gallery loads from disk after the first look.
- **Range streaming.** Media answers `206` with a `content-range` and streams from Telegram chunk by
  chunk instead of buffering whole files. Video seeks; downloads no longer exhaust memory.
- **Drive API v1** behind per-device bearer tokens (stored hashed, revocable, last used recorded):
  listing, search, folder creation, multipart and chunked upload, ranged download, rename, star,
  move, trash and purge.
- **CLI** (`teledrive`): zero dependencies, `login`, `whoami`, `ls`, `mkdir`, `put`, `get`, `rm` and
  an rsync-style `sync` with `--delete` and `--dry-run`.
- **Installer and Helper page.** A single `curl | bash` command installs the CLI and writes a `0600`
  config with the API key; the Helper page creates the key and prints the command.
- **WebDAV** at `/dav`, so rclone, Cyberduck, Finder and Explorer can mount the drive. Verified with
  `rclone copy` and `rclone check` reporting no differences.
- **Visitor funnel** counted without cookies or third-party scripts: landing views, sign-in starts
  and completions, shown in the admin overview with a fourteen day strip.
- **Admin moderation**: bans that revoke sessions, an audit log, and content review gated by a
  written reason.

### Changed

- Telegram connections are pooled per session with idle eviction, and resolved peers are cached, so
  a second request on a chat no longer pays a connection and a dialog scan.
- Upload part size default lowered to 2 MiB to stay inside the proxy's read window.
- Body size limit raised to 64 MB so multipart uploads work at all.

### Fixed

- Purging a file now deletes its documents in Telegram instead of orphaning them.
- Small text moved off a token that measured 2.6:1 contrast; display accent keeps a text grade.
- `mediaOf` reported no thumbnail for every item; previews are now read from Telegram.

### Known gaps

- No S3 or WebDAV *storage backend*: files still live on the server's disk or in Telegram. Using S3
  as a destination is a separate change to the upload path and needs its own verification round.
- The CLI needs Node 18 or newer on the client machine.
