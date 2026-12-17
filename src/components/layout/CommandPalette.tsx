"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, CornerDownLeft, Search } from "lucide-react";
import { scrollToId } from "@/components/motion/MotionRuntime";
import type { SearchItem } from "@/lib/search-index";

export const PALETTE_OPEN = "palette:open";

type LenisWindow = Window & { __lenis?: { stop(): void; start(): void } };

/** Opens a role's <details> when the hash points at one (from the palette or a shared link). */
function unfold(id: string) {
  const details = document.getElementById(id)?.querySelector("details");
  if (details) details.open = true;
}

function matches(item: SearchItem, words: string[]) {
  const hay = `${item.title} ${item.hint ?? ""} ${item.keywords ?? ""} ${item.group}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

/**
 * ⌘K / Ctrl+K / "/" palette: sections, pages, projects, roles, posts and links.
 * A native modal <dialog> gives focus trapping, Escape and an inert page for free;
 * the input and list follow the ARIA combobox pattern.
 */
export function CommandPalette({ items }: { items: SearchItem[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const router = useRouter();
  const pathname = usePathname();
  const listId = useId();

  const results = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return items.filter((i) => i.group === "Go to" || i.group === "Pages" || i.group === "Elsewhere");
    const hits = items.filter((i) => matches(i, words));
    // Titles that start with the query first, original group order otherwise.
    const first = words[0];
    return [...hits.filter((i) => i.title.toLowerCase().startsWith(first)), ...hits.filter((i) => !i.title.toLowerCase().startsWith(first))].slice(0, 40);
  }, [items, query]);

  const open = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    setQuery("");
    setActive(0);
    dialog.showModal();
    document.documentElement.classList.add("palette-open");
    (window as LenisWindow).__lenis?.stop();
  }, []);

  const close = useCallback(() => dialogRef.current?.close(), []);

  // Hotkeys and the header button's event.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, [contenteditable]");
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (dialogRef.current?.open) close();
        else open();
      } else if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(PALETTE_OPEN, open);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(PALETTE_OPEN, open);
    };
  }, [open, close]);

  // A shared /#role-… link lands on an unfolded role.
  useEffect(() => {
    if (location.hash.startsWith("#role-")) unfold(location.hash.slice(1));
  }, [pathname]);

  // Keep the highlighted option in view.
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, results]);

  const go = (item: SearchItem) => {
    close();
    const { href } = item;
    if (/^https?:/.test(href)) {
      window.open(href, "_blank", "noopener");
    } else if (href.startsWith("/#") && pathname === "/") {
      const id = href.slice(2);
      unfold(id);
      // Let the dialog close and Lenis restart before scrolling.
      requestAnimationFrame(() => scrollToId(id));
    } else if (href.endsWith(".xml")) {
      location.assign(href);
    } else {
      router.push(href);
    }
  };

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (results.length ? (i + step + results.length) % results.length : 0));
    } else if (e.key === "Enter" && results[active]) {
      e.preventDefault();
      go(results[active]);
    }
  };

  const optionId = (i: number) => `${listId}-opt-${i}`;

  return (
    <dialog
      ref={dialogRef}
      className="palette"
      aria-label="Search the site"
      data-lenis-prevent=""
      onClose={() => {
        document.documentElement.classList.remove("palette-open");
        (window as LenisWindow).__lenis?.start();
      }}
      // A click on the backdrop lands on the dialog itself.
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div className="palette__box">
        <label className="palette__field">
          <Search aria-hidden="true" />
          <span className="sr-only">Search</span>
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={results[active] ? optionId(active) : undefined}
            aria-autocomplete="list"
            placeholder="Jump to a section, project, role or post"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onInputKey}
          />
          <kbd>esc</kbd>
        </label>

        <ul ref={listRef} id={listId} role="listbox" aria-label="Results" className="palette__list">
          {results.length === 0 && <li className="palette__empty">Nothing matches “{query}”.</li>}
          {results.map((item, i) => {
            const groupStart = i === 0 || results[i - 1].group !== item.group;
            const external = /^https?:/.test(item.href);
            return [
              groupStart && (
                <li key={`g-${item.group}-${i}`} role="presentation" className="palette__group">
                  {item.group}
                </li>
              ),
              <li
                key={`${item.group}-${item.href}-${item.title}`}
                id={optionId(i)}
                role="option"
                aria-selected={i === active}
                className="palette__item"
                onMouseMove={() => i !== active && setActive(i)}
                onClick={() => go(item)}
              >
                <span className="palette__title">{item.title}</span>
                {item.hint && <span className="palette__hint">{item.hint}</span>}
                {external ? (
                  <ArrowUpRight className="palette__icon" aria-hidden="true" />
                ) : (
                  <CornerDownLeft className="palette__icon" aria-hidden="true" />
                )}
              </li>,
            ];
          })}
        </ul>

        <p className="palette__foot" aria-hidden="true">
          <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
          <span><kbd>↵</kbd> open</span>
          <span><kbd>⌘</kbd><kbd>K</kbd> toggle</span>
        </p>
      </div>
    </dialog>
  );
}
