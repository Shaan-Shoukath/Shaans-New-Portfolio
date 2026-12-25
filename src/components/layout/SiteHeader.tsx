"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, Moon, Search, Sun } from "lucide-react";
import { PALETTE_OPEN } from "@/components/layout/CommandPalette";
import { scrollToId } from "@/components/motion/MotionRuntime";
import { socialLinks } from "@/content/site";

const homeLinks = [
  { id: "domains", label: "Domains" },
  { id: "work", label: "Work" },
  { id: "community", label: "Community" },
  { id: "projects", label: "Projects" },
  { id: "press", label: "Press" },
];

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Kochi wall clock under the name. Client-only (empty on the server), so no hydration mismatch. */
function KochiTime() {
  const [time, setTime] = useState("");
  useEffect(() => {
    const fmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false });
    const tick = () => setTime(fmt.format(new Date()));
    tick();
    const id = window.setInterval(tick, 15_000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <span className="site-header__where" aria-hidden="true">
      Kochi, IN{time && <> · <time>{time}</time> IST</>}
    </span>
  );
}

type Theme = "light" | "dark";
const THEME_KEY = "bench-theme";

/** The theme on screen: a saved choice (html[data-theme]) or the system setting. */
function currentTheme(): Theme {
  const set = document.documentElement.dataset.theme;
  if (set === "light" || set === "dark") return set;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/**
 * Rocker switch for the bench light. The knob position comes from CSS (the same
 * html[data-theme] / system rules as the palette), so it is right before hydration;
 * React only keeps aria-checked and the label in step.
 */
function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    setTheme(currentTheme());
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const sync = () => setTheme(currentTheme());
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const flip = () => {
    const next: Theme = currentTheme() === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
    setTheme(next);
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={theme === "light"}
      aria-label="Light theme"
      title={theme === "light" ? "Lights off" : "Lights on"}
      className="theme-switch"
      onClick={flip}
      data-cursor="link"
    >
      <span className="theme-switch__plate" aria-hidden="true">
        <Moon className="theme-switch__icon theme-switch__icon--dark" />
        <Sun className="theme-switch__icon theme-switch__icon--light" />
        <span className="theme-switch__knob" />
      </span>
    </button>
  );
}

/**
 * Site header: a tool rail along the top edge of the bench. DP sticker + name with
 * the Kochi clock, numbered section links in a recessed tray (an orange marker
 * slides under the section on screen), search, the light switch and one CTA. Hides while scrolling down,
 * returns on scroll up. On phones the links move into a full-screen menu.
 */
