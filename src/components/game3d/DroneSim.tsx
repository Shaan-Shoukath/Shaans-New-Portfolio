"use client";

import { useCallback, useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import "@/app/(main)/bench/game3d.css";
import { createSfx, type Sfx } from "@/components/game/sfx";
import { readSound, setSound } from "@/components/game/store";
import { Leaderboard } from "@/components/game/Leaderboard";
import { NameEntry } from "@/components/game/NameEntry";
import { startRun, type GameMode, type Run } from "@/components/game/leaderboard-client";
import { MiniShaan } from "@/components/mini-shaan/MiniShaan";
import { createSim, type Hud, type Mode, type Phase, type Preflight, type Result, type Sim, type Stage, type Tone } from "./sim";
import { takeHandoff, type CameraPose } from "./handoff";
import { LEGS, SPOTS } from "./world";

const CALIBRATED_KEY = "kochi-sim-calibrated";
const BEST_KEY = "kochi-sim-best";
const ENDLESS_BEST_KEY = "kochi-sim-endless-best";
const bestKey = (m: Mode) => (m === "endless" ? ENDLESS_BEST_KEY : BEST_KEY);
const SPOTS_KEY = "kochi-sim-spots";
const STAGES: { id: Stage; label: string }[] = [
  { id: "gps", label: "GPS lock" },
  { id: "imu", label: "IMU level" },
  { id: "compass", label: "Compass" },
  { id: "arm", label: "Arm motors" },
];
const ENDLESS_OVER: Record<Result["cause"], { title: string; line: string }> = {
  landed: { title: "Run over", line: "" },
  crash: { title: "One airframe, one run", line: "Endless means endless until it isn't. Go again." },
  battery: { title: "Flat battery", line: "The teal rings were the chargers. Now you know." },
};
const OVER: Record<Result["cause"], { title: string; line: string }> = {
  landed: { title: "All delivered", line: "Four parcels, zero lawsuits. The crow is still filing paperwork." },
  crash: { title: "Out of airframes", line: "Three airframes in. The repair bench is open all night." },
  battery: { title: "Flat battery", line: "Battery anxiety: real. Any pad would have charged it." },
};

const stored = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: it lasts for this visit only */
  }
};
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** A progress ring: `value` 0..1 fills the orange arc. */
function Ring({ value, children }: { value: number; children: React.ReactNode }) {
  const c = 2 * Math.PI * 44;
  return (
    <div className="sim-ring">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="44" className="sim-ring__track" />
        <circle
          cx="50" cy="50" r="44" className="sim-ring__fill"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, value)))}
        />
      </svg>
      <span className="sim-ring__text">{children}</span>
    </div>
  );
}

const readSpots = () => (stored(SPOTS_KEY) ?? "").split(",").filter((id) => SPOTS.some((s) => s.id === id));

/**
 * "Explore Kochi": the 3D game. Pre-flight checks like a real quad (GPS, IMU,
 * compass dance, arm), then fly it Mode 2 over a low-poly Kochi: open world first
 * (find the spots, no timer), with the parcel mission as the second mode.
 * Rendered inside the game <dialog>; `onExit` closes it, `onArcade` swaps in the 2D game.
 */
