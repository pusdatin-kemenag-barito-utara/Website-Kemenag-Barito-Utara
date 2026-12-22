import { useEffect, useRef } from "react";
import { getPocketBase } from "@/lib/pocketbase/client";

const CHANNEL_NAME = "kemenag_pmpzi_sync";
const STORAGE_KEY = "kemenag_pmpzi_sync_ts";

/**
 * Broadcasts a PMPZI change event to other open browser tabs immediately.
 */
export function notifyPmpziUpdated(collection) {
  if (typeof window === "undefined") return;
  try {
    if ("BroadcastChannel" in window) {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage({ collection, ts: Date.now() });
      ch.close();
    }
  } catch {}
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ collection, ts: Date.now() })
    );
  } catch {}
}

/**
 * Subscribes a public PMPZI view to live updates without full page reload:
 * 1. PocketBase Realtime SSE (works across devices/users)
 * 2. BroadcastChannel & localStorage event (instant same-browser cross-tab)
 * 3. Tab focus / visibilitychange fallback (catches updates if SSE paused)
 */
export function usePmpziRealtime(collection, onRefresh) {
  const refreshRef = useRef(onRefresh);
  useEffect(() => {
    refreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!collection || typeof window === "undefined") return undefined;

    const pb = getPocketBase();
    let unsubscribe = null;
    let debounceTimer = null;

    const trigger = () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        refreshRef.current?.();
      }, 150);
    };

    // 1. PocketBase Realtime SSE
    try {
      pb.collection(collection)
        .subscribe("*", () => {
          trigger();
        })
        .then((unsub) => {
          unsubscribe = unsub;
        })
        .catch(() => {});
    } catch {}

    // 2. BroadcastChannel (same browser, instant)
    let bc = null;
    try {
      if ("BroadcastChannel" in window) {
        bc = new BroadcastChannel(CHANNEL_NAME);
        bc.onmessage = (event) => {
          if (!event?.data?.collection || event.data.collection === collection) {
            trigger();
          }
        };
      }
    } catch {}

    // 3. localStorage event fallback (fires across tabs)
    const handleStorage = (e) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const payload = JSON.parse(e.newValue);
        if (!payload?.collection || payload.collection === collection) {
          trigger();
        }
      } catch {
        trigger();
      }
    };

    // 4. Visibility & focus refetch
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        trigger();
      }
    };
    const handleFocus = () => trigger();

    window.addEventListener("storage", handleStorage);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);

    return () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      window.removeEventListener("storage", handleStorage);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
      if (bc) {
        try { bc.close(); } catch {}
      }
      try {
        if (unsubscribe) unsubscribe();
        else pb.collection(collection).unsubscribe("*").catch(() => {});
      } catch {}
    };
  }, [collection]);
}
