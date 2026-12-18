import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { ResumeSection } from "@/components/sections/ResumeSection";
import { JsonLd } from "@/components/seo/JsonLd";
import { getPortfolioContent } from "@/lib/content";
import { breadcrumbJsonLd, createPageMetadata } from "@/lib/seo";

export const revalidate = 3600;

export const metadata: Metadata = createPageMetadata({
  title: "Resume: backend engineer and solution architect",
  description:
    "Resume of Shaan Shoukath: backend engineer at Lascade, solution architect at LNO Technologies, with work and community roles.",
  path: "/resume",
  keywords: [
    "Shaan Shoukath resume",
    "Shaan Shoukath CV",
    "full-stack developer resume",
    "creative engineer resume",
  ],
});

export default async function ResumePage() {
  const { work, community } = await getPortfolioContent();
  return (
    <PageShell>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Resume", path: "/resume" },
        ])}
      />
      <ResumeSection work={work} community={community} />
    </PageShell>
  );
}
