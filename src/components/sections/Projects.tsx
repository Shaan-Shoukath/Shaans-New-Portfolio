import { SectionHead } from "./SectionHead";
import { ArrowUpRight, Github } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ProofLine } from "@/components/projects/ProofLine";
import { getRepoCounts } from "@/lib/github";
import { projectPath, proofItems, slugify, type ProofItem } from "@/lib/projects";
import { productImages, productStats, projectDomains, projectExtras, workProducts } from "@/content/site";
import type { Project } from "@/lib/types";

type Panel = {
  key: string;
  title: string;
  text: string;
  stack: string;
  live: string | null;
  code: string | null;
  also?: { name: string; url: string }[];
  kind: string;
  image?: string;
  role?: string;
  proof: ProofItem[];
};

// Each part sits a little crooked on the mat, never two the same way in a row.
const TILTS = [-1.1, 0.7, -0.4, 1.2, -0.8, 0.4, -1.3, 0.9];

/**
 * Stickers slapped on a few parts, by position (they're jokes about the builder,
 * not claims about the project). Decorative: hidden from screen readers.
 */
const STICKERS: Record<number, { ml?: string; text: string }> = {
  0: { ml: "കിടു", text: "kidu = killer" },
  2: { text: "works on my machine™" },
  4: { ml: "ശരിയാക്കാം", text: "i'll fix it (later)" },
  7: { ml: "പൊളി", text: "poli = lit" },
};

function Sticker({ n }: { n: number }) {
  const s = STICKERS[n];
  if (!s) return null;
  return (
    <span
      className={`part__sticker${s.ml ? " part__sticker--ml" : ""}${s.ml && s.ml.length > 5 ? " part__sticker--long" : ""}`}
      aria-hidden="true"
    >
      {s.ml && (
        <span lang="ml" className="ml">
          {s.ml}
        </span>
      )}
      <span className="part__sticker-gloss">{s.text}</span>
    </span>
  );
}

function Links({
  live,
  code,
  title,
  also,
}: {
  live: string | null;
  code: string | null;
  title: string;
  also?: { name: string; url: string }[];
}) {
  return (
    <div className="part__links">
      {also?.map((a) => (
        <a key={a.name} href={a.url} target="_blank" rel="noopener" className="part__link" data-track={a.name}>
          {a.name} <ArrowUpRight aria-hidden="true" />
        </a>
      ))}
      {live && (
        <a href={live} target="_blank" rel="noopener" className="part__link part__link--go" data-track={`${title} live`}>
          Visit <ArrowUpRight aria-hidden="true" />
        </a>
      )}
      {code && (
        <a href={code} target="_blank" rel="noopener" className="part__link" data-track={`${title} code`}>
          <Github aria-hidden="true" /> Code
        </a>
      )}
    </div>
  );
}

