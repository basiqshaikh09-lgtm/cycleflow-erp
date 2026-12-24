import QRCode from "qrcode";

// Draws the QR as one shape, always black on white so every UPI app can read it, on screen and on paper.
export default function UpiQr({ link, size = 200, label }: { link: string; size?: number; label: string }) {
  const { size: n, data } = QRCode.create(link, { errorCorrectionLevel: "M" }).modules;
  let path = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (data[y * n + x]) path += `M${x} ${y}h1v1h-1z`;
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`-4 -4 ${n + 8} ${n + 8}`} shapeRendering="crispEdges" className="rounded" style={{ background: "#fff" }}>
      <path d={path} fill="#000" />
    </svg>
  );
}
