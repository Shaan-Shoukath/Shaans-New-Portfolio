import type { CSSProperties } from "react";
import type { GuestbookEntry } from "@/lib/types";
import { Doodle } from "./Doodle";
import { markDate } from "./board";

/** One mark on the whiteboard: doodle (if any), name and note in marker. Server- and client-safe. */
export function MarkCard({ entry, index, pending = false }: { entry: GuestbookEntry; index: number; pending?: boolean }) {
  // A small, stable tilt per card so the board looks hand-stuck, not gridded.
  const tilt = [-1.6, 1.1, -0.6, 1.8, -1.2, 0.7][index % 6];
  const hasDoodle = entry.strokes.length > 0;
  return (
    <li
      className={`gb-mark${pending ? " gb-mark--pending" : ""}${hasDoodle ? "" : " gb-mark--note"}`}
      style={{ "--tilt": `${tilt}deg` } as CSSProperties}
    >
      <figure>
        {hasDoodle && (
          <Doodle strokes={entry.strokes} width={entry.width} height={entry.height} label={`Doodle by ${entry.name}`} />
        )}
        <figcaption className="hand">
          {entry.note && <span className="gb-mark__note">{entry.note}</span>}
          <span className="gb-mark__name">{entry.name}</span>
          {pending ? (
            <span className="gb-mark__wait">waiting for Shaan&rsquo;s OK</span>
          ) : (
            <time className="gb-mark__time" dateTime={entry.created_at}>
              {markDate(entry.created_at)}
            </time>
          )}
        </figcaption>
      </figure>
    </li>
  );
}
