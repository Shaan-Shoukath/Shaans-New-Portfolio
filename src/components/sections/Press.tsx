import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { VideoEmbed } from "@/components/press/VideoEmbed";
import { pressArticles, pressVideos } from "@/content/press";
import { Ml, SectionHead } from "./SectionHead";

/**
 * Press: TinkerHub's two Meet the Maker videos as prints taped to the mat, and the
 * Maker of the Month profile as a newspaper cutting. The VideoObject/Article JSON-LD
 * for these lives in homeJsonLd (seo.ts), so this section must keep showing them.
 */
export function Press({ level = "h2", full = false }: { level?: "h1" | "h2"; full?: boolean }) {
  // On /press the section title is the h1, so the items are the next level down.
  const ItemTitle = level === "h1" ? "h2" : "h3";
  return (
    <section id="press" className="band band--press" aria-labelledby="press-title">
      <SectionHead
        level={level}
        id="press"
        label={level === "h1" ? "Press" : "On the record"}
        title="In the press"
        lede="TinkerHub filmed me twice and wrote me up once. At TinkerSpace I'm “Fake Shaan”: OG Shan runs the place, I run the parts."
        sticker={<Ml text="ഒരു രക്ഷയുമില്ല" gloss="next level, apparently" />}
      />

      <div className="press">
        {pressVideos.map((v, i) => (
          <article key={v.id} className="press__video paper taped" style={{ "--tilt": i ? "0.8deg" : "-0.9deg" } as React.CSSProperties}>
            <VideoEmbed id={v.youtubeId} title={v.title} duration={v.duration} />
            <div className="press__body">
              <p className="press__meta">
                {v.publisher} · YouTube · <time dateTime={v.date}>{v.dateLabel}</time>
              </p>
              <ItemTitle className="press__title">{v.heading}</ItemTitle>
              <p className="press__blurb">{v.blurb}</p>
              <a className="press__link" href={v.url} target="_blank" rel="noopener" data-track={`press-${v.id}`}>
                Watch on YouTube <ArrowUpRight aria-hidden="true" />
              </a>
            </div>
          </article>
        ))}

        {pressArticles.map((a) => (
          <article key={a.id} className="press__cutting paper">
            <p className="press__masthead">
              <span>{a.publisher} · {a.outlet}</span>
              <time dateTime={a.date}>{a.dateLabel}</time>
            </p>
            <p className="press__kicker stencil">{a.kicker}</p>
            <p className="press__stamp" aria-hidden="true">
              {a.stamp}
            </p>
            <ItemTitle className="press__title">{a.heading}</ItemTitle>
            <p className="press__blurb">{a.blurb}</p>
            <p className="press__byline">By {a.author}</p>
            <a className="press__link" href={a.url} target="_blank" rel="noopener" data-track={`press-${a.id}`}>
              Read the article <ArrowUpRight aria-hidden="true" />
            </a>
          </article>
        ))}
      </div>

      {!full && (
        <p className="press__more">
          <Link href="/press" className="btn btn--ghost">
            All press
          </Link>
        </p>
      )}
    </section>
  );
}
