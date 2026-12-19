/**
 * "Drone run over Kochi": a small side-scroller drawn on one canvas.
 * Mini Shaan rides a quadcopter over the backwaters; hold to climb, let go to sink,
 * dodge crows and kites, grab parcels. Imperative on purpose: React only shows the
 * start / pause / game-over cards, the loop never re-renders anything.
 *
 * Loaded only after the visitor presses Play (see GameLauncher), so none of this is
 * in the page's first bundle.
 */

export type Phase = "ready" | "playing" | "paused" | "over";
export type Cause = "crow" | "kite" | "water";
export type Result = { score: number; parcels: number; best: number; newBest: boolean; cause: Cause; durationMs: number };

type Hazard = { kind: "crow" | "kite"; x: number; y: number; baseY: number; phase: number; r: number };
type Parcel = { x: number; y: number; baseY: number; phase: number };
type Feature = { kind: "building" | "tank" | "palm" | "net"; x: number; w: number; h: number; lean: number };

// The screen is a device, not the mat: one fixed navy-dusk-over-the-backwaters palette
// that reads the same in the site's dark and light themes.
const C = {
  sky: "#1a2740",
  skyHigh: "#101827",
  sun: "#f47a3c",
  far: "#243656",
  viaduct: "#31425f",
  train: "#e8e4d8",
  near: "#0a0f1a",
  water: "#0d1422",
  waterLine: "#4a5f86",
  paper: "#f3efe4",
  ink: "#141514",
  accent: "#f47a3c",
  kraft: "#c99b5c",
  tape: "#e8d6a3",
};

const STEP = 1 / 120; // fixed physics step: 60 Hz and 120 Hz screens play the same
const MIN_W = 300; // narrowest world (portrait phones); taller screens get more sky
const BASE_H = 300;
const DRONE_R = 8;
const BEST_KEY = "kochi-drone-best";
const PERIOD = 1400; // background features repeat every PERIOD world units

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildLayers() {
  const r = rng(1729);
  const far: Feature[] = [];
  for (let x = 0; x < PERIOD; ) {
    const w = 18 + r() * 42;
    far.push({ kind: r() < 0.22 ? "tank" : "building", x, w, h: 18 + r() * 58, lean: 0 });
    x += w + 2 + r() * 14;
  }
  const near: Feature[] = [];
  for (let x = 40; x < PERIOD - 60; ) {
    const net = r() < 0.35;
    near.push({ kind: net ? "net" : "palm", x, w: net ? 90 : 20, h: net ? 70 : 46 + r() * 34, lean: (r() - 0.5) * 0.7 });
    x += (net ? 150 : 50) + r() * 120;
  }
  return { far, near };
}

export function readBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

