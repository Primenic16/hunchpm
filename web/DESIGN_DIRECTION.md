# HUNCH design direction: gaming + anime, still safe for money

Written 2026-11-22. Research and options only. Nothing in `src/` has been changed. Pick a direction (or a mix) and the code session can build it.

---

## 1. Where the app is today (what we build on)

- **Base:** "Vapor Candy" theme. Dark grape background `#150b22`, panels `#211235` / `#2b1844`, lavender accent `#c6a4ff`, yellow `#fff36b` for money you win.
- **Sides:** mint `#7cf5c9` = YES, bubblegum `#ff5ea8` = NO. This is already the strongest brand asset. Every screen that shows them reads at a glance.
- **Fonts:** Bricolage Grotesque (headings + body), JetBrains Mono (numbers).
- **Game bits already in:** health bars with a white "ghost" that drains slowly (fighting-game chip damage), VS label, "BATTLE TICKET" slip with serial number and a rotated stamp, chunky pressable buttons with a 3px drop edge, category colour stripe on each card (Topps-style), duotone 24px icons, kaomoji empty states like `(・_・;)`.
- **Weak spots I'd fix in any direction:** the logo uses slanted clip shapes while everything else is rounded; a few emoji (🤖 🔗 ➕) still sit next to the custom icons; empty states are text faces rather than characters; panels all look the same weight, so the money parts (slip, payout) don't stand out from browse parts.

---

## 2. What I found

