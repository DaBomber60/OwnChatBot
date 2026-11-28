# Seasonal themes

Ideas and status for the date-based decorations. Settings has a single On/Off switch for all of them; devices
that ask for reduced motion keep the static decorations but lose the moving parts.

Themes follow calendar dates rather than seasons, because seasons flip between hemispheres.

## How a theme plugs in

- **Registry**: add an entry to `SEASONAL_THEMES` in `lib/seasonalTheme.ts` with an `id` and an `inSeason(today)`
  check. The first theme in season wins, so put shorter, more specific windows first.
- **Pages**: themes show on Home, `/chat`, `/chat/[id]`, `/personas`, `/characters`, `/lorebooks` and
  `/lorebooks/[id]` (`SEASONAL_THEME_PAGES`).
- **Drawings**: `components/seasonal/<Theme>.tsx` draws the theme's pieces, and `styles/seasonal-<theme>.css`
  styles them. `components/SeasonalTheme.tsx` places them: `SeasonalCap` (the top edge of each page's main box, plus
  `.seasonal-corners` for decorations in its top corners, behind the content), `SeasonalBoxLayer` (inside the chat
  box on phones), `SeasonalHeroOrnament` (the home hero) and `SeasonalAvatarAccessory` (a random home page avatar),
  plus the backdrop behind the page.
- **Reusable pieces**: `FallingLayer` (snow, confetti, leaves, petals, and hearts that rise using the shared
  `rise-up` animation) and `Fireworks` (bursts at configurable spots).
  Moving layers take a `placement` (`page`, `box` or `hero`) and share the `.seasonal-layer` rules, which hide them
  for reduced motion and move them into the chat box on phones.
- **Root attribute**: while a theme is showing, `<html data-seasonal-theme="<id>">` is set, so CSS can restyle
  anything under `[data-seasonal-theme='<id>']`.
- **Shared hooks every theme should style**:
  - `--spinner-fill`: the background painted through the `.loading-spinner` ring (any gradient works).
  - `--seasonal-cta-border`: the thick border on the hero's "Start a Chat" button (`.seasonal-cta`).
- The date is re-read just after midnight, so an open tab switches themes on time.

## Christmas (December 1-30)

| Idea | Status |
| --- | --- |
| Falling snow behind pages, and inside the chat box on phones | Done |
| Snow resting on the top edge of each page's main box | Done, thickened |
| Fairy lights strung along the bottom of the snow | Done |
| Holly with red berries on the home hero | Done |
| Santa hat on one of the home page's recent-chat avatars, picked at random on each visit | Done |
| Candy-cane border on "Start a Chat" | Done |
| Candy-cane loading spinner | Done |
| Baubles hanging from the snow | Maybe later |
| Mistletoe | Left out for now |
| "Sleeps until Christmas" countdown | Left out |

## New Year (December 31 - January 7)

| Idea | Status |
| --- | --- |
| Falling confetti behind pages, and inside the chat box on phones | Done |
| Fireworks on January 1: in the home hero, and behind the other pages (inside the chat box on phones) | Done |
| Gold tinsel along the top edge of each page's main box, with stars and curled streamers | Done |
| The year being welcomed, in shimmering gold above the home page title | Done |
| Party hat on a random home page avatar | Done |
| Gold-striped border on "Start a Chat" and a gold loading spinner | Done |

## Halloween (October 24-31)

| Idea | Status |
| --- | --- |
| Falling autumn leaves (pointed and maple) behind pages, and inside the chat box on phones | Done |
| Bats now and then flapping across the background | Done |
| Orange, black and striped bunting hanging from the top edge of each page's main box | Done |
| Large cobwebs in the top corners of each page's main box, behind the content | Done |
| A cluster of flickering candles standing on the bottom-left edge of the home hero | Done |
| A glowing jack-o'-lantern standing on the bottom-right edge of the home hero | Done |
| Witch hat on a random home page avatar | Done |
| Orange-and-black striped border on "Start a Chat" and an orange-and-black loading spinner | Done |

## Easter (Good Friday to Easter Monday)

Easter Sunday is worked out each year with the anonymous Gregorian "computus" (`easterSunday` in
`lib/seasonalTheme.ts`), so the four days can fall anywhere from March 20 to April 26.

| Idea | Status |
| --- | --- |
| Falling sakura petals (single petals, not whole blossoms) behind pages, and inside the chat box on phones | Done |
| Pastel painted eggs nestled in Easter grass along the top edge of each page's main box | Done |
| Bunny ears on a random home page avatar | Done |
| Pastel-striped border on "Start a Chat" and a pastel loading spinner | Done |

## Valentine's Day (February 7-14)

| Idea | Status |
| --- | --- |
| Small hearts floating up (instead of falling) behind pages, and inside the chat box on phones | Done |
| A garland of red and pink hearts strung along the top edge of each page's main box | Done |
| A long-stemmed red rose lying along the bottom-right edge of the home hero | Done |
| Cupid's arrow through a random home page avatar | Done |
| Heart-patterned border on "Start a Chat" and a pink-and-white loading spinner | Done |

## Ideas for other themes

### Lunar New Year (about two weeks from the new year)

The date moves each year, so use a lookup table:

| Year | Date | Zodiac |
| --- | --- | --- |
| 2026 | February 17 | Horse |
| 2027 | February 6 | Goat |
| 2028 | January 26 | Monkey |
| 2029 | February 13 | Rooster |
| 2030 | February 3 | Dog |

- Top edge: red lanterns hanging from the main boxes.
- Fireworks: reuse `Fireworks` in red and gold.
- Palette: red and gold accents.
- Spinner: red and gold.
- Home extra: the year's zodiac animal.
- It can overlap Valentine's Day (February 7-14), as in 2027 and 2029. Decide which should win and order the
  registry to match.
