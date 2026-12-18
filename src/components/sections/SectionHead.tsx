/**
 * Section heading on the mat: a label-maker strip (section number / name), the
 * stencil title, and the one-line description as a marker note. An optional
 * sticker (a Malayalam word with its gloss, a meme caption) sits beside the note.
 */
export function SectionHead({
  id,
  label,
  title,
  lede,
  sticker,
  level: Heading = "h2",
}: {
  id: string;
  label: string;
  title: string;
  lede: string;
  sticker?: React.ReactNode;
  /** h1 when the section is the whole page (/projects, /contact); h2 on the home page. */
  level?: "h1" | "h2";
}) {
  return (
    <header className="bench-head sec-head">
      <p className="bench-head__index dymo" data-scramble>
        {label}
      </p>
      <Heading id={`${id}-title`} className="bench-head__title sec-head__title" data-split="title">
        {title}
      </Heading>
      <p className="bench-head__note">{lede}</p>
      {sticker && <div className="sec-head__sticker">{sticker}</div>}
    </header>
  );
}

/** A Malayalam word or phrase with its English meaning. Always lang="ml". */
export function Ml({ text, gloss, className = "" }: { text: string; gloss: string; className?: string }) {
  return (
    <span className={`ml-note ${className}`}>
      <span className="ml" lang="ml">
        {text}
      </span>{" "}
      <span className="ml-note__gloss">({gloss})</span>
    </span>
  );
}
