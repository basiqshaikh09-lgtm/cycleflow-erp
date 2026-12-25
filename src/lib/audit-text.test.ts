import { describe, it, expect } from "vitest";
import { describeChange, describeDeleted } from "./audit-text";

describe("activity history words", () => {
  it("reads naturally", () => {
    expect(describeChange({ field: "selling_price", from: "236", to: "250" })).toBe("selling price: ₹236 → ₹250");
    expect(describeChange({ field: "gst", from: "29X", to: null })).toBe("GST number: 29X removed");
    expect(describeChange({ field: "pay_rate", from: null, to: "12000.00" })).toBe("pay: ₹12,000");
    expect(describeChange({ field: "difference", from: null, to: "-50.00" })).toBe("difference: -₹50");
    expect(describeChange({ field: "expected", from: null, to: 9300 })).toBe("should be: ₹9,300");
    expect(describeChange({ field: "gst_rate", from: "18", to: "0" })).toBe("GST rate: 18% → 0%");
    expect(describeChange({ field: "quantity", from: null, to: "-2" })).toBe("quantity: -2");
    expect(describeChange({ field: "auto_backup_enabled", from: "true", to: "false" })).toBe("nightly backup: on → off");
    expect(describeChange({ field: "locked up to", from: null, to: "2026-11-30" })).toBe("locked up to: 30 Nov 2026");
  });
  it("describes a deleted record", () => {
    expect(describeDeleted([{ field: "name", from: "Bell", to: null }, { field: "sku", from: "B1", to: null }, { field: "selling_price", from: "118", to: null }])).toBe("SKU B1, selling price ₹118");
  });
});
