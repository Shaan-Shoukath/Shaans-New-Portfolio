import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import type { GuestbookEntry } from "@/lib/types";

/**
 * Approved guestbook marks for the home page wall. Same cookie-less client as
 * content.ts, so the page stays static (ISR) and approvals go live through
 * refreshSite(). RLS + column grants (migration 011) mean the anon key can only
 * ever see approved rows and never ip_hash.
 */

export type GuestbookWall = {
  entries: GuestbookEntry[];
  /** Total approved marks, not just the ones shown. */
  total: number;
};

const SAFE_COLUMNS = "id, name, note, strokes, width, height, created_at";

export const getGuestbookWall = cache(async (limit = 24): Promise<GuestbookWall> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const empty = { entries: [], total: 0 };
  if (!url || !key) return empty;
  try {
    const supabase = createClient(url, key, { auth: { persistSession: false } });
    const { data, count, error } = await supabase
      .from("guestbook")
      .select(SAFE_COLUMNS, { count: "exact" })
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .range(0, limit - 1);
    if (error || !data) return empty;
    const entries = data as GuestbookEntry[];
    return { entries, total: count ?? entries.length };
  } catch {
    return empty;
  }
});
