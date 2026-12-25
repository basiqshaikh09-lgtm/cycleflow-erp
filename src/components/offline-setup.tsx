"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { WifiOff, CloudUpload } from "lucide-react";
import { useOnline } from "@/lib/connection";
import { useWaitingBills } from "@/lib/offline-store";
import { uploadWaitingBills } from "@/lib/offline-upload";
import { saveBillingPage } from "@/lib/offline-page";

const BILLING = "/sales/pos";
export const UPLOADED_EVENT = "cycleflow-bills-uploaded";

// On every page of the app: the line at the top about the internet, the automatic upload of waiting
// bills, and (for people who bill) a saved copy of the billing page.
export default function OfflineSetup({ orgId, role, canBill }: { orgId: string; role: string; canBill: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const online = useOnline();
  const waiting = useWaitingBills();
  const [needsLogin, setNeedsLogin] = useState(false);
  const busy = useRef(false);
  const path = useRef(pathname);
  path.current = pathname;

  useEffect(() => {
    if (!canBill || !online) return;
    const t = setTimeout(() => void saveBillingPage(orgId, role), 4000); // after the page itself is ready
    return () => clearTimeout(t);
  }, [canBill, online, orgId, role]);

  const upload = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await uploadWaitingBills();
      setNeedsLogin(r.stopped === "login");
      if (r.saved > 0) toast.success(r.saved === 1 ? "1 offline bill uploaded." : `${r.saved} offline bills uploaded.`);
      if (r.attention > 0) toast.warning(`${r.attention} offline ${r.attention === 1 ? "bill needs" : "bills need"} attention. See Sales, Offline bills.`, { duration: 15000 });
      if (r.saved > 0 || r.attention > 0) {
        window.dispatchEvent(new Event(UPLOADED_EVENT));
        if (path.current !== BILLING) router.refresh();
      }
    } finally {
      busy.current = false;
    }
  }, [router]);

  const count = waiting.length;
  useEffect(() => {
    if (!online || count === 0) return;
    void upload();
    const t = setInterval(upload, 30000);
    return () => clearInterval(t);
  }, [online, count, upload]);

  // Without internet, stay on this page instead of losing what is being typed.
  useEffect(() => {
    if (online) return;
    function stop(e: MouseEvent) {
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (canBill && url.pathname === BILLING && window.location.pathname !== BILLING) return;
      e.preventDefault();
      e.stopPropagation();
      if (url.pathname !== window.location.pathname) toast.info(canBill ? "That page needs the internet. Billing still works." : "That page needs the internet.");
    }
    document.addEventListener("click", stop, true);
    return () => document.removeEventListener("click", stop, true);
  }, [online, canBill]);

  const bills = count === 1 ? "1 bill" : `${count} bills`;
  const stuck = waiting.find((b) => b.problem);

  if (!online) {
    return (
      <div role="status" className="sticky top-0 z-40 bg-red-600 text-white text-xs px-4 py-2 flex items-center justify-center gap-2 text-center">
        <WifiOff size={14} className="flex-shrink-0" />
        <span>
          {canBill ? "No internet. Billing works; other pages need the internet." : "No internet. Changes can't be saved until it is back."}
          {count > 0 && ` ${bills} waiting to upload.`}
          {canBill && pathname !== BILLING && <> <a href={BILLING} className="underline font-semibold">Open billing</a></>}
        </span>
      </div>
    );
  }
  if (count === 0) return null;
  return (
    <div role="status" className="sticky top-0 z-40 bg-amber-700 text-white text-xs px-4 py-2 flex items-center justify-center gap-2 text-center">
      <CloudUpload size={14} className="flex-shrink-0" />
      <span>
        {needsLogin ? <>Log in again to upload {bills}. <a href="/login?expired=1" className="underline font-semibold">Log in</a></>
          : stuck ? `${bills} could not be uploaded with this login. Log in as someone who bills in that shop. They stay safe on this computer.`
          : `Uploading ${bills} made without internet...`}
      </span>
    </div>
  );
}
