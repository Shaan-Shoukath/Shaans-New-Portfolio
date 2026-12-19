import type { Metadata } from "next";
import Link from "next/link";
import { MiniShaan } from "@/components/mini-shaan/MiniShaan";
// The 404 sits outside the (main) group, so it pulls in the bench styles itself.
import "./(main)/bench/base.css";
import "./(main)/bench/sections.css";

// Without this the 404 inherits the home page's title; noindex keeps it out of results.
export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <main className="bench not-found">
      <div className="not-found__inner">
        <p className="dymo dymo--orange">404 · Lost the route</p>
        <figure className="meme" aria-label="Meme: Mini Shaan engineers anything, then can't find this page.">
          <div className="meme__panel paper" style={{ "--tilt": "-1.2deg" } as React.CSSProperties}>
            <MiniShaan state="wait" size={150} />
            <p className="meme__caption">Builds robots, drones, apps and the backends behind them</p>
          </div>
          <div className="meme__panel meme__panel--bad paper" style={{ "--tilt": "1deg" } as React.CSSProperties}>
            <MiniShaan state="facepalm" size={150} />
            <p className="meme__caption">Can&apos;t build this URL</p>
          </div>
        </figure>
        <p className="not-found__ml">
          <span className="ml" lang="ml">
            പണി കിട്ടി
          </span>{" "}
          <span className="not-found__gloss">(got wrecked)</span>
        </p>
        <h1 className="not-found__title">This page doesn&apos;t exist</h1>
        <p className="not-found__lede">It may have moved when the site was rebuilt.</p>
        <Link href="/" className="btn btn--primary">
          Back to the bench
        </Link>
      </div>
    </main>
  );
}
