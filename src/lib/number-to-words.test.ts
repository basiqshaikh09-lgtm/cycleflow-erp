import { describe, it, expect } from "vitest";
import { numberToWordsINR } from "./number-to-words";

describe("numberToWordsINR", () => {
  it("converts a simple amount", () => {
    expect(numberToWordsINR(500)).toBe("Five Hundred Rupees Only");
  });

  it("handles paise correctly", () => {
    expect(numberToWordsINR(150.50)).toBe("One Hundred Fifty Rupees and Fifty Paise Only");
  });

  it("handles zero", () => {
    expect(numberToWordsINR(0)).toBe("Zero Rupees Only");
  });

  it("handles lakhs", () => {
    expect(numberToWordsINR(150000)).toBe("One Lakh Fifty Thousand Rupees Only");
  });
});