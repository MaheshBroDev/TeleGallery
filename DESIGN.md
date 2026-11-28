# DESIGN.md

The world these surfaces live in. Generated from the running code; if a line here disagrees with
`src/app.css`, the code wins and this file is the defect.

## World

A private place, not a product tour. Cool mist paper, petrol ink, one teal signal. The memorable
device is the **seam**: a dashed thread with a node per file, ending at the account that holds them.
It appears once per surface, never as decoration.

Surfaces and their mode:

| Route | Mode | Job |
| --- | --- | --- |
| `/` | Persuade | Decide whether to trust this with files, then press one button |
| `/login`, `/connect` | Operate | Sign in with Telegram in three short steps |
| `/chats`, `/saved`, `/drive` | Operate | Find a file, open it, star it, share it |
| `/admin/**` | Operate | Watch the system, moderate, and leave a trail |
| `/privacy`, `/terms` | Read | Understand the arrangement and its limits |

## Tokens

`src/app.css` is the only source. Two palettes selected by `data-theme` on `<html>`, set before
first paint by an inline script so nothing flashes.

- Paper `--mist #e9eeea`, surfaces `--shell #fcfdfc` and `--veil #dfe6e0`.
- Ink `#13211f`, secondary `#5c6e69`, hairline `rgba(19,33,31,.13)` and `.26`.
- Signal `--thread #0f7c7b`; text-grade accent `--thread-ink #0a6360` because the display accent
  measures 4.27:1 on paper and small text needs 4.5.
- The vault panel `#0b1719` keeps its own deep ground in both themes; text on it is `vault-ink`
  and `vault-quiet`, never gray.
- `--slate-soft #869792` is **decorative only**. It measures 2.6:1 on paper and never carries text.

## Type

Bricolage Grotesque for display, Instrument Sans for UI, both self-hosted through Google Fonts with
preconnect. Display sizes use `clamp()` and track no tighter than `-0.04em`; the landing headline is
three lines at `clamp(2.9rem, 5.4vw, 5rem)`. Body measure stays under 44rem. Numerals in tables,
counts and dates carry `.num` (tabular) so columns do not shift.

## Layout

Max width 76rem on marketing and entry surfaces, 80rem inside the app shell. Sections separate with
hairlines and `py-14 sm:py-18`, never with cards. Grouping inside a section uses a definition list on
hairlines or a two column split; the only framed boxes are the vault panel and the product specimen.

## Motion

One authored moment per surface: the seam nodes rise and fade in on load, 520ms, exponential ease-out,
staggered 90ms, disabled under `prefers-reduced-motion`. Hover states are colour and 1px translate
only. Nothing else animates on entry.

## Browser surfaces

Selection, scrollbars, focus rings, caret and underline offset are themed from the palette in
`app.css`. Links underline on hover with `underline-offset-4`. Controls carry hover, disabled,
loading and error states; list surfaces carry an empty state in words.

## Refused

Eyebrows above headings. Same size icon/heading/text cards as page structure. Section numbers.
Gradient text. Glass for its own sake. Coloured borders above 1px on cards. Monospace as a costume.
Any claim the code does not support: the product is not end-to-end encrypted and not anonymous, and
both surfaces say so.
