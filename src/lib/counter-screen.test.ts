import { describe, it, expect } from "vitest";
import { tokenFromHash, viewKey, whatToShow, type CounterView } from "./counter-screen";

const pay: CounterView = { id: "1", shop: "S", state: "pay", amount: 236, upi_id: "a1@ybl" };

describe("counter screen", () => {
  it("reads the code from the link and refuses anything else", () => {
    const t = "0a".repeat(32);
    expect(tokenFromHash("#" + t)).toBe(t);
    for (const bad of ["", "#", "#abc", "#" + t + "0", "#" + t.toUpperCase()]) expect(tokenFromHash(bad)).toBeNull();
  });
  it("shows the QR only while answers keep coming", () => {
    expect(whatToShow(pay, 10_000, 9_000, 0)).toBe("pay");
    expect(whatToShow(pay, 30_000, 9_000, 0)).toBe("offline");
  });
  it("never shows a QR without an amount or a UPI ID", () => {
    expect(whatToShow({ ...pay, amount: undefined }, 1, 1, 0)).toBe("idle");
    expect(whatToShow({ ...pay, upi_id: undefined }, 1, 1, 0)).toBe("idle");
  });
  it("thank you lasts a few seconds", () => {
    const thanks: CounterView = { id: "1", shop: "S", state: "thanks" };
    expect(whatToShow(thanks, 15_000, 15_000, 10_000)).toBe("thanks");
    expect(whatToShow(thanks, 19_000, 19_000, 10_000)).toBe("idle");
  });
  it("notices a changed amount", () => expect(viewKey(pay)).not.toBe(viewKey({ ...pay, amount: 237 })));
});
