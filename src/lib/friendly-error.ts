export function getFriendlyErrorMessage(error: any): string {
  if (!error) return "Something went wrong. Please try again.";

  const code = error.code as string | undefined;
  const message = (error.message as string) || "";

  if (message.includes("insufficient_stock")) {
    return "Not enough stock available for this — someone may have just sold the last of it.";
  }
  if (message.includes("org_limit_reached")) {
    return "You've reached the maximum number of shops for one account. Contact support if you genuinely need more.";
  }
  if (message.includes("overpayment")) {
    return "That amount is more than what's actually due on this invoice.";
  }
  if (message.includes("invalid_amount")) {
    return "Enter a valid payment amount greater than zero.";
  }
  if (message.includes("not_found")) {
    return "That record couldn't be found — it may have been deleted.";
  }
  if (message.includes("not_authorized")) {
    return "You don't have permission to do this.";
  }

  switch (code) {
    case "23505":
      return "This already exists — check for a duplicate (e.g. SKU, code, or email already in use).";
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