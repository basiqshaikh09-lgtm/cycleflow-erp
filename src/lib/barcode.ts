// EAN-13 barcodes (the kind on every shop item). They never expire and need no subscription.
// Codes made by CycleFlow start with 2, the range reserved worldwide for a shop's own numbering.

const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
const R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"];
// which of L/G each of the six left digits uses, decided by the first digit
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

export function ean13CheckDigit(body12: string): number {
  if (!/^\d{12}$/.test(body12)) throw new Error("EAN-13 needs 12 digits before the check digit");
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(body12[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
}

export function isValidEan13(code: string): boolean {
  return /^\d{13}$/.test(code) && ean13CheckDigit(code.slice(0, 12)) === Number(code[12]);
}

// A 12-digit UPC-A is the same as an EAN-13 with a leading 0.
export function toEan13(code: string | null | undefined): string | null {
  const c = (code ?? "").trim();
  if (/^\d{12}$/.test(c)) return isValidEan13("0" + c) ? "0" + c : null;
  return isValidEan13(c) ? c : null;
}

// The 95 dark/light stripes (as "1" and "0") of an EAN-13 code.
export function ean13Modules(code: string): string {
  if (!isValidEan13(code)) throw new Error("Not a valid EAN-13 code");
  const digits = code.split("").map(Number);
  const parity = PARITY[digits[0]];
  let bits = "101";
  for (let i = 0; i < 6; i++) bits += (parity[i] === "L" ? L : G)[digits[i + 1]];
  bits += "01010";
  for (let i = 0; i < 6; i++) bits += R[digits[i + 7]];
  bits += "101";
  return bits;
}

// Read the stripes back into digits (used to prove the drawing is right).
export function decodeEan13Modules(bits: string): string | null {
  if (bits.length !== 95 || !bits.startsWith("101") || bits.slice(45, 50) !== "01010" || !bits.endsWith("101")) return null;
  let parity = "";
  let digits = "";
  for (let i = 0; i < 6; i++) {
    const part = bits.slice(3 + i * 7, 10 + i * 7);
    const l = L.indexOf(part);
    const g = G.indexOf(part);
    if (l >= 0) { parity += "L"; digits += l; } else if (g >= 0) { parity += "G"; digits += g; } else return null;
  }
  const first = PARITY.indexOf(parity);
  if (first < 0) return null;
  for (let i = 0; i < 6; i++) {
    const r = R.indexOf(bits.slice(50 + i * 7, 57 + i * 7));
    if (r < 0) return null;
    digits += r;
  }
  const code = `${first}${digits}`;
  return isValidEan13(code) ? code : null;
}

// SVG picture of the barcode with the number under it. Only digits go in, so it is safe to place in a page.
export function ean13Svg(code: string, opts: { moduleWidth?: number; height?: number } = {}): string {
  const bits = ean13Modules(code);
  const mw = opts.moduleWidth ?? 1;
  const barH = opts.height ?? 50;
  const quietL = 9;
  const quietR = 9;
  const textH = 11;
  const guardExtra = 5;
  const width = (quietL + 95 + quietR) * mw;
  const height = barH + guardExtra + textH;
  const isGuard = (i: number) => i < 3 || (i >= 45 && i < 50) || i >= 92;
  let rects = "";
  let i = 0;
  while (i < bits.length) {
    if (bits[i] === "1") {
      let j = i;
      while (j < bits.length && bits[j] === "1" && isGuard(j) === isGuard(i)) j++;
      const h = isGuard(i) ? barH + guardExtra : barH;
      rects += `<rect x="${(quietL + i) * mw}" y="0" width="${(j - i) * mw}" height="${h}"/>`;
      i = j;
    } else i++;
  }
  const ty = barH + guardExtra + textH - 2;
  const fs = 10 * mw;
  const text =
    `<text x="${(quietL - 3) * mw}" y="${ty}" text-anchor="end" font-size="${fs}">${code[0]}</text>` +
    `<text x="${(quietL + 3 + 21) * mw}" y="${ty}" text-anchor="middle" font-size="${fs}" textLength="${42 * mw}" lengthAdjust="spacing">${code.slice(1, 7)}</text>` +
    `<text x="${(quietL + 50 + 21) * mw}" y="${ty}" text-anchor="middle" font-size="${fs}" textLength="${42 * mw}" lengthAdjust="spacing">${code.slice(7)}</text>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="Barcode ${code}" preserveAspectRatio="xMidYMid meet">` +
    `<rect width="${width}" height="${height}" fill="#fff"/><g fill="#000">${rects}</g>` +
    `<g fill="#000" font-family="Arial, Helvetica, sans-serif">${text}</g></svg>`
  );
}
