"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from "react";
import { MiniShaan, type MiniShaanState } from "@/components/mini-shaan/MiniShaan";
import type { GuestbookStroke } from "@/lib/types";
import { BOARD_H, BOARD_W, MARKERS, MAX_POINTS, MAX_STROKES, NAME_MAX, NOTE_MAX, WIDTHS, pointCount, strokePath } from "./board";
import { addMine } from "./mine";

type Status = { kind: "idle" | "sending" | "ok" | "error"; text: string };

/**
 * The drawing pad: a canvas in fixed 320x200 board space, four markers, three
 * widths, undo/clear, name + note. A doodle OR a note is enough, so keyboard
 * and screen-reader visitors can sign with a note alone.
 */
export function GuestbookPad() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<GuestbookStroke[]>([]);
  const current = useRef<GuestbookStroke | null>(null);
  const frame = useRef(0);
  const [inkCount, setInkCount] = useState(0); // re-render trigger for undo/clear state
  const [color, setColor] = useState<string>(MARKERS[0].value);
  const [width, setWidth] = useState<number>(WIDTHS[1]);
  const [drawing, setDrawing] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle", text: "" });
  const [note, setNote] = useState("");

  const redraw = useCallback(() => {
    frame.current = 0;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const scale = canvas.width / BOARD_W;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const all = current.current ? [...strokes.current, current.current] : strokes.current;
    for (const s of all) {
      ctx.strokeStyle = s.c;
      ctx.lineWidth = s.w;
      ctx.stroke(new Path2D(strokePath(s.p)));
    }
  }, []);

  const schedule = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(redraw);
  }, [redraw]);

  // Match the canvas bitmap to its CSS size (crisp on retina), keeping the 16:10 board.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(canvas.clientWidth * dpr);
      canvas.width = w;
      canvas.height = Math.round((w * BOARD_H) / BOARD_W);
      redraw();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, [redraw]);

  function toBoard(r: DOMRect, clientX: number, clientY: number): [number, number] {
    const x = Math.round(((clientX - r.left) / r.width) * BOARD_W);
    const y = Math.round(((clientY - r.top) / r.height) * BOARD_H);
    return [Math.min(BOARD_W, Math.max(0, x)), Math.min(BOARD_H, Math.max(0, y))];
  }

  function onDown(e: PointerEvent<HTMLCanvasElement>) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (strokes.current.length >= MAX_STROKES || pointCount(strokes.current) >= MAX_POINTS) {
      setStatus({ kind: "error", text: "The board's out of room. Undo something to keep drawing." });
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    current.current = { c: color, w: width, p: toBoard(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY) };
    setDrawing(true);
    schedule();
  }

  function onMove(e: PointerEvent<HTMLCanvasElement>) {
    const s = current.current;
    if (!s) return;
    const budget = MAX_POINTS - pointCount(strokes.current);
    const rect = e.currentTarget.getBoundingClientRect();
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
    for (const ev of events) {
      if (s.p.length / 2 >= budget) break;
      const [x, y] = toBoard(rect, ev.clientX, ev.clientY);
      const lx = s.p[s.p.length - 2];
      const ly = s.p[s.p.length - 1];
      if (Math.abs(x - lx) + Math.abs(y - ly) >= 2) s.p.push(x, y);
    }
    schedule();
  }

  function onUp() {
    const s = current.current;
    current.current = null;
    setDrawing(false);
    if (!s) return;
    strokes.current.push(s);
    setInkCount(strokes.current.length);
    schedule();
  }

  function undo() {
    strokes.current.pop();
    setInkCount(strokes.current.length);
    schedule();
  }

  function clear() {
    strokes.current = [];
    setInkCount(0);
    schedule();
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    const trimmedNote = note.trim();
    if (!name) {
      setStatus({ kind: "error", text: "Add your name so Shaan knows who signed." });
      form.querySelector<HTMLInputElement>("#gb-name")?.focus();
      return;
    }
    if (!strokes.current.length && !trimmedNote) {
      setStatus({ kind: "error", text: "Draw something on the board or write a note first." });
      return;
    }
    setStatus({ kind: "sending", text: "Sticking it on the board…" });
    const body = { name, note: trimmedNote, strokes: strokes.current, website: String(data.get("website") ?? "") };
    try {
      const res = await fetch("/api/guestbook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok || !json.id) throw new Error(json.error || "Couldn't save it. Try again?");
      addMine({
        id: json.id,
        name,
        note: trimmedNote || null,
        strokes: strokes.current,
        width: BOARD_W,
        height: BOARD_H,
        created_at: new Date().toISOString(),
      });
      strokes.current = [];
      setInkCount(0);
      setNote("");
      form.reset();
      schedule();
      setStatus({ kind: "ok", text: "It's on the board. Everyone else sees it once Shaan gives it the OK." });
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    }
  }

  const mood: MiniShaanState =
    drawing || status.kind === "sending" ? "think" : status.kind === "error" ? "facepalm" : "wave";

  return (
    <form className="gb-pad paper taped" onSubmit={onSubmit} noValidate aria-describedby="gb-pad-hint">
      <div className="gb-pad__host" aria-hidden="true">
        <MiniShaan state={mood} size={72} />
      </div>

      <p id="gb-pad-hint" className="gb-pad__hint">
        Draw with a mouse, pen or finger. No hands free? A note on its own works too.
      </p>

      <div className="gb-pad__board">
        <canvas
          ref={canvasRef}
          className="gb-pad__canvas"
          role="img"
          aria-label={`Drawing board, ${inkCount} ${inkCount === 1 ? "stroke" : "strokes"} so far`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        />
      </div>

      <div className="gb-pad__tools">
        <fieldset className="gb-pad__set">
          <legend>Marker</legend>
          {MARKERS.map((m) => (
            <label key={m.value} className="gb-swatch" style={{ "--swatch": m.value } as CSSProperties}>
              <input type="radio" name="marker" value={m.value} checked={color === m.value} onChange={() => setColor(m.value)} />
              <span className="gb-sr">{m.name}</span>
            </label>
          ))}
        </fieldset>
        <fieldset className="gb-pad__set">
          <legend>Tip</legend>
          {WIDTHS.map((w) => (
            <label key={w} className="gb-swatch gb-swatch--width" style={{ "--tip": `${w + 2}px` } as CSSProperties}>
              <input type="radio" name="tip" value={w} checked={width === w} onChange={() => setWidth(w)} />
              <span className="gb-sr">{w === 2 ? "Fine" : w === 4 ? "Medium" : "Chisel"}</span>
            </label>
          ))}
        </fieldset>
        <div className="gb-pad__edit">
          <button type="button" className="gb-tool" onClick={undo} disabled={!inkCount}>
            Undo
          </button>
          <button type="button" className="gb-tool" onClick={clear} disabled={!inkCount}>
            Wipe
          </button>
        </div>
      </div>

      <div className="gb-pad__fields">
        <label className="gb-field">
          <span>Your name</span>
          <input id="gb-name" name="name" type="text" required maxLength={NAME_MAX} autoComplete="nickname" />
        </label>
        <label className="gb-field">
          <span>
            Note <small>(optional, {NOTE_MAX - note.length} left)</small>
          </span>
          <textarea name="note" rows={2} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {/* Honeypot: off-screen and out of the tab order; only bots fill it. */}
        <div className="gb-hp" aria-hidden="true">
          <label>
            Website <input name="website" type="text" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
      </div>

      <div className="gb-pad__send">
        <button type="submit" className="btn btn--primary" disabled={status.kind === "sending"}>
          Stick it on the board
        </button>
        <p className={`gb-pad__status gb-pad__status--${status.kind}`} role="status" aria-live="polite">
          {status.kind === "ok" && (
            <>
              <span lang="ml" className="ml" title="thanks">
                നന്ദി
              </span>{" "}
              <span className="gb-gloss">(thanks!)</span>{" "}
            </>
          )}
          {status.text}
        </p>
      </div>
      <noscript>
        <p className="gb-pad__hint">The board needs JavaScript to save a mark. The wall below works without it.</p>
      </noscript>
    </form>
  );
}
