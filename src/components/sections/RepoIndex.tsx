"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Github } from "lucide-react";

export type RepoItem = {
  key: string;
  name: string;
  /** Mono facts under the name: owner, language, stars, commits. */
  meta: string[];
  description: string | null;
  live: string | null;
  code: string | null;
  category: string;
  /** Case page on this site, when the repo is one of the projects. */
  page?: string;
};

/**
 * The repo list with filter chips. Every row is in the server HTML; the chips
 * only hide rows, so search engines and no-JS visitors still get them all.
 */
export function RepoIndex({ items, categories }: { items: RepoItem[]; categories: string[] }) {
  const [active, setActive] = useState("all");
  const counts = Object.fromEntries(categories.map((c) => [c, items.filter((i) => i.category === c).length]));

  return (
    <>
      <div className="chips" role="group" aria-label="Filter repositories">
        {["all", ...categories].map((c) => (
          <button
            key={c}
            type="button"
            className={`chip dymo${active === c ? " dymo--orange" : ""}`}
            aria-pressed={active === c}
            onClick={() => setActive(c)}
          >
            {c} <span className="chip__n">{c === "all" ? items.length : counts[c]}</span>
          </button>
        ))}
      </div>
      <ul className="repos">
        {items.map((r) => (
          <li key={r.key} className="repo" hidden={active !== "all" && r.category !== active}>
            <div className="repo__head">
              <h3 className="repo__name">{r.page ? <Link href={r.page}>{r.name}</Link> : r.name}</h3>
              <span className="repo__cat">{r.category}</span>
            </div>
            {r.meta.length > 0 && (
              <p className="repo__meta">
                {r.meta.map((m) => (
                  <span key={m}>{m}</span>
                ))}
              </p>
            )}
            {r.description && <p className="repo__text">{r.description}</p>}
            <p className="repo__links">
              {r.live && (
                <a href={r.live} target="_blank" rel="noopener" data-track={`${r.name} live`}>
                  Visit <ArrowUpRight aria-hidden="true" />
                </a>
              )}
              {r.code && (
                <a href={r.code} target="_blank" rel="noopener" data-track={`${r.name} code`}>
                  <Github aria-hidden="true" /> Code
                </a>
              )}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
