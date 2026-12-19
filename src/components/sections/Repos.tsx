import { ArrowUpRight } from "lucide-react";
import { github as gh } from "@/content/site";
import type { GitHubStats } from "@/lib/github";
import { projectPath, slugify } from "@/lib/projects";
import type { Project } from "@/lib/types";
import { Ledger } from "./Ledger";
import { Ml } from "./SectionHead";
import { RepoIndex, type RepoItem } from "./RepoIndex";

// First match wins, so a drone repo written in Python files under hardware, not backend.
const CATEGORIES: [string, RegExp][] = [
  ["hardware", /\b(ros|ardupilot|mavros|arduino|esp32|esp-idf|firmware|drone|robot\w*|raspberry|iot|pcb|kicad|embedded|c\+\+|lora)\b/i],
  ["apps", /\b(kotlin|swift\w*|flutter|dart|android|ios|wear os|jetpack|compose)\b/i],
  ["backend", /\b(django|fastapi|flask|celery|postgres\w*|prisma|api|backend|server|go|rust|java|mcp|earth engine)\b/i],
  ["web", /\b(next\.?js|react|nuxt|vite|vue|svelte|astro|typescript|javascript|html|css|website|web)\b/i],
];
const ORDER = ["backend", "hardware", "web", "apps", "tools"];

function categorize(text: string) {
  return CATEGORIES.find(([, re]) => re.test(text))?.[0] ?? "tools";
}

const count = (n: number) => n.toLocaleString("en-IN");

/**
 * "On GitHub" (real repos ranked by github.ts) and the non-featured projects,
 * as one filterable index. Featured projects stay in the gallery above.
 */
export function Repos({
  projects,
  github,
  numbered = true,
}: {
  projects: Project[];
  github?: GitHubStats | null;
  /** Off on /projects, where the home page's section numbers mean nothing. */
  numbered?: boolean;
}) {
  const byRepo = new Map(projects.filter((p) => p.github_url).map((p) => [p.github_url!.toLowerCase(), p.title]));
  const fromGitHub: RepoItem[] = (github?.top ?? []).map((r) => ({
    key: r.url,
    page: byRepo.has(r.url.toLowerCase()) ? projectPath(slugify(byRepo.get(r.url.toLowerCase())!)) : undefined,
    name: r.name,
    meta: [
      r.owner,
      ...(r.language ? [r.language] : []),
      ...(r.stars >= gh.minStars ? [`★ ${r.stars}`] : []),
      `${count(r.commits)} commits`,
    ],
    description: r.description,
    live: null,
    code: r.url,
    category: categorize(`${r.name} ${r.language ?? ""} ${r.description ?? ""}`),
  }));
  const seen = new Set(fromGitHub.map((r) => r.code?.toLowerCase()));
  const fromSite: RepoItem[] = projects
    .filter((p) => !p.featured && !seen.has(p.github_url?.toLowerCase()))
    .map((p) => ({
      key: p.id,
      name: p.title,
      page: projectPath(slugify(p.title)),
      meta: p.tech_stack.slice(0, 4),
      description: p.description,
      live: p.live_url,
      code: p.github_url,
      category: categorize(`${p.tech_stack.join(" ")} ${p.description ?? ""}`),
    }));
  const items = [...fromGitHub, ...fromSite];
  if (!items.length) return null;
  const categories = ORDER.filter((c) => items.some((i) => i.category === c));

  const stats = github
    ? `${count(github.contributions)} contributions this year · ${github.repos} public repos${
        github.orgs > 0 ? ` · ${github.orgs} ${github.orgs === 1 ? "org" : "orgs"}` : ""
      }`
    : `${items.length} repos & experiments`;

  return (
    <Ledger
      id="repos"
      index={numbered ? "05" : undefined}
      label="Repos"
      title="Code in the open"
      lede="My most active repos on GitHub and the smaller experiments around them."
      count={stats}
      sheet="parts"
      note={
        <p className="hand ledger__hand">
          some of these even have READMEs. <Ml text="ഇതൊക്കെ എന്ത്" gloss="what's all this, then?" />
        </p>
      }
      className="band--repos"
      side={
        <a href={`https://github.com/${gh.user}`} target="_blank" rel="noopener" className="ledger__link" data-track="GitHub profile">
          github.com/{gh.user} <ArrowUpRight aria-hidden="true" />
        </a>
      }
    >
      <RepoIndex items={items} categories={categories} />
    </Ledger>
  );
}
