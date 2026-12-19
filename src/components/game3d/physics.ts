/**
 * The flight model: a small quadcopter in "angle mode" (sticks set the tilt, the
 * drone levels itself), stepped at a fixed 1/120 s. No randomness and no clock:
 * the same sticks give the same flight every time.
 */
import { BOXES, CEILING, FENCE_R, PADS, PAD_R, movingBoxes, surfaceAt, windAt, type Box, type Pad } from "./world";

export const STEP = 1 / 120;
const G = 9.81;
const MAX_TILT = (32 * Math.PI) / 180;
const MAX_THRUST = 2.3 * G;
const CLIMB = 6.5;
const SINK = 4.5;
const YAW_RATE = 2.5;
const RADIUS = 0.45;
/** Belly to ground when standing on the skids. */
export const SKID = 0.28;
const HARD_LANDING = 3.8;
const HARD_HIT = 6.5;
export const RTH_AT = 20;
export const LOW_AT = 35;

export type Controls = { throttle: number; yaw: number; pitch: number; roll: number };

export type DroneEvent =
  | { type: "takeoff" | "land" | "rth" | "rth-off" | "dead" }
  | { type: "bump"; speed: number }
  | { type: "crash"; water: boolean; dead: boolean };

export type Drone = {
  t: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  yaw: number; yawRate: number;
  pitch: number; roll: number;
  /** Thrust now, as a share of the maximum (0..1): drives the props and the motor sound. */
  power: number;
  battery: number;
  landed: boolean;
  /** Index into PADS while standing on one, else -1. */
  pad: number;
  rth: boolean;
  rthPad: number;
  dead: boolean;
  crashed: boolean;
  /** Height above whatever is underneath. */
  agl: number;
  nearCeiling: boolean;
  nearFence: boolean;
  /** What the autopilot or the pilot is commanding right now (for the stick diagram). */
  cmd: Controls;
  /** Endless run turns these off: no auto return-to-home, no charging on pads. */
  autoRth: boolean;
  padCharge: boolean;
};

export function createDrone(pad: Pad): Drone {
  return {
    t: 0,
    x: pad.x, y: pad.y + SKID, z: pad.z,
    vx: 0, vy: 0, vz: 0,
    yaw: -Math.PI / 2, yawRate: 0, pitch: 0, roll: 0,
    power: 0, battery: 100,
    landed: true, pad: PADS.indexOf(pad),
    rth: false, rthPad: -1, dead: false, crashed: false,
    agl: 0, nearCeiling: false, nearFence: false,
    cmd: { throttle: 0, yaw: 0, pitch: 0, roll: 0 },
    autoRth: true,
    padCharge: true,
  };
}

/** Put the drone back on a pad after a crash: same battery, everything else reset. */
export function respawn(d: Drone, pad: Pad) {
  d.x = pad.x; d.y = pad.y + SKID; d.z = pad.z;
  d.vx = d.vy = d.vz = 0;
  d.pitch = d.roll = d.yawRate = 0;
  d.power = 0;
  d.landed = true;
  d.pad = PADS.indexOf(pad);
  d.rth = false;
  d.dead = false;
  d.crashed = false;
  d.battery = Math.max(d.battery, 40);
}

export function nearestPad(x: number, z: number): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < PADS.length; i++) {
    const dist = Math.hypot(PADS[i].x - x, PADS[i].z - z);
    if (dist < bestD) { bestD = dist; best = i; }
  }
  return best;
}

export function padUnder(x: number, y: number, z: number): number {
  for (let i = 0; i < PADS.length; i++) {
    const p = PADS[i];
    if (Math.abs(y - SKID - p.y) < 0.6 && Math.hypot(p.x - x, p.z - z) < PAD_R) return i;
  }
  return -1;
}

/** 4S pack: 16.8 V full, about 13.2 V empty, sagging under load. */
export const voltage = (d: Drone) => 13.2 + 3.6 * (d.battery / 100) ** 0.8 - 0.5 * d.power;

export function startRth(d: Drone) {
  if (d.rth || d.landed || d.dead) return false;
  d.rth = true;
  d.rthPad = nearestPad(d.x, d.z);
  return true;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const wind = { x: 0, z: 0 };
const auto: Controls = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };

