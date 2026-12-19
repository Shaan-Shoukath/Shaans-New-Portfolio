"use client";

import { useState } from "react";
import { youtubeEmbed, youtubeThumb } from "@/content/press";

/**
 * Lite YouTube embed: a thumbnail and a play button until the visitor asks for
 * the video, then a youtube-nocookie iframe takes its place. Nothing from
 * YouTube's player loads before that click, so the page stays light and no
 * cookie is set for people who only scroll past.
 */
export function VideoEmbed({ id, title, duration }: { id: string; title: string; duration: string }) {
  const [playing, setPlaying] = useState(false);

  if (playing) {
    return (
      <div className="yt">
        <iframe
          src={youtubeEmbed(id)}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          // Keyboard users pressed the button; put them on the player that replaced it.
          ref={(el) => el?.focus()}
        />
      </div>
    );
  }

  return (
    <button
      type="button"
      className="yt"
      onClick={() => setPlaying(true)}
      aria-label={`Play video: ${title} (${spokenDuration(duration)})`}
      data-track={`video-${id}`}
    >
      {/* Plain img: a remote thumbnail that needs no optimizer round trip. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={youtubeThumb(id)} alt="" width={480} height={360} loading="lazy" decoding="async" />
      <span className="play">
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2 1l9 5-9 5z" fill="currentColor" />
        </svg>
        {duration}
      </span>
    </button>
  );
}

/** "18:54" → "18 minutes 54 seconds", so a screen reader doesn't read a clock time. */
function spokenDuration(duration: string) {
  const [m, s] = duration.split(":").map(Number);
  return `${m} ${m === 1 ? "minute" : "minutes"} ${s} ${s === 1 ? "second" : "seconds"}`;
}
