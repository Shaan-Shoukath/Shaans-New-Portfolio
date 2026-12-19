import { domainMemes } from "@/content/site";
import type { Domain } from "@/lib/types";
import { Ml, SectionHead } from "./SectionHead";

/**
 * The parts cabinet: one labelled drawer per domain. Shaan hops between them on
 * purpose, so the drawers are all equal: no "main stack" drawer. Each drawer carries a
 * Malayalam sticker (domainMemes in site.ts). Projects live in Projects, tagged by domain.
 * Server-rendered, no scroll pinning.
 */
export function DomainCabinet({ domains, heading: H = "h3" }: { domains: Domain[]; heading?: "h2" | "h3" }) {
  return (
    <ol className="cabinet">
      {domains.map((d, i) => {
        const meme = domainMemes[d.title.toLowerCase()];
        return (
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
            {meme && (
              <p className="drawer__meme hand">
                {meme.line}{" "}
                <span className="ml" lang="ml">
                  {meme.ml}
                </span>{" "}
                <span className="drawer__gloss">({meme.gloss})</span>
              </p>
            )}
          </div>
        </li>
        );
      })}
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
        <p className="cabinet__note hand">
          I hop domains about as often as I hop Linux distros.{" "}
          <span className="cabinet__aside">current distro: ask me next week. drawers open: all of them.</span>
        </p>
        <DomainCabinet domains={domains} />
      </div>
    </section>
  );
}
