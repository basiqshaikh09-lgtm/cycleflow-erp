import { describe, it, expect } from "vitest";
import { deviceCode, dueOf, offlineProblem, paidOf, problemText, slipNumber, toUpload, waitingDue, waitingQuantities, type OfflineBill } from "./offline-bill";
import { isNetworkProblem } from "./connection";

const bill = (o: Partial<OfflineBill> = {}): OfflineBill => ({
  id: "b1", orgId: "o1", slipNo: "T-K7Q-1", madeAt: "2026-12-26T10:00:00.000Z", madeBy: "Ravi", customerId: null, customerName: null, newCustomer: null, phone: "",
  items: [{ product_id: "p1", name: "Tyre", quantity: 2, unit_price: 236 }], gross: 472, discount: 0, total: 472, paymentMethod: "cash", amountPaid: 472, split: null,
  shop: { name: "Godwin", address: null, phone: null }, ...o,
});

describe("offline bill", () => {
  it("works out paid and due with a split payment", () => {
    const b = bill({ amountPaid: 100, split: { method: "upi", amount: 72 } });
    expect(paidOf(b)).toBe(172);
    expect(dueOf(b)).toBe(300);
    expect(dueOf(bill())).toBe(0);
  });

  it("lets credit bills through only with a customer", () => {
    expect(offlineProblem(bill())).toBeNull();
    expect(offlineProblem(bill({ amountPaid: 0 }))).toContain("needs a customer");
    expect(offlineProblem(bill({ amountPaid: 0, customerId: "c1" }))).toBeNull();
    expect(offlineProblem(bill({ amountPaid: 0, newCustomer: { name: "Asha", phone: "9876543210" } }))).toBeNull();
    expect(offlineProblem(bill({ amountPaid: 0, newCustomer: { name: " ", phone: "9876543210" } }))).toContain("needs a customer");
    expect(offlineProblem(bill({ amountPaid: 0, newCustomer: { name: "Asha", phone: "" } }))).toContain("needs a customer");
  });

  it("knows what is already sold and owed on waiting bills", () => {
    const list = [bill(), bill({ id: "b2", customerId: "c1", amountPaid: 400 }), bill({ id: "b3", items: [{ product_id: "p2", name: "Bell", quantity: 1, unit_price: 10 }] })];
    expect(waitingQuantities(list).get("p1")).toBe(4);
    expect(waitingQuantities(list).get("p2")).toBe(1);
    expect(waitingDue(list, "c1")).toBe(72);
    expect(waitingDue(list, "c9")).toBe(0);
  });

  it("sends exactly what the database expects", () => {
    const u = toUpload(bill({ split: { method: "upi", amount: 5 } }));
    expect(u).toMatchObject({ id: "b1", slip_no: "T-K7Q-1", total: 472, amount_paid: 472, payment_method: "cash", split: { method: "upi", amount: 5 } });
    expect(u).not.toHaveProperty("shop");
    expect(u).not.toHaveProperty("orgId");
  });

  it("makes slip numbers that are easy to read", () => {
    expect(slipNumber(deviceCode(() => 0), 12)).toBe("T-AAA-12");
    expect(deviceCode()).toMatch(/^[A-HJKMNP-Z2-9]{3}$/);
    expect(problemText("insufficient_stock: not enough")).toContain("Correct the stock");
    expect(problemText(null)).toContain("unknown reason");
  });
});

describe("internet problem or a real refusal", () => {
  it("tells them apart", () => {
    expect(isNetworkProblem({ message: "TypeError: Failed to fetch", code: "" }, 0)).toBe(true);
    expect(isNetworkProblem({ message: "TypeError: Load failed", code: "" })).toBe(true);
    expect(isNetworkProblem({ message: "TimeoutError: signal timed out", code: "" })).toBe(true);
    expect(isNetworkProblem({ message: "<html>Bad gateway</html>" }, 502)).toBe(true);
    expect(isNetworkProblem({ message: "insufficient_stock: not enough stock", code: "P0001" }, 400)).toBe(false);
    expect(isNetworkProblem({ message: "JWT expired", code: "PGRST303" }, 401)).toBe(false);
    expect(isNetworkProblem(null, 200)).toBe(false);
  });
});
