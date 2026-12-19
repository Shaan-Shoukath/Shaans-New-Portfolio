import { ArrowUpRight } from "lucide-react";
import { socialLinks } from "@/content/site";
import { Ml, SectionHead } from "./SectionHead";

const EMAIL = "shaanshoukath4522@gmail.com";

// Real build stamp from Vercel's git metadata; "local build" in dev.
const SHA = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;
const BUILD = SHA ? `build ${SHA.slice(0, 7)}` : "local build";

const socials = [
  { label: "GitHub", href: socialLinks.github },
  { label: "LinkedIn", href: socialLinks.linkedin },
  { label: "Medium", href: socialLinks.medium },
  { label: "Instagram", href: socialLinks.instagram },
  { label: "Photos (@gallery.shaan)", href: socialLinks.photos },
  { label: "Resume", href: socialLinks.resume },
];

/** Contact: one clear action, on a parcel label. The address stays out of the visible page. */
export function Contact({ level }: { level?: "h1" | "h2" } = {}) {
  return (
    <section id="contact" className="band band--contact" aria-labelledby="contact-title">
      <div className="contact__inner">
        <SectionHead
          level={level}
          id="contact"
          label={level === "h1" ? "Contact" : "07 / Contact"}
          title="Got something to build?"
          lede="Open to freelance work, collaborations and full-time roles."
          sticker={<Ml text="ഒരു ചായ കുടിച്ചാലോ?" gloss="shall we grab a chai?" />}
        />

        <div className="parcel paper taped">
          <p className="parcel__band">
            <span>Ship to: your next build</span>
            <span aria-hidden="true">Handle with care</span>
          </p>
          <div className="parcel__body">
            <div className="parcel__cta">
              <a
                href={`mailto:${EMAIL}?subject=${encodeURIComponent("Hello from shaans.works")}`}
                className="btn btn--primary btn--lg"
                data-track="Email me"
              >
                Email me
                <ArrowUpRight aria-hidden="true" />
              </a>
              <a href={socialLinks.linkedin} target="_blank" rel="noopener" className="btn btn--ghost btn--lg" data-track="LinkedIn CTA">
                Message on LinkedIn
              </a>
              <p className="parcel__chai hand" aria-hidden="true">
                I reply faster than my code compiles
              </p>
            </div>

            <dl className="parcel__info">
              <div>
                <dt>From</dt>
                <dd>Shaan Shoukath, Kochi, Kerala, India (IST, UTC+5:30)</dd>
              </div>
              <div>
                <dt>Open to</dt>
                <dd>Freelance, collaborations and full-time roles. I usually reply within a day or two.</dd>
              </div>
              <div>
                <dt>Elsewhere</dt>
                <dd>
                  <ul className="contact__socials">
                    {socials.map((s) => (
                      <li key={s.label}>
                        <a href={s.href} target="_blank" rel="noopener" data-track={s.label}>
                          {s.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <footer className="site-footer">
          <span>© {new Date().getFullYear()} Shaan Shoukath</span>
          <span className="site-footer__made">
            made on a cutting mat in Kochi · <Ml text="നന്ദി" gloss="thanks" /> for scrolling this far
          </span>
          <span>{BUILD}</span>
          <span>
            <a href="/llms.txt">llms.txt</a> · <a href="/sitemap.xml">sitemap</a> · <a href="#main">Back to top ↑</a>
          </span>
        </footer>
      </div>
    </section>
  );
}
