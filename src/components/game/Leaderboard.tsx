"use client";

import { useEffect, useState } from "react";
import "@/app/(main)/bench/scores.css";
import { fetchBoard, myRefs, type BoardRow, type Boards, type GameMode } from "./leaderboard-client";

const BOARDS: { id: GameMode; label: string }[] = [
  { id: "endless", label: "Endless" },
  { id: "mission", label: "Mission" },
  { id: "arcade", label: "Arcade" },
];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-12-18" -> "18 Dec" (no Date: nothing to shift across time zones). */
function shortDay(day: string) {
  const [, m, d] = day.split("-").map(Number);
  return m && d && MONTHS[m - 1] ? `${d} ${MONTHS[m - 1]}` : "";
}

function Rows({ rows, mine, withDay }: { rows: BoardRow[]; mine: string[]; withDay: boolean }) {
  if (rows.length === 0) return <p className="lb__empty">No scores yet. Be the first.</p>;
  return (
    <ol className="lb__rows">
      {rows.map((row, i) => {
        const you = mine.includes(row.ref);
        return (
          <li key={`${row.ref}-${i}`} className={`lb__row${you ? " lb__row--you" : ""}`}>
            <span className="lb__rank">{String(i + 1).padStart(2, "0")}</span>
            <span className="lb__name">{row.name}</span>
            {you && <span className="lb__you">you</span>}
            <span className="lb__lead" aria-hidden="true" />
            <span className="lb__score">{row.score}</span>
            {withDay && <span className="lb__day">{shortDay(row.day)}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The boards, inside the game: Endless / Mission / Arcade and All time / Today (IST).
 * Top 10, "you" marked by the run refs this browser submitted. Offline (no env, or
 * Supabase down) says so; the game keeps local bests either way.
 * `version` changes after a submit, to refetch fresh.
 */
export function Leaderboard({ mode, version = 0 }: { mode: GameMode; version?: number }) {
  const [board, setBoard] = useState<GameMode>(mode);
  const [period, setPeriod] = useState<"allTime" | "today">("allTime");
  const [data, setData] = useState<{ key: string; boards: Boards | null } | null>(null);
  const [mine, setMine] = useState<string[]>([]);
  const key = `${board}:${version}`;

  useEffect(() => setBoard(mode), [mode]);

  useEffect(() => {
    let live = true;
    setMine(myRefs());
    void fetchBoard(board, version > 0).then((boards) => live && setData({ key, boards }));
    return () => {
      live = false;
    };
  }, [board, version, key]);

  const loading = data?.key !== key;
  const boards = loading ? null : data?.boards;

  return (
    <section className="lb" aria-label="Leaderboard">
      <div className="lb__tabs">
        <div className="lb__group" role="group" aria-label="Which game">
          {BOARDS.map((b) => (
            <button key={b.id} type="button" className="lb__tab" aria-pressed={board === b.id} onClick={() => setBoard(b.id)}>
              {b.label}
            </button>
          ))}
        </div>
        <div className="lb__group" role="group" aria-label="Which period">
          <button type="button" className="lb__tab" aria-pressed={period === "allTime"} onClick={() => setPeriod("allTime")}>
            All time
          </button>
          <button type="button" className="lb__tab" aria-pressed={period === "today"} onClick={() => setPeriod("today")}>
            Today
          </button>
        </div>
      </div>
      {loading ? (
        <p className="lb__empty">Loading the board…</p>
      ) : !boards ? (
        <p className="lb__empty lb__empty--off">Leaderboard offline. Your best stays on this device.</p>
      ) : (
        <Rows rows={period === "today" ? boards.today : boards.allTime} mine={mine} withDay={period === "allTime"} />
      )}
    </section>
  );
}
