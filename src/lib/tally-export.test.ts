import { describe, it, expect } from "vitest";
import { generateTallySalesXML } from "./tally-export";

describe("generateTallySalesXML", () => {
  it("produces valid XML structure", () => {
    const xml = generateTallySalesXML("Test Shop", [
      { invoiceNumber: "INV-1", date: "20260815", partyName: "Test Customer", amount: 1000 },
    ]);
    expect(xml).toContain("<?xml version=");
    expect(xml).toContain("<ENVELOPE>");
    expect(xml).toContain("INV-1");
  });

  it("escapes special characters in party names", () => {
    const xml = generateTallySalesXML("Test Shop", [
      { invoiceNumber: "INV-2", date: "20260815", partyName: "R&D Cycles", amount: 500 },
    ]);
    expect(xml).toContain("R&amp;D Cycles");
    expect(xml).not.toContain("R&D Cycles<");
  });
});