"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { canRun3DOnce } from "@/components/game3d/support";

// Each game is its own chunk: nothing of either ships with the page. The 3D one
// (three.js) is "Explore Kochi"; the 2D arcade is the fallback on weak devices.
// Hovering or focusing Play warms the right import, so the click usually opens instantly.
const loadArcade = () => import("./DroneRun");
const loadSim = () => import("@/components/game3d/DroneSim");
const loading = () => <p className="game-dialog__loading">Fuelling the drone…</p>;
const DroneRun = dynamic(loadArcade, { ssr: false, loading });
const DroneSim = dynamic(loadSim, { ssr: false, loading });

type Kind = "3d" | "2d";

/**
 * The handheld's PLAY button and the game's modal <dialog>. A native modal dialog
 * gives the focus trap, Escape and an inert page; on phones it fills the screen.
 * While it is open the page announces "game:open" (the lead stops Lenis on it).
 */
export function GameLauncher() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("2d");

  const prefetch = useCallback(() => {
    void (canRun3DOnce() ? loadSim() : loadArcade());
  }, []);

  const show = () => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    setKind(canRun3DOnce() ? "3d" : "2d");
    setOpen(true);
    dialog.showModal();
    document.documentElement.classList.add("game-open");
    window.dispatchEvent(new Event("game:open"));
  };

  const close = useCallback(() => dialogRef.current?.close(), []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => {
      setOpen(false);
      document.documentElement.classList.remove("game-open");
      window.dispatchEvent(new Event("game:close"));
    };
    dialog.addEventListener("close", onClose);
    return () => {
      dialog.removeEventListener("close", onClose);
      if (dialog.open) {
        document.documentElement.classList.remove("game-open");
        window.dispatchEvent(new Event("game:close"));
      }
    };
  }, []);

  return (
    <>
      <button
        type="button"
        className="handheld__play"
        onClick={show}
        onPointerEnter={prefetch}
        onFocus={prefetch}
        aria-haspopup="dialog"
        aria-label="Play: fly a drone over Kochi, a small game"
      >
        Play
      </button>

      <dialog ref={dialogRef} className="game-dialog" data-kind={kind} aria-label={kind === "3d" ? "Explore Kochi, a 3D drone game" : "Drone run over Kochi"}>
        <div className="game-dialog__device">
          <div className="game-dialog__bar">
            <span className="dymo">{kind === "3d" ? "Explore Kochi · 3D" : "Drone run · Kochi"}</span>
            <button type="button" className="game-dialog__close" onClick={close} aria-label="Close game">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div className="game-dialog__screen">
            {open && (kind === "3d" ? <DroneSim onExit={close} onArcade={() => setKind("2d")} /> : <DroneRun onClose={close} />)}
          </div>
        </div>
      </dialog>
    </>
  );
}
