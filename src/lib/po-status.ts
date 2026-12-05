export const PO_STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  sent: "Ordered",
  partially_received: "Partially received",
  received: "Received",
  billed: "Received",
  cancelled: "Cancelled",
};

export const PO_STATUS_STYLES: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  sent: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  partially_received: "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300",
  received: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
  billed: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
  cancelled: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
};