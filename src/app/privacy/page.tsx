export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-muted dark:bg-background py-12 px-6">
      <div className="max-w-2xl mx-auto bg-card rounded-xl border p-8 space-y-4 text-sm text-foreground">
        <h1 className="text-2xl font-bold text-foreground">Privacy & Data Notice</h1>
        <p className="text-muted-foreground text-xs">Last updated: {new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p>

        <div className="space-y-3 pt-2">
          <div>
            <h2 className="font-semibold text-foreground mb-1">What we store</h2>
            <p>Your organization's business data: products, customers, suppliers, sales, purchases, repairs, and related records you enter into CycleFlow ERP. This includes customer names, phone numbers, and transaction history you provide.</p>
          </div>

          <div>
            <h2 className="font-semibold text-foreground mb-1">How it's stored</h2>
            <p>Data is stored in a secured cloud database (Supabase, hosted in India). Access is restricted by row-level security so only your organization can see your data, not other CycleFlow customers.</p>
          </div>

          <div>
            <h2 className="font-semibold text-foreground mb-1">Who can see it</h2>
            <p>Only members of your organization that you explicitly invite via the Team page. We do not sell or share your business data with third parties.</p>
          </div>

          <div>
            <h2 className="font-semibold text-foreground mb-1">Beta status</h2>
            <p>CycleFlow ERP is currently in beta testing. While we take reasonable care with your data, we recommend keeping your own periodic backups (available at Settings → Backup) during this period.</p>
          </div>

          <div>
            <h2 className="font-semibold text-foreground mb-1">Questions or data deletion requests</h2>
            <p>Use the feedback button in the app, or contact us directly.</p>
          </div>
        </div>
      </div>
    </div>
  );
}