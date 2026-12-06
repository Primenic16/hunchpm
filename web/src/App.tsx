import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Keypair, PublicKey } from "@solana/web3.js";
import {
  type LiveMarket, type Cat, loadBurner, resetBurner, signingClient, getBalances, fundWallet,
  loadMarkets, positions, quoteBuy, solscanTx, solscanAcct, mainnetPulse,
  type WorldItem, type WorldPage, worldAsMarket, loadWorld, openWorldMarket,
} from "./solana";
import { sfx } from "./sfx";
import { BRAND } from "./brand";
import { LogoMark } from "./LogoMark";
import { type BetRecord, saveBet, loadBets, markCashedOut } from "./bets";
import { ShareSlip } from "./ShareSlip";
import { NbaCourt } from "./NbaCourt";
import { ComboBar, ComboSlip } from "./Combo";
import { ResearchPanel } from "./Research";
import { SlipTalk } from "./Talk";
import { LeaderboardPanel, claimCoins, recordTrade } from "./Leaderboard";
import { IcWallet, IcCoin, IcGift, IcFlame, IcSwords, IcTrophy, IcBets, IcHome, IcGear } from "./Icons";
import { FeedPanel, ChallengePanel, ChallengeComposer, type ChallengeDraft } from "./Social";
import { leagueLabel } from "./SideNav";
import { MarketMenu, GameRow, QRow, LiveTiles, SlipEmpty, buildRows, dayLabel, type Row, type Sel, type MenuNav } from "./Board";
import { burnerSigner, useExternalSigner, useWallet } from "./wallet";
import { ConnectModal } from "./ConnectModal";
import { XButton, useXAccount } from "./XConnect";
import { type ComboLeg, type ComboTicket, legFrom, loadCart, saveCart, loadCombos, quoteCombo, MAX_LEGS } from "./comboApi";
import type { SlipData, SlipStatus } from "./slipCard";
import { StatsView } from "./Stats";
import { MascotPop, announceLoss } from "./Mascot";
import { type Prefs, type Topic, TOPICS, DEFAULT_PREFS, topicOf, loadPrefs, savePrefs, pushPrefs, pullPrefs } from "./prefs";
import { Survey, SettingsMenu } from "./Onboard";
import { HunchCheck, HunchScore, TiltGuard, CoolOff, HunchNews, tiltOf, useCoolOff, type Tilt } from "./Hunch";

