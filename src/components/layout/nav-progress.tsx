"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// A thin moving line at the top, from the moment a link is pressed until the new page shows.
// It costs the server nothing.
export default function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [going, setGoing] = useState(false);

  useEffect(() => {
    setGoing(false);
  }, [pathname, search]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname.startsWith("/api/")) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      setGoing(true);
    }
    // coming back with the Back button can bring the page back exactly as it was left
    const stop = () => setGoing(false);
    document.addEventListener("click", onClick);
    window.addEventListener("pageshow", stop);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("pageshow", stop);
    };
  }, []);

  useEffect(() => {
    if (!going) return;
    const t = setTimeout(() => setGoing(false), 15000);
    return () => clearTimeout(t);
  }, [going]);

  if (!going) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-[60] h-0.5 pointer-events-none" role="progressbar" aria-label="Loading">
      <div className="nav-progress h-full bg-brand" />
    </div>
  );
}
