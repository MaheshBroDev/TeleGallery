# Code review — `100x/resumable-transfers` (fce839f, f18e96e; base 9701ab5)

Reviewed by: omo-native-code-reviewer (st_01a22db9), 2026-11-30.
Scope: `git diff 9701ab5..HEAD` (26 files). Reviewer verified the diff, all server/client
modules touched by it, and ran the gates itself:

- `npm test` → **130/130 pass** (includes the 12 new tests).
- `npm run build` → exit 0; 3 a11y warnings, all in files **not** changed by this branch
  (PromptModal.svelte, tg/MediaViewer.svelte) — pre-existing.
- SvelteKit 3 `goto` options (`replace`, `reset`, `refreshAll`) verified against the
  installed kit's type definitions — the Topbar/drive/watch navigation changes are valid.
- Auth plumbing verified: every new route (`/api/upload/status|pending|abort`) and the
  chunk/finish/init routes go through `requireUser` and scope every query with
  `user_id = ?` (files.js `pendingUpload`, upload.js receiveChunk/finalize). Session cookie
  is `httpOnly` + `SameSite=Lax` (auth.js / login routes), so cross-site POSTs do not carry
  it. **No cross-user read/resume/purge path found.**

## Skill-perspective check (required by the review contract)

Both skills were loaded and applied (read from
`/home/devportal/.omo/binary-runtime/5.1.84/plugin/skills/`):
`remove-ai-slops/SKILL.md` (incl. its category 9 test classes) and
`programming/SKILL.md` (incl. `references/testing/junk-classes.md`).

- **Junk-test pass over `tests/transfer-resume.test.mjs` and `tests/download-integrity.test.mjs`:**
  no violations. All 12 tests assert observable behavior at real module boundaries
  (`receiveChunk`, `finalizeUpload`, `streamFile`, `purgeFile` with an injected
  `remove`), each would go red if its owner regressed. None are deletion-only,
  tautological, prose pins, source greps, or implementation mirrors. The purge test's
  injected `remove: async () => false` keeps the mock at the seam without echoing. No
  test-only production seams were added.
- **Programming perspective over production code:** no untyped escape hatches, no
  needless abstraction (cache.js is a real seam with one decision: eviction policy). The
  diff does not violate either skill perspective beyond the findings below; the many
  bare `catch {}` blocks are boundary-appropriate (localStorage absence/quota, unlink
  races) and each names the race in a comment.

## Findings

No CRITICAL (blocker) findings.

### HIGH (major)

**[major] src/lib/server/download.js:140-160 + src/lib/server/telegram.js (cacheChunk) — two concurrent downloads of the same uncached Telegram part corrupt the download cache.**
`resolvePartPath` has no mutual exclusion: when two requests miss the cache for the same
`fileId/idx` (e.g. a video player firing overlapping range requests inside one part), both
call `cacheChunk(part, dest)` and both open `fs.createWriteStream` on the same path; the
two streams interleave and the final file is a mixture of two downloads. The corrupt file
is exactly `part.size` bytes, so the later `statSync(dest).size === part.size` check passes
and the corruption is served to every subsequent reader. This defeats "a download must
never end as a valid short file" at the byte level (framing is fine, bytes are wrong).
Smallest fix: have `cacheChunk` write to a unique temp name inside CACHE_DIR and
`fs.renameSync` it over the final path (atomic on POSIX), or gate per path with an
in-process lock Map.

**[major] src/lib/uploader.svelte.js:121-125 (resumeWithFile) + src/lib/server/files.js addPart — a resumed upload can silently mix bytes from a different file of the same size.**
The client accepts a resume file when `file.size === entry.size` and (`lastModified` matches
**or is absent**). After a browser-profile reset or a `restore()` that found no remembered
entry, `lastModified` is null and only size is checked. The server stores no content
fingerprint: `addPart` overwrites per-index rows, `receiveChunk` only validates the
per-index expected size, and `finalizeUpload` only checks totals — so a different file of
the same size replaces existing parts and finish publishes it. Wrong bytes land in the
user's file with no error. Smallest fix: refuse resume when `entry.lastModified` is absent
(prompt a fresh upload instead); the thorough fix is a content fingerprint (e.g. SHA-256
of the first chunk) recorded at init and verified on resume.

### MEDIUM

**[minor] src/lib/server/files.js:288-297 (purgeFile) — local blob bytes are destroyed before Telegram deletion is confirmed.**
The per-id loop `fs.unlinkSync(part.blob_path)`s *before* awaiting `remove(...)`. When
Telegram refuses, `purgeFile` correctly returns `purged:false` and retains the rows
("retry the delete"), but the retained row's blob parts are already gone: a mixed-storage
file left in trash downloads 502 on those parts and is unrecoverable even though deletion
did not happen. Retention should mean "nothing is lost until deletion succeeds." Smallest
fix: collect blob paths, unlink them only after all `remove` calls succeeded (just before
the row-delete transaction).

