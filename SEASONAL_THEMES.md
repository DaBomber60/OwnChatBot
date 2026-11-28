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
  styles them. `components/SeasonalTheme.tsx` places them: `SeasonalCap` (the top edge of each page's main box),
  `SeasonalBoxLayer` (inside the chat box on phones), `SeasonalHeroOrnament` (the home hero) and
  `SeasonalAvatarAccessory` (a random home page avatar), plus the backdrop behind the page.
- **Reusable pieces**: `FallingLayer` (snow, confetti, ...) and `Fireworks` (bursts at configurable spots).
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

## Ideas for other themes

### Halloween (late October)

- Window: October 24-31, or all of October.
- Falling layer: a few bats or drifting leaves instead of snow.
- Top edge: cobwebs in the corners of the main boxes.
- Palette: orange and purple accents.
- Spinner: orange and black stripes, or a small jack-o'-lantern.
- Home extra: a witch hat in place of the Santa hat.

### Valentine's Day (February 7-14)

- Falling layer: small hearts floating up instead of falling.
- Palette: pink and red accents.
- Spinner: pink and white stripes.
- Start a Chat: a heart-patterned border.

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

### Easter (Good Friday to Easter Monday)

The date moves each year. Work it out with the "computus" (Western Easter) algorithm, or use a table: 2026
April 5, 2027 March 28, 2028 April 16.

- Falling layer: none, or a few petals.
- Top edge: pastel eggs nestled along the edge.
- Palette: pastels.
- Spinner: pastel stripes.
- Home extra: bunny ears in place of the Santa hat.
