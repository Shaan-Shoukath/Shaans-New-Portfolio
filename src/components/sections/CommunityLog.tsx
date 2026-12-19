import { isCurrent } from "@/lib/content";
import type { Experience } from "@/lib/types";
import { Ledger } from "./Ledger";
import { Ml } from "./SectionHead";
import { RoleRows } from "./RoleBlocks";

export function CommunityLog({ items }: { items: Experience[] }) {
  const ordered = [...items.filter(isCurrent), ...items.filter((e) => !isCurrent(e))];
  const now = items.filter(isCurrent).length;
  return (
    <Ledger
      id="community"
      index="03"
      label="Community"
      title="Where I give back"
      lede="Running hardware at TinkerSpace, organizing Maker Faire Kochi, and the events and campus teams along the way."
      count={`${items.length} roles · ${now} active`}
      note={<Ml text="മച്ചാനേ" gloss="hey bro" className="ledger__ml" />}
      className="band--community"
    >
      {/* Only the lead role starts unfolded, so the list stays scannable. */}
      <RoleRows items={ordered} isOpen={(e) => e === ordered[0] && isCurrent(e)} />
    </Ledger>
  );
}
