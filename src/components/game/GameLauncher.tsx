"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";

// The game (canvas engine + cards) is its own chunk: nothing of it ships with the page.
// Hovering or focusing Play warms the same import, so the click usually opens instantly.
const loadGame = () => import("./DroneRun");
const DroneRun = dynamic(loadGame, {
  ssr: false,
  loading: () => <p className="game-dialog__loading">Fuelling the drone…</p>,
});

/**
 * The handheld's PLAY button and the game's modal <dialog>. A native modal dialog
 * gives the focus trap, Escape and an inert page; on phones it fills the screen.
 * While it is open the page announces "game:open" (the lead stops Lenis on it).
 */
export function GameLauncher() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  const prefetch = useCallback(() => {
    void loadGame();
  }, []);

  const show = () => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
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
        aria-label="Play Drone run over Kochi, a small game"
      >
        Play
      </button>

      <dialog ref={dialogRef} className="game-dialog" aria-label="Drone run over Kochi">
        <div className="game-dialog__device">
          <div className="game-dialog__bar">
            <span className="dymo">Drone run · Kochi</span>
            <button type="button" className="game-dialog__close" onClick={close} aria-label="Close game">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div className="game-dialog__screen">{open && <DroneRun onClose={close} />}</div>
        </div>
      </dialog>
    </>
  );
}
