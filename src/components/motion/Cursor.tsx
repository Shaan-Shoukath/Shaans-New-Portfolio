"use client";

import { useEffect, useRef, useState } from "react";
import { GAME_CLOSE, GAME_OPEN } from "./MotionRuntime";

const FINE = "(hover: hover) and (pointer: fine)";
const INTERACTIVE = "a, button, [role='button'], summary, label, select, [data-cursor]";
const TEXT_FIELD =
  "textarea, [contenteditable=''], [contenteditable='true'], input:not([type='button']):not([type='submit']):not([type='checkbox']):not([type='radio']):not([type='range'])";

/**
 * Pointer: a single safety-orange dot with a dark rim (reads on the mat, on paper
 * and in both themes), locked to the mouse (no trailing element, so it can
 * never lag or detach). It morphs into a ring over interactive elements and a
 * labelled pill over [data-cursor-label]. Press G to toggle the 12-column grid.
 * Mouse/trackpad only: touch, pen-without-hover and reduced motion keep the
 * system cursor. While the hero game is open (html.game-open) the system cursor
 * comes back, so the dot never sits on top of the play field.
 */
export function Cursor() {
  const cursor = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const [grid, setGrid] = useState(false);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (document.documentElement.classList.contains("game-open")) return;
      if (t.closest("input, textarea, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "g" || e.key === "G") setGrid((v) => !v);
    };
    const root = document.documentElement;
    const onGameOpen = () => root.classList.add("game-open");
    const onGameClose = () => root.classList.remove("game-open");
    window.addEventListener("keydown", onKey);
    window.addEventListener(GAME_OPEN, onGameOpen);
    window.addEventListener(GAME_CLOSE, onGameClose);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(GAME_OPEN, onGameOpen);
      window.removeEventListener(GAME_CLOSE, onGameClose);
      root.classList.remove("game-open");
    };
  }, []);

  // Follow the device: plugging a mouse into a tablet (or unplugging it) flips the mode.
  useEffect(() => {
    const fine = window.matchMedia(FINE);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setEnabled(fine.matches && !reduced.matches);
    sync();
    fine.addEventListener("change", sync);
    reduced.addEventListener("change", sync);
    return () => {
      fine.removeEventListener("change", sync);
      reduced.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    const c = cursor.current;
    const l = label.current;
    if (!enabled || !c || !l) return;
    const root = document.documentElement;
    root.classList.add("has-cursor");

    let x = 0;
    let y = 0;
    let menuOpen = false;
    let currentLabel = "";

    const show = (on: boolean) => c.classList.toggle("is-visible", on);
    const release = () => c.classList.remove("is-down");

    const inspect = (target: Element | null) => {
      const text = target?.closest<HTMLElement>("[data-cursor-label]")?.dataset.cursorLabel ?? "";
      if (text !== currentLabel) {
        currentLabel = text;
        if (text) l.textContent = `${text} ↗`; // keep the old text while the pill scales out
      }
      c.dataset.state = text ? "label" : target?.closest(INTERACTIVE) ? "hover" : "";
      root.classList.toggle("cursor-text", Boolean(target?.closest(TEXT_FIELD)));
    };

    const onMove = (e: PointerEvent) => {
      // Hybrid devices: a touch hands control back to the system cursor.
      if (e.pointerType === "touch") return show(false);
      menuOpen = false;
      x = e.clientX;
      y = e.clientY;
      // Written straight away (browsers already coalesce moves to one per frame), so
      // the dot is never a frame behind and never flashes at 0,0 when it first appears.
      c.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      inspect(e.target as Element | null);
      show(true);
    };
    // Content moves under a still pointer while scrolling: re-read what's under it.
    // At most ten times a second: hit-testing the page on every scroll frame forces a layout.
    let scrollQueued = 0;
    const onScroll = () => {
      if (scrollQueued || !c.classList.contains("is-visible")) return;
      scrollQueued = window.setTimeout(() => {
        scrollQueued = 0;
        inspect(document.elementFromPoint(x, y));
      }, 100);
    };
    // Only the primary button presses the dot; the right-click menu swallows pointerup.
    const onDown = (e: PointerEvent) => {
      if (e.button === 0 && e.pointerType !== "touch") c.classList.add("is-down");
    };
    const onMenu = () => {
      release();
      menuOpen = true;
    };
    // An open context menu can report the pointer as gone; keep the dot until it moves.
    const onLeave = () => {
      release();
      if (!menuOpen) show(false);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        release();
        show(false);
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    window.addEventListener("dragend", release);
    window.addEventListener("blur", release);
    window.addEventListener("contextmenu", onMenu);
    window.addEventListener("scroll", onScroll, { passive: true });
    root.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(scrollQueued);
      show(false);
      release();
      root.classList.remove("has-cursor", "cursor-text");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      window.removeEventListener("dragend", release);
      window.removeEventListener("blur", release);
      window.removeEventListener("contextmenu", onMenu);
      window.removeEventListener("scroll", onScroll);
      root.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled]);

  return (
    <>
      <div className={`grid-overlay${grid ? " is-on" : ""}`} aria-hidden="true">
        <div className="grid-overlay__cols">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} />
          ))}
        </div>
        {grid && <p className="grid-overlay__hint">12 col · press G to hide</p>}
      </div>
      <div ref={cursor} className="cursor" aria-hidden="true">
        <div className="cursor__shape" />
        <span ref={label} className="cursor__label" />
      </div>
    </>
  );
}
