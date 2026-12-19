/**
 * The running sim: one WebGL renderer, the fixed-step flight model, the mission
 * (parcels, rings, pads, score), the two cameras and the sounds. React only
 * draws the cards and the HUD from what this reports.
 */
import { PerspectiveCamera, Quaternion, Vector3, WebGLRenderer } from "three";
import type { CameraPose } from "./handoff";
import type { Sfx } from "../game/sfx";
import { createInput } from "./input";
import {
  LOW_AT, STEP, createDrone, nearestPad, respawn, startRth, stepDrone, voltage,
  type Controls, type DroneEvent,
} from "./physics";
import { buildScene } from "./scene";
import { CHARGE_AMOUNT, RING_POINTS, createCourse, drainFor, multFor, windowFor, type Course, type Ring } from "./endless";
import { GATE_R, LEGS, PADS, PAD_R, SPOTS, surfaceAt, terrainY, windAt, type Spot } from "./world";

export type Mode = "mission" | "free" | "endless";
export type Phase = "menu" | "preflight" | "flying" | "paused" | "over";
export type Stage = "gps" | "imu" | "compass" | "arm";
export type Cause = "landed" | "crash" | "battery";
export type Tone = "info" | "good" | "warn" | "bad";

export type Preflight = { stage: Stage; progress: number; sats: number };
export type Hud = {
  alt: number; speed: number; battery: number; volts: number; sats: number; time: number;
  homeDeg: number; homeDist: number;
  targetDeg: number; targetDist: number; target: string;
  rth: boolean; warn: "" | "low" | "ceiling" | "fence";
  score: number; delivered: number; airframes: number; wind: number; fpv: boolean; charging: boolean;
  /** Endless run: rings flown, current streak, multiplier, seconds left for the next ring. */
  rings: number; streak: number; mult: number; window: number;
};
export type Result = {
  score: number; delivered: number; gates: number; timeBonus: number; precision: number; crashes: number;
  durationMs: number; cause: Cause;
  /** Endless run: rings flown and the longest streak. */
  rings: number; bestStreak: number;
};

export type SimOptions = {
  reducedMotion: boolean;
  touch: boolean;
  sfx: Sfx;
  onPhase(phase: Phase): void;
  onPreflight(p: Preflight): void;
  onHud(h: Hud): void;
  /** Every frame: the four stick channels and the landing reticle (x right, y ahead, -1..1). */
  onFrame(sticks: Controls, reticle: { show: boolean; x: number; y: number }): void;
  /** Something worth telling the pilot (also read out by screen readers). */
  onSay(text: string, tone: Tone): void;
  onOver(result: Result): void;
  onMuteKey(): void;
  onCamera(fpv: boolean): void;
  /** Explore Kochi: a spot was found for the first time (`count` = found so far). */
  onFind(spot: Spot, count: number): void;
  /** The hero screen's camera at the moment Play was pressed: the game swoops in from it. */
  from?: CameraPose | null;
};

const CRASH_LINES = [
  "Unscheduled landing. The crow filed a complaint.",
  "That was a wall. It was there the whole time.",
  "Rapid unplanned disassembly. Spare props are in the drawer.",
];
const SPLASH_LINES = [
  "It's a drone, not a boat. Fishing it out.",
  "The fishermen say thanks for the free drone.",
];
const AIRFRAMES = 3;
const ENDLESS_AIRFRAMES = 1;
const HOME_YAW = -Math.PI / 2;
const ZERO: Controls = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };

/** `host` gets a fresh <canvas>: a WebGL context can't be reused once it has been released. */
export function createSim(host: HTMLElement, opts: SimOptions) {
  const { sfx } = opts;
  const canvas = document.createElement("canvas");
  canvas.className = "sim__canvas";
  // Inline, so the canvas can never size its own container (a feedback loop) if the stylesheet is late.
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;outline:none;touch-action:none";
  canvas.tabIndex = -1;
  canvas.setAttribute("aria-label", "3D view: a quadcopter over a low-poly Kochi at golden hour");
  host.prepend(canvas);
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch (err) {
    canvas.remove();
    throw err;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.touch ? 1.5 : 2));
  const camera = new PerspectiveCamera(62, 16 / 9, 0.15, 3200);
  camera.rotation.order = "YXZ";
  const world = buildScene({ touch: opts.touch });

  const resize = () => {
    const w = Math.min(4096, canvas.clientWidth || 1);
    const h = Math.min(4096, canvas.clientHeight || 1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(() => {
    resize();
    renderer.render(world.scene, camera); // resizing clears the canvas, also while paused
  });
  observer.observe(canvas);
  resize();

  const drone = createDrone(PADS[0]);
  const events: DroneEvent[] = [];
  const wind = { x: 0, z: 0 };
  const reticle = { show: false, x: 0, y: 0 };
  const look = new Vector3();
  const camGoal = new Vector3();
  const spotAt = { x: 0, z: 0 };
  // The swoop in from the hero's live screen (skipped with reduced motion).
  const SWOOP = 1.8;
  let swoop = opts.from && !opts.reducedMotion ? 0 : 1;
  const fromPos = opts.from ? new Vector3(opts.from.px, opts.from.py, opts.from.pz) : new Vector3();
  const fromQ = opts.from ? new Quaternion(opts.from.qx, opts.from.qy, opts.from.qz, opts.from.qw) : new Quaternion();
  const toQ = new Quaternion();
  const found = new Set<string>();

  let phase: Phase = "menu";
  let mode: Mode = "mission";
  let monsoon = false;
  let fpv = false;
  let compassHold = false;
  let pre: Preflight = { stage: "gps", progress: 0, sats: 0 };
  let turned = 0;
  let lastYaw = drone.yaw;

  // Mission state.
  let leg = 0;
  let done = [false, false, false];
  let legStart = 0;
  let flightStart = 0;
  let wallStart = 0;
  let score = 0;
  let delivered = 0;
  let gates = 0;
  let timeBonus = 0;
  let precision = 0;
  let crashes = 0;
  let wreckFor = 0;
  let warned = "";
  let lowBeepAt = 0;
  let thunderAt = 0;
  // Endless run state.
  let course: Course = createCourse(1);
  let ringK = 0;
  let streak = 0;
  let bestStreak = 0;
  let windowLeft = 0;

  let raf = 0;
  let last = 0;
  let acc = 0;
  let hudAt = 0;
  let preAt = 0;
  let destroyed = false;
  let forced: Controls | null = null;

  const setPhase = (next: Phase) => {
    if (phase === next) return;
    phase = next;
    opts.onPhase(next);
  };
  const say = (text: string, tone: Tone = "info") => opts.onSay(text, tone);

  const input = createInput((code) => {
    if (code === "KeyC") toggleCamera();
    else if (code === "KeyP") pause(phase !== "paused");
    else if (code === "KeyH") toggleRth();
    else if (code === "KeyM") opts.onMuteKey();
  });

  const upcoming: Ring[] = [];
  function showLeg() {
    if (mode === "endless") {
      upcoming.length = 0;
      for (let i = 0; i < 3; i++) upcoming.push(course.ring(ringK + i));
      world.setGates(upcoming, [false, false, false], upcoming.map((g) => g.charge));
      world.setBeacon(-1);
      world.setParcel(false);
      return;
    }
    if (mode !== "mission" || leg >= LEGS.length) {
      world.setGates([], []);
      world.setBeacon(-1);
      world.setParcel(false);
      return;
    }
    world.setGates(LEGS[leg].gates, done);
    world.setBeacon(LEGS[leg].to);
    world.setParcel(true);
  }

  function arm() {
    if (phase !== "preflight") return;
    sfx.unlock();
    sfx.humOn(true);
    sfx.rain(monsoon);
    sfx.pickup(0);
    flightStart = drone.t;
    legStart = drone.t;
    wallStart = performance.now();
    thunderAt = drone.t + 9;
    setPhase("flying");
    showLeg();
    if (mode === "mission") {
      const l = LEGS[0];
      say(`Armed. Parcel 1 of ${LEGS.length}: ${l.cargo} for ${PADS[l.to].name}. Throttle up.`, "good");
    } else if (mode === "endless") {
      windowLeft = windowFor(0, course.ring(0).gap);
      say("Armed. Endless run: thread the rings, keep the streak. Teal rings charge the battery.", "good");
    } else say(`Armed. Explore Kochi: ${SPOTS.length - found.size} spots left to find. Any pad charges the battery.`, "good");
  }

  /** Begin a run from the home pad. `skip` jumps the calibration (the pilot has done it before). */
  function start(nextMode: Mode, skip: boolean, seed?: number) {
    mode = nextMode;
    const t = drone.t;
    Object.assign(drone, createDrone(PADS[0]), { t });
    // Endless: one airframe, no auto return-to-home, pads don't charge. Same seed, same course.
    drone.autoRth = drone.padCharge = mode !== "endless";
    course = createCourse(seed ?? Math.floor(Math.random() * 2 ** 31));
    ringK = streak = bestStreak = 0;
    windowLeft = 0;
    leg = 0;
    done = [false, false, false];
    score = delivered = gates = timeBonus = precision = crashes = 0;
    wreckFor = 0;
    warned = "";
    turned = 0;
    lastYaw = drone.yaw;
    input.resetSticks();
    world.setGates([], []);
    world.setBeacon(-1);
    world.setParcel(mode === "mission");
    pre = { stage: skip ? "arm" : "gps", progress: 0, sats: skip ? 14 : 0 };
    opts.onPreflight(pre);
    setPhase("preflight");
    if (skip) arm();
  }

  function finish(cause: Cause) {
    sfx.humOn(false);
    sfx.rain(false);
    if (cause === "landed") sfx.newBest();
    setPhase("over");
    opts.onOver({
      score: Math.max(0, Math.round(score)),
      delivered, gates, timeBonus, precision, crashes,
      rings: ringK, bestStreak,
      durationMs: Math.round(performance.now() - wallStart),
      cause,
    });
  }

  function pause(on: boolean) {
    if (on && phase === "flying") {
      setPhase("paused");
      sfx.suspend();
    } else if (!on && phase === "paused") {
      sfx.resume();
      last = 0;
      setPhase("flying");
    }
  }

  function toggleCamera() {
    if (phase !== "flying") return;
    fpv = !fpv;
    sfx.click();
    opts.onCamera(fpv);
  }

  function toggleRth() {
    if (phase !== "flying" || mode === "endless") return;
    if (drone.rth && drone.battery >= 20) {
      drone.rth = false;
      say("Return-to-home cancelled. You have control.");
    } else if (startRth(drone)) say(`Return-to-home: heading for ${PADS[drone.rthPad].name}.`, "warn");
  }

  function setMonsoon(on: boolean) {
    monsoon = on;
    world.setMonsoon(on);
    if (phase === "flying") sfx.rain(on);
  }

  // ─── Per fixed step: mission checks ───
  function checkGates(px: number, py: number, pz: number) {
    if (mode !== "mission" || leg >= LEGS.length) return;
    const list = LEGS[leg].gates;
    for (let i = 0; i < list.length; i++) {
      if (done[i]) continue;
      const g = list[i];
      const before = (px - g.x) * g.nx + (pz - g.z) * g.nz;
      const after = (drone.x - g.x) * g.nx + (drone.z - g.z) * g.nz;
      if (before * after > 0) continue;
      // Crossed the ring's plane this step: was it inside the ring?
      const off = Math.hypot(drone.x - g.x - after * g.nx, drone.y - g.y, drone.z - g.z - after * g.nz);
      if (off > GATE_R - 0.4 || Math.abs(py - g.y) > GATE_R) continue;
      done[i] = true;
      gates++;
      score += 25;
      sfx.pickup(gates);
      world.setGates(list, done);
      say(`Ring ${i + 1} of ${list.length}. +25`, "good");
    }
  }

  function checkRing(px: number, py: number, pz: number) {
    const g = course.ring(ringK);
    const before = (px - g.x) * g.nx + (pz - g.z) * g.nz;
    const after = (drone.x - g.x) * g.nx + (drone.z - g.z) * g.nz;
    if (before * after > 0) return;
    const off = Math.hypot(drone.x - g.x - after * g.nx, drone.y - g.y, drone.z - g.z - after * g.nz);
    if (off > GATE_R - 0.4 || Math.abs(py - g.y) > GATE_R) return;
    streak++;
    bestStreak = Math.max(bestStreak, streak);
    const mult = multFor(streak);
    score += RING_POINTS * mult;
    sfx.pickup(Math.min(streak, 12));
    if (g.charge) {
      drone.battery = Math.min(100, drone.battery + CHARGE_AMOUNT);
      sfx.chime();
      say(`Charge ring: +${CHARGE_AMOUNT}% battery. Streak ${streak}, x${mult}.`, "good");
    } else if (streak % 5 === 0) say(`Streak ${streak}: x${mult}.`, "good");
    ringK++;
    windowLeft = windowFor(ringK, course.ring(ringK).gap);
    showLeg();
  }

  function onLand() {
    const pad = drone.pad;
    if (mode === "endless") {
      say("Landed. No charging in an endless run, and the ring clock is still running.", "warn");
      return;
    }
    if (mode !== "mission" || leg >= LEGS.length) {
      say(pad >= 0 ? `Landed on ${PADS[pad].name}. Charging.` : "Landed. Not on a pad, but it counts.");
      return;
    }
    const l = LEGS[leg];
    if (pad !== l.to) {
      if (pad === 2) sfx.chime();
      say(pad >= 0 ? `Landed on ${PADS[pad].name}. Charging. The parcel is still yours.` : "Landed, off the pad. Nobody saw.");
      return;
    }
    const off = Math.hypot(drone.x - PADS[pad].x, drone.z - PADS[pad].z);
    const spot = Math.round(50 * Math.max(0, 1 - off / PAD_R));
    const quick = Math.round(Math.max(0, l.par - (drone.t - legStart)) * 3);
    delivered++;
    precision += spot;
    timeBonus += quick;
    score += 100 + spot + quick;
    sfx.combo();
    if (pad === 2) sfx.chime();
    leg++;
    done = [false, false, false];
    legStart = drone.t;
    if (leg >= LEGS.length) {
      showLeg();
      finish("landed");
      return;
    }
    showLeg();
    const n = LEGS[leg];
    say(
      `Delivered: ${l.cargo}. ${off < 0.8 ? "Dead centre." : `${off.toFixed(1)} m off centre.`} +${100 + spot + quick}. ` +
        `Next: ${n.cargo} for ${PADS[n.to].name}.`,
      "good",
    );
  }

  function onCrash(water: boolean, dead: boolean) {
    crashes++;
    if (mode !== "endless") score -= 75;
    sfx.humOn(false);
    if (water) sfx.splash();
    else sfx.crash();
    wreckFor = 1.9;
    // Leave it lying on its side where it came down.
    drone.roll = 1.25;
    drone.pitch = 0.35;
    drone.power = 0;
    if (dead) say("Battery empty. Motors off. Gravity did the rest.", "bad");
    else {
      const lines = water ? SPLASH_LINES : CRASH_LINES;
      say(`${lines[crashes % lines.length]} -75`, "bad");
    }
  }

  function afterWreck() {
    const dead = drone.dead;
    if (mode === "endless") {
      finish(dead ? "battery" : "crash");
      return;
    }
    if (mode === "mission" && (dead || crashes >= AIRFRAMES)) {
      finish(dead ? "battery" : "crash");
      return;
    }
    const pad = mode === "mission" && leg < LEGS.length ? LEGS[leg].from : nearestPad(drone.x, drone.z);
    respawn(drone, PADS[pad]);
    input.resetSticks();
    done = [false, false, false];
    showLeg();
    sfx.humOn(true);
    say(
      mode === "mission"
        ? `New airframe on ${PADS[pad].name}. ${AIRFRAMES - crashes} left.`
        : `Back on ${PADS[pad].name}. The drone forgives you.`,
    );
  }

  function warnings() {
    const w = drone.battery < LOW_AT && !drone.landed ? "low" : drone.nearCeiling ? "ceiling" : drone.nearFence ? "fence" : "";
    if (w && w !== warned) {
      sfx.click();
      if (w === "ceiling") say("120 m: the legal ceiling. The drone won't climb past it.", "warn");
      else if (w === "fence") say("Geofence ahead. Turn back before it turns you back.", "warn");
      else if (mode === "endless") say("Battery low. Find a teal charge ring.", "warn");
      else say("Battery low. Any pad charges it; the island's is the fast one.", "warn");
    }
    warned = w;
    if (w && drone.t > lowBeepAt) {
      lowBeepAt = drone.t + (w === "low" ? 3 : 1.2);
      sfx.click();
    }
    return w;
  }

  function simulate(dt: number) {
    if (phase === "menu" || phase === "preflight") {
      // On the pad. During the compass dance the yaw stick (or the hold button) turns the drone.
      const turning = phase === "preflight" && pre.stage === "compass";
      const c = turning ? input.read(dt) : ZERO;
      const yaw = turning ? (compassHold ? 1 : c.yaw) : 0;
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP;
        stepDrone(drone, { throttle: 0, yaw, pitch: 0, roll: 0 }, monsoon, events);
      }
      events.length = 0;
      if (phase === "preflight") preflight(dt);
      return;
    }
    if (wreckFor > 0) {
      wreckFor -= dt;
      drone.t += dt; // the world keeps moving around the wreck
      if (wreckFor <= 0) afterWreck();
      return;
    }
    const c = forced ?? input.read(dt);
    acc += dt;
    while (acc >= STEP && !drone.crashed) {
      acc -= STEP;
      const px = drone.x;
      const py = drone.y;
      const pz = drone.z;
      stepDrone(drone, c, monsoon, events);
      if (mode === "endless") {
        if (!drone.dead) drone.battery = Math.max(0, drone.battery - drainFor(ringK) * STEP);
        checkRing(px, py, pz);
      } else checkGates(px, py, pz);
    }
    if (mode === "endless" && !drone.crashed) {
      windowLeft -= dt;
      if (windowLeft <= 0) {
        if (streak > 0) say(`Too slow: streak of ${streak} lost.`, "warn");
        streak = 0;
        windowLeft = windowFor(ringK, course.ring(ringK).gap);
      }
    }
    if (drone.crashed) acc = 0;
    for (const e of events) {
      if (e.type === "land") onLand();
      else if (e.type === "crash") onCrash(e.water, e.dead);
      else if (e.type === "bump") sfx.click();
      else if (e.type === "rth") say(`Battery critical. Return-to-home: ${PADS[drone.rthPad].name}. Hands off.`, "warn");
      else if (e.type === "dead") sfx.humOn(false);
    }
    events.length = 0;
    sfx.hum(drone.power * 1.6, c.throttle > 0.3);
    if (monsoon && drone.t > thunderAt) {
      thunderAt = drone.t + 14 + ((drone.t * 7) % 9);
      sfx.thunder();
    }
  }

  function preflight(dt: number) {
    if (pre.stage === "gps") {
      pre.sats = Math.min(14, pre.sats + dt * 6.5);
      pre.progress = pre.sats / 14;
      if (pre.sats >= 14) next("imu");
    } else if (pre.stage === "imu") {
      pre.progress += dt / 1.6;
      if (pre.progress >= 1) next("compass");
    } else if (pre.stage === "compass") {
      turned += Math.abs(drone.yaw - lastYaw);
      // One full turn, so the drone ends up facing the way it started: out over the water.
      pre.progress = turned / (Math.PI * 2);
      if (pre.progress >= 1) {
        drone.yaw = HOME_YAW;
        drone.yawRate = 0;
        next("arm");
      }
    } else {
      pre.progress = input.armHeld() ? pre.progress + dt / 0.9 : Math.max(0, pre.progress - dt * 2);
      if (pre.progress >= 1) arm();
    }
    lastYaw = drone.yaw;
  }
  function next(stage: Stage) {
    pre = { stage, progress: 0, sats: pre.sats };
    sfx.click();
    opts.onPreflight(pre);
  }

  // ─── Cameras ───
  function aim(dt: number, snap: boolean) {
    const calm = opts.reducedMotion;
    const speed = Math.hypot(drone.vx, drone.vz);
    const wantFov = (fpv ? 84 : 62) + (calm ? 0 : Math.min(6, speed * 0.45));
    if (Math.abs(camera.fov - wantFov) > 0.05) {
      camera.fov += (wantFov - camera.fov) * (snap ? 1 : Math.min(1, dt * 3));
      camera.updateProjectionMatrix();
    }
    if (phase === "menu" || phase === "preflight") {
      // A slow walk around the drone on its pad (still, with reduced motion).
      const a = calm ? 0.9 : drone.t * 0.12 + 0.9;
      camera.position.set(drone.x + Math.cos(a) * 5.2, drone.y + 2.1, drone.z + Math.sin(a) * 5.2);
      camera.lookAt(look.set(drone.x, drone.y + 0.3, drone.z));
      return;
    }
    if (fpv) {
      camera.position.set(drone.x, drone.y + 0.12, drone.z);
      // A real FPV camera is tilted up a little, and banks with the frame.
      camera.rotation.set(calm ? 0.06 : 0.14 - drone.pitch * 0.7, drone.yaw, calm ? 0 : -drone.roll * 0.8);
      return;
    }
    const sin = Math.sin(drone.yaw);
    const cos = Math.cos(drone.yaw);
    camGoal.set(drone.x + sin * 6.4, drone.y + 2.7, drone.z + cos * 6.4);
    camGoal.y = Math.max(camGoal.y, Math.max(0, terrainY(camGoal.x, camGoal.z)) + 0.8);
    if (snap) camera.position.copy(camGoal);
    else camera.position.lerp(camGoal, 1 - Math.exp(-dt * 5.5));
    camera.lookAt(look.set(drone.x - sin * 2.5, drone.y + 0.5, drone.z - cos * 2.5));
  }

  function bearing(x: number, z: number) {
    const dx = x - drone.x;
    const dz = z - drone.z;
    const ahead = dx * -Math.sin(drone.yaw) + dz * -Math.cos(drone.yaw);
    const right = dx * Math.cos(drone.yaw) + dz * -Math.sin(drone.yaw);
    return { deg: (Math.atan2(right, ahead) * 180) / Math.PI, dist: Math.hypot(dx, dz), right, ahead };
  }

  function report(now: number) {
    // Landing reticle: the pad as seen by a camera pointing straight down.
    const padIdx = mode === "mission" && leg < LEGS.length ? LEGS[leg].to : nearestPad(drone.x, drone.z);
    const landing = mode !== "endless";
    const pad = PADS[padIdx];
    const toPad = bearing(pad.x, pad.z);
    reticle.show = landing && phase === "flying" && !drone.landed && toPad.dist < 20 && drone.y > pad.y;
    reticle.x = Math.max(-1, Math.min(1, toPad.right / 10));
    reticle.y = Math.max(-1, Math.min(1, toPad.ahead / 10));
    opts.onFrame(drone.cmd, reticle);

    if (phase === "preflight" && now - preAt > 66) {
      preAt = now;
      opts.onPreflight({ ...pre });
    }
    if (phase !== "flying" || now - hudAt < 110) return;
    hudAt = now;
    const spot = mode === "free" ? explore() : null;
    const home = bearing(PADS[0].x, PADS[0].z);
    let target = toPad;
    let name = mode === "mission" ? pad.name : `${pad.name} (nearest pad)`;
    // Explore Kochi: point at the nearest spot still to find, unless the battery wants a pad.
    if (spot && drone.battery >= LOW_AT) {
      target = bearing(spotAt.x, spotAt.z);
      name = spot.name;
    }
    if (mode === "endless") {
      const g = course.ring(ringK);
      target = bearing(g.x, g.z);
      name = g.charge ? `charge ring ${ringK + 1}` : `ring ${ringK + 1}`;
    } else if (mode === "mission" && leg < LEGS.length) {
      const i = done.indexOf(false);
      const g = LEGS[leg].gates[i];
      // Point at the next ring until the pad is the closer thing to aim for.
      if (g && toPad.dist > 30) {
        target = bearing(g.x, g.z);
        name = `ring ${i + 1}`;
      }
    }
    windAt(drone.t, monsoon, wind);
    opts.onHud({
      alt: drone.y - PADS[0].y - 0.28,
      speed: Math.hypot(drone.vx, drone.vy, drone.vz) * 3.6,
      battery: drone.battery,
      volts: voltage(drone),
      // Rain and the Marine Drive towers both cost a few satellites.
      sats: 14 - (monsoon ? 3 : 0) - (drone.x > 170 && drone.x < 260 && drone.y < 60 ? 2 : 0),
      time: drone.t - flightStart,
      homeDeg: home.deg, homeDist: home.dist,
      targetDeg: target.deg, targetDist: target.dist, target: name,
      rth: drone.rth,
      warn: warnings(),
      score: Math.max(0, Math.round(score)),
      delivered,
      airframes: (mode === "endless" ? ENDLESS_AIRFRAMES : AIRFRAMES) - crashes,
      rings: ringK,
      streak,
      mult: multFor(streak),
      window: Math.max(0, windowLeft),
      wind: Math.hypot(wind.x, wind.z) * 3.6,
      fpv,
      charging: drone.landed && drone.pad >= 0 && drone.battery < 100,
    });
  }

  /** Explore Kochi: mark any spot in range as found; return the nearest one still to find (its spot in `spotAt`). */
  function explore(): Spot | null {
    let next: Spot | null = null;
    let nextD = Infinity;
    let nx = 0;
    let nz = 0;
    for (const s of SPOTS) {
      if (found.has(s.id)) continue;
      s.at(drone.t, spotAt);
      const d = Math.hypot(spotAt.x - drone.x, spotAt.z - drone.z);
      const near = d < s.r && (s.y === undefined || Math.abs(drone.y - s.y) < s.r);
      if (near && !drone.crashed) {
        found.add(s.id);
        sfx.combo();
        opts.onFind(s, found.size);
        continue;
      }
      if (d < nextD) {
        nextD = d;
        next = s;
        nx = spotAt.x;
        nz = spotAt.z;
      }
    }
    spotAt.x = nx;
    spotAt.z = nz;
    return next;
  }

  let wasMenu = true;
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    advance(dt, now);
  }
  function advance(dt: number, now: number) {
    // Paused or over: hold the picture; nothing moves, so there is nothing new to draw.
    if (phase === "paused" || phase === "over") return;
    simulate(dt);
    const menuNow = phase === "menu" || phase === "preflight";
    aim(dt, wasMenu !== menuNow);
    if (swoop < 1) {
      // Ease from the hero's view into the game's own camera.
      swoop = Math.min(1, swoop + dt / SWOOP);
      const e = swoop * swoop * (3 - 2 * swoop);
      toQ.copy(camera.quaternion);
      camera.position.lerpVectors(fromPos, camera.position, e);
      camera.quaternion.slerpQuaternions(fromQ, toQ, e);
    }
    wasMenu = menuNow;
    const ground = surfaceAt(drone.x, drone.z, drone.y).y;
    world.update(drone.t, dt, drone, ground, camera.position, opts.reducedMotion, fpv && !menuNow);
    renderer.render(world.scene, camera);
    report(now);
  }

  const onHide = () => {
    if (document.hidden) pause(true);
    last = 0;
  };
  document.addEventListener("visibilitychange", onHide);
  raf = requestAnimationFrame(frame);

  /** Development only: step the sim by hand (no clock, no keys) to test a whole flight from the console. */
  const debug =
    process.env.NODE_ENV === "production"
      ? undefined
      : {
          drone,
          step(dt: number, sticks: Controls | null) {
            forced = sticks;
            advance(dt, performance.now());
          },
          info: () => ({ phase, mode, leg, done, score, delivered, gates, crashes, wreckFor, ringK, streak }),
          /** Where the mission wants the drone next: a ring, or the delivery pad. */
          target() {
            if (mode === "endless") {
              const g = course.ring(ringK);
              return { x: g.x, y: g.y, z: g.z, pad: false };
            }
            if (leg >= LEGS.length) return null;
            const i = done.indexOf(false);
            const g = LEGS[leg].gates[i];
            const p = PADS[LEGS[leg].to];
            return g ? { x: g.x, y: g.y, z: g.z, pad: false } : { x: p.x, y: p.y, z: p.z, pad: true };
          },
        };

  return {
    canvas,
    debug,
    start,
    arm,
    pause,
    toggleCamera,
    toggleRth,
    setMonsoon,
    /** Touch: hold to do the compass dance instead of the yaw stick. */
    setCompassHold(on: boolean) {
      compassHold = on;
    },
    setStick: input.setStick,
    /** Explore Kochi: the spots found on earlier visits. */
    setFound(ids: readonly string[]) {
      found.clear();
      for (const id of ids) if (SPOTS.some((s) => s.id === id)) found.add(id);
    },
    /** Back to the menu picture (drone on its pad, camera walking around it). */
    toMenu() {
      const t = drone.t;
      Object.assign(drone, createDrone(PADS[0]), { t });
      world.setGates([], []);
      world.setBeacon(-1);
      world.setParcel(false);
      sfx.humOn(false);
      sfx.rain(false);
      setPhase("menu");
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onHide);
      observer.disconnect();
      input.dispose();
      world.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

export type Sim = ReturnType<typeof createSim>;