export function createGame(
  canvas: HTMLCanvasElement,
  opts: {
    reducedMotion: boolean;
    onPhase: (phase: Phase) => void;
    onOver: (result: Result) => void;
  },
) {
  const ctx = canvas.getContext("2d")!;
  const layers = buildLayers();
  const css = getComputedStyle(canvas);
  const mono = css.getPropertyValue("--f-mono").trim() || "ui-monospace, monospace";

  const sprite = new Image();
  sprite.src = "/mini-shaan/sheet-v1.webp";
  sprite.onload = () => phase !== "playing" && draw();

  let W = MIN_W;
  let H = BASE_H;
  let scale = 1;
  let dpr = 1;

  let phase: Phase = "ready";
  let held = false;
  let raf = 0;
  let last = 0;
  let acc = 0;

  // Run state
  let t = 0;
  let dist = 0;
  let speed = 0;
  let bgX = 0;
  let parcels = 0;
  let droneY = 0;
  let vy = 0;
  let shake = 0;
  let flash = 0;
  let nextHazard = 0;
  let nextParcel = 0;
  let hazards: Hazard[] = [];
  let pickups: Parcel[] = [];
  let best = readBest();
  let seed = rng(Date.now() & 0xffff);

  const waterY = () => H - 34;
  const droneX = () => Math.min(W * 0.24, 110);
  const score = () => Math.floor(dist / 50) + parcels * 5;

  function reset() {
    t = 0;
    dist = 0;
    speed = 110;
    parcels = 0;
    droneY = H * 0.42;
    vy = 0;
    shake = 0;
    flash = 0;
    nextHazard = 1.2;
    nextParcel = 2;
    hazards = [];
    pickups = [];
    held = false;
    seed = rng((Date.now() ^ (Math.random() * 1e9)) & 0xffffff);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    if (rect.width / rect.height >= MIN_W / BASE_H) {
      H = BASE_H;
      scale = rect.height / BASE_H;
      W = rect.width / scale;
    } else {
      W = MIN_W;
      scale = rect.width / MIN_W;
      H = rect.height / scale;
    }
    droneY = Math.min(droneY || H * 0.42, waterY() - 20);
    if (phase !== "playing") draw();
  }

  // ── Simulation ──
  function step(dt: number) {
    t += dt;
    speed = Math.min(110 + t * 3.2, 240);
    dist += speed * dt;
    if (!opts.reducedMotion) bgX += speed * dt;

    vy += (held ? -1050 : 760) * dt;
    vy = Math.max(-260, Math.min(300, vy));
    droneY += vy * dt;
    if (droneY < 14) {
      droneY = 14;
      vy = Math.max(vy, 0);
    }

    nextHazard -= dt;
    if (nextHazard <= 0) {
      const kite = t > 8 && seed() < 0.4;
      const top = 24;
      const bottom = waterY() - (kite ? 50 : 26);
      const y = top + seed() * (bottom - top);
      hazards.push({ kind: kite ? "kite" : "crow", x: W + 30, y, baseY: y, phase: seed() * 6, r: kite ? 11 : 8 });
      nextHazard = Math.max(0.55, 1.5 - t * 0.02) * (0.75 + seed() * 0.5);
    }
    nextParcel -= dt;
    if (nextParcel <= 0) {
      const y = 30 + seed() * (waterY() - 70);
      pickups.push({ x: W + 30, y, baseY: y, phase: seed() * 6 });
      nextParcel = 2.2 + seed() * 1.6;
    }

    const dx0 = droneX();
    for (const h of hazards) {
      // Crows fly at you; kites drift with the sea breeze.
      h.x -= (speed + (h.kind === "crow" ? 45 : -20)) * dt;
      h.y = h.baseY + Math.sin(h.phase + t * (h.kind === "crow" ? 3 : 1.6)) * (h.kind === "crow" ? 8 : 16);
      if (Math.hypot(h.x - dx0, h.y - droneY) < h.r + DRONE_R - 2) return over(h.kind);
    }
    hazards = hazards.filter((h) => h.x > -60);

    for (const p of pickups) {
      p.x -= speed * dt;
      p.y = p.baseY + Math.sin(p.phase + t * 2) * 5;
      if (Math.hypot(p.x - dx0, p.y - droneY) < 15) {
        p.x = -999;
        parcels += 1;
        flash = 0.25;
      }
    }
    pickups = pickups.filter((p) => p.x > -40);
    flash = Math.max(0, flash - dt);

    if (droneY + DRONE_R > waterY() + 4) over("water");
  }

  function over(cause: Cause) {
    const s = score();
    // Celebrate only beating a real earlier best: a first crash gets the "pani kitti" punchline.
    const beat = s > best;
    const newBest = beat && best > 0;
    if (beat) {
      best = s;
      try {
        localStorage.setItem(BEST_KEY, String(s));
      } catch {
        /* private mode: best lives for this session only */
      }
    }
    held = false;
    shake = opts.reducedMotion ? 0 : 0.35;
    setPhase("over");
    // Let the shake settle over a few frames, then stop the loop.
    if (shake) {
      const settle = (now: number) => {
        shake = Math.max(0, shake - (now - last) / 1000);
        last = now;
        draw();
        if (shake > 0 && phase === "over") raf = requestAnimationFrame(settle);
      };
      raf = requestAnimationFrame(settle);
    } else draw();
    opts.onOver({ score: s, parcels, best, newBest, cause, durationMs: Math.round(t * 1000) });
  }

  // ── Drawing ──
  const wrap = (x: number, f: number) => ((((x - bgX * f) % PERIOD) + PERIOD) % PERIOD) - 120;

  function drawBackground() {
    const wy = waterY();
    ctx.fillStyle = C.skyHigh;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = C.sky;
    ctx.fillRect(0, H * 0.35, W, H);

    // Low orange sun over the Arabian Sea
    ctx.fillStyle = C.sun;
    ctx.beginPath();
    ctx.arc(W * 0.72, wy - 70, 22, 0, Math.PI * 2);
    ctx.fill();

    // Far skyline
    ctx.fillStyle = C.far;
    for (const f of layers.far) {
      const x = wrap(f.x, 0.15);
      if (x > W || x + f.w < 0) continue;
      ctx.fillRect(x, wy - f.h, f.w, f.h);
      if (f.kind === "tank") ctx.fillRect(x + f.w * 0.25, wy - f.h - 8, f.w * 0.5, 8);
    }

    // Kochi metro viaduct: deck on pillars, a train now and then
    const deckY = wy - 52;
    ctx.fillStyle = C.viaduct;
    ctx.fillRect(0, deckY, W, 6);
    const span = 70;
    const off = (bgX * 0.4) % span;
    for (let x = -off; x < W + span; x += span) {
      ctx.fillRect(x, deckY + 6, 6, wy - deckY - 6);
      ctx.fillRect(x - 4, deckY + 6, 14, 3);
    }
    const trainX = W + 200 - ((bgX * 0.4 + t * 60) % (W + 700));
    ctx.fillStyle = C.train;
    for (let i = 0; i < 3; i++) ctx.fillRect(trainX + i * 34, deckY - 9, 31, 8);
    ctx.fillStyle = C.viaduct;
    for (let i = 0; i < 3; i++) for (let w = 0; w < 4; w++) ctx.fillRect(trainX + i * 34 + 4 + w * 7, deckY - 7, 4, 3);

    // Water
    ctx.fillStyle = C.water;
    ctx.fillRect(0, wy, W, H - wy);
    ctx.fillStyle = C.waterLine;
    for (let row = 0; row < 4; row++) {
      const y = wy + 6 + row * 8;
      const o = (bgX * (0.9 + row * 0.15) + row * 37) % 46;
      for (let x = -o; x < W; x += 46) ctx.fillRect(x, y, 14 + row * 2, 1.5);
    }

    // Near shore: coconut palms and Chinese fishing nets, in silhouette
    ctx.strokeStyle = C.near;
    ctx.fillStyle = C.near;
    ctx.lineCap = "round";
    for (const f of layers.near) {
      let x = wrap(f.x, 0.75);
      if (x > W + 100) x -= PERIOD;
      if (x > W + 100 || x < -120) continue;
      if (f.kind === "palm") drawPalm(x, wy, f.h, f.lean);
      else drawNet(x, wy);
    }
  }

  function drawPalm(x: number, base: number, h: number, lean: number) {
    const topX = x + lean * h;
    const topY = base - h;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.quadraticCurveTo(x + lean * h * 0.2, base - h * 0.5, topX, topY);
    ctx.stroke();
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI + (i / 5) * Math.PI;
      const len = 16 + (i % 2) * 5;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(topX + Math.cos(a) * len * 0.6, topY - 8, topX + Math.cos(a) * len, topY + 4 + Math.abs(Math.sin(a)) * 2);
      ctx.stroke();
    }
  }

  function drawNet(x: number, base: number) {
    // Platform, the big cantilever boom, the net hanging off its tip, counterweight ropes.
    ctx.fillRect(x - 12, base - 4, 26, 4);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x - 10, base - 2);
    ctx.lineTo(x + 58, base - 66);
    ctx.moveTo(x + 6, base - 2);
    ctx.lineTo(x - 18, base - 58);
    ctx.stroke();
    ctx.lineWidth = 1;
    const tipX = x + 58;
    const tipY = base - 66;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - 22, base - 16);
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX + 24, base - 16);
    ctx.moveTo(tipX - 22, base - 16);
    ctx.quadraticCurveTo(tipX + 1, base - 2, tipX + 24, base - 16);
    for (let i = 1; i < 4; i++) {
      const nx = tipX - 22 + i * 11.5;
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(nx, base - 9);
    }
    ctx.moveTo(x - 18, base - 58);
    ctx.lineTo(x - 30, base - 20);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - 30, base - 18, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCrow(h: Hazard) {
    const flap = Math.sin(t * 14 + h.phase);
    ctx.fillStyle = "#050605";
    ctx.beginPath();
    ctx.ellipse(h.x, h.y, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(h.x - 8, h.y - 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(h.x - 2, h.y - 2);
    ctx.lineTo(h.x + 6, h.y - 2 - 10 * flap);
    ctx.lineTo(h.x + 8, h.y);
    ctx.fill();
    ctx.beginPath(); // tail
    ctx.moveTo(h.x + 8, h.y);
    ctx.lineTo(h.x + 15, h.y - 3);
    ctx.lineTo(h.x + 15, h.y + 3);
    ctx.fill();
    ctx.fillStyle = C.accent; // beak
    ctx.beginPath();
    ctx.moveTo(h.x - 11, h.y - 3);
    ctx.lineTo(h.x - 16, h.y - 1);
    ctx.lineTo(h.x - 11, h.y);
    ctx.fill();
    ctx.fillStyle = C.paper;
    ctx.fillRect(h.x - 9, h.y - 4, 1.6, 1.6);
  }

  function drawKite(h: Hazard) {
    ctx.strokeStyle = "rgba(243,239,228,0.35)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(h.x, h.y + 12);
    ctx.quadraticCurveTo(h.x + 30, h.y + 60, h.x + 70, H);
    ctx.stroke();
    ctx.fillStyle = C.accent;
    ctx.beginPath();
    ctx.moveTo(h.x, h.y - 13);
    ctx.lineTo(h.x + 10, h.y);
    ctx.lineTo(h.x, h.y + 13);
    ctx.lineTo(h.x - 10, h.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = C.paper;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(h.x, h.y - 13);
    ctx.lineTo(h.x, h.y + 13);
    ctx.moveTo(h.x - 10, h.y);
    ctx.lineTo(h.x + 10, h.y);
    ctx.stroke();
    ctx.fillStyle = C.paper; // tail bows
    for (let i = 1; i <= 3; i++) {
      const tx = h.x - 2 + Math.sin(t * 5 + i) * 3;
      const ty = h.y + 13 + i * 7;
      ctx.fillRect(tx - 2.5, ty - 1, 5, 2);
    }
  }

  function drawParcel(p: Parcel) {
    ctx.fillStyle = C.paper; // little parachute
    ctx.beginPath();
    ctx.arc(p.x, p.y - 12, 8, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = C.paper;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(p.x - 8, p.y - 12);
    ctx.lineTo(p.x - 5, p.y - 4);
    ctx.moveTo(p.x + 8, p.y - 12);
    ctx.lineTo(p.x + 5, p.y - 4);
    ctx.stroke();
    ctx.fillStyle = C.kraft;
    ctx.fillRect(p.x - 6, p.y - 4, 12, 10);
    ctx.fillStyle = C.tape;
    ctx.fillRect(p.x - 1.2, p.y - 4, 2.4, 10);
  }

  function drawDrone() {
    const x = droneX();
    const y = droneY;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.max(-0.3, Math.min(0.3, vy / 900)));

    // Mini Shaan rides on top (idle row, 6 frames)
    if (sprite.complete && sprite.naturalWidth) {
      const frame = Math.floor(t * 6) % 6;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(sprite, frame * 144, 0, 144, 156, -10, -25, 20, 21.7);
    }
    // Arms, body, rotors
    ctx.fillStyle = C.paper;
    ctx.fillRect(-15, -2, 30, 2.5);
    ctx.fillRect(-7, -4, 14, 7);
    ctx.fillStyle = C.ink;
    ctx.fillRect(-4, -2, 8, 3);
    ctx.fillStyle = C.accent;
    ctx.fillRect(5, -2, 2, 2);
    const blur = 6 + Math.abs(Math.sin(t * 50)) * 3;
    ctx.fillStyle = "rgba(243,239,228,0.6)";
    for (const sx of [-14, 14]) {
      ctx.fillRect(sx - 0.8, -6, 1.6, 4);
      ctx.beginPath();
      ctx.ellipse(sx, -6.5, blur, 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHud() {
    ctx.font = `600 11px ${mono}`;
    ctx.textBaseline = "top";
    ctx.fillStyle = C.paper;
    ctx.textAlign = "left";
    ctx.fillText(`SCORE ${String(score()).padStart(3, "0")}`, 10, 10);
    ctx.fillStyle = flash > 0 ? C.accent : C.paper;
    ctx.fillText(`PARCELS ${parcels}`, 10, 25);
    ctx.fillStyle = C.paper;
    ctx.textAlign = "right";
    ctx.fillText(`BEST ${String(best).padStart(3, "0")}`, W - 10, 10);
  }

  function draw() {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    if (shake > 0) ctx.translate((Math.random() - 0.5) * 8 * shake, (Math.random() - 0.5) * 8 * shake);
    drawBackground();
    for (const p of pickups) drawParcel(p);
    for (const h of hazards) (h.kind === "crow" ? drawCrow : drawKite)(h);
    drawDrone();
    if (phase !== "ready") drawHud();
  }

  // ── Loop ──
  function frame(now: number) {
    if (phase !== "playing") return;
    acc += Math.min((now - last) / 1000, 0.25);
    last = now;
    while (acc >= STEP && phase === "playing") {
      step(STEP);
      acc -= STEP;
    }
    if (phase === "playing") {
      draw();
      raf = requestAnimationFrame(frame);
    }
  }

  function setPhase(p: Phase) {
    phase = p;
    opts.onPhase(p);
  }

  function run() {
    cancelAnimationFrame(raf);
    last = performance.now();
    acc = 0;
    setPhase("playing");
    raf = requestAnimationFrame(frame);
  }

  function start() {
    reset();
    run();
  }

  function pause() {
    if (phase !== "playing") return;
    cancelAnimationFrame(raf);
    held = false;
    setPhase("paused");
    draw();
  }

  // ── Input ──
  const isLift = (e: KeyboardEvent) => e.code === "Space" || e.key === "ArrowUp" || e.key === "w" || e.key === "W";
  const onButton = (e: Event) => e.target instanceof HTMLElement && !!e.target.closest("button");

  const onKeyDown = (e: KeyboardEvent) => {
    if (!isLift(e) || onButton(e)) return;
    e.preventDefault();
    if (phase === "playing") held = true;
    else if (phase === "paused") run();
    else if (phase === "ready") start();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (isLift(e)) held = false;
  };
  const onPointerDown = (e: PointerEvent) => {
    if (phase === "ready") start();
    else if (phase === "paused") run();
    if (phase !== "playing") return;
    held = true;
    canvas.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  };
  const release = () => {
    held = false;
  };
  const onVisibility = () => {
    if (document.hidden) pause();
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("lostpointercapture", release);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", pause);
  document.addEventListener("visibilitychange", onVisibility);
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  reset();
  resize();

  return {
    start,
    resume: run,
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      sprite.onload = null;
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerup", release);
      canvas.removeEventListener("pointercancel", release);
      canvas.removeEventListener("lostpointercapture", release);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
