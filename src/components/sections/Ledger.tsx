/**
 * Lab-notebook section: a sticky label column (index, title, lede, a count line,
 * optional controls) beside a dense list. Every section below the bench uses it.
 */
export function Ledger({
  id,
  index,
  label,
  title,
  lede,
  count,
  side,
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
  /** One mono line of real numbers under the lede. */
  count?: string;
  /** Extra controls in the sticky column (filter chips). */
  side?: React.ReactNode;
  level?: "h1" | "h2";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={`band ledger-band ${className}`} aria-labelledby={`${id}-title`}>
      <div className="ledger">
        <header className="ledger__side">
          <p className="ledger__index" data-scramble>
            {index ? `${index} / ${label}` : label}
          </p>
          <Heading id={`${id}-title`} className="ledger__title" data-split="title">
            {title}
          </Heading>
          <p className="ledger__lede">{lede}</p>
          {count && <p className="ledger__count">{count}</p>}
          {side}
        </header>
        <div className="ledger__main">{children}</div>
      </div>
    </section>
  );
}
