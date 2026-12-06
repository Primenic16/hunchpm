// Draws a shareable bet slip as a 1080x1350 portrait image (phone-first, fills the X feed on mobile).
import { BRAND } from "./brand";
import { drawMark, drawWord, MARK } from "./LogoMark";

export type SlipStatus = "OPEN" | "WON" | "LOST" | "CASHED OUT";
export interface SlipData {
  q: string; cat: string; sideLabel: string; side: "yes" | "no"; odds: number;
  stake: number; tickets: number; status: SlipStatus; handle: string; at: number; sig: string;
  legs?: { label: string; q: string; side: "yes" | "no"; price: number; result: "won" | "lost" | null }[]; // combo tickets
  hunch?: number | null; // the player's own chance from Hunch Check (0..1)
  mascot?: string | null; // image url of Haiko / Iiena standing on the ticket, or none
}
const imgCache = new Map<string, Promise<HTMLImageElement | null>>();
function loadImg(src: string) {
  if (!imgCache.has(src)) imgCache.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
  return imgCache.get(src)!;
}
export const THEMES = {
  lavender: { frame: "#c6a4ff", frame2: "#9f7ae8", text: "#150b22" },
  grape: { frame: "#2b1844", frame2: "#150b22", text: "#fff4fb" },
  mint: { frame: "#7cf5c9", frame2: "#4fd6a8", text: "#150b22" },
  bubblegum: { frame: "#ff5ea8", frame2: "#e0408a", text: "#ffffff" },
  lemon: { frame: "#fff36b", frame2: "#f0d43a", text: "#150b22" },
  sky: { frame: "#3de0ff", frame2: "#1fb8db", text: "#150b22" },
} as const;
export type ThemeName = keyof typeof THEMES;

export const SLIP_W = 1080, SLIP_H = 1350;
const W = SLIP_W, H = SLIP_H;
const DISPLAY = '"Bricolage Grotesque", system-ui, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, monospace';
const YES = "#7cf5c9", NO = "#ff5ea8", SUN = "#fff36b", INK = "#150b22", CARD = "#211235", MUTED = "#b39acb";

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
function wrap(c: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (c.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const keep = lines.slice(0, maxLines);
    let last = keep[maxLines - 1];
    while (c.measureText(last + "…").width > maxW && last.length > 1) last = last.slice(0, -1);
    keep[maxLines - 1] = last + "…";
    return keep;
  }
  return lines;
}

