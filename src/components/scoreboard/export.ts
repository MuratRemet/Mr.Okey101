"use client";

import type { Dictionary } from "@/i18n/dictionaries";
import { sheetOf, type FreeGameRecord } from "@/lib/free-stats";
import { XLSX_TYPE, saveOrShare, toPng, toXlsx } from "@/lib/score-export";

type G = Pick<FreeGameRecord, "mode" | "players" | "teams" | "rounds" | "lowestWins"> & { finishedAt?: string; startedAt?: string };

/** Spel exporteren als afbeelding (delen via WhatsApp e.d.) of als Excel-bestand. */
export async function exportGame(g: G, t: Dictionary["free"], kind: "png" | "xlsx", share: boolean) {
  const when = new Date(g.finishedAt ?? g.startedAt ?? Date.now());
  const title = `${t.exportTitle} · ${when.toLocaleDateString(document.documentElement.lang || undefined, { dateStyle: "medium" })}`;
  const { sheet, highlight } = sheetOf(g, { title, round: t.round, total: t.total, winner: t.winner, draw: t.draw });
  const name = `oqtime-scorebord-${when.toISOString().slice(0, 10)}`;
  if (kind === "xlsx") {
    const bytes = toXlsx(sheet);
    await saveOrShare(new Blob([bytes.buffer as ArrayBuffer], { type: XLSX_TYPE }), `${name}.xlsx`, share);
  } else {
    const png = await toPng(sheet, { highlight, footnote: g.lowestWins ? t.lowestWinsNote : t.highestWinsNote });
    await saveOrShare(png, `${name}.png`, share);
  }
}
