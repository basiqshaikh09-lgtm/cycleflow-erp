export function getFriendlyErrorMessage(error: any): string {
  if (!error) return "Something went wrong. Please try again.";

  const code = error.code as string | undefined;
  const message = (error.message as string) || "";

  if (message.includes("insufficient_stock")) {
    return "Not enough stock available for this — someone may have just sold the last of it.";
  }
  if (message.includes("too_many_screens")) {
    return "This shop already has 10 counter screens. Disconnect an old one first.";
  }
  if (message.includes("upi_owner_only")) {
    return "Only the owner can change the UPI ID.";
  }
  if (message.includes("organizations_upi_id_check")) {
    return "Check the UPI ID. It looks like shopname@okaxis.";
  }
  if (message.includes("org_limit_reached")) {
    return "You've reached the maximum number of shops for one account. Contact support if you genuinely need more.";
  }
  if (message.includes("over_return")) {
    return "You can't return more than is on this bill (including earlier returns).";
  }
  if (message.includes("invalid_tax_rate")) {
    return "That tax rate isn't a valid GST percentage.";
  }
  if (message.includes("overpayment")) {
    return "That amount is more than what's actually due.";
  }
  if (message.includes("invalid_discount")) {
    return "The discount can't be negative or more than the bill amount.";
  }
  if (message.includes("advance_already_cut")) {
    return "This advance was already cut from a salary. Cancel that salary first.";
  }
  if (message.includes("bank_ticked")) {
    return "This payment is ticked in Bank Reconciliation. Untick it there first.";
  }
  if (message.includes("cash_already_counted")) {
    return "This is already part of a finished count, so it can't be cancelled. Add the opposite entry instead.";
  }
  if (message.includes("count_too_old")) {
    return "This count can no longer be done again. Reload the page and make a new count.";
  }
  if (message.includes("opening_exists")) {
    return "An opening balance is already entered for them. Remove it first to change the amount.";
  }
  if (message.includes("opening_paid")) {
    return "A payment is already recorded on this opening balance, so it can't be removed.";
  }
  if (message.includes("opening_writeoff")) {
    return "An old opening balance can't be written off as a discount. Ask your accountant.";
  }
  if (message.includes("opening_date")) {
    return "Choose a date that is not in the future.";
  }
  if (message.includes("restore_not_empty")) {
    return "This shop already has records. Create a new shop and restore into that one.";
  }
  if (message.includes("restore_bad_file")) {
    return "This is not a complete CycleFlow backup (the Shop sheet is missing).";
  }
  if (message.includes("restore_too_big")) {
    return "This backup is too big to restore here. Please contact support.";
  }
  if (message.includes("restore_failed")) {
    return `Nothing was loaded. ${message.replace(/^.*restore_failed: /, "Problem in ")}`.slice(0, 300);
  }
  if (message.includes("month_locked")) {
    const until = /up to (.+)$/.exec(message)?.[1];
    return `That month is locked${until ? ` (locked up to ${until})` : ""}, so nothing dated in it can change. Use a later date, or ask the owner to unlock it in Reports, Month Lock.`;
  }
  if (message.includes("bill_changed")) {
    return "Someone corrected this bill a moment ago. Reload the page and look at it again.";
  }
  if (message.includes("nothing_changed")) {
    return "Nothing was changed on this bill.";
  }
  if (message.includes("edit_overpaid")) {
    return "More was paid than the new total. Tell whether you gave the extra money back.";
  }
  if (message.includes("bill_has_return")) {
    return "This bill has a return, so it can't be corrected.";
  }
  if (message.includes("bill_written_off") || message.includes("bill_old_style") || message.includes("bill_books")) {
    return "This bill can't be corrected here. Use Return, then make a new bill.";
  }
  if (message.includes("lock_month")) {
    return "Only a finished month can be locked.";
  }
  if (message.includes("reason_needed")) {
    return "Write a short reason.";
  }
  if (message.includes("invalid_amount")) {
    return "Enter a valid amount.";
  }
  if (message.includes("invalid_quantity")) {
    return "Quantity must be at least 1.";
  }
  if (message.includes("invalid_status")) {
    return "This order can't accept a bill in its current status.";
  }
  if (message.includes("invalid_product")) {
    return "Each bill line needs a product, or a new product with a name and SKU.";
  }
  if (message.includes("invalid_request")) {
    return "That request was incomplete. Please check the form and try again.";
  }
  if (message.includes("not_found")) {
    return "That record couldn't be found — it may have been deleted.";
  }
  if (message.includes("not_authorized")) {
    return "You don't have permission to do this.";
  }

  switch (code) {
    case "23505":
      return "This already exists — check for a duplicate (for example the same SKU or the same supplier bill number).";
    case "23503":
      return "This can't be completed because it's linked to existing records (e.g. past sales, purchases, or repairs).";
    case "23502":
      return "A required field is missing.";
    case "42501":
      return "You don't have permission to do this.";
    case "PGRST116":
      return "That record couldn't be found — it may have been deleted.";
    default:
      break;
  }

  if (message.length > 0 && message.length < 150 && !message.match(/^[A-Za-z]+Error:/)) {
    return message;
  }

  return "Something went wrong. Please try again, or use the feedback button if it keeps happening.";
}