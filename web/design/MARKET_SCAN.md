# Market scan: how real pick apps keep screens simple

Scanned 2026-11-23 for HUNCH. Based on public web pages only: the live home page HTML/CSS of each site, help pages, reviews and store listings. No sign-ins and no app installs.

Tags:
- **[seen]** = read directly from the live page HTML/CSS or the company's own help page
- **[review]** = from a third-party review or article
- **[guess]** = my inference, not confirmed

Kalshi and Underdog blocked automated fetches (Vercel / Cloudflare bot walls), and Drift BET did not respond. Their sections lean on reviews.

---

## Polymarket
- **Home [seen]:** one row of plain text tabs across the top: Trending, Combos, Breaking, New, Live, Politics, Sports, Crypto, Esports, Finance, Geopolitics, Tech, Culture, Economy, Weather, and so on, ending in "More". Under that sits a "Featured markets" hero carousel, then a grid of cards. A 2025-26 redesign pushed the full "All markets" list down to the second screen and added Breaking News and Hot Topics modules above it [review].
- **Card [seen]:** a small thumbnail, the question, the end date, the **top 2 outcomes with a %**, volume ("$7M Vol"), and "· 2 more". Every other outcome is hidden until you tap. A sports card shows two team names with a % each. A crypto 5-minute card shows only "Up / Down" plus volume.
- **Hidden until tap [seen/review]:** the full outcome list, chart, rules, order book, comments, and a news panel (WSJ, Bloomberg and Reuters headlines appear on the featured market).
- **Bet flow [review/guess]:** tap Yes/No or an outcome, a trade panel opens (a side panel on desktop, a bottom sheet on mobile), type an amount, see "To win", confirm. About 3 taps. Reviews say there is no confirmation animation or reward moment.
- **Fonts [seen]:** Inter (their own copy, "PPS Inter"), Geist Mono for numbers, and Instrument Sans Condensed for some display text. Type scale from the CSS: body 12/13/14/16px, headings 14/16/20/24px, semibold 600 for headings, about 490-500 for body, slight negative letter spacing. `font-semibold` is the most used class on the page (668 times). Spacing is tight: gap-2 (8px) and gap-1.5 (6px) dominate. Corners are 12px on cards and pill-round on buttons; a 180px card height shows up often [seen, guess that it is the card].
- **Colour [review/seen]:** a neutral white or dark-navy base, with green/red used only on Yes/No and on chart lines.
- **Density:** medium. Lots of cards, but each one is small and holds about 6 data points.
- **Onboarding [review]:** an embedded wallet hides seed phrases and gas. No interest picker found.

## Kalshi
- **Home [review]:** category menu (sports, politics, economics, weather, culture, and more) with subcategories. Help docs say home spotlights popular, newly listed and closing-soon markets. Reviews say you can swipe through markets.
- **Card [review]:** question, Yes/No prices, and a **mini chart** of price since launch. Open interest is visible.
- **Bet flow [review]:** pick a market, pick a Yes or No contract, enter contracts or dollars, submit. Bright green/red confirmations. If the price moves, it asks you to resubmit.
- **Density [review]:** high. Order book and full contract specs are reachable with few drill-downs. An August 2026 redesign (v9.9.113) dropped the rating from 4.05 to 3.00; users disliked a layout that flips between old and new, a smaller chart, and losing parlay ("Combos") sharing. **Lesson: changing layout under regulars hurts. Ship one clean layout, not a toggle.**
- **Fonts [seen, partial]:** the bot wall page uses the system stack. The real app font could not be read [guess: a custom sans].
- **Onboarding [review]:** brokerage style (sign up, ID check, bank deposit). No interest picker confirmed.

## Limitless (Base)
- **Home [seen]:** top nav is Packs / Markets / Leaderboard / Feed. Category chips: Crypto, Sport, Esports, Finance, Politics. The hero is a single "Will BTC hit $150k?" market.
- **Card [seen]:** a football card shows three outcomes, each with **% and a payout multiplier** ("COM 77% 1.30x / Draw 16% 6.25x / AEK 9% 11.11x"). The card also includes "Top Positions", which shows other users' avatars, sides and P&L. That makes it social, but noisy.
- **Core product [review]:** 5-minute, 15-minute, hourly and daily crypto Up/Down markets. Order book under the hood.
- **Fonts [seen]:** Inter for body text; title font "mdNichrome" (Regular and Black, a chunky display face). Chakra UI. Body 12px and 16px.
- **Note:** showing "1.30x" next to "77%" is the sportsbook trick that tells a casual player what they win without any math.

