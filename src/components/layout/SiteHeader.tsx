"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Moon, Search, Sun } from "lucide-react";
import { PALETTE_OPEN } from "@/components/layout/CommandPalette";
import { scrollToId } from "@/components/motion/MotionRuntime";

const homeLinks = [
  { id: "domains", label: "Domains" },
  { id: "work", label: "Work" },
  { id: "community", label: "Community" },
  { id: "projects", label: "Projects" },
];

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
 * Site header: a tool rail along the top edge of the bench. Stencil wordmark,
 * section links (the current one gets a label-maker strip), search, the light
 * switch and one CTA. Hides while scrolling down,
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

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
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
        <span className="site-header__mark-full">Shaan Shoukath</span>
        <span className="site-header__mark-short" aria-hidden="true">S/S</span>
      </Link>

      <nav aria-label="Primary" className={`site-header__nav${open ? " is-open" : ""}`} inert={mobile && !open}>
        <ul>
          {homeLinks.map((l) => (
            <li key={l.id}>
              <Link
                href={`/#${l.id}`}
                onClick={(e) => go(e, l.id)}
                aria-current={active === l.id ? "true" : undefined}
                data-cursor="link"
              >
                {l.label}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/about" onClick={() => setOpen(false)} data-cursor="link">
              About
            </Link>
          </li>
        </ul>
        <ul className="site-header__more">
          <li><Link href="/blog" onClick={() => setOpen(false)}>Blog</Link></li>
          <li><a href={resumeUrl} target="_blank" rel="noopener" data-track="Resume">Resume</a></li>
          <li><Link href="/#contact" onClick={(e) => go(e, "contact")}>Contact</Link></li>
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
