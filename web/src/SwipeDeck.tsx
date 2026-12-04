import { useEffect, useRef, useState } from "react";
import { sfx } from "./sfx";

/** One card in the deck. The parent builds these from live markets. */
export interface DeckCard {
  id: string;
  tag: string;            // "🏀 NBA", "⚡ PULSE"…
  q: string;
  sub?: string;           // small line under the question (tip-off, closing time)
  sides: [string, string];
  price: number;          // chance of the first side, 0..1
  logos?: [string | null, string | null];
  image?: string | null;
  hot?: boolean;
}

const THRESHOLD = 110; // px of drag that counts as a pick

/**
 * Swipe right = back the first side, left = the second side, up = skip.
 * Buttons and arrow keys do the same for mouse and keyboard players.
 */
export function SwipeDeck({ cards, onPick }: { cards: DeckCard[]; onPick: (c: DeckCard, side: "yes" | "no") => void }) {
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [drag, setDrag] = useState({ x: 0, y: 0, on: false });
  const [fly, setFly] = useState<null | "left" | "right" | "up">(null);
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const last = useRef({ x: 0, y: 0 }); // live drag position (state lags a render behind)
  const live = cards.filter((c) => !gone.has(c.id));
  const top = live[0];
  const picks = useRef(0);

  const finish = (dir: "left" | "right" | "up") => {
    if (!top || fly) return;
    setFly(dir);
    sfx.whoosh();
    try { navigator.vibrate?.(dir === "up" ? 8 : 18); } catch {}
    const card = top;
    setTimeout(() => {
      setGone((g) => new Set(g).add(card.id));
      setFly(null); setDrag({ x: 0, y: 0, on: false });
      if (dir !== "up") { picks.current++; onPick(card, dir === "right" ? "yes" : "no"); }
    }, 260);
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && /INPUT|TEXTAREA/.test(el.tagName)) return;
      if (document.querySelector(".overlay")) return; // a slip or drawer is open
      if (!deckInView()) return;
      if (e.key === "ArrowRight") finish("right");
      else if (e.key === "ArrowLeft") finish("left");
      else if (e.key === "ArrowUp") { e.preventDefault(); finish("up"); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const down = (e: React.PointerEvent) => {
    if (fly) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    last.current = { x: 0, y: 0 };
    setDrag({ x: 0, y: 0, on: true });
  };
  const move = (e: React.PointerEvent) => {
    if (!start.current) return;
    const x = e.clientX - start.current.x, y = e.clientY - start.current.y;
    if (Math.abs(x) > THRESHOLD && Math.abs(last.current.x) <= THRESHOLD) sfx.tick();
    last.current = { x, y };
    setDrag({ x, y, on: true });
  };
  const up = (e: React.PointerEvent) => {
    if (!start.current) return;
    const x = e.clientX - start.current.x, y = e.clientY - start.current.y;
    const dt = Math.max(1, Date.now() - start.current.t);
    const vx = x / dt;
    start.current = null;
    if (x > THRESHOLD || (vx > 0.6 && x > 30)) finish("right");
    else if (x < -THRESHOLD || (vx < -0.6 && x < -30)) finish("left");
    else if (y < -THRESHOLD && Math.abs(x) < THRESHOLD) finish("up");
    else setDrag({ x: 0, y: 0, on: false });
  };

  if (!cards.length) return <div className="deck"><div className="deck-card ghost skeleton" /></div>;

  if (!top) {
    return (
      <div className="deck">
        <div className="deck-card end">
          <div className="end-face">🃏</div>
          <h3>That's the whole deck</h3>
          <p>{picks.current ? `You made ${picks.current} pick${picks.current > 1 ? "s" : ""}.` : "Nothing caught your eye?"} Fresh cards land as games and markets open.</p>
          <button className="btn" onClick={() => { sfx.click(); setGone(new Set()); }}>Shuffle again</button>
        </div>
      </div>
    );
  }

  const fx = fly === "right" ? 640 : fly === "left" ? -640 : drag.x;
  const fy = fly === "up" ? -700 : drag.y * 0.4;
  const rot = fly === "up" ? 0 : fx / 16;
  const yesA = Math.max(0, Math.min(1, drag.x / THRESHOLD)) || (fly === "right" ? 1 : 0);
  const noA = Math.max(0, Math.min(1, -drag.x / THRESHOLD)) || (fly === "left" ? 1 : 0);
  const skipA = Math.max(0, Math.min(1, -drag.y / THRESHOLD)) * (Math.abs(drag.x) < 60 ? 1 : 0) || (fly === "up" ? 1 : 0);

  return (
    <div className="deck">
      <div className="deck-stack">
        {live.slice(1, 3).reverse().map((c, i, arr) => {
          const depth = arr.length - i; // 2 = furthest back
          return <CardFace key={c.id} c={c} className="behind" style={{ transform: `translateY(${depth * 12}px) scale(${1 - depth * 0.05})`, opacity: 1 - depth * 0.25 }} />;
        })}
        <CardFace
          key={top.id} c={top}
          className={`front ${drag.on ? "dragging" : ""} ${fly ? "flying" : ""}`}
          style={{ transform: `translate(${fx}px, ${fy}px) rotate(${rot}deg)` }}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        >
          <span className="stamp yes" style={{ opacity: yesA }}>{top.sides[0]}!</span>
          <span className="stamp no" style={{ opacity: noA }}>{top.sides[1]}!</span>
          <span className="stamp skip" style={{ opacity: skipA }}>PASS</span>
        </CardFace>
      </div>
      <div className="deck-actions">
        <button className="deck-btn no" aria-label={`Back ${top.sides[1]}`} onClick={() => { sfx.pick(false); finish("left"); }}>
          <b>←</b><span>{top.sides[1]}</span>
        </button>
        <button className="deck-btn skip" aria-label="Skip" onClick={() => { sfx.click(); finish("up"); }}>
          <b>↑</b><span>Pass</span>
        </button>
        <button className="deck-btn yes" aria-label={`Back ${top.sides[0]}`} onClick={() => { sfx.pick(true); finish("right"); }}>
          <b>→</b><span>{top.sides[0]}</span>
        </button>
      </div>
      <div className="deck-count">{live.length} card{live.length > 1 ? "s" : ""} left · swipe or use ← ↑ →</div>
    </div>
  );
}

function deckInView() {
  const el = document.querySelector(".deck");
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight;
}

function CardFace({ c, className, style, children, ...rest }: { c: DeckCard; className?: string; style?: React.CSSProperties; children?: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  const a = Math.round(c.price * 100);
  return (
    <div className={`deck-card ${className ?? ""}`} style={style} {...rest}>
      <div className="dc-top">
        <span className="sticker">{c.tag}</span>
        {c.hot && <span className="vol">🔥 hot</span>}
      </div>
      {c.logos ? (
        <div className="dc-logos">
          {[1, 0].map((i) => { const l = c.logos![i]; return l ? <img key={i} src={l} alt="" draggable={false} /> : <span key={i} className="nba-logo ph">{c.sides[i].slice(0, 2)}</span>; })}
        </div>
      ) : c.image ? (
        <img className="dc-img" src={c.image} alt="" draggable={false} referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = "none")} />
      ) : null}
      <h3 className="dc-q">{c.q}</h3>
      {c.sub && <div className="dc-sub">{c.sub}</div>}
      <div className="dc-bar">
        {/* left = what a left swipe backs, right = what a right swipe backs */}
        <div className="dc-names"><span className="n">{c.sides[1]} <b>{100 - a}%</b></span><span className="y"><b>{a}%</b> {c.sides[0]}</span></div>
        <div className="tug"><div className="tug-b" style={{ flex: "none", width: `${Math.max(4, 100 - a)}%` }} /><div className="tug-a" style={{ flex: 1 }} /></div>
      </div>
      <div className="dc-hint"><span>← {c.sides[1]}</span><span>{c.sides[0]} →</span></div>
      {children}
    </div>
  );
}
