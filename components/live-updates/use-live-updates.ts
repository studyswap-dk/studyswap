"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// How often an open page asks the server for changes. Well inside the 10 seconds of
// NF5.1, also when the first call after the database has slept is slow.
const REFRESH_INTERVAL_MS = 5_000;

// F10, NF5.1: keeps a page up to date when the other student acts, by asking the server
// again every few seconds while the tab is visible, and once more when the student comes
// back to it. router.refresh() renders the page on the server again, so the changes
// arrive as props, the same way as on the first load, and what the student is typing is
// kept.
//
// Pages use it through <LiveUpdates />, once per page. This is the only place that
// decides how changes arrive. Neon Realtime is not used yet, and nothing reads
// NEON_REALTIME_URL. When it is built, it replaces the timer here, and the pages still
// show the changes the same way, see docs/live-updates.md.
export function useLiveUpdates() {
  const router = useRouter();

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = window.setInterval(refreshIfVisible, REFRESH_INTERVAL_MS);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [router]);
}
