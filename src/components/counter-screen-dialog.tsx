"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import UpiQr from "@/components/upi-qr";

interface Screen { id: string; name: string; last_seen_at: string | null }

export default function CounterScreenDialog({ orgId, screenId, onChoose, hasUpi }: { orgId: string; screenId: string | null; onChoose: (id: string | null) => void; hasUpi: boolean }) {
  const [open, setOpen] = useState(false);
  const [screens, setScreens] = useState<Screen[]>([]);
  const [fresh, setFresh] = useState<{ id: string; link: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await createClient().from("counter_screens").select("id, name, last_seen_at").eq("organization_id", orgId).order("created_at");
    if (data) setScreens(data as Screen[]);
  }, [orgId]);

  useEffect(() => {
    if (!open) return;
    void load();
    const t = setInterval(load, fresh ? 2000 : 15000);
    return () => clearInterval(t);
  }, [open, load, fresh]);

  const scanned = !!fresh && !!screens.find((s) => s.id === fresh.id)?.last_seen_at;

  async function connect() {
    setBusy(true);
    const { data, error } = await createClient().rpc("connect_counter_screen", { p_organization_id: orgId });
    setBusy(false);
    if (error || !data) { toast.error(getFriendlyErrorMessage(error)); return; }
    setFresh({ id: data.id, link: `${window.location.origin}/counter#${data.token}` });
    onChoose(data.id);
  }

  async function disconnect(id: string) {
    setBusy(true);
    const { error } = await createClient().rpc("disconnect_counter_screen", { p_screen_id: id });
    setBusy(false);
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    if (id === screenId) onChoose(null);
    if (id === fresh?.id) setFresh(null);
    toast.success("Disconnected. That screen no longer works.");
    void load();
  }

  function close() { setOpen(false); setFresh(null); }

  const small = "px-2.5 py-1 text-xs rounded-md border border-border text-foreground disabled:opacity-50";
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground whitespace-nowrap">
        {screenId ? "Counter screen: on" : "Counter screen"}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="counter-title">
          <div className="bg-card border border-border rounded-lg p-5 w-full max-w-sm max-h-full overflow-y-auto space-y-3 text-foreground">
            <h3 id="counter-title" className="font-semibold text-sm">Counter screen</h3>
            {!hasUpi ? (
              <p className="text-xs text-muted-foreground">First, the owner needs to save the shop&apos;s UPI ID in Settings, UPI payments.</p>
            ) : fresh && !scanned ? (
              <div className="space-y-2 text-center">
                <div className="flex justify-center"><UpiQr link={fresh.link} size={230} label="Code to connect a counter screen" /></div>
                <p className="text-xs">Scan this with the <b>spare phone&apos;s camera</b> and open the link.</p>
                <p className="text-[11px] text-muted-foreground">Don&apos;t photograph or share this code. For a second monitor, <a href={fresh.link} target="_blank" rel="noopener noreferrer" className="text-brand underline">open it in a new window</a> and move the window there.</p>
              </div>
            ) : fresh ? (
              <p className="text-sm text-green-600 font-medium">Connected. Put the phone facing the customer and keep it on charge.</p>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">A spare phone facing the customer shows the UPI QR by itself while you bill here.</p>
                {screens.length > 0 && (
                  <ul className="divide-y divide-border border border-border rounded-md">
                    {screens.map((s) => (
                      <li key={s.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                        <span>{s.name}<span className="block text-[11px] text-muted-foreground">{s.id === screenId ? "Used by this computer" : "Not used by this computer"}{s.last_seen_at ? `, last seen ${new Date(s.last_seen_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : ""}</span></span>
                        <span className="flex gap-1.5 shrink-0">
                          {s.id !== screenId && s.last_seen_at && <button type="button" onClick={() => onChoose(s.id)} className={small}>Use here</button>}
                          <button type="button" disabled={busy} onClick={() => disconnect(s.id)} className={`${small} text-red-600`}>Disconnect</button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <button type="button" onClick={connect} disabled={busy} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium disabled:opacity-50">{busy ? "..." : screens.length ? "Connect another screen" : "Connect a screen"}</button>
              </>
            )}
            <div className="flex justify-end"><button type="button" onClick={close} className={small}>Close</button></div>
          </div>
        </div>
      )}
    </>
  );
}
