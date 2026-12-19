"use client";

import { useMemo, useSyncExternalStore } from "react";
import { MarkCard } from "./MarkCard";
import { parseMine, readMineRaw, subscribeMine } from "./mine";

/** The visitor's own not-yet-approved marks, from localStorage. Renders nothing on the server. */
export function PendingMarks({ approvedIds }: { approvedIds: string[] }) {
  const raw = useSyncExternalStore(subscribeMine, readMineRaw, () => "[]");
  const mine = useMemo(() => parseMine(raw, approvedIds), [raw, approvedIds]);
  return mine.map((entry, i) => <MarkCard key={entry.id} entry={entry} index={i + 3} pending />);
}
