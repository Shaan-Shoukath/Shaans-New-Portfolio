import { ArrowUpRight } from "lucide-react";
import { profile, socialLinks } from "@/content/site";
import { isCurrent } from "@/lib/content";
import type { Experience } from "@/lib/types";
import { period } from "./RoleBlocks";

function Roles({ items }: { items: Experience[] }) {
  return (
    <ol className="cv__roles">
      {items.map((e) => (
        <li key={e.id}>
          <span className="cv__when">
            {isCurrent(e) && <span className="cv__now">Now</span>}
            {period(e)}
          </span>
          <span className="cv__what">
            <strong>{e.title}</strong>, {e.company}
            {e.location && <span className="cv__where"> · {e.location}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** /resume: a one-sheet summary on paper, built from the same content as the site, plus the PDF. */
export function ResumeSection({ work, community }: { work: Experience[]; community: Experience[] }) {
  return (
    <article className="sheet-page paper cv" aria-labelledby="resume-title">
      <header className="cv__head">
        <p className="dymo">Resume</p>
        <h1 id="resume-title" className="cv__title">
          {profile.name}
        </h1>
        <p className="cv__lede">
          {profile.headline} {profile.location}.
        </p>
        <a href={socialLinks.resume} target="_blank" rel="noopener" className="btn btn--primary" data-track="Resume">
          Open the full resume
          <ArrowUpRight aria-hidden="true" />
        </a>
      </header>
      <h2 className="cv__h2">Work</h2>
      <Roles items={work} />
      <h2 className="cv__h2">Community</h2>
      <Roles items={community} />
    </article>
  );
}
