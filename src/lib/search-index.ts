import { socialLinks } from "@/content/site";
import { getPortfolioContent, getPublishedBlogs } from "@/lib/content";
import { getProjectEntries, projectPath } from "@/lib/projects";

export type SearchItem = {
  group: "Go to" | "Pages" | "Projects" | "Roles" | "Writing" | "Elsewhere";
  title: string;
  /** Short right-hand hint, e.g. the company or the post date. */
  hint?: string;
  /** Extra words that should match but are not shown. */
  keywords?: string;
  /** "/#work" scrolls on the home page; "http…" opens a new tab; anything else is a route. */
  href: string;
};

/** Everything the ⌘K palette can jump to, built on the server from the same content as the pages. */
export async function getSearchIndex(): Promise<SearchItem[]> {
  const [content, posts, entries] = await Promise.all([getPortfolioContent(), getPublishedBlogs(), getProjectEntries()]);

  const sections: SearchItem[] = [
    { group: "Go to", title: "About", href: "/#statement-title", keywords: "intro hi" },
    { group: "Go to", title: "Domains", href: "/#domains", keywords: "skills stack" },
    { group: "Go to", title: "Work", href: "/#work", keywords: "jobs experience career" },
    { group: "Go to", title: "Community", href: "/#community", keywords: "volunteer maker tinkerhub" },
    { group: "Go to", title: "Projects", href: "/#projects", keywords: "gallery built" },
    { group: "Go to", title: "Repos", href: "/#repos", keywords: "github code open source" },
    { group: "Go to", title: "In the press", href: "/#press", keywords: "tinkerhub meet the maker maker of the month video podcast fake shaan" },
    { group: "Go to", title: "Guestbook", href: "/#guestbook", keywords: "sign doodle draw whiteboard oppu" },
    { group: "Go to", title: "Contact", href: "/#contact", keywords: "email hire talk" },
  ];
  const pages: SearchItem[] = [
    { group: "Pages", title: "About me", href: "/about", keywords: "faq bio" },
    { group: "Pages", title: "All projects", href: "/projects" },
    { group: "Pages", title: "Skills", href: "/skills", keywords: "tools domains" },
    { group: "Pages", title: "Press", href: "/press", keywords: "videos interview article" },
    { group: "Pages", title: "Blog", href: "/blog", keywords: "writing posts journal" },
  ];
  const projects: SearchItem[] = entries.map((e) => ({
    group: "Projects",
    title: e.title,
    hint: e.company ?? e.stack.slice(0, 2).join(" · "),
    keywords: `${e.stack.join(" ")} ${e.summary}`,
    href: projectPath(e.slug),
  }));
  const roles: SearchItem[] = [...content.work, ...content.community].map((e) => ({
    group: "Roles",
    title: `${e.title}, ${e.company}`,
    hint: e.start_date,
    keywords: e.tags.join(" "),
    href: `/#role-${e.id}`,
  }));
  const writing: SearchItem[] = posts.map((p) => ({
    group: "Writing",
    title: p.title,
    hint: p.tags[0],
    keywords: p.tags.join(" "),
    href: `/blog/${p.slug}`,
  }));
  const elsewhere: SearchItem[] = [
    { group: "Elsewhere", title: "GitHub", href: socialLinks.github },
    { group: "Elsewhere", title: "LinkedIn", href: socialLinks.linkedin },
    { group: "Elsewhere", title: "Medium", href: socialLinks.medium },
    { group: "Elsewhere", title: "Instagram", href: socialLinks.instagram, keywords: "shaan.shoukath" },
    { group: "Elsewhere", title: "Photography (Instagram)", href: socialLinks.photos, keywords: "gallery.shaan photos" },
    { group: "Elsewhere", title: "Resume (PDF)", href: socialLinks.resume, keywords: "cv" },
    { group: "Elsewhere", title: "RSS feed", href: "/feed.xml" },
  ];
  return [...sections, ...pages, ...projects, ...roles, ...writing, ...elsewhere];
}
