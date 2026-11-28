# PRODUCT.md

Product truth for TeleDrive. Written from the repository and the running product, not from an
interview; any line that does not match the code is a defect in this document.

## What it is

A private file drive whose storage is a person's own Telegram account. Files are uploaded from the
browser, stored inside Telegram, and streamed back on demand. The code is closed source.

Two surfaces exist for two different visitors:

- A public entry page for someone deciding whether to trust the drive with their files. It is the
  only indexable surface, and it explains the arrangement in plain words, including what the
  operator can and cannot see.
- The drive itself, for one operator and the people they invite. Not indexed, no sign-up beyond
  Telegram, no marketing inside it.

## Who uses it

The operator and the people they invite. A visitor already uses Telegram daily and expects a quiet,
dependable place for files, not a product tour. The operator also moderates: content can be
reported, accounts can be suspended, and every moderation look is logged with a written reason.

## The job

Put a file somewhere permanent in seconds, find it again, and send a link to someone when needed.
The app is used many times a week, often from a phone, sometimes from a laptop.

## What must be true

- Sign-in is Telegram. There is no password to create or recover.
- Files belong to one account. Nobody else can open them unless the owner creates a share link, or
  the operator opens a review with a written reason that is recorded in the audit log.
- Share links are capability URLs: the holder can read the file until the link expires or is
  revoked.
- The interface never asks the user to understand storage, transport, tokens, or where the bytes
  physically sit.
- Claims about privacy are bounded by what the code does. The product is not end-to-end encrypted
  and is not anonymous, and both facts are stated where a visitor will read them.

## Voice

Plain, second person, concrete. Name things by what the person controls. No technical nouns, no
infrastructure words, no em dashes, no invented numbers or claims. Errors say what happened and what
to do next. Honesty is the differentiator, not a disclaimer bolted on.

## Non-goals

- Gamification, streaks, badges, celebratory confetti.
- Advertising, third-party analytics, tracking pixels, data sales.
- Claiming a security property the code does not have.
