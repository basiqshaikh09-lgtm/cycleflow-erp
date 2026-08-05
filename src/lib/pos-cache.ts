interface CachedData {
  orgId: string;
  products: any[];
  customers: any[];
  timestamp: number;
}

let cache: CachedData | null = null;
const TTL_MS = 60000; // 1 minute — long enough to help, short enough to stay accurate

export function getPOSCache(orgId: string) {
  if (cache && cache.orgId === orgId && Date.now() - cache.timestamp < TTL_MS) {
    return { products: cache.products, customers: cache.customers };
  }
  return null;
}

export function setPOSCache(orgId: string, products: any[], customers: any[]) {
  cache = { orgId, products, customers, timestamp: Date.now() };
}

export function invalidatePOSCache() {
  cache = null;
}