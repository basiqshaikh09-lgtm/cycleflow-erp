import { getCurrentOrg } from "@/lib/get-current-org";

export default async function FeedbackPage() {
  const { supabase, org, role } = await getCurrentOrg();

  if (role !== "owner" && role !== "admin") {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">Only owners and admins can view feedback.</p></div>;
  }

  const { data: items } = await supabase.from("feedback").select("*").eq("organization_id", org.id).order("created_at", { ascending: false });

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Feedback</h1>
        <p className="text-muted-foreground text-xs">What your team has reported</p>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {!items || items.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No feedback submitted yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {items.map((f) => (
              <div key={f.id} className="p-3">
                <div className="flex justify-between items-start gap-2">
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-muted text-foreground capitalize">{f.type}</span>
                  <span className="text-[10px] text-muted-foreground">{new Date(f.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
                </div>
                <p className="text-xs text-foreground mt-1.5">{f.message}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{f.page_url}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}