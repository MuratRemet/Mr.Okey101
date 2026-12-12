"use client";

import { useEffect } from "react";

export function RegisterServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Registreren mislukt (bijv. geen HTTPS): de site werkt gewoon door.
      });
    }
  }, []);
  return null;
}
