import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Ml, SectionHead } from "./SectionHead";

type Role = { role: string; org: string; since: string };

/** The intro on an index card taped to the mat; what I'm doing now on label-maker strips beside it. */
export function Statement({ text, now }: { text: string; now: Role[] }) {
  return (
    <section className="band statement" aria-labelledby="statement-title">
      <div className="statement__inner">
        <SectionHead
          id="statement"
          label="01 / About"
          title="Hi, I'm Shaan"
          lede="Software, hardware and the communities that build them."
          sticker={<Ml text="എന്താ മോനേ" gloss="what's up, buddy?" />}
        />
        <div className="statement__grid">
          <div className="statement__now" data-reveal>
            <p className="statement__now-title">Currently</p>
            <ul>
              {now.map((r) => (
                <li key={r.org + r.role}>
                  <span className="dymo statement__org">{r.org}</span>
                  <span className="statement__role">{r.role}</span>
                  <span className="statement__since">since {r.since}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="statement__card-wrap" data-reveal>
            <div className="statement__card paper taped">
              <p className="statement__text">{text.replace(/^Hi, I'm Shaan, an/, "An")}</p>
              <Link href="/about" className="statement__more">
                More about me
                <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
