# HUNCH re-layout plan: "look like a real prediction market"

2026-11-23. Overrides the hero part of UI_SPEC.md (the user: "it doesnt look like a prediction market to me", "same colours", "markets on the left with dropdowns", "logos of all the teams", "only give excess data when you are about to bet", "mobile friendly").
Mockup: `design/mockup/index.html`, screenshots `hunch/shots/ux/mockup_*.png`. **Nothing in the app is changed yet; this waits for the user's yes.**

## 1. The shape (desktop)
```
┌ HUNCH  [ search markets…            ]        $1,955  Connect  My bets  ⚙ ┐
├──────────────┬───────────────────────────────────────────┬──────────────┤
│ ● Live now 6 │  LIVE & UP NEXT  (3 big game tiles)       │  BET SLIP    │
│ 🔥 Trending  │                                           │  (sticky)    │
│ ⏳ Ending    │  NBA · Today                              │              │
│ ▾ Sports     │  04:00 [logo] Grizzlies  [Grizzlies 59%]  │  Haiko/Iiena │
│   NBA     38 │        [logo] Hornets    [Hornets   41%]  │  explain the │
│   ▾ Soccer   │  ...                                      │  pick here   │
│     EPL      │  NBA · Questions (yes/no, below games)    │              │
│     La Liga  │  Will LeBron score 30+?  [Yes 22%][No 78%]│  stake chips │
│ ▸ Esports    │                                           │  To win $X   │
│ Crypto       │                                           │  [Place bet] │
│ Politics     │                                           │              │
│ HUNCH ✦      │                                           │              │
└──────────────┴───────────────────────────────────────────┴──────────────┘
```
- **Left: markets menu with dropdowns.** Live now / Trending / Ending soon at the top, then Sports ▾ (each sport, and Soccer ▾ its leagues), Esports ▾ (CS2, Dota 2, Valorant, LoL), Crypto, Politics, Culture, Tech, HUNCH originals. Small grey counts. The survey's picked topics are pinned at the top of the menu.
- **Middle: the list.** Rows, not big cards: a list of 20 games fits where 6 cards did. Inside any category, **versus games first** (grouped by day), **yes/no questions below** under their own heading.
- **Right: the bet slip lives here** (sticky), like Polymarket and Kalshi. Empty state = "Pick a side" with Haiko and Iiena facing each other. Once you pick, *this* is where the extra data shows: Haiko speaks for the favourite, Iiena for the underdog (the other session builds the talk), odds history, injuries, referee, then stake and To win.

## 2. What replaces the LIVE BOARD box
The chain stats (TPS, block time) mean nothing to a bettor. Polymarket and Kalshi open sports pages with **live and starting-soon games**. So the top of the list becomes **"Live & up next"**: 3 big game tiles (logos, time or LIVE, both teams' odds as team-colour buttons). Everything else on the old hero (headline, paragraph, steps, live board, "Top supporters" box) goes. The leaderboard stays one click away in the header.

## 3. Rows
- **Versus row (2 sides):** time + league tag on the left; each team on its own line with logo, name and record; a button per team **in the team's colour** with its % on it. A thin health bar between the two teams keeps the HUNCH look.
- **3-way soccer row:** Polymarket sends soccer as three separate yes/no markets (home win, draw, away win). We group them by match into one row: `[Home 44%] [Draw 33%] [Away 27%]`, each button opening that market's slip.
- **Yes/no row:** picture + question on one line, then `[Yes 51%] [No 49%]` in mint/pink (YES/NO keep the HUNCH colours: they aren't teams).
- Nothing else on a row. No blurb, no referee, no research button. All of that moves into the slip.

## 4. Logos for everything
- NBA/NFL/NHL/MLB: ESPN logos we already fetch.
- Soccer, esports, other sports: Polymarket's public team list (`gamma-api.polymarket.com/teams`) has a **logo and a team colour** for each team. The server pulls it once a day, matched by **league + name** (name alone picks wrong teams, e.g. M80 the Rainbow Six team for a CS2 match), and adds `logos` + `colors` to each game.
- Crypto/politics/culture: the market's own picture (BTC logo, candidate photo) as now.
- No match: a round initials badge in the team colour (e.g. "EG" for El Gouna). Never a blank square.

## 5. Team-colour buttons (yes, like Polymarket)
Fill = the team colour that stands out more against our dark panel (primary, else secondary); text black or white, whichever reads better. A very dark colour (Hornets navy) gets a light 1.5px outline so it doesn't disappear. Both buttons keep the HUNCH chunky press and rounded corners.

## 6. Phone (375-430 px)
- Top: logo, balance, ⚙. Under it: search + one chip row `[☰ Markets] [● Live] [NBA] [Soccer] [Esports] [Crypto]…`. **☰ Markets opens the left menu as a slide-in drawer** with the same dropdowns.
- One column of rows. A versus row stacks the two teams; buttons sit on the right of each team line.
- The bet slip is a **bottom sheet** that slides up when you tap a side (Haiko/Iiena on top of it).
- Existing bottom bar (Markets, Feed, 1v1, Board, Bets) stays. No sideways scroll at 375 px.

## 7. Type and colour (same colours)
Bricolage Grotesque for words, JetBrains Mono for every number. Three sizes: 13 (meta), 15 (names, buttons), 20 (section titles). Grape background, panels as now, lavender only for "you / selected", mint/pink only for YES/NO, yellow only for money you win.

## 8. Build order (after the user's yes)
1. Server: team logo + colour lookup; group soccer 3-way markets by match. (`server/api.cjs` only; not research.cjs.)
2. New layout shell: left menu (desktop) + drawer (phone), right slip column, rows component. Old card grid and hero removed.
3. Category view sorting: games first, then questions.
4. Slip moves into the right column / bottom sheet; the other session's Haiko/Iiena talk plugs in there.
5. Screenshots at 1820, 1440, 390, 375; click every button; `tsc` clean. Local only, no deploy.
Files the other session owns stay untouched: `src/Research.tsx`, `src/Talk.tsx`, `server/research.cjs`.
