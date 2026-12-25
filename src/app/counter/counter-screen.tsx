"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import UpiQr from "@/components/upi-qr";
import { showExact, upiLink } from "@/lib/upi";
import { LOOK_FAST, LOOK_SLOW, counterTopic, tokenFromHash, viewKey, whatToShow, type CounterView } from "@/lib/counter-screen";

const STORE = "counter-screen-code";

export default function CounterScreen() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [view, setView] = useState<CounterView | null>(null);
  const [gone, setGone] = useState(false);
  const [now, setNow] = useState(0);
  const [size, setSize] = useState(280);
  const lastAnswer = useRef(0);
  const thanksSince = useRef(0);
  const current = useRef<CounterView | null>(null);
  const pokesWork = useRef(false);
  const look = useRef<(via: "poke" | "self") => Promise<void>>(async () => {});

  // the code from the scanned link is kept on this phone, so opening the page again just works
  useEffect(() => {
    const read = () => {
      const fresh = tokenFromHash(window.location.hash);
      let stored: string | null = null;
      try {
        if (fresh) window.localStorage.setItem(STORE, fresh);
        stored = window.localStorage.getItem(STORE);
        if (fresh && stored === fresh) window.history.replaceState(null, "", window.location.pathname);
      } catch { /* storage blocked: the code stays in the address */ }
      if (fresh) setGone(false);
      setToken(fresh ?? stored);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  useEffect(() => {
    if (!token) return;
    const supabase = createClient();
    let stopped = false;
    let busy = false;
    let again: "poke" | "self" | null = null;
    let timer: ReturnType<typeof setTimeout>;
    lastAnswer.current = Date.now();

    look.current = async (via) => {
      if (busy) { again = again === "poke" ? "poke" : via; return; }
      busy = true;
      try {
        const { data, error } = await supabase.rpc("read_counter_screen", { p_token: token }).abortSignal(AbortSignal.timeout(6000));
        if (stopped) return;
        if (!error) {
          lastAnswer.current = Date.now();
          const next = (data ?? null) as CounterView | null;
          setGone(!next);
          if (viewKey(next) !== viewKey(current.current)) {
            if (current.current) pokesWork.current = via === "poke"; // a change we had to find ourselves means pokes are not arriving
            if (next?.state === "thanks") thanksSince.current = Date.now();
          }
          current.current = next;
          setView(next);
        }
      } catch { /* no internet: the screen says so when answers stop */ }
      finally {
        busy = false;
        setNow(Date.now());
        if (again && !stopped) { const via2 = again; again = null; void look.current(via2); }
      }
    };

    const loop = async () => {
      await look.current("self");
      if (!stopped) timer = setTimeout(loop, pokesWork.current ? LOOK_SLOW : LOOK_FAST);
    };
    void loop();
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const wake = () => { if (document.visibilityState === "visible") void look.current("self"); };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => { stopped = true; clearTimeout(timer); clearInterval(tick); document.removeEventListener("visibilitychange", wake); window.removeEventListener("online", wake); };
  }, [token]);

  const screenId = view?.id;
  useEffect(() => {
    if (!screenId) return;
    const supabase = createClient();
    const channel = supabase.channel(counterTopic(screenId)).on("broadcast", { event: "poke" }, () => void look.current("poke")).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [screenId]);

  // keep the phone's screen on, where the browser allows it
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const keepOn = async () => {
      try { if (document.visibilityState === "visible") lock = await (navigator as any).wakeLock?.request("screen"); } catch { /* not allowed, e.g. battery saver */ }
    };
    void keepOn();
    document.addEventListener("visibilitychange", keepOn);
    return () => { document.removeEventListener("visibilitychange", keepOn); void lock?.release().catch(() => {}); };
  }, []);

  useEffect(() => {
    const fit = () => setSize(Math.round(Math.min(window.innerWidth * 0.86, window.innerHeight * 0.56, 620)));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const page = "light-only min-h-dvh bg-white text-slate-900 flex flex-col items-center justify-center text-center p-4 gap-3 select-none";
  if (token === undefined) return <div className={page} />;
  if (!token || gone) {
    return (
      <div className={page}>
        <p className="text-xl font-bold">{token ? "This screen is disconnected" : "Counter screen"}</p>
        <p className="text-base text-slate-600 max-w-sm">On the billing computer, open New Sale, press <b>Counter screen</b>, and scan the code shown there with this phone.</p>
      </div>
    );
  }

  const show = whatToShow(view, now, lastAnswer.current, thanksSince.current);
  return (
    <div className={page} data-show={show}>
      {show === "offline" ? (
        <>
          <p className="text-2xl font-bold">Not connected</p>
          <p className="text-lg text-slate-600">Please use the shop&apos;s QR sticker.</p>
        </>
      ) : show === "pay" && view ? (
        <>
          <p className="text-xl font-semibold break-words max-w-full">{view.shop}</p>
          <UpiQr size={size} link={upiLink({ upiId: view.upi_id!, shopName: view.shop, amount: Number(view.amount), note: `Bill from ${view.shop}` })} label={`UPI QR for ${showExact(Number(view.amount))}`} />
          <p className="text-5xl font-bold tabular-nums">{showExact(Number(view.amount))}</p>
          <p className="text-base text-slate-600">Scan with any UPI app</p>
          <p className="text-sm text-slate-500 break-all">{view.upi_id}</p>
        </>
      ) : show === "thanks" ? (
        <>
          <p className="text-5xl font-bold text-green-700">Thank you!</p>
          <p className="text-xl">{view?.shop}</p>
        </>
      ) : (
        <>
          <p className="text-4xl font-bold break-words max-w-full">{view?.shop ?? ""}</p>
          {view && <p className="text-lg text-slate-600">Welcome</p>}
          <button type="button" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})} className="mt-8 text-sm text-slate-400 underline">Full screen</button>
        </>
      )}
    </div>
  );
}
