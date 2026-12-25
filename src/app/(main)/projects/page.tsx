import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { JsonLd } from "@/components/seo/JsonLd";
import { Projects } from "@/components/sections/Projects";
import { Repos } from "@/components/sections/Repos";
import { getPortfolioContent } from "@/lib/content";
import { getGitHubStats } from "@/lib/github";
import { getProjectEntries } from "@/lib/projects";
import { breadcrumbJsonLd, createPageMetadata, projectsPageJsonLd } from "@/lib/seo";

export const revalidate = 3600;

export const metadata: Metadata = createPageMetadata({
  title: "Projects: open source, drones and apps",
  description:
    "Projects by Shaan Shoukath: SpaceWorks makerspace software, makerfaire.in, Arkairo drones, LMusic, and the eSIM and ISP billing products he ships at work.",
  path: "/projects",
});

export default async function ProjectsPage() {
  const [{ projects }, github, entries] = await Promise.all([getPortfolioContent(), getGitHubStats(), getProjectEntries()]);
  return (
    <PageShell>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Projects", path: "/projects" }])} />
      <JsonLd data={projectsPageJsonLd(entries)} />
      <Projects projects={projects} level="h1" />
      <Repos projects={projects} github={github} numbered={false} />
    </PageShell>
  );
}
