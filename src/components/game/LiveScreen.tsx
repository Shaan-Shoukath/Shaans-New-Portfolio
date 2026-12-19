"use client";

import { useEffect, useRef, useState } from "react";
import { setHandoff } from "@/components/game3d/handoff";
import { canRun3DOnce } from "@/components/game3d/support";
import type { Attract } from "@/components/game3d/attract";

/** Runs `fn` once the page has loaded and the main thread is idle. Returns a cancel. */
function whenIdle(fn: () => void) {
  let id = 0;
  let timer = 0;
  const go = () => {
    if (typeof window.requestIdleCallback === "function") id = window.requestIdleCallback(fn, { timeout: 3000 });
    else timer = setTimeout(fn, 1200) as unknown as number;
  };
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
  return () => {
    window.removeEventListener("load", go);
    if (id) window.cancelIdleCallback(id);
    clearTimeout(timer);
  };
}

/**
 * The handheld's live screen: once the page is idle, on devices that can run the 3D
 * game, the drone flies itself over Kochi here and crossfades over the static SVG.
 * three.js loads only then. Reduced motion and Save-Data keep the static screen.
 * On Play it hands its camera to the game and frees its WebGL context; on close it comes back.
 */
export function LiveScreen() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let attract: Attract | null = null;
    let gameOpen = false;
    let gone = false;
    let cancelIdle = () => {};

    const boot = () => {
      cancelIdle();
      cancelIdle = whenIdle(() => {
        if (gone || gameOpen || attract || !canRun3DOnce()) return;
        void import("@/components/game3d/attract").then(({ createAttract }) => {
          if (gone || gameOpen || attract) return;
          try {
            attract = createAttract(host, { onFirstFrame: () => setLive(true) });
          } catch {
            /* no WebGL after all: the static screen stays */
          }
        });
      });
    };
    const stop = () => {
      cancelIdle();
      setHandoff(attract ? attract.pose() : null);
      attract?.destroy();
      attract = null;
      setLive(false);
    };
    const onOpen = () => {
      gameOpen = true;
      stop();
    };
    const onClose = () => {
      gameOpen = false;
      boot();
    };
    window.addEventListener("game:open", onOpen);
    window.addEventListener("game:close", onClose);
    boot();
    return () => {
      gone = true;
      window.removeEventListener("game:open", onOpen);
      window.removeEventListener("game:close", onClose);
      cancelIdle();
      attract?.destroy();
      attract = null;
    };
  }, []);

  return (
    <div ref={hostRef} className="handheld__live" data-live={live ? "" : undefined} aria-hidden="true">
      <span className="handheld__live-tag">Live · Kochi</span>
    </div>
  );
}
