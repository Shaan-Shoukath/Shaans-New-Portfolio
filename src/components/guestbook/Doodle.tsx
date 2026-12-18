import type { GuestbookStroke } from "@/lib/types";
import { strokePath } from "./board";

/** A saved doodle as inline SVG. No hooks, so it renders on the server, the client and in the admin. */
export function Doodle({
  strokes,
  width,
  height,
  label,
  className = "",
}: {
  strokes: GuestbookStroke[];
  width: number;
  height: number;
  /** Accessible name, e.g. "Doodle by Asha". Omit when the caption already says it. */
  label?: string;
  className?: string;
}) {
  return (
    <svg
      className={`gb-doodle ${className}`}
      viewBox={`0 0 ${width} ${height}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {strokes.map((s, i) => (
        <path
          key={i}
          d={strokePath(s.p)}
          fill="none"
          stroke={s.c}
          strokeWidth={s.w}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
