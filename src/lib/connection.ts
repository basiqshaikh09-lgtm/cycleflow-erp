"use client";

import { useSyncExternalStore } from "react";

// Is Supabase reachable? The browser's own "online" sign only says there is a network, not that the
// internet works. So a failed save also marks us offline, and while offline we look again every few seconds.
// While online nothing is asked: it costs nothing.
const LOOK_AGAIN_MS = 8000;
let online = true;
let started = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function set(value: boolean) {
  if (online !== value) {
    online = value;
    listeners.forEach((l) => l());
  }
  if (timer) clearTimeout(timer);
  timer = value ? null : setTimeout(lookAgain, LOOK_AGAIN_MS);
}

export async function reachable(): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function lookAgain() {
  set(await reachable());
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("offline", () => set(false));
  window.addEventListener("online", () => void lookAgain());
  if (navigator.onLine === false) set(false);
}

export function markOffline() {
  start();
  set(false);
}

export function isOnline(): boolean {
  start();
  return online;
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => online, () => true);
}

// Did this fail because of the internet (true), or did the database really refuse it (false)?
export function isNetworkProblem(error: unknown, status?: number): boolean {
  if (status !== undefined && (status === 502 || status === 503 || status === 504 || status >= 520)) return true;
  const e = error as { message?: string; name?: string; code?: string } | null;
  if (!e || e.code) return false; // a database answer always has a code
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|timed? ?out|timeout|abort|connection|err_/i.test(`${e.name ?? ""} ${e.message ?? ""}`);
}

export class NoAnswer extends Error {
  constructor() { super("timeout: no answer"); }
}

// Waits a limited time. The work itself may still finish later, so only use it for work that is safe to repeat.
export function within<T>(work: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new NoAnswer()), ms);
    work.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}
