import { SupabaseClient } from "@supabase/supabase-js";

const DEFAULT_ACCOUNTS = [
  { code: "1000", name: "Cash", type: "asset" },
  { code: "1100", name: "Accounts Receivable", type: "asset" },
  { code: "1200", name: "Inventory", type: "asset" },
  { code: "2000", name: "Accounts Payable", type: "liability" },
  { code: "3000", name: "Owner's Equity", type: "equity" },
  { code: "4000", name: "Sales Revenue", type: "revenue" },
  { code: "5000", name: "Cost of Goods Sold", type: "expense" },
  { code: "5100", name: "Operating Expenses", type: "expense" },
];

export async function getOrCreateChartOfAccounts(
  supabase: SupabaseClient,
  organizationId: string
) {
  const { data: existing } = await supabase
    .from("chart_of_accounts")
    .select("*")
    .eq("organization_id", organizationId);

  if (existing && existing.length > 0) {
    return Object.fromEntries(existing.map((a) => [a.code, a]));
  }

  const rows = DEFAULT_ACCOUNTS.map((a) => ({
    organization_id: organizationId,
    ...a,
  }));

  const { data: created, error } = await supabase
    .from("chart_of_accounts")
    .insert(rows)
    .select();

  if (error) throw error;
  return Object.fromEntries((created ?? []).map((a) => [a.code, a]));
}

interface JournalLine {
  accountCode: string;
  debit?: number;
  credit?: number;
}

export async function postJournalEntry(
  supabase: SupabaseClient,
  organizationId: string,
  description: string,
  lines: JournalLine[],
  referenceType?: string,
  referenceId?: string
) {
  const accounts = await getOrCreateChartOfAccounts(supabase, organizationId);

  const { data: entry, error: entryError } = await supabase
    .from("journal_entries")
    .insert({
      organization_id: organizationId,
      description,
      reference_type: referenceType,
      reference_id: referenceId,
    })
    .select()
    .single();

  if (entryError) throw entryError;

  const lineRows = lines.map((line) => ({
    journal_entry_id: entry.id,
    account_id: accounts[line.accountCode]?.id,
    debit: line.debit ?? 0,
    credit: line.credit ?? 0,
  }));

  const { error: linesError } = await supabase
    .from("journal_entry_lines")
    .insert(lineRows);

  if (linesError) throw linesError;

  return entry;
}

// Convenience helpers for the main transaction types

export async function postSaleEntry(
  supabase: SupabaseClient,
  organizationId: string,
  invoiceId: string,
  total: number,
  amountPaid: number,
  costOfGoods: number
) {
  const amountDue = total - amountPaid;
  const lines: JournalLine[] = [];

  if (amountPaid > 0) lines.push({ accountCode: "1000", debit: amountPaid });
  if (amountDue > 0) lines.push({ accountCode: "1100", debit: amountDue });
  lines.push({ accountCode: "4000", credit: total });

  if (costOfGoods > 0) {
    lines.push({ accountCode: "5000", debit: costOfGoods });
    lines.push({ accountCode: "1200", credit: costOfGoods });
  }

  return postJournalEntry(
    supabase,
    organizationId,
    `Sale invoice`,
    lines,
    "sales_invoice",
    invoiceId
  );
}

export async function postPurchaseEntry(
  supabase: SupabaseClient,
  organizationId: string,
  invoiceId: string,
  total: number,
  amountPaid: number
) {
  const amountDue = total - amountPaid;
  const lines: JournalLine[] = [{ accountCode: "1200", debit: total }];

  if (amountPaid > 0) lines.push({ accountCode: "1000", credit: amountPaid });
  if (amountDue > 0) lines.push({ accountCode: "2000", credit: amountDue });

  return postJournalEntry(
    supabase,
    organizationId,
    `Purchase invoice`,
    lines,
    "purchase_invoice",
    invoiceId
  );
}

export async function postExpenseEntry(
  supabase: SupabaseClient,
  organizationId: string,
  expenseId: string,
  amount: number
) {
  return postJournalEntry(
    supabase,
    organizationId,
    `Expense`,
    [
      { accountCode: "5100", debit: amount },
      { accountCode: "1000", credit: amount },
    ],
    "expense",
    expenseId
  );
}

// Reverses the outstanding portion of a sale that's being written off as a
// discount rather than collected — debits Sales Revenue (reduces what was
// actually earned) and credits Accounts Receivable (clears the amount that
// was sitting there as owed). Keeps Trial Balance and P&L accurate instead
// of silently overstating revenue.
export async function postSaleWriteOffEntry(
  supabase: SupabaseClient,
  organizationId: string,
  invoiceId: string,
  writeOffAmount: number
) {
  return postJournalEntry(
    supabase,
    organizationId,
    `Balance written off as discount`,
    [
      { accountCode: "4000", debit: writeOffAmount },
      { accountCode: "1100", credit: writeOffAmount },
    ],
    "sales_invoice_writeoff",
    invoiceId
  );
}