# HUNCH UI spec: calmer, not blander

Written 2026-11-23. Built on MARKET_SCAN.md ("what we steal") and UX_AUDIT.md. Identity stays: Haiko (YES, mint `#7cf5c9`), Iiena (NO, pink `#ff5ea8`), health-bar odds, chunky pressable buttons, rounded corners only.

## 1. Rules
1. A card is: one line of meta, the question, one health bar, two buttons. Everything else is one tap away.
2. Every number appears once per card.
3. Only YES-mint and NO-pink are loud on a card. Lavender means "you / your stuff". Yellow means "money you win".
4. One hero slot. No ticker, no stat wall on the default screen.
5. The person chooses how much they see (Simple / Detailed) and can change it any time from ⚙.
6. One layout. Density changes what is shown, never where things are.

## 2. Type scale (Bricolage Grotesque for words, JetBrains Mono for every number)
| Token | Size / line | Weight | Used for |
|---|---|---|---|
| `--t-xs` | 12 / 16 | 600 | meta line, badges, timers |
| `--t-sm` | 14 / 20 | 600 | buttons (small), body, chips |
| `--t-md` | 16 / 22 | 700 | YES/NO buttons, slip labels |
| `--t-lg` | 17 / 22 | 700 | card question (max 3 lines) |
| `--t-xl` | 22 / 26 | 800 | section titles, slip question |
| `--t-2xl` | 30-40 (clamp) / 1.05 | 800 | home headline, "To win" payout |

Numbers always `font-variant-numeric: tabular-nums` so they don't jump.

## 3. Spacing scale
4 · 8 · 12 · 16 · 24 · 32 (tokens `--s1`…`--s6`). Card padding 16, gap 12 in Simple (10 in Detailed). Grid gap 16. Page side gutter 16 on phones, 28 on desktop. Radius: cards 16, buttons 12, chips 999.

## 4. Card anatomy
```
┌──────────────────────────────────────┐
│ 🏀 NBA                     ⏰ 2h 10m │  meta: topic + time (12px)
│ [img] Lakers at Celtics: who wins?   │  question 17px, ≤3 lines
│ ████████████░░░░░░░░░░░██████████    │  health bar, no labels in Simple
│ [ Lakers   54% ]  [ Celtics   46% ]  │  the only loud colours
│ 🔎                      🎟️ 12 YES    │  research + one badge
└──────────────────────────────────────┘
```
Detailed adds back: blurb, bar labels, referee line, "opens on first bet", hot badge alongside.

## 5. Density modes
| | Simple (default) | Detailed |
|---|---|---|
| Ticker, live mainnet board | hidden | shown |
| Hero | short headline + quick picks | full copy |
| Side nav (≥1200 px) | hidden, chip row only | shown |
| Card | anatomy above | + blurb, bar labels, ref line |
| Bet slip | To-win number; Details folded | Details open, power bar |
| Market count in title | hidden | shown |

Stored as `density` in prefs; the root gets class `simple` or `detailed`.

## 6. Navigation
Chip row: **For you** · your picked topics in your order · **More ▾** (reveals the rest + Settled). Search sits at the end of the row.
Topics: NBA, Soccer, All sports, Esports, Crypto, Politics, Culture, Tech, HUNCH originals (Pulse+Dev+Meta+Troll in one list).
**For you** = HUNCH originals (if picked) then your topics' hottest markets dealt in turn (round-robin), 8 per topic per page, "Show more" adds 8 more each. With no topics picked it's the old "All markets".

## 7. First-open survey (3 taps, skippable at every step)
Shown once, as a sheet over the page, the first time someone opens HUNCH (no saved prefs). "Skip" anywhere = defaults (no topics, quick, Simple).
1. **What do you follow?** Haiko asks. Pick any (multi-select chips with icons). Order of tapping = feed order. "Next".
2. **How do you play?** Two big cards: ⚡ *Quick picks* (swipe deck up top, details folded) / 🔎 *Deep research* (no deck, Research shown on every card, slip details open). Tap = next.
3. **How much on screen?** Two big cards with tiny previews: *Simple* / *Detailed*. Tap = done, Iiena says "Let's go".

What the answers change:
| Answer | Effect |
|---|---|
| topics | chip order, "For you" mix, first screen is For you |
| play = quick | quick-picks deck shown, Research as an icon |
| play = deep | deck hidden, "Research" label on cards, slip Details open |
| density | Simple / Detailed as in §5 |

Stored in `localStorage["hunch-prefs-v1"]`. If the player is signed in (own wallet connected, or X linked) it's also saved on their player record via `POST /api/prefs` and read back from `GET /api/me`, so a new browser skips the survey. No new services, no env vars.
⚙ menu (header): Simple/Detailed, Quick/Deep, sound on/off, "Redo my feed setup".

## 8. Leaderboard
Board first. Prize, X link, name and boost fold into one row: "💸 Count for the $1,000 · boost x1 ▾".
