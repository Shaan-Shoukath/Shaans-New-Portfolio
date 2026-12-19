export interface Profile {
  id: string;
  email: string;
  role: "admin" | "user";
  created_at: string;
}

export interface About {
  id: string;
  name: string;
  tagline: string | null;
  quote: string | null;
  profile_image_url: string | null;
  hero_floating_words: string[];
  updated_at: string;
}

export interface Domain {
  id: string;
  title: string;
  icon: string | null;
  description: string | null;
  background_tone: string | null;
  tools: string[];
  order_index: number;
  created_at: string;
}

export interface Project {
  id: string;
  title: string;
  description: string | null;
  tech_stack: string[];
  github_url: string | null;
  live_url: string | null;
  medium_url: string | null;
  image_url: string | null;
  featured: boolean;
  published: boolean;
  order_index: number;
  created_at: string;
}

export interface Blog {
  id: string;
  title: string;
  slug: string;
  content: string | null;
  cover_image: string | null;
  published: boolean;
  tags: string[];
  created_at: string;
}

export interface Experience {
  id: string;
  title: string;
  company: string;
  location: string | null;
  description: string | null;
  image_url: string | null;
  type: "professional" | "social" | "education" | "freelance";
  start_date: string;
  end_date: string | null;
  tags: string[];
  published: boolean;
  order_index: number;
  created_at: string;
}

export interface HeroImage {
  id: string;
  image_url: string;
  alt_text: string;
  order_index: number;
  active: boolean;
  created_at: string;
}

/** One marker stroke on the guestbook board: colour, width, flat [x,y,x,y,…] in board space. */
export interface GuestbookStroke {
  c: string;
  w: number;
  p: number[];
}

/** An approved guestbook mark as the public site reads it (no ip_hash, no status). */
export interface GuestbookEntry {
  id: string;
  name: string;
  note: string | null;
  strokes: GuestbookStroke[];
  width: number;
  height: number;
  created_at: string;
}

/** A guestbook row as the admin sees it. */
export interface GuestbookRow extends GuestbookEntry {
  status: "pending" | "approved" | "hidden";
  approved_at: string | null;
  ip_hash: string | null;
}

/** A game_scores row as the admin sees it (migration 012). `parcels` holds rings for "endless". */
export interface GameScoreRow {
  id: string;
  run_id: string;
  run_ref: string;
  mode: "endless" | "mission" | "arcade";
  name: string;
  score: number;
  parcels: number;
  duration_ms: number;
  cause: string | null;
  day: string;
  ip_hash: string | null;
  status: "live" | "hidden";
  created_at: string;
}