// ---------------- helpers ----------------
const CATS: Record<Cat, { label: string; icon: string; tag: string; color: string }> = {
  PULSE: { label: "PULSE", icon: "⚡", tag: "live chain", color: "var(--lime)" },
  DEV: { label: "DEV", icon: "🛠️", tag: "github", color: "var(--sky)" },
  META: { label: "META", icon: "🏆", tag: "this hackathon", color: "var(--sun)" },
  WORLD: { label: "WORLD", icon: "🌍", tag: "everything else", color: "var(--violet)" },
  TROLL: { label: "TROLL", icon: "🧌", tag: "for the memes", color: "var(--no)" },
};
/** One section per sport, in the order fans look for them. Keys match the server's sportOf(). */
const SPORTS: { key: string; label: string; icon: string }[] = [
  { key: "NBA", label: "NBA", icon: "🏀" }, { key: "NFL", label: "NFL", icon: "🏈" },
  { key: "SOCCER", label: "Soccer", icon: "⚽" }, { key: "NCAAF", label: "College Football", icon: "🏟️" },
  { key: "NCAAB", label: "College Hoops", icon: "🎓" }, { key: "NHL", label: "NHL", icon: "🏒" },
  { key: "MLB", label: "MLB", icon: "⚾" }, { key: "UFC", label: "UFC & Boxing", icon: "🥊" },
  { key: "TENNIS", label: "Tennis", icon: "🎾" }, { key: "F1", label: "F1", icon: "🏎️" },
  { key: "GOLF", label: "Golf", icon: "⛳" }, { key: "CRICKET", label: "Cricket", icon: "🏏" },
  { key: "BASKETBALL", label: "World Hoops", icon: "🌐" }, { key: "HOCKEY", label: "World Hockey", icon: "🥅" },
  { key: "TABLE TENNIS", label: "Table Tennis", icon: "🏓" }, { key: "CS2", label: "CS2", icon: "💣" },
  { key: "VALORANT", label: "Valorant", icon: "🎯" }, { key: "DOTA2", label: "Dota 2", icon: "🐉" },
  { key: "LOL", label: "League", icon: "🧙" }, { key: "ESPORTS", label: "More Esports", icon: "🎮" },
  { key: "OTHER SPORTS", label: "Other", icon: "🏅" },
];
const sportInfo = (k?: string | null) => SPORTS.find((s) => s.key === k);
const PAGE = 24;
/** Name of a side: the real names for "A vs B" markets, YES / NO otherwise. */
function sideName(m: { sides?: [string, string] }, side: "yes" | "no", short = false) {
  const s = m.sides;
  const n = s && !(s[0] === "Yes" && s[1] === "No") ? s[side === "yes" ? 0 : 1] : side.toUpperCase();
  return short && n.length > 14 ? n.slice(0, 13) + "…" : n;
}
const compact = (n: number) => n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`;
const fmt = (n: number, d = 2) => n.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (p: number) => `${Math.round(p * 100)}%`;
const pctNo = (p: number) => `${100 - Math.round(p * 100)}%`;
function clock(secs: number) {
  if (secs <= 0) return "BELL!";
  const d = Math.floor(secs / 86400), h = Math.floor((secs % 86400) / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
function referee(m: LiveMarket) {
  const t = m.truth;
  switch (t.kind) {
    case "tps_window": case "slot_by": case "prio_fee": return "Solana mainnet RPC";
    case "gh_release": case "gh_stars": return `GitHub · ${t.repo}`;
    case "hack_count": return "hackathons.solana.com";
    case "polymarket": return "Polymarket final result";
    default: return "public data";
  }
}
function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => { const i = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000); return () => clearInterval(i); }, []);
  return now;
}

// XP lives in the browser: a per-player convenience, not money.
const XP_KEY = "hunch-xp-v1";
const levelOf = (xp: number) => Math.floor(Math.sqrt(xp / 80)) + 1;
const xpFor = (lvl: number) => (lvl - 1) ** 2 * 80;
const RANKS = ["Rookie", "Degen", "Oracle-in-training", "Chart Whisperer", "Alpha Caller", "Chain Seer", "Final Boss"];
const rankOf = (lvl: number) => RANKS[Math.min(RANKS.length - 1, Math.floor((lvl - 1) / 2))];

type Toast ={ id: number; kind: "good" | "bad" | "xp"; text: string; link?: string };
type Pos = Record<string, { yes: number; no: number }>;
type ViewFilter = "ALL" | Cat | "SETTLED" | "SPORTS" | "NBA" | "FORYOU" | "HUNCH" | "LIVE" | "ENDING";
/** Wide screens dock the bet slip in a right column; narrower ones slide it up as a sheet. */
function useMedia(q: string) {
  const [on, setOn] = useState(() => typeof matchMedia !== "undefined" && matchMedia(q).matches);
  useEffect(() => { const mq = matchMedia(q); const f = () => setOn(mq.matches); mq.addEventListener("change", f); return () => mq.removeEventListener("change", f); }, [q]);
  return on;
}
const FY_STEP = 8; // "For you": markets per topic per page
const WORLD_VIEWS = new Set<string>(["WORLD", "ALL", "SPORTS", "LIVE", "ENDING"]); // views paged from /api/world

// ---------------- app ----------------
export default function App() {
  const now = useNow();
  const [kp, setKp] = useState<Keypair>(() => loadBurner());
  const ext = useExternalSigner();
  const { disconnect } = useWallet();
  const signer = useMemo(() => ext ?? burnerSigner(kp), [ext, kp]); // the player's own wallet if connected, else the test wallet
  const me = signer.publicKey;
  const client = useMemo(() => signingClient(signer), [signer]);
  const [connectOpen, setConnectOpen] = useState(false);
  const xacc = useXAccount(me.toBase58());
  const signedIn = signer.kind === "external" || !!xacc.x;
  const setPrefs = useCallback((p: Prefs) => {
    setPrefsState(p); savePrefs(p);
    if (signedIn) pushPrefs(me.toBase58(), p);
  }, [signedIn, me]);
  // signed in on a fresh browser: take the account's copy and skip the survey; signed in with only a local copy: upload it
  useEffect(() => {
    if (!signedIn) return;
    const w = me.toBase58();
    pullPrefs(w).then((acct) => {
      const local = loadPrefs();
      if (acct && !local) { setPrefsState(acct); savePrefs(acct); setSurveyOpen(false); setFilter(acct.topics.length ? "FORYOU" : "ALL"); }
      else if (!acct && local) pushPrefs(w, local);
    });
  }, [signedIn, me]);
  const [bal, setBal] = useState<{ sol: number; usdc: number } | null>(null);
  const [funding, setFunding] = useState(false);
  const [markets, setMarkets] = useState<LiveMarket[] | null>(null);
  const [builder, setBuilder] = useState<string | null>(null);
  const [pos, setPos] = useState<Pos>({});
  // what the first-open survey said (topics, quick/deep, simple/detailed); null on disk = survey not answered yet
  const [prefs, setPrefsState] = useState<Prefs>(() => loadPrefs() ?? DEFAULT_PREFS);
  const [surveyOpen, setSurveyOpen] = useState(() => loadPrefs() === null && !new URLSearchParams(location.search).get("c"));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const detailed = prefs.density === "detailed";
  const home = (p: Prefs = prefs) => (p.topics.length ? "FORYOU" : "ALL") as ViewFilter;
  const [filter, setFilter] = useState<ViewFilter>(() => ((loadPrefs()?.topics.length ?? 0) > 0 ? "FORYOU" : "ALL"));
  const [sport, setSport] = useState("ALL");
  const [sportCounts, setSportCounts] = useState<Record<string, number>>({});
  const [league, setLeague] = useState("");
  const [leagueCounts, setLeagueCounts] = useState<Record<string, Record<string, number>>>({});
  const [tagCounts, setTagCounts] = useState<Record<string, number>>({});
  const [world, setWorld] = useState<WorldItem[] | null>(null);
  const [worldTotal, setWorldTotal] = useState(0);
  const [, setWorldEverything] = useState(0);
  const [worldBusy, setWorldBusy] = useState(false);
  const [wtag, setWtag] = useState("ALL");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const worldReq = useRef(0);
  const [slip, setSlip] = useState<{ m: LiveMarket; side: "yes" | "no" } | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [cart, setCart] = useState<ComboLeg[]>(loadCart);
  const [comboOpen, setComboOpen] = useState(false);
  const [research, setResearch] = useState<LiveMarket | null>(null);
  const [researchSide, setResearchSide] = useState<"yes" | "no">("yes");
  const [boardOpen, setBoardOpen] = useState(false);
  const [feedOpen, setFeedOpen] = useState(false);
  const [chOpen, setChOpen] = useState<{ focus: string | null } | null>(() => { const c = new URLSearchParams(location.search).get("c"); return c ? { focus: c } : null; });
  const [chDraft, setChDraft] = useState<(ChallengeDraft & { m: LiveMarket }) | null>(null);
  const [chCount, setChCount] = useState(0);
  useEffect(() => saveCart(cart), [cart]);
  // the combo pill shows the server's fair prices (thin HUNCH pools can sit far off the real odds)
  const cartKey = cart.map((l) => l.key + l.side).join("|");
  useEffect(() => {
    if (cart.length < 2) return;
    quoteCombo(cart).then((q) => setCart((c) => c.map((l) => ({ ...l, price: q.legs.find((x) => x.key === l.key)?.price ?? l.price })))).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey]);
  const [share, setShare] = useState<Omit<SlipData, "handle"> | null>(null);
  const [shareFx, setShareFx] = useState(false); // true only right after placing a bet (not when re-sharing an old one)
  useEffect(() => { // dev only (removed from the live build): window.__hunchFx() plays the fresh-bet slip animation without a real bet
    if (!import.meta.env.DEV) return;
    (window as any).__hunchFx = () => { setShareFx(true); setShare({ q: "Grizzlies vs. Hornets", cat: "WORLD", sideLabel: "Grizzlies", side: "yes", odds: 0.57, stake: 10, tickets: 17.4, status: "OPEN" as SlipStatus, at: Date.now(), sig: "devdemo000000000", hunch: 0.68 }); };
  }, []);
  const [betsTick, setBetsTick] = useState(0);
  const [muted, setMuted] = useState(sfx.isMuted());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [xp, setXp] = useState(() => { try { return Number(localStorage.getItem(XP_KEY) || 0); } catch { return 0; } });
  const [pulse, setPulse] = useState<{ tps: number; slot: number; slotMs: number; fee: number } | null>(null);

  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((x) => [...x, { ...t, id }]);
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 5200);
  }, []);

  /** Put a pick in the combo. Same market again = switch side; one pick per game. */
  const addLeg = useCallback((m: LiveMarket, side: "yes" | "no") => {
    const leg = legFrom(m, side, sideName(m, side, true));
    setCart((c) => {
      const same = c.find((x) => x.key === leg.key);
      if (same) { toast({ kind: "good", text: `Combo pick switched to ${leg.sideLabel}` }); return c.map((x) => (x.key === leg.key ? leg : x)); }
      if (c.some((x) => x.event === leg.event)) { sfx.error(); toast({ kind: "bad", text: "Only one pick per game in a combo" }); return c; }
      if (c.length >= MAX_LEGS) { sfx.error(); toast({ kind: "bad", text: `A combo holds ${MAX_LEGS} picks max` }); return c; }
      sfx.coin();
      toast({ kind: "good", text: `🔗 Added ${leg.sideLabel} to your combo · ${c.length + 1} pick${c.length ? "s" : ""}` });
      return [...c, leg];
    });
  }, [toast]);

  /** Make sure a market has a real pm-AMM pool (WORLD markets open on first use); returns its address. */
  const ensurePool = useCallback(async (m: LiveMarket) => {
    if (m.pda) return m.pda;
    if (!m.polyId) throw new Error("This market can't be opened");
    const meta = await openWorldMarket(m.polyId);
    const r = await loadMarkets();
    setMarkets(r.markets);
    return meta.pda;
  }, []);
  const openChallenge = useCallback((m: LiveMarket, side: "yes" | "no", to?: string) => {
    setChDraft({ m, pda: m.pda, polyId: m.polyId, q: m.q, sides: [sideName(m, "yes", true), sideName(m, "no", true)], side, to });
  }, []);
  const sideNamesOf = useCallback((pda: string): [string, string] | null => {
    const m = markets?.find((x) => x.pda === pda);
    return m ? [sideName(m, "yes", true), sideName(m, "no", true)] : null;
  }, [markets]);
  // open challenges waiting on me (badge on the ⚔️ button)
  useEffect(() => {
    const w = me.toBase58();
    const load = () => fetch(`/api/challenges?wallet=${w}`).then((r) => r.json()).then((j) => {
      const n = (j.mine ?? []).filter((c: any) => (c.status === "OPEN" && c.to === w) || (c.status === "SETTLED" && c.winner === w)).length;
      setChCount(n);
    }).catch(() => {});
    load(); const t = setInterval(load, 90_000); return () => clearInterval(t);
  }, [me]);

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const x = q.get("x");
    if (!x) return;
    const h = q.get("handle");
    if (x === "linked") { sfx.levelUp(); toast({ kind: "good", text: `𝕏 Linked @${h}. Your points now count for the $1,000.` }); xacc.reload(); }
    else if (x === "taken") toast({ kind: "bad", text: `@${h} is already linked to another wallet` });
    else if (x === "cancelled") toast({ kind: "bad", text: "X sign-in cancelled" });
    else toast({ kind: "bad", text: `X sign-in failed${q.get("why") ? `: ${q.get("why")}` : ""}` });
    history.replaceState(null, "", location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const gainXp = useCallback((amount: number) => {
    setXp((old) => {
      const next = old + amount;
      try { localStorage.setItem(XP_KEY, String(next)); } catch {}
      if (levelOf(next) > levelOf(old)) { setTimeout(() => { sfx.levelUp(); toast({ kind: "xp", text: `LEVEL UP! You are now Lv.${levelOf(next)} · ${rankOf(levelOf(next))}` }); }, 600); }
      return next;
    });
  }, [toast]);

  const refreshBal = useCallback(async () => setBal(await getBalances(me).catch(() => null)), [me.toBase58()]);
  const refreshMarkets = useCallback(async () => {
    const r = await loadMarkets().catch(() => ({ builder: null, markets: [] as LiveMarket[] }));
    setMarkets(r.markets); setBuilder(r.builder);
    if (r.markets.length) setPos(await positions(me, r.markets).catch(() => ({})));
  }, [me.toBase58()]);

  // first load: balances, auto-fund an empty burner, markets
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const b = await getBalances(me).catch(() => null);
      if (cancelled) return;
      setBal(b);
      if (b && (b.usdc < 5 || b.sol < 0.002)) {
        setFunding(true);
        let note: string | null = null;
        try { await claimCoins(me.toBase58()); } catch (e: any) { note = b.sol < 0.002 ? await fundWallet(me) : null; if (!/Already claimed/.test(e.message)) note = note ?? e.message; }
        if (!cancelled) { setFunding(false); await refreshBal(); if (note) toast({ kind: "bad", text: `Top-up: ${note}` }); }
      }
    })();
    refreshMarkets();
    return () => { cancelled = true; };
  }, [me.toBase58(), refreshBal, refreshMarkets, toast]);

  useEffect(() => { const i = setInterval(refreshMarkets, 60_000); return () => clearInterval(i); }, [refreshMarkets]);
  // WORLD board: the server holds every open market; we page through it 24 at a time
  const fetchWorldPage = useCallback(async (offset: number) => {
    const id = ++worldReq.current;
    setWorldBusy(true);
    const r = await loadWorld({ tag: filter === "WORLD" ? wtag : "ALL", sport: filter === "SPORTS" ? sport : "", league: filter === "SPORTS" ? league : "", q: search.trim(), offset,
      games: filter === "LIVE", sort: filter === "ENDING" ? "end" : undefined, limit: filter === "LIVE" || filter === "SPORTS" ? 40 : 24 }).catch(() => ({ items: [], total: 0, everything: 0, sports: {} }) as WorldPage);
    if (id !== worldReq.current) return;
    setWorld((old) => {
      if (offset === 0) return r.items;
      const have = new Set((old ?? []).map((i) => i.polyId));
      return [...(old ?? []), ...r.items.filter((i) => !have.has(i.polyId))];
    });
    setWorldTotal(r.total); setWorldEverything(r.everything); setSportCounts(r.sports ?? {}); setLeagueCounts(r.leagues ?? {}); setTagCounts(r.tags ?? {}); setWorldBusy(false);
  }, [filter, wtag, sport, league, search]);
  useEffect(() => {
    if (!WORLD_VIEWS.has(filter)) return;
    setWorld(null);
    const t = setTimeout(() => fetchWorldPage(0), search ? 300 : 0);
    return () => clearTimeout(t);
  }, [filter, wtag, sport, league, search, fetchWorldPage]);
  useEffect(() => setLimit(PAGE), [filter, wtag, sport, league, search]);
  // "For you": each picked topic's hottest markets, dealt in turn (the order the player picked them)
  const [forYou, setForYou] = useState<WorldItem[] | null>(null);
  const [fyN, setFyN] = useState(FY_STEP);
  const [fyTotal, setFyTotal] = useState(0);
  const topicKey = prefs.topics.join(",");
  useEffect(() => { setForYou(null); setFyN(FY_STEP); }, [topicKey]);
  useEffect(() => {
    if (filter !== "FORYOU") return;
    let dead = false;
    const tops = prefs.topics.map(topicOf).filter((t) => t.world);
    setWorldBusy(true);
    Promise.all(tops.map((t) => loadWorld({ tag: t.world!.tag, sport: t.world!.sport ?? "", q: "", offset: 0, limit: fyN })
      .catch(() => ({ items: [], total: 0, everything: 0, sports: {} }) as WorldPage))).then((pages) => {
      if (dead) return;
      const out: WorldItem[] = [], seen = new Set<string>();
      for (let i = 0; i < fyN; i++) for (const pg of pages) { const it = pg.items[i]; if (it && !seen.has(it.polyId)) { seen.add(it.polyId); out.push(it); } }
      setForYou(out); setFyTotal(pages.reduce((a, pg) => a + Math.min(pg.total, 500), 0)); setWorldBusy(false);
    });
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, topicKey, fyN]);
  // left sidebar: jump anywhere (sport → league, world tag, our own markets) in one click
  const goNav = (n: Partial<MenuNav>) => {
    if (n.sport !== undefined) setSport(n.sport);
    if (n.league !== undefined) setLeague(n.league);
    if (n.wtag !== undefined) setWtag(n.wtag);
    if (n.filter) setFilter(n.filter as typeof filter);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  useEffect(() => {
    const go = () => mainnetPulse().then(setPulse).catch(() => {});
    go(); const i = setInterval(go, 60_000); return () => clearInterval(i);
  }, []);
  // "Live & up next" tiles on home: the busiest matches that are live or start within 36 h (refreshed every 5 min)
  const [upNext, setUpNext] = useState<WorldItem[]>([]);
  useEffect(() => {
    const go = () => loadWorld({ tag: "ALL", q: "", offset: 0, limit: 24, games: true }).then((r) => {
      setUpNext(r.items);
      if (r.sports) setSportCounts(r.sports); // menu counts are for every open market, whatever view is showing
      if (r.leagues) setLeagueCounts(r.leagues);
      if (r.tags) setTagCounts(r.tags);
    }).catch(() => {});
    go(); const i = setInterval(go, 300_000); return () => clearInterval(i);
  }, []);
  const wide = useMedia("(min-width: 1180px)");
  const [drawer, setDrawer] = useState(false);

  const topUp = async () => {
    sfx.click(); setFunding(true);
    try {
      const r = await claimCoins(me.toBase58());
      await refreshBal();
      const got = [r.sol ? `${r.sol} SOL` : "", r.usdc ? `$${fmt(r.usdc, 0)} test USDC` : ""].filter(Boolean).join(" + ");
      sfx.coin(); toast({ kind: "good", text: got ? `🎁 Claimed ${got}!` : "You're already stocked up." });
      if (r.note) toast({ kind: "bad", text: `USDC faucet: ${r.note}` });
    } catch (e: any) {
      // already claimed today: still make sure the wallet can pay fees
      const note = gasLow ? await fundWallet(me) : null;
      await refreshBal();
      sfx.error(); toast({ kind: "bad", text: note ?? String(e?.message ?? e) });
    }
    setFunding(false);
  };

  // our own markets first (soonest bell first), then the world board by volume
  const all = markets ?? [];
  const openedWorld = new Map(all.filter((m) => m.truth.kind === "polymarket").map((m) => [m.truth.polyId, m]));
  const worldSrc = filter === "FORYOU" ? forYou : world;
  const worldCards: LiveMarket[] = (worldSrc ?? []).map((w) => {
    const live = openedWorld.get(w.polyId);
    return live ? { ...live, vol24: w.vol24, image: live.image ?? w.image, kickoff: w.kind === "game" ? w.start || 0 : 0 } : worldAsMarket(w);
  });
  const isOpen = (m: LiveMarket) => !(m.onchainResolved || m.resolved) && m.endTs > now - 3600;
  const originals = all.filter((m) => m.cat !== "WORLD" && isOpen(m)).sort((a, b) => a.endTs - b.endTs);
  const needle = search.trim().toLowerCase();
  const worldShown = worldCards.filter(isOpen); // already filtered + paged by the server
  const ownMatches = originals.filter((m) => !needle || `${m.q} ${m.blurb}`.toLowerCase().includes(needle));
  const paged = WORLD_VIEWS.has(filter) || filter === "FORYOU";
  const fullList: LiveMarket[] =
    filter === "SETTLED" ? all.filter((m) => m.onchainResolved || m.resolved).sort((a, b) => b.endTs - a.endTs)
    : filter === "WORLD" || filter === "SPORTS" || filter === "LIVE" || filter === "ENDING" ? worldShown
    : filter === "ALL" ? [...ownMatches, ...worldShown]
    : filter === "FORYOU" ? [...(prefs.topics.includes("HUNCH") ? ownMatches : []), ...worldShown]
    : filter === "HUNCH" ? ownMatches
    : originals.filter((m) => m.cat === filter);
  const shown = paged ? fullList : fullList.slice(0, limit);
  const moreLeft = filter === "FORYOU" ? Math.max(0, fyTotal - (forYou?.length ?? 0)) : paged ? Math.max(0, worldTotal - (world?.length ?? 0)) : fullList.length - shown.length;
  const loadingList = markets === null || (WORLD_VIEWS.has(filter) && filter !== "ALL" && world === null) || (filter === "FORYOU" && forYou === null);

  // a world/NBA item as a bettable market: the live pool if it is open, else "opens on first bet"
  const asMarket = (w: WorldItem): LiveMarket => {
    const live = openedWorld.get(w.polyId);
    return live ? { ...live, sides: live.sides ?? w.sides } : worldAsMarket(w);
  };
  // rows: matches first (one row per game, logos + team colours), then yes/no questions; our own markets join the questions
  const priced = (w: WorldItem): WorldItem => { const live = openedWorld.get(w.polyId); return live ? { ...w, price: live.price } : w; };
  const worldOpenItems = paged ? (worldSrc ?? []).filter((w) => w.endTs > now - 3600).map(priced) : [];
  const rows: Row[] = buildRows(worldOpenItems);
  const gameRows = rows.filter((r): r is Extract<Row, { k: "vs" | "three" }> => r.k !== "q").sort((a, b) => (a.start || 9e9) - (b.start || 9e9)); // live first, then by kick-off
  const worldQs = rows.filter((r): r is Extract<Row, { k: "q" }> => r.k === "q").map((r) => asMarket(r.w));
  const ownShown = paged ? (filter === "ALL" || (filter === "FORYOU" && prefs.topics.includes("HUNCH")) ? ownMatches : []) : shown;
  const questions: LiveMarket[] = [...ownShown, ...worldQs];
  const isHome = filter === "ALL" || filter === "FORYOU";
  const tileRows = (buildRows(upNext.map(priced)).filter((r) => r.k !== "q") as Extract<Row, { k: "vs" | "three" }>[]).slice(0, 3);
  const midOf = (m: LiveMarket) => m.polyId || m.truth?.polyId || m.pda || m.key;
  const sel: Sel = slip ? { id: midOf(slip.m), side: slip.side } : null;
  const pickWorld = (w: WorldItem, side: "yes" | "no") => { sfx.chip(); setSlip({ m: asMarket(w), side }); }; // not sfx.pick: its mascot pop-up covered the slip, and the slip has Haiko/Iiena already
  const byDay: [string, typeof gameRows][] = [];
  for (const r of gameRows) { const d = dayLabel(r.start, now); const last = byDay[byDay.length - 1]; if (last && last[0] === d) last[1].push(r); else byDay.push([d, [r]]); }
  const menuNav: MenuNav = { filter, sport, league, wtag };
  const goMenu = (n: Partial<MenuNav>) => { goNav(n); setDrawer(false); };

  const lvl = levelOf(xp);
  const lvlPct = (xp - xpFor(lvl)) / (xpFor(lvl + 1) - xpFor(lvl));
  const bagCount = Object.values(pos).filter((p) => p.yes > 0.0001 || p.no > 0.0001).length;
  const gasLow = bal !== null && bal.sol < 0.002;
  const needCoins = bal !== null && (bal.usdc < 25 || gasLow); // Simple mode only shows Claim when it's needed
  // nav chips: For you (or All), then the player's topics in their order; the rest sit behind "More"
  const topicOn = (t: Topic) => filter === t.nav.filter && (t.nav.sport === undefined || sport === t.nav.sport) && (t.nav.wtag === undefined || wtag === t.nav.wtag);
  const goTopic = (t: Topic) => {
    sfx.click();
    setFilter(t.nav.filter as ViewFilter);
    if (t.nav.sport !== undefined) setSport(t.nav.sport);
    if (t.nav.league !== undefined) setLeague(t.nav.league);
    if (t.nav.wtag !== undefined) setWtag(t.nav.wtag);
  };
  const picked = prefs.topics.map(topicOf);
  const others = TOPICS.filter((t) => !prefs.topics.includes(t.key));
  const viewTitle = filter === "FORYOU" ? "✦ For you" : filter === "HUNCH" ? "🤖 HUNCH originals" : filter === "ALL" ? "🔥 Trending" : filter === "LIVE" ? "Live & up next" : filter === "ENDING" ? "⏳ Ending soon" : filter === "NBA" ? "🏀 NBA court" : filter === "SETTLED" ? "✅ Settled" : filter === "SPORTS" ? (sport === "ALL" ? "🏆 All sports" : `${sportInfo(sport)?.icon ?? ""} ${leagueLabel(sport, league) ?? sportInfo(sport)?.label ?? sport}`) : filter === "WORLD" ? `🌍 ${wtag === "ALL" ? "World" : wtag.charAt(0) + wtag.slice(1).toLowerCase()}` : `${CATS[filter].icon} ${CATS[filter].label}`;
  const finishSurvey = (p: Prefs) => { setPrefs(p); setSurveyOpen(false); setFilter(home(p)); window.scrollTo({ top: 0 }); };

  const myBets = useMemo(() => loadBets(me.toBase58()), [me, betsTick]);
  const statusOfBet = useCallback((b: BetRecord) => betStatus(b, markets?.find((x) => x.pda === b.pda)), [markets]);
  const tiltFor = (stake: number): Tilt => tiltOf(myBets, statusOfBet, stake, bal?.usdc ?? 0);

  const renderSlip = (docked: boolean) => slip && (
        <BetSlip key={slip.m.key + slip.side} docked={docked}
          m={markets?.find((x) => (slip.m.pda && x.pda === slip.m.pda) || (slip.m.polyId && x.truth.polyId === slip.m.polyId)) ?? slip.m}
          side={slip.side} now={now} bal={bal} showDetails={detailed || prefs.play === "deep"} tiltFor={tiltFor}
          onSide={(s) => { sfx.pick(s === "yes"); setSlip({ ...slip, side: s }); }}
          onClose={() => { sfx.whoosh(); setSlip(null); }}
          onPlace={async (usdc, q, hunch) => {
            let target = markets?.find((x) => (slip.m.pda && x.pda === slip.m.pda) || (slip.m.polyId && x.truth.polyId === slip.m.polyId)) ?? slip.m;
            if (!target.pda && target.polyId) {
              // first bet on this WORLD market: open its pool, then trade against the real pool
              const meta = await openWorldMarket(target.polyId);
              const r = await loadMarkets();
              setMarkets(r.markets);
              const live = r.markets.find((x) => x.pda === meta.pda);
              if (!live) throw new Error("Market opened. Tap lock in again.");
              target = live;
              q = quoteBuy(live, slip.side, usdc);
            }
            const odds = slip.side === "yes" ? target.price : 1 - target.price;
            const sig = await client.send.swap(new PublicKey(target.pda), slip.side === "yes" ? "usdcToYes" : "usdcToNo", Math.floor(usdc * 1e6), q.minOut);
            recordTrade(me.toBase58(), sig, { pda: target.pda, side: slip.side, sideLabel: sideName(target, slip.side, true), q: target.q, odds, hunch: hunch ?? undefined });
            saveBet({
              id: sig, wallet: me.toBase58(), pda: target.pda, q: target.q, cat: target.cat, tag: target.tag, sport: target.sport ?? slip.m.sport ?? null,
              side: slip.side, sideLabel: sideName(target, slip.side), stake: usdc, tickets: q.tokens, odds, endTs: target.endTs, at: Date.now(), hunch: hunch ?? undefined,
            });
            setBetsTick((n) => n + 1);
            gainXp(Math.round(usdc * 10) + 20);
            refreshBal(); refreshMarkets();
            return { sig, q, odds }; // the real numbers, after the pool opened
          }}
          onShare={(sig) => {
            const b = loadBets(me.toBase58()).find((x) => x.id === sig);
            if (b) { sfx.whoosh(); setSlip(null); setShareFx(true); setShare(slipFromBet(b, markets ?? [])); } // a fresh bet: the slip spins in with fireworks
          }}
          onPortfolio={() => { sfx.whoosh(); setSlip(null); setBagOpen(true); }}
          gasLow={gasLow} onTopUp={topUp}
          onResearch={() => { sfx.whoosh(); setResearchSide(slip.side); setResearch(slip.m); }}
          inCombo={cart.find((l) => l.key === legFrom(slip.m, slip.side, "").key)?.side ?? null}
          onCombo={() => { addLeg(slip.m, slip.side); setSlip(null); }}
          onChallenge={() => { sfx.whoosh(); const m = slip.m; setSlip(null); openChallenge(m, slip.side); }}
        />
  );

  return (
    <div className={`app ${detailed ? "detailed" : "simple"} play-${prefs.play}`}>
      {detailed && <Ticker pulse={pulse} />}

      <header className="top">
        <div className="logo" onClick={() => { sfx.click(); setFilter(home()); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
          <LogoMark className="logo-mark" size={38} />
          <span className="logo-word">{BRAND.name}</span>
          <span className="logo-sub">DEVNET</span>
        </div>

        <div className="player">
          <div className="lvl-badge">Lv.{lvl}</div>
          <div className="player-meta hide-m">
            <div className="player-rank">{rankOf(lvl)}</div>
            <div className="bar xp"><div className="bar-fill" style={{ width: `${Math.max(4, lvlPct * 100)}%` }} /><span>{Math.floor(xp)} XP</span></div>
          </div>
        </div>

        <div className="wallet hdr">
          {signer.kind === "external" ? (
            <button className="btn small ghost hb wallet-btn" title={`${signer.label} · ${me.toBase58()} · click to disconnect`}
              onClick={() => { if (confirm(`Disconnect ${signer.label}? You'll switch back to the test wallet.`)) { sfx.click(); disconnect(); } }}>
              <IcWallet /><span className="hb-t">{me.toBase58().slice(0, 4)}…{me.toBase58().slice(-3)}</span>
            </button>
          ) : (
            <button className="btn small hb wallet-btn connect-cta" onClick={() => { sfx.click(); setConnectOpen(true); }} onMouseEnter={sfx.hover}><IcWallet /><span className="hb-t">Connect</span></button>
          )}
          {detailed && <span className="hide-m hb-wrap"><XButton signer={signer} x={xacc.x} compact onError={(m) => toast({ kind: "bad", text: m })} /></span>}
          <a className="btn small ghost hb coins" href={solscanAcct(me.toBase58())} target="_blank" rel="noreferrer" title="Your test wallet on Solscan" onClick={() => sfx.click()}>
            <IcCoin className="coin-svg" /><span className="hb-t">{bal ? fmt(bal.usdc, 0) : "…"}</span>
          </a>
          {(detailed || needCoins || funding) && <button className={`btn small hb claim-btn ${gasLow ? "warn" : "ghost"}`} disabled={funding} onClick={topUp} onMouseEnter={sfx.hover} title="Claim free test coins">
            <IcGift /><span className="hb-t">{funding ? "…" : gasLow ? "Gas" : "Claim"}</span>
          </button>}
          <button className="btn small ghost hb hide-m" onClick={() => { sfx.whoosh(); setFeedOpen(true); }} onMouseEnter={sfx.hover} title="Live feed"><IcFlame /><span className="hb-t lbl-t">Feed</span></button>
          <button className="btn small ghost hb hide-m" onClick={() => { sfx.whoosh(); setChOpen({ focus: null }); }} onMouseEnter={sfx.hover} title="1v1 challenges">
            <IcSwords /><span className="hb-t lbl-t">1v1</span>{chCount > 0 && <b className="hb-n">{chCount}</b>}
          </button>
          <button className="btn small ghost hb hide-m" onClick={() => { sfx.whoosh(); setBoardOpen(true); }} onMouseEnter={sfx.hover} title="Leaderboard"><IcTrophy /><span className="hb-t lbl-t">Board</span></button>
          <button className="btn small pink hb hide-m" onClick={() => { sfx.whoosh(); setBagOpen(true); }} onMouseEnter={sfx.hover} title="Your bets">
            <IcBets /><span className="hb-t lbl-t">My bets</span>{bagCount > 0 && <b className="hb-n">{bagCount}</b>}
          </button>
          <button className={`btn small ghost hb hb-sq gear-btn ${settingsOpen ? "on" : ""}`} aria-label="Settings" title="Settings: screen, play style, sound" aria-expanded={settingsOpen} onClick={() => { sfx.click(); setSettingsOpen((o) => !o); }}>
            <IcGear />
          </button>
        </div>
      </header>

      {/* 2026-11-23 re-layout (design/REDESIGN_PLAN.md): markets menu | list (games first, then questions) | bet slip */}
      <div className="chiprow" role="navigation" aria-label="Topics">
        <button className="c2 menu-btn" aria-expanded={drawer} onClick={() => { sfx.click(); setDrawer(true); }}>☰ Markets</button>
        <button className={`c2 ${filter === "LIVE" ? "on" : ""}`} onClick={() => { sfx.click(); setFilter("LIVE"); }}><span className="live-dot" /> Live</button>
        {prefs.topics.length > 0 && <button className={`c2 ${filter === "FORYOU" ? "on" : ""}`} onClick={() => { sfx.click(); setFilter("FORYOU"); }}>✦ For you</button>}
        {picked.map((t) => <button key={t.key} className={`c2 ${topicOn(t) ? "on" : ""}`} onClick={() => goTopic(t)}>{t.icon} {t.label}</button>)}
        <button className={`c2 ${filter === "ALL" ? "on" : ""}`} onClick={() => { sfx.click(); setFilter("ALL"); }}>🔥 Trending</button>
        {others.filter((t) => t.key !== "SPORTS").map((t) => <button key={t.key} className={`c2 ${topicOn(t) ? "on" : ""}`} onClick={() => goTopic(t)}>{t.icon} {t.label}</button>)}
      </div>

      <div className="shell">
        {drawer && <div className="drawer-scrim" onClick={() => setDrawer(false)} />}
        <aside className={`menu-col ${drawer ? "open" : ""}`}>
          {drawer && <div className="drawer-head"><b>Markets</b><button className="x" aria-label="Close menu" onClick={() => { sfx.click(); setDrawer(false); }}>✕</button></div>}
          <MarketMenu nav={menuNav} go={goMenu} picks={picked} topicOn={topicOn} goTopic={(t) => { goTopic(t); setDrawer(false); }}
            sports={sportCounts} leagues={leagueCounts} tags={tagCounts} home={prefs.topics.length ? "FORYOU" : "ALL"}
            originals={{ PULSE: originals.filter((m) => m.cat === "PULSE").length, DEV: originals.filter((m) => m.cat === "DEV").length, META: originals.filter((m) => m.cat === "META").length, TROLL: originals.filter((m) => m.cat === "TROLL").length, SETTLED: all.filter((m) => m.onchainResolved || m.resolved).length }} />
        </aside>

        <main className="list-col">
          <div className="list-head">
            <h2>{viewTitle}{filter === "SPORTS" && league && <small>{sportInfo(sport)?.label}</small>}{paged && detailed && filter !== "FORYOU" && <small>{worldTotal.toLocaleString()} markets</small>}</h2>
            {filter === "SPORTS" && sport === "NBA" && <button className="btn small ghost" onClick={() => { sfx.click(); setFilter("NBA"); }}>🏀 Court view</button>}
            {filter === "NBA" && <button className="btn small ghost" onClick={() => { sfx.click(); setFilter("SPORTS"); setSport("NBA"); setLeague(""); }}>‹ List view</button>}
            <input className="search" placeholder="Search markets, teams…" value={search} onChange={(e) => { const v = e.target.value; setSearch(v); if (v && !WORLD_VIEWS.has(filter)) setFilter("ALL"); }} />
          </div>

          {isHome && !needle && (() => {
            const r = tileRows.find((x) => x.k === "vs") as Extract<Row, { k: "vs" }> | undefined;
            return <HunchNews onTry={r ? () => pickWorld(r.w, "yes") : null} />;
          })()}

          {isHome && !needle && tileRows.length > 0 && <>
            <h3 className="sec">Live &amp; up next</h3>
            <LiveTiles rows={tileRows} now={now} sel={sel} onPick={pickWorld} />
          </>}

          {filter === "NBA" && (
            <NbaCourt now={now} onPick={(item, side) => {
              const live = openedWorld.get(item.polyId);
              setSlip({ m: live ? { ...live, sides: live.sides ?? item.sides } : worldAsMarket(item), side });
            }} />
          )}
          {filter !== "NBA" && <>
            {loadingList && gameRows.length === 0 && questions.length === 0 && <div className="list">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="row skel" />)}</div>}
            {!loadingList && gameRows.length === 0 && questions.length === 0 && (
              <div className="empty">
                <div className="empty-face">(・_・;)</div>
                <h3>{needle ? `Nothing matches “${search}”` : filter === "SETTLED" ? "No markets settled yet" : "No markets here right now"}</h3>
                <p>{needle ? "Try another word." : "Pick another one on the left."}</p>
                <button className="btn" onClick={() => { sfx.click(); setFilter(home()); setWtag("ALL"); setSport("ALL"); setLeague(""); setSearch(""); refreshMarkets(); }}>{prefs.topics.length ? "Back to For you" : "Back to Trending"}</button>
              </div>
            )}
            {byDay.map(([day, list]) => (
              <section key={day}>
                <h3 className="sec">{day === "Live now" ? <><span className="live-dot" /> Live now</> : day}<small>{list.length} {list.length === 1 ? "game" : "games"}</small></h3>
                <div className="list">{list.map((r) => <GameRow key={r.key} r={r} now={now} sel={sel} onPick={pickWorld} detailed={detailed} />)}</div>
              </section>
            ))}
            {questions.length > 0 && (
              <section>
                {gameRows.length > 0 && <h3 className="sec">Questions<small>yes or no</small></h3>}
                <div className="list">
                  {questions.map((m) => (
                    <QRow key={m.key} m={m} now={now} sel={sel} held={m.pda ? pos[m.pda] : undefined}
                      meta={m.cat !== "WORLD" ? `🤖 ${CATS[m.cat].label} · closes in ${clock(m.endTs - now)}` : filter === "ENDING" || m.endTs - now < 2 * 86400 ? `ends in ${clock(m.endTs - now)}` : detailed && m.vol24 ? `${compact(m.vol24)} today` : undefined}
                      onPick={(side) => { sfx.chip(); setSlip({ m, side }); }} />
                  ))}
                </div>
              </section>
            )}
            {moreLeft > 0 && (
              <div className="more">
                <button className="btn ghost" disabled={worldBusy && paged} onClick={() => { sfx.click(); if (filter === "FORYOU") setFyN((n) => n + FY_STEP); else if (paged) fetchWorldPage(world?.length ?? 0); else setLimit((l) => l + PAGE); }}>
                  {worldBusy && paged ? "Loading…" : "Show more"}
                </button>
              </div>
            )}
          </>}
        </main>

        <aside className="slip-col">
          {wide && !slip && <SlipEmpty />}
          {wide && slip && renderSlip(true)}
        </aside>
      </div>
      {!wide && slip && renderSlip(false)}

      <footer className="foot">
        <span>Built on the <a href="https://predict-pm-amm.dev/" target="_blank" rel="noreferrer">$PREDICT pm-AMM</a> · Solana devnet · test coins only · RPC powered by <a href="https://www.helius.dev/" target="_blank" rel="noreferrer">Helius</a></span>
        {builder && <a href={solscanAcct(builder)} target="_blank" rel="noreferrer">Market maker wallet</a>}
      </footer>

      {connectOpen && <ConnectModal onClose={() => setConnectOpen(false)} onBurner={() => { setConnectOpen(false); toast({ kind: "good", text: "🎮 Playing with the built-in test wallet" }); }} />}

      {boardOpen && <LeaderboardPanel signer={signer} xacc={xacc.x} onXError={(m) => toast({ kind: "bad", text: m })} wallet={me.toBase58()} onClose={() => { sfx.whoosh(); setBoardOpen(false); }} onClaim={topUp}
        onGo={(n) => { goNav(n as Partial<MenuNav>); if (n.search !== undefined) setSearch(n.search); }} />}

      {research && (
        <ResearchPanel key={research.key + researchSide} m={research} side={researchSide} onClose={() => { sfx.whoosh(); setResearch(null); }}
          onBet={(side) => { sfx.pick(side === "yes"); const m = research; setResearch(null); setSlip({ m, side }); }} />
      )}

      {!slip && !drawer && !comboOpen && !bagOpen && !share && !research && !boardOpen && !feedOpen && !chOpen && !chDraft && <ComboBar legs={cart} onOpen={() => setComboOpen(true)} onClear={() => setCart([])} />}
      {comboOpen && (
        <ComboSlip legs={cart} kp={signer} bal={bal} gasLow={gasLow} onTopUp={topUp}
          onRemove={(k) => setCart((c) => c.filter((l) => l.key !== k))}
          onClose={() => { sfx.whoosh(); setComboOpen(false); }}
          onPlaced={(t) => { setCart([]); gainXp(Math.round(t.stake * 10 * t.legs.length) + 40); refreshBal(); setBetsTick((n) => n + 1); setComboOpen(false); setShareFx(true); setShare(slipFromCombo(t)); }}
          onShare={(t) => { sfx.whoosh(); setShare(slipFromCombo(t)); }}
          onPortfolio={() => { sfx.whoosh(); setComboOpen(false); setBagOpen(true); }}
        />
      )}

      {bagOpen && (
        <Portfolio markets={markets ?? []} pos={pos} now={now} onClose={() => { sfx.whoosh(); setBagOpen(false); }}
          client={client} toast={toast} after={() => { refreshBal(); refreshMarkets(); setBetsTick((n) => n + 1); }} gainXp={gainXp}
          wallet={me.toBase58()} tick={betsTick}
          onShare={(b) => { sfx.whoosh(); setShare(slipFromBet(b, markets ?? [])); }}
          onShareCombo={(t) => { sfx.whoosh(); setShare(slipFromCombo(t)); }}
          onNewWallet={() => { if (confirm("Start over with a brand-new test wallet? Your current test coins and tickets stay on the old one.")) { setKp(resetBurner()); setPos({}); sfx.whoosh(); } }}
        />
      )}

      {settingsOpen && <SettingsMenu prefs={prefs} setPrefs={setPrefs} muted={muted} synced={signedIn}
        setMuted={(m) => { sfx.setMuted(m); setMuted(m); if (!m) sfx.chip(); }}
        onRedo={() => { setSettingsOpen(false); setSurveyOpen(true); }} onClose={() => setSettingsOpen(false)} />}
      {surveyOpen && <Survey start={loadPrefs()} onDone={finishSurvey} />}
      {share && <ShareSlip data={share} celebrate={shareFx} onClose={() => { sfx.whoosh(); setShare(null); setShareFx(false); }} />}
      <MascotPop />

      {feedOpen && (
        <FeedPanel me={me.toBase58()} sideNames={sideNamesOf} onClose={() => { sfx.whoosh(); setFeedOpen(false); }}
          onBet={(pda, side) => { const m = markets?.find((x) => x.pda === pda); if (!m) { toast({ kind: "bad", text: "That market is closed" }); return; } setFeedOpen(false); sfx.pick(side === "yes"); setSlip({ m, side }); }}
          onChallenge={(pda, side, to) => { const m = markets?.find((x) => x.pda === pda); if (!m) { toast({ kind: "bad", text: "That market is closed" }); return; } setFeedOpen(false); openChallenge(m, side, to); }}
          onOpenChallenge={(id) => { setFeedOpen(false); setChOpen({ focus: id }); }} />
      )}
      {chOpen && <ChallengePanel me={me.toBase58()} client={client} focusId={chOpen.focus} toast={toast} onDone={refreshBal}
        onClose={() => { sfx.whoosh(); setChOpen(null); if (location.search.includes("c=")) history.replaceState(null, "", location.pathname); }} />}
      {chDraft && <ChallengeComposer draft={chDraft} me={me.toBase58()} client={client} toast={toast} prepare={() => ensurePool(chDraft.m)}
        onClose={() => { sfx.whoosh(); setChDraft(null); }} onCreated={() => { refreshBal(); gainXp(60); }} />}

      <nav className="mob-bar" aria-label="Main">
        <button className={!feedOpen && !chOpen && !boardOpen && !bagOpen ? "on" : ""} onClick={() => { sfx.click(); setFeedOpen(false); setChOpen(null); setBoardOpen(false); setBagOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}><i><IcHome size={22} /></i>Markets</button>
        <button className={feedOpen ? "on" : ""} onClick={() => { sfx.whoosh(); setChOpen(null); setBoardOpen(false); setBagOpen(false); setFeedOpen(true); }}><i><IcFlame size={22} /></i>Feed</button>
        <button className={chOpen ? "on" : ""} onClick={() => { sfx.whoosh(); setFeedOpen(false); setBoardOpen(false); setBagOpen(false); setChOpen({ focus: null }); }}><i><IcSwords size={22} />{chCount > 0 && <b className="mb-n">{chCount}</b>}</i>1v1</button>
        <button className={boardOpen ? "on" : ""} onClick={() => { sfx.whoosh(); setFeedOpen(false); setChOpen(null); setBagOpen(false); setBoardOpen(true); }}><i><IcTrophy size={22} /></i>Board</button>
        <button className={bagOpen ? "on" : ""} onClick={() => { sfx.whoosh(); setFeedOpen(false); setChOpen(null); setBoardOpen(false); setBagOpen(true); }}><i><IcBets size={22} />{bagCount > 0 && <b className="mb-n">{bagCount}</b>}</i>Bets</button>
      </nav>

      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.text} {t.link && <a href={t.link} target="_blank" rel="noreferrer">view ↗</a>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------- live mainnet ticker ----------------
function Ticker({ pulse }: { pulse: { tps: number; slot: number; slotMs: number; fee: number } | null }) {
  const items = pulse
    ? [`⚡ MAINNET ${fmt(pulse.tps, 0)} TPS`, `🧱 SLOT ${pulse.slot.toLocaleString()}`, `⏱️ ${fmt(pulse.slotMs, 0)} ms / slot`, `⛽ FEE ${pulse.fee.toLocaleString()} µL`, "🤖 ROBOT REF ONLINE", "🎮 FREE TEST COINS · NO REAL MONEY"]
    : ["⚡ CONNECTING TO SOLANA MAINNET…", "🤖 ROBOT REF WARMING UP", "🎮 FREE TEST COINS · NO REAL MONEY"];
  const row = items.map((t, i) => <span key={i}>{t}</span>);
  return <div className="ticker"><div className="ticker-track">{row}{row}{row}</div></div>;
}

// ---------------- the bet slip ----------------
const CHIPS = [5, 10, 25, 50, 100];
function BetSlip({ m, side, now, bal, showDetails, tiltFor, docked = false, onSide, onClose, onPlace, onShare, onPortfolio, gasLow, onTopUp, inCombo, onCombo, onResearch, onChallenge }: {
  onResearch: () => void; onChallenge: () => void; showDetails: boolean; docked?: boolean; tiltFor: (stake: number) => Tilt;
  inCombo: "yes" | "no" | null; onCombo: () => void;
  onShare: (sig: string) => void; onPortfolio: () => void;
  m: LiveMarket; side: "yes" | "no"; now: number; bal: { sol: number; usdc: number } | null;
  onSide: (s: "yes" | "no") => void; onClose: () => void;
  onPlace: (usdc: number, q: ReturnType<typeof quoteBuy>, hunch: number | null) => Promise<{ sig: string; q: ReturnType<typeof quoteBuy>; odds: number }>;
  gasLow: boolean; onTopUp: () => void;
}) {
  const [amt, setAmt] = useState(10);
  const [det, setDet] = useState(showDetails); // tickets / odds after / bell / referee: folded unless the player wants the numbers
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [sig, setSig] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [locked, setLocked] = useState<{ q: ReturnType<typeof quoteBuy>; odds: number } | null>(null);
  const [hunch, setHunch] = useState<number | null>(null); // Hunch Check: the player's own chance, null = not set
  const [tiltOk, setTiltOk] = useState(false); // "I'm sure" for this slip
  const cool = useCoolOff();
  const q = locked?.q ?? quoteBuy(m, side, amt);
  const odds = locked?.odds ?? (side === "yes" ? m.price : 1 - m.price);
  const mult = amt > 0 ? q.tokens / amt : 0;
  const left = m.endTs - now;
  const maxAmt = Math.max(1, Math.floor(bal?.usdc ?? 0));
  const power = Math.min(1, amt / Math.max(maxAmt, 1));
  const tooMuch = bal !== null && amt > bal.usdc;
  const tilt = state === "idle" || state === "error" ? tiltFor(amt) : null;
  const serial = useRef(`#${String(m.id).padStart(4, "0")}-${Math.floor(Math.random() * 9000 + 1000)}`).current;

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const place = async () => {
    if (state === "sending") return;
    sfx.charge(); setState("sending"); setErr(null);
    try {
      const r = await onPlace(amt, q, hunch);
      setLocked({ q: r.q, odds: r.odds });
      setSig(r.sig); setState("done"); sfx.stamp(); setTimeout(sfx.coin, 250); setTimeout(() => onShare(r.sig), 700); // straight to the slip
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      setErr(/insufficient|0x1\b|lamports/i.test(msg) ? "Not enough gas (test SOL) for the fee. Hit Top up." : /6007|Slippage/i.test(msg) ? "Price moved while you clicked. Try again." : msg.split("\n")[0].slice(0, 140));
      setState("error"); sfx.error();
    }
  };

  return (
    <div className={docked ? "slip-dock" : "overlay sheet"} onClick={docked ? undefined : onClose}>
      <div className={`slip ${side} ${state} ${docked ? "docked" : ""}`} onClick={(e) => e.stopPropagation()} role={docked ? "region" : "dialog"} aria-label="Bet slip">
        <div className="slip-head">
          <span className="slip-title">BATTLE TICKET</span>
          <span className="slip-serial">{serial}</span>
          <button className="x" aria-label="Close" onClick={onClose}>✕</button>
        </div>

        <div className="slip-q">{m.q}</div>
        {state !== "done" && <SlipTalk m={m} side={side} onMore={() => { sfx.click(); onResearch(); }} />}

        <div className="side-toggle">
          <button className={`btn yes ${side === "yes" ? "on" : "dim"}`} onClick={() => onSide("yes")} disabled={state === "sending" || state === "done"}>{sideName(m, "yes", true)} {pct(m.price)}</button>
          <button className={`btn no ${side === "no" ? "on" : "dim"}`} onClick={() => onSide("no")} disabled={state === "sending" || state === "done"}>{sideName(m, "no", true)} {pctNo(m.price)}</button>
        </div>
        {!m.pda && state !== "done" && <div className="first">✨ First bet here opens this market on Solana.</div>}

        <div className="stake">
          <div className="stake-row">
            <span className="lbl">STAKE</span>
            <div className="amt">
              <span>$</span>
              <input type="number" min={1} value={amt} disabled={state !== "idle" && state !== "error"}
                onChange={(e) => setAmt(Math.max(0, Math.min(100000, Number(e.target.value) || 0)))} />
            </div>
          </div>
          <div className="chips">
            {CHIPS.map((c) => <button key={c} className={`chip ${amt === c ? "on" : ""}`} disabled={state === "sending" || state === "done"} onClick={() => { sfx.chip(); setAmt(c); }}>${c}</button>)}
            <button className="chip max" disabled={state === "sending" || state === "done"} onClick={() => { sfx.chip(); setAmt(maxAmt); }}>MAX</button>
          </div>
          {det && <div className="bar power"><div className="bar-fill" style={{ width: `${power * 100}%` }} /><span>POWER {Math.round(power * 100)}%</span></div>}
        </div>

        {state !== "done" && (
          <HunchCheck odds={odds} side={side} sideLabel={sideName(m, side, true)} hunch={hunch} setHunch={setHunch}
            stake={amt} setStake={setAmt} mult={mult} bankroll={bal?.usdc ?? 0} disabled={state === "sending"} />
        )}

        <div className="perf" />

        <div className="win-big">
          <span>If you win 🏆</span>
          <b>${fmt(q.tokens, 2)}</b>
          <em className="mult">x{fmt(mult, 2)}</em>
        </div>
        {state !== "done" && amt > 0 && odds > 0 && 1 - mult * odds > 0.15 && (
          <div className="impact">⚠️ Thin pool: your ${fmt(amt, 0)} moves the price itself. Fair pay would be x{fmt(1 / odds, 2)}, you'd get x{fmt(mult, 2)}. Try a smaller stake.</div>
        )}
        <button className="det-toggle" aria-expanded={det} onClick={() => { sfx.chip(); setDet((d) => !d); }}>{det ? "Hide details ▴" : "Details ▾"}</button>
        {det && <>
          <dl className="readout">
            <div><dt>You back</dt><dd className={side}>{sideName(m, side, true)} @ {pct(odds)}</dd></div>
            <div><dt>Tickets you get</dt><dd>{fmt(q.tokens, 2)}</dd></div>
            <div><dt>Odds after you</dt><dd>{pct(q.priceAfter)}</dd></div>
            <div><dt>Bell rings in</dt><dd>{clock(left)}</dd></div>
          </dl>
          <div className="slip-ref">🤖 Settled by robot ref · {referee(m)} · 2% fee included</div>
        </>}

        {state === "done" && sig ? (
          <div className="printed">
            <div className="stamp">LOCKED IN!</div>
            <p>+{Math.round(amt * 10) + 20} XP · saved to your portfolio</p>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn ghost" onClick={onPortfolio}>Portfolio</button>
              <a className="btn ghost" href={solscanTx(sig)} target="_blank" rel="noreferrer" onClick={() => sfx.click()}>On-chain ↗</a>
              <button className="btn ghost" onClick={onClose}>Back</button>
            </div>
          </div>
        ) : (
          <>
            {err && <div className="slip-err">{err}</div>}
            {cool.left > 0 ? (
              <CoolOff left={cool.left} onEnd={cool.end} />
            ) : tilt && !tiltOk ? (
              <TiltGuard tilt={tilt} onCool={() => { cool.start(); }} onIgnore={() => setTiltOk(true)} />
            ) : gasLow ? (
              <button className="btn warn huge" onClick={onTopUp}>⛽ Need gas first: Top up</button>
            ) : (
              <button className={`btn ${side} huge`} disabled={amt < 1 || tooMuch || state === "sending" || left <= 0} onClick={place}>
                {state === "sending" ? (!m.pda ? "Opening market…" : "Locking in…") : tooMuch ? "Not enough coins" : left <= 0 ? "Bell already rang" : `LOCK IT IN · $${fmt(amt, 0)}`}
              </button>
            )}
            {state !== "sending" && (
              <div className="slip-actions">
                <button className="btn small ghost" onClick={() => { sfx.click(); onResearch(); }}>🔎 Research</button>
                {left > 0 && (
                  <button className="btn small ghost" disabled={inCombo === side} title={inCombo && inCombo !== side ? `Switch combo pick to ${sideName(m, side, true)}` : `Add ${sideName(m, side, true)} to your combo`} onClick={() => { sfx.click(); onCombo(); }}>
                    {inCombo === side ? "✓ In combo" : inCombo ? "🔗 Switch pick" : "➕ Combo"}
                  </button>
                )}
                {left > 15 * 60 && <button className="btn small ghost" title={`Challenge someone 1v1 on ${sideName(m, side, true)}`} onClick={() => { sfx.click(); onChallenge(); }}>⚔️ 1v1</button>}
              </div>
            )}
          </>
        )}
        <div className="barcode" aria-hidden>{serial.replace(/\D/g, "").split("").map((d, i) => <i key={i} style={{ width: 2 + (Number(d) % 4) }} />)}</div>
      </div>
    </div>
  );
}

// ---------------- portfolio: positions + bet history + share ----------------
function betStatus(b: BetRecord, m?: LiveMarket): SlipStatus {
  if (b.cashedOut) return "CASHED OUT";
  if (m && m.onchainResolved) return (m.winningSide === 1) === (b.side === "yes") ? "WON" : "LOST";
  return "OPEN";
}
function slipFromCombo(t: ComboTicket): Omit<SlipData, "handle"> {
  return {
    q: `${t.legs.length}-pick combo`, cat: "COMBO", sideLabel: `x${fmt(t.mult, 2)}`, side: "yes", odds: t.legs.reduce((a, l) => a * l.price, 1),
    stake: t.stake, tickets: t.payout, status: t.status, at: t.at, sig: t.id,
    legs: t.legs.map((l) => ({ label: l.sideLabel, q: l.q, side: l.side, price: l.price, result: l.result })),
  };
}

function slipFromBet(b: BetRecord, markets: LiveMarket[]): Omit<SlipData, "handle"> {
  const m = markets.find((x) => x.pda === b.pda);
  return {
    q: b.q, cat: sportInfo(m?.sport ?? b.sport)?.label ?? (b.cat === "WORLD" ? (m?.tag ?? b.tag ?? b.cat) : b.cat), sideLabel: b.sideLabel, side: b.side, odds: b.odds,
    stake: b.stake, tickets: b.tickets, status: betStatus(b, m), at: b.at, sig: b.id, hunch: b.hunch ?? null,
  };
}

function Portfolio({ markets, pos, now, onClose, client, toast, after, gainXp, wallet, tick, onShare, onShareCombo, onNewWallet }: {
  onShareCombo: (t: ComboTicket) => void;
  markets: LiveMarket[]; pos: Pos; now: number; onClose: () => void; client: ReturnType<typeof signingClient>;
  toast: (t: Omit<Toast, "id">) => void; after: () => void; gainXp: (n: number) => void; wallet: string; tick: number;
  onShare: (b: BetRecord) => void; onNewWallet: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [view, setView] = useState<"open" | "combos" | "history" | "stats">("open");
  const [combos, setCombos] = useState<ComboTicket[]>([]);
  useEffect(() => { loadCombos(wallet).then(setCombos); }, [wallet, tick]);
  const bets = useMemo(() => loadBets(wallet), [wallet, tick]);
  const rows = markets.filter((m) => (pos[m.pda]?.yes ?? 0) > 0.0001 || (pos[m.pda]?.no ?? 0) > 0.0001);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const act = async (key: string, fn: () => Promise<string>, okText: string, xp = 0, then?: () => void) => {
    sfx.click(); setBusy(key);
    try {
      const sig = await fn();
      recordTrade(wallet, sig); // sells count toward volume; claims are ignored by the server
      then?.();
      sfx.coin(); toast({ kind: "good", text: okText, link: solscanTx(sig) });
      if (xp) gainXp(xp);
      after();
    } catch (e: any) {
      sfx.error(); toast({ kind: "bad", text: String(e?.message ?? e).split("\n")[0].slice(0, 120) });
    }
    setBusy(null);
  };

  const history = bets.map((b) => ({ b, st: betStatus(b, markets.find((m) => m.pda === b.pda)) }));
  const won = history.filter((x) => x.st === "WON").length;
  const lost = history.filter((x) => x.st === "LOST").length;
  // a bet you hadn't seen lose yet: Iiena shows up once for it
  useEffect(() => {
    const losses = history.filter((x) => x.st === "LOST").map((x) => x.b.id);
    if (!losses.length) return;
    let seen: string[] = [];
    try { seen = JSON.parse(localStorage.getItem("hunch-seen-losses") || "[]"); } catch {}
    const fresh = losses.filter((id) => !seen.includes(id));
    if (!fresh.length) return;
    announceLoss(fresh[0]);
    try { localStorage.setItem("hunch-seen-losses", JSON.stringify([...seen, ...fresh].slice(-300))); } catch {}
  }, [lost]); // eslint-disable-line react-hooks/exhaustive-deps
  const staked = bets.reduce((a, b) => a + b.stake, 0);
  const openValue = rows.reduce((a, m) => {
    const p = pos[m.pda];
    return a + (p.yes >= p.no ? p.yes * m.price : p.no * (1 - m.price)) * 0.98;
  }, 0);

  return (
    <div className="overlay right" onClick={onClose}>
      <aside className="bag" onClick={(e) => e.stopPropagation()}>
        <div className="bag-head">
          <h2>📊 Portfolio</h2>
          <button className="x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <div className="pf-stats">
          <div><dt>Open value</dt><dd>${fmt(openValue, 2)}</dd></div>
          <div><dt>Total staked</dt><dd>${fmt(staked, 0)}</dd></div>
          <div><dt>Record</dt><dd>{won}-{lost}</dd></div>
        </div>
        <div className="pf-tabs">
          <button className={`subtag ${view === "open" ? "on" : ""}`} onClick={() => { sfx.chip(); setView("open"); }}>Open positions · {rows.length}</button>
          <button className={`subtag ${view === "combos" ? "on" : ""}`} onClick={() => { sfx.chip(); setView("combos"); }}>🔗 Combos · {combos.length}</button>
          <button className={`subtag ${view === "history" ? "on" : ""}`} onClick={() => { sfx.chip(); setView("history"); }}>Bet slips · {bets.length}</button>
          <button className={`subtag ${view === "stats" ? "on" : ""}`} onClick={() => { sfx.chip(); setView("stats"); }}>📈 Stats</button>
        </div>
        {view === "stats" && <><HunchScore bets={bets} statusOf={(b) => betStatus(b, markets.find((m) => m.pda === b.pda))} /><StatsView wallet={wallet} onFind={onClose} /></>}

        {view === "combos" && combos.length === 0 && <div className="bag-empty"><div className="empty-face">🔗</div><p>No combos yet. Open any market and hit <b>➕ Add to combo</b>, then stack 2-6 picks.</p><button className="btn" onClick={onClose}>Find picks</button></div>}
        {view === "combos" && combos.map((t) => (
          <div key={t.id} className={`mini combo-mini ${t.status.toLowerCase()}`}>
            <div className="mini-row">
              <b>{t.legs.length}-pick combo · x{fmt(t.mult, 2)}</b>
              <span className={`combo-status ${t.status.toLowerCase()}`}>{t.status === "OPEN" ? `${t.legs.filter((l) => l.result === "won").length}/${t.legs.length} hit` : t.status}</span>
            </div>
            <ul className="combo-mini-legs">
              {t.legs.map((l) => (
                <li key={l.key} className={l.result ?? ""}>
                  <span className="r">{l.result === "won" ? "✓" : l.result === "lost" ? "✕" : "•"}</span>
                  <span className={`tag ${l.side}`}>{l.sideLabel}</span>
                  <span className="lq">{l.q}</span>
                </li>
              ))}
            </ul>
            <div className="mini-row">
              <span>${fmt(t.stake, 2)} in</span>
              <span className="worth">{t.status === "WON" ? `PAID $${fmt(t.payout, 2)}` : t.status === "LOST" ? "dead ticket" : `wins $${fmt(t.payout, 2)}`}</span>
              <button className="btn small ghost" onClick={() => onShareCombo(t)}>📸 Slip</button>
              {t.paySig && <a className="btn small ghost" href={solscanTx(t.paySig)} target="_blank" rel="noreferrer">Payout ↗</a>}
            </div>
          </div>
        ))}

        {view === "open" && rows.length === 0 && <div className="bag-empty"><div className="empty-face">(￣ω￣)</div><p>No open positions. Pick a market and lock one in.</p><button className="btn" onClick={onClose}>Find a market</button></div>}
        {view === "open" && rows.map((m) => {
          const p = pos[m.pda];
          const settled = m.onchainResolved;
          const yesWon = m.winningSide === 1;
          const side: "yes" | "no" = p.yes >= p.no ? "yes" : "no";
          const qty = side === "yes" ? p.yes : p.no;
          const odds = side === "yes" ? m.price : 1 - m.price;
          const worth = settled ? ((side === "yes") === yesWon ? qty : 0) : qty * odds * 0.98;
          const isWin = settled && (side === "yes") === yesWon;
          const lastBet = bets.find((b) => b.pda === m.pda);
          return (
            <div key={m.pda} className={`mini ${side}`}>
              <div className="mini-q">{m.q}</div>
              <div className="mini-row">
                <span className={`tag ${side}`}>{sideName(m, side, true)}</span>
                <span>{fmt(qty, 2)} tickets</span>
                <span className="worth">{settled ? (isWin ? `WON $${fmt(qty, 2)}` : "lost") : `worth ~$${fmt(worth, 2)}`}</span>
              </div>
              <div className="mini-row">
                {settled ? (
                  isWin ? <button className="btn small yes" disabled={busy === m.pda} onClick={() => act(m.pda, () => client.send.claimWinnings(new PublicKey(m.pda)), `Claimed $${fmt(qty, 2)}!`, 50)}>{busy === m.pda ? "Claiming…" : "🏆 Claim winnings"}</button>
                    : <span className="muted">Better luck next round</span>
                ) : m.endTs > now ? (
                  <button className="btn small ghost" disabled={busy === m.pda} onClick={() => act(m.pda,
                    () => client.send.swap(new PublicKey(m.pda), side === "yes" ? "yesToUsdc" : "noToUsdc", Math.floor(qty * 1e6), Math.floor(worth * 0.85 * 1e6)),
                    `Cashed out ~$${fmt(worth, 2)}`, 0, () => markCashedOut(wallet, m.pda))}>{busy === m.pda ? "Cashing out…" : "💸 Cash out"}</button>
                ) : <span className="muted">Waiting for the ref…</span>}
                {lastBet && <button className="btn small ghost" onClick={() => onShare(lastBet)}>📸 Slip</button>}
                <span className="muted">⏰ {settled ? "settled" : clock(m.endTs - now)}</span>
              </div>
            </div>
          );
        })}

        {view === "history" && bets.length === 0 && <div className="bag-empty"><div className="empty-face">(・ω・)</div><p>Your bet slips show up here after your first bet.</p><button className="btn" onClick={onClose}>Find a market</button></div>}
        {view === "history" && history.map(({ b, st }) => (
          <div key={b.id} className={`mini ${b.side}`}>
            <div className="mini-q">{b.q}</div>
            <div className="mini-row">
              <span className={`tag ${b.side}`}>{b.sideLabel.length > 14 ? b.sideLabel.slice(0, 13) + "…" : b.sideLabel}</span>
              <span>${fmt(b.stake, 0)} @ {pct(b.odds)}</span>
              <span className={`st st-${st.replace(" ", "-").toLowerCase()}`}>{st}</span>
            </div>
            <div className="mini-row">
              <span className="muted">{st === "WON" ? "Won" : "To win"} ${fmt(b.tickets, 2)} · {new Date(b.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
              <button className="btn small ghost" style={{ marginLeft: "auto" }} onClick={() => onShare(b)}>📸 Share slip</button>
            </div>
          </div>
        ))}

        <div className="bag-foot">
          <a href={solscanAcct(wallet)} target="_blank" rel="noreferrer">Test wallet {wallet.slice(0, 4)}…{wallet.slice(-4)} ↗</a>
          <button className="btn small ghost" onClick={onNewWallet}>New wallet</button>
        </div>
      </aside>
    </div>
  );
}

