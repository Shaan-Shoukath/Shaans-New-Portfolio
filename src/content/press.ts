/**
 * Press and features. Facts come only from the verified list the owner's lead
 * read on 2026-12-18 (two TinkerHub "Meet the Maker" videos and the Maker of
 * the Month profile). Blurbs are paraphrases, never quotes from the article.
 */

type PressBase = {
  id: string;
  /** The title as published. */
  title: string;
  /** A shorter heading for the card. */
  heading: string;
  publisher: string;
  /** Where it lives, for the small label ("YouTube", "Medium"). */
  outlet: string;
  url: string;
  /** ISO date (upload or publication day). */
  date: string;
  dateLabel: string;
  blurb: string;
};

export type PressVideo = PressBase & {
  kind: "video";
  youtubeId: string;
  /** As shown on YouTube, e.g. "18:54". */
  duration: string;
  /** ISO 8601 duration for VideoObject JSON-LD. */
  durationIso: string;
};

export type PressArticle = PressBase & {
  kind: "article";
  author: string;
  /** The large line on the cutting. */
  kicker: string;
  /** The stamp, e.g. the month the feature is for. */
  stamp: string;
};

export type PressItem = PressVideo | PressArticle;

export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const youtubeEmbed = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;

export const press: PressItem[] = [
  {
    kind: "video",
    id: "meet-the-maker",
    youtubeId: "L5ozUfzYuFo",
    title: "Meet the Maker with Shaan Shoukath",
    heading: "Meet the Maker with Shaan Shoukath",
    publisher: "TinkerHub Foundation",
    outlet: "YouTube",
    url: "https://www.youtube.com/watch?v=L5ozUfzYuFo",
    date: "2026-11-25",
    dateLabel: "25 Nov 2026",
    duration: "18:54",
    durationIso: "PT18M54S",
    blurb: "The full conversation with TinkerHub, filmed for their Meet the Maker series.",
  },
  {
    kind: "video",
    id: "meet-the-maker-extended",
    youtubeId: "fG2j84Pwwe4",
    title: "Meet the Maker - Extended Cut with Fake Shaan | TinkerHub",
    heading: "Meet the Maker: Extended Cut with Fake Shaan",
    publisher: "TinkerHub Foundation",
    outlet: "YouTube",
    url: "https://www.youtube.com/watch?v=fG2j84Pwwe4",
    date: "2026-12-10",
    dateLabel: "10 Dec 2026",
    duration: "9:14",
    durationIso: "PT9M14S",
    blurb: "Fake Shaan and OG Shan in one frame, roasting each other. The nickname, on record.",
  },
  {
    kind: "article",
    id: "maker-of-the-month",
    title: "Maker of the Month — Oct '26: Shaan Shoukath // Open-Source Tools for Makerspaces",
    heading: "Shaan Shoukath: open-source tools for makerspaces",
    kicker: "Maker of the Month",
    stamp: "Oct '26",
    publisher: "TinkerHub",
    outlet: "Medium",
    author: "Femina Roby",
    url: "https://medium.com/tinkerhub/maker-of-the-month-oct-26-shaan-shoukath-open-source-tools-for-makerspaces-77b76d8b00a4",
    date: "2026-11-27",
    dateLabel: "27 Nov 2026",
    blurb:
      "Femina Roby's profile for TinkerHub follows the route from a biology background and YouTube tutorials to running TinkerSpace's inventory and building the software behind it.",
  },
];

export const pressVideos = press.filter((p): p is PressVideo => p.kind === "video");
export const pressArticles = press.filter((p): p is PressArticle => p.kind === "article");
