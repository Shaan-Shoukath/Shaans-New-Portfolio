/**
 * The hero's live screen: the drone flies itself on a slow loop over the same Kochi
 * as the game (past the fishing nets, the lighthouse and the Marine Drive towers),
 * seen from a chase camera. Cheap on purpose: DPR 1.25, 30 fps on touch (full rate on desktop), and it stops
 * drawing when the screen is off-screen or the tab is hidden.
 */
import { CatmullRomCurve3, PerspectiveCamera, Vector3, WebGLRenderer } from "three";
import type { CameraPose } from "./handoff";
import { buildScene, type DroneView } from "./scene";
import { terrainY } from "./world";

// A closed loop (metres, see world.ts): Fort Kochi, along the nets' shore, round the
// lighthouse, over the channel, down Marine Drive west of the towers, past the island.
const ROUTE: [number, number, number][] = [
  [-150, 22, 40],
  [-205, 20, -100],
  [-120, 30, -200],
  [-10, 46, -262],
  [90, 40, -150],
  [162, 44, -50],
  [158, 32, 70],
  [60, 26, 150],
  [-40, 22, 120],
];
const LOOP_SECONDS = 95;
// 60 fps on desktop, also on 120 Hz screens (30 looked choppy); 30 fps on touch, for battery.
const FRAME_MS =
  typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches ? 1000 / 30 : 1000 / 60;
// Scrolling gets the GPU to itself: the flyby holds its frame until the page has settled.
const SCROLL_REST_MS = 140;

export function createAttract(host: HTMLElement, opts: { onFirstFrame(): void }) {
  const canvas = document.createElement("canvas");
  canvas.className = "handheld__live-canvas";
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  canvas.setAttribute("aria-hidden", "true");
  host.append(canvas);
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
  } catch (err) {
    canvas.remove();
    throw err;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  const camera = new PerspectiveCamera(58, 16 / 10, 0.3, 3200);
  const world = buildScene({ touch: true }); // the lighter water and rain grids
  world.setParcel(false);
  world.setGates([], []);
  world.setBeacon(-1);

  const curve = new CatmullRomCurve3(ROUTE.map(([x, y, z]) => new Vector3(x, y, z)), true, "centripetal");
  const p = new Vector3();
  const tan = new Vector3();
  const goal = new Vector3();
  const look = new Vector3();
  const drone: DroneView = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0.12, roll: 0, power: 0.55 };

  const resize = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  let visible = true;
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
  });
  io.observe(host);
  let scrolledAt = -SCROLL_REST_MS;
  const onScroll = () => {
    scrolledAt = performance.now();
  };
  window.addEventListener("scroll", onScroll, { passive: true });

  let raf = 0;
  let last = 0;
  let drawn = 0;
  let t = 0;
  let first = true;
  let destroyed = false;

  function place(dt: number) {
    t += dt;
    const u = (t / LOOP_SECONDS) % 1;
    curve.getPointAt(u, p);
    curve.getTangentAt(u, tan);
    const yaw = Math.atan2(-tan.x, -tan.z);
    let turn = yaw - drone.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    drone.roll += (Math.max(-0.5, Math.min(0.5, turn / Math.max(dt, 1e-3) * 0.35)) - drone.roll) * Math.min(1, dt * 2);
    drone.yaw = yaw;
    drone.x = p.x;
    drone.y = p.y;
    drone.z = p.z;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    goal.set(p.x + sin * 6.5, p.y + 2.6, p.z + cos * 6.5);
    goal.y = Math.max(goal.y, Math.max(0, terrainY(goal.x, goal.z)) + 1);
    if (first) camera.position.copy(goal);
    else camera.position.lerp(goal, 1 - Math.exp(-dt * 3));
    camera.lookAt(look.set(p.x - sin * 4, p.y + 0.4, p.z - cos * 4));
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (document.hidden || !visible || now - scrolledAt < SCROLL_REST_MS) {
      last = 0;
      return;
    }
    if (now - drawn < FRAME_MS - 2) return;
    drawn = now;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 30;
    last = now;
    place(dt);
    world.update(t, dt, drone, Math.max(0, terrainY(drone.x, drone.z)), camera.position, false, false);
    renderer.render(world.scene, camera);
    if (first) {
      first = false;
      opts.onFirstFrame();
    }
  }
  // Start somewhere scenic, near the nets, instead of always at the first point.
  t = LOOP_SECONDS * 0.08;
  // Shaders compile off the main thread first, so the first frame doesn't freeze the page.
  place(1 / 30);
  void renderer.compileAsync(world.scene, camera).then(() => {
    if (!destroyed) raf = requestAnimationFrame(frame);
  });

  return {
    /** Where the camera is now, for the game's swoop. */
    pose(): CameraPose {
      const q = camera.quaternion;
      return { px: camera.position.x, py: camera.position.y, pz: camera.position.z, qx: q.x, qy: q.y, qz: q.z, qw: q.w, fov: camera.fov };
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      world.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

export type Attract = ReturnType<typeof createAttract>;
