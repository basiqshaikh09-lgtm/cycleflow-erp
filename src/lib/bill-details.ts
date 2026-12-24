// A bill keeps the names, addresses, GST numbers and HSN codes it was made with
// (bill_to, bill_from, product_name...). Editing a customer, product or the shop later
// must not change an old bill. Bills without saved details fall back to today's.
type Obj = Record<string, any>;

export function withSavedDetails<T extends Obj>(invoice: T): T {
  return {
    ...invoice,
    customers: invoice.bill_to ? { ...(invoice.customers ?? {}), ...invoice.bill_to } : invoice.customers,
    // the logo and footer are not part of the saved details, so they stay as they are now
    organizations: invoice.bill_from ? { ...(invoice.organizations ?? {}), ...invoice.bill_from } : invoice.organizations,
  };
}

export function withSavedProduct<T extends Obj>(item: T): T {
  if (item.product_name == null) return item;
  return { ...item, products: { ...(item.products ?? {}), name: item.product_name, sku: item.product_sku, hsn: item.hsn } };
}