export function SiteHeader({ resumeUrl }: { resumeUrl: string }) {
  const pathname = usePathname();
  const onHome = pathname === "/";
  const [hidden, setHidden] = useState(false);
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [active, setActive] = useState("");
  const headerRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      // The last crumbs of a smooth scroll aren't a change of direction.
      if (Math.abs(y - lastY) < 3 && y > 40) return;
      setSolid(y > 40);
      setHidden(y > 240 && y > lastY);
      lastY = y;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!onHome) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: "-45% 0px -50% 0px" }
    );
    ["hero", ...homeLinks.map((l) => l.id), "contact"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [onHome]);

  // The orange marker slides under the link of the section on screen.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const place = () => {
      const link = list.querySelector<HTMLElement>('a[aria-current="true"]');
      list.style.setProperty("--ink-x", `${link ? link.offsetLeft : 0}px`);
      list.style.setProperty("--ink-w", String(link ? link.offsetWidth : 0));
      list.dataset.ink = link ? "on" : "off";
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [active]);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 900px)");
    const sync = () => {
      setMobile(media.matches);
      if (!media.matches) setOpen(false);
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const header = headerRef.current;
    if (!open || !header?.parentElement) return;

    const siblings = Array.from(header.parentElement.children).filter((el) => el !== header && !el.hasAttribute("inert"));
    siblings.forEach((el) => el.setAttribute("inert", ""));
    document.documentElement.classList.add("menu-open");
    menuRef.current?.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        menuRef.current?.focus({ preventScroll: true });
        return;
      }
      if (e.key !== "Tab") return;
      const focusable = Array.from(header.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)"))
        .filter((el) => el.tabIndex >= 0 && el.getClientRects().length);
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!first || !last || document.activeElement !== (e.shiftKey ? first : last)) return;
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.documentElement.classList.remove("menu-open");
      siblings.forEach((el) => el.removeAttribute("inert"));
    };
  }, [open]);

  const go = (e: React.MouseEvent, id: string) => {
    setOpen(false);
    if (!onHome) return; // normal navigation to /#id
    e.preventDefault();
    scrollToId(id);
    const target = document.getElementById(id);
    if (!target) return;
    target.tabIndex = -1;
    requestAnimationFrame(() => target.focus({ preventScroll: true }));
  };

  return (
    <header
      ref={headerRef}
      className={`site-header${hidden && !open ? " is-hidden" : ""}${solid ? " is-solid" : ""}`}
      data-lenis-prevent={open ? "" : undefined}
    >
      <Link
        href="/"
        className="site-header__mark"
        onClick={() => setOpen(false)}
        aria-label={onHome ? "Shaan Shoukath, back to top" : "Shaan Shoukath, home"}
      >
        <Image className="site-header__dp" src="/brand/dp.png" width={40} height={40} alt="" priority />
        <span className="site-header__id">
          <span className="site-header__name">
            Shaan <span className="site-header__surname">Shoukath</span>
          </span>
          <KochiTime />
        </span>
      </Link>

      <nav aria-label="Primary" className={`site-header__nav${open ? " is-open" : ""}`} inert={mobile && !open}>
        <ul ref={listRef} className="site-header__links" data-ink="off">
          {homeLinks.map((l, i) => (
            <li key={l.id} style={{ "--i": i } as React.CSSProperties}>
              <Link
                href={`/#${l.id}`}
                onClick={(e) => go(e, l.id)}
                aria-current={active === l.id ? "true" : undefined}
                data-cursor="link"
              >
                <span className="site-header__num" aria-hidden="true">{pad2(i + 1)}</span>
                <span className="site-header__label">{l.label}</span>
              </Link>
            </li>
          ))}
          <li style={{ "--i": homeLinks.length } as React.CSSProperties}>
            <Link href="/about" onClick={() => setOpen(false)} data-cursor="link">
              <span className="site-header__num" aria-hidden="true">{pad2(homeLinks.length + 1)}</span>
              <span className="site-header__label">About</span>
            </Link>
          </li>
        </ul>
        <ul className="site-header__more">
          <li><Link href="/blog" onClick={() => setOpen(false)}>Blog</Link></li>
          <li><a href={resumeUrl} target="_blank" rel="noopener" data-track="Resume">Resume</a></li>
          <li><Link href="/#contact" onClick={(e) => go(e, "contact")}>Contact</Link></li>
          <li><a href={socialLinks.github} target="_blank" rel="noopener me">GitHub</a></li>
          <li><a href={socialLinks.linkedin} target="_blank" rel="noopener me">LinkedIn</a></li>
          <li><a href={socialLinks.instagram} target="_blank" rel="noopener me">Instagram</a></li>
        </ul>
      </nav>

      <div className="site-header__end">
        <button
          type="button"
          className="site-header__search"
          onClick={() => {
            setOpen(false);
            window.dispatchEvent(new Event(PALETTE_OPEN));
          }}
          aria-label="Search the site"
          aria-keyshortcuts="Meta+K Control+K /"
          data-cursor="link"
        >
          <Search aria-hidden="true" />
          <span className="site-header__search-text">Search</span>
          <kbd aria-hidden="true">⌘K</kbd>
        </button>
        <ThemeSwitch />
        <Link href="/#contact" onClick={(e) => go(e, "contact")} className="btn btn--primary site-header__cta">
          Let&apos;s talk
          <ArrowUpRight aria-hidden="true" />
        </Link>
        <button
          ref={menuRef}
          type="button"
          className="site-header__menu"
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          <span />
          <span />
        </button>
      </div>
    </header>
  );
}
