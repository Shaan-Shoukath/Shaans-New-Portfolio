/**
 * The map: a stylised Kochi, as plain numbers. No three.js in here: the flight
 * model reads it for collisions, the scene reads it to draw. Units are metres,
 * +x is east, +z is south, y is up, the water sits at y = 0.
 *
 * West: Fort Kochi (home pad, tiled houses, the Chinese fishing nets on its
 * north shore). North: the Vypin tip with the lighthouse. Middle: the harbour
 * channel, one island, the ferry. East: Marine Drive's towers and the metro.
 */

export const LAND_Y = 1.6;
/** 120 m: the real ceiling for small drones in Indian airspace (400 ft). */
export const CEILING = 120;
/** Geofence radius around the map centre. */
export const FENCE_R = 350;
export const PAD_R = 4.5;
export const GATE_R = 7;

export type Box = { x: number; z: number; hw: number; hd: number; y0: number; y1: number };
export type Pad = { id: string; name: string; x: number; y: number; z: number; fast: boolean };
export type Gate = { x: number; y: number; z: number; nx: number; nz: number };
export type Leg = { from: number; to: number; par: number; cargo: string; gates: Gate[] };
export type House = { x: number; z: number; hw: number; hd: number; wall: number; roof: number; tint: number };
export type Tower = { x: number; z: number; hw: number; hd: number; h: number; tint: number };
export type Palm = { x: number; z: number; y: number; h: number; lean: number; turn: number };

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function sdRoundBox(x: number, z: number, cx: number, cz: number, hx: number, hz: number, r: number) {
  const qx = Math.abs(x - cx) - hx + r;
  const qz = Math.abs(z - cz) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}

export const sdFort = (x: number, z: number) => sdRoundBox(x, z, -215, 40, 95, 170, 60);
export const sdVypin = (x: number, z: number) => sdRoundBox(x, z, -40, -300, 110, 50, 40);
export const sdIsland = (x: number, z: number) => (Math.hypot((x - 10) / 40, (z - 150) / 70) - 1) * 40;
export const sdMainland = (x: number, z: number) => 130 + 10 * Math.sin(z / 55) - x;

/** Signed distance to the nearest shore: negative on land. */
export function landSdf(x: number, z: number) {
  return Math.min(sdFort(x, z), sdVypin(x, z), sdIsland(x, z), sdMainland(x, z));
}

/** Ground height (sea bed included): flat LAND_Y inland, a beach slope at the shore. */
export function terrainY(x: number, z: number) {
  return -1.4 + smooth(-10, 12, -landSdf(x, z)) * (LAND_Y + 1.4);
}

// ─── Things on the map ───────────────────────────────────────────────────

export const METRO_X = 290;
export const DECK_Y = 12;
export const STATION_Z = 40;
export const STATION_ROOF_Y = 19;
export const NET_Z = -131;
export const NET_XS = [-252, -236, -220, -204, -188, -172];
export const LIGHTHOUSE = { x: -40, z: -300, h: 34 };
export const FERRY_Z = 20;
export const ARCH = { x: 147, z: 78, r: 13 };

export const PADS: Pad[] = [
  { id: "home", name: "Fort Kochi bench", x: -165, y: LAND_Y, z: 70, fast: false },
  { id: "marine", name: "Marine Drive walkway", x: 148, y: LAND_Y, z: -30, fast: false },
  { id: "metro", name: "Metro station roof", x: METRO_X, y: STATION_ROOF_Y, z: STATION_Z, fast: false },
  { id: "island", name: "Island fast charger", x: 10, y: LAND_Y, z: 150, fast: true },
  { id: "light", name: "Lighthouse", x: -85, y: LAND_Y, z: -295, fast: false },
];

const route = (from: number, to: number, par: number, cargo: string, pts: [number, number, number][]): Leg => {
  const a = PADS[from];
  const b = PADS[to];
  const gates = pts.map(([x, y, z], i) => {
    // Each ring faces along the route: from the point before it to the point after.
    const p = i === 0 ? [a.x, a.z] : [pts[i - 1][0], pts[i - 1][2]];
    const n = i === pts.length - 1 ? [b.x, b.z] : [pts[i + 1][0], pts[i + 1][2]];
    const len = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1;
    return { x, y, z, nx: (n[0] - p[0]) / len, nz: (n[1] - p[1]) / len };
  });
  return { from, to, par, cargo, gates };
};

/** The mission: four deliveries, each with three rings on the way. */
export const LEGS: Leg[] = [
  route(0, 1, 50, "banana chips", [[-70, 14, 48], [35, 18, 8], [108, 12, -22]]),
  route(1, 2, 40, "a soldering iron", [[176, 30, -6], [236, 34, -2], [272, 30, 22]]),
  route(2, 3, 55, "one ESP32, urgent", [[290, 27, 112], [205, 62, 160], [92, 20, 158]]),
  route(3, 4, 75, "hot parotta", [[-32, 9, 62], [-204, 16, -162], [-138, 22, -246]]),
];