## Myriad (Decrypt / Dastan)
- **Home [seen]:** category tabs (Trending, Crypto, Sports, Politics, Economy, Gaming, Culture), then sort chips (Featured, Newest, Volume, Trending, Ending), plus Open and Filters.
- **Card [seen]:** question, %, **Yes and No buttons right on the card**, a "+" with a trader count, volume, and end date. Multi-outcome cards list every outcome with its own Yes/No and get long. Resolved legs stay listed ("Resolved (6)"), which is clutter.
- **Bet controls [review]:** quick-stake buttons for 5%, 10% and 100% of your points.
- **Fonts [seen]:** Plus Jakarta Sans and Inter. Mostly `text-xs` (12px), `font-medium`, `rounded-full` pills, gap-2. Small, rounded and friendly.
- **Onboarding [review]:** 100 free points for installing the extension. Quests (read an article, then take a quiz) earn more points. Markets get injected into news articles, so the market comes to the reader.

## Drift BET (Solana)
- **Flow [review]:** connect wallet, fund, check "Resolves on", tap "BET YES" or "BET NO", manage from a Positions tab. Lives inside a perps exchange UI, so it inherits trader density [guess].
- **Fonts/layout:** site did not respond; nothing confirmed.
- **Note:** the verb on the button is the action itself ("BET YES"), not "Buy shares".

## Hedgehog Markets (Solana)
- **Home [seen]:** two modes at the top, **Versus** and **Classic**. Tagline "Bet. On. Anything." Two big actions: "Create a Market" / "Place a Bet". Category chips: All, Crypto, Politics, Tech, Sports, Other.
- **Versus flow [seen/review]:** pick Yes/No, then either take an existing bet (shows Odds, Size, Expiration) or "Select Your Own Odds" from **three presets: 1:5, 1:1, 5:1**. A friend takes the other side. Shareable as a Solana blink from X.
- **Fonts [seen]:** Inter (400/600/700), DM Sans, Roboto.
- **Note:** three preset odds instead of a free-form input is a strong simplifier. Reviews warn that most markets sit empty, so a P2P-only design feels dead without volume.

## PredictIt
- **2025 redesign [review]:** more images, clearer separation of categories, markets and account tools, fewer steps to order. The old version was described as "denser and text-heavy". Politics only.
- **Fonts [seen]:** Roboto for body, **Roboto Mono for numbers/prices**, Roboto Condensed for headings and labels.
- **Note:** a mono font for prices keeps numbers from jumping width as they tick.

## Manifold
- **Home [seen]:** a very thin shell: Browse, Predictle (a daily guessing game), About, App, Sign up. Banner "Get 1,000 [mana] to start trading!"
- **Onboarding [review, from their investor update]:** new users **pick topics during signup** and the feed is tied to them. **Activation (new users who place a bet) went from about 40% to about 70%.** That is the strongest number in this whole scan. Later user feedback still said "too much for a new user", and that the feed narrows too fast after a few bets.
- **Fonts [seen]:** Figtree (a rounded geometric sans), icomoon icons.
- **Note:** free play money up front, plus a daily mini-game (Predictle), gives a daily reason to open the app.