export async function drawSlip(canvas: HTMLCanvasElement, d: SlipData, themeName: ThemeName) {
  await Promise.all([
    document.fonts.load(`800 60px ${DISPLAY}`), document.fonts.load(`700 20px ${DISPLAY}`), document.fonts.load(`800 30px ${MONO}`),
  ]).catch(() => {});
  const t = THEMES[themeName];
  const mascot = d.mascot ? await loadImg(d.mascot) : null;
  const MW = mascot ? 290 : 0; // room kept free on the right for her
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d")!;
  const sideCol = d.side === "yes" ? YES : NO;

  // frame with soft stripes
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, t.frame); g.addColorStop(1, t.frame2);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.save(); c.globalAlpha = 0.1; c.strokeStyle = "#fff"; c.lineWidth = 22;
  for (let x = -H; x < W; x += 72) { c.beginPath(); c.moveTo(x, H); c.lineTo(x + H, 0); c.stroke(); }
  c.restore();

  // header on the frame: logo left, handle right
  drawMark(c, 50, 52, 76);
  c.textBaseline = "middle";
  c.textAlign = "left"; c.fillStyle = t.text; c.font = `800 50px ${DISPLAY}`;
  drawWord(c, BRAND.name, 150, 88, 54, t.text, t.frame === MARK.frame ? MARK.ink : MARK.frame);
  c.textAlign = "right"; c.font = `800 38px ${DISPLAY}`;
  c.fillText(d.handle ? `@${d.handle.replace(/^@/, "")}` : "", W - 50, 92);

  // ticket body
  const bx = 50, by = 170, bw = W - 100, bh = H - 230;
  c.save();
  rr(c, bx, by, bw, bh, 36); c.clip();
  c.fillStyle = CARD; c.fillRect(bx, by, bw, bh);
  c.fillStyle = sideCol; c.fillRect(bx, by, bw, 14);
  c.restore();
  // notches + dashed tear line across the ticket
  const tearY = by + 740;
  c.fillStyle = t.frame2;
  [[bx, tearY], [bx + bw, tearY]].forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 26, 0, Math.PI * 2); c.fill(); });
  c.strokeStyle = "#3d2660"; c.lineWidth = 4; c.setLineDash([14, 14]);
  c.beginPath(); c.moveTo(bx + 40, tearY); c.lineTo(bx + bw - 40, tearY); c.stroke(); c.setLineDash([]);

  // chips
  c.textAlign = "left"; c.textBaseline = "alphabetic";
  const chip = (x: number, y: number, label: string, bg: string, fg: string) => {
    c.font = `800 24px ${MONO}`;
    const w = c.measureText(label).width + 36;
    c.fillStyle = bg; rr(c, x, y, w, 48, 14); c.fill();
    c.fillStyle = fg; c.fillText(label, x + 18, y + 33);
    return x + w + 12;
  };
  const statusCol = d.status === "WON" ? [YES, INK] : d.status === "LOST" ? ["#3a1c28", "#ff9aa9"] : d.status === "CASHED OUT" ? [SUN, INK] : ["#33204f", "#e6d7ff"];
  const px = bx + 56;
  const cx = chip(px, by + 52, d.cat.toUpperCase().slice(0, 22), INK, MUTED);
  chip(cx, by + 52, d.status, statusCol[0], statusCol[1]);

  if (d.legs?.length) drawLegs(c, d, px, by + 130, tearY - 44, bw - 112);
  else {
  // question: the biggest size that fits, then the question + pick block is centred in the top half
  const hbY = tearY - 96;
  const top = by + 130, bottom = hbY - 70;
  let size = 66, lines: string[] = [];
  for (const s of [108, 96, 86, 76, 66]) {
    c.font = `800 ${s}px ${DISPLAY}`;
    const l = wrap(c, d.q, bw - 112, 6);
    if (l.length * s * 1.14 + 144 <= bottom - top && !l[l.length - 1].endsWith("…") && l.length <= 4) { size = s; lines = l; break; }
  }
  if (!lines.length) { c.font = `800 ${size}px ${DISPLAY}`; lines = wrap(c, d.q, bw - 112, 4); }
  const lh = size * 1.14;
  const blockH = lines.length * lh + 144;
  const qTop = top + Math.max(0, (bottom - top - blockH) / 2);
  c.fillStyle = "#fff4fb"; c.font = `800 ${size}px ${DISPLAY}`;
  lines.forEach((l, i) => c.fillText(l, px, qTop + size * 0.92 + i * lh));

  // the pick
  const pickY = qTop + lines.length * lh + 44;
  c.font = `800 54px ${DISPLAY}`;
  const pw = Math.min(c.measureText(d.sideLabel).width + 64, bw - 112 - 220);
  c.fillStyle = sideCol; rr(c, px, pickY, pw, 92, 24); c.fill();
  c.fillStyle = d.side === "yes" ? INK : "#fff";
  c.fillText(wrap(c, d.sideLabel, pw - 56, 1)[0], px + 32, pickY + 64);
  c.fillStyle = MUTED; c.font = `800 42px ${MONO}`;
  c.fillText(`@ ${Math.round(d.odds * 100)}%`, px + pw + 24, pickY + 62);

  // health bar of the odds
  const hbW = bw - 112 - MW;
  c.fillStyle = MUTED; c.font = `800 22px ${MONO}`;
  if (d.hunch != null) {
    const e = Math.round(d.hunch * 100) - Math.round(d.odds * 100);
    c.fillText(`CROWD ${Math.round(d.odds * 100)}%  ·  `, px, hbY - 18);
    const cw = c.measureText(`CROWD ${Math.round(d.odds * 100)}%  ·  `).width;
    c.fillStyle = SUN; c.fillText(`MY HUNCH ${Math.round(d.hunch * 100)}%${e ? ` (${e > 0 ? "+" : ""}${e})` : ""}`, px + cw, hbY - 18);
  } else
  c.fillText(`CROWD AT ENTRY · ${d.sideLabel.toUpperCase().slice(0, 24)} ${Math.round(d.odds * 100)}%`, px, hbY - 18);
  c.fillStyle = "#0f0718"; rr(c, px, hbY, hbW, 30, 15); c.fill();
  const fill = Math.max(0.04, d.odds);
  c.fillStyle = sideCol; rr(c, px, hbY, hbW * fill, 30, 15); c.fill();
  c.fillStyle = "rgba(255,255,255,.45)"; rr(c, px + 10, hbY + 6, Math.max(0, hbW * fill - 20), 7, 4); c.fill();
  if (d.hunch != null) { // my hunch: a yellow pin on the crowd's bar
    const hx = px + hbW * Math.min(0.98, Math.max(0.02, d.hunch));
    c.fillStyle = SUN; rr(c, hx - 5, hbY - 8, 10, 46, 5); c.fill();
    c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
  }
  } // end single-pick block

  // stub: the payout big, then stake + multiplier
  const money = (n: number) => `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const stat = (x: number, y: number, label: string, value: string, col: string, size: number) => {
    c.fillStyle = MUTED; c.font = `800 22px ${MONO}`; c.fillText(label, x, y);
    c.fillStyle = col; c.font = `800 ${size}px ${MONO}`; c.fillText(value, x, y + size + 8);
  };
  const lost = d.status === "LOST";
  stat(px, tearY + 64, d.status === "WON" ? "WON" : lost ? "STAKE LOST" : "TO WIN", money(lost ? d.stake : d.tickets), lost ? "#ff9aa9" : SUN, 104);
  stat(px, tearY + 212, "STAKE", money(d.stake), "#fff4fb", 50);
  stat(px + 440, tearY + 212, "MULTIPLIER", `x${(d.tickets / Math.max(d.stake, 1e-9)).toFixed(2)}`, "#c6a4ff", 50);

  // barcode from the tx signature + date
  let bxp = px; const bcY = by + bh - 70;
  for (const ch of d.sig.slice(0, 44)) {
    const w = 3 + (ch.charCodeAt(0) % 5);
    c.fillStyle = "#fff4fb"; c.fillRect(bxp, bcY - 10, w, 46); bxp += w + 4;
    if (bxp > px + (mascot ? 250 : 360)) break;
  }
  c.fillStyle = MUTED; c.font = `700 22px ${MONO}`; c.textAlign = "right";
  c.fillText(new Date(d.at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) + " · devnet", bx + bw - 56 - MW, bcY + 28);
  c.textAlign = "left";

  // the mascot stands in the bottom-right corner, stepping out over the frame
  if (mascot) {
    const square = mascot.naturalHeight < mascot.naturalWidth * 1.2;
    const boxW = square ? 360 : 380, boxH = square ? 360 : 600;
    const s = Math.min(boxW / mascot.naturalWidth, boxH / mascot.naturalHeight);
    const w = mascot.naturalWidth * s, h = mascot.naturalHeight * s;
    c.save();
    c.shadowColor = "rgba(0,0,0,.45)"; c.shadowBlur = 30; c.shadowOffsetY = 8;
    if (d.mascot?.endsWith("#flip")) { c.translate(W + 18, H - h); c.scale(-1, 1); c.drawImage(mascot, 0, 0, w, h); } // mirrored: same spot, facing the other way
    else c.drawImage(mascot, W - w + 18, H - h, w, h);
    c.restore();
  }
}

/** Combo ticket: a headline, then one row per pick with its side, chance and result. */
function drawLegs(c: CanvasRenderingContext2D, d: SlipData, x: number, top: number, bottom: number, w: number) {
  const legs = d.legs!;
  c.textAlign = "left"; c.textBaseline = "alphabetic";
  c.fillStyle = "#fff4fb"; c.font = `800 76px ${DISPLAY}`;
  c.fillText(`${legs.length}-PICK COMBO`, x, top + 70);
  c.fillStyle = SUN; c.font = `800 58px ${MONO}`; c.textAlign = "right";
  c.fillText(d.sideLabel, x + w, top + 66);
  c.textAlign = "left";
  const y0 = top + 112, rowH = Math.min(150, (bottom - y0) / legs.length);
  legs.forEach((l, i) => {
    const y = y0 + i * rowH, h = rowH - 14;
    const col = l.side === "yes" ? YES : NO;
    c.fillStyle = "#2b1844"; rr(c, x, y, w, h, 20); c.fill();
    c.fillStyle = col; rr(c, x, y, 12, h, 6); c.fill();
    // result badge on the right
    const badge = l.result === "won" ? ["✓", YES] : l.result === "lost" ? ["✕", NO] : [`${Math.round(l.price * 100)}%`, MUTED];
    c.font = `800 ${Math.round(h * 0.42)}px ${MONO}`; c.textAlign = "right"; c.fillStyle = badge[1];
    c.fillText(badge[0], x + w - 24, y + h * 0.64);
    const bw = c.measureText(badge[0]).width + 40;
    c.textAlign = "left";
    c.fillStyle = col; c.font = `800 ${Math.round(h * 0.4)}px ${DISPLAY}`;
    c.fillText(wrap(c, l.label, w - bw - 60, 1)[0], x + 36, y + h * 0.46);
    c.fillStyle = MUTED; c.font = `700 ${Math.round(h * 0.25)}px ${DISPLAY}`;
    c.fillText(wrap(c, l.q, w - bw - 60, 1)[0], x + 36, y + h * 0.84);
  });
}

export function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("could not make image"))), "image/png"));
}