const rng = mulberry32(682011);
const rnd = (a: number, b: number) => a + (b - a) * rng();
const farFromPads = (x: number, z: number, d: number) => PADS.every((p) => Math.hypot(p.x - x, p.z - z) > d);

/** The street the second delivery flies down: no tower may reach into it. */
const inStreet = (t: Tower) => Math.abs(t.z + 5) < t.hd + 20;

export const TOWERS: Tower[] = [];
for (let z = -300; z <= 300; z += 36) {
  const tall = !(z > 100 && z < 220);
  const t = {
    x: rnd(186, 196), z: z + rnd(-4, 4), hw: rnd(8, 12), hd: rnd(8, 12),
    h: tall ? rnd(30, 78) : rnd(24, 44), tint: rng(),
  };
  if (!inStreet(t)) TOWERS.push(t);
}
for (let z = -290; z <= 300; z += 44) {
  const keep = rng() < 0.8;
  const t = { x: rnd(236, 246), z: z + rnd(-5, 5), hw: rnd(7, 10), hd: rnd(7, 10), h: rnd(16, 38), tint: rng() };
  if (keep && !inStreet(t)) TOWERS.push(t);
}

export const HOUSES: House[] = [];
const tryHouse = (x: number, z: number, edge: number) => {
  if (landSdf(x, z) > -edge || !farFromPads(x, z, 16)) return;
  if (z < NET_Z + 30 && x < -150 && x > -270) return; // keep the nets' shore open
  if (HOUSES.some((h) => Math.hypot(h.x - x, h.z - z) < 21)) return;
  HOUSES.push({ x, z, hw: rnd(4, 6.2), hd: rnd(3.4, 5), wall: rnd(3, 3.8), roof: rnd(2.4, 3.2), tint: rng() });
};
for (let i = 0; i < 260 && HOUSES.length < 30; i++) tryHouse(rnd(-300, -130), rnd(-110, 200), 20);
for (let i = 0; i < 60 && HOUSES.length < 36; i++) tryHouse(rnd(-140, 50), rnd(-340, -262), 16);
for (let i = 0; i < 30 && HOUSES.length < 39; i++) tryHouse(rnd(-18, 38), rnd(96, 205), 14);

export const PALMS: Palm[] = [];
const tryPalm = (x: number, z: number) => {
  const d = landSdf(x, z);
  if (d > -3 || !farFromPads(x, z, 7)) return;
  if (HOUSES.some((h) => Math.abs(h.x - x) < h.hw + 2 && Math.abs(h.z - z) < h.hd + 2)) return;
  if (Math.abs(z - NET_Z) < 9 && x < -160 && x > -262) return;
  PALMS.push({ x, z, y: terrainY(x, z), h: rnd(7, 11.5), lean: rnd(0.02, 0.2), turn: rnd(0, Math.PI * 2) });
};
for (let i = 0; i < 700 && PALMS.length < 150; i++) {
  const x = rnd(-320, 120);
  const z = rnd(-350, 225);
  // Mostly along the shore, the way they actually grow.
  if (landSdf(x, z) < -45 && rng() < 0.7) continue;
  tryPalm(x, z);
}
for (let z = -330; z <= 330; z += 15) if (Math.abs(z - ARCH.z) > 16) tryPalm(140 + rnd(-1, 1), z + rnd(-2, 2));

// ─── Collision boxes ─────────────────────────────────────────────────────

export const PILLAR_ZS: number[] = [];
for (let z = -330; z <= 330; z += 33) PILLAR_ZS.push(z);

export const BOXES: Box[] = [
  ...TOWERS.map((t) => ({ x: t.x, z: t.z, hw: t.hw, hd: t.hd, y0: 0, y1: LAND_Y + t.h })),
  ...HOUSES.map((h) => ({ x: h.x, z: h.z, hw: h.hw, hd: h.hd, y0: 0, y1: LAND_Y + h.wall + h.roof * 0.7 })),
  // Metro: the deck, its pillars, the station's walls and roof.
  { x: METRO_X, z: 0, hw: 4.5, hd: 345, y0: DECK_Y - 1.5, y1: DECK_Y },
  ...PILLAR_ZS.map((z) => ({ x: METRO_X, z, hw: 1.3, hd: 1.3, y0: 0, y1: DECK_Y - 1.5 })),
  { x: METRO_X, z: STATION_Z, hw: 8, hd: 26, y0: STATION_ROOF_Y - 1, y1: STATION_ROOF_Y },
  { x: METRO_X - 7.5, z: STATION_Z, hw: 0.5, hd: 26, y0: DECK_Y, y1: STATION_ROOF_Y - 1 },
  { x: METRO_X + 7.5, z: STATION_Z, hw: 0.5, hd: 26, y0: DECK_Y, y1: STATION_ROOF_Y - 1 },
  { x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, hw: 2.8, hd: 2.8, y0: 0, y1: LAND_Y + LIGHTHOUSE.h },
  // Fishing nets: the platform and the frame, as one generous box each.
  ...NET_XS.map((x) => ({ x, z: NET_Z - 5, hw: 5.5, hd: 9, y0: 0, y1: 10 })),
  // Ferry jetties.
  { x: -116, z: FERRY_Z, hw: 7, hd: 2.5, y0: 0, y1: 1.9 },
  { x: 126, z: FERRY_Z, hw: 7, hd: 2.5, y0: 0, y1: 1.9 },
];

