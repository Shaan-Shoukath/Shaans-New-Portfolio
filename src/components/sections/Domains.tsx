import type { Domain } from "@/lib/types";
import { DomainCabinet } from "./DomainsStory";
import { Ml, SectionHead } from "./SectionHead";

/** /skills: the same parts cabinet as the home page, under the page's h1. */
export function Domains({ domains }: { domains: Domain[] }) {
  return (
    <section id="domains" className="band domains" aria-labelledby="domains-title">
      <div className="domains__inner">
        <SectionHead
          id="domains"
          level="h1"
          label="Skills"
          title="What I build"
          lede="One engineer, many layers. I pick up whichever one is the most fun to learn next."
          sticker={<Ml text="പഠിക്കാൻ രസമാണ്" gloss="learning is fun" />}
        />
        <DomainCabinet domains={domains} heading="h2" />
      </div>
    </section>
  );
}
