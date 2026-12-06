// Pre-bet chat inside the bet slip. Pick the green side and Haiko gives you the scouting report
// (lineups, injuries, last meetings, recent form); pick red and Iiena makes the case against.
// One Gemini call per market (web search on), cached on the server for 30 minutes.
import { useEffect, useState } from "react";
import type { LiveMarket } from "./solana";

interface Side { say: string; facts: string[] }
interface TalkData { favSide?: "yes" | "no"; haiko: Side; iiena: Side; lineup: string; watch: string; sources: { title: string; url: string }[] }

const cache = new Map<string, TalkData | "none">();

async function fetchTalk(m: LiveMarket): Promise<TalkData | null> {
  const polyId = m.polyId || (m.truth?.kind === "polymarket" ? m.truth.polyId : undefined);
  const r = await fetch("/api/talk", { signal: AbortSignal.timeout(55_000), method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ polyId, pda: m.pda || undefined, sport: m.sport || undefined, league: m.league || undefined, title: m.blurb || m.q, kickoff: m.kickoff || undefined, price: m.price }) });
  const j = await r.json().catch(() => ({}));
  return j?.talk ?? null;
}

const FACE = { haiko: "/mascots/stickers-v2/haiko/haiko-21-determined.webp", iiena: "/mascots/stickers-v2/iiena-left/iiena-21-thinking.webp" };
const NAME = { haiko: "Haiko", iiena: "Iiena" };

export function SlipTalk({ m, side, expanded = false, onMore }: { m: LiveMarket; side: "yes" | "no"; expanded?: boolean; onMore?: () => void }) {
  const [t, setT] = useState<TalkData | "none" | null>(() => cache.get(m.key) ?? null);
  const [more, setOpen] = useState(false);
  const open = expanded || more;
  useEffect(() => {
    if (cache.has(m.key)) { setT(cache.get(m.key)!); return; }
    let live = true;
    setT(null);
    // facts-only lines (no Gemini) follow the live price, so they are never kept
    // only good answers are kept, so a busy moment at Google doesn't hide the girls for the rest of the visit
    fetchTalk(m).then((d) => { if (d && (d as { model?: string }).model !== "facts") cache.set(m.key, d); if (live) setT(d ?? "none"); }).catch(() => { if (live) setT("none"); });
    return () => { live = false; };
  }, [m.key]);

  if (t === "none") return null; // no key / Gemini down: the slip just works as before
  // Haiko speaks for the favourite, Iiena for the underdog, whichever colour that is
  const fav = t && t.favSide ? /* "none" already returned above */ t.favSide : (m.price ?? 0.5) >= 0.5 ? "yes" : "no";
  const who = side === fav ? "haiko" : "iiena";
  const s = t ? t[who] : null;
  const facts = s?.facts ?? [];
  const shown = open ? facts : facts.slice(0, 3);

  return (
    <div className={`slip-talk ${who}${expanded ? " big" : ""}`}>
      <img key={who} className="st-face" src={FACE[who]} alt="" />
      <div className="st-bubble" aria-live="polite">
        <b className="st-name">{NAME[who]}</b>
        {!t ? (
          <p className="st-say st-typing">checking the latest news<span>.</span><span>.</span><span>.</span></p>
        ) : (
          <>
            <p className="st-say">{s?.say}</p>
            {who === "haiko" && t.lineup && <p className="st-lineup">📋 {t.lineup}</p>}
            {shown.length > 0 && <ul className="st-facts">{shown.map((f, i) => <li key={i}>{f}</li>)}</ul>}
            {onMore && !expanded ? (
              <button className="st-more st-deep" onClick={onMore}>MORE ›</button>
            ) : !expanded && (facts.length > 3 || (open && t.watch)) && (
              <button className="st-more" onClick={() => setOpen((o) => !o)}>{open ? "less ▴" : "more ▾"}</button>
            )}
            {open && t.watch && <p className="st-watch">👀 {t.watch}</p>}
            {open && t.sources.length > 0 && (
              <p className="st-src">{t.sources.map((x, i) => <a key={i} href={x.url} target="_blank" rel="noreferrer">{x.title}</a>)}</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
