/**
 * Notebook section: a sticky label column on the mat (strip, stencil title,
 * lede, a count strip, optional controls) beside a sheet of paper holding the
 * list. `sheet` picks the paper: a ruled notebook page (roles, writing) or a
 * parts list (repos).
 */
export function Ledger({
  id,
  index,
  label,
  title,
  lede,
  count,
  note,
  side,
  sheet = "notebook",
  level: Heading = "h2",
  className = "",
  children,
}: {
  id: string;
  /** Two-digit section number shown before the label, e.g. "02". Left off on standalone pages. */
  index?: string;
  label: string;
  title: string;
  lede: string;
  /** Real numbers only, on a label-maker strip under the lede. */
  count?: string;
  /** A small marker note or sticker under the count (memes and Malayalam live here). */
  note?: React.ReactNode;
  /** Extra controls in the sticky column (links). */
  side?: React.ReactNode;
  sheet?: "notebook" | "parts";
  level?: "h1" | "h2";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={`band ledger-band ${className}`} aria-labelledby={`${id}-title`}>
      <div className="ledger">
        <header className="ledger__side">
          <p className="dymo ledger__index" data-scramble>
            {index ? `${index} / ${label}` : label}
          </p>
          <Heading id={`${id}-title`} className="ledger__title" data-split="title">
            {title}
          </Heading>
          <p className="ledger__lede">{lede}</p>
          {count && <p className="dymo dymo--orange ledger__count">{count}</p>}
          {note && <div className="ledger__note">{note}</div>}
          {side}
        </header>
        <div className={`ledger__main paper taped sheet sheet--${sheet}`}>{children}</div>
      </div>
    </section>
  );
}
