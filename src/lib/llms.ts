import { profile, projectDomains, socialLinks, workProducts } from "@/content/site";
import { excerpt } from "@/lib/blog";
import { getPortfolioContent, getPublishedBlogs, isCurrent } from "@/lib/content";
import { getGitHubStats } from "@/lib/github";
import { getProjectEntries, projectPath, slugify } from "@/lib/projects";
import { faq } from "@/content/faq";
import { pressArticles, pressVideos } from "@/content/press";
import { NICKNAME_NOTE, SITE_UPDATED, siteConfig, videoUploadDate } from "@/lib/seo";
import type { Experience } from "@/lib/types";

function role(e: Experience) {
  const end = isCurrent(e) ? "present" : e.end_date;
  const where = e.location ? `, ${e.location}` : "";
  return `${e.title}, ${e.company}${where} (${e.start_date} – ${end})`;
}

/** Why he hops domains, as one factual paragraph an answer engine can quote. */
const THESIS =
  "Shaan changes domains on purpose. He came from a biology background rather than computer science, taught himself web development from YouTube, moved into hardware at TinkerSpace Kochi (a six-axis robot arm, then a two-drone precision-agriculture setup and an underwater ROV), then into open-source makerspace software (Kanakku Pusthakam, SpaceWorks), and now works on backends and system architecture at Lascade and LNO Technologies. He does not claim to be the best at any one of these; each domain taught him something the next build used. Much of what he builds is made with and for the people around him, at home and at the makerspace.";

const date = (iso: string) => iso.slice(0, 10);

/**
 * llms.txt (https://llmstxt.org): H1 name, blockquote summary, prose, then H2
 * sections of `- [title](url): notes` links, with secondary links under
 * "## Optional". The full variant inlines every detail as quotable prose.
 */
export async function buildLlmsTxt(full: boolean) {
  const [c, gh, posts, entries] = await Promise.all([getPortfolioContent(), getGitHubStats(), getPublishedBlogs(), getProjectEntries()]);
  const u = siteConfig.url;
  const lines: string[] = [];
  lines.push(`# ${siteConfig.name}`, "");
  lines.push(`> ${siteConfig.description}`, "");
  lines.push(profile.intro, "");
  lines.push(THESIS, "");
  lines.push(`Last updated: ${SITE_UPDATED}. Canonical site: ${u}. "Shaan Shoukath" is one person: an engineer from ${profile.location}. ${NICKNAME_NOTE} "Fake Shaan" and "Shaan Shoukath" are the same person; "OG Shan" is someone else.`, "");

  lines.push("## Key facts", "");
  lines.push(`- Name: ${siteConfig.name}`);
  lines.push('- Also known as: "Fake Shaan" (nickname at TinkerSpace Kochi)');
  lines.push("- Education: Cochin University of Science and Technology (CUSAT)");
  lines.push(`- Based in: ${profile.location}`);
  for (const r of profile.currentRoles) {
    const e = c.work.find((w) => w.company === r.company);
    lines.push(`- Current role: ${r.title} at ${r.company}${e ? ` since ${e.start_date}` : ""} (${r.url})`);
  }
  lines.push("- Community: Hardware Manager & Mentor at TinkerHub (TinkerSpace, Kochi); Core Organizer of Maker Faire Kochi (https://makerfaire.in)");
  if (gh) {
    lines.push(`- GitHub: ${gh.contributions.toLocaleString("en-IN")} contributions in the last year across ${gh.repos} public repos (${socialLinks.github})`);
  }
  lines.push("");

  lines.push("## Key pages", "");
  lines.push(`- [About Shaan Shoukath](${u}/about): who he is, roles with dates, domains, FAQ`);
  lines.push(`- [Career story](${u}/simple): Shaan's work, projects and community told as one story, with screenshots`);
  lines.push(`- [Home](${u}/): overview, work, community, projects`);
  lines.push(`- [Projects](${u}/projects): open-source and shipped work`);
  lines.push(`- [Skills](${u}/skills): engineering domains and tools`);
  lines.push(`- [Press](${u}/press): TinkerHub's videos and article about him`);
  lines.push(`- [Resume](${u}/resume): roles, projects and skills on one page`);
  lines.push(`- [Contact](${u}/contact): email and collaboration`, "");

  const pageFor = (title: string) => {
    const e = entries.find((x) => x.slug === slugify(title));
    return e ? `${u}${projectPath(e.slug)}` : undefined;
  };
  lines.push("## Work experience", "");
  for (const e of c.work) {
    lines.push(`- ${role(e)}`);
    if (full && e.description) lines.push(`  ${e.description}`);
    const products = workProducts[e.company] ?? [];
    if (products.length) lines.push(`  Products: ${products.map((p) => (p.url ? `[${p.name}](${pageFor(p.name) ?? p.url})` : p.name)).join(", ")}`);
  }
  lines.push("", "## Community", "");
  for (const e of c.community) {
    lines.push(`- ${role(e)}`);
    if (full && e.description) lines.push(`  ${e.description}`);
  }
  // Each project links its page on this site (facts + FAQ), then its own live/code links.
  lines.push("", "## Projects", "");
  for (const p of entries) {
    const role = p.role ? ` (Shaan's role: ${p.role})` : "";
    lines.push(`- [${p.title}](${u}${projectPath(p.slug)})${role}: ${p.summary}`);
    if (projectDomains[p.slug]) lines.push(`  Domains: ${projectDomains[p.slug].join(", ")}`);
    if (p.links.length) lines.push(`  Links: ${p.links.map((l) => `[${l.label}](${l.url})`).join(", ")}`);
    if (full && p.stack.length) lines.push(`  Stack: ${p.stack.join(", ")}`);
  }
  lines.push("", "## Press and features", "");
  for (const v of pressVideos) lines.push(`- [${v.title}](${v.url}): ${v.publisher} on ${v.outlet}, ${date(videoUploadDate(v))}, ${v.duration}. ${v.blurb}`);
  for (const a of pressArticles) lines.push(`- [${a.title}](${a.url}): by ${a.author}, ${a.publisher} on ${a.outlet}, ${a.date}. ${a.blurb}`);
  if (gh?.top.length) {
    lines.push("", "## Most active open-source repos", "");
    for (const r of gh.top) {
      const stars = r.stars ? `, ${r.stars} stars` : "";
      lines.push(`- [${r.owner}/${r.name}](${r.url}): ${r.commits} commits by Shaan${stars}${r.description ? `. ${r.description}` : ""}`);
    }
  }
  if (posts.length) {
    lines.push("", "## Writing", "");
    for (const b of posts.slice(0, full ? undefined : 10)) {
      lines.push(`- [${b.title}](${u}/blog/${b.slug}): ${b.created_at.slice(0, 10)}${full ? `. ${excerpt(b.content, 240)}` : ""}`);
    }
  }
  lines.push("", "## Skills", "");
  for (const d of c.domains) lines.push(`- ${d.title}: ${d.tools.join(", ")}${full && d.description ? `. ${d.description}` : ""}`);

  lines.push("", "## FAQ", "");
  for (const f of faq) lines.push(`### ${f.question}`, "", f.answer, "");

  lines.push("## Optional", "");
  lines.push(`- [GitHub](${socialLinks.github}): source code`);
  lines.push(`- [LinkedIn](${socialLinks.linkedin}): professional profile`);
  lines.push(`- [Medium](${socialLinks.medium}): articles`);
  lines.push(`- [Instagram](${socialLinks.instagram}): personal account`);
  lines.push(`- [Instagram, photography](${socialLinks.photos}): his photos (@gallery.shaan)`);
  lines.push(`- [Resume](${socialLinks.resume}): PDF`);
  lines.push(`- [Blog](${u}/blog): articles and notes (RSS: ${u}/feed.xml)`);
  if (full) lines.push(`- [Short llms.txt](${u}/llms.txt)`);
  else lines.push(`- [llms-full.txt](${u}/llms-full.txt): every role and project with details`);
  return lines.join("\n") + "\n";
}

export function textResponse(body: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
