import type { Metadata, Viewport } from "next";
import CounterScreen from "./counter-screen";

export const metadata: Metadata = { title: "Counter screen", robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

// Faces the customer. No login: it can only read what the billing computer wants to show.
export default function CounterPage() {
  return <CounterScreen />;
}
