"use client";

import WaitingBills from "@/components/waiting-bills";
import { useWaitingBills } from "@/lib/offline-store";

export default function WaitingHere() {
  return <WaitingBills bills={useWaitingBills()} />;
}
