import { cache } from "react";
import { productImages, productStats, profile, projectCopy, projectExtras, workProducts, type ProjectStat } from "@/content/site";
import { repoKey, type RepoCounts } from "@/lib/github";
import { getPortfolioContent } from "@/lib/content";
import type { Project } from "@/lib/types";

export type ProjectLink = { label: string; url: string; kind: "live" | "code" | "store" | "download" };

/** One project or shipped product, in the shape every surface uses (gallery, repos, case page, SEO). */
export type ProjectEntry = {
  slug: string;
  title: string;
  summary: string;
  /** Search title (no site name), e.g. "Arkairo: autonomous survey and spray drones". */
  headline: string;
  /** One-sentence direct answer, "X is …" (≤160 chars): meta description, opening line, first FAQ answer. */
  answer: string;
  /** "Open-source & side builds" or "Shipped at Lascade". */
  kind: string;
  /** Set for products built in a job. */
  company?: string;
  role?: string;
  stack: string[];
  image?: string;
  links: ProjectLink[];
  featured: boolean;
  isProduct: boolean;
  /** Single-repo GitHub URL, if any: its stars and forks go on the proof line. */
  repo?: string;
  /** Confirmed usage numbers (site.ts projectMeta / productStats). */
  stats?: ProjectStat[];
};

/** "makerfaire.in" → "makerfaire-in", "eSIM platform" → "esim-platform". */
export function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, " ")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-|-$/g, "");
}

export const projectPath = (slug: string) => `/projects/${slug}`;

/** Names a link by where it goes, so the label is honest ("Google Play", not "Visit"). */
function linkFor(url: string): ProjectLink {
  if (/play\.google\.com/.test(url)) return { label: "Google Play", url, kind: "store" };
  if (/apps\.apple\.com/.test(url)) return { label: "App Store", url, kind: "store" };
  if (/github\.com\/.+\/releases/.test(url)) return { label: "Download (GitHub Releases)", url, kind: "download" };
  if (/github\.com/.test(url)) return { label: "Source on GitHub", url, kind: "code" };
  return { label: `Live: ${new URL(url).hostname.replace(/^www\./, "")}`, url, kind: "live" };
}

// Only the day jobs get product pages; the community products duplicate projects.
const PRODUCT_COMPANIES = profile.currentRoles.map((r) => r.company);

function fromProject(p: Project): Omit<ProjectEntry, "headline" | "answer"> {
  const extras = projectExtras(p);
  const links = [p.live_url, p.github_url].filter((u): u is string => Boolean(u)).map(linkFor);
  return {
    slug: slugify(p.title),
    title: p.title,
    summary: p.description ?? "",
    kind: "Open-source & side builds",
    role: extras.role,
    stack: p.tech_stack,
    image: extras.image ?? p.image_url ?? undefined,
    links,
    featured: p.featured,
    isProduct: false,
    repo: repoKey(p.github_url) ? (p.github_url as string) : undefined,
    stats: extras.stats,
  };
}

/** First sentence, trimmed to a search-snippet length. */
function snippet(text: string) {
  const first = text.match(/^.*?[.!?](\s|$)/)?.[0]?.trim() ?? text;
  return first.length > 158 ? `${first.slice(0, 155).replace(/\s+\S*$/, "")}…` : first;
}

/** Curated copy from `projectCopy`; a project added in the admin falls back to its own first sentence. */
function withCopy(e: Omit<ProjectEntry, "headline" | "answer">): ProjectEntry {
  const copy = projectCopy[e.slug];
  return {
    ...e,
    headline: copy?.headline ?? (e.isProduct ? `${e.title}, shipped at ${e.company}` : `${e.title}: project by Shaan Shoukath`),
    answer: copy?.answer ?? snippet(e.summary),
  };
}

/** Pure: projects (CMS or site.ts) + products shipped at the current jobs. */
export function buildProjectEntries(projects: Project[]): ProjectEntry[] {
  const own = [...projects.filter((p) => p.featured), ...projects.filter((p) => !p.featured)].map(fromProject);
  const products = PRODUCT_COMPANIES.flatMap((company) =>
    (workProducts[company] ?? [])
      .filter((w) => w.url)
      .map((w): Omit<ProjectEntry, "headline" | "answer"> => {
        const job = profile.currentRoles.find((r) => r.company === company);
        return {
          slug: slugify(w.name),
          title: w.name,
          summary: w.summary,
          kind: `Shipped at ${company}`,
          company,
          role: job ? `${job.title} at ${company}` : undefined,
          stack: [],
          image: productImages[w.name],
          links: w.also ? w.also.map((a) => ({ ...linkFor(a.url), label: `${a.name}: ${new URL(a.url).hostname.replace(/^www\./, "")}` })) : [linkFor(w.url as string)],
          featured: true,
          isProduct: true,
          stats: productStats[w.name],
        };
      })
  );
  // First one wins if two titles slugify alike.
  const seen = new Set<string>();
  return [...own, ...products].filter((e) => e.slug && !seen.has(e.slug) && seen.add(e.slug)).map(withCopy);
}

export const getProjectEntries = cache(async () => buildProjectEntries((await getPortfolioContent()).projects));

/** The case-page path for a project title, if it has one. */
export function pathForTitle(entries: ProjectEntry[], title: string) {
  const slug = slugify(title);
  return entries.some((e) => e.slug === slug) ? projectPath(slug) : undefined;
}

/** Question-and-answer pairs from the entry's own facts (shown on the page and sent as FAQPage). */
export function projectFaq(e: ProjectEntry) {
  const who = e.isProduct
    ? `${e.title} is a ${e.company} product. Shaan Shoukath, an engineer from Kochi, India, works on it as ${e.role ?? "an engineer"}.`
    : `Shaan Shoukath, an engineer from Kochi, India${e.role ? ` (${e.role})` : ""}.`;
  const faq = [
    { q: `What is ${e.title}?`, a: e.answer.endsWith("…") ? e.summary : e.answer },
    { q: `Who built ${e.title}?`, a: who },
  ];
  if (e.stack.length) faq.push({ q: `What is ${e.title} built with?`, a: `${e.stack.join(", ")}.` });
  if (e.links.length) {
    faq.push({
      q: `Where can I find ${e.title}?`,
      a: e.links.map((l) => `${l.label.replace(/:.*/, "")}: ${l.url}`).join(". ") + ".",
    });
  }
  return faq.filter((f) => f.a);
}

/** One label-maker item: `text` is printed on the strip, `spoken` is what a screen reader hears. */
export type ProofItem = { text: string; spoken: string };

const num = (n: number) => n.toLocaleString("en-US");

/**
 * The proof line for a project, e.g. "17★ · 3 forks · 1,000+ users": live GitHub
 * stars and forks (zeros left out) then the confirmed usage stats. Empty = render nothing.
 */
export function proofItems(
  { repo, stats }: { repo?: string | null; stats?: ProjectStat[] },
  counts: Record<string, RepoCounts>
): ProofItem[] {
  const items: ProofItem[] = [];
  const c = counts[repoKey(repo) ?? ""];
  if (c?.stars) items.push({ text: `${num(c.stars)}★`, spoken: `${num(c.stars)} GitHub ${c.stars === 1 ? "star" : "stars"}` });
  if (c?.forks) items.push({ text: `${num(c.forks)} ${c.forks === 1 ? "fork" : "forks"}`, spoken: `${num(c.forks)} ${c.forks === 1 ? "fork" : "forks"}` });
  for (const s of stats ?? []) items.push({ text: `${s.value} ${s.label}`, spoken: `${s.value} ${s.label}, as of ${s.asOf}` });
  return items;
}