/** Return-to-home: climb, cruise to the pad, come down slowly. Flies the same sticks a pilot would. */
function autopilot(d: Drone): Controls {
  const pad = PADS[d.rthPad];
  const dx = pad.x - d.x;
  const dz = pad.z - d.z;
  const dist = Math.hypot(dx, dz);
  // Over the Marine Drive towers the way home is higher; elsewhere 42 m clears everything.
  const towers = (d.x > 168 || pad.x > 168) && !(d.x > 262 && pad.x > 262);
  const cruiseY = towers ? 86 : Math.max(42, pad.y + 25);
  const far = dist > 14;
  // Hold off the cruise until high enough to clear what is in between.
  const lowAndFar = far && d.y < cruiseY - 4;
  const speed = lowAndFar ? 0 : Math.min(11, dist * 0.55);
  const wantX = dist > 0.01 ? (dx / dist) * speed : 0;
  const wantZ = dist > 0.01 ? (dz / dist) * speed : 0;
  const ax = (wantX - d.vx) * 1.3;
  const az = (wantZ - d.vz) * 1.3;
  const fx = -Math.sin(d.yaw);
  const fz = -Math.cos(d.yaw);
  auto.pitch = clamp((ax * fx + az * fz) / 5, -1, 1);
  auto.roll = clamp((ax * -fz + az * fx) / 5, -1, 1);
  auto.yaw = 0;
  if (far) auto.throttle = clamp((cruiseY - d.y) * 0.4, -0.6, 1);
  else if (dist > 1.6) auto.throttle = clamp((pad.y + 6 - d.y) * 0.4, -0.6, 0.6);
  else auto.throttle = d.agl > 14 ? -1 : d.agl > 2.5 ? -0.55 : -0.22;
  return auto;
}

function collide(d: Drone, b: Box, events: DroneEvent[], fixed: boolean) {
  const px = Math.abs(d.x - b.x) - b.hw - RADIUS;
  const pz = Math.abs(d.z - b.z) - b.hd - RADIUS;
  if (px >= 0 || pz >= 0 || d.y <= b.y0 - RADIUS || d.y >= b.y1 + SKID) return;
  // Push out along the shallowest way out: a wall, the roof, or the underside.
  const up = b.y1 + SKID - d.y;
  const down = d.y - (b.y0 - RADIUS);
  const side = Math.min(-px, -pz);
  let speed: number;
  if (up <= side && up <= down) {
    // A fixed roof is a surface: the landing code further down deals with it.
    if (fixed) return;
    speed = Math.max(0, -d.vy);
    d.y = b.y1 + SKID;
    d.vy = speed > 1.6 ? speed * 0.3 : Math.max(0, d.vy);
  } else if (down < side && b.y0 > 0.5) {
    speed = Math.max(0, d.vy);
    d.y = b.y0 - RADIUS;
    d.vy = -speed * 0.3;
  } else if (-px < -pz) {
    const n = d.x > b.x ? 1 : -1;
    speed = Math.max(0, -d.vx * n);
    d.x = b.x + n * (b.hw + RADIUS);
    d.vx = n * speed * 0.35;
  } else {
    const n = d.z > b.z ? 1 : -1;
    speed = Math.max(0, -d.vz * n);
    d.z = b.z + n * (b.hd + RADIUS);
    d.vz = n * speed * 0.35;
  }
  if (speed > HARD_HIT) {
    d.crashed = true;
    events.push({ type: "crash", water: false, dead: d.dead });
  } else if (speed > 1) events.push({ type: "bump", speed });
}

