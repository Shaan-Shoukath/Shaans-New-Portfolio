/**
 * The transmitter. Mode 2, like most real ones: left stick = throttle (up/down)
 * and yaw (left/right), right stick = pitch (up/down) and roll (left/right).
 * Three sources feed the same four channels: keys, a gamepad, two touch sticks.
 */
import type { Controls } from "./physics";

const KEYS: Record<string, [keyof Controls, number]> = {
  KeyW: ["throttle", 1], KeyS: ["throttle", -1],
  KeyA: ["yaw", -1], KeyD: ["yaw", 1],
  ArrowUp: ["pitch", 1], ArrowDown: ["pitch", -1],
  ArrowLeft: ["roll", -1], ArrowRight: ["roll", 1],
  KeyI: ["pitch", 1], KeyK: ["pitch", -1],
  KeyJ: ["roll", -1], KeyL: ["roll", 1],
};
const dead = (v: number) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88);
const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.getAttribute("role") === "spinbutton");

export type Input = ReturnType<typeof createInput>;

export function createInput(onKey: (code: string) => void) {
  const down = new Set<string>();
  const keys: Controls = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };
  const touch: Controls = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };
  const out: Controls = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };
  let padButtons = 0;

  const onDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // The slide-to-arm slider keeps its own arrow keys, but Space + Shift still arms from it.
    const slider = e.target instanceof HTMLInputElement && e.target.type === "range";
    if (typing(e.target) && !slider) return;
    if (!slider && (e.code in KEYS || e.code === "Space")) e.preventDefault(); // no page scroll while flying
    if (e.repeat) return;
    down.add(e.code);
    onKey(e.code);
  };
  const onUp = (e: KeyboardEvent) => down.delete(e.code);
  const clear = () => down.clear();
  window.addEventListener("keydown", onDown);
  window.addEventListener("keyup", onUp);
  window.addEventListener("blur", clear);

  return {
    /** Sticks now. Keys ramp instead of snapping, so a tap is a small correction. */
    read(dt: number): Controls {
      const want: Controls = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };
      for (const code of down) {
        const map = KEYS[code];
        if (map) want[map[0]] += map[1];
      }
      const k = Math.min(1, dt * 7);
      (Object.keys(keys) as (keyof Controls)[]).forEach((ch) => {
        keys[ch] += (Math.max(-1, Math.min(1, want[ch])) - keys[ch]) * k;
        if (Math.abs(keys[ch]) < 0.005) keys[ch] = 0;
        out[ch] = keys[ch] + touch[ch];
      });

      const pad = navigator.getGamepads?.().find((g) => g && g.connected && g.axes.length >= 4);
      if (pad) {
        out.yaw += dead(pad.axes[0]);
        out.throttle -= dead(pad.axes[1]);
        out.roll += dead(pad.axes[2]);
        out.pitch -= dead(pad.axes[3]);
        // Edge-detect a few buttons: A/Cross = camera, Start = pause, Y/Triangle = home.
        const now = (pad.buttons[0]?.pressed ? 1 : 0) | (pad.buttons[9]?.pressed ? 2 : 0) | (pad.buttons[3]?.pressed ? 4 : 0);
        const fresh = now & ~padButtons;
        padButtons = now;
        if (fresh & 1) onKey("KeyC");
        if (fresh & 2) onKey("KeyP");
        if (fresh & 4) onKey("KeyH");
      }
      (Object.keys(out) as (keyof Controls)[]).forEach((ch) => {
        out[ch] = Math.max(-1, Math.min(1, out[ch]));
      });
      return out;
    },
    /** Arming gesture: Space + Shift on keys, both shoulder buttons on a gamepad. */
    armHeld(): boolean {
      if (down.has("Space") && (down.has("ShiftLeft") || down.has("ShiftRight"))) return true;
      const pad = navigator.getGamepads?.().find((g) => g && g.connected);
      return !!pad && !!pad.buttons[4]?.pressed && !!pad.buttons[5]?.pressed;
    },
    /** A touch stick moved: side "l" sets yaw/throttle, side "r" sets roll/pitch. */
    setStick(side: "l" | "r", x: number, y: number) {
      if (side === "l") { touch.yaw = x; touch.throttle = y; }
      else { touch.roll = x; touch.pitch = y; }
    },
    resetSticks() {
      touch.throttle = touch.yaw = touch.pitch = touch.roll = 0;
    },
    dispose() {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", clear);
    },
  };
}
