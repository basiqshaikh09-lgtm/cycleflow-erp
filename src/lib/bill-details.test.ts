import { describe, it, expect } from "vitest";
import { withSavedDetails, withSavedProduct } from "./bill-details";

describe("saved bill details", () => {
  it("an old bill keeps its own customer and shop, but shows today's logo", () => {
    const b = withSavedDetails({ customers: { name: "New", gst: "X", email: "e" }, organizations: { name: "New Shop", logo_url: "l" }, bill_to: { name: "Old", gst: null }, bill_from: { name: "Old Shop" } });
    expect(b.customers).toEqual({ name: "Old", gst: null, email: "e" });
    expect(b.organizations).toEqual({ name: "Old Shop", logo_url: "l" });
  });
  it("falls back when nothing was saved, and a walk-in stays a walk-in", () => {
    expect(withSavedDetails({ customers: { name: "A" } }).customers).toEqual({ name: "A" });
    expect(withSavedDetails({ customers: null, bill_to: null }).customers).toBeNull();
  });
  it("an item keeps its name and HSN, even an empty HSN", () => {
    expect(withSavedProduct({ product_name: "Tyre", product_sku: "T", hsn: null, products: { name: "Tube", hsn: "9" } }).products).toEqual({ name: "Tyre", sku: "T", hsn: null });
    expect(withSavedProduct({ product_name: null, products: { name: "Tube" } }).products).toEqual({ name: "Tube" });
  });
});
