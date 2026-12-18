import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Download,
  Github,
  Smartphone,
} from "lucide-react";
import { PageShell } from "@/components/layout/PageShell";
import { ProofLine } from "@/components/projects/ProofLine";
import { JsonLd } from "@/components/seo/JsonLd";
import { getRepoCounts } from "@/lib/github";
import {
  getProjectEntries,
  projectFaq,
  projectPath,
  proofItems,
  type ProjectLink,
} from "@/lib/projects";
import { createPageMetadata, projectJsonLd } from "@/lib/seo";

export const revalidate = 3600;
// A project added in the admin gets its page on first visit, then it is cached.
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await getProjectEntries()).map((e) => ({ slug: e.slug }));
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const e = (await getProjectEntries()).find((x) => x.slug === slug);
  if (!e) return {};
  return createPageMetadata({
    title: e.headline,
    description: e.answer,
    path: projectPath(e.slug),
    image: e.image,
    keywords: [
      e.title,
      ...e.stack,
      ...(e.company ? [e.company] : []),
      "Shaan Shoukath",
    ],
  });
}

const ICON = {
  live: ArrowUpRight,
  code: Github,
  store: Smartphone,
  download: Download,
} as const;

function LinkPill({ link, primary }: { link: ProjectLink; primary: boolean }) {
  const Icon = ICON[link.kind];
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener"
      className={`btn ${primary ? "btn--primary" : "btn--ghost"}`}
      data-track={link.label}
    >
      {link.label}
      <Icon aria-hidden="true" />
    </a>
  );
}

export default async function ProjectPage({ params }: Params) {
  const { slug } = await params;
  const entries = await getProjectEntries();
  const i = entries.findIndex((x) => x.slug === slug);
  if (i < 0) notFound();
  const e = entries[i];
  const prev = entries[(i - 1 + entries.length) % entries.length];
  const next = entries[(i + 1) % entries.length];
  const faq = projectFaq(e);
  // Live stars/forks (cached 24h, none without GITHUB_TOKEN) + confirmed usage numbers.
  const proof = proofItems(e, await getRepoCounts([e.repo]));

  return (
    <PageShell>
      <JsonLd data={projectJsonLd(e, faq)} />
      <article className="case wrap" aria-labelledby="case-title">
        <nav aria-label="Breadcrumb" className="case__crumbs">
          <ol>
            <li>
              <Link href="/">Home</Link>
            </li>
            <li>
              <Link href="/projects">Projects</Link>
            </li>
            <li aria-current="page">{e.title}</li>
          </ol>
        </nav>

        <header className="case__head">
          <p className="case__kind dymo">{e.kind}</p>
          <h1 id="case-title" className="case__title">
            {e.title}
          </h1>
          {/* The direct answer ("X is …") opens the page: search snippets and AI answers quote it. */}
          <p className="case__lede">{e.answer}</p>
          {e.summary && e.summary !== e.answer && (
            <p className="case__summary">{e.summary}</p>
          )}
          {e.links.length > 0 && (
            <div className="case__links">
              {e.links.map((l, n) => (
                <LinkPill key={l.url} link={l} primary={n === 0} />
              ))}
            </div>
          )}
        </header>

        {e.image && (
          <figure className="case__shot paper taped">
            <span className="case__frame">
            <Image
              src={e.image}
              alt={`${e.title}: screenshot`}
              fill
              priority
              sizes="(max-width: 900px) 100vw, 1200px"
              className="case__img"
            />
            </span>
          </figure>
        )}

        <div className="case__body">
          {/* The datasheet: a paper spec sheet taped to the mat. */}
          <aside className="case__sheet paper taped" aria-label="Key facts">
            <p className="case__sheet-head" aria-hidden="true">
              <span className="stencil">Spec sheet</span>
              <span className="hand">{e.title}</span>
            </p>
            <dl className="case__facts">
              <div>
                <dt>Type</dt>
                <dd>
                  {e.isProduct
                    ? `Product, ${e.company}`
                    : "Open-source / side project"}
                </dd>
              </div>
              <div>
                <dt>Built by</dt>
                <dd>
                  <Link href="/about">Shaan Shoukath</Link>
                  {e.role && <span className="case__role">{e.role}</span>}
                </dd>
              </div>
              {proof.length > 0 && (
                <div>
                  <dt>Proof</dt>
                  <dd>
                    <ProofLine items={proof} />
                    {e.stats?.map((s) => (
                      <span key={s.label} className="case__asof">
                        {s.value} {s.label}: as of {s.asOf}
                        {s.source ? `, ${s.source}` : ""}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
              {e.stack.length > 0 && (
                <div>
                  <dt>Stack</dt>
                  <dd>{e.stack.join(" · ")}</dd>
                </div>
              )}
              {e.links.length > 0 && (
                <div>
                  <dt>Links</dt>
                  <dd>
                    <ul className="case__urls">
                      {e.links.map((l) => (
                        <li key={l.url}>
                          <a
                            href={l.url}
                            target="_blank"
                            rel="noopener"
                            data-track={`${e.title} ${l.kind}`}
                          >
                            {l.url
                              .replace(/^https?:\/\/(www\.)?/, "")
                              .replace(/\/$/, "")}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </dd>
                </div>
              )}
            </dl>
          </aside>

          <section className="case__faq" aria-labelledby="faq-title">
            <h2 id="faq-title" className="case__h2">
              Questions
            </h2>
            {faq.map((f) => (
              <div key={f.q} className="case__qa">
                <h3>{f.q}</h3>
                <p>{f.a}</p>
              </div>
            ))}
          </section>
        </div>

        <nav aria-label="More projects" className="case__pager">
          <Link href={projectPath(prev.slug)} rel="prev">
            <ArrowLeft aria-hidden="true" />
            <span>
              <small>Previous</small>
              {prev.title}
            </span>
          </Link>
          <Link href={projectPath(next.slug)} rel="next" className="case__next">
            <span>
              <small>Next</small>
              {next.title}
            </span>
            <ArrowRight aria-hidden="true" />
          </Link>
        </nav>
      </article>
    </PageShell>
  );
}
