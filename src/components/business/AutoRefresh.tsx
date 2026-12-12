"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLive } from "@/lib/use-live";

/**
 * Houdt een pagina actueel. Met `channel` luistert de pagina live mee (direct bijwerken bij een wijziging)
 * en ververst ze daarnaast alleen nog af en toe als vangnet. Zonder live-verbinding: elke `seconds` seconden.
 */
export function AutoRefresh({ seconds = 15, channel }: { seconds?: number; channel?: string }) {
  const router = useRouter();
  const live = useLive(channel ?? null, () => router.refresh());
  useEffect(() => {
    const every = live ? Math.max(60, seconds) : seconds;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, every * 1000);
    return () => clearInterval(id);
  }, [router, seconds, live]);
  return null;
}
