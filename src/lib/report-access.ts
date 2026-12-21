// Who can open the money reports (Trial Balance, Balance Sheet, Cash Book, Bank Reconciliation,
// Health Score). The database checks this again; this only decides what the page shows.
export const FINANCIAL_ROLES = ["owner", "admin", "manager", "accountant"];

export function isFinancialRole(role: string | null | undefined): boolean {
  return typeof role === "string" && FINANCIAL_ROLES.includes(role);
}

export interface AccountBalance {
  id: string;
  code: string;
  name: string;
  type: string;
  debit: number;
  credit: number;
}

// Turns the database answer (get_account_balances) into numbers, skipping anything malformed.
export function toAccountBalances(data: unknown): AccountBalance[] {
  if (!Array.isArray(data)) return [];
  return data
    .filter((a: any) => a && typeof a.id === "string")
    .map((a: any) => ({
      id: a.id,
      code: String(a.code ?? ""),
      name: String(a.name ?? ""),
      type: String(a.type ?? ""),
      debit: Number(a.debit ?? 0) || 0,
      credit: Number(a.credit ?? 0) || 0,
    }));
}

// Net balance of an account: positive = debit balance, negative = credit balance.
export function netBalance(a: Pick<AccountBalance, "debit" | "credit">): number {
  return Math.round((a.debit - a.credit) * 100) / 100;
}
