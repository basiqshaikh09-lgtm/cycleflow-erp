"use client";

import { createClient } from "@/lib/supabase/client";
import { isNetworkProblem, markOffline, within } from "@/lib/connection";
import { toUpload } from "@/lib/offline-bill";
import { listBills, noteProblem, removeBill } from "@/lib/offline-store";
import { rememberBillNumber } from "@/lib/whatsapp";

export interface UploadResult { saved: number; attention: number; stopped: "internet" | "login" | null }

// Sends the waiting bills, oldest first. Safe to call at any time and from several tabs:
// only one tab works at a time, and the database saves each bill once whatever happens.
export async function uploadWaitingBills(): Promise<UploadResult> {
  const result: UploadResult = { saved: 0, attention: 0, stopped: null };
  const work = async () => {
    const supabase = createClient();
    for (const bill of await listBills()) {
      let answer: { data: any; error: any; status: number };
      try {
        answer = await within(supabase.rpc("upload_offline_bill", { p_organization_id: bill.orgId, p_bill: toUpload(bill) }), 20000);
      } catch (e) {
        answer = { data: null, error: e, status: 0 };
      }
      const { data, error, status } = answer;
      if (error) {
        if (isNetworkProblem(error, status)) { markOffline(); result.stopped = "internet"; return; }
        if (status === 401 || /jwt/i.test(String(error.message))) { result.stopped = "login"; return; }
        // for example: logged in as someone who may not bill in this shop. The bill stays here.
        await noteProblem(bill, String(error.message ?? "unknown"));
        continue;
      }
      // from here the database has the whole bill, also when it needs attention
      if (data?.status === "posted" || data?.status === "attention" || data?.status === "dropped") {
        if (data.invoice_id) rememberBillNumber(data.invoice_id, bill.phone);
        await removeBill(bill.id);
        if (data.status === "posted") result.saved += 1;
        else if (data.status === "attention") result.attention += 1;
      }
    }
  };
  if (navigator.locks) await navigator.locks.request("cycleflow-upload-bills", { ifAvailable: true }, async (lock) => { if (lock) await work(); });
  else await work();
  return result;
}
