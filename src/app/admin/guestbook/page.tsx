"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, EyeOff, Loader2, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { GuestbookRow } from "@/lib/types";
import { Doodle } from "@/components/guestbook/Doodle";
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

type Status = GuestbookRow["status"];

const GROUPS: { status: Status; title: string; empty: string }[] = [
  { status: "pending", title: "Waiting for your OK", empty: "Nothing waiting. Inbox zero." },
  { status: "approved", title: "On the wall", empty: "No approved marks yet." },
  { status: "hidden", title: "Hidden", empty: "Nothing hidden." },
];

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(
    new Date(iso)
  );

export default function GuestbookManager() {
  const [rows, setRows] = useState<GuestbookRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const supabase = useRef(createClient()).current;

  const fetchRows = useCallback(async () => {
    const { data, error } = await supabase
      .from("guestbook")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) toast.error(error.message);
    if (data) setRows(data as GuestbookRow[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void fetchRows();
  }, [fetchRows]);

  const live = () =>
    void refreshSite().catch(() => toast.error("Saved, but the live site can take up to an hour to update"));

  async function setStatus(row: GuestbookRow, status: Status) {
    setBusy(row.id);
    const { error } = await supabase
      .from("guestbook")
      .update({ status, approved_at: status === "approved" ? new Date().toISOString() : row.approved_at })
      .eq("id", row.id);
    setBusy(null);
    if (error) return toast.error(error.message || "Failed to update");
    toast.success(status === "approved" ? `${row.name}'s mark is on the wall` : `${row.name}'s mark is hidden`);
    void fetchRows();
    // Pending rows never reach the site, so only a change to or from "approved" needs a refresh.
    if (status === "approved" || row.status === "approved") live();
  }

  async function remove(row: GuestbookRow) {
    setBusy(row.id);
    const { error } = await supabase.from("guestbook").delete().eq("id", row.id);
    setBusy(null);
    if (error) return toast.error("Failed to delete");
    toast.success("Mark deleted");
    void fetchRows();
    if (row.status === "approved") live();
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-red-500/30 border-t-red-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold font-[family-name:var(--font-heading)] mb-1">Guestbook</h2>
        <p className="text-sm text-muted-foreground">
          Visitors&rsquo; doodles. Nothing shows on the site until you approve it.
        </p>
      </div>

      {GROUPS.map((group) => {
        const list = rows.filter((r) => r.status === group.status);
        return (
          <section key={group.status} className="space-y-3" aria-labelledby={`gb-${group.status}`}>
            <h3 id={`gb-${group.status}`} className="flex items-center gap-2 text-sm font-semibold text-white/70">
              {group.title}
              <Badge variant="secondary" className="bg-white/5 text-xs">
                {list.length}
              </Badge>
            </h3>
            {list.length === 0 ? (
              <GlassCard hover={false}>
                <p className="text-center py-6 text-sm text-muted-foreground">{group.empty}</p>
              </GlassCard>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {list.map((row) => (
                  <li key={row.id}>
                    <GlassCard hover={false} className="space-y-3">
                      {row.strokes.length > 0 ? (
                        <div className="rounded-md bg-[#fbfbf7] p-1">
                          <Doodle strokes={row.strokes} width={row.width} height={row.height} label={`Doodle by ${row.name}`} />
                        </div>
                      ) : (
                        <p className="rounded-md bg-white/3 px-3 py-2 text-xs text-muted-foreground">No doodle, note only</p>
                      )}
                      <div className="space-y-1">
                        <p className="font-medium text-white/85 break-words">{row.name}</p>
                        {row.note && <p className="text-sm text-white/60 break-words">{row.note}</p>}
                        <p className="text-xs text-white/30">
                          {when(row.created_at)}
                          {row.ip_hash && <> · ip {row.ip_hash.slice(0, 8)}</>}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {row.status !== "approved" && (
                          <Button size="sm" disabled={busy === row.id} onClick={() => setStatus(row, "approved")}>
                            {busy === row.id ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Check className="w-4 h-4 mr-1" />}
                            Approve
                          </Button>
                        )}
                        {row.status !== "hidden" && (
                          <Button variant="ghost" size="sm" disabled={busy === row.id} onClick={() => setStatus(row, "hidden")}>
                            <EyeOff className="w-4 h-4 mr-1" />
                            Hide
                          </Button>
                        )}
                        <AlertDialog>
                          <AlertDialogTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={busy === row.id}
                                className="text-red-400 hover:text-red-300 ml-auto"
                              />
                            }
                          >
                            <Trash2 className="w-4 h-4" />
                            <span className="sr-only">Delete</span>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="bg-[#0f1629] border-white/10">
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete this mark?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This permanently deletes {row.name}&rsquo;s mark. Hide it instead if you might want it back.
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
                    </GlassCard>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
