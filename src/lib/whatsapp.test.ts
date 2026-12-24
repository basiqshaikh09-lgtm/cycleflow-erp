import { describe, it, expect } from "vitest";
import { billMessage, showNumber, whatsappNumber, whatsappUrl } from "./whatsapp";

describe("WhatsApp bill", () => {
  it("accepts the usual ways of writing an Indian mobile number", () => {
    for (const p of ["9876543210", "98765 43210", "+91 98765-43210", "098765 43210", "919876543210"]) expect(whatsappNumber(p)).toBe("919876543210");
  });
  it("refuses landlines, short, long and empty numbers", () => {
    for (const p of ["", null, undefined, "98765", "0484 2223334", "1234567890", "98765432101", "abc"]) expect(whatsappNumber(p)).toBe("");
  });
  it("opens the right chat on a phone and on a computer", () => {
    expect(whatsappUrl("919876543210", "a & b", true)).toBe("https://wa.me/919876543210?text=a%20%26%20b");
    expect(whatsappUrl("919876543210", "hi", false)).toBe("https://web.whatsapp.com/send?phone=919876543210&text=hi");
    expect(whatsappUrl("", "hi", false)).toBe("https://wa.me/?text=hi");
  });
  it("writes the message", () => {
    expect(billMessage("Godwin Cycles", "bill", "INV-1", 236, "https://x/receipt/1")).toBe("Thank you for shopping at Godwin Cycles. Your bill INV-1 for Rs. 236: https://x/receipt/1");
    expect(billMessage(null, "bill", "INV-1", 236, "u")).toBe("Your bill INV-1 for Rs. 236: u");
    expect(showNumber("919876543210")).toBe("98765 43210");
  });
});
