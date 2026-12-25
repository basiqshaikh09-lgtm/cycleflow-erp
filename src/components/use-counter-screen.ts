"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { counterTopic, getMyScreen, setMyScreen, type CounterState } from "@/lib/counter-screen";

// Billing-computer side: tells the connected counter screen what to show.
// amount > 0 shows the QR; null shows only the shop's name.
export function useCounterScreen(orgId: string | null, amount: number | null) {
  const [screenId, setScreenId] = useState<string | null>(null);
  const [silent, setSilent] = useState(false); // the phone has not answered lately
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef(0);
  const finished = useRef(false); // after "thank you" nothing else may be sent from this page

  useEffect(() => { if (orgId) setScreenId(getMyScreen(orgId)); }, [orgId]);

  const choose = useCallback((id: string | null) => {
    if (orgId) setMyScreen(orgId, id);
    setSilent(false);
    setScreenId(id);
  }, [orgId]);

  // one at a time and in order; if several wait, only the newest is sent
  const send = useCallback((id: string, what: CounterState): Promise<void> => {
    const n = ++latest.current;
    queue.current = queue.current.then(async () => {
      if (n !== latest.current) return;
      try {
        const supabase = createClient();
        const { data, error } = await supabase.rpc("set_counter_screen", { p_screen_id: id, p_state: what.state, p_amount: what.state === "pay" ? what.amount : null }).abortSignal(AbortSignal.timeout(6000));
        if (error) { setSilent(true); return; }
        if (!data?.connected) { choose(null); toast.error("The counter screen was disconnected."); return; }
        setSilent(!data.seen);
        const topic = counterTopic(id);
        const channel = supabase.channel(topic);
        await channel.httpSend("poke", {}, { timeout: 3000 }).catch(() => {}); // only makes it faster; the phone also looks by itself
      } catch { setSilent(true); }
    });
    return queue.current;
  }, [choose]);

  useEffect(() => {
    if (!screenId || finished.current) return;
    const what: CounterState = amount && amount > 0 ? { state: "pay", amount } : { state: "idle" };
    const go = () => { if (!finished.current) void send(screenId, what); };
    const wait = setTimeout(go, 350); // the amount may still be being typed
    const repeat = what.state === "pay" ? setInterval(go, 60000) : undefined; // the phone hides a QR that is not repeated
    return () => { clearTimeout(wait); clearInterval(repeat); };
  }, [screenId, amount, send]);

  // leaving the billing page: do not leave a QR behind
  const idRef = useRef(screenId);
  idRef.current = screenId;
  useEffect(() => () => { if (idRef.current && !finished.current) void send(idRef.current, { state: "idle" }); }, [send]);

  // after a completed sale; never holds up the bill for more than a moment
  const thanks = useCallback(async () => {
    finished.current = true;
    if (idRef.current) await Promise.race([send(idRef.current, { state: "thanks" }), new Promise<void>((r) => setTimeout(r, 1500))]);
  }, [send]);

  return { screenId, choose, silent, thanks };
}
