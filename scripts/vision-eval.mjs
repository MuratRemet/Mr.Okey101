// Meet hoe goed de camera-herkenning werkt op de testfoto's in vision-data/.
// Gebruik:  node scripts/vision-eval.mjs [adres]
//   adres = bijv. https://oqtime.muratremet.com (standaard http://localhost:3000)
// Uitkomst per foto: hoeveel stenen goed, gemist en verzonnen, en een totaalscore.

import { readFile } from "node:fs/promises";

const base = process.argv[2] ?? "http://localhost:3000";
const labels = JSON.parse(await readFile(new URL("../vision-data/labels.json", import.meta.url), "utf8"));
const key = (t) => ("fake" in t ? "sahte-okey" : `${t.color}-${t.number}`);
let good = 0, missed = 0, extra = 0;

for (const [file, expected] of Object.entries(labels)) {
  if (file.startsWith("_")) continue;
  const bytes = await readFile(new URL(`../vision-data/photos/${file}`, import.meta.url)).catch(() => null);
  if (!bytes) { console.log(`${file}: foto ontbreekt in vision-data/photos/`); continue; }
  const form = new FormData();
  form.append("photo", new Blob([bytes], { type: "image/jpeg" }), file);
  const res = await fetch(`${base}/api/vision/tiles`, { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { console.log(`${file}: fout ${res.status} ${data.error ?? ""}`); continue; }
  const want = new Map();
  for (const t of expected) want.set(key(t), (want.get(key(t)) ?? 0) + 1);
  let g = 0, x = 0;
  const wrong = [];
  for (const t of data.tiles) {
    const k = key(t);
    if ((want.get(k) ?? 0) > 0) { want.set(k, want.get(k) - 1); g++; } else { x++; wrong.push(k); }
  }
  const m = [...want.entries()].flatMap(([k, n]) => Array(n).fill(k));
  good += g; missed += m.length; extra += x;
  console.log(`${file}: ${g}/${expected.length} goed` + (m.length ? ` · gemist: ${m.join(", ")}` : "") + (wrong.length ? ` · verzonnen/fout: ${wrong.join(", ")}` : ""));
}
const total = good + missed;
console.log(`\nTotaal: ${good}/${total} stenen goed (${total ? Math.round((good / total) * 100) : 0}%), ${extra} verzonnen.`);
