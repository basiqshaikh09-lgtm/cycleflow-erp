import Link from "next/link";

const STEPS = [
  { title: "1. Add your products", body: "Include SKU, prices, and opening stock — this becomes your live inventory.", href: "/products/add", cta: "Add a Product", hard: false },
  { title: "2. Already running a shop? Enter opening balances", body: "Starting cash, bank balance, stock value, and who already owes whom. Skip this for a brand-new shop.", href: "/settings/opening-balances", cta: "Opening Balances", hard: false },
  { title: "3. Add a customer (optional)", body: "Or just use \"Walk-in Customer\" at checkout for one-off sales.", href: "/customers/add", cta: "Add a Customer", hard: false },
  { title: "4. Make your first sale", body: "Search or scan a product, pick a customer, choose payment method, complete the sale.", href: "/sales/pos", cta: "Open POS", hard: false },
  { title: "5. Check your Dashboard", body: "Your first sale should show up in Today's Sales and Recent Orders.", href: "/dashboard", cta: "View Dashboard", hard: true },
  { title: "6. Try a repair ticket", body: "If you handle bicycle servicing, track a job from intake to delivery.", href: "/repairs/add", cta: "New Repair Ticket", hard: false },
  { title: "7. Explore Reports", body: "Profit & Loss, GST Summary, and more — all calculated live from your data.", href: "/reports", cta: "View Reports", hard: false },
  { title: "8. Something broken or confusing?", body: "Use the message icon in the bottom-left corner of any page to send feedback directly — it comes straight to us.", href: null, cta: null, hard: false },
];

export default function GettingStartedPage() {
  return (
    <div className="max-w-xl space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">Getting Started with CycleFlow</h1>
          <p className="text-muted-foreground text-xs">A quick walkthrough for your first day</p>
        </div>
        {/* Plain <a> here on purpose — guarantees a fresh server check every time,
            no chance of a stale cached navigation result. */}
        <a href="/dashboard" className="text-xs text-muted-foreground hover:text-foreground whitespace-nowrap underline">
          Skip to Dashboard
        </a>
      </div>

      <div className="space-y-2.5">
        {STEPS.map((step) => (
          <div key={step.title} className="bg-card border border-border rounded-lg p-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-xs text-foreground mb-1">{step.title}</h2>
              <p className="text-xs text-muted-foreground">{step.body}</p>
            </div>
            {step.href && (
              step.hard ? (
                <a href={step.href} className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap">
                  {step.cta}
                </a>
              ) : (
                <Link href={step.href} prefetch={false} className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap">
                  {step.cta}
                </Link>
              )
            )}
          </div>
        ))}
      </div>

      {/* Plain <a>, not next/link — same reasoning as "Skip to Dashboard" above */}
      <a href="/dashboard" className="block text-center bg-brand text-brand-foreground rounded-lg p-2.5 text-sm font-medium">
        Go to Dashboard
      </a>
    </div>
  );
}