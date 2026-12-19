"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MiniShaan } from "@/components/mini-shaan/MiniShaan";
import { createGame, readBest, type Phase, type Result } from "./engine";
import { Leaderboard } from "./Leaderboard";
import { NameEntry } from "./NameEntry";
import { startRun, type Run } from "./leaderboard-client";

const CAUSE: Record<Result["cause"], string> = {
  crow: "A crow took it personally.",
  kite: "Tangled in a kid's kite.",
  water: "Parked it in the backwaters.",
};

/** The game screen: one canvas plus the start, pause and game-over cards. */
export default function DroneRun({ onClose }: { onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<ReturnType<typeof createGame> | null>(null);
  const [phase, setPhase] = useState<Phase>("ready");
  const [result, setResult] = useState<Result | null>(null);
  const [best] = useState(readBest);
  const [announce, setAnnounce] = useState("");
  // The signed run (null = leaderboard offline) and the name step after game over.
  const runRef = useRef<Run | null>(null);
  const [ask, setAsk] = useState<Run | null>(null);
  const [saved, setSaved] = useState<{ name: string; rank: number | null } | null>(null);
  const [boardVersion, setBoardVersion] = useState(0);
  const howId = useId();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = createGame(canvas, {
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      onPhase: (p) => {
        setPhase(p);
        if (p === "playing") canvas.focus({ preventScroll: true });
        if (p === "paused") setAnnounce("Paused.");
      },
      onOver: (r) => {
        setResult(r);
        setAsk(runRef.current && r.score > 0 ? runRef.current : null);
        runRef.current = null;
        setAnnounce(
          `Game over. ${CAUSE[r.cause]} Score ${r.score}, ${r.parcels} parcels. ${r.newBest ? "New best!" : `Best ${r.best}.`}`,
        );
      },
    });
    gameRef.current = game;
    return () => {
      game.destroy();
      gameRef.current = null;
    };
  }, []);

  const start = () => {
    setAnnounce("");
    setAsk(null);
    setSaved(null);
    runRef.current = null;
    void startRun("arcade").then((run) => (runRef.current = run));
    gameRef.current?.start();
  };

  return (
    <div className="drone-run" role="group" aria-label="Drone run over Kochi, a game" aria-describedby={howId}>
      <canvas
        ref={canvasRef}
        className="drone-run__canvas"
        tabIndex={-1}
        aria-label="Game screen: Mini Shaan flying a drone over Kochi"
      />

      {phase === "ready" && (
        <div className="drone-run__card">
          <MiniShaan state="wave" size={64} />
          <p className="drone-run__eyebrow">
            <span lang="ml" className="ml">എന്താ മോനേ</span> <span className="drone-run__gloss">(what&apos;s up, buddy?)</span>
          </p>
          <h2 className="drone-run__title">Drone run</h2>
          <p id={howId} className="drone-run__how">
            Hold <kbd>Space</kbd>, <kbd>↑</kbd> or press the screen to climb. Let go to sink. Dodge crows and
            kites, grab parcels. <kbd>Esc</kbd> quits.
          </p>
          {best > 0 && <p className="drone-run__best">Your best: {best}</p>}
          <button type="button" className="btn btn--primary" onClick={start} autoFocus>
            Start
          </button>
        </div>
      )}

      {phase === "paused" && (
        <div className="drone-run__card">
          <MiniShaan state="wait" size={64} />
          <h2 className="drone-run__title">Paused</h2>
          <button type="button" className="btn btn--primary" onClick={() => gameRef.current?.resume()} autoFocus>
            Resume
          </button>
        </div>
      )}

      {phase === "over" && result && (
        <div className="drone-run__card drone-run__card--over">
          <MiniShaan state={result.newBest ? "jump" : "facepalm"} size={72} />
          <p className="drone-run__eyebrow">
            {result.newBest ? (
              <>
                <span lang="ml" className="ml">അടിപൊളി</span> <span className="drone-run__gloss">(awesome)</span>
              </>
            ) : (
              <>
                <span lang="ml" className="ml">പണി കിട്ടി</span> <span className="drone-run__gloss">(got wrecked)</span>
              </>
            )}
          </p>
          <h2 className="drone-run__title">{result.newBest ? "New best" : "Game over"}</h2>
          <p className="drone-run__cause">{CAUSE[result.cause]}</p>
          <p className="drone-run__stats">
            <span className="dymo">Score {result.score}</span>
            <span className="dymo">Parcels {result.parcels}</span>
            <span className="dymo dymo--orange">Best {result.best}</span>
          </p>
          {ask ? (
            <NameEntry
              run={ask}
              result={{ score: result.score, parcels: result.parcels, durationMs: result.durationMs, cause: result.cause }}
              onDone={(done) => {
                setAsk(null);
                setSaved(done);
                if (done) setBoardVersion((v) => v + 1);
              }}
            />
          ) : (
            <>
              {saved && (
                <p className="drone-run__best">
                  On the board as {saved.name}
                  {saved.rank ? `, number ${saved.rank} today` : ""}.
                </p>
              )}
              <div className="drone-run__actions">
                <button type="button" className="btn btn--primary" onClick={start} autoFocus>
                  Restart
                </button>
                <button type="button" className="btn btn--ghost" onClick={onClose}>
                  Close
                </button>
              </div>
            </>
          )}
          <Leaderboard mode="arcade" version={boardVersion} />
        </div>
      )}

      <p className="drone-run__live" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
