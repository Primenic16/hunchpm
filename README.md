# HUNCH · Know what you're betting on

**An anime-themed prediction market on Solana that wants you to win.**

Live (devnet): **https://hunchpm.xyz** · Solana RPC powered by [Helius](https://www.helius.dev/)

Prediction markets hand you a price and a button and leave you to bet blind. HUNCH puts the facts next to every bet, and it is the first prediction market that asks what *you* think, scores how good your hunches are, and stops you when you're on tilt.

Two hosts walk you through every pick: **Haiko** (mint) argues for the favourite, **Iiena** (pink) argues for the underdog.

---

## What's new: the Hunch engine

### 1. Hunch Check: say what you think before you bet
Every bet slip has a slider: *what's YOUR chance for this side?* HUNCH compares it with the market's price and shows, live:

- **Edge** in points: your chance minus the price you'd pay.
- **Play it 10×**: ten pips showing how often the market says it lands, and how often you do.
- **Expected value** in dollars for your stake, using the payout after price impact.
- **Pro stake**: quarter-Kelly sizing, capped at 5% of your coins, with one tap to use it. With no edge it says *skip*.
- Haiko cheers a real edge. Iiena tells you when you're about to pay more than you believe it's worth.

### 2. Hunch Score: are your hunches any good?
Every hunch is saved with its bet. When bets settle, HUNCH scores your calibration with the **Brier score** (mean of (your chance − outcome)²) and runs the **same test on the market's own prices**. Your score is how much better or worse you call it than the market. It's in **My bets → Stats**, with your recent hunches next to the market's odds. Your hunch also prints on the shareable bet slip as a yellow pin on the crowd's odds bar: *"Crowd 57% · My hunch 68% (+11)"*.

### 3. Tilt Guard: the market that tells you to stop
Before you lock in a bet, HUNCH checks your recent history:
- **Chasing**: 2+ losses in a row and this bet is 2× your usual size or more.
- **Rapid fire**: 3+ bets in 10 minutes.
- **All-in**: 25%+ of your coins on one pick.

Iiena steps in and offers a **10-minute cool-off** (betting locks, research still works). You can always say "I'm sure".

### 4. The Sharpest board
The leaderboard has a board **ranked by how good your hunches are, not by how much money you have**. Your hunch is stored with your on-chain-verified trade. Once markets settle, each player's Brier error is compared with the market's on the same picks (`GET /api/hunchboard`). A small wallet that reads games well beats a whale.

### 5. Thin-pool warning
If your stake moves a small pool's price, the slip says so in plain words. Example: "fair pay would be x2.50, you'd get x1.02. Try a smaller stake."

---

## Everything else
- **72,000+ markets** mirrored from Polymarket (sports, esports, crypto, politics, culture) plus HUNCH originals settled from live chain and GitHub data.
- **Every market is real on Solana**: the first bet on any Polymarket market opens its own **pm-AMM** pool on devnet (`@pm-amm/sdk`, program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`). Trades are real devnet swaps; a robot referee settles from the public result.
- **Pre-bet scouting chat**: Haiko and Iiena brief you from ESPN form, injuries, head-to-head, odds moves, money traded and live crypto prices. Gemini writes the lines; if Gemini is unavailable they speak straight from the facts, so the chat never goes empty.
- **Research panel**: rules, who settles it, odds history, volume.
- Combos (parlays), 1v1 challenges, a live feed, leaderboard with X sign-in, bet stats (leaks, favourites vs underdogs, bankroll sizing), shareable slips, a free test wallet with a coin faucet, or connect Phantom/Solflare.

## How it's built
```
web/
  src/            React 19 + TypeScript + Vite front end
    App.tsx       app shell, bet slip, portfolio
    Hunch.tsx     Hunch Check, Hunch Score, Tilt Guard, Sharpest board   ← new
    Board.tsx     market list (game rows, team colours, 3-way soccer)
    Talk.tsx      Haiko / Iiena pre-bet chat
    solana.ts     pm-AMM client, quotes, balances
  server/         Node API routes, mounted by the Vite dev server and by one Vercel function
    router.cjs    route table
    api.cjs       markets, Polymarket mirror, opening pools, gas station
    research.cjs  facts (Polymarket gamma + CLOB history, ESPN) + Gemini talk with a facts-only fallback
    boards.cjs    category boards, stats, Sharpest board (hunchboard)
    combo.cjs, social.cjs, players.cjs, xauth.cjs
  scripts/        referee, seeding, ledger tools
trailer/          Remotion trailer (voiced)
shots/            screenshots
```
Data lives in Upstash Redis in production and in JSON files under `web/data/` locally.

## Run it
```bash
cd web
npm install
npm run dev          # http://localhost:5173
```
Optional `web/.env.local`:
| Variable | For |
|---|---|
| `GEMINI_API_KEY` | AI-written mascot chat and research briefs (without it, the facts-only chat is used) |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | shared store (else local JSON files) |
| `X_CLIENT_ID`, `X_CLIENT_SECRET`, `X_CALLBACK_URL` | X sign-in for the leaderboard |
| `HOUSE_KEY` | protects the house rebalancer route |

The builder wallet key (`web/.keys/`, git-ignored) funds new pools and the gas station on devnet.

Devnet only, test coins only. Not financial advice.
