// HUNCH icon set: one 24px grid, 2px rounded strokes, a soft duotone fill. Replaces emoji in buttons.
import type { ReactNode } from "react";

type P = { size?: number; className?: string };
const I = ({ size = 18, className, children }: P & { children: ReactNode }) => (
  <svg className={`ico ${className ?? ""}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">{children}</svg>
);
const soft = { fill: "currentColor", fillOpacity: 0.22, stroke: "none" } as const;

export const IcWallet = (p: P) => <I {...p}><rect x="3" y="6" width="18" height="13" rx="3" style={soft} /><path d="M3 9a3 3 0 0 1 3-3h11V4.5" /><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M21 11h-4a1.5 1.5 0 0 0 0 3h4" /></I>;
export const IcGift = (p: P) => <I {...p}><rect x="4" y="10" width="16" height="10" rx="2" style={soft} /><rect x="3" y="7" width="18" height="4" rx="1.5" /><path d="M5 11v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7M12 7v13" /><path d="M12 7C10.5 3.5 7 4 7.5 6s4.5 1 4.5 1Zm0 0c1.5-3.5 5-3 4.5-1S12 7 12 7Z" /></I>;
export const IcFlame = (p: P) => <I {...p}><path d="M12 21c-4 0-7-2.8-7-6.6 0-3.7 3-5.6 3.6-9.4 2.5 1.3 3.7 3.5 3.8 5.5C13.6 9.3 14.5 7.7 15 6c2.6 2.2 4 5.3 4 8.4C19 18.2 16 21 12 21Z" style={soft} /><path d="M12 21c-4 0-7-2.8-7-6.6 0-3.7 3-5.6 3.6-9.4 2.5 1.3 3.7 3.5 3.8 5.5C13.6 9.3 14.5 7.7 15 6c2.6 2.2 4 5.3 4 8.4C19 18.2 16 21 12 21Z" /><path d="M12 21c-1.7 0-3-1.2-3-2.9 0-1.8 1.6-2.6 2-4.6 1.6 1 4 2.6 4 4.6 0 1.7-1.3 2.9-3 2.9Z" /></I>;
export const IcSwords = (p: P) => <I {...p}><path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2" /><path d="M9.5 17.5 21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2" /></I>;
export const IcTrophy = (p: P) => <I {...p}><path d="M7 4h10v5a5 5 0 0 1-10 0Z" style={soft} /><path d="M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v3M8 20h8M9.5 17h5l.5 3h-6Z" /></I>;
export const IcBets = (p: P) => <I {...p}><rect x="4" y="3" width="16" height="18" rx="2.5" style={soft} /><path d="M6.5 3h11A2.5 2.5 0 0 1 20 5.5V21l-2.7-1.6L14.7 21 12 19.4 9.3 21l-2.6-1.6L4 21V5.5A2.5 2.5 0 0 1 6.5 3Z" /><path d="M8 8.5h8M8 12.5h5" /></I>;
export const IcHome = (p: P) => <I {...p}><path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19Z" style={soft} /><path d="M3 11 12 4l9 7M5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V9.5M10 20.5v-6h4v6" /></I>;
export const IcSound = (p: P) => <I {...p}><path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4Z" style={soft} /><path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4ZM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></I>;
export const IcMute = (p: P) => <I {...p}><path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4Z" style={soft} /><path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4ZM16 9.5l5 5M21 9.5l-5 5" /></I>;
export const IcCoin = (p: P) => <I {...p}><circle cx="12" cy="12" r="8.5" style={{ fill: "currentColor", stroke: "none" }} /><path d="M14.6 9.3c-.5-.9-1.5-1.3-2.6-1.3-1.5 0-2.6.8-2.6 2s1.2 1.6 2.6 2 2.7.8 2.7 2-1.2 2-2.7 2c-1.2 0-2.2-.5-2.7-1.4M12 6.5V8M12 16v1.5" stroke="var(--ink)" /></I>;
/** X (Twitter) mark, drawn as two strokes so it matches the set. */
export const IcX = (p: P) => <I {...p}><path d="M5 4h4l10 16h-4Z" style={soft} /><path d="M5 4h4l10 16h-4ZM19 4l-6.2 7M5 20l6.2-7" /></I>;
export const IcGear = (p: P) => <I {...p}><circle cx="12" cy="12" r="3.2" style={soft} /><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" /></I>;
