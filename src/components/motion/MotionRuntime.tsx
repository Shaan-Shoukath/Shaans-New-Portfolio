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
 *  - One IntersectionObserver marks things as they arrive ([data-in]); motion.css animates them
 *  - Hero intro timeline, held until the first-visit loader lifts
 *  - The projects stage on desktop: the mat holds still while the cards scroll across it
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
      lenis = new Lenis({ lerp: 0.14, smoothWheel: true, wheelMultiplier: 1 });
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
      // ── Projects: the stage sticks, the cards move sideways ──
      // First, because it changes the page height every later trigger is measured against.
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px)", () => pinGallery(lenis));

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
          .from([".hero__name", ".hero__desc"], { y: 24, duration: 1, ease: "expo.out", stagger: 0.12 }, 0.2)
          .from(".handheld", { y: 70, rotation: 9, duration: 1.3, ease: "expo.out" }, 0.25)
          .from(".hero__caption", { scale: 0, rotation: -25, duration: 0.6, ease: "back.out(2)" }, 1);

        const play = () => tl.play();
        if (root.classList.contains("intro-running")) {
          window.addEventListener(INTRO_DONE, play, { once: true });
          cleanups.push(() => window.removeEventListener(INTRO_DONE, play));
        } else play();
        cleanups.push(() => split.revert());

        // The handheld drifts up a little faster than the text as the hero leaves.
        gsap.to(".hero__play", {
          y: -70,
          ease: "none",
          scrollTrigger: { trigger: "#hero", start: "top top", end: "bottom top", scrub: true },
        });
        if (finePointer) cleanups.push(tiltHandheld());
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
    cleanups.push(watchEntrances());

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

/** The heavy lines of the mat grid repeat every 160px (base.css). */
const MAT_CELL = 160;

/**
 * Projects on desktop. `.stage` is made as tall as the sideways journey is long and
 * `.stage__pin` sticks inside it (CSS sticky: the browser holds it, so it can't jitter).
 * The pin paints its own copy of the mat, lined up with the page's grid, so the
 * background stands still while the cards cross it. The travel is a whole number of grid
 * cells, so the two grids still line up when the page moves on.
 */
