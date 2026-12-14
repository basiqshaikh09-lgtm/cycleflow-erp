// Supabase returns at most 1000 rows per request, silently. This reads a list page by page
// until it has everything, so shops with big catalogs never lose products.
export const PAGE_SIZE = 1000;
const MAX_PAGES = 100; // safety stop: 100,000 rows

type PageResult<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

// `build` receives the row range for one page and must return the query for it, e.g.
//   fetchAll((from, to) => supabase.from("products").select("*").eq("organization_id", id).order("name").order("id").range(from, to))
// Always sort by something unique (add .order("id")) so pages do not overlap.
export async function fetchAll<T>(build: (from: number, to: number) => PageResult<T>): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE;
    const { data, error } = await build(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }
  return rows;
}