## Underdog (pick'em)
- **Layout [review]:** clear bottom tabs (Pick'em, Drafts, My Entries); described as "clean, minimalist". Reviewers found the app Pick'em instantly clear but the web version cluttered.
- **Card [review]:** player, stat line, and **Higher / Lower** buttons. Sometimes you can raise the line.
- **Flow [review]:** tap Higher or Lower on 2-5 cards; a slip builds at the bottom showing picks, entry fee and potential win; choose Standard or Insured; submit. Fixed multipliers by pick count (2 = 3x, 3 = 6x, 4 = 10x, 5 = 20x, values change over time).
- **Fonts:** blocked; not confirmed.

## PrizePicks
- **Home [seen]:** marketing site: a hero for "Packs", a "Popular Picks · Updated just now" strip with sport tabs (NFL, NBA, CFB, Tennis).
- **Card [seen]:** player name, matchup + time, a **popularity count (2.5k)**, "Player Pick", **one big number (21.5)**, the stat ("Points"), then **Less / More**. That is it. Small print: "Multipliers are subject to change."
- **Flow [seen, help center]:** tap 2-6 projection squares; a **"Finalize Lineup" banner** slides up along the bottom; tap it; choose More/Less per pick; choose Flex or Power; adjust the entry (default $20); tap the blue "Submit Lineup". About 4 taps plus picks.
- **Special tags [seen]:** a red Demon icon (hard, big payout) and a green Goblin icon (easy, small payout). One emoji-like icon carries the difficulty, with no extra text.
- **Fonts [seen]:** "Exposure" (custom display face) on the site.

## Fliff (social sportsbook)
- **Bet slip [review]:** add a pick and a **golden ticket icon appears bottom-right**; tap it to set the stake or build a parlay "without losing your place". Picks can't be cancelled after confirming.
- **Two-currency colour trick [review]:** when you play with Fliff Coins, all the accent colours (numbers, top bar, slip button) switch to yellow. One glance tells you which money you are using.
- **Retention [seen/review]:** daily free currency claim, XP, levels, badges, leaderboards, challenges.
- **Fonts [seen]:** Tungsten Condensed (tall, condensed sports headline type), Avantt, Bebas Neue. App only, no desktop.

---

## Patterns (what keeps showing up)

1. **One number per side wins.** Every card leads with one big figure: Polymarket and Myriad show %, PrizePicks shows the line (21.5), Limitless shows % plus a payout (1.30x). Everything else is small grey text or hidden.
2. **Cards show the top 2, then "+N more".** Polymarket caps multi-outcome cards at 2 rows. Myriad does not, and its cards get long and noisy.
3. **Volume, rules, chart, order book and comments live behind the tap.** Only Kalshi puts the deep stuff up front, and reviews mark it as the "high density" app.
4. **Navigation is one row of text tabs or chips, plus maybe a sort row.** No sidebars on the feed. Myriad adds one sort row (Featured / Newest / Volume / Ending).
5. **The pick slip appears only after the first pick.** PrizePicks' bottom banner and Fliff's golden ticket stay invisible until you have something in them, so you never lose your place in the feed.
6. **Combos are built by tapping cards, not in a builder screen.** Stake, Flex/Power and payout show up only in the slip.
7. **Presets beat inputs.** Hedgehog offers 3 odds buttons, Myriad offers 5%/10%/100% stake buttons, PrizePicks defaults to $20.
8. **Payout shown as "x" multipliers or "To win $", not prices in cents.**
9. **Fonts:** a plain sans (Inter is almost universal; also Figtree, Plus Jakarta, DM Sans) at 12-16px for body, 600 weight for headings and numbers, plus a mono or tabular font for prices (Geist Mono, Roboto Mono). The sports apps add one loud condensed display face (Tungsten, Bebas, Exposure) used only for big headlines and numbers.
10. **Colour is mostly neutral.** Green and red (or two team colours) appear only on the two answer buttons and the bar. Accent colour also carries state (Fliff's yellow means coin mode).
11. **Onboarding:** free starter currency (Manifold 1,000, Myriad 100 points) plus an interest picker (Manifold, with a big activation jump). A daily reason to return (Fliff daily claim, Manifold Predictle).
12. **Social proof is one tiny number** (PrizePicks "2.5k", Myriad "+103"), not a list of other people's positions. Limitless's per-card "Top Positions" block is the noisiest card in the scan.
13. **Difficulty or hype is shown with an icon, not words** (PrizePicks Demon/Goblin).

---

## What we steal (rules for HUNCH)

1. **A card is one question, one health bar, and two buttons (YES / NO), each showing its payout as "x" (e.g. "1.8x").** Nothing else in the card body.
2. **One line of grey meta under the bar, at most 2 items: time left plus one social number ("2.4k in").** Volume, pool size, rules, referee details and chart only appear after a tap.
3. **Multi-outcome markets show the top 2 options plus a "+3 more" chip.** Never list every option on the feed.
4. **Feed nav is one row of chips (For You, Live, Ending Soon, plus 4-5 topics) and nothing more.** Move sort into a single "Sort" dropdown on the same row, not a second row. No sidebars on the feed.
5. **One hero slot at the top (one featured market or one featured combo), not a carousel plus banners.**
6. **Tapping YES/NO on a card does not open a new page.** It adds the pick and slides up a slip bar at the bottom ("1 pick · tap to play"). The slip bar is invisible while empty.
7. **Combos are built by tapping YES/NO on several cards; the slip bar counts them ("3 picks · 6.2x").** The combo screen is the slip itself, not a separate builder page.
8. **The slip uses stake presets (e.g. 5 / 10 / 25 / Max) with one sensible default already selected, then shows "To win X" in big type.** Typing an amount is optional. Card to placed pick: 3 taps for a single (YES, then slip, then Play), with one confirm.
9. **Payout copy is always "x" or "To win", never prices, shares, cents or AMM terms.** pm-AMM details live in a "How odds work" sheet.
10. **Mascots get one job each.** At most one mascot per card, as the small thumbnail where Polymarket puts its image. Big mascot art only on the hero, the result/win screen and empty states. Never as decoration beside data.
11. **Fonts: one plain sans (Inter or Figtree) at 12/14/16px for body, 600 weight for questions, and tabular or mono numbers for every % and x (Geist Mono, or `font-variant-numeric: tabular-nums`).** One loud display face only for the hero title and the payout number on the win screen.
12. **Colour: neutral cards; YES and NO are the only saturated colours on a card, and they match the two halves of the health bar.** Use the accent colour for one meaning only (e.g. "this is your pick").
13. **Use an icon or badge instead of a sentence for market flavour** (e.g. a flame for hot, a skull for long-shot, a robot for "referee decides"), in the PrizePicks Demon/Goblin style. At most one badge per card.
14. **The first visit gets a 1-screen interest picker (tap 3 topics) plus free starter points, then drops straight into the feed already filtered.** Manifold reported activation going from about 40% to about 70% with this. No tutorial carousel.
15. **Ship one layout and keep it.** No "classic / new view" toggle. Kalshi's flip-flopping redesign cost it a full star in ratings.

---

## Sources
- Live HTML/CSS fetched 2026-11-23: polymarket.com, limitless.exchange, myriad.markets, hedgehog.markets, predictit.org, manifold.markets, prizepicks.com, getfliff.com (Kalshi and Underdog were bot-walled; Drift timed out)
- [Avark: prediction market design patterns](https://avark.agency/learn/prediction-market-design-patterns)
- [Human Invariant: Novel interface designs for prediction markets](https://humaninvariant.substack.com/p/novel-interface-designs-for-prediction)
- [MWM: Kalshi v9.9.113 UI overhaul backlash](https://mwm.ai/articles/app-updates/kalshi-v9-9-113-ui-overhaul-feature-removal-and-chart-changes-spark-backlash-in-august-2026)
- [SportsGambler Kalshi app](https://www.sportsgambler.com/prediction-markets/kalshi/app/), [TheLines Kalshi](https://www.thelines.com/betting/sportsbook-promos/kalshi/), [Deadspin Kalshi app](https://deadspin.com/prediction-markets/kalshi/app/)
- [PrizePicks: Placing Entries](https://www.prizepicks.com/help-center/placing-entries)
- [Fox Sports: best DFS apps](https://www.foxsports.com/stories/betting/best-dfs-apps-2025-daily-fantasy-sports-platforms-reviewed), [Gambling.com Underdog](https://www.gambling.com/us/daily-fantasy/reviews/underdog), [RotoGrinders Underdog pick'em](https://rotogrinders.com/sports-betting/underdog-fantasy/pickem)
- [TheLines Fliff](https://www.thelines.com/betting/social-sportsbooks/fliff/), [TheSpike Fliff app](https://www.thespike.gg/reviews/fliff/app)
- [DeFi Rate: PredictIt new design](https://defirate.com/news/predictit-rolls-out-new-design-after-surviving-cftc-shutdown-attempt/)
- [Manifold investor update (onboarding topics, activation 40% to 70%)](https://manifoldmarkets.notion.site/Investor-update-10-6-7f4ad4f966c9456083ba43952915c2fb)
- [Decrypt: Getting started with Myriad](https://decrypt.co/294514), [tpan: Myriad review](https://tpan.substack.com/p/328-myriad-combining-news-quests)
- [Bankless: Drift BET](https://www.bankless.com/de/solanas-polymarket-challenger), [The Block: Drift BET launch](https://www.theblock.co/news/ecosystems/2024-08-19-solana-based-drift-protocol-launches-prediction-market-311888)
- [Solana Compass: Hedgehog](https://solanacompass.com/projects/hedgehog-markets)
- [CoinStats: Limitless review](https://coinstats.app/prediction-markets/apps/limitless/)
