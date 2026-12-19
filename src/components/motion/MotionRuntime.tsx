"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(ScrollTrigger, SplitText);

type LenisWindow = Window & { __lenis?: Lenis };

export const INTRO_DONE = "intro:done";
/** Dispatched on window by the hero game when it opens and closes. */
export const GAME_OPEN = "game:open";
export const GAME_CLOSE = "game:close";

/**
 * Page-wide motion, one island:
 *  - Lenis smooth scroll driven by GSAP's ticker and synced to ScrollTrigger
 *  - SplitText masked line reveals for [data-split] headings
 *  - Batched entrances for [data-reveal]
 *  - Hero intro timeline, held until the first-visit loader lifts
 *  - The pinned projects gallery on desktop
 *  - Lenis pauses while the hero game is open (game:open / game:close)
 * Everything is visible by default; JS only adds motion on top. Reduced
 * motion skips it all.
 */
export function MotionRuntime() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    const cleanups: Array<() => void> = [];

    if (reduced) {
      root.classList.add("motion-reduced");
      return () => root.classList.remove("motion-reduced");
    }

    // Mobile browser bars resize the viewport as they show/hide; don't re-measure for that.
    ScrollTrigger.config({ ignoreMobileResize: true });

    // ── Smooth scroll ──
    let lenis: Lenis | null = null;
    if (finePointer) {
      // lerp (frame-rate independent damping) glides through trackpad and wheel input alike;
      // the old fixed-duration tween restarted on every wheel tick and stuttered on trackpads.
      lenis = new Lenis({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 1 });
      (window as LenisWindow).__lenis = lenis;
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis?.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      cleanups.push(() => {
        gsap.ticker.remove(tick);
        lenis?.destroy();
        delete (window as LenisWindow).__lenis;
      });
    }

    // The hero game owns the wheel and keys while it is open: pause smooth scroll.
    const onGameOpen = () => lenis?.stop();
    const onGameClose = () => lenis?.start();
    window.addEventListener(GAME_OPEN, onGameOpen);
    window.addEventListener(GAME_CLOSE, onGameClose);
    cleanups.push(() => {
      window.removeEventListener(GAME_OPEN, onGameOpen);
      window.removeEventListener(GAME_CLOSE, onGameClose);
    });

    const ctx = gsap.context(() => {
      // ── Hero intro ──
      const heroTitle = document.querySelector<HTMLElement>('[data-split="hero"]');
      if (heroTitle) {
        const split = SplitText.create(heroTitle, { type: "lines,chars", mask: "lines" });
        const tl = gsap.timeline({ paused: true });
        tl.set(heroTitle, { visibility: "visible" })
          .from(split.chars, {
            yPercent: 115,
            rotate: 8,
            duration: 1.2,
            ease: "expo.out",
            stagger: 0.028,
          })
          // Slide only, no fade: the brief is the LCP element, and an opacity-0 start would
          // delay LCP until the fade ends (measured 3.6s on a repeat visit).
          .from([".hero__name", ".hero__desc"], { y: 24, duration: 1, ease: "expo.out", stagger: 0.12 }, 0.2);

        const play = () => tl.play();
        if (root.classList.contains("intro-running")) {
          window.addEventListener(INTRO_DONE, play, { once: true });
          cleanups.push(() => window.removeEventListener(INTRO_DONE, play));
        } else play();
        cleanups.push(() => split.revert());
      }

      // ── Chapter titles: masked line reveals ──
      document.querySelectorAll<HTMLElement>('[data-split="title"]').forEach((el) => {
        SplitText.create(el, {
          type: "lines",
          mask: "lines",
          autoSplit: true,
          onSplit(self) {
            return gsap.from(self.lines, {
              yPercent: 110,
              duration: 1,
              ease: "power4.out",
              stagger: 0.08,
              scrollTrigger: { trigger: el, start: "top 88%", once: true },
            });
          },
        });
      });

      // ── Generic entrances, batched so siblings stagger together ──
      const reveals = gsap.utils.toArray<HTMLElement>("[data-reveal]");
      gsap.set(reveals, { autoAlpha: 0, y: 28 });
      ScrollTrigger.batch(reveals, {
        start: "top 90%",
        once: true,
        onEnter: (batch) =>
          gsap.to(batch, { autoAlpha: 1, y: 0, duration: 0.9, ease: "power3.out", stagger: 0.07, overwrite: true, force3D: true }),
      });

      // ── Projects: pinned horizontal gallery on desktop ──
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px)", () => {
        const gallery = document.querySelector<HTMLElement>("[data-gallery]");
        const track = gallery?.querySelector<HTMLElement>(".gallery__track");
        if (!gallery || !track) return;
        const distance = () => Math.max(0, track.scrollWidth - window.innerWidth);
        // Cards lean ("squeeze") with scroll speed, then settle flat.
        // The track's transform belongs to the scroll tween, so the lean goes on the
        // cards via a CSS variable (eased in CSS). Settles after scrolling stops.
        let settle = 0;
        const lean = (v: number) => {
          track.style.setProperty("--lean", `${v.toFixed(2)}deg`);
          window.clearTimeout(settle);
          settle = window.setTimeout(() => track.style.setProperty("--lean", "0deg"), 140);
        };
        gsap.to(track, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            trigger: gallery,
            start: "center center",
            end: () => `+=${distance()}`,
            pin: true,
            // Lenis already smooths the wheel; a scrub delay on top made it feel laggy.
            scrub: true,
            invalidateOnRefresh: true,
            onUpdate: (self) => lean(gsap.utils.clamp(-5, 5, self.getVelocity() / -450)),
            onLeave: () => lean(0),
            onLeaveBack: () => lean(0),
          },
        });
      });

      // ── Unfolding a role row changes the page height; the pinned gallery below
      // it must re-measure. "toggle" doesn't bubble, so capture. ──
      let refreshTimer = 0;
      const onToggle = (e: Event) => {
        if (!(e.target instanceof HTMLDetailsElement)) return;
        window.clearTimeout(refreshTimer);
        // After the open/close transition (0.4s) settles.
        refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 450);
      };
      document.addEventListener("toggle", onToggle, true);
      cleanups.push(() => {
        document.removeEventListener("toggle", onToggle, true);
        window.clearTimeout(refreshTimer);
      });

      // ── Decode-scramble for mono labels as they arrive ──
      gsap.utils.toArray<HTMLElement>("[data-scramble]").forEach((el) => {
        ScrollTrigger.create({
          trigger: el,
          start: "top 92%",
          once: true,
          onEnter: () => scramble(el),
        });
      });
    });
    cleanups.push(() => ctx.revert());

    // Nav links decode on hover.
    const onHover = (e: Event) => {
      // Scramble the label only: scrambling the link would wipe its number span.
      const a = (e.target as Element | null)?.closest<HTMLElement>(".site-header__nav a");
      const label = a?.querySelector<HTMLElement>(".site-header__label");
      if (label) scramble(label);
    };
    document.addEventListener("pointerover", onHover);
    cleanups.push(() => document.removeEventListener("pointerover", onHover));

    // Fonts change line breaks; re-measure once they're in.
    document.fonts?.ready.then(() => ScrollTrigger.refresh());

    return () => cleanups.reverse().forEach((fn) => fn());
  }, [pathname]);

  return null;
}

/** Smooth-scroll to an in-page anchor, through Lenis when it's running. */
export function scrollToId(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  const lenis = (window as LenisWindow).__lenis;
  if (lenis) lenis.scrollTo(target, { offset: 0, duration: 1.2, easing: (t) => 1 - Math.pow(1 - t, 4) });
  else target.scrollIntoView({ behavior: "smooth", block: "start" });
  history.replaceState(null, "", `#${id}`);
}

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/<>_#";

/** Terminal-style decode: characters churn, then resolve left to right. */
function scramble(el: HTMLElement) {
  if (el.dataset.scrambling) return;
  const text = el.dataset.scrambleText ?? el.textContent ?? "";
  el.dataset.scrambleText = text;
  el.dataset.scrambling = "1";
  const total = 14 + text.length;
  let frame = 0;
  const tick = () => {
    frame++;
    const reveal = Math.floor((frame / total) * text.length * 1.4);
    el.textContent = text
      .split("")
      .map((ch, i) => (ch === " " || i < reveal ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0]))
      .join("");
    if (frame < total) requestAnimationFrame(tick);
    else {
      el.textContent = text;
      delete el.dataset.scrambling;
    }
  };
  requestAnimationFrame(tick);
}
