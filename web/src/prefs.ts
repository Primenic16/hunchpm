// What the player told us in the first-open survey: topics they follow, how they like to play, how much they want on screen.
// Lives in localStorage; signed-in players also keep a copy on their player record (POST /api/prefs, read back via /api/me).

export type TopicKey = "NBA" | "SOCCER" | "SPORTS" | "ESPORTS" | "CRYPTO" | "POLITICS" | "CULTURE" | "TECH" | "HUNCH";
export type Density = "simple" | "detailed";
export type Play = "quick" | "deep";
export interface Prefs { topics: TopicKey[]; play: Play; density: Density; v: 1 }

/** A topic: label, icon, where its chip goes, and how to ask /api/world for its markets (null = HUNCH originals). */
export interface Topic {
  key: TopicKey; label: string; icon: string;
  nav: { filter: string; sport?: string; league?: string; wtag?: string };
  world: { tag: string; sport?: string } | null;
}
export const TOPICS: Topic[] = [
  { key: "NBA", label: "NBA", icon: "🏀", nav: { filter: "SPORTS", sport: "NBA", league: "" }, world: { tag: "ALL", sport: "NBA" } },
  { key: "SOCCER", label: "Soccer", icon: "⚽", nav: { filter: "SPORTS", sport: "SOCCER", league: "" }, world: { tag: "ALL", sport: "SOCCER" } },
  { key: "SPORTS", label: "All sports", icon: "🏆", nav: { filter: "SPORTS", sport: "ALL", league: "" }, world: { tag: "ALL", sport: "ALL" } },
  { key: "ESPORTS", label: "Esports", icon: "🎮", nav: { filter: "WORLD", wtag: "ESPORTS" }, world: { tag: "ESPORTS" } },
  { key: "CRYPTO", label: "Crypto", icon: "🪙", nav: { filter: "WORLD", wtag: "CRYPTO" }, world: { tag: "CRYPTO" } },
  { key: "POLITICS", label: "Politics", icon: "🏛️", nav: { filter: "WORLD", wtag: "POLITICS" }, world: { tag: "POLITICS" } },
  { key: "CULTURE", label: "Culture", icon: "🎬", nav: { filter: "WORLD", wtag: "CULTURE" }, world: { tag: "CULTURE" } },
  { key: "TECH", label: "Tech", icon: "💻", nav: { filter: "WORLD", wtag: "TECH" }, world: { tag: "TECH" } },
  { key: "HUNCH", label: "HUNCH originals", icon: "🤖", nav: { filter: "HUNCH" }, world: null },
];
export const topicOf = (k: TopicKey) => TOPICS.find((t) => t.key === k)!;

export const DEFAULT_PREFS: Prefs = { topics: [], play: "quick", density: "simple", v: 1 };
const KEY = "hunch-prefs-v1";

/** Keep only values we know, so a bad copy (old browser, server) can't break the page. */
export function cleanPrefs(x: any): Prefs | null {
  if (!x || typeof x !== "object") return null;
  const topics = Array.isArray(x.topics) ? x.topics.filter((t: any) => TOPICS.some((k) => k.key === t)).slice(0, TOPICS.length) : [];
  return {
    topics: [...new Set(topics)] as TopicKey[],
    play: x.play === "deep" ? "deep" : "quick",
    density: x.density === "detailed" ? "detailed" : "simple",
    v: 1,
  };
}
/** null = never answered (show the survey). */
export function loadPrefs(): Prefs | null {
  try { return cleanPrefs(JSON.parse(localStorage.getItem(KEY) || "null")); } catch { return null; }
}
export function savePrefs(p: Prefs) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {}
}
/** Copy to the player's record. Only called for signed-in players; failures are quiet (the local copy is the truth). */
export function pushPrefs(wallet: string, p: Prefs) {
  return fetch("/api/prefs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet, prefs: p }) }).catch(() => {});
}
export async function pullPrefs(wallet: string): Promise<Prefs | null> {
  try { const j = await (await fetch(`/api/me?wallet=${wallet}`)).json(); return cleanPrefs(j.prefs); } catch { return null; }
}
