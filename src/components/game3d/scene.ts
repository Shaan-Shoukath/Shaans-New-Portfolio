/**
 * Everything drawn: a low-poly Kochi at golden hour, built from boxes, cones and
 * a few hand-made shapes. No model or texture files. Repeated things (palms,
 * houses, towers, lit windows, metro pillars) are instanced: one draw call each.
 */
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, ConeGeometry,
  CylinderGeometry, DirectionalLight, DoubleSide, DynamicDrawUsage, Fog, Group, HemisphereLight, InstancedMesh,
  LineBasicMaterial, LineSegments, Material, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  MeshPhongMaterial, Object3D, PlaneGeometry, Quaternion, RingGeometry, Scene, SphereGeometry, TorusGeometry,
  Vector3,
} from "three";
import {
  ARCH, DECK_Y, FERRY_Z, GATE_R, HOUSES, LAND_Y, LIGHTHOUSE, METRO_X, NET_XS, NET_Z, PADS, PAD_R, PALMS,
  PILLAR_ZS, STATION_ROOF_Y, STATION_Z, TOWERS, ferryX, landSdf, mulberry32, sdMainland, terrainY, trainZ,
  type Gate,
} from "./world";

const ORANGE = 0xf47a3c; // the bench's safety orange
const PAPER = 0xe8e1d2; // the bench's lamplit paper

const lambert = (color: number, extra: object = {}) => new MeshLambertMaterial({ color, flatShading: true, ...extra });
const basic = (color: number, extra: object = {}) => new MeshBasicMaterial({ color, ...extra });

const UP = new Vector3(0, 1, 0);
const tmpA = new Vector3();
const tmpB = new Vector3();

/** A thin pole between two points. */
function beam(a: [number, number, number], b: [number, number, number], r: number, mat: Material) {
  tmpA.set(...a);
  tmpB.set(...b);
  const len = tmpA.distanceTo(tmpB);
  const mesh = new Mesh(new CylinderGeometry(r, r, len, 5), mat);
  mesh.position.copy(tmpA).add(tmpB).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, tmpB.sub(tmpA).normalize());
  return mesh;
}