### Prediction markets and betting apps
- **Polymarket** moved its home page toward a news feed: markets shown as content cards, the full market list pushed down. A 2026 design guide calls this deliberate: it feels like a social feed, not a trading terminal. ([Avark: prediction market design patterns](https://avark.agency/learn/prediction-market-design-patterns), [Tapbit on the redesign](https://www.tapbit.com/en/news/articles/polymarket-redesigns-its-website-redefining-news-media))
- The same guide says the screen itself is where trust is won or lost: people must read odds, trust you with money and deal with a wallet on a phone, all at once. ([Avark](https://avark.agency/learn/prediction-market-design-patterns))
- **Kalshi** gets praised for one simple YES/NO layout per market. A design case study says it "feels more like a gambling app than a trading platform" and that missing info hurts trust. Lesson: clicky is fine, but show the facts (rules, who settles, fees) next to the button. ([Kalshi case study](https://medium.com/@theimaginarystation/kalshi-app-event-trading-platform-3cd96f858076), [Kalshi app](https://apps.apple.com/app/id1632713844))
- **Hyperliquid** (the crypto-native trust benchmark): near-black, one mint-teal accent, plain sans for words, monospace for numbers. HUNCH's mint YES already speaks this language, which helps. ([Hyperliquid design notes](https://www.webdesignhot.com/design.md/hyperliquid/))
- **DraftKings / Fliff / Underdog:** the fun comes from a live bet feed, groups, pools and leaderboards, not from louder colours. Underdog is praised for being minimal and a few taps per entry. A critical piece warns that heavy game hooks can feel unfair to casual players. ([Deconstructor of Fun](https://www.deconstructoroffun.com/blog/2025/08/25/features-worth-stea-borrowing-lessons-from-duolingo-tinder-draftkings-cryptocom-bereal), [Fox Sports on DFS apps](https://www.foxsports.com/stories/betting/best-dfs-apps), [McGill Daily critique](https://mcgilldaily.com/?p=66892))

### Fighting games and esports
- **Street Fighter 6:** P1 left, P2 right, each side its own colour; the bar turns yellow at 25% health to flag "critical". Capcom now sells classic HUD skins, so the HUD itself is a fan item. ([SF6 HUD wiki](https://srk.shib.live/w/Street_Fighter_6/HUD), [Health meter](https://streetfighter.fandom.com/wiki/Health_Meter), [1v1Me on classic HUDs](https://www.1v1me.com/blog/classic-hud-designs-street-fighter-6))
- **League of Legends broadcasts:** the overlay is "a match-reading system first, a branded frame second"; it must support the read, not fight it. Riot's packages use one league colour plus each team's colour. Worlds 2022 used a bold compressed font. ([LHM: good LoL overlay](https://lhm.gg/blog/what-makes-a-good-lol-broadcast-overlay), [Tendril Worlds 2022](https://behance.net/gallery/151716795/Riot-LOL-Worlds-2022), [LCS package](https://oldbrief.promax.org/article/troika-devlin-riot-lcs-broadcast-package))

### Anime games (gacha)
- **Persona 5:** the menus *are* the brand: one strong colour, no extra colours outside HP/MP. But the director admits they were "impossible to read at first", and the spin-off *Tactica* toned the type down to be readable. Lesson: style on the frame, never on the numbers. ([Siliconera](https://www.siliconera.com/what-makes-the-ui-and-menus-in-persona-games-so-good/), [GamesRadar](https://www.gamesradar.com/games/jrpg/persona-director-and-jrpg-veteran-says-the-amazing-menus-in-metaphor-refantazio-were-really-annoying-to-make-just-as-persona-5s-were-impossible-to-read-at-first), [Inverse on Tactica](https://inverse.com/gaming/persona-5-tactica-user-interface))
- **Blue Archive:** loved for very simple cel shading, clean line art and its chibi avatars, on bright, airy screens. ([Pocket Gamer retrospective](https://www.pocketgamer.com/blue-archive/retrospective), [Siliconera](https://www.siliconera.com/blue-archive-characters-are-packed-with-personality/))
- **Honkai Star Rail:** praised as cleaner and easier than Genshin; characters on the right, info on the left. ([Siliconera preview](https://www.siliconera.com/preview-honkai-star-rail-borrows-elements-from-genshin/), [HSR UX analysis](https://app.notion.com/p/Independent-Honkai-Star-Rail-Mobile-UX-Analysis-21bba50a6ad4807aa6a5e286d42bd510))
- **Zenless Zone Zero:** street-fashion look, CRT and cassette nostalgia, "slick" menus. Also criticised for too many nested busy tabs. Lesson: the vibe sells, the tab sprawl doesn't. ([RPG Site](https://www.rpgsite.net/feature/16080-zenless-zone-zero-stylish-high-engagement-romp-that-feels-bad-to-play-lazily), [Gfinity review](https://gfinityesports.com/reviews/zenless-zone-zero-review))
- **Gacha pull screens:** the reveal is the moment: dark screen, glow burst, the item lands. ([Genshin pull screen example](https://budgetpixel.com/p/67385))

### Anime brands and crypto
- **Crunchyroll's 2024 rebrand:** its own font, a tight palette (orange, black, white, taupe), textures from Japanese artists and a 7-second sound cue. Anime brand, grown-up system. ([Campaign](https://campaignlive.com/article/fresh-colours-new-fonts-inside-crunchyrolls-rebrand/1881493), [Anime News Network](https://animenewsnetwork.com/news/2024-07-18/crunchyroll-updates-branding-with-modernized-logo-font-glyphs-after-passing-14-million-subscribers/.213365)). Crunchyroll also ran a brand mascot, Crunchyroll-Hime, as a VTuber. ([Anime Corner](https://animecorner.me/overview-brand-affiliated-vtubers/))
- **Azuki:** proved anime can be a serious crypto brand ("skater meets samurai"), now with its own ANIME token. ([OpenSea interview](https://opensea.io/blog/articles/in-conversation-with-zagabond-of-azuki), [Cointelegraph](https://cointelegraph.com/magazine/azuki-founder-airdrops-anime-billion-global-fans-zagabond-nft-creator/))
- **Exchange mascots** are a trend (Gate.io's Gatsby and Blocky, Kraken Ink's mascot contest), but none are anime girls. A clean anime rival pair would stand out. ([Advertising Week on Gate.io](https://advertisingweek.com/meet-gatsby-and-blocky-gate-ios-new-mascots), [CoinGape on Ink](https://coingape.com/brandtalk/pulse/krakens-l2-ink-seeks-mascot-name-as-the-trend-grows-among-web3-brands))
- **Animecoin's mascot Anico** was picked after polling anime fans. Worth doing a quick CT poll on our two mascots. ([Behance](https://www.behance.net/gallery/65437453/Anico-%28Animecoin-Mascot%29))

### Retro console menus
- Y2K / Frutiger Aero (glossy buttons, chrome edges, bubbles) is back on the web as a reaction to plain corporate design. Fun in small doses; risky as a whole look for a money app. ([Webflow on Y2K](https://webflow.com/blog/y2k-aesthetic), [DaisyUI retro trends](https://trends.daisyui.com/retro-nostalgic-ui/))

### The 6 rules I took from all of this
1. **Style on the frame, plain on the numbers.** Prices, payouts, fees and balances always in clean mono, never skewed, never glowing text. (Persona lesson.)
2. **Two colours own the meaning.** Mint = YES, pink = NO, yellow = money you win. Nothing else uses them. (Persona, SF6, Riot.)
3. **The fun is in moments, not on every pixel.** Locking a bet, a market settling, a win. Browse screens stay calm. (Gacha pulls, Underdog.)
4. **Show the facts next to the button.** Who settles it, the fee, when it ends. (Kalshi critique, Avark.)
5. **Characters bring the anime, not stickers.** Two real mascots beat 40 emoji. (Blue Archive, Crunchyroll.)
6. **Fewer tabs, not more.** (ZZZ critique.)

---

## 3. Three directions

### Direction A: "ARENA BROADCAST" (fighting-game + esports TV)

*Every market is a live match on a broadcast. Think a fighting game's top bar crossed with a tournament stream overlay.*

- **Palette**
  - Background: deeper, near-black grape `#0e0718`, panels `#1a0f2b` / `#241640`, lines `#382357`.
  - YES `#7cf5c9` (P1, left), NO `#ff5ea8` (P2, right). Same as today.
  - "Critical" yellow `#fff36b` when a side drops under 25% (the SF6 trick) and for payouts.
  - Broadcast white `#ffffff` for score plates; lavender `#c6a4ff` only for your level/XP.
- **Type**
  - Headings and HUD labels: **Barlow Condensed** 700/800, upper case, wide letter spacing (the compressed esports look).
  - Body: keep **Bricolage Grotesque** (or switch to Inter for calmer reading).
  - Numbers: keep **JetBrains Mono**, tabular.
- **Cards**: each market card is a "match card": top strip is a mini broadcast bar (category name left, round timer right in a white plate), the two health bars face each other with a round VS badge in the middle, the YES name plate sits left in mint, NO plate right in pink. Category colour stripe stays.
- **Buttons**: keep the pressable 3px-edge buttons; YES/NO buttons become "P1 / P2 select" plates with the price in mono on the right. Rounded corners, no cut corners.
- **HUD treatments**: big top-of-card health bars with the existing white ghost drain; a "LIVE" red dot + viewer-style count of bettors; lower-third toasts ("@anon just took NO · 40 coins") sliding in from the left like stream alerts; a "ROUND 2" style label when odds swing more than 10% in an hour.
- **Motion**: health bars drain with the ghost (keep), "FIGHT!" screen flash for 0.4s when your ticket locks, a KO stamp when a market settles, lower thirds slide in 200ms and out after 4s. All motion off with reduced-motion.
- **Keep from today**: YES/NO colours, health bars + ghost, VS, battle ticket + stamp, pressable buttons, Topps category stripe, duotone icons, JetBrains Mono.
- **Trust level**: high. Broadcast graphics are built to be read fast. Money numbers stay plain.
- **Mascots**: Haiko and Iiena become the two "corner" characters: small busts beside the YES/NO name plates on the market page, full art on the win/loss screen.

### Direction B: "GACHA SPLASH" (Honkai Star Rail / Blue Archive card-collecting)

*Markets are collectible cards, a locked bet is a "pull", and the two mascots front the whole app like a gacha game's home screen.*

- **Palette**
  - Two-tone: dark grape `#150b22` app shell, but bet slips and share cards turn **pearl white** `#f7f3ff` with grape text (like Blue Archive's bright panels). It makes the money screen feel like a clean receipt.
  - YES mint and NO pink stay; add soft gradients mint→sky `#3de0ff` and pink→lavender for card frames.
  - Thin gold line `#e8c66a` for big markets (by volume), used only as a border, never as a reward signal.
- **Type**
  - Headings: **M PLUS Rounded 1c** 800 (soft, rounded, very anime).
  - Small Japanese labels as decoration only: `はい` (YES) / `いいえ` (NO), `決着` (settled). Never the only label.
  - Numbers: JetBrains Mono.
- **Cards**: tall cards with a frame gradient in the category colour, a subtle shine sweep on hover, the market image as a "character portrait" area at the top, health bars at the bottom. Big markets get the thin gold frame.
- **Buttons**: soft pill buttons with a gentle inner highlight (Star Rail style), YES/NO pills fill with their colour.
- **HUD treatments**: home screen with Haiko and Iiena standing behind the hero section like a gacha lobby; a "pull" reveal when a bet locks: screen dims, a glow burst in the side's colour, the battle ticket flips in. Settled markets show a result card that drops in like a rare pull.
- **Motion**: card shine on hover, 1.2s pull reveal on lock-in (skippable on tap), idle breathing on the mascots (subtle 2px float).
- **Keep from today**: YES/NO colours, battle ticket (it becomes the "pulled card"), health bars, kaomoji in small places, duotone icons.
- **Trust level**: medium. The most anime and the most shareable, but "pull" language and reveal animations sit closest to gambling cues, which critics already flag in Kalshi. Needs care: the reveal must never hide the price or fee.
- **Mascots**: front and centre: lobby art, every empty state, the pull reveal.

### Direction C: "CLEAN TERMINAL, ANIME MOMENTS" (Hyperliquid base, anime only at key moments)

*Looks like a serious trading app 90% of the time. The anime shows up only when something happens: empty states, win, loss, share slips, loading.*

- **Palette**
  - Near-black `#0b0910`, panels `#15121d`, lines `#26202f`. Purple pulled way back.
  - Mint YES and pink NO are the only strong colours; yellow only on payouts.
- **Type**
  - Words: **Inter** or **Geist** 500/600.
  - Numbers: JetBrains Mono everywhere a number appears.
  - One display font only for moments (win screen, share slip): Barlow Condensed italic 800.
- **Cards**: flat, dense, 12px corners, one thin probability bar instead of two health bars, volume and end time in mono. Very Polymarket/Hyperliquid.
- **Buttons**: flat filled YES/NO buttons, no drop edge, crisp hover.
- **HUD treatments**: almost none on browse screens. On a settled bet: a full-width result screen with Haiko or Iiena, the payout in big mono and a share button.
- **Motion**: minimal: number tick-ups, a 150ms fade. The win screen is the only big animation.
- **Keep from today**: YES/NO colours, battle ticket on the share slip only, icons, mono numbers.
- **Trust level**: highest. But it gives up most of what makes HUNCH different. CT would see "another Polymarket clone with an anime girl on the 404 page."

---

## 4. Side-by-side

| | A: Arena Broadcast | B: Gacha Splash | C: Clean Terminal |
|---|---|---|---|
| Reads "gaming" to CT | strong | strong | weak |
| Reads "anime" to CT | medium (via mascots) | very strong | weak to medium |
| Feels safe for money | high | medium | highest |
| Fits what's already built | best (health bars, VS, tickets are already broadcast-style) | good | weak (removes a lot) |
| Build effort | medium | high (lobby art, reveal) | low to medium |
| Shareable moments | KO stamp, lower thirds | pull reveals, lobby art | win screen only |

---

## 5. My recommendation

**Go with A, "Arena Broadcast", and borrow two things from B.**

Why:
- The app is already halfway there: health bars with chip damage, VS, battle tickets and KO stamps are fighting-game language. A finishes that idea instead of starting over.
- Broadcast graphics are designed to be read in a split second, so the trust side comes for free, as long as we follow rule 1 (plain mono numbers, facts beside the button).
- The anime comes from the two mascots, not from decorating every panel. That keeps it grown-up.

Borrow from B:
1. **Pearl-white bet slip** for the moment money is on the line: the brightest, calmest panel in the app, like a printed receipt.
2. **Mascot lobby moments**: Haiko and Iiena on the home hero and on win/loss screens.

Skip from B: the "pull" language and gold rarity frames (too close to gambling cues).

First things to fix whatever you pick: swap the remaining emoji for icons, make the logo's corners match the rounded system, and replace kaomoji empty states with the mascots.

Mascot art and character sheets: `brand/mascots/` (see `brand/mascots/CHARACTERS.md`).
