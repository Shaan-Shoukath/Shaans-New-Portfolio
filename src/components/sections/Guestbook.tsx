import { GuestbookPad } from "@/components/guestbook/GuestbookPad";
import { MarkCard } from "@/components/guestbook/MarkCard";
import { PendingMarks } from "@/components/guestbook/PendingMarks";
import { markDate } from "@/components/guestbook/board";
import { MiniShaan } from "@/components/mini-shaan/MiniShaan";
import { getGuestbookWall } from "@/lib/guestbook";

/**
 * Guestbook: visitors leave a doodle + name + note on the bench's whiteboard.
 * The wall is server-rendered from approved marks (no client fetching); the
 * visitor's own pending marks are added on their screen only, from localStorage.
 */
export async function Guestbook() {
  const { entries, total } = await getGuestbookWall();
  const latest = entries[0]?.created_at;

  return (
    <section id="guestbook" className="gb wrap" aria-labelledby="guestbook-title">
      <header className="bench-head gb__head">
        <span className="dymo bench-head__index">Guestbook</span>
        <h2 id="guestbook-title" className="bench-head__title gb__title">
          Sign the bench
        </h2>
        <p className="gb__aside hand">
          Leave your{" "}
          <span lang="ml" className="ml" title="oppu: signature">
            ഒപ്പ്
          </span>{" "}
          <span className="gb-gloss">(oppu, a signature)</span>. Draw anything: a drone, a cat, a bug you fixed at 3am.
          Shaan checks each one before it goes up.
        </p>
        {total > 0 && (
          <p className="gb__count">
            <span className="dymo">
              {total} {total === 1 ? "mark" : "marks"} left on the bench
            </span>
            {latest && (
              <span className="dymo dymo--orange">
                latest <time dateTime={latest}>{markDate(latest)}</time>
              </span>
            )}
          </p>
        )}
      </header>

      <div className="gb__layout">
        <GuestbookPad />

        <div className="gb-wall">
          <h3 id="gb-wall-title" className="gb-sr">
            Marks on the whiteboard
          </h3>
          <span className="gb-wall__magnet gb-wall__magnet--l" aria-hidden="true" />
          <span className="gb-wall__magnet gb-wall__magnet--r" aria-hidden="true" />
          <ul className="gb-wall__marks">
            <PendingMarks approvedIds={entries.map((e) => e.id)} />
            {entries.map((entry, i) => (
              <MarkCard key={entry.id} entry={entry} index={i} />
            ))}
          </ul>
          {total === 0 && (
            <div className="gb-wall__empty">
              <MiniShaan state="wait" size={96} />
              <p className="hand">
                <span lang="ml" className="ml" title="machaane: hey bro">
                  മച്ചാനേ
                </span>{" "}
                <span className="gb-gloss">(hey bro)</span>, the board is spotless. Suspiciously spotless. First mark
                gets bragging rights forever.
              </p>
            </div>
          )}
          <span className="gb-wall__tray" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
