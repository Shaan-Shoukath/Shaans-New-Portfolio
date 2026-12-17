import { SectionHead } from "./SectionHead";
import { ArrowUpRight, Github } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { projectPath, slugify } from "@/lib/projects";
import { productImages, projectExtras, workProducts } from "@/content/site";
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
};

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
    <div className="project__links">
      {also?.map((a) => (
        <a key={a.name} href={a.url} target="_blank" rel="noopener" className="link-pill" data-track={a.name}>
          {a.name} <ArrowUpRight aria-hidden="true" />
        </a>
      ))}
      {live && (
        <a href={live} target="_blank" rel="noopener" className="link-pill" data-track={`${title} live`}>
          Visit <ArrowUpRight aria-hidden="true" />
        </a>
      )}
      {code && (
        <a href={code} target="_blank" rel="noopener" className="link-pill link-pill--ghost" data-track={`${title} code`}>
          <Github aria-hidden="true" /> Code
        </a>
      )}
    </div>
  );
}

export function Projects({
  projects,
  level,
}: {
  projects: Project[];
  level?: "h1" | "h2";
}) {
  const featured = projects.filter((p) => p.featured);

  const panels: Panel[] = [
    ...featured.map((p) => ({
      key: p.id,
      title: p.title,
      text: p.description ?? "",
      stack: p.tech_stack.join(" · "),
      live: p.live_url,
      code: p.github_url,
      kind: "Open source & side builds",
      image: projectExtras(p).image ?? p.image_url ?? undefined,
      role: projectExtras(p).role,
    })),
    ...Object.entries(workProducts)
      .filter(([company]) => company === "Lascade" || company === "LNO Technologies")
      .flatMap(([company, list]) =>
        list
          .filter((w) => w.url)
          .map((w) => ({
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
          }))
      ),
  ];

  return (
    <section id="projects" className="band band--projects" aria-labelledby="projects-title">
      <SectionHead level={level} id="projects" label={level === "h1" ? "Projects" : "04 / Projects"} title="Things I've built" lede="Open-source tools, hardware builds and the products I ship at work." />

      {/* Desktop: pinned and driven sideways by scroll (MotionRuntime). Phones: a plain stack. */}
      <div className="gallery" data-gallery>
        <ol className="gallery__track">
          {panels.map((p, i) => {
            // Every panel has a case page; the screenshot and title open it, the pills go off-site.
            const href = projectPath(slugify(p.title));
            const screen = p.image ? (
              <Image
                src={p.image}
                alt={`${p.title}: screenshot`}
                fill
                sizes="(max-width: 900px) 92vw, 34rem"
                className="panel__img"
                // The gallery is several screens down: all lazy, so nothing competes with the hero.
                loading="lazy"
                decoding="async"
              />
            ) : (
              <span className="panel__grid" aria-hidden="true" />
            );
            return (
            <li key={p.key} className="panel">
              {/* The screenshot opens the case page too; the title link is the accessible one. */}
              <Link
                href={href}
                className="panel__screen"
                tabIndex={-1}
                aria-hidden="true"
                data-track={`${p.title} screenshot`}
                data-cursor-label="Open"
              >
                {screen}
              </Link>
              <div className="panel__body">
                <p className="panel__meta">
                  <span className="panel__index">
                    {String(i + 1).padStart(2, "0")}/{String(panels.length).padStart(2, "0")}
                  </span>
                  <span>{p.kind}</span>
                  {p.role && <span className="panel__role">{p.role}</span>}
                </p>
                <h3 className="panel__title">
                  <Link href={href}>{p.title}</Link>
                </h3>
                <p className="panel__text">{p.text}</p>
                {p.stack && <p className="panel__stack">{p.stack}</p>}
                <Links live={p.live} code={p.code} title={p.title} also={p.also} />
              </div>
            </li>
            );
          })}
        </ol>
      </div>

    </section>
  );
}
