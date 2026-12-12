"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Ververst de pagina elke paar seconden (zolang zichtbaar), zodat het tafeloverzicht live blijft. */
export function AutoRefresh({ seconds = 15 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
