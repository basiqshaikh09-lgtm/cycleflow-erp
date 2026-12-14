import { describe, it, expect } from "vitest";
import { fetchAll, PAGE_SIZE } from "./fetch-all";

const fake = (total: number) => {
  const calls: [number, number][] = [];
  const build = (from: number, to: number) => {
    calls.push([from, to]);
    const rows = Array.from({ length: Math.max(0, Math.min(to, total - 1) - from + 1) }, (_, i) => ({ id: from + i }));
    return Promise.resolve({ data: rows, error: null });
  };
  return { build, calls };
};

describe("fetchAll", () => {
  it("returns everything from a small list in one request", async () => {
    const f = fake(10);
    expect(await fetchAll(f.build)).toHaveLength(10);
    expect(f.calls).toEqual([[0, PAGE_SIZE - 1]]);
  });
  it("keeps going past 1000 rows", async () => {
    const f = fake(2500);
    const rows = await fetchAll<{ id: number }>(f.build);
    expect(rows).toHaveLength(2500);
    expect(rows[2499].id).toBe(2499);
    expect(f.calls).toHaveLength(3);
  });
  it("asks once more when the list is an exact multiple of the page size", async () => {
    const f = fake(2000);
    expect(await fetchAll(f.build)).toHaveLength(2000);
    expect(f.calls).toHaveLength(3);
  });
  it("handles an empty list", async () => {
    expect(await fetchAll(fake(0).build)).toEqual([]);
  });
  it("stops with the database's own message when a page fails", async () => {
    await expect(fetchAll(() => Promise.resolve({ data: null, error: { message: "boom" } }))).rejects.toThrow("boom");
  });
});
