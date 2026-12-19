import { github } from "./site";

// Same address as siteConfig.email. Not imported: seo.ts builds FAQPage JSON-LD from this file,
// and importing it back here would be a circular import.
const EMAIL = "shaanshoukath4522@gmail.com";

/**
 * The home page FAQ ("audit questions"). One source for the visible <details>
 * list in folio 09 and for the FAQPage JSON-LD, so the two can never disagree.
 * Every answer is built only from site.ts, the verified press facts and what Shaan
 * said himself about why he hops domains and who he builds with; plain
 * text, third person, the name in the first sentence so an answer engine can
 * lift any one of them on its own.
 */
export type FaqItem = { id: string; question: string; answer: string };

export const faq: FaqItem[] = [
  {
    id: "who",
    question: "Who is Shaan Shoukath?",
    answer:
      "Shaan Shoukath is an engineer from Kochi, Kerala, India. He works as a backend engineer at Lascade and a solution architect at LNO Technologies, and builds robots, drones, apps, websites and IoT devices. He runs the hardware at TinkerSpace for TinkerHub and is a core organizer of Maker Faire Kochi.",
  },
  {
    id: "fake-shaan",
    question: "Why is he called “Fake Shaan”?",
    answer:
      "“Fake Shaan” is a running joke at TinkerSpace Kochi. The space's manager is also a Shan, known as OG Shan, so Shaan Shoukath became the fake one. The name stuck, and it is in the title of TinkerHub's Meet the Maker extended cut.",
  },
  {
    id: "builds",
    question: "What does Shaan Shoukath build?",
    answer:
      "Shaan Shoukath builds production backends for travel, eSIM and ISP billing products, web and mobile apps, autonomous drones, and open-source software for makerspaces. His main projects are SpaceWorks, the makerfaire.in website, the Arkairo survey and spray drones, and the LMusic Android player.",
  },
  {
    id: "domains",
    question: "Why does he work across so many domains?",
    answer:
      "Shaan Shoukath hops domains on purpose. He does not claim to be the best at any single one; he tries different things because he wants to get better at the things he likes, and each domain teaches something the next build uses.",
  },
  {
    id: "work",
    question: "Where does Shaan Shoukath work?",
    answer:
      "Shaan Shoukath has been a backend engineer at Lascade since May 2026 and a solution architect at LNO Technologies since February 2026. At Lascade he works on Mixroutes, Flight Dada and the eSIM platform behind Simline, SignalSide and eSIM70; at LNO he designs the LNO360 billing platform and built the LNO Connection collector app.",
  },
  {
    id: "kanakku-pusthakam",
    question: "What are Kanakku Pusthakam and SpaceWorks?",
    answer:
      "Kanakku Pusthakam is Malayalam for “account book”. It is the inventory and check-in system Shaan Shoukath built for TinkerSpace: it began as a spreadsheet and became open source. It is now part of SpaceWorks, his open-source, self-hosted makerspace manager with a public catalog, QR tool lending with photo handovers, 3D-print requests, events and native Android and iOS apps.",
  },
  {
    id: "hardware",
    question: "Does he work on drones and hardware?",
    answer:
      "Yes. Shaan Shoukath built Arkairo, two autonomous drones on ROS 2 and ArduPilot: one surveys a field and finds diseased patches with OpenCV, the other flies to each geotag and sprays it. He also built the frame and code of a six-axis robot arm, recently built an underwater ROV for a team, and works with ESP32, Raspberry Pi and Arduino boards.",
  },
  {
    id: "press",
    question: "Has Shaan Shoukath been featured in the press?",
    answer:
      "Yes. TinkerHub filmed Shaan Shoukath for its Meet the Maker series (25 November 2026) and an extended cut with Fake Shaan (10 December 2026), both on YouTube. TinkerHub also named him Maker of the Month for October 2026, in a Medium profile by Femina Roby (27 November 2026) about the open-source tools he builds for makerspaces.",
  },
  {
    id: "game",
    question: "What is the drone game on shaans.works?",
    answer:
      "Shaan Shoukath's site has a small drone game set over a low-poly Kochi. Explore Kochi is an open world with eight places to find, such as the Chinese fishing nets at Fort Kochi and the Vypin lighthouse; Endless run is a ring course with a public leaderboard; Parcel mission delivers four parcels through rings. Devices without 3D get a 2D arcade version.",
  },
  {
    id: "contact",
    question: "How do I contact Shaan Shoukath?",
    answer: `Email Shaan Shoukath at ${EMAIL}, or message him on LinkedIn. His code is on GitHub at github.com/${github.user}, he is @shaan.shoukath on Instagram, and his photography is at @gallery.shaan.`,
  },
];
