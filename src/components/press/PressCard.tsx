import type { PressItem } from "@/content/press";
import { VideoEmbed } from "./VideoEmbed";

/** One press cutting: a video (lite embed) or an article on a yellow slip. */
export function PressCard({ item }: { item: PressItem }) {
  if (item.kind === "video") {
    return (
      <article className="clip">
        <VideoEmbed id={item.youtubeId} title={item.title} duration={item.duration} />
        <div className="body">
          <span className="lbl">
            {item.publisher} · {item.outlet} · {item.dateLabel}
          </span>
          <h4>{item.heading}</h4>
          <p>{item.blurb}</p>
          <p className="b-links">
            <a href={item.url} rel="noopener" data-track={`press-${item.id}`}>
              Watch on YouTube <span aria-hidden="true">↗</span>
            </a>
          </p>
        </div>
      </article>
    );
  }

  return (
    <article className="clip article">
      <div className="mast">
        <span className="lbl">
          {item.publisher} on {item.outlet} · <time dateTime={item.date}>{item.dateLabel}</time>
        </span>
        <span className="stamp">{item.stamp}</span>
      </div>
      <p className="big">{item.kicker}</p>
      <div className="body">
        <h4>{item.heading}</h4>
        <p>{item.blurb}</p>
        <p className="b-links">
          <a href={item.url} rel="noopener" data-track={`press-${item.id}`}>
            Read the article <span aria-hidden="true">↗</span>
          </a>
        </p>
      </div>
    </article>
  );
}
