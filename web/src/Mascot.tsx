// HUNCH mascots: Haiko (はい, mint, YES) and Iiena (いいえ, red, NO).
// Pick a YES side anywhere and Haiko pops up from the corner; pick NO and Iiena does.
// Every pick button already calls sfx.pick(), which fires a "hunch:pick" event: this listens for it.
import { useEffect, useRef, useState } from "react";

export type MascotName = "haiko" | "iiena";
export const MASCOTS: Record<MascotName, { name: string; jp: string; img: string; color: string; side: "yes" | "no"; lines: string[] }> = {
  haiko: {
    name: "Haiko", jp: "ハイコ", img: "/mascots/haiko.png", color: "#7cf5c9", side: "yes",
    lines: ["はい! Let's gooo", "Hai hai, believer!", "Yes gang, I like it", "Ooh, bold. Hai!", "Locking in? はい!"],
  },
  iiena: {
    name: "Iiena", jp: "イイナ", img: "/mascots/iiena.png", color: "#ff5ea8", side: "no",
    lines: ["いいえ. Not happening.", "Fading it? Smart.", "いいな~ cold blooded", "Iie iie iie", "Bet against? Cute."],
  },
};
export const mascotFor = (side: "yes" | "no"): MascotName => (side === "yes" ? "haiko" : "iiena");

// Slip stickers: Haiko stands on bets on the favourite, Iiena on underdog bets, and Iiena shows up on every loss.
type Mood = "open" | "won" | "lost";
const STICKERS: Record<MascotName, Record<Mood, string[]>> = {
  haiko: {
    open: ["01-cheer", "02-thumbs-up", "03-point-wink", "21-determined", "17-ticket", "11-pray", "15-smug"],
    won: ["07-jump", "04-proud", "05-peace", "06-happy-tears", "18-coins", "24-heart-hands"],
    lost: ["13-crying", "14-sulk", "12-facepalm"],
  },
  iiena: {
    open: ["01-smirk", "02-tongue-wink", "04-arms-crossed", "08-shrug-told-you", "18-ticket", "21-thinking"],
    won: ["07-victory-peace", "09-point-laugh", "10-sip", "20-kiss"],
    lost: ["05-laugh-behind-hand", "06-bye-bye", "03-slow-clap", "11-nails-bored", "24-gg-nod"],
  },
};
export type SlipMascot = "auto" | MascotName | "none";
/** The sticker for a slip. Same slip always gets the same face (picked from its signature), different slips differ. */
export function slipSticker(choice: SlipMascot, d: { status: string; odds: number; sig: string }): string | null {
  if (choice === "none") return null;
  const mood: Mood = d.status === "LOST" ? "lost" : d.status === "WON" ? "won" : "open";
  const who: MascotName = choice !== "auto" ? choice : mood === "lost" ? "iiena" : d.odds >= 0.5 ? "haiko" : "iiena";
  const list = STICKERS[who][mood];
  let h = 0;
  for (const ch of d.sig || "x") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const flip = (h >>> 5) & 1 ? "#flip" : ""; // about half the slips get her mirrored, so she faces the other way
  return `/mascots/stickers-v2/${who}/${who}-${list[h % list.length]}.webp${flip}`;
}

/** Which mascot images actually exist (art can land later; until then nothing pops). */
const ready: Partial<Record<MascotName, boolean>> = {};
export function preloadMascots() {
  (Object.keys(MASCOTS) as MascotName[]).forEach((k) => {
    const img = new Image();
    img.onload = () => { ready[k] = img.naturalWidth > 0; };
    img.onerror = () => { ready[k] = false; };
    img.src = MASCOTS[k].img;
  });
}
export const mascotReady = (k: MascotName) => !!ready[k];

const OFF_KEY = "hunch-mascot-pops-off";
export const popsOff = () => { try { return localStorage.getItem(OFF_KEY) === "1"; } catch { return false; } };
export const setPopsOff = (off: boolean) => { try { localStorage.setItem(OFF_KEY, off ? "1" : "0"); } catch {} };

const LOSS_LINES = ["Called it. いいえ~", "Bye bye, ticket.", "GG. Next one?", "Told you so.", "Ouch. Iie iie."];
/** Tell the mascots a bet just lost: Iiena pops up with a loss face. */
export const announceLoss = (sig: string) => { try { window.dispatchEvent(new CustomEvent("hunch:lost", { detail: { sig } })); } catch {} };

export function MascotPop() {
  const [pop, setPop] = useState<{ k: MascotName; line: string; id: number; img?: string } | null>(null);
  const hide = useRef<number | undefined>(undefined);
  useEffect(() => {
    preloadMascots();
    const on = (e: Event) => {
      const yes = (e as CustomEvent<{ yes: boolean }>).detail?.yes;
      const k = mascotFor(yes ? "yes" : "no");
      if (popsOff() || !mascotReady(k)) return;
      const lines = MASCOTS[k].lines;
      setPop({ k, line: lines[Math.floor(Math.random() * lines.length)], id: Date.now() });
      window.clearTimeout(hide.current);
      hide.current = window.setTimeout(() => setPop(null), 2200);
    };
    const onLost = (e: Event) => {
      if (popsOff() || !mascotReady("iiena")) return;
      const sig = (e as CustomEvent<{ sig: string }>).detail?.sig || String(Date.now());
      setPop({ k: "iiena", line: LOSS_LINES[Math.floor(Math.random() * LOSS_LINES.length)], id: Date.now(), img: slipSticker("iiena", { status: "LOST", odds: 0, sig }) || undefined });
      window.clearTimeout(hide.current);
      hide.current = window.setTimeout(() => setPop(null), 2800);
    };
    window.addEventListener("hunch:pick", on);
    window.addEventListener("hunch:lost", onLost);
    return () => { window.removeEventListener("hunch:pick", on); window.removeEventListener("hunch:lost", onLost); window.clearTimeout(hide.current); };
  }, []);
  if (!pop) return null;
  const m = MASCOTS[pop.k];
  return (
    <div key={pop.id} className={`mascot-pop ${pop.k} ${pop.img ? "sticker" : ""}`} style={{ ["--m" as any]: m.color }} aria-live="polite">
      <div className="mp-bubble"><b>{m.name}</b><span>{pop.line}</span></div>
      <img src={pop.img || m.img} alt={m.name} draggable={false} />
    </div>
  );
}
