"use client";

import { useId, useState } from "react";
import { lastName, nameProblem, normalizeName, NAME_MAX, submitScore, type Run } from "./leaderboard-client";

type Score = { score: number; parcels: number; durationMs: number; cause: string };

/**
 * "Name for the board" after a run that has a token. Pre-fills the last name used,
 * with a one-tap "As <name>". Skip is always there. Reports the outcome upward.
 */
export function NameEntry({ run, result, onDone }: { run: Run; result: Score; onDone(saved: { name: string; rank: number | null } | null): void }) {
  const [saved] = useState(lastName);
  const [name, setName] = useState(saved);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const id = useId();

  async function send(raw: string) {
    const clean = normalizeName(raw);
    const problem = nameProblem(clean);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    const res = await submitScore({ token: run.token, name: clean, ...result });
    setBusy(false);
    if (res.ok) onDone({ name: clean, rank: res.rank });
    else setError(res.error);
  }

  return (
    <form
      className="name-entry"
      onSubmit={(e) => {
        e.preventDefault();
        void send(name);
      }}
    >
      <label htmlFor={`${id}-name`} className="dymo">
        Name for the board
      </label>
      {saved && (
        <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void send(saved)} autoFocus>
          As {saved}
        </button>
      )}
      <div className="name-entry__row">
        <input
          id={`${id}-name`}
          className="name-entry__input"
          value={name}
          maxLength={NAME_MAX}
          autoComplete="nickname"
          spellCheck={false}
          placeholder="your name"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          onChange={(e) => {
            setName(e.target.value);
            setError("");
          }}
          autoFocus={!saved}
        />
        <button type="submit" className={saved ? "btn btn--ghost" : "btn btn--primary"} disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => onDone(null)}>
          Skip
        </button>
      </div>
      <p id={`${id}-err`} className="name-entry__error" role="alert">
        {error}
      </p>
    </form>
  );
}
