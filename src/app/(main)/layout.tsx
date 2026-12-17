import { Analytics } from "@/components/analytics/Analytics";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { IntroLoader } from "@/components/layout/IntroLoader";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { Cursor } from "@/components/motion/Cursor";
import { MotionRuntime } from "@/components/motion/MotionRuntime";
import { socialLinks } from "@/content/site";
import { getSearchIndex } from "@/lib/search-index";
import "./portfolio.css";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  // Same cached, cookie-less reads as the pages, so this keeps them static.
  const searchIndex = await getSearchIndex();
  return (
    <div className="film-grain">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <div className="scroll-progress" aria-hidden="true" />
      <SiteHeader resumeUrl={socialLinks.resume} />
      {children}
      <CommandPalette items={searchIndex} />
      <IntroLoader />
      <Cursor />
      <MotionRuntime />
      <Analytics />
    </div>
  );
}
