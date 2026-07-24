import { getCurrentOrg } from "@/lib/get-current-org";

export default async function FeedbackPage() {
  const { supabase, org, role } = await getCurrentOrg();

  if (role !== "owner" && role !== "admin") {
    return (
      <div className="bg-card border border-border rounded-2xl p-8">
        <p className="text-muted-foreground">Only owners and admins can view feedback.</p>
      </div>
    );
  }

  const { data: items } = await supabase
    .from("feedback")
    .select("*")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">Feedback</h1>
        <p className="text-muted-foreground text-sm">What your team has reported.</p>
      </div>

      <div className="rounded-2xl border border-border bg-card">
        {!items || items.length === 0 ? (
          <p className="text-muted-foreground p-8">No feedback submitted yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {items.map((f) => (
              <div key={f.id} className="p-4">
                <div className="flex justify-between items-start gap-2">
                  <span className="text-xs font-medium px-2 py-1 rounded-full bg-muted text-foreground capitalize">{f.type}</span>
                  <span className="text-xs text-muted-foreground">{new Date(f.created_at).toLocaleString()}</span>
                </div>
                <p className="text-sm text-foreground mt-2">{f.message}</p>
                <p className="text-xs text-muted-foreground mt-1">{f.page_url}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}