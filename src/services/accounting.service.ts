import { SupabaseClient } from "@supabase/supabase-js";

const DEFAULT_ACCOUNTS = [
  { code: "1000", name: "Cash", type: "asset" },
  { code: "1100", name: "Accounts Receivable", type: "asset" },
  { code: "1200", name: "Inventory", type: "asset" },
  { code: "1300", name: "GST Input Credit", type: "asset" },
  { code: "2000", name: "Accounts Payable", type: "liability" },
  { code: "2100", name: "GST Payable", type: "liability" },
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

  const existingCodes = new Set((existing ?? []).map((a) => a.code));
  const missing = DEFAULT_ACCOUNTS.filter((a) => !existingCodes.has(a.code));

  if (missing.length === 0) {
    return Object.fromEntries((existing ?? []).map((a) => [a.code, a]));
  }

  const { error } = await supabase
    .from("chart_of_accounts")
    .upsert(
      missing.map((a) => ({ organization_id: organizationId, ...a })),
      { onConflict: "organization_id,code", ignoreDuplicates: true }
    );
  if (error) throw error;

  const { data: all } = await supabase
    .from("chart_of_accounts")
    .select("*")
    .eq("organization_id", organizationId);
  return Object.fromEntries((all ?? []).map((a) => [a.code, a]));
}

interface JournalLine {
  accountCode: string;
  debit?: number;
  credit?: number;
}

function cents(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

// All posting goes through the database, so it works for every role,
// the entry and its lines are saved together, and a repeat is ignored.
export async function postJournalEntry(
  supabase: SupabaseClient,
  organizationId: string,
  description: string,
  lines: JournalLine[],
  referenceType?: string,
  referenceId?: string,
  dedupeKey?: string
) {
  const { data, error } = await supabase.rpc("post_journal_entry", {
    p_organization_id: organizationId,
    p_description: description,
    p_reference_type: referenceType ?? null,
    p_reference_id: referenceId ?? null,
    p_lines: lines.map((l) => ({
      account_code: l.accountCode,
      debit: cents(l.debit ?? 0),
      credit: cents(l.credit ?? 0),
    })),
    p_dedupe_key: dedupeKey ?? null,
  });

  if (error) throw error;
  return data as string;
}

export async function postSaleEntry(
  supabase: SupabaseClient,
  organizationId: string,
  invoiceId: string,
  total: number,
  amountPaid: number,
  costOfGoods: number
) {
  const { data: inv } = await supabase.from("sales_invoices").select("tax").eq("id", invoiceId).single();
  const tax = Math.min(Math.max(Number(inv?.tax ?? 0), 0), total);
  const amountDue = total - amountPaid;
  const lines: JournalLine[] = [];

  if (amountPaid > 0) lines.push({ accountCode: "1000", debit: amountPaid });
  if (amountDue > 0) lines.push({ accountCode: "1100", debit: amountDue });
  lines.push({ accountCode: "4000", credit: total - tax });
  if (tax > 0) lines.push({ accountCode: "2100", credit: tax });

  if (costOfGoods > 0) {
    lines.push({ accountCode: "5000", debit: costOfGoods });
    lines.push({ accountCode: "1200", credit: costOfGoods });
  }

  return postJournalEntry(supabase, organizationId, "Sale invoice", lines, "sales_invoice", invoiceId, `sale:${invoiceId}`);
}

export async function postPurchaseEntry(
  supabase: SupabaseClient,
  organizationId: string,
  invoiceId: string,
  total: number,
  amountPaid: number
) {
  const { data: inv } = await supabase.from("purchase_invoices").select("tax").eq("id", invoiceId).single();
  const tax = Math.min(Math.max(Number(inv?.tax ?? 0), 0), total);
  const amountDue = total - amountPaid;
  const lines: JournalLine[] = [{ accountCode: "1200", debit: total - tax }];

  if (tax > 0) lines.push({ accountCode: "1300", debit: tax });
  if (amountPaid > 0) lines.push({ accountCode: "1000", credit: amountPaid });
  if (amountDue > 0) lines.push({ accountCode: "2000", credit: amountDue });

  return postJournalEntry(supabase, organizationId, "Purchase invoice", lines, "purchase_invoice", invoiceId, `purchase:${invoiceId}`);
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
    "Expense",
    [
      { accountCode: "5100", debit: amount },
      { accountCode: "1000", credit: amount },
    ],
    "expense",
    expenseId,
    `expense:${expenseId}`
  );
}

export async function postSaleWriteOffEntry(
  supabase: SupabaseClient,
  organizationId: string,
  invoiceId: string,
  writeOffAmount: number
) {
  return postJournalEntry(
    supabase,
    organizationId,
    "Balance written off as discount",
    [
      { accountCode: "4000", debit: writeOffAmount },
      { accountCode: "1100", credit: writeOffAmount },
    ],
    "sales_invoice_writeoff",
    invoiceId,
    `writeoff:${invoiceId}`
  );
}