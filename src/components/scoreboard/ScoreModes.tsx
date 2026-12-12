"use client";

import { useEffect, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { Scoreboard } from "./Scoreboard";
import { FreeScoreboard } from "./FreeScoreboard";

const STORE = "oqtime_score_mode_v1";

/** Keuze tussen het 101-scorebord (regels rekenen mee) en het vrije scorebord (zelf punten invoeren). Onthoudt de keuze. */
export function ScoreModes({ t, f, lang }: { t: Dictionary["score"]; f: Dictionary["free"]; lang: string }) {
  const [mode, setMode] = useState<"101" | "free">("101");
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- eenmalig laden uit localStorage
      if (localStorage.getItem(STORE) === "free") setMode("free");
    } catch {}
  }, []);
  const choose = (m: "101" | "free") => {
    setMode(m);
    try {
      localStorage.setItem(STORE, m);
    } catch {}
  };
  return (
    <>
      <div className="mx-auto max-w-3xl px-4 pt-4 print:hidden">
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-black/5 p-1" role="tablist" aria-label={f.modeLabel}>
          {(["101", "free"] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => choose(m)} className={`min-h-11 rounded-xl text-sm font-bold ${mode === m ? "bg-white shadow-sm" : "text-muted"}`}>
              {m === "101" ? f.mode101 : f.modeFree}
            </button>
          ))}
        </div>
      </div>
      {mode === "101" ? (
        <Scoreboard t={t} lang={lang} />
      ) : (
        <div className="mx-auto max-w-3xl px-4 py-4">
          <FreeScoreboard t={f} />
        </div>
      )}
    </>
  );
}