function pinGallery(lenis: Lenis | null) {
  const stage = document.querySelector<HTMLElement>("[data-stage]");
  const pin = stage?.querySelector<HTMLElement>(".stage__pin");
  const track = stage?.querySelector<HTMLElement>(".gallery__track");
  const blade = stage?.querySelector<HTMLElement>(".stage__blade");
  const count = stage?.querySelector<HTMLElement>(".stage__count");
  if (!stage || !pin || !track || !blade || !count) return;

  const total = track.children.length;
  let distance = 0;
  let travel = 0;
  let top = 0;
  const measure = () => {
    stage.dataset.pinned = "";
    distance = Math.max(0, track.scrollWidth - pin.clientWidth);
    travel = Math.ceil(distance / MAT_CELL) * MAT_CELL;
    const height = pin.offsetHeight;
    // Taller than the window (short laptops): stick with the overflow split top and bottom.
    top = Math.min(0, Math.round((window.innerHeight - height) / 2));
    const pageY = stage.getBoundingClientRect().top + window.scrollY;
    stage.style.height = `${height + travel}px`;
    pin.style.top = `${top}px`;
    pin.style.setProperty("--mat-y", `${-1 - (pageY % MAT_CELL)}px`);
  };
  measure();
  ScrollTrigger.addEventListener("refreshInit", measure);

  // Cards lean with scroll speed. Skewing the whole track looks the same as skewing each
  // card, but it is one compositor transform instead of a restyle of every card.
  const skew = gsap.quickTo(track, "skewX", { duration: 0.35, ease: "power2.out" });
  const settle = gsap.delayedCall(0.12, () => skew(0)).pause();
  let shown = -1;

  const tl = gsap.timeline({
    defaults: { ease: "none", duration: 1 },
    scrollTrigger: {
      trigger: stage,
      start: () => `top ${top}px`,
      end: () => `+=${travel}`,
      // Lenis already smooths the wheel; a scrub delay on top made it feel laggy.
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        skew(gsap.utils.clamp(-4, 4, self.getVelocity() / -500));
        settle.restart(true);
        const n = Math.round(self.progress * (total - 1)) + 1;
        if (n === shown) return;
        shown = n;
        count.textContent = `${String(n).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
      },
    },
  });
  tl.to(track, { x: () => -distance }, 0).fromTo(blade, { x: 0, xPercent: -100 }, { x: 0, xPercent: 0 }, 0);

  // Tabbing to a card that is off to the side scrolls the page to where it is on screen.
  const onFocus = (e: FocusEvent) => {
    const target = e.target as HTMLElement;
    const card = target.closest<HTMLElement>(".part");
    const st = tl.scrollTrigger;
    if (!card || !st || !distance || !target.matches(":focus-visible")) return;
    const x = gsap.utils.clamp(0, distance, card.offsetLeft - (pin.clientWidth - card.offsetWidth) / 2);
    const y = st.start + (x / distance) * travel;
    // A frame later and at once: the browser's own focus scroll would cancel a glide.
    requestAnimationFrame(() => {
      if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
      else window.scrollTo({ top: y });
    });
  };
  track.addEventListener("focusin", onFocus);

  return () => {
    ScrollTrigger.removeEventListener("refreshInit", measure);
    track.removeEventListener("focusin", onFocus);
    settle.kill();
    delete stage.dataset.pinned;
    stage.style.height = "";
    pin.style.top = "";
    pin.style.removeProperty("--mat-y");
    gsap.set([track, blade], { clearProps: "transform" });
  };
}

/** The handheld turns a few degrees towards the pointer while the hero is under it. */
function tiltHandheld() {
  const hero = document.getElementById("hero");
  const device = hero?.querySelector<HTMLElement>(".handheld");
  if (!hero || !device) return () => {};
  gsap.set(device, { transformPerspective: 900 });
  const rx = gsap.quickTo(device, "rotationX", { duration: 0.6, ease: "power2.out" });
  const ry = gsap.quickTo(device, "rotationY", { duration: 0.6, ease: "power2.out" });
  const move = (e: PointerEvent) => {
    ry((e.clientX / window.innerWidth - 0.5) * 12);
    rx((e.clientY / window.innerHeight - 0.5) * -9);
  };
  const leave = () => {
    rx(0);
    ry(0);
  };
  hero.addEventListener("pointermove", move, { passive: true });
  hero.addEventListener("pointerleave", leave);
  return () => {
    hero.removeEventListener("pointermove", move);
    hero.removeEventListener("pointerleave", leave);
  };
}

/** Everything with an entrance in motion.css. */
const ENTRANCES = [
  "[data-reveal]", ".part", ".taped", ".repo", ".journal li",
  ".bench-head__index", ".bench-head__note", ".sec-head__sticker",
  ".ledger__index", ".ledger__count", ".ledger__note", ".statement__org",
  ".press__video", ".press__cutting", ".press__stamp", ".parcel",
].join(",");

/**
 * Marks each element once, as it comes on screen; motion.css does the rest with
 * transform and opacity, off the main thread. What is on screen at the start is marked
 * "still" so it never blinks, and nothing is hidden until this has run.
 */
function watchEntrances() {
  const root = document.documentElement;
  const all = document.querySelectorAll<HTMLElement>(ENTRANCES);
  let first = true;
  const io = new IntersectionObserver(
    (entries) => {
      let i = 0;
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        if (!first) el.style.setProperty("--i", String(Math.min(i++, 8)));
        el.dataset.in = first ? "still" : "go";
        io.unobserve(el);
      }
      if (first) root.classList.add("motion-on");
      first = false;
    },
    { rootMargin: "0px 0px -8% 0px" }
  );
  all.forEach((el) => io.observe(el));
  return () => {
    io.disconnect();
    root.classList.remove("motion-on");
  };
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
