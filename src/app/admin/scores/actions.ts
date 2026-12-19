"use server";

import { revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { SCORES_TAG } from "@/lib/scores";

/** Drops the cached boards (GET /api/game/scores) after the admin hides, shows or deletes a score. */
export async function refreshScores() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  revalidateTag(SCORES_TAG);
}
