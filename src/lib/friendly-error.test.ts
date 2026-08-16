import { describe, it, expect } from "vitest";
import { getFriendlyErrorMessage } from "./friendly-error";

describe("getFriendlyErrorMessage", () => {
  it("handles insufficient stock", () => {
    expect(getFriendlyErrorMessage({ message: "insufficient_stock: xyz" })).toContain("Not enough stock");
  });

  it("handles duplicate key errors", () => {
    expect(getFriendlyErrorMessage({ code: "23505" })).toContain("already exists");
  });

  it("handles foreign key violations", () => {
    expect(getFriendlyErrorMessage({ code: "23503" })).toContain("linked to existing records");
  });

  it("handles missing error gracefully", () => {
    expect(getFriendlyErrorMessage(null)).toBe("Something went wrong. Please try again.");
  });

  it("falls back for unrecognized internal errors", () => {
    const result = getFriendlyErrorMessage({ message: "SomeWeirdInternalError: stack trace garbage too long to show a real user" });
    expect(result).toContain("Something went wrong");
  });
});