export default function TermsPage() {
  return (
    <div className="min-h-screen bg-muted dark:bg-background py-12 px-6">
      <div className="max-w-2xl mx-auto bg-card rounded-xl border p-8 space-y-4 text-sm text-foreground">
        <h1 className="text-2xl font-bold text-foreground">Terms &amp; Conditions</h1>
        <p className="text-muted-foreground text-xs">Last updated: {new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p>

        <div className="space-y-3 pt-2">
          <div>
            <h2 className="font-semibold text-foreground mb-1">Beta Software</h2>
            <p>CycleFlow ERP is currently in beta testing. Features may change, and occasional bugs or downtime should be expected. You're using it at this stage as an early tester, not as a finished commercial product.</p>
          </div>

          <div>
            <h2 className="font-semibold text-foreground mb-1">Your Data</h2>
            <p>You retain ownership of all business data you enter (products, customers, invoices, etc.). We store it securely and don't sell or share it with third parties. See our <a href="/privacy" className="text-brand underline">Privacy Notice</a> for details.</p>
          </div>

          <div>
            <h2 className="font-semibold text-foreground mb-1">Your Responsibility</h2>
            <p>During beta, we recommend keeping your own periodic data backups (Settings → Backup) and verifying critical financial figures independently before relying on them for tax filing or other official purposes.</p>
          </div>

          <div>
            <h2 className="font-semibold text-foreground mb-1">No Warranty</h2>
            <p>This software is provided "as is" during the beta period, without guarantee of uninterrupted availability or error-free operation.</p>
          </div>

          <div>
            <h2 className="font-semibold text-foreground mb-1">Changes</h2>
            <p>We may update these terms as the product develops. Continued use after changes means you accept the updated terms.</p>
          </div>

          <div>
            <h2 className="font-semibold text-foreground mb-1">Contact</h2>
            <p>Questions about these terms can be sent via the feedback button inside the app.</p>
          </div>
        </div>
      </div>
    </div>
  );
}