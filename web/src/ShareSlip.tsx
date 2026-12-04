import { useEffect, useRef, useState } from "react";
import { drawSlip, canvasBlob, THEMES, type ThemeName, type SlipData } from "./slipCard";
import { loadHandle, saveHandle } from "./bets";
import { BRAND } from "./brand";
import { sfx } from "./sfx";
import { MASCOTS, mascotReady, preloadMascots, slipSticker, type MascotName, type SlipMascot } from "./Mascot";

/** Share window: pick a colour, add your handle, then post to X or download the slip image. */
// Fireworks after a fresh bet (2026-11-23 user: "spin and come at the center of the screen in an anime animation, and stars pop out like feu d'artifice").
// Three bursts of stars, pure CSS; each star flies out along its own angle. The layer removes itself after the show.
const STAR_COLORS = ["#fff36b", "#7cf5c9", "#ff5ea8", "#c6a4ff", "#3de0ff", "#fff4fb"];
const BURSTS = [{ x: 50, y: 46, at: 0.72, n: 18, r: 260 }, { x: 24, y: 30, at: 1.05, n: 12, r: 170 }, { x: 77, y: 34, at: 1.3, n: 12, r: 170 }];
function Fireworks() {
  const [on, setOn] = useState(true);
  useEffect(() => { const t = setTimeout(() => setOn(false), 3200); return () => clearTimeout(t); }, []);
  if (!on) return null;
  return (
    <div className="fw" aria-hidden>
      {BURSTS.map((b, bi) => (
        <div key={bi} className="fw-burst" style={{ left: `${b.x}%`, top: `${b.y}%` }}>
          <i className="fw-flash" style={{ animationDelay: `${b.at}s` }} />
          {Array.from({ length: b.n }).map((_, i) => {
            const a = (i / b.n) * Math.PI * 2 + bi * 0.4;
            const r = b.r * (0.7 + ((i * 37) % 10) / 22);
            return (
              <span key={i} className={`fw-star ${i % 3 === 0 ? "big" : ""}`} style={{
                ["--dx" as any]: `${Math.cos(a) * r}px`, ["--dy" as any]: `${Math.sin(a) * r}px`, ["--rot" as any]: `${(i % 2 ? 1 : -1) * (180 + i * 20)}deg`,
                color: STAR_COLORS[(i + bi) % STAR_COLORS.length], animationDelay: `${b.at + (i % 4) * 0.03}s`,
              }}>★</span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function ShareSlip({ data, onClose, celebrate = false }: { data: Omit<SlipData, "handle">; onClose: () => void; celebrate?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [theme, setTheme] = useState<ThemeName>(() => {
    try { const t = localStorage.getItem("hunch-slip-theme-v3") as ThemeName; return t && t in THEMES ? t : "lavender"; } catch { return "lavender"; }
  });
  const [handle, setHandle] = useState(loadHandle);
  const [note, setNote] = useState<string | null>(null);
  // who stands on the slip. Auto: Haiko when you backed the favourite, Iiena on underdogs and on every loss.
  const [mascot, setMascot] = useState<SlipMascot>(() => {
    try { const v = localStorage.getItem("hunch-slip-mascot") as SlipMascot; return v && ["auto", "haiko", "iiena", "none"].includes(v) ? v : "auto"; } catch { return "auto"; }
  });
  const [roll, setRoll] = useState(0); // "new face": picks another expression
  const [, setArt] = useState(0);
  useEffect(() => { preloadMascots(); const t = setTimeout(() => setArt((n) => n + 1), 400); return () => clearTimeout(t); }, []);
  useEffect(() => { try { localStorage.setItem("hunch-slip-mascot", mascot); } catch {} }, [mascot]);
  const hasArt = mascotReady("haiko") || mascotReady("iiena");
  const mascotUrl = hasArt ? slipSticker(mascot, { status: data.status, odds: data.odds, sig: data.sig + (roll ? `#${roll}` : "") }) : null;

  useEffect(() => {
    if (canvas.current) drawSlip(canvas.current, { ...data, handle, mascot: mascotUrl }, theme);
    try { localStorage.setItem("hunch-slip-theme-v3", theme); } catch {}
  }, [data, handle, theme, mascotUrl]);
  useEffect(() => { saveHandle(handle); }, [handle]);
  useEffect(() => { if (!celebrate) return; const t = [setTimeout(sfx.coin, 720), setTimeout(sfx.coin, 1050), setTimeout(sfx.coin, 1300)]; return () => t.forEach(clearTimeout); }, [celebrate]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const fileName = `${BRAND.name.toLowerCase()}-slip-${data.sig.slice(0, 8)}.png`;
  const tweet = () => {
    const verb = data.status === "WON" ? "cashed" : data.status === "LOST" ? "took an L on" : "locked in";
    return `${verb} ${data.sideLabel} @ ${Math.round(data.odds * 100)}% on ${BRAND.name}\n\n"${data.q}"\n\n$${data.stake.toFixed(0)} to win $${data.tickets.toFixed(2)}`;
  };

  const download = async () => {
    sfx.click();
    const blob = await canvasBlob(canvas.current!);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = fileName; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    setNote("Saved to your downloads.");
  };

  const copy = async () => {
    sfx.click();
    try {
      const blob = await canvasBlob(canvas.current!);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      sfx.coin(); setNote("Slip copied. Paste it anywhere: X, Telegram, Discord (Ctrl+V / Cmd+V, or long-press on a phone).");
    } catch {
      sfx.error(); setNote("Your browser blocked copying images. Use Download instead.");
    }
  };

  const postToX = async () => {
    sfx.click();
    const blob = await canvasBlob(canvas.current!);
    const file = new File([blob], fileName, { type: "image/png" });
    // Phones: the share sheet sends the image straight into the X app.
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], text: tweet() }); sfx.coin(); return; } catch { /* closed the sheet */ }
    }
    // Desktop: X can't receive an image from a link, so copy it and open the composer: paste with Ctrl+V.
    let copied = false;
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); copied = true; } catch {}
    window.open(`https://x.com/intent/post?text=${encodeURIComponent(tweet())}`, "_blank", "noopener");
    setNote(copied ? "Slip copied. In the X window press Ctrl+V (Cmd+V on Mac) to drop it in, then post." : "Your browser blocked copying, so download the slip and attach it in X.");
    if (!copied) download();
  };

  return (
    <div className={`overlay ${celebrate ? "share-fx" : ""}`} onClick={onClose}>
      {celebrate && <Fireworks />}
      <div className={`share ${celebrate ? "fx" : ""}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Share your slip">
        <div className="share-head">
          <h3>Flex your slip</h3>
          <button className="x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <canvas ref={canvas} className="share-canvas" />
        {hasArt && (
          <div className="mascot-toggle" role="radiogroup" aria-label="Who's on your slip">
            <button role="radio" aria-checked={mascot === "auto"} className={`mt-btn auto ${mascot === "auto" ? "on" : ""}`} onClick={() => { sfx.chip(); setMascot("auto"); }}><span>Auto<small>by your pick</small></span></button>
            {(["haiko", "iiena"] as MascotName[]).filter(mascotReady).map((k) => (
              <button key={k} role="radio" aria-checked={mascot === k} className={`mt-btn ${k} ${mascot === k ? "on" : ""}`} style={{ ["--m" as any]: MASCOTS[k].color }} onClick={() => { sfx.chip(); setMascot(k); }}>
                <img src={MASCOTS[k].img} alt="" /><span>{MASCOTS[k].name}<small>{MASCOTS[k].jp}</small></span>
              </button>
            ))}
            <button role="radio" aria-checked={mascot === "none"} className={`mt-btn none ${mascot === "none" ? "on" : ""}`} onClick={() => { sfx.chip(); setMascot("none"); }}><span>No one</span></button>
          </div>
        )}
        {hasArt && mascot !== "none" && (
          <button className="mt-roll" onClick={() => { sfx.chip(); setRoll((n) => n + 1); }}>🎲 New face</button>
        )}
        <div className="share-controls">
          <div className="swatches">
            {(Object.keys(THEMES) as ThemeName[]).map((t) => (
              <button key={t} aria-label={`${t} slip`} className={`swatch ${theme === t ? "on" : ""}`} style={{ background: THEMES[t].frame }} onClick={() => { sfx.chip(); setTheme(t); }} />
            ))}
          </div>
          <label className="handle">
            <span>@</span>
            <input placeholder="yourhandle" value={handle} maxLength={24} onChange={(e) => setHandle(e.target.value.replace(/[^A-Za-z0-9_]/g, ""))} />
          </label>
        </div>
        <div className="share-actions">
          <button className="btn huge" style={{ ["--bg" as any]: "#fff4fb", ["--fg" as any]: "#150b22", ["--edge" as any]: "#b39acb" }} onClick={postToX}>Post on 𝕏</button>
          <button className="btn ghost huge" onClick={copy}>📋 Copy</button>
          <button className="btn ghost huge" onClick={download}>⬇ Download</button>
        </div>
        {note && <div className="share-note">{note}</div>}
      </div>
    </div>
  );
}
