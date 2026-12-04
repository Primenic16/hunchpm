// UX screenshots of HUNCH (dev server at :5173) in headless Edge, desktop + phone.
// Usage: node scripts/ux_shots.mjs <tag> [only=a,b]   -> hunch/shots/ux/<tag>_<screen>_<desk|phone>.png
// One fixed browser profile so the same test wallet is reused every run (no new players each time).
import { spawn, spawnSync } from "node:child_process";
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "../../shots/ux");
const tag = process.argv[2] || "test";
const only = (process.argv[3] || "").split(",").filter(Boolean);
const URL0 = process.env.URL || "http://localhost:5173/";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PORT = 9400 + Math.floor(Math.random() * 400);
const PROFILE = process.env.PROFILE || join(tmpdir(), "hunch-ux-shots-profile");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// in-page helpers: click the first visible element whose text contains t (or matches a selector)
const HELP = `window.__clk = (t, sel) => { const els = [...document.querySelectorAll(sel || 'button, a, [role=button]')];
  const e = els.find((x) => x.offsetParent !== null && (!t || (x.textContent || '').toLowerCase().includes(t.toLowerCase()) || (x.title || '').toLowerCase().includes(t.toLowerCase()) || (x.getAttribute('aria-label') || '').toLowerCase().includes(t.toLowerCase())));
  if (!e) return 'MISSING ' + (t || sel); e.click(); return 'ok'; };`;

// screen name -> [JS steps run after a fresh load, full page?]
const SCREENS = {
  home: [[], true],
  survey: [["localStorage.removeItem('hunch-prefs-v1'); location.reload()", "WAIT"], false],
  slip: [["__clk('', '.row.vsrow .ob')", "SHORT"], false],
  soccer: [["__clk('Soccer', '.mi.sub, .c2')", "SHORT", "__clk('', '.btns.three .ob')", "SHORT"], false],
  drawer: [["__clk('Markets', '.c2.menu-btn')"], false],
  ending: [["__clk('Ending soon', '.mi')", "SHORT"], false],
  research: [["__clk('Research', '.card button')"], false],
  bets: [["__clk('bets')"], false],
  board: [["__clk('Board')"], false],
  feed: [["__clk('Feed')"], false],
  duel: [["__clk('1v1')"], false],
  nba: [["__clk('NBA', '.mi, .c2')", "SHORT"], true],
  connect: [["__clk('Connect')"], false],
  settings: [["__clk('Settings')"], false],
  originals: [["__clk('HUNCH originals', '.mi')", "SLEEP", "document.querySelectorAll('.row').length + ' rows'"], false],
  survey2: [["localStorage.removeItem('hunch-prefs-v1'); location.reload()", "WAIT", "__clk('NBA', '.sv-topic')", "__clk('Crypto', '.sv-topic')", "__clk('originals', '.sv-topic')", "__clk('Next')"], false],
  survey3: [["localStorage.removeItem('hunch-prefs-v1'); location.reload()", "WAIT", "__clk('NBA', '.sv-topic')", "__clk('Next')", "__clk('Quick', '.sv-card')"], false],
  boardopen: [["__clk('Board')", "__clk('', '.lb-earn summary')"], false],
  slipdetails: [["__clk('', '.row.vsrow .ob')", "SHORT", "__clk('Details', '.det-toggle')"], false],
};
// PREFS='{"topics":["NBA"],...}' answers the survey for every screen except the survey ones
const PREFS = process.env.PREFS || "";

// a run that died early can leave its Edge open on our profile: stop it by the PID that run saved
const PIDFILE = join(tmpdir(), "hunch-ux-shots.pid");
if (existsSync(PIDFILE)) spawnSync("taskkill", ["/PID", readFileSync(PIDFILE, "utf8").trim(), "/T", "/F"], { stdio: "ignore" });
const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, "--window-size=1440,900",
  "--no-first-run", "--no-default-browser-check", "--mute-audio", "--edge-skip-compat-layer-relaunch", "about:blank"], { stdio: "ignore" });
writeFileSync(PIDFILE, String(edge.pid));
let target;
for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((x) => x.type === "page"); } catch {} }
if (!target) { spawnSync("taskkill", ["/PID", String(edge.pid), "/T", "/F"], { stdio: "ignore" }); throw new Error("devtools not reachable"); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pending = new Map(); const logs = [];
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") logs.push(`EXC: ${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") logs.push(`ERR: ${m.params.args.map((a) => a.value ?? a.description).join(" ")}`);
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); return r.result?.result?.value; };
await send("Runtime.enable"); await send("Page.enable");

const VIEWS = { ...(process.env.WIDE ? { wide: { width: 1820, height: 1000, deviceScaleFactor: 1, mobile: false } } : {}), desk: { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, phone: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
  ...(process.env.NARROW ? { p375: { width: 375, height: 812, deviceScaleFactor: 2, mobile: true } } : {}) };
mkdirSync(OUT, { recursive: true });
const load = async () => { await send("Page.navigate", { url: URL0 }); await sleep(7000); await ev(HELP); };
for (const [vname, vp] of Object.entries(VIEWS)) {
  await send("Emulation.setDeviceMetricsOverride", vp);
  await send("Emulation.setTouchEmulationEnabled", { enabled: vp.mobile });
  for (const [name, [steps, full]] of Object.entries(SCREENS)) {
    if (only.length && !only.includes(name)) continue;
    await load();
    // every screen except the survey itself starts with the survey already answered/skipped
    if (PREFS && !name.startsWith("survey")) { await ev(`localStorage.setItem('hunch-prefs-v1', ${JSON.stringify(PREFS)}); location.reload()`); await sleep(7000); await ev(HELP); }
    if (!name.startsWith("survey")) { const had = await ev("!!localStorage.getItem('hunch-prefs-v1')"); if (!had) { await ev("__clk('Skip')"); await sleep(500); } }
    const res = [];
    for (const s of steps) { if (s === "WAIT") { await sleep(7000); await ev(HELP); continue; } if (s === "SLEEP") { await sleep(15000); continue; } if (s === "SHORT") { await sleep(6000); continue; } res.push(await ev(s)); await sleep(1800); }
    let clip;
    if (full) { const h = await ev("Math.min(document.documentElement.scrollHeight, 6000)"); clip = { x: 0, y: 0, width: vp.width, height: h, scale: 1 }; }
    const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: !!full, ...(clip ? { clip } : {}) });
    const file = join(OUT, `${tag}_${name}_${vname}.png`);
    writeFileSync(file, Buffer.from(shot.result.data, "base64"));
    console.log(`${file}  ${res.join(" ")}`);
  }
}
if (logs.length) console.log("console:\n" + [...new Set(logs)].slice(0, 15).join("\n"));
ws.close(); spawnSync("taskkill", ["/PID", String(edge.pid), "/T", "/F"], { stdio: "ignore" });
