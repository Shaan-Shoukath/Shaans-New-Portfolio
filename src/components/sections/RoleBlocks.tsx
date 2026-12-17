import { ArrowUpRight } from "lucide-react";
import { workProducts } from "@/content/site";
import { isCurrent } from "@/lib/content";
import type { Experience } from "@/lib/types";

export function period(e: Experience) {
  const end = isCurrent(e) ? "Present" : e.end_date;
  return end && end !== e.start_date ? `${e.start_date} – ${end}` : e.start_date;
}

/**
 * One line per role (when · org · role · place) that unfolds to the details.
 * Native <details>: works without JS, and the text stays in the HTML for search.
 */
function RoleRow({ e, open }: { e: Experience; open: boolean }) {
  const products = (workProducts[e.company] ?? []).flatMap((p) =>
    p.also ? p.also.map((a) => ({ name: a.name, url: a.url as string | null })) : [{ name: p.name, url: p.url }]
  );
  const hasBody = Boolean(e.description || products.length || e.tags.length);
  const current = isCurrent(e);
  return (
    <li className="lrow" id={`role-${e.id}`} data-reveal>
      <details open={open || undefined}>
        <summary className={`lrow__line${hasBody ? "" : " is-static"}`}>
          <span className="lrow__when">
            {current && <span className="lrow__live" aria-label="Current role" />}
            {period(e)}
          </span>
          <span className="lrow__name">
            <span className="lrow__org">{e.company}</span>
            <span className="lrow__role">{e.title}</span>
          </span>
          <span className="lrow__place">{e.location}</span>
          {hasBody && <span className="lrow__chev" aria-hidden="true" />}
        </summary>
        {hasBody && (
          <div className="lrow__body">
            {e.description && <p className="lrow__text">{e.description}</p>}
            {products.length > 0 && (
              <ul className="lrow__links" aria-label={`Built at ${e.company}`}>
                {products.map((p) => (
                  <li key={p.name}>
                    {p.url ? (
                      <a href={p.url} target="_blank" rel="noopener" data-track={p.name} data-cursor-label="Visit">
                        {p.name}
                        <ArrowUpRight aria-hidden="true" />
                      </a>
                    ) : (
                      <span>{p.name}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {e.tags.length > 0 && <p className="lrow__tags">{e.tags.join(" · ")}</p>}
          </div>
        )}
      </details>
    </li>
  );
}

/** Rows in the given order; `isOpen` decides which start unfolded. */
export function RoleRows({ items, isOpen }: { items: Experience[]; isOpen: (e: Experience) => boolean }) {
  return (
    <ol className="lrows">
      {items.map((e) => (
        <RoleRow key={e.id} e={e} open={isOpen(e)} />
      ))}
    </ol>
  );
}
