const STEPS = [
  { title: "1. Add your products", body: "Go to Products → Add Product. Include SKU, prices, and opening stock — this becomes your live inventory." },
  { title: "2. Add a customer (optional)", body: "Go to Customers → Add Customer. You can also just use \"Walk-in Customer\" at checkout for one-off sales." },
  { title: "3. Make your first sale", body: "Go to Sales → New Sale. Search or scan a product, pick a customer or leave it as walk-in, choose payment method, and complete the sale." },
  { title: "4. Check your Dashboard", body: "Your first sale should now show up in Today's Sales and Recent Orders on the Dashboard." },
  { title: "5. Try a repair ticket", body: "Go to Repairs → New Repair Ticket if you handle bicycle servicing — track status all the way to delivery." },
  { title: "6. Explore Reports", body: "Reports has Profit & Loss, GST Summary, and more — all calculated live from what you enter." },
  { title: "7. Something broken or confusing?", body: "Use the small message icon in the bottom-left corner of any page to send feedback directly — it comes straight to us." },
];

export default function GettingStartedPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">Getting Started with CycleFlow</h1>
        <p className="text-muted-foreground text-sm">A quick walkthrough for your first day.</p>
      </div>

      <div className="space-y-4">
        {STEPS.map((step) => (
          <div key={step.title} className="bg-card border border-border rounded-2xl p-5">
            <h2 className="font-semibold text-foreground mb-1">{step.title}</h2>
            <p className="text-sm text-muted-foreground">{step.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}