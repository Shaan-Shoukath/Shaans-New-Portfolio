/**
 * Endless run: rings forever along a seeded course over the Kochi map. Plain numbers,
 * no three.js: the sim flies it and the score route reads the same constants for its
 * plausibility cap (src/lib/scores.ts), so a scoring change retunes both.
 *
 * The course is a chain: each ring is 40-75 m on from the last, turning a little more
 * and climbing or diving a little harder as the run goes on, always above whatever is
 * underneath, and bent back toward the middle before it reaches the geofence. Same
 * seed, same course: the seed comes from the run token.
 */
import type { Gate } from "./world";
import { PADS, mulberry32, surfaceAt } from "./world";

/** Points for one ring, before the streak multiplier. */
export const RING_POINTS = 10;
/** Every this many rings in a row adds x1 to the multiplier... */
export const STREAK_STEP = 5;
/** ...up to this. */
export const MAX_MULT = 5;
/** Every fifth ring is a charge ring. */
export const CHARGE_EVERY = 5;
export const CHARGE_AMOUNT = 25;
/** The shortest horizontal gap between two rings (and from the pad to the first). */
export const GAP_MIN = 40;
const GAP_RAND = 15;
const GAP_GROW_MAX = 20;
/** Stay this far inside the 350 m geofence. */
const TURN_BACK_R = 240;

export const multFor = (streak: number) => Math.min(MAX_MULT, 1 + Math.floor(streak / STREAK_STEP));
export const isChargeRing = (k: number) => k % CHARGE_EVERY === CHARGE_EVERY - 1;

/** Battery %/s drained on top of the motors' own draw: it rises as the run goes on. */
export const drainFor = (k: number) => 0.3 + Math.min(0.5, k * 0.01);

/** Seconds to reach ring k before the streak resets: the pace asked for rises from 8 to 16 m/s. */
export function windowFor(k: number, gap: number) {
  return gap / Math.min(16, 8 + k * 0.12) + 3;
}

export type Ring = Gate & { k: number; gap: number; charge: boolean };

export function createCourse(seed: number) {
  const rng = mulberry32(seed >>> 0 || 1);
  const home = PADS[0];
  const rings: Ring[] = [];
  // The chain starts over the home pad, heading east (out over the water).
  let x = home.x;
  let y = 10;
  let z = home.z;
  let heading = 0;

  function grow() {
    const k = rings.length;
    const gap = GAP_MIN + rng() * GAP_RAND + Math.min(GAP_GROW_MAX, k * 0.4);
    heading += (rng() * 2 - 1) * (0.3 + Math.min(0.7, k * 0.015));
    // Near the edge: bend back toward the middle of the map.
    if (Math.hypot(x, z) > TURN_BACK_R) {
      let back = Math.atan2(-z, -x) - heading;
      back = Math.atan2(Math.sin(back), Math.cos(back));
      heading += Math.max(-0.9, Math.min(0.9, back));
    }
    const nx = Math.cos(heading);
    const nz = Math.sin(heading);
    const px = x + nx * gap;
    const pz = z + nz * gap;
    let py = y + (rng() * 2 - 1) * (4 + Math.min(12, k * 0.25));
    // Clear of rooftops, the metro deck and the lighthouse, and under the 120 m ceiling.
    py = Math.min(80, Math.max(10, py, surfaceAt(px, pz, 1e4).y + 9));
    rings.push({ x: px, y: py, z: pz, nx, nz, k, gap, charge: isChargeRing(k) });
    x = px;
    y = py;
    z = pz;
  }

  return {
    /** Ring k (made on demand: the course has no end). */
    ring(k: number): Ring {
      while (rings.length <= k) grow();
      return rings[k];
    },
  };
}

export type Course = ReturnType<typeof createCourse>;
