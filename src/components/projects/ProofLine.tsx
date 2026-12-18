import type { ProofItem } from "@/lib/projects";

/** Label-maker strip of real numbers ("17★ · 3 FORKS"). Renders nothing when there are none. */
export function ProofLine({ items, className = "" }: { items: ProofItem[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <p className={`dymo proof ${className}`.trim()}>
      {items.map((it, i) => (
        <span key={it.text} className="proof__item">
          {i > 0 && <span className="proof__sep" aria-hidden="true">·</span>}
          <span aria-hidden="true">{it.text}</span>
          <span className="sr-only">{`${it.spoken}${i < items.length - 1 ? "," : ""}`}</span>
        </span>
      ))}
    </p>
  );
}