**[minor] src/lib/uploader.svelte.js (fresh-upload item has no `fileId` until the done patch) + src/lib/components/UploadPanel.svelte visiblePending() — duplicate entry shown for the whole first upload.**
A fresh-upload item gets `fileId` only in the success patch (`patch({ status:'done', …, fileId: target })`), so `visiblePending()` does not filter out its own pending entry while the upload runs: the panel shows the live progress row **and** a "Resume/Discard" row for the same file. Clicking Resume mid-upload starts a second concurrent uploader for the same fileId (wasteful double-upload of every missing part). Smallest fix: `patch({ fileId: target })` immediately after init.

**[minor] Abandoned pending uploads have no expiry — upload parts can still fill the disk.**
The download cache got a cap + TTL (good), but a pending upload whose user never returns
keeps its row and its local blob parts in `BLOB_DIR/<fileId>/` forever; abort is
manual-only and there is no sweep anywhere. Resumability makes abandonment an intended
path, not an exception. Smallest fix: sweep pending uploads older than a TTL (delete parts
+ rows), mirroring `sweepCache`'s throttle.

**[minor] Test gaps that would let the resume/auth defects through.**
(a) No cross-user isolation test for `/api/upload/status|pending|abort` or
`receiveChunk`/`finalizeUpload` — only same-user paths are exercised, so the one-line
`user_id = ?` scoping in `pendingUpload` is unguarded. (b) No test for the per-part
expected-size rejection (`Part N is X bytes; expected Y`) — the exact defense the brief
asks about for wrong-file/wrong-byte resume. (c) No adversarial test for `hasSource`'s
`assertPathInside` boundary. Per the remove-ai-slops Phase 2 rule, boundary guards without
adversarial regressions are unproven; each is a narrow, cheap test against the existing
module seams.

### LOW

**[minor] src/lib/server/upload.js:120-128 — `finalizeUpload` does not require `storage === 'pending'`.**
`receiveChunk` 409s a finished upload, but finish does not: re-finishing a completed or
even trashed file re-writes size/storage and returns ok. Harmless today, but the
exactly-once contract lives in only one of the two routes. Smallest fix: the same
`storage !== 'pending'` guard as receiveChunk.

**[minor] src/lib/server/download.js:118-124 — `hold()` is taken after `resolvePartPath` returns.**
Between `cacheChunk` completing and the caller holding the path, a sweep in another
request can unlink the just-written part (over-cap condition) → ENOENT mid-stream. The
client sees an aborted transfer (never a valid short file), so this is availability, not
integrity. Smallest fix: hold the dest inside `resolvePartPath` before `cacheChunk`,
release in the caller's `finally`.

**[minor] src/lib/server/telegram.js deleteMessages + files.js emptyTrash — config-change and latency edges.**
`deleteMessages` returns `false` when the bot token is later removed, so Telegram-backed
trash can never be emptied after a config change (purgeFile reports failure forever, by
design but worth a distinct message). `emptyTrash` awaits each purge serially — a large
trash makes `DELETE /api/trash` run for minutes. Smallest fixes: distinguish
"Telegram is not connected" from a refused deletion; bound concurrency when emptying.

**[minor] src/lib/uploader.svelte.js pause/resume races — cosmetic, tiny windows.**
`pause(id)` overwrites status unconditionally (a click landing as the item completes turns
done → paused → stuck 'uploading' after Resume); pausing during the final chunk does not
gate the finish call; the retry loop in `#sendChunkWithRetry` is not gate-checked. Smallest
fix: guard `pause`/`resume` against the item's current status.

**Verified clean (no action):** download 206/416/HEAD semantics (byte-exact per tests);
the missing-source 502 fires before any body byte; full-body GET intentionally leaves
content-length to chunked framing so truncation is always detectable (HEAD still reports
the total); CACHE_DIR is fully separate from BLOB_DIR so eviction can never delete the
only copy of a local upload; held parts are skipped by the sweep (tested); upload
index/finish validation is correct (exactly one part per index, per-index expected size,
total equality); auth/ownership/CSRF as summarized above; no XSS (Svelte text
interpolation only); mobile touch-target changes are additive CSS.

## Verdict

- **codeQualityStatus: BLOCK**
- **recommendation: REQUEST_CHANGES**
- **reportPath: /home/devportal/Projects/docker/TeleDrive/.omo/evidence/100x-resumable-transfers-code-review.md**
- **blockers:**
  1. Cache corruption race in `resolvePartPath`/`cacheChunk` (HIGH #1) — corrupt bytes can be served as a valid download.
  2. Same-size wrong-file resume accepted end-to-end (HIGH #2) — silent byte mixing into a published file.

The branch's core mechanics (auth scoping, finish validation, 206/416/HEAD + 502-before-body,
cache/BLOB separation, held-part eviction, purge failure reporting) are genuinely sound and
well tested; the two blockers are narrow, localized fixes.