export default function DroneSim({ onExit, onArcade }: { onExit(): void; onArcade(): void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<Sim | null>(null);
  const sfxRef = useRef<Sfx | null>(null);
  const sayTimer = useRef(0);
  const knobL = useRef<HTMLSpanElement>(null);
  const knobR = useRef<HTMLSpanElement>(null);
  const reticleRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);
  const sliderRef = useRef<HTMLInputElement>(null);
  const throttleRef = useRef(0);
  // Read once per mount (a ref survives React's dev double-run of effects).
  const fromRef = useRef<CameraPose | null | undefined>(undefined);

  const [phase, setPhase] = useState<Phase>("menu");
  const [mode, setMode] = useState<Mode>("free");
  const [pre, setPre] = useState<Preflight>({ stage: "gps", progress: 0, sats: 0 });
  const [hud, setHud] = useState<Hud | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [best, setBest] = useState(0);
  const [endlessBest, setEndlessBest] = useState(0);
  // The signed run for this flight (null = offline, or a mode with no board).
  const runRef = useRef<Run | null>(null);
  const modeRef = useRef<Mode>("free");
  const [ask, setAsk] = useState<Run | null>(null);
  const [saved, setSaved] = useState<{ name: string; rank: number | null } | null>(null);
  const [boardVersion, setBoardVersion] = useState(0);
  const [showBoard, setShowBoard] = useState(false);
  const [starting, setStarting] = useState(false);
  const [offline, setOffline] = useState(false);
  const [newBest, setNewBest] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: Tone } | null>(null);
  const [announce, setAnnounce] = useState("");
  const [monsoon, setMonsoonState] = useState(false);
  const [sound, setSoundState] = useState(true);
  const [fpv, setFpv] = useState(false);
  const [calibrated, setCalibrated] = useState(false);
  const [slide, setSlide] = useState(0);
  const [failed, setFailed] = useState(false);
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [found, setFound] = useState<string[]>([]);
  // True while the camera swoops in from the hero's live screen: the menu card waits for it.
  const [swoop, setSwoop] = useState(false);
  const [spotted, setSpotted] = useState<{ name: string; note: string; count: number } | null>(null);
  const spotTimer = useRef(0);
  const howId = useId();

  const onExitRef = useRef(onExit);
  useEffect(() => {
    onExitRef.current = onExit;
  }, [onExit]);

  const toggleSound = useCallback(() => {
    setSoundState((on) => {
      const next = !on;
      sfxRef.current?.setMuted(!next);
      setSound(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (fromRef.current === undefined) fromRef.current = takeHandoff();
    const swooping = !!fromRef.current && !reducedMotion;
    setSwoop(swooping);
    const swoopTimer = swooping ? window.setTimeout(() => setSwoop(false), 2000) : 0;
    const sfx = createSfx({ reducedMotion });
    const soundOn = readSound();
    sfx.setMuted(!soundOn);
    sfxRef.current = sfx;
    setSoundState(soundOn);
    setCalibrated(stored(CALIBRATED_KEY) === "1");
    setBest(Number(stored(BEST_KEY)) || 0);
    setEndlessBest(Number(stored(ENDLESS_BEST_KEY)) || 0);
    const already = readSpots();
    setFound(already);

    let shown = false;
    let sim: Sim;
    try {
      sim = createSim(host, {
        reducedMotion,
        touch,
        sfx,
        from: fromRef.current,
        onPhase: (p) => {
          setPhase(p);
          if (p === "flying") {
            store(CALIBRATED_KEY, "1");
            setCalibrated(true);
            canvasRef.current?.focus({ preventScroll: true });
          }
        },
        onPreflight: setPre,
        onHud: setHud,
        onFrame: (sticks, reticle) => {
          // Straight to the DOM: these move every frame, React state would be wasteful.
          if (knobL.current) knobL.current.style.transform = `translate(${sticks.yaw * 75}%, ${-sticks.throttle * 75}%)`;
          if (knobR.current) knobR.current.style.transform = `translate(${sticks.roll * 75}%, ${-sticks.pitch * 75}%)`;
          if (reticleRef.current && shown !== reticle.show) {
            shown = reticle.show;
            reticleRef.current.hidden = !shown;
          }
          if (shown && dotRef.current) {
            dotRef.current.style.left = `${50 + reticle.x * 44}%`;
            dotRef.current.style.top = `${50 - reticle.y * 44}%`;
          }
        },
        onSay: (text, tone) => {
          setToast({ text, tone });
          setAnnounce(text);
          window.clearTimeout(sayTimer.current);
          sayTimer.current = window.setTimeout(() => setToast(null), 4200);
        },
        onOver: (r) => {
          setResult(r);
          const m = modeRef.current;
          const prev = Number(stored(bestKey(m))) || 0;
          const isBest = r.score > prev;
          setNewBest(isBest);
          if (isBest) {
            store(bestKey(m), String(r.score));
            if (m === "endless") setEndlessBest(r.score);
            else setBest(r.score);
          }
          // A signed run with a score: ask for a name for the board.
          setAsk(runRef.current && r.score > 0 ? runRef.current : null);
          setOffline(!runRef.current);
          setAnnounce(
            m === "endless"
              ? `${ENDLESS_OVER[r.cause].title}. Score ${r.score}, ${r.rings} rings, best streak ${r.bestStreak}.`
              : `${OVER[r.cause].title}. Score ${r.score}, ${r.delivered} of ${LEGS.length} parcels delivered.`,
          );
        },
        onFind: (spot, count) => {
          setFound((list) => {
            const next = list.includes(spot.id) ? list : [...list, spot.id];
            store(SPOTS_KEY, next.join(","));
            return next;
          });
          setSpotted({ name: spot.name, note: spot.note, count });
          setAnnounce(`Found: ${spot.name}, ${count} of ${SPOTS.length}. ${spot.note}`);
          window.clearTimeout(spotTimer.current);
          spotTimer.current = window.setTimeout(() => setSpotted(null), 4200);
        },
        onMuteKey: toggleSound,
        onCamera: setFpv,
      });
    } catch {
      // No WebGL after all (blocked, or the context was refused).
      setFailed(true);
      sfx.dispose();
      return;
    }
    sim.setFound(already);
    simRef.current = sim;
    canvasRef.current = sim.canvas;
    // Development only: lets a test script fly the sim from the console. Compiled out of production.
    if (process.env.NODE_ENV !== "production") (window as unknown as { __sim?: Sim }).__sim = sim;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onExitRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(sayTimer.current);
      window.clearTimeout(spotTimer.current);
      window.clearTimeout(swoopTimer);
      sim.destroy();
      sfx.dispose();
      simRef.current = null;
      canvasRef.current = null;
      sfxRef.current = null;
    };
  }, [touch, toggleSound]);

  // The arm step: put focus on the slider, so Space + Shift can't press some other button.
  useEffect(() => {
    if (phase === "preflight" && pre.stage === "arm") sliderRef.current?.focus({ preventScroll: true });
  }, [phase, pre.stage]);

  const fly = async (next: Mode, skip = false) => {
    if (starting) return;
    sfxRef.current?.unlock();
    sfxRef.current?.click();
    setMode(next);
    modeRef.current = next;
    setResult(null);
    setHud(null);
    setSlide(0);
    setToast(null);
    setSpotted(null);
    setAsk(null);
    setSaved(null);
    setShowBoard(false);
    throttleRef.current = 0;
    runRef.current = null;
    if (next === "endless") {
      // The course comes from the run's seed, so wait for it (briefly: offline flies a local seed).
      setStarting(true);
      const run = await startRun("endless", 2500);
      setStarting(false);
      runRef.current = run;
      simRef.current?.start(next, skip, run?.seed);
      return;
    }
    if (next === "mission") void startRun("mission").then((run) => modeRef.current === "mission" && (runRef.current = run));
    simRef.current?.start(next, skip);
  };

  const refocus = () => canvasRef.current?.focus({ preventScroll: true });
  const camera = () => {
    simRef.current?.toggleCamera();
    refocus();
  };
  const weather = (on: boolean) => {
    setMonsoonState(on);
    simRef.current?.setMonsoon(on);
  };

  const onSlide = (value: number) => {
    setSlide(value);
    if (value >= 96) simRef.current?.arm();
  };

  /** One touch stick. Left: x = yaw (springs back), y = throttle (stays put, like a real Tx). Right: both spring back. */
  const stick = (side: "l" | "r") => {
    const move = (e: ReactPointerEvent<HTMLDivElement>) => {
      const box = e.currentTarget.getBoundingClientRect();
      const reach = box.width * 0.36;
      const x = Math.max(-1, Math.min(1, (e.clientX - box.left - box.width / 2) / reach));
      let y = Math.max(-1, Math.min(1, -(e.clientY - box.top - box.height / 2) / reach));
      if (side === "l") {
        if (Math.abs(y) < 0.14) y = 0; // a centre notch, so "hold this height" is easy to find
        throttleRef.current = y;
      }
      simRef.current?.setStick(side, x, y);
    };
    return {
      onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      },
      onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
      },
      onPointerUp: () => simRef.current?.setStick(side, 0, side === "l" ? throttleRef.current : 0),
      onPointerCancel: () => simRef.current?.setStick(side, 0, side === "l" ? throttleRef.current : 0),
    };
  };

  const flying = phase === "flying" || phase === "paused";
  const stageIndex = STAGES.findIndex((s) => s.id === pre.stage);

  const resetSpots = () => {
    store(SPOTS_KEY, "");
    setFound([]);
    simRef.current?.setFound([]);
  };

  if (failed) {
    return (
      <div className="sim">
        <div className="sim-card">
          <h2 className="sim-card__title">No 3D here</h2>
          <p className="sim-card__text">This browser wouldn&apos;t start WebGL. The 2D arcade run works everywhere.</p>
          <div className="sim-card__actions">
            <button type="button" className="btn btn--primary" onClick={onArcade} autoFocus>
              Play the 2D arcade
            </button>
            <button type="button" className="btn btn--ghost" onClick={onExit}>
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="sim"
      data-phase={phase}
      data-fpv={fpv && flying ? "" : undefined}
      data-touch={touch ? "" : undefined}
      data-swoop={swoop ? "" : undefined}
      role="group"
      aria-label="Explore Kochi, a 3D drone game"
      aria-describedby={howId}
    >
      <div ref={hostRef} className="sim__view" />
      <div className="sim__fpv" aria-hidden="true">
        <span className="sim__cross" />
      </div>

      {flying && hud && (
        <div className="sim-hud">
          <div className="sim-hud__top">
            <p className="sim-hud__strips">
              {mode === "endless" ? (
                <>
                  <span className="dymo">Endless</span>
                  <span className="dymo dymo--orange">Score {hud.score}</span>
                  <span className="dymo">Streak {hud.streak} · x{hud.mult}</span>
                  <span className={`dymo${hud.window < 3 ? " dymo--orange" : ""}`}>Ring in {Math.ceil(hud.window)}s</span>
                  <span className="dymo">Best {Math.max(endlessBest, hud.score)}</span>
                </>
              ) : mode === "mission" ? (
                <>
                  <span className="dymo">Parcel {Math.min(hud.delivered + 1, LEGS.length)}/{LEGS.length}</span>
                  <span className="dymo dymo--orange">Score {hud.score}</span>
                  <span className="dymo">Airframes {hud.airframes}</span>
                </>
              ) : (
                <>
                  <span className="dymo">Explore Kochi</span>
                  <span className="dymo dymo--orange">Spots {found.length}/{SPOTS.length}</span>
                </>
              )}
            </p>
            <div className="sim-hud__tools">
              <button type="button" className="sim-btn" onClick={camera} aria-pressed={fpv} title="Camera (C)">
                {fpv ? "Chase cam" : "FPV cam"}
              </button>
              <button
                type="button" className="sim-btn" title="Return to home (H)" aria-pressed={hud.rth}
                onClick={() => { simRef.current?.toggleRth(); refocus(); }}
              >
                RTH
              </button>
              <button type="button" className="sim-btn" onClick={() => { toggleSound(); refocus(); }} aria-pressed={sound} title="Sound (M)">
                {sound ? "Sound on" : "Sound off"}
              </button>
              <button type="button" className="sim-btn" onClick={() => simRef.current?.pause(true)} title="Pause (P)">
                Pause
              </button>
            </div>
          </div>

          <p className="sim-hud__target">
            <svg viewBox="0 0 24 24" aria-hidden="true" style={{ transform: `rotate(${hud.targetDeg}deg)` }}>
              <path d="M12 3l6 16-6-4-6 4z" />
            </svg>
            <span>{hud.target}</span>
            <b>{Math.round(hud.targetDist)} m</b>
          </p>

          {(hud.rth || hud.warn) && (
            <p className={`sim-hud__warn${hud.rth ? " sim-hud__warn--rth" : ""}`}>
              {hud.rth ? (
                <>RTH: flying itself to a pad. Hands off.</>
              ) : hud.warn === "low" ? (
                <>Low battery: land on any pad</>
              ) : hud.warn === "ceiling" ? (
                <>Ceiling: 120 m</>
              ) : (
<>Geofence: the map ends here</>
              )}
            </p>
          )}

          <div className="sim-hud__mid">
          <dl className="sim-osd">
            <div><dt>Alt</dt><dd>{hud.alt.toFixed(1)} m</dd></div>
            <div><dt>Spd</dt><dd>{Math.round(hud.speed)} km/h</dd></div>
            <div className={hud.battery < 35 ? "is-low" : undefined}>
              <dt>Bat</dt>
              <dd>
                {Math.round(hud.battery)}% <small>{hud.volts.toFixed(1)} V</small>
                <span className="sim-osd__bar" aria-hidden="true"><i style={{ width: `${hud.battery}%` }} /></span>
              </dd>
            </div>
            <div><dt>Sat</dt><dd>{hud.sats}</dd></div>
            <div><dt>Time</dt><dd>{clock(hud.time)}</dd></div>
            <div>
              <dt>Home</dt>
              <dd>
                <svg viewBox="0 0 24 24" aria-hidden="true" style={{ transform: `rotate(${hud.homeDeg}deg)` }}>
                  <path d="M12 3l6 16-6-4-6 4z" />
                </svg>
                {Math.round(hud.homeDist)} m
              </dd>
            </div>
            <div><dt>Wind</dt><dd>{Math.round(hud.wind)} km/h</dd></div>
          </dl>
          <div className="sim-hud__notes">
            {spotted && (
              <p className="sim-found" aria-hidden="true">
                <span className="dymo dymo--orange">
                  Found: {spotted.name} · {spotted.count}/{SPOTS.length}
                </span>
                <span className="sim-found__note">{spotted.note}</span>
              </p>
            )}
            {toast && (
              <p className={`sim-toast sim-toast--${toast.tone}`} aria-hidden="true">
                {toast.text}
              </p>
            )}
            {hud.charging && (
              <p className="sim-toast sim-toast--good">
                Charging. <span lang="ml" className="ml">കറന്റ് വന്നു</span>{" "}
                <span className="sim-gloss">(current vannu, &ldquo;power&rsquo;s back&rdquo;)</span>
              </p>
            )}
          </div>
          </div>
          <div ref={reticleRef} className="sim-reticle" hidden aria-hidden="true">
            <span ref={dotRef} className="sim-reticle__dot" />
          </div>

          <div className="sim-sticks" aria-hidden={touch ? undefined : true}>
            <div className="sim-stick" {...(touch ? stick("l") : {})} role={touch ? "application" : undefined} aria-label={touch ? "Left stick: throttle and yaw" : undefined}>
              <span ref={knobL} className="sim-stick__knob" />
              <small>THR / YAW</small>
            </div>
            <div className="sim-stick" {...(touch ? stick("r") : {})} role={touch ? "application" : undefined} aria-label={touch ? "Right stick: pitch and roll" : undefined}>
              <span ref={knobR} className="sim-stick__knob" />
              <small>PITCH / ROLL</small>
            </div>
          </div>
        </div>
      )}

      {phase === "menu" && (
        <div className="sim-card">
          <MiniShaan state="wave" size={56} />
          <p className="dymo">Ground control / Kochi</p>
          <h2 className="sim-card__title">Explore Kochi</h2>
          <p id={howId} className="sim-card__text">
            An open world in 3D: fly a small quad over Fort Kochi, the harbour and Marine Drive, no timer. Find the{" "}
            {SPOTS.length} spots; any pad charges the battery. Flown like a real one (Mode 2). {touch ? (
              <>Left stick: throttle and yaw. Right stick: pitch and roll.</>
            ) : (
              <>
                <kbd>W</kbd>/<kbd>S</kbd> throttle, <kbd>A</kbd>/<kbd>D</kbd> yaw, arrow keys pitch and roll.{" "}
                <kbd>C</kbd> camera, <kbd>H</kbd> return-to-home, <kbd>P</kbd> pause, <kbd>M</kbd> sound, <kbd>Esc</kbd> quits. Gamepads work.
              </>
            )}
          </p>
          <p className="sim-card__stats">
            <span className="dymo">Spots found {found.length}/{SPOTS.length}</span>
            {endlessBest > 0 && <span className="dymo">Endless best {endlessBest}</span>}
            {best > 0 && <span className="dymo">Mission best {best}</span>}
          </p>
          <div className="sim-card__actions">
            <button type="button" className="btn btn--primary" onClick={() => void fly("free")} autoFocus>
              Explore Kochi
            </button>
            <button type="button" className="btn btn--primary" onClick={() => void fly("endless")} disabled={starting}>
              {starting ? "Getting a course…" : "Endless run"}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => void fly("mission")}>
              Parcel mission
            </button>
          </div>
          <p className="sim-card__note hand">
            endless: rings forever, streaks multiply, one airframe. mission: four parcels, three airframes.
          </p>
          {showBoard ? (
            <Leaderboard mode="endless" />
          ) : (
            <button type="button" className="sim-link" onClick={() => setShowBoard(true)}>
              Show the leaderboard
            </button>
          )}
          <label className="sim-switch">
            <input type="checkbox" checked={monsoon} onChange={(e) => weather(e.target.checked)} />
            <span>Monsoon: rain, gusts, fewer satellites</span>
          </label>
          <p className="sim-card__links">
            <button type="button" className="sim-link" onClick={onArcade}>
              Play the 2D arcade instead
            </button>
            {found.length === SPOTS.length && (
              <button type="button" className="sim-link" onClick={resetSpots}>
                All found. Reset the spots
              </button>
            )}
          </p>
        </div>
      )}

      {phase === "preflight" && (
        <div className="sim-pre">
          <div className="sim-pre__panel">
            <p className="dymo">Pre-flight</p>
            <ol className="sim-pre__list">
              <li className="is-done">
                <span>Battery</span>
                <b>100% / 16.8 V</b>
              </li>
              {STAGES.map((s, i) => (
                <li key={s.id} className={i < stageIndex ? "is-done" : i === stageIndex ? "is-now" : undefined}>
                  <span>{s.label}</span>
                  <b>{i < stageIndex ? "OK" : i === stageIndex ? (s.id === "gps" ? `${Math.floor(pre.sats)} sats` : "now") : "wait"}</b>
                </li>
              ))}
            </ol>
          </div>

          <div className="sim-pre__step">
            {pre.stage === "gps" && (
              <>
                <Ring value={pre.progress}>{Math.floor(pre.sats)}</Ring>
                <h2 className="sim-pre__title">Finding satellites</h2>
                <p className="sim-pre__how">Needs 8 to fly. It will wait for 14 anyway.</p>
                <p className="sim-pre__joke hand">looking up. literally.</p>
              </>
            )}
            {pre.stage === "imu" && (
              <>
                <Ring value={pre.progress}>{Math.round(pre.progress * 100)}%</Ring>
                <h2 className="sim-pre__title">Keep it flat</h2>
                <p className="sim-pre__how">Levelling the gyro and accelerometer. Don&apos;t touch the bench.</p>
                <p className="sim-pre__joke hand">it&apos;s on a bench. it is flat.</p>
              </>
            )}
            {pre.stage === "compass" && (
              <>
                <Ring value={pre.progress}>{Math.round(Math.min(1, pre.progress) * 100)}%</Ring>
                <h2 className="sim-pre__title">Compass dance</h2>
                <p className="sim-pre__how">
                  {touch ? "Press and hold the button to spin the drone." : <>Hold <kbd>A</kbd> or <kbd>D</kbd> to spin the drone. Or hold the button.</>}
                </p>
                <button
                  type="button"
                  className="btn btn--primary sim-pre__hold"
                  onPointerDown={() => simRef.current?.setCompassHold(true)}
                  onPointerUp={() => simRef.current?.setCompassHold(false)}
                  onPointerLeave={() => simRef.current?.setCompassHold(false)}
                  onPointerCancel={() => simRef.current?.setCompassHold(false)}
                  onKeyDown={(e) => (e.key === " " || e.key === "Enter") && simRef.current?.setCompassHold(true)}
                  onKeyUp={() => simRef.current?.setCompassHold(false)}
                  onBlur={() => simRef.current?.setCompassHold(false)}
                >
                  Hold to spin
                </button>
                <p className="sim-pre__joke hand">yes, real pilots do this in public.</p>
              </>
            )}
            {pre.stage === "arm" && (
              <>
                <Ring value={Math.max(pre.progress, slide / 100)}>ARM</Ring>
                <h2 className="sim-pre__title">Arm the motors</h2>
                <p className="sim-pre__how">
                  {touch ? "Slide all the way to arm." : <>Hold <kbd>Space</kbd> + <kbd>Shift</kbd>, or slide all the way.</>}
                </p>
                <label className="sim-arm">
                  <span className="sim-arm__label">Slide to arm</span>
                  <input
                    ref={sliderRef}
                    type="range" min={0} max={100} step={1} value={slide}
                    onChange={(e) => onSlide(Number(e.target.value))}
                    onPointerUp={() => setSlide((v) => (v >= 96 ? v : 0))}
                  />
                </label>
                <p className="sim-pre__joke hand">every check is green. the props are about to be sharp.</p>
              </>
            )}
            <div className="sim-card__actions">
              {calibrated && (
                <button type="button" className="btn btn--ghost" onClick={() => void fly(mode, true)}>
                  Skip, done it before
                </button>
              )}
              <button type="button" className="btn btn--ghost" onClick={() => simRef.current?.toMenu()}>
                Back
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === "paused" && (
        <div className="sim-card">
          <MiniShaan state="wait" size={56} />
          <h2 className="sim-card__title">Paused</h2>
          <p className="sim-card__text">The drone is holding its breath. So is the crow.</p>
          <div className="sim-card__actions">
            <button type="button" className="btn btn--primary" onClick={() => simRef.current?.pause(false)} autoFocus>
              Resume
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => simRef.current?.toMenu()}>
              Menu
            </button>
            <button type="button" className="btn btn--ghost" onClick={onExit}>
              Quit
            </button>
          </div>
        </div>
      )}

      {phase === "over" && result && (
        <div className="sim-card sim-card--over">
          <MiniShaan state={result.cause === "landed" || newBest ? "jump" : "facepalm"} size={56} />
          {result.cause === "battery" && (
            <p className="sim-card__eyebrow">
              <span lang="ml" className="ml">കറന്റ് പോയി</span>{" "}
              <span className="sim-gloss">(current poyi, &ldquo;power cut&rdquo;)</span>
            </p>
          )}
          <h2 className="sim-card__title">{(mode === "endless" ? ENDLESS_OVER : OVER)[result.cause].title}</h2>
          <p className="sim-card__text">{(mode === "endless" ? ENDLESS_OVER : OVER)[result.cause].line}</p>
          {newBest ? (
            <p className="sim-card__text">
              <span lang="ml" className="ml">പൊളിച്ചു</span> <span className="sim-gloss">(polichu, &ldquo;nailed it&rdquo;)</span>
            </p>
          ) : result.cause === "crash" ? (
            <p className="sim-card__text">
              <span lang="ml" className="ml">കിളി പോയി</span> <span className="sim-gloss">(kili poyi, &ldquo;lost the plot&rdquo;)</span>
            </p>
          ) : null}
          {mode === "endless" ? (
            <p className="sim-card__stats">
              <span className="dymo dymo--orange">Score {result.score}</span>
              <span className="dymo">Rings {result.rings}</span>
              <span className="dymo">Best streak {result.bestStreak}</span>
              <span className="dymo">{newBest ? "New best" : `Best ${endlessBest}`}</span>
            </p>
          ) : (
            <p className="sim-card__stats">
              <span className="dymo dymo--orange">Score {result.score}</span>
              <span className="dymo">Parcels {result.delivered}/{LEGS.length}</span>
              <span className="dymo">Rings {result.gates}</span>
              <span className="dymo">Time bonus {result.timeBonus}</span>
              <span className="dymo">Precision {result.precision}</span>
              <span className="dymo">Crashes {result.crashes}</span>
              <span className="dymo">{newBest ? "New best" : `Best ${best}`}</span>
            </p>
          )}
          {ask ? (
            <NameEntry
              run={ask}
              result={{
                score: result.score,
                parcels: mode === "endless" ? result.rings : result.delivered,
                durationMs: result.durationMs,
                cause: result.cause,
              }}
              onDone={(done) => {
                setAsk(null);
                setSaved(done);
                if (done) setBoardVersion((v) => v + 1);
              }}
            />
          ) : (
            <>
              {saved && (
                <p className="sim-card__meta">
                  On the board as {saved.name}
                  {saved.rank ? `, number ${saved.rank} today` : ""}.
                </p>
              )}
              {offline && result.score > 0 && <p className="sim-card__meta">Leaderboard offline: this score stays on this device.</p>}
              <div className="sim-card__actions">
                <button type="button" className="btn btn--primary" onClick={() => void fly(mode === "endless" ? "endless" : "mission", true)} autoFocus>
                  Fly again
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => void fly("free", true)}>
                  Explore Kochi
                </button>
                <button type="button" className="btn btn--ghost" onClick={onExit}>
                  Quit
                </button>
              </div>
            </>
          )}
          <Leaderboard mode={(mode === "endless" ? "endless" : "mission") satisfies GameMode} version={boardVersion} />
        </div>
      )}

      <p className="sim__live" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
