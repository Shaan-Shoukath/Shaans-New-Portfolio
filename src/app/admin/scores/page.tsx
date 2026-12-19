"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { GameScoreRow } from "@/lib/types";
import { GlassCard } from "@/components/shared/GlassCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { refreshSite } from "../actions";
import { refreshScores } from "./actions";

type Mode = GameScoreRow["mode"];
const MODES: { id: Mode; label: string; unit: string }[] = [
  { id: "endless", label: "Endless (3D)", unit: "rings" },
  { id: "mission", label: "Mission (3D)", unit: "parcels" },
  { id: "arcade", label: "Arcade (2D)", unit: "parcels" },
];

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(
    new Date(iso)
  );
const secs = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/** /admin/scores: every leaderboard row, best first, per board. Hide, show again, or delete. */
export default function ScoresManager() {
  const [rows, setRows] = useState<GameScoreRow[]>([]);
  const [mode, setMode] = useState<Mode>("endless");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const supabase = useRef(createClient()).current;

  const fetchRows = useCallback(async () => {
    const { data, error } = await supabase
      .from("game_scores")
      .select("*")
      .order("score", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(2000);
    if (error) toast.error(error.message);
    if (data) setRows(data as GameScoreRow[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void fetchRows();
  }, [fetchRows]);

  const live = () =>
    void Promise.all([refreshScores(), refreshSite()]).catch(() =>
      toast.error("Saved, but the live board can take up to an hour to update")
    );

  async function setStatus(row: GameScoreRow, status: GameScoreRow["status"]) {
    setBusy(row.id);
    const { error } = await supabase.from("game_scores").update({ status }).eq("id", row.id);
    setBusy(null);
    if (error) return toast.error(error.message || "Failed to update");
    toast.success(status === "live" ? `${row.name} is back on the board` : `${row.name} is hidden`);
    void fetchRows();
    live();
  }

  async function remove(row: GameScoreRow) {
    setBusy(row.id);
    const { error } = await supabase.from("game_scores").delete().eq("id", row.id);
    setBusy(null);
    if (error) return toast.error("Failed to delete");
    toast.success("Score deleted");
    void fetchRows();
    live();
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-red-500/30 border-t-red-500 rounded-full animate-spin" />
      </div>
    );
  }

  const list = rows.filter((r) => r.mode === mode);
  const unit = MODES.find((m) => m.id === mode)?.unit ?? "";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold font-[family-name:var(--font-heading)] mb-1">Scores</h2>
        <p className="text-sm text-muted-foreground">
          The game leaderboards. Scores go live at once (the server checks them first); hide or delete anything off.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Board">
        {MODES.map((m) => (
          <Button key={m.id} size="sm" variant={mode === m.id ? "default" : "ghost"} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
            {m.label}
            <Badge variant="secondary" className="ml-2 bg-white/5 text-xs">
              {rows.filter((r) => r.mode === m.id).length}
            </Badge>
          </Button>
        ))}
      </div>

      {list.length === 0 ? (
        <GlassCard hover={false}>
          <p className="text-center py-6 text-sm text-muted-foreground">No scores on this board yet.</p>
        </GlassCard>
      ) : (
        <GlassCard hover={false} className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-white/40">
              <tr>
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2 text-right">Score</th>
                <th className="px-3 py-2 text-right">{unit}</th>
                <th className="px-3 py-2 text-right">Time</th>
                <th className="px-3 py-2">When</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 sr-only">Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.map((row, i) => (
                <tr key={row.id} className={row.status === "hidden" ? "opacity-50" : undefined}>
                  <td className="px-3 py-2 text-white/40">{i + 1}</td>
                  <td className="px-3 py-2 font-medium break-all">{row.name}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{row.score}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{row.parcels}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{secs(row.duration_ms)}</td>
                  <td className="px-3 py-2 text-xs text-white/50">
                    {when(row.created_at)}
                    {row.ip_hash && <> · ip {row.ip_hash.slice(0, 8)}</>}
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant="secondary" className="bg-white/5 text-xs">
                      {row.status}
                    </Badge>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-end gap-1">
                      {row.status === "live" ? (
                        <Button variant="ghost" size="sm" disabled={busy === row.id} onClick={() => setStatus(row, "hidden")}>
                          <EyeOff className="w-4 h-4 mr-1" />
                          Hide
                        </Button>
                      ) : (
                        <Button variant="ghost" size="sm" disabled={busy === row.id} onClick={() => setStatus(row, "live")}>
                          <Eye className="w-4 h-4 mr-1" />
                          Show
                        </Button>
                      )}
                      <AlertDialog>
                        <AlertDialogTrigger
                          render={<Button variant="ghost" size="sm" disabled={busy === row.id} className="text-red-400 hover:text-red-300" />}
                        >
                          <Trash2 className="w-4 h-4" />
                          <span className="sr-only">Delete</span>
                        </AlertDialogTrigger>
                        <AlertDialogContent className="bg-[#0f1629] border-white/10">
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete this score?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This permanently deletes {row.name}&rsquo;s {row.score}. Hide it instead if you might want it back.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel className="bg-white/5 border-white/10">Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => remove(row)} className="bg-red-500 hover:bg-red-600">
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassCard>
      )}
    </div>
  );
}
