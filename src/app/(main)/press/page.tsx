import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { JsonLd } from "@/components/seo/JsonLd";
import { Press } from "@/components/sections/Press";
import { breadcrumbJsonLd, createPageMetadata } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "Press: Meet the Maker videos and Maker of the Month",
  description:
    "Shaan Shoukath in the press: TinkerHub's Meet the Maker interview and its extended cut with Fake Shaan, and the Maker of the Month (Oct '26) profile on open-source tools for makerspaces.",
  path: "/press",
});

export default function PressPage() {
  return (
    <PageShell>
      {/* The VideoObject and Article nodes live in the home page graph; this page only adds its breadcrumb. */}
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Press", path: "/press" }])} />
      <Press level="h1" full />
    </PageShell>
  );
}