/** One fixed step. `input` is what the pilot's sticks say; events are appended to `events`. */
export function stepDrone(d: Drone, input: Controls, monsoon: boolean, events: DroneEvent[]) {
  if (d.crashed) return;
  const dt = STEP;
  d.t += dt;

  if (d.landed) {
    const pad = d.pad >= 0 ? PADS[d.pad] : null;
    if (pad && d.padCharge) d.battery = Math.min(100, d.battery + (pad.fast ? 22 : 9) * dt);
    d.power += (0.12 - d.power) * Math.min(1, dt * 6);
    d.cmd.throttle = input.throttle; d.cmd.yaw = input.yaw; d.cmd.pitch = input.pitch; d.cmd.roll = input.roll;
    d.yawRate += (-input.yaw * YAW_RATE - d.yawRate) * Math.min(1, dt * 8);
    d.yaw += d.yawRate * dt;
    d.agl = 0;
    if (input.throttle > 0.15 && d.battery > 3) {
      d.landed = false;
      d.pad = -1;
      d.vy = 0.8;
      events.push({ type: "takeoff" });
    }
    return;
  }

  // Battery first: an empty pack means no motors, whatever the sticks say.
  if (!d.dead && d.battery <= 0) {
    d.dead = true;
    d.rth = false;
    events.push({ type: "dead" });
  }
  if (!d.dead && !d.rth && d.autoRth && d.battery < RTH_AT) {
    startRth(d);
    events.push({ type: "rth" });
  }

  const c = d.rth ? autopilot(d) : input;
  d.cmd.throttle = c.throttle; d.cmd.yaw = c.yaw; d.cmd.pitch = c.pitch; d.cmd.roll = c.roll;

  // Attitude: the flight controller chases the stick angle.
  const k = Math.min(1, dt * 9);
  d.pitch += (c.pitch * MAX_TILT - d.pitch) * k;
  d.roll += (c.roll * MAX_TILT - d.roll) * k;
  d.yawRate += (-c.yaw * YAW_RATE - d.yawRate) * Math.min(1, dt * 8);
  d.yaw += d.yawRate * dt;

  // Throttle asks for a climb rate; centre stick holds the height (hover assist).
  let wantVy = c.throttle > 0 ? c.throttle * CLIMB : c.throttle * SINK;
  d.nearCeiling = d.y > CEILING - 10;
  if (d.nearCeiling) wantVy = Math.min(wantVy, (CEILING - d.y) * 0.8);
  const tiltCos = Math.max(0.5, Math.cos(d.pitch) * Math.cos(d.roll));
  let thrust = d.dead ? 0 : clamp((G + clamp((wantVy - d.vy) * 4, -7, 9)) / tiltCos, 0.12 * G, MAX_THRUST);

  const s = surfaceAt(d.x, d.z, d.y);
  const floor = s.y + SKID;
  d.agl = Math.max(0, d.y - floor);

  // Ground effect: the air cushion under the props near a surface.
  let cushion = 0;
  if (!d.dead && d.agl < 1.5 && d.vy < 0) {
    cushion = (1 - d.agl / 1.5) * -d.vy * 2.2;
    thrust *= 0.92;
  }

  const fx = -Math.sin(d.yaw);
  const fz = -Math.cos(d.yaw);
  const forward = thrust * Math.sin(d.pitch) * Math.cos(d.roll);
  const right = thrust * Math.sin(d.roll);
  windAt(d.t, monsoon, wind);
  const rx = d.vx - wind.x;
  const rz = d.vz - wind.z;
  const drag = 0.34 + 0.012 * Math.hypot(rx, rz);
  let ax = forward * fx + right * -fz - rx * drag;
  let az = forward * fz + right * fx - rz * drag;
  // Sticks centred: GPS position hold leans against the drift (it can't quite beat a monsoon gust).
  if (!d.dead && Math.abs(c.pitch) < 0.05 && Math.abs(c.roll) < 0.05) {
    ax -= d.vx * 0.8;
    az -= d.vz * 0.8;
  }
  const ay = thrust * Math.cos(d.pitch) * Math.cos(d.roll) - G + cushion - d.vy * 0.08;

  // Geofence: past the line the drone is pushed back in, like a real one refusing to go on.
  const out = Math.hypot(d.x, d.z);
  d.nearFence = out > FENCE_R - 35;
  if (out > FENCE_R) {
    const push = (out - FENCE_R) * 0.9 + Math.max(0, (d.vx * d.x + d.vz * d.z) / out) * 1.5;
    ax -= (d.x / out) * push;
    az -= (d.z / out) * push;
  }

  d.vx += ax * dt; d.vy += ay * dt; d.vz += az * dt;
  d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
  d.power += ((d.dead ? 0 : thrust / MAX_THRUST) - d.power) * Math.min(1, dt * 10);
  if (!d.dead) d.battery = Math.max(0, d.battery - 0.3 * (thrust / G) ** 1.4 * dt);

  for (let i = 0; i < BOXES.length; i++) collide(d, BOXES[i], events, true);
  const moving = movingBoxes(d.t);
  for (let i = 0; i < moving.length; i++) collide(d, moving[i], events, false);
  if (d.crashed) return;

  // The ground, a roof or the water.
  const under = surfaceAt(d.x, d.z, d.y);
  const ground = under.y + (under.water ? 0.1 : SKID);
  if (d.y > ground) return;
  const impact = -d.vy;
  if (impact < -0.5) return;
  const skid = Math.hypot(d.vx, d.vz);
  d.y = ground;
  if (under.water || d.dead || impact > HARD_LANDING || skid > 9) {
    d.crashed = true;
    events.push({ type: "crash", water: under.water, dead: d.dead });
  } else if (impact > 1.6) {
    d.vy = impact * 0.3;
    events.push({ type: "bump", speed: impact });
  } else if (c.throttle <= 0.05 && skid < 2.5) {
    d.landed = true;
    d.vx = d.vy = d.vz = 0;
    d.pitch = d.roll = 0;
    d.pad = padUnder(d.x, d.y, d.z);
    if (d.rth) events.push({ type: "rth-off" });
    d.rth = false;
    events.push({ type: "land" });
  } else {
    d.vy = Math.max(0, d.vy);
    d.vx *= 1 - Math.min(1, dt * 3);
    d.vz *= 1 - Math.min(1, dt * 3);
  }
}
