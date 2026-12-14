import { describe, it, expect } from "vitest";
import { ean13CheckDigit, isValidEan13, toEan13, ean13Modules, decodeEan13Modules, ean13Svg } from "./barcode";

describe("EAN-13", () => {
  it("works out the check digit like real products", () => {
    expect(ean13CheckDigit("400638133393")).toBe(1); // 4006381333931
    expect(ean13CheckDigit("590123412345")).toBe(7); // 5901234123457
    expect(ean13CheckDigit("200000000001")).toBe(5);
    expect(() => ean13CheckDigit("123")).toThrow();
  });
  it("accepts good codes and rejects wrong ones", () => {
    expect(isValidEan13("4006381333931")).toBe(true);
    expect(isValidEan13("4006381333932")).toBe(false);
    expect(isValidEan13("400638133393")).toBe(false);
    expect(isValidEan13("40063813339X1")).toBe(false);
    expect(isValidEan13("")).toBe(false);
  });
  it("turns a 12-digit UPC-A into EAN-13 and ignores anything else", () => {
    expect(toEan13("036000291452")).toBe("0036000291452");
    expect(toEan13(" 4006381333931 ")).toBe("4006381333931");
    expect(toEan13("036000291453")).toBeNull();
    expect(toEan13("ABC-123")).toBeNull();
    expect(toEan13(null)).toBeNull();
  });
  it("draws 95 stripes with the start, middle and end markers", () => {
    const bits = ean13Modules("4006381333931");
    expect(bits).toHaveLength(95);
    expect(bits.startsWith("101")).toBe(true);
    expect(bits.slice(45, 50)).toBe("01010");
    expect(bits.endsWith("101")).toBe(true);
    expect(/^[01]+$/.test(bits)).toBe(true);
  });
  it("reads back exactly what it drew, for 20000 random codes", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    for (let t = 0; t < 20000; t++) {
      let body = "";
      for (let i = 0; i < 12; i++) body += Math.floor(rnd() * 10);
      const code = body + ean13CheckDigit(body);
      expect(decodeEan13Modules(ean13Modules(code))).toBe(code);
    }
  });
  it("refuses to draw an invalid code", () => {
    expect(() => ean13Modules("4006381333932")).toThrow();
    expect(() => ean13Svg("abc")).toThrow();
  });
  it("makes an SVG that holds only the digits it was given", () => {
    const svg = ean13Svg("2000000000015");
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("2000000000015");
    expect(svg).toContain("viewBox");
    expect((svg.match(/<rect /g) ?? []).length).toBeGreaterThan(20);
  });
});
