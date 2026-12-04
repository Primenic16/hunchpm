import { useEffect, useState } from "react";
import { sfx } from "./sfx";
import { TOPICS, DEFAULT_PREFS, type Prefs, type TopicKey, type Play, type Density } from "./prefs";

/** First-open survey: 3 taps, skippable at every step. Haiko asks, Iiena sends you off. */
export function Survey({ start, onDone }: { start: Prefs | null; onDone: (p: Prefs) => void }) {
  const [step, setStep] = useState(0);
  const [topics, setTopics] = useState<TopicKey[]>(start?.topics ?? []);
  const [play, setPlay] = useState<Play>(start?.play ?? "quick");
  const finish = (density: Density, p: Play = play) => { sfx.levelUp(); onDone({ topics, play: p, density, v: 1 }); };
  const skip = () => { sfx.whoosh(); onDone(start ?? DEFAULT_PREFS); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") skip(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (k: TopicKey) => { sfx.chip(); setTopics((t) => (t.includes(k) ? t.filter((x) => x !== k) : [...t, k])); };
  const who = step === 2 ? "iiena" : "haiko";

  return (
    <div className="overlay survey-wrap" role="dialog" aria-label="Set up your feed">
      <div className={`survey s${step}`}>
        <div className="sv-top">
          <div className="sv-dots" aria-label={`Step ${step + 1} of 3`}>{[0, 1, 2].map((i) => <i key={i} className={i <= step ? "on" : ""} />)}</div>
          <button className="sv-skip" onClick={skip}>Skip</button>
        </div>
        <div className="sv-ask">
          <img className={`sv-mascot ${who}`} src={`/mascots/${who}.png`} alt={who === "haiko" ? "Haiko" : "Iiena"} />
          <div className="sv-bubble">
            <small>{who === "haiko" ? "HAIKO" : "IIENA"}</small>
            <h2>{step === 0 ? "What do you follow?" : step === 1 ? "How do you like to play?" : "How much do you want on screen?"}</h2>
            <p>{step === 0 ? "Pick as many as you like. Your first pick shows first." : step === 1 ? "You can change this any time from ⚙." : "Simple keeps it calm. Detailed shows the referee, chain stats and every number."}</p>
          </div>
        </div>

        {step === 0 && <>
          <div className="sv-topics">
            {TOPICS.map((t) => {
              const n = topics.indexOf(t.key);
              return (
                <button key={t.key} className={`sv-topic ${n >= 0 ? "on" : ""}`} aria-pressed={n >= 0} onClick={() => toggle(t.key)}>
                  <span className="sv-ic">{t.icon}</span>{t.label}{n >= 0 && <b className="sv-n">{n + 1}</b>}
                </button>
              );
            })}
          </div>
          <button className="btn yes huge" onClick={() => { sfx.click(); setStep(1); }}>{topics.length ? `Next · ${topics.length} picked` : "Next · show me everything"}</button>
        </>}

        {step === 1 && (
          <div className="sv-cards">
            <button className={`sv-card ${play === "quick" ? "on" : ""}`} onClick={() => { sfx.chip(); setPlay("quick"); setStep(2); }}>
              <span className="sv-big">⚡</span><b>Quick picks</b><small>Swipe cards up top, tap a side, done. Details stay folded.</small>
            </button>
            <button className={`sv-card ${play === "deep" ? "on" : ""}`} onClick={() => { sfx.chip(); setPlay("deep"); setStep(2); }}>
              <span className="sv-big">🔎</span><b>Deep research</b><small>Research on every card, full numbers on the bet slip.</small>
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="sv-cards">
            <button className="sv-card" onClick={() => finish("simple")}>
              <span className="sv-mini"><i className="l q" /><i className="bar" /><span className="bt"><i className="y" /><i className="n" /></span></span>
              <b>Simple</b><small>Question, health bar, two buttons.</small>
            </button>
            <button className="sv-card" onClick={() => finish("detailed")}>
              <span className="sv-mini"><i className="l q" /><i className="l s" /><i className="l s" /><i className="bar" /><span className="bt"><i className="y" /><i className="n" /></span><i className="l s" /></span>
              <b>Detailed</b><small>Plus blurbs, referee, chain stats, all the odds maths.</small>
            </button>
          </div>
        )}
        {step > 0 && <button className="sv-back" onClick={() => { sfx.click(); setStep(step - 1); }}>‹ Back</button>}
      </div>
    </div>
  );
}

/** ⚙ menu: density, play style, sound, and a way back into the survey. */
export function SettingsMenu({ prefs, setPrefs, muted, setMuted, onRedo, onClose, synced }: {
  prefs: Prefs; setPrefs: (p: Prefs) => void; muted: boolean; setMuted: (m: boolean) => void; onRedo: () => void; onClose: () => void; synced: boolean;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const seg = <T extends string>(label: string, val: T, opts: [T, string][], set: (v: T) => void) => (
    <div className="set-row">
      <span>{label}</span>
      <div className="seg" role="group" aria-label={label}>
        {opts.map(([v, t]) => <button key={v} className={val === v ? "on" : ""} aria-pressed={val === v} onClick={() => { sfx.chip(); set(v); }}>{t}</button>)}
      </div>
    </div>
  );
  return (
    <div className="set-scrim" onClick={onClose}>
      <div className="set-menu" role="dialog" aria-label="Settings" onClick={(e) => e.stopPropagation()}>
        {seg("Screen", prefs.density, [["simple", "Simple"], ["detailed", "Detailed"]], (density) => setPrefs({ ...prefs, density }))}
        {seg("Play style", prefs.play, [["quick", "⚡ Quick"], ["deep", "🔎 Deep"]], (play) => setPrefs({ ...prefs, play }))}
        {seg("Sound", muted ? "off" : "on", [["on", "On"], ["off", "Off"]], (v) => setMuted(v === "off"))}
        <button className="btn ghost small set-redo" onClick={() => { sfx.click(); onRedo(); }}>Redo my feed setup{prefs.topics.length ? ` · ${prefs.topics.length} topics` : ""}</button>
        <small className="set-fine">{synced ? "Saved to your account too." : "Saved in this browser."}</small>
      </div>
    </div>
  );
}
