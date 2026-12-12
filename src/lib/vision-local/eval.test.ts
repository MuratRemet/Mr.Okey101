// Meet de geleerde herkenning op een export van de leer-tool (elke foto getest met de andere foto's):
//   DATA=pad/naar/oqtime-leerdata.json npx vitest run src/lib/vision-local/eval.test.ts   → uitslag in /tmp/eval.txt
import { it } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import * as M from "./index";
type L = { box: [number, number, number, number]; kind: string; color?: string; number?: number; feat?: string; rgb?: [number, number, number] };
it.skipIf(!process.env.DATA)("leave-one-photo-out", async () => {
  const sharp = (await import("sharp")).default;
  const d = JSON.parse(readFileSync(process.env.DATA!, "utf8")) as { samples: { id: string; image: string; labels: L[] }[] };
  const maxD = Number(process.env.MAXD ?? 70);
  if (process.env.HP) M.setHolePenalty(Number(process.env.HP));
  if (process.env.K) M.setTuning(Number(process.env.K), Number(process.env.RP ?? 1.3));
  const rows: string[] = [];
  let tiles = 0, detected = 0, numOk = 0, colOk = 0, bothOk = 0, answered = 0;
  const dists: { d: number; ok: boolean }[] = [];
  const confusion: Record<string, number> = {};
  for (const s of d.samples) {
    const ex: M.Example[] = [];
    for (const o of d.samples) if (o.id !== s.id) for (const l of o.labels) {
      if (l.kind === "tile" && l.feat) ex.push({ f: M.fromB64(l.feat), n: l.number!, c: l.color as never, rgb: l.rgb, src: o.id });
      if (l.kind === "fake" && l.feat) ex.push({ f: M.fromB64(l.feat), n: 0, c: "black", src: o.id });
    }
    const { data, info } = await sharp(Buffer.from(s.image, "base64")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const prep = M.prepare({ data, width: info.width, height: info.height });
    const canon = M.canonicalize(ex);
    const tl = s.labels.filter((l) => l.kind === "tile");
    const gs = tl.map((l) => M.groupForBox(prep, l.box));
    const all = M.classifyAll(prep, gs, canon);
    for (let k = 0; k < tl.length; k++) {
      const l = tl[k];
      tiles++;
      const g = gs[k];
      if (g.comps.length) detected++;
      const r = process.env.OLD ? M.classifyNumber(prep, g, ex) : all[k];
      const col = g.comps.length ? M.classifyColor(M.inkColorOf(prep, g).rgb, ex.filter((e) => e.n > 0)) : null;
      const nOk = r?.number === l.number, cOk = col === l.color;
      if (r) dists.push({ d: r.distance, ok: nOk });
      if (r && r.distance <= maxD) { answered++; if (nOk) numOk++; if (cOk) colOk++; if (nOk && cOk) bothOk++; }
      if (col && !cOk) confusion[`kleur ${l.color}->${col}`] = (confusion[`kleur ${l.color}->${col}`] ?? 0) + 1;
      if (!col) confusion["kleur: geen inkt (zelf aangewezen)"] = (confusion["kleur: geen inkt (zelf aangewezen)"] ?? 0) + 1;
      if (r && !nOk) confusion[`${l.number}->${r.number}`] = (confusion[`${l.number}->${r.number}`] ?? 0) + 1;
    }
  }
  rows.push(`stenen ${tiles}, gevonden door app ${detected}, beantwoord ${answered}, getal goed ${numOk}, kleur goed ${colOk}, beide goed ${bothOk}`);
  for (const t of [30, 40, 50, 60, 70, 90]) {
    const a = dists.filter((x) => x.d <= t);
    rows.push(`drempel ${t}: beantwoord ${a.length}, waarvan goed ${a.filter((x) => x.ok).length}`);
  }
  rows.push("verwisselingen: " + Object.entries(confusion).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${k}×${v}`).join(" "));
  writeFileSync("/tmp/eval.txt", rows.join("\n"));
}, 600_000);
