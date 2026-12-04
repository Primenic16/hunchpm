# HUNCH mascots: Haiko ハイコ (YES) and Iiena イイナ (NO)

Two rivals from the same league, one for each side of every market. Same jacket, opposite colours, like two teams. They tease each other, never hate each other. Both are grown women drawn classy, not sexualised: a brand pair anyone can post.

Art made in ChatGPT (chat "Generate Haiko Model Sheet"). Round-1 drafts from the Codex CLI (`yuna_full.png`, `nori_full.png`, `duo_vs.png`, old names) are superseded.

---

## HAIKO ハイコ, the YES side (はい = yes)

- **Colours:** mint `#7cf5c9`, deep mint `#4fd6a8`, white, dark grape `#150b22`.
- **Look (picked: grown-up option 1):** woman in her mid-to-late twenties, sleek mint high ponytail ending at the shoulder blades (kept short so she never reads as Miku), white check-mark clip, hoop earrings. Open mint-and-white esports jacket with HUNCH down the sleeve, white sleeveless high-neck top with the HUNCH logo, high-waist white shorts, black belt, mint-and-white high-tops. Final sheet: `haiko-sheet-final.png`, reactions: `haiko-reactions.png`.
- **New signature shoes:** see `haiko-sheet-final-v2.png`. Use that sheet for the shoes only: its ponytail is too long and her skin drifted darker, so `haiko-sheet-final.png` stays the reference for her face and hair.
- **Personality:** the believer. Sunny, sporty, loud in a good way. Thinks everything is "so happening". Celebrates other people's wins too. Weak spot: buys the hype a little fast, and Iiena never lets her forget it.
- **Sample lines** (short, for toasts and empty states):
  - "it's happening. lock it in."
  - "nothing here yet. go find a fight."
  - "YES side, let's GO."
- **Poses:**
  - fist raised, ticket in the other hand (main pose)
  - leaning in with both thumbs up (win screen)
  - pointing at the screen, winking (call to action)
  - sitting on a giant health bar, kicking her feet (loading)
  - dramatic knee-slide fail, still smiling (loss screen, YES lost)

## IIENA イイナ, the NO side (いいえ = no; いいな = "lucky you", her tease when your bet loses)

- **Colours:** hot pink `#ff5ea8`, deep raspberry `#e0408a`, black, dark grape `#150b22`.
- **Look:** African American woman in her mid-to-late twenties, deep-brown skin, long red box braids with a half-up top knot, pink X hair cuff, hoop earrings, half-lidded eyes and a knowing smile. Darker, sharper, chic style than Haiko.
- **Outfit (picked: option 9, varsity):** pink-and-white varsity jacket with a pink X on the sleeve and the HUNCH patch on the chest, black high-neck top (not cropped), black pleated mini skirt with pink trim, black socks with a pink stripe, and new signature shoes: black platform boots with pink X straps, a HUNCH buckle and an X tread on the sole. Final sheet: `iiena-sheet-final-v3.png` (v2 has the wrong outfit, ignore it).
- **Personality:** the skeptic. Calm, dry, a bit smug. Fades the hype and reads the fine print. Secretly the one who checks who settles the market. Weak spot: hates being wrong and pouts when she is.
- **Sample lines:**
  - "fade it."
  - "read the rules first. then click."
  - "nothing open. patience is a position."
- **Poses:**
  - hand on hip, ticket between two fingers (main pose)
  - arms crossed, one eyebrow up (empty state)
  - sipping a drink, totally unbothered (loading)
  - small victory smirk with a tiny peace sign (win screen, NO won)
  - annoyed pout, looking away (loss screen, NO lost)

## Together

- **Rivalry, not hate:** they share a booth, they bicker, they high-five after. That keeps it friendly for every market, including the troll ones.
- **The VS pose:** facing each other across the health bars, Haiko on the left (P1, YES), Iiena on the right (P2, NO), matching the app's layout.

---

## Where they go in the app

| Spot | Who | What |
|---|---|---|
| Home hero | both | standing behind the hero, VS pose |
| Market page | both | small busts next to the YES / NO name plates |
| Empty states (no bets, no combos, no results) | Iiena arms crossed or Haiko pointing | replaces the current kaomoji faces |
| Bet locked in | the side you picked | quick 0.4s pop-in with their line |
| Win screen | your side's mascot cheering, the other pouting | payout stays big and plain beside them |
| Loss screen | your side's mascot doing the fail pose, kindly | no mocking the user |
| Share slip (X image) | your side's mascot in the corner | makes slips instantly recognisable on the timeline |
| Loading | Haiko on the health bar / Iiena sipping | alternate each load |
| 1v1 challenge invite | both, VS pose | the challenger's side on the left |

## Rules for using them

- Never on top of a number, price, fee or button.
- Never promise anything ("win big", prizes, rewards). They react to what happened; they don't sell.
- No new outfits that show more skin. Seasonal versions change accessories only (scarf, hat, jersey number).
- Whenever both are on screen, they face each other: Haiko on the left facing right, Iiena on the right facing left. Most stickers of both face right, so on the right use Iiena's left-facing set (`stickers-hd/iiena-left/`). Never mirror her in CSS: a plain mirror flips her jacket badge. Her big pop-up already turns toward the left, so it needs nothing.
- Keep the hair shapes distinct: Haiko = sleek mint ponytail, Iiena = red box braids with a top knot. That's how people tell them apart in a tiny avatar.
- Not tied to the Probly name or logo in any way.

## Bet slips

- Bet on the favourite: Haiko on the slip. Bet on the underdog: Iiena on the slip.
- When a bet loses, Iiena also shows up.
- Each slip picks a different reaction, so slips don't all look the same.
- Users can turn the mascots off with a toggle.

## Files

| What | Where |
|---|---|
| Pop-ups for the app (1024×1400, see-through background) | `public/mascots/haiko.png`, `public/mascots/iiena.png` |
| 24 reactions each, high quality, see-through, white sticker edge (~500px) | `stickers-hd/haiko/`, `stickers-hd/iiena/` |
| Left-facing Iiena for when both are on screen (9 poses that face right in the main set, coins dropped; her badge still reads the right way) | `stickers-hd/iiena-left/` (PNG), `public/mascots/stickers-hd/iiena-left/` (WebP) |
| Left-facing Iiena for the live redrawn set (13 poses; the coins pose was dropped as badly drawn; the other 10 already face left or front) | `redo/iiena-left/` (PNG), `public/mascots/stickers-v2/iiena-left/` (WebP) |
| The same as SVG | `svg/haiko/`, `svg/iiena/`, pop-ups at `svg/haiko.svg`, `svg/iiena.svg` |
| Small old stickers (~250px) | `stickers/` |

The SVGs are traced from the pictures, so they scale up cleanly but are heavy (about 1.5 MB per sticker, 4 MB per pop-up). In the app, the PNGs load faster; use the SVGs for print and big posters.

## Next art needed (not made yet)

- Stickers and pop-ups still wear the old shoes; redo them with the new shoes if the shoes matter at sticker size.
- Small chibi versions for avatars and toasts (Blue Archive style), 256px.
