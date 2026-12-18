import type { Domain } from "@/lib/types";
import { Ml, SectionHead } from "./SectionHead";

/**
 * The parts cabinet: one labelled drawer per domain. Shaan hops between them on
 * purpose, so the drawers are all equal: no "main stack" drawer. Server-rendered,
 * no scroll pinning; a drawer slides out a little on hover/focus-within.
 */
export function DomainCabinet({ domains, heading: H = "h3" }: { domains: Domain[]; heading?: "h2" | "h3" }) {
  return (
    <ol className="cabinet">
      {domains.map((d, i) => (
        <li key={d.id} className="drawer" data-reveal>
          <div className="drawer__front">
            <span className="drawer__no" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <H className="drawer__label">{d.title}</H>
            <span className="drawer__pull" aria-hidden="true" />
          </div>
          <div className="drawer__body">
            {d.description && <p className="drawer__text">{d.description}</p>}
            {d.tools.length > 0 && (
              <ul className="drawer__tools" aria-label={`${d.title} tools`}>
                {d.tools.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Home: the domain-hopper story. He jumps domains to learn whatever is fun right now. */
export function DomainsStory({ domains }: { domains: Domain[] }) {
  return (
    <section id="domains" className="band domains" aria-labelledby="domains-title">
      <div className="domains__inner">
        <SectionHead
          id="domains"
          label="Domains"
          title="I hop domains on purpose"
          lede="Whatever is fun to learn right now: from the API that charges a card to the drone that sprays a field."
          sticker={<Ml text="പഠിക്കാൻ രസമാണ്" gloss="learning is fun" />}
        />
        <p className="cabinet__note hand" aria-hidden="true">
          drawers currently open: all of them
        </p>
        <DomainCabinet domains={domains} />
      </div>
    </section>
  );
}