function box(w: number, h: number, d: number, mat: Material, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

/** Seven drooping fronds as one shape: each is a rising quad and a falling quad. */
function palmCrown() {
  const pos: number[] = [];
  const fronds = 7;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const sx = -dz * 0.55;
    const sz = dx * 0.55;
    const p0 = [0, 0, 0];
    const p1 = [dx * 2.1, 0.7, dz * 2.1];
    const p2 = [dx * 4.1, -0.9, dz * 4.1];
    const quad = (u: number[], v: number[], wu: number, wv: number) => {
      const a0 = [u[0] - sx * wu, u[1], u[2] - sz * wu];
      const a1 = [u[0] + sx * wu, u[1], u[2] + sz * wu];
      const b0 = [v[0] - sx * wv, v[1], v[2] - sz * wv];
      const b1 = [v[0] + sx * wv, v[1], v[2] + sz * wv];
      pos.push(...a0, ...a1, ...b1, ...a0, ...b1, ...b0);
    };
    quad(p0, p1, 0.25, 1);
    quad(p1, p2, 1, 0.12);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

/** When a fishing net is down: 0 = raised, 1 = dipped. Slow down, hold, slow up, rest. */
export function netDip(t: number, i: number) {
  const p = (((t + i * 3.7) % 16) + 16) % 16;
  const ease = (v: number) => v * v * (3 - 2 * v);
  if (p < 3) return ease(p / 3);
  if (p < 6) return 1;
  if (p < 9) return 1 - ease((p - 6) / 3);
  return 0;
}

export type DroneView = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; power: number };

export function buildScene(opts: { touch: boolean }) {
  const scene = new Scene();
  const rng = mulberry32(90417);
  const dummy = new Object3D();
  const color = new Color();
  const tick: ((t: number, dt: number) => void)[] = [];

  // ─── Sky, sun, light ───
  const skyGeo = new SphereGeometry(1500, 24, 12);
  skyGeo.setAttribute("color", new BufferAttribute(new Float32Array(skyGeo.attributes.position.count * 3), 3));
  const sky = new Mesh(skyGeo, basic(0xffffff, { vertexColors: true, side: BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -2;
  scene.add(sky);
  const sun = new Mesh(new CircleGeometry(70, 24), basic(0xffe2ae, { fog: false, depthWrite: false }));
  const glow = new Mesh(
    new CircleGeometry(210, 24),
    basic(0xffb673, { fog: false, depthWrite: false, transparent: true, opacity: 0.28 }),
  );
  sun.renderOrder = glow.renderOrder = -1;
  scene.add(glow, sun);
  const hemi = new HemisphereLight(0xffd9b0, 0x3d5a55, 1.5);
  const sunLight = new DirectionalLight(0xffb070, 2.6);
  sunLight.position.set(-1, 0.42, 0.35);
  scene.add(hemi, sunLight);
  scene.fog = new Fog(0xeaa884, 220, 1250);
  const fog = scene.fog as Fog;

  // ─── Ground: one grid, pushed up where the land is, coloured per vertex ───
  const groundGeo = new PlaneGeometry(840, 840, 140, 140);
  groundGeo.rotateX(-Math.PI / 2);
  {
    const p = groundGeo.attributes.position;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const d = -landSdf(x, z);
      p.setY(i, terrainY(x, z));
      const n = 0.9 + rng() * 0.2;
      if (d < -2) color.set(0x4d6a58);
      else if (d < 11) color.set(0xdcc28c);
      else if (sdMainland(x, z) < 0) color.set(x < 164 ? 0xc4b79d : 0x8f8a7e);
      else color.set(rng() < 0.5 ? 0x5a8a48 : 0x4c7b44);
      c[i * 3] = color.r * n; c[i * 3 + 1] = color.g * n; c[i * 3 + 2] = color.b * n;
    }
    groundGeo.setAttribute("color", new BufferAttribute(c, 3));
  }
  scene.add(new Mesh(groundGeo, lambert(0xffffff, { vertexColors: true })));

  // ─── Water: flat-shaded facets rolled by three sines in the vertex shader ───
  const waterTime = { value: 0 };
  const waterMat = new MeshPhongMaterial({
    color: 0x2c7480, specular: 0xffc890, shininess: 60, flatShading: true, transparent: true, opacity: 0.93,
  });
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        transformed.z += sin(position.x * 0.05 + uTime * 1.1) * 0.16 + sin(position.y * 0.07 + uTime * 0.8) * 0.14
          + sin((position.x + position.y) * 0.13 + uTime * 1.7) * 0.07;`,
      );
  };
  const water = new Mesh(new PlaneGeometry(2600, 2600, opts.touch ? 96 : 150, opts.touch ? 96 : 150), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.3;
  scene.add(water);
  tick.push((t) => { waterTime.value = t; });

  // ─── Marine Drive: towers, lit windows, the walkway's arch ───
  const TOWER_TINTS = [0xd8cdb8, 0xb9c3c4, 0xe6dccb, 0x9fb3ad, 0xcbb9a3, 0xa9a59c];
  const towers = new InstancedMesh(new BoxGeometry(1, 1, 1), lambert(0xffffff), TOWERS.length);
  const windowSpots: number[][] = [];
  TOWERS.forEach((t, i) => {
    dummy.position.set(t.x, LAND_Y + t.h / 2, t.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(t.hw * 2, t.h, t.hd * 2);
    dummy.updateMatrix();
    towers.setMatrixAt(i, dummy.matrix);
    towers.setColorAt(i, color.set(TOWER_TINTS[Math.floor(t.tint * TOWER_TINTS.length)]));
    // Windows on all four faces: [x, y, z, turn].
    const floors = Math.floor((t.h - 3) / 3.6);
    for (let face = 0; face < 4; face++) {
      const alongX = face % 2 === 0;
      const sign = face < 2 ? 1 : -1;
      const half = alongX ? t.hw : t.hd;
      const cols = Math.floor((half * 2 - 2) / 3.1);
      for (let f = 0; f < floors; f++) {
        for (let cidx = 0; cidx < cols; cidx++) {
          if (rng() > 0.4) continue;
          const u = (cidx - (cols - 1) / 2) * 3.1;
          const y = LAND_Y + 3.4 + f * 3.6;
          if (alongX) windowSpots.push([t.x + u, y, t.z + sign * (t.hd + 0.06), sign > 0 ? 0 : Math.PI]);
          else windowSpots.push([t.x + sign * (t.hw + 0.06), y, t.z + u, (sign * Math.PI) / 2]);
        }
      }
    }
  });
  scene.add(towers);
  const WINDOW_TINTS = [0xffd27a, 0xffe6b0, 0xffc061, 0xcfe8ff];
  const windows = new InstancedMesh(new PlaneGeometry(1.6, 1.8), basic(0xffffff), windowSpots.length);
  windowSpots.forEach(([x, y, z, turn], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, turn, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    windows.setMatrixAt(i, dummy.matrix);
    windows.setColorAt(i, color.set(WINDOW_TINTS[Math.floor(rng() * WINDOW_TINTS.length)]));
  });
  scene.add(windows);
  const arch = new Mesh(new TorusGeometry(ARCH.r, 0.8, 6, 24, Math.PI), lambert(0xf1ece0));
  arch.position.set(ARCH.x, LAND_Y - 0.4, ARCH.z);
  arch.rotation.y = Math.PI / 2;
  scene.add(arch);

  // ─── Kerala houses: a box and a steep tiled hip roof ───
  const WALLS = [0xf2e8d2, 0xe9d7a8, 0xbfd6d2, 0xf0c9a0, 0xfaf6ec];
  const walls = new InstancedMesh(new BoxGeometry(1, 1, 1), lambert(0xffffff), HOUSES.length);
  const roofGeo = new ConeGeometry(Math.SQRT2, 1, 4);
  roofGeo.rotateY(Math.PI / 4);
  const roofs = new InstancedMesh(roofGeo, lambert(0xffffff), HOUSES.length);
  HOUSES.forEach((h, i) => {
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(h.x, LAND_Y + h.wall / 2, h.z);
    dummy.scale.set(h.hw * 2, h.wall, h.hd * 2);
    dummy.updateMatrix();
    walls.setMatrixAt(i, dummy.matrix);
    walls.setColorAt(i, color.set(WALLS[Math.floor(h.tint * WALLS.length)]));
    dummy.position.set(h.x, LAND_Y + h.wall + h.roof / 2, h.z);
    dummy.scale.set(h.hw + 1, h.roof, h.hd + 1);
    dummy.updateMatrix();
    roofs.setMatrixAt(i, dummy.matrix);
    roofs.setColorAt(i, color.set(0xb5532f).multiplyScalar(0.85 + h.tint * 0.3));
  });
  scene.add(walls, roofs);

  // ─── Coconut palms ───
  const trunkGeo = new CylinderGeometry(0.16, 0.3, 1, 5);
  trunkGeo.translate(0, 0.5, 0);
  const trunks = new InstancedMesh(trunkGeo, lambert(0x7a6248), PALMS.length);
  const crowns = new InstancedMesh(palmCrown(), lambert(0xffffff, { side: DoubleSide }), PALMS.length);
  const top = new Matrix4();
  PALMS.forEach((p, i) => {
    dummy.position.set(p.x, p.y - 0.2, p.z);
    dummy.rotation.set(p.lean * Math.cos(p.turn), p.turn, p.lean * Math.sin(p.turn));
    dummy.scale.set(1, p.h, 1);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    // The crown sits on the trunk's (leaning) tip.
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, top.makeTranslation(0, p.h, 0).premultiply(dummy.matrix));
    crowns.setColorAt(i, color.set(0x3f8a3c).multiplyScalar(0.8 + rng() * 0.45));
  });
  scene.add(trunks, crowns);

  // ─── Chinese fishing nets: a cantilever frame that dips its net and lifts it again ───
  const wood = lambert(0x5d4229);
  const netMat = basic(0xf6f1e1, { wireframe: true, transparent: true, opacity: 0.55 });
  const stone = lambert(0x8b8b86);
  NET_XS.forEach((x, i) => {
    const net = new Group();
    net.position.set(x, 0, NET_Z);
    net.add(box(5, 0.3, 10, wood, 0, 2.3, -3));
    [[-2.2, 1.5], [2.2, 1.5], [-2.2, -7.5], [2.2, -7.5]].forEach(([px, pz]) => net.add(box(0.3, 3.4, 0.3, wood, px, 0.6, pz)));
    const pivot = new Group();
    pivot.position.set(0, 2.6, -7.5);
    const apex: [number, number, number] = [0, 6.5, -6.5];
    pivot.add(beam([0, 0, 0], apex, 0.13, wood));
    ([[-5, 0.4, -1.5], [5, 0.4, -1.5], [-5, 0.4, -11.5], [5, 0.4, -11.5]] as [number, number, number][]).forEach((c) =>
      pivot.add(beam(apex, c, 0.09, wood)),
    );
    const meshGeo = new PlaneGeometry(10, 10, 6, 6);
    meshGeo.rotateX(-Math.PI / 2);
    const mp = meshGeo.attributes.position;
    for (let v = 0; v < mp.count; v++) {
      const r = Math.min(1, Math.hypot(mp.getX(v), mp.getZ(v)) / 5);
      mp.setY(v, -(1 - r * r) * 1.6);
    }
    const sag = new Mesh(meshGeo, netMat);
    sag.position.set(0, 0.4, -6.5);
    pivot.add(sag);
    // The counterweight arm with its stones, swinging up as the net goes down.
    pivot.add(beam([0, 0, 0], [0, 5.5, 8.5], 0.12, wood), beam(apex, [0, 5.5, 8.5], 0.05, wood));
    for (let s = 0; s < 4; s++) pivot.add(box(0.5, 0.5, 0.5, stone, 0, 2.2 + s * 0.6, 4 + s * 1.2));
    net.add(pivot);
    scene.add(net);
    tick.push((t) => { pivot.rotation.x = 0.42 - netDip(t, i) * 0.82; });
  });

  // ─── Metro: viaduct, station, train ───
  const concrete = lambert(0xbdb8aa);
  const teal = lambert(0x19b3b1);
  scene.add(box(9, 1.5, 690, concrete, METRO_X, DECK_Y - 0.75, 0));
  scene.add(box(0.4, 1.1, 690, teal, METRO_X - 4.5, DECK_Y + 0.4, 0), box(0.4, 1.1, 690, teal, METRO_X + 4.5, DECK_Y + 0.4, 0));
  const pillars = new InstancedMesh(new BoxGeometry(2.6, DECK_Y - 1.5, 2.6), concrete, PILLAR_ZS.length);
  PILLAR_ZS.forEach((z, i) => {
    dummy.position.set(METRO_X, (DECK_Y - 1.5) / 2, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pillars.setMatrixAt(i, dummy.matrix);
  });
  scene.add(pillars);
  scene.add(
    box(16, 1, 52, lambert(0xe9e4d6), METRO_X, STATION_ROOF_Y - 0.5, STATION_Z),
    box(1, STATION_ROOF_Y - 1 - DECK_Y, 52, teal, METRO_X - 7.5, (STATION_ROOF_Y - 1 + DECK_Y) / 2, STATION_Z),
    box(1, STATION_ROOF_Y - 1 - DECK_Y, 52, teal, METRO_X + 7.5, (STATION_ROOF_Y - 1 + DECK_Y) / 2, STATION_Z),
  );
  const train = new Group();
  const carMat = lambert(0xf4f4ef);
  const glass = lambert(0x1c2b33);
  for (let c = -1; c <= 1; c++) {
    train.add(box(3, 3.4, 19.4, carMat, 0, 2.1, c * 20.2), box(3.08, 1.1, 17.5, glass, 0, 2.7, c * 20.2));
    train.add(box(3.1, 0.5, 19.4, teal, 0, 1, c * 20.2));
  }
  train.add(box(2, 0.4, 0.2, basic(0xfff3c4), 0, 1.4, -30.05), box(2, 0.4, 0.2, basic(0xfff3c4), 0, 1.4, 30.05));
  train.position.set(METRO_X, DECK_Y, 0);
  scene.add(train);
  tick.push((t) => { train.position.z = trainZ(t); });

  // ─── Ferry and its two jetties ───
  const ferry = new Group();
  ferry.add(
    box(17, 1.8, 6.2, lambert(0xf6f3ea), 0, 0.7, 0),
    box(17.1, 0.5, 6.3, lambert(0x1f5fa8), 0, 0.5, 0),
    box(11, 1.9, 5, lambert(0xe7e1d1), -0.5, 2.5, 0),
    box(11.2, 0.8, 5.1, glass, -0.5, 2.7, 0),
    box(12, 0.25, 5.6, lambert(0xf2b632), -0.5, 3.6, 0),
  );
  ferry.position.z = FERRY_Z;
  scene.add(ferry);
  tick.push((t) => {
    ferry.position.x = ferryX(t);
    ferry.position.y = Math.sin(t * 1.3) * 0.08;
    ferry.rotation.z = Math.sin(t * 0.9) * 0.012;
  });
  scene.add(box(14, 0.5, 5, wood, -116, 1.65, FERRY_Z), box(14, 0.5, 5, wood, 126, 1.65, FERRY_Z));

  // ─── Lighthouse, with a turning beam ───
  const light = new Group();
  light.position.set(LIGHTHOUSE.x, LAND_Y, LIGHTHOUSE.z);
  const H = LIGHTHOUSE.h;
  const body = new Mesh(new CylinderGeometry(1.9, 2.8, H - 4, 10), lambert(0xf6f3ea));
  body.position.y = (H - 4) / 2;
  light.add(body);
  [0.25, 0.6].forEach((at) => {
    const r = 2.8 - 0.9 * at + 0.04;
    const band = new Mesh(new CylinderGeometry(r - 0.11, r + 0.11, 4.4, 10), lambert(0xc23b22));
    band.position.y = (H - 4) * at;
    light.add(band);
  });
  const gallery = new Mesh(new CylinderGeometry(2.9, 2.9, 0.4, 10), lambert(0x2a2c29));
  gallery.position.y = H - 4;
  const lamp = new Mesh(new CylinderGeometry(1.4, 1.4, 2.6, 8), basic(0xfff0b8));
  lamp.position.y = H - 2.5;
  const cap = new Mesh(new ConeGeometry(1.9, 1.8, 8), lambert(0xc23b22));
  cap.position.y = H - 0.3;
  const beamGeo = new ConeGeometry(9, 90, 12, 1, true);
  beamGeo.translate(0, -45, 0);
  beamGeo.rotateZ(-Math.PI / 2);
  const sweep = new Mesh(
    beamGeo,
    basic(0xfff2c0, { transparent: true, opacity: 0.13, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
  );
  sweep.position.y = H - 2.5;
  light.add(gallery, lamp, cap, sweep);
  scene.add(light);
  tick.push((t) => { sweep.rotation.y = t * 0.5; });

  // ─── Landing pads, the target beam and the rings ───
  const padGeo = new CylinderGeometry(PAD_R, PAD_R, 0.16, 28);
  const ringGeo = new RingGeometry(PAD_R - 1.1, PAD_R - 0.5, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const padMat = lambert(0x232522);
  const mark = basic(PAPER);
  PADS.forEach((p) => {
    const g = new Group();
    g.position.set(p.x, p.y, p.z);
    g.add(new Mesh(padGeo, padMat));
    const ring = new Mesh(ringGeo, basic(p.fast ? 0x35d6c4 : ORANGE));
    ring.position.y = 0.1;
    g.add(ring);
    // A painted H; the fast charger gets a bolt instead.
    if (p.fast) g.add(box(0.5, 0.02, 2.2, mark, 0.35, 0.1, -0.7), box(1.6, 0.02, 0.5, mark, 0, 0.1, 0), box(0.5, 0.02, 2.2, mark, -0.35, 0.1, 0.7));
    else g.add(box(0.5, 0.02, 3, mark, -1, 0.1, 0), box(0.5, 0.02, 3, mark, 1, 0.1, 0), box(2, 0.02, 0.5, mark, 0, 0.1, 0));
    scene.add(g);
  });
  const beaconGeo = new CylinderGeometry(PAD_R - 0.6, PAD_R - 0.6, 70, 20, 1, true);
  beaconGeo.translate(0, 35, 0);
  const beacon = new Mesh(
    beaconGeo,
    basic(ORANGE, { transparent: true, opacity: 0.16, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
  );
  beacon.visible = false;
  scene.add(beacon);

  const gateGeo = new TorusGeometry(GATE_R, 0.42, 6, 30);
  const gateNext = basic(ORANGE);
  const gateLater = basic(PAPER, { transparent: true, opacity: 0.4 });
  const gateCharge = basic(0x35d6c4); // endless run: a ring that charges the battery
  const gateMeshes = [0, 1, 2].map(() => {
    const m = new Mesh(gateGeo, gateLater);
    m.visible = false;
    scene.add(m);
    return m;
  });

  // ─── The drone ───
  const drone = new Group();
  drone.rotation.order = "YXZ";
  const frame = new Group();
  frame.scale.setScalar(1.5);
  drone.add(frame);
  const dark = lambert(0x1c1e1b);
  frame.add(box(0.26, 0.11, 0.5, dark), box(0.2, 0.03, 0.34, basic(ORANGE), 0, 0.07, 0.02));
  frame.add(box(0.12, 0.09, 0.1, lambert(0x3a3d38), 0, -0.02, -0.29));
  const props: Group[] = [];
  const discMat = basic(0xdfe6dc, { transparent: true, opacity: 0.2, depthWrite: false, side: DoubleSide });
  const bladeMat = lambert(0x2f322e);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
    const ax = sx * 0.36;
    const az = sz * 0.36;
    const arm = box(0.07, 0.04, 0.56, dark, ax / 2, 0, az / 2);
    arm.rotation.y = Math.atan2(ax, az);
    const motor = new Mesh(new CylinderGeometry(0.05, 0.05, 0.08, 8), lambert(0x565a52));
    motor.position.set(ax, 0.04, az);
    const leg = box(0.03, 0.14, 0.03, dark, ax * 0.7, -0.1, az * 0.7);
    // Nose lights are white, tail lights orange: how you tell which way it faces.
    const led = box(0.05, 0.03, 0.05, basic(sz < 0 ? 0xffffff : ORANGE), ax, -0.02, az);
    const prop = new Group();
    prop.position.set(ax, 0.1, az);
    prop.add(box(0.44, 0.008, 0.045, bladeMat));
    const disc = new Mesh(new CircleGeometry(0.22, 14), discMat);
    disc.rotation.x = -Math.PI / 2;
    prop.add(disc);
    prop.userData.dir = i % 3 === 0 ? 1 : -1;
    props.push(prop);
    frame.add(arm, motor, leg, led, prop);
  });
  const parcel = box(0.3, 0.24, 0.3, lambert(0xc49a5a), 0, -0.2, 0);
  parcel.add(box(0.31, 0.05, 0.08, basic(PAPER)));
  parcel.visible = false;
  frame.add(parcel);
  scene.add(drone);
  const shadow = new Mesh(
    new CircleGeometry(0.9, 16),
    basic(0x000000, { transparent: true, opacity: 0.32, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  // ─── Rain (monsoon only): streaks in a box that follows the camera ───
  const RAIN = opts.touch ? 380 : 800;
  const rainPos = new Float32Array(RAIN * 6);
  const rainSeed = new Float32Array(RAIN * 3);
  for (let i = 0; i < RAIN * 3; i++) rainSeed[i] = rng();
  const rainGeo = new BufferGeometry();
  const rainAttr = new BufferAttribute(rainPos, 3);
  rainAttr.setUsage(DynamicDrawUsage);
  rainGeo.setAttribute("position", rainAttr);
  const rain = new LineSegments(rainGeo, new LineBasicMaterial({ color: 0xcfe0e6, transparent: true, opacity: 0.45 }));
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);

  let monsoon = false;
  function paintSky() {
    const p = skyGeo.attributes.position;
    const c = skyGeo.attributes.color as BufferAttribute;
    const low = new Color(monsoon ? 0x8b979b : 0xf7b98a);
    const mid = new Color(monsoon ? 0x5f6c73 : 0xc98a9c);
    const high = new Color(monsoon ? 0x39434b : 0x2f4470);
    for (let i = 0; i < p.count; i++) {
      const h = Math.max(0, p.getY(i) / 1500);
      if (h < 0.28) color.copy(low).lerp(mid, h / 0.28);
      else color.copy(mid).lerp(high, Math.min(1, (h - 0.28) / 0.5));
      c.setXYZ(i, color.r, color.g, color.b);
    }
    c.needsUpdate = true;
  }
  function setMonsoon(on: boolean) {
    monsoon = on;
    paintSky();
    fog.color.set(on ? 0x8b979b : 0xeaa884);
    fog.near = on ? 50 : 220;
    fog.far = on ? 560 : 1250;
    hemi.color.set(on ? 0xa9b8be : 0xffd9b0);
    hemi.intensity = on ? 1.7 : 1.5;
    sunLight.color.set(on ? 0xc9d6dc : 0xffb070);
    sunLight.intensity = on ? 0.7 : 2.6;
    waterMat.color.set(on ? 0x3f6068 : 0x2c7480);
    waterMat.specular.set(on ? 0x8fa0a6 : 0xffc890);
    sun.visible = glow.visible = !on;
    rain.visible = on;
  }
  setMonsoon(false);

  const q = new Quaternion();
  return {
    scene,
    setMonsoon,
    setParcel(on: boolean) {
      parcel.visible = on;
    },
    /** Show a delivery's rings; `done` marks the ones already flown through. */
    setGates(gates: Gate[], done: boolean[], charge?: boolean[]) {
      const next = done.indexOf(false);
      gateMeshes.forEach((m, i) => {
        const g = gates[i];
        m.visible = !!g && !done[i];
        if (!g) return;
        m.position.set(g.x, g.y, g.z);
        m.quaternion.copy(q.setFromUnitVectors(tmpA.set(0, 0, 1), tmpB.set(g.nx, 0, g.nz)));
        m.material = charge?.[i] ? gateCharge : i === next ? gateNext : gateLater;
      });
    },
    setBeacon(pad: number) {
      beacon.visible = pad >= 0;
      if (pad >= 0) beacon.position.set(PADS[pad].x, PADS[pad].y, PADS[pad].z);
    },
    /** Per frame: place the drone, spin the props, move everything that moves. */
    update(t: number, dt: number, d: DroneView, ground: number, cam: Vector3, calm: boolean, fpv: boolean) {
      for (let i = 0; i < tick.length; i++) tick[i](t, dt);
      drone.position.set(d.x, d.y, d.z);
      drone.rotation.set(-d.pitch, d.yaw, -d.roll);
      drone.visible = !fpv;
      for (const prop of props) {
        prop.rotation.y += prop.userData.dir * d.power * 95 * dt;
        prop.children[1].visible = d.power > 0.2;
      }
      const height = d.y - ground;
      shadow.visible = height < 45;
      shadow.position.set(d.x, ground + 0.22, d.z);
      shadow.scale.setScalar(1 + height * 0.05);
      (shadow.material as MeshBasicMaterial).opacity = 0.34 * Math.max(0, 1 - height / 45);
      sky.position.copy(cam);
      sun.position.set(cam.x - 1250, cam.y + 150, cam.z + 330);
      sun.lookAt(cam);
      glow.position.copy(sun.position);
      glow.quaternion.copy(sun.quaternion);
      const pulse = calm ? 1 : 1 + Math.sin(t * 5) * 0.035;
      gateMeshes.forEach((m) => m.scale.setScalar(m.material === gateNext ? pulse : 1));
      beacon.material.opacity = calm ? 0.16 : 0.13 + Math.sin(t * 3) * 0.04;
      if (monsoon) {
        // Each streak falls, slanted by the wind, and wraps inside a 90 m box around the camera.
        for (let i = 0; i < RAIN; i++) {
          const fall = (rainSeed[i * 3 + 1] * 60 + t * (34 + rainSeed[i * 3] * 12)) % 60;
          const x = cam.x + (rainSeed[i * 3] - 0.5) * 90 + fall * 0.12;
          const y = cam.y + 30 - fall;
          const z = cam.z + (rainSeed[i * 3 + 2] - 0.5) * 90;
          const o = i * 6;
          rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z;
          rainPos[o + 3] = x - 0.17; rainPos[o + 4] = y + 1.5; rainPos[o + 5] = z;
        }
        rainAttr.needsUpdate = true;
      }
    },
    dispose() {
      scene.traverse((o) => {
        const m = o as Mesh;
        m.geometry?.dispose();
        const mat = m.material as Material | Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
        if (o instanceof InstancedMesh) o.dispose();
      });
      gateNext.dispose();
      gateLater.dispose();
      gateCharge.dispose();
    },
  };
}
