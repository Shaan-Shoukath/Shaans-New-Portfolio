import { Handheld } from "@/components/game/Handheld";
import { profile } from "@/content/site";

/**
 * Hero: the name stencilled on strips of masking tape, the one-line intro, and a
 * handheld lying on the bench that plays "Drone run over Kochi".
 * Motion hooks (MotionRuntime): .hero__name, [data-split="hero"] and .hero__desc.
 * The intro is the LCP element, so nothing here starts at opacity 0.
 */
export function Hero() {
  const [first, ...rest] = profile.name.split(" ");
  return (
    <section id="hero" className="hero">
      <div className="wrap hero__grid">
        <div className="hero__text">
          <h1 className="hero__name" data-split="hero">
            <span className="hero__tape">{first}</span> <span className="hero__tape">{rest.join(" ")}</span>
          </h1>
          <p className="hero__desc">{profile.brief}</p>
          <p className="hero__note hand">
            Backend, apps, drones, robots, IoT: I hop domains on purpose and learn whatever&apos;s fun this month.{" "}
            <span className="hero__ml">
              <span lang="ml">പഠിക്കാൻ രസമാണ്</span> <span className="hero__gloss">(learning is fun)</span>
            </span>
          </p>
        </div>

        <div className="hero__play">
          <p className="hero__caption hand" aria-hidden="true">
            go on, fly it
          </p>
          <Handheld />
          <noscript>
            <style>{".handheld__play{display:none}"}</style>
          </noscript>
        </div>
      </div>
    </section>
  );
}
