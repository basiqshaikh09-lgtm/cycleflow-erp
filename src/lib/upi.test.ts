import { describe, it, expect } from "vitest";
import { isUpiId, showExact, upiLink } from "./upi";

describe("UPI QR", () => {
  it("fills in the ID and the exact amount", () => {
    expect(upiLink({ upiId: "godwin@okaxis", shopName: "Godwin Cycles & Co", amount: 236, note: "Bill INV-202612-00001" }))
      .toBe("upi://pay?pa=godwin@okaxis&pn=Godwin%20Cycles%20%26%20Co&am=236.00&cu=INR&tn=Bill%20INV-202612-00001");
    expect(upiLink({ upiId: "a1@ybl", shopName: " ", amount: 1180.5 })).toBe("upi://pay?pa=a1@ybl&pn=Shop&am=1180.50&cu=INR");
  });
  it("a shop name cannot change who is paid or how much", () => {
    const link = upiLink({ upiId: "a1@ybl", shopName: "X&pa=thief@ybl&am=1", amount: 10 });
    const q = new URL(link).searchParams;
    expect([q.getAll("pa"), q.getAll("am")]).toEqual([["a1@ybl"], ["10.00"]]);
  });
  it("checks the shape of a UPI ID", () => {
    for (const ok of ["godwin.cycles@oksbi", "9876543210@ybl", " Shop-1@AXL "]) expect(isUpiId(ok)).toBe(true);
    for (const bad of ["", "9876543210", "shop@gmail.com", "a b@ybl", "shop@ok&am=1", "@ybl"]) expect(isUpiId(bad)).toBe(false);
  });
  it("shows the amount the UPI app will show", () => {
    expect([showExact(236), showExact(125000), showExact(99.5)]).toEqual(["₹236", "₹1,25,000", "₹99.50"]);
  });
});
