import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import ShirtRequestReply from "@/components/ShirtRequestReply";

export default function ShirtRequestsPanel() {
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");
  const client = useQueryClient();
  const requests = useQuery({
    queryKey: ["admin-shirt-requests", page],
    queryFn: async () => {
      const { data, error, count } = await supabase.from("shirt_requests").select("*", { count: "exact" }).order("created_at", { ascending: false }).order("id").range(page * 20, page * 20 + 19);
      if (error) throw error;
      return { count: count ?? 0, rows: await Promise.all((data ?? []).map(async row => {
        const { data: photo } = await supabase.storage.from("shirt-requests").createSignedUrl(row.photo_path, 3600);
        return { ...row, photoUrl: photo?.signedUrl };
      })) };
    },
    refetchInterval: false,
    staleTime: 5 * 60 * 1000,
  });
  const remove = useMutation({
    mutationFn: async ({ id, photo_path }: { id: string; photo_path: string }) => {
      const { error } = await supabase.storage.from("shirt-requests").remove([photo_path]);
      if (error) throw error;
      const { error: rowError } = await supabase.from("shirt_requests").delete().eq("id", id);
      if (rowError) throw rowError;
    },
    onSuccess: () => { setError(""); client.invalidateQueries({ queryKey: ["admin-shirt-requests"] }); },
    onError: () => setError("Could not delete the request. Please try again."),
  });
  if (requests.isPending) return <Loader2 aria-label="Loading shirt requests" className="mx-auto my-12 h-6 w-6 animate-spin" />;
  if (requests.isError) return <div role="alert">Could not load shirt requests. <Button variant="outline" onClick={() => requests.refetch()}>Try again</Button></div>;
  return <div className="space-y-4">
    <div className="flex items-center justify-between"><h2 className="font-display text-2xl font-bold">Shirt requests</h2><Button variant="outline" onClick={() => requests.refetch()}>Refresh requests</Button></div>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {!requests.data.count && <p className="py-12 text-center text-muted-foreground">No shirt requests yet.</p>}
    {requests.data.rows.map(row => <article key={row.id} className="grid gap-5 rounded-xl border border-border bg-card p-5 sm:grid-cols-[140px_1fr]">
      {row.photoUrl ? <a href={row.photoUrl} target="_blank" rel="noopener noreferrer" aria-label={`View photo of ${row.shirt_name}`}><img src={row.photoUrl} alt={row.shirt_name} className="h-44 w-full rounded-lg bg-muted object-contain" /></a> : <p className="text-sm text-muted-foreground">Photo unavailable</p>}
      <div><h3 className="font-semibold text-primary">{row.shirt_name}</h3><p className="mt-2 text-sm">{row.customer_name} · <a href={`mailto:${row.email}`} className="underline">{row.email}</a></p><p className="mt-2 text-sm text-muted-foreground">Printed name: {row.custom_name || "None"} · Number: {row.custom_number || "None"}</p><p className="mt-2 text-xs text-muted-foreground">Outlook notification: {row.email_notification_sent ? "Sent" : "Not sent — request saved here"}</p><p className="mt-2 text-xs text-muted-foreground">{new Date(row.created_at).toLocaleString("en-GB")}</p><ShirtRequestReply request={row} /><Button variant="outline" size="sm" disabled={remove.isPending} className="mt-4 text-destructive" onClick={() => { if (window.confirm("Delete this shirt request and its photo?")) remove.mutate(row); }}><Trash2 className="mr-2 h-4 w-4" />Delete request</Button></div>
    </article>)}
    {requests.data.count > 20 && <div className="flex items-center justify-center gap-4"><Button variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><span className="text-sm">Page {page + 1}</span><Button variant="outline" disabled={(page + 1) * 20 >= requests.data.count} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
  </div>;
}
