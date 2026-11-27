# PRODUCT.md

Product truth for TeleDrive. Written from the repository and the running product, not from an
interview; any line that does not match the code is a defect in this document.

## What it is

A private file drive whose storage is a person's own Telegram account. Files are uploaded from the
browser, stored inside Telegram, and streamed back on demand. The product is closed source and the
deployment is private: there is no public sign-up, no pricing, no marketing funnel.

## Who uses it

One operator and the people they invite. The visitor already uses Telegram daily and expects the
app to be a quiet, dependable place for files, not a product tour.

## The job

Put a file somewhere permanent in seconds, find it again, and send a link to someone when needed.
The app is used many times a week, often from a phone, sometimes from a laptop.

## What must be true

- Sign-in is Telegram. There is no password to create or recover.
- Files belong to one account and are visible to nobody else unless the owner creates a share link.
- Share links are capability URLs: the holder can read the file until the link expires or is
  revoked.
- The interface never asks the user to understand storage, transport, tokens, sizes of internals, or
  where the bytes physically sit. Those are implementation facts.
- The deployment is private: pages are not indexed, and nothing in the interface advertises
  self-hosting, an API, or the stack.

## Voice

Plain, second person, concrete. Name things by what the person controls. No technical nouns, no
infrastructure words, no em dashes, no invented numbers or claims. Errors say what happened and what
to do next.

## Non-goals

- Marketing the product to strangers.
- Explaining the storage design in the interface.
- Gamification, streaks, badges, or celebratory confetti.