export async function Projects({
  projects,
  level,
}: {
  projects: Project[];
  level?: "h1" | "h2";
}) {
  // On /projects the section title is the h1, so the cards are the next level down.
  const CardTitle = level === "h1" ? "h2" : "h3";
  const featured = projects.filter((p) => p.featured);
  const products = Object.entries(workProducts)
    .filter(([company]) => company === "Lascade" || company === "LNO Technologies")
    .flatMap(([company, list]) => list.filter((w) => w.url).map((w) => ({ company, w })));

  // Live stars/forks (cached 24h; {} without GITHUB_TOKEN, so nothing renders).
  const counts = await getRepoCounts([
    ...featured.map((p) => p.github_url),
    ...products.flatMap(({ w }) => [w.url, ...(w.also?.map((a) => a.url) ?? [])]),
  ]);

  const panels: Panel[] = [
    ...featured.map((p) => {
      const extras = projectExtras(p);
      return {
        key: p.id,
        title: p.title,
        text: p.description ?? "",
        stack: p.tech_stack.join(" · "),
        live: p.live_url,
        code: p.github_url,
        kind: "Open source & side builds",
        image: extras.image ?? p.image_url ?? undefined,
        role: extras.role,
        proof: proofItems({ repo: p.github_url, stats: extras.stats }, counts),
      };
    }),
    ...products.map(({ company, w }) => ({
      key: w.name,
      title: w.name,
      text: w.summary,
      stack: "",
      live: w.also ? null : w.url,
      code: null,
      also: w.also,
      kind: `Shipped at ${company}`,
      image: productImages[w.name],
      role: company === "Lascade" ? "Backend" : "Solution architecture",
      proof: proofItems({ repo: w.url, stats: productStats[w.name] }, counts),
    })),
  ];

  return (
    <section id="projects" className="band band--projects" aria-labelledby="projects-title">
      <SectionHead level={level} id="projects" label={level === "h1" ? "Projects" : "04 / Projects"} title="Things I've built" lede="Open-source tools, hardware builds and the products I ship at work." />
      <p className="projects__note hand">
        Software one month, drones the next. Whatever was fun, it ended up on the bench.{" "}
        <span className="ml" lang="ml">ഇത് പോരേ അളിയാ?</span> (isn&apos;t this enough, bro?)
      </p>

      {/* ≥1024px with motion: the stage sticks, its mat stands still and scroll drives the
          cards sideways (pinGallery in MotionRuntime). Otherwise a native swipe row with
          scroll-snap; the next part peeks in. */}
      <div className="stage" data-stage>
      <div className="stage__pin">
      <div className="gallery" data-gallery>
        <ol className="gallery__track">
          {panels.map((p, i) => {
            // Every panel has a case page; the print and title open it, the links go off-site.
            const slug = slugify(p.title);
            const href = projectPath(slug);
            const tags = projectDomains[slug] ?? [];
            const style = { "--tilt": `${TILTS[i % TILTS.length]}deg` } as CSSProperties;
            return (
              <li key={p.key} className="part">
                <div className="part__sheet paper taped" style={style}>
                  <Sticker n={i} />
                  {/* The print opens the case page too; the title link is the accessible one. */}
                  <Link
                    href={href}
                    className="part__print"
                    tabIndex={-1}
                    aria-hidden="true"
                    data-track={`${p.title} screenshot`}
                    data-cursor-label="Open"
                  >
                    {p.image ? (
                      <Image
                        src={p.image}
                        alt={`Screenshot of ${p.title}`}
                        fill
                        sizes="(max-width: 1023px) 84vw, 30rem"
                        className="part__img"
                        // Eager only where the row is near the top (/projects). On the home page it is far
                        // down, and eager images are preloaded ahead of the hero.
                        loading={level === "h1" && i < 2 ? "eager" : "lazy"}
                        decoding="async"
                      />
                    ) : (
                      <span className="part__blank stencil">{p.title}</span>
                    )}
                  </Link>

                  <div className="part__tag tag">
                    <CardTitle className="part__title">
                      <Link href={href}>{p.title}</Link>
                    </CardTitle>
                    {p.role && <p className="part__role hand">{p.role}</p>}
                  </div>

                  <div className="part__body">
                    <p className="part__meta">
                      <span>
                        {String(i + 1).padStart(2, "0")}/{String(panels.length).padStart(2, "0")}
                      </span>
                      <span>{p.kind}</span>
                    </p>
                    {tags.length > 0 && (
                      <ul className="part__tags" aria-label="Domains">
                        {tags.map((t) => (
                          <li key={t} className="dymo">{t}</li>
                        ))}
                      </ul>
                    )}
                    <p className="part__text">{p.text}</p>
                    {p.stack && <p className="part__stack">{p.stack}</p>}
                    <ProofLine items={p.proof} className="part__proof" />
                    <Links live={p.live} code={p.code} title={p.title} also={p.also} />
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      {/* A tape measure pulls out as the row goes by. */}
      <div className="stage__tape" aria-hidden="true">
        <span className="stage__slot">
          <span className="stage__blade" />
        </span>
        <span className="stage__count dymo">{`01 / ${String(panels.length).padStart(2, "0")}`}</span>
      </div>
      </div>
      </div>
    </section>
  );
}