/** The metro train's z (centre of the middle car) at sim time t. */
export const trainZ = (t: number) => 290 * Math.sin(t * 0.06);
/** The ferry's x at sim time t; it eases in and out of both jetties. */
export const ferryX = (t: number) => 5 + 100 * Math.sin(t * 0.045);

const moving: Box[] = [
  { x: METRO_X, z: 0, hw: 1.6, hd: 31, y0: DECK_Y, y1: DECK_Y + 4 },
  { x: 0, z: FERRY_Z, hw: 8.5, hd: 3.2, y0: 0, y1: 4.6 },
];
/** The train and the ferry at sim time t (the same two objects every call). */
export function movingBoxes(t: number): Box[] {
  moving[0].z = trainZ(t);
  moving[1].x = ferryX(t);
  return moving;
}

// ─── Explore Kochi: the spots to find in free flight ─────────────────────

export type Spot = {
  id: string;
  name: string;
  /** One line, only what this map says about the place. */
  note: string;
  /** Found within `r` metres (horizontal; also vertical when `y` is set). */
  r: number;
  y?: number;
  /** Where it is at sim time t (the ferry and the train move). */
  at(t: number, out: { x: number; z: number }): { x: number; z: number };
};

const fixed = (x: number, z: number) => (_t: number, out: { x: number; z: number }) => {
  out.x = x;
  out.z = z;
  return out;
};

export const SPOTS: Spot[] = [
  { id: "nets", name: "Chinese fishing nets", note: "On Fort Kochi's north shore.", r: 30, at: fixed(-212, NET_Z - 5) },
  { id: "lighthouse", name: "Vypin lighthouse", note: "At the Vypin tip, north across the channel.", r: 28, at: fixed(LIGHTHOUSE.x, LIGHTHOUSE.z) },
  {
    id: "ferry", name: "The ferry", note: "It crosses the harbour channel, jetty to jetty.", r: 22,
    at: (t, out) => { out.x = ferryX(t); out.z = FERRY_Z; return out; },
  },
  { id: "island", name: "Harbour island", note: "The island in the channel. Its pad is the fast charger.", r: 45, at: fixed(10, 150) },
  { id: "arch", name: "Marine Drive walkway", note: "The arch on the walkway, palms all along it.", r: 22, at: fixed(ARCH.x, ARCH.z) },
  { id: "towers", name: "Marine Drive towers", note: "Tall enough to cost you a few satellites.", r: 40, at: fixed(214, -5) },
  {
    id: "metro", name: "Kochi Metro", note: "The train runs the elevated line on the east side.", r: 26, y: DECK_Y + 2,
    at: (t, out) => { out.x = METRO_X; out.z = trainZ(t); return out; },
  },
  { id: "station", name: "Metro station roof", note: "There's a pad up there. It charges too.", r: 14, y: STATION_ROOF_Y, at: fixed(METRO_X, STATION_Z) },
];

export type Surface = { y: number; water: boolean };
const hit: Surface = { y: 0, water: false };

/** The highest thing to stand on at (x, z) that is not above `y` (so flying under the metro works). */
export function surfaceAt(x: number, z: number, y: number): Surface {
  const ground = terrainY(x, z);
  hit.water = ground < 0;
  hit.y = hit.water ? 0 : ground;
  for (let i = 0; i < BOXES.length; i++) {
    const b = BOXES[i];
    if (b.y1 > hit.y && b.y1 <= y + 0.7 && Math.abs(x - b.x) <= b.hw && Math.abs(z - b.z) <= b.hd) {
      hit.y = b.y1;
      hit.water = false;
    }
  }
  return hit;
}

/** Wind at sim time t, m/s. Deterministic: a few slow sines, plus gusts in the monsoon. */
export function windAt(t: number, monsoon: boolean, out: { x: number; z: number }) {
  const dir = 0.6 + 0.5 * Math.sin(t * 0.05);
  let w = 0.8 * (0.8 + 0.5 * Math.sin(t * 0.13) + 0.3 * Math.sin(t * 0.71 + 1));
  if (monsoon) w = w * 3 + 4 * Math.max(0, Math.sin(t * 0.37)) ** 3;
  out.x = Math.cos(dir) * w;
  out.z = Math.sin(dir) * w;
  return out;
}
