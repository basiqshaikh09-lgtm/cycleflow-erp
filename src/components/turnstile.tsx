"use client";

import { useEffect, useRef, useState } from "react";

// Cloudflare's script only looks for widgets once, when it first loads. That broke the widget after
// moving between Login, Sign up and Forgot password without a full page reload. This component asks
// the script to draw the widget itself every time it appears on screen.

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const LOAD_TIMEOUT_MS = 15000;

let scriptPromise: Promise<any> | null = null;

function loadTurnstile(): Promise<any> {
  const w = window as any;
  if (w.turnstile) return Promise.resolve(w.turnstile);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => (w.turnstile ? resolve(w.turnstile) : reject(new Error("turnstile missing")));
    script.onerror = () => {
      script.remove();
      scriptPromise = null; // allow a retry
      reject(new Error("turnstile failed to load"));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

type State = "loading" | "shown" | "ready" | "failed";

export default function Turnstile({
  onToken,
  resetKey = 0,
}: {
  onToken: (token: string) => void;
  resetKey?: number; // change this number to ask for a fresh check (after a failed sign-in, for example)
}) {
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const firstReset = useRef(true);
  const [state, setState] = useState<State>("loading");
  const [attempt, setAttempt] = useState(0);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  useEffect(() => {
    onTokenRef.current = onToken;
  });

  useEffect(() => {
    if (!siteKey) {
      setState("failed");
      return;
    }
    let cancelled = false;
    setState("loading");
    onTokenRef.current("");

    const timer = setTimeout(() => {
      if (!cancelled) setState((s) => (s === "loading" ? "failed" : s));
    }, LOAD_TIMEOUT_MS);

    loadTurnstile()
      .then((ts) => {
        if (cancelled || !box.current) return;
        widgetId.current = ts.render(box.current, {
          sitekey: siteKey,
          theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
          callback: (token: string) => {
            onTokenRef.current(token);
            setState("ready");
          },
          "expired-callback": () => {
            onTokenRef.current("");
            setState("shown");
          },
          "error-callback": () => {
            onTokenRef.current("");
            setState("failed");
          },
        });
        setState("shown");
      })
      .catch(() => {
        if (!cancelled) setState("failed");
      });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      const ts = (window as any).turnstile;
      if (widgetId.current && ts) {
        try {
          ts.remove(widgetId.current);
        } catch {
          // already gone
        }
      }
      widgetId.current = null;
    };
  }, [attempt, siteKey]);

  useEffect(() => {
    if (firstReset.current) {
      firstReset.current = false;
      return;
    }
    const ts = (window as any).turnstile;
    if (widgetId.current && ts) {
      onTokenRef.current("");
      setState("shown");
      try {
        ts.reset(widgetId.current);
      } catch {
        setState("failed");
      }
    }
  }, [resetKey]);

  return (
    <div className="space-y-2">
      <div ref={box} />
      {state === "loading" && <p className="text-xs text-muted-foreground">Loading the security check…</p>}
      {state === "failed" && (
        <p className="text-xs text-red-600">
          The security check could not load.{" "}
          <button type="button" onClick={() => setAttempt((a) => a + 1)} className="underline font-medium">
            Try again
          </button>
          . If it keeps failing, check your internet connection or turn off ad-blockers for this site.
        </p>
      )}
    </div>
  );
}
