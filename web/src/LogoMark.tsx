// The HUNCH mark: an H whose legs are arrows. Mint leg points up (YES), pink leg points down (NO),
// a white bar joins them (you pick a side). Leaned forward like a sports badge, with a lemon spark by the wordmark.
export const MARK = { ink: "#150b22", frame: "#c6a4ff", yes: "#7cf5c9", no: "#ff5ea8", bar: "#fff4fb", spark: "#fff36b" };

type Pt = [number, number];
// shapes on a 120 x 120 grid, before the forward lean
const UP: Pt[] = [[26, 96], [26, 47], [15, 47], [34, 18], [53, 47], [42, 47], [42, 96]];
const DOWN: Pt[] = [[78, 24], [78, 73], [67, 73], [86, 102], [105, 73], [94, 73], [94, 24]];
const BAR: Pt[] = [[40, 53], [80, 53], [80, 67], [40, 67]]; // drawn first so the legs sit on top
const LEAN = Math.tan((9 * Math.PI) / 180);
const lean = ([x, y]: Pt): Pt => [x - (y - 60) * LEAN, y];
const pts = (p: Pt[]) => p.map(lean).map(([x, y]) => `${x.toFixed(1)},${y}`).join(" ");

/** Icon only (rounded square). */
export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <rect x="5" y="5" width="110" height="110" rx="30" fill={MARK.ink} stroke={MARK.frame} strokeWidth="6" />
      <g strokeLinejoin="round" strokeWidth="5">
        <polygon points={pts(BAR)} fill={MARK.bar} stroke={MARK.bar} />
        <polygon points={pts(UP)} fill={MARK.yes} stroke={MARK.yes} />
        <polygon points={pts(DOWN)} fill={MARK.no} stroke={MARK.no} />
      </g>
    </svg>
  );
}

/** Same mark on a canvas (share slips). x, y = top-left; s = size in px. */
export function drawMark(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const k = s / 120;
  c.save();
  c.translate(x, y); c.scale(k, k);
  c.beginPath(); c.roundRect(5, 5, 110, 110, 30);
  c.fillStyle = MARK.ink; c.fill();
  c.lineWidth = 6; c.strokeStyle = MARK.frame; c.stroke();
  c.lineJoin = "round"; c.lineWidth = 5;
  const poly = (p: Pt[], col: string) => {
    c.beginPath(); p.map(lean).forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath();
    c.fillStyle = col; c.strokeStyle = col; c.fill(); c.stroke();
  };
  poly(BAR, MARK.bar); poly(UP, MARK.yes); poly(DOWN, MARK.no);
  c.restore();
}

/** Leaning wordmark + swoosh on a canvas. x = left, y = text middle. Returns width used. */
export function drawWord(c: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, fill: string, swoosh: string = MARK.frame) {
  c.save();
  c.font = `800 ${px}px "Bricolage Grotesque", system-ui, sans-serif`;
  c.textBaseline = "middle"; c.textAlign = "left";
  const w = c.measureText(text).width;
  c.translate(x, y); c.transform(1, 0, -0.18, 1, 0, 0);
  c.fillStyle = fill; c.fillText(text, 0, 0);
  // swoosh: thin at the left, fat on the right, under the letters
  const sy = px * 0.62;
  c.beginPath();
  c.moveTo(px * 0.05, sy + px * 0.1);
  c.quadraticCurveTo(w * 0.5, sy - px * 0.02, w * 1.02, sy - px * 0.12);
  c.lineTo(w * 1.0, sy - px * 0.02);
  c.quadraticCurveTo(w * 0.5, sy + px * 0.12, px * 0.05, sy + px * 0.1);
  c.closePath(); c.fillStyle = swoosh; c.fill();
  // lemon sparkle off the top-right corner
  const r = px * 0.16, cx = w + px * 0.2, cy = -px * 0.42, q = r * 0.24;
  c.beginPath(); c.moveTo(cx, cy - r); c.lineTo(cx + q, cy - q); c.lineTo(cx + r, cy); c.lineTo(cx + q, cy + q);
  c.lineTo(cx, cy + r); c.lineTo(cx - q, cy + q); c.lineTo(cx - r, cy); c.lineTo(cx - q, cy - q); c.closePath();
  c.fillStyle = MARK.spark; c.fill();
  c.restore();
  return w;
}
