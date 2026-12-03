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
- **Reusable pieces**: `FallingLayer` (snow, confetti, leaves, petals, coins, hearts that rise using the shared
  `rise-up` animation, and presents drawn by an SVG passed as its children) and `Fireworks` (bursts at shared
  spots; each launch picks a random colour from the theme's `palette`). Moving layers take a `placement` (`page`,
  `box` or `hero`) and share the `.seasonal-layer` rules, which hide them for reduced motion and move them into the
  chat box on phones.
- **Root attribute**: while a theme is showing, `<html data-seasonal-theme="<id>">` is set, so CSS can restyle
  anything under `[data-seasonal-theme='<id>']`.
- **Shared hooks every theme should style**:
  - `--spinner-fill`: the background painted through the `.loading-spinner` ring (any gradient works).
  - `--seasonal-cta-border`: the thick border on the hero's "Start a Chat" button (`.seasonal-cta`). For borders one
    background can't draw (Valentine's hearts, Lunar New Year's gold corners), restyle
    `[data-seasonal-theme='<id>'] .seasonal-cta` directly.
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
| Christmas Eve: Santa's sleigh, pulled by a galloping reindeer and trailing sparkles, now and then flying across the background (like the Halloween bats) | Done |
| Christmas Day: wrapped presents gently floating down and turning, among the snow | Done |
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

## Lunar New Year (New Year's Eve to the Lantern Festival)

The date moves each year with the Chinese lunisolar calendar, so `LUNAR_NEW_YEAR_DAYS` in `lib/seasonalTheme.ts` is a
lookup table (currently 2025-2060; extend it to keep the theme going). The theme runs from the day before Lunar New
Year to the Lantern Festival 14 days after it, so 16 days, for example February 5-20 in 2027.

Where it overlaps Valentine's Day (February 7-14), Lunar New Year takes priority on every day except February 14,
which always goes to Valentine's Day. In 2027 that means Lunar New Year from February 5-13 and 15-20, with
Valentine's Day on the 14th.

| Idea | Status |
| --- | --- |
| Glowing red lanterns swaying from a gold cord along the top edge of each page's main box | Done |
| Gold coins and twinkling sparkles falling behind pages, and inside the chat box on phones | Done |
| Red-and-gold fireworks on New Year's Eve, New Year's Day and the Lantern Festival, in the home hero and behind other pages | Done |
| A red envelope tucked behind a random home page avatar | Done |
| Red border fading to gold at the corners on "Start a Chat", and a red-and-gold loading spinner | Done |
| The year's zodiac animal on the home hero | Left out |
