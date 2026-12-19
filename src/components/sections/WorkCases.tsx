import { profile } from "@/content/site";
import { isCurrent } from "@/lib/content";
import type { Experience } from "@/lib/types";
import { Ledger } from "./Ledger";
import { RoleRows } from "./RoleBlocks";
import { Ml } from "./SectionHead";

export function WorkCases({ items }: { items: Experience[] }) {
  // The day jobs start unfolded; internships and earlier roles stay folded.
  const isDayJob = (e: Experience) => isCurrent(e) && profile.currentRoles.some((r) => r.company === e.company);
  const ordered = [...items.filter(isDayJob), ...items.filter((e) => !isDayJob(e))];
  const now = ordered.filter(isDayJob).length;
  return (
    <Ledger
      id="work"
      index="02"
      label="Work"
      title="Systems I ship for a living"
      lede="Backends for travel and eSIM at Lascade, and the platform behind Kerala's cable TV and broadband operators at LNO."
      count={`${items.length} roles · ${now} current`}
      note={
        <p className="hand ledger__hand">
          works on my machine, and in prod. <Ml text="സെറ്റ് ആണ്" gloss="it's sorted" />
        </p>
      }
      className="band--work"
    >
      <RoleRows items={ordered} isOpen={isDayJob} />
    </Ledger>
  );
}
