"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Luistert naar realtime-seintjes voor een kanaal en roept `onChange` aan bij elke wijziging.
 * Geeft terug of de live-verbinding werkt; zo niet, dan blijft de pagina gewoon zelf verversen.
 */
export function useLive(channel: string | null, onChange: () => void): boolean {
  const [live, setLive] = useState(false);
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  }, [onChange]);
  useEffect(() => {
    if (!channel || typeof EventSource === "undefined") return;
    const es = new EventSource(`/api/live?ch=${encodeURIComponent(channel)}`);
    es.addEventListener("ready", () => setLive(true));
    es.addEventListener("change", () => cb.current());
    es.onerror = () => setLive(false);
    return () => {
      es.close();
      setLive(false);
    };
  }, [channel]);
  return live;
}
