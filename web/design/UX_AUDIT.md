# HUNCH UX audit: what every screen shows, and what to cut

Written 2026-11-23 from the code (`src/App.tsx`, `index.css`, `Leaderboard.tsx`, `SideNav.tsx`, `HeroRail.tsx`, `ShareSlip.tsx`, `Mascot.tsx`) and the "before" screenshots in `hunch/shots/ux/before_*`.

**Verdict in one line:** HUNCH says everything at once. The home page on a phone is about 12,000 px tall before you reach the second page of markets, every card says each number twice, and the leaderboard hides the board under five promo boxes.

Legend: **CUT** = remove from the default view. **TAP** = hide behind a tap (still one tap away). **MOVE** = put somewhere else. **KEEP** = stays.

---

## 1. Home (top to bottom)

| Piece | What it shows | Call |
|---|---|---|
| Ticker (scrolling strip) | mainnet TPS, slot, ms/slot, fee, "robot ref online", "free test coins" | **CUT** in Simple. Detailed mode only. Nobody picks a side because of the slot number. |
| Header | logo, DEVNET, Lv badge, rank + XP bar, Connect, Link X, coin balance, Claim, Feed, 1v1, Board, My bets, sound | **CUT** X button (it lives on the Board). **MOVE** sound into a new ⚙ menu. **TAP** Claim: only shows when coins are low or gas is out. KEEP the rest. 13 things → 9. |
| Hero copy | eyebrow + 3-line headline + 4-line paragraph + 2 buttons + "1 2 3" steps strip | **CUT** to one short headline, one line under it, Claim only if you need coins. The steps strip goes. |
| Live board | 4 stat boxes: TPS, block time, open markets, settled | **CUT** in Simple, Detailed only. |
| Quick picks deck | one swipe card | **KEEP** for "quick pick" players (it is the one hero slot). Deep-research players don't get it. |
| Hero rail (≥1500 px) | next 4 NBA games + top 3 supporters | KEEP (only on very wide screens, and it's useful). |
| Side nav (≥1200 px) | search, 5 HUNCH lists, 16 sports with counts and folding leagues, 6 world tags | **TAP**: Detailed mode only. In Simple the chip row below is the only nav. |
| Tab row | 9 tabs (All, NBA, Sports, Troll, Pulse, Dev, Meta, World, Settled) + search | **REPLACE** with: "For you" + the topics you picked + "More" (opens the rest). Pulse/Dev/Meta/Troll fold into one "HUNCH originals" chip. |
| Sub-tags | sport chips with counts, league chips, world tags | KEEP but only appear inside Sports / More. |
| View title | "All markets · 71,779 markets" | KEEP the title, **CUT** the giant count in Simple. |
| Grid | 24 cards per page | KEEP. |
| Footer | pm-AMM credit, market-maker wallet | KEEP (tiny). |

## 2. Market card

Before: category sticker, timer, image, question, blurb (2-3 lines), health bars **with their own labels and %**, YES/NO buttons **with the same labels and %**, footer with Research, "Ref: Polymarket final result…", "opens on first bet", "hot", tickets held.

| Piece | Call |
|---|---|
| Sticker + timer | KEEP (one line). |
| Image + question | KEEP, question 17 px, max 3 lines. |
| Blurb | **CUT** in Simple (Detailed shows it). |
| Health-bar labels (name + %) | **CUT** in Simple: the buttons already say it. The bar itself stays, it's the identity. |
| YES / NO buttons with % | KEEP. |
| "Ref: …" | **TAP**: it's in the slip and in Research. Detailed only. |
| "opens on first bet" | **TAP**: the slip already tells you. Detailed only. |
| Research chip | KEEP, smaller. Deep-research players see the word, quick players see the icon. |
| hot / tickets held | KEEP, one badge max (your tickets beat "hot"). |

## 3. Bet slip ("Battle ticket")

Before: title + serial, question, dashed Research banner, side toggle, "You're first!" box, stake input, 6 chips, POWER bar, perforation, **6 readout boxes** (you back, tickets, if you win, multiplier, odds after, bell), ref line, LOCK IT IN, Add to combo, Challenge 1v1, barcode. On a laptop the 1v1 button falls off the bottom.

| Piece | Call |
|---|---|
| Question, side toggle, stake, chips, LOCK IT IN | KEEP. |
| "If you win $X" | KEEP, make it the one big number, with the multiplier next to it. |
| Tickets / odds after / bell rings / ref line | **TAP** behind "Details" (open by default in Detailed mode or for deep-research players). |
| POWER bar | **CUT** in Simple (decoration that looks like data). |
| Research banner | **MOVE** into one row of small buttons with Combo and 1v1. |
| "You're first!" box | shrink to one small line. |
| Add to combo / Challenge 1v1 | **MOVE** into that same small row (they were 2 full-width buttons). |

## 4. Research panel
Fine as is: one question, loading state, then the brief, and two "Back" buttons at the bottom. KEEP.

## 5. My bets (portfolio)
3 stat boxes + 4 tabs (Open, Combos, Bet slips, Stats). Busy but each tab is one job. KEEP. Small fix: none needed now.

## 6. Leaderboard
Before: prize box, Connect X box, display-name box, Boost box (long text + input + 2 buttons), board picker, season-prize box, then finally the 3 tabs and the board. On a phone the first name on the board is below the fold.

| Piece | Call |
|---|---|
| Prize + X + name + Boost | **TAP**: fold into one "Count for the $1,000 · boost your points" row that opens on tap. |
| Board picker, tabs, list | KEEP, now at the top. |

## 7. Feed, 1v1, Connect, NBA court, Share slip
Each is one job already. KEEP. (Share slip and mascots are owned by the trailer session, not touched.)

## 8. Phone only
- Bottom bar (Markets, Feed, 1v1, Board, Bets): KEEP, it's the right pattern.
- Header squeezes 4 buttons into 390 px: Claim now only shows when needed, so it breathes.

## 9. Missing
- No way to tell HUNCH what you care about: everyone sees the same 72k-market wall. → **first-open survey** (see UI_SPEC.md).
- No settings place for sound / density. → **⚙ menu**.
