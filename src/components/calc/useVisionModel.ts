"use client";

import { useEffect, useMemo, useState } from "react";
import { canonicalize, fromB64, modelReady, type Example } from "@/lib/vision-local";
import type { TileColor } from "@/server/game-engine/tiles";

/** Haalt het geleerde model (en of de AI-dienst aan staat) één keer op. */
export function useVisionModel(allowed: boolean | undefined) {
  const [examples, setExamples] = useState<Example[]>([]);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (allowed === false) return;
    let alive = true;
    (async () => {
      const [ai, model] = await Promise.all([
        fetch("/api/vision/tiles", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/vision/model").then((r) => r.json()).catch(() => ({ examples: [] })),
      ]);
      if (!alive) return;
      setExamples(
        (model.examples ?? []).map((e: { f: string; n: number; c: TileColor; rgb?: [number, number, number]; s?: number }) => ({
          f: fromB64(e.f),
          n: e.n,
          c: e.c,
          rgb: e.rgb,
          src: String(e.s ?? ""),
        })),
      );
      setAiEnabled(!!ai.enabled);
      setLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, [allowed]);
  const canonical = useMemo(() => canonicalize(examples), [examples]);
  const ready = allowed !== false && modelReady(examples);
  return { examples, canonical, ready, aiEnabled: allowed !== false && aiEnabled, loaded };
}
