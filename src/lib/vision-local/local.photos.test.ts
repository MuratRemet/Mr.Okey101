// Meet de gratis herkenning op Murats testfoto's (vision-data/). Alleen met VISION_LOCAL=1,
// want de foto's staan niet in git en de cijferlezer is traag:  VISION_LOCAL=1 npx vitest run src/lib/vision-local
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { recognizeLocal, setDigitPx, type Ocr } from "./index";

const root = path.resolve(__dirname, "../../..");
const run = process.env.VISION_LOCAL === "1" && existsSync(path.join(root, "vision-data/photos"));

describe.skipIf(!run)("gratis herkenning op testfoto's", () => {
  it("scoort op de testset", async () => {
    const sharp = (await import("sharp")).default;
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng", 1, { langPath: process.env.TESS_LANG ?? path.join(root, "node_modules/@tesseract.js-data/eng/4.0.0_best_int"), cachePath: "/tmp/tess-" + (process.env.TESS_LANG ? "x" : "b"), cacheMethod: "none" });
    await worker.setParameters({ tessedit_char_whitelist: "0123456789", tessedit_pageseg_mode: "7" as never });
    const { execFileSync } = await import("node:child_process");
    const { writeFileSync } = await import("node:fs");
    const cli: Ocr = async (img) => {
      const png = await sharp(Buffer.from(img.data), { raw: { width: img.width, height: img.height, channels: 4 } }).png().toBuffer();
      writeFileSync("/tmp/ocr.png", png);
      const tsv = execFileSync("tesseract", ["/tmp/ocr.png", "-", "--psm", "7", "-c", "tessedit_char_whitelist=0123456789", "tsv"], { stdio: ["ignore", "pipe", "ignore"] }).toString();
      const rows = tsv.trim().split("\n").slice(1).map((l) => l.split("\t")).filter((c) => c[11]?.trim());
      return { text: rows.map((c) => c[11]).join(""), confidence: rows.length ? Math.min(...rows.map((c) => Number(c[10]))) : 0 };
    };
    const tjs: Ocr = async (img) => {
      const png = await sharp(Buffer.from(img.data), { raw: { width: img.width, height: img.height, channels: 4 } }).png().toBuffer();
      const r = await worker.recognize(png);
      return { text: r.data.text, confidence: r.data.confidence };
    };
    const ocr: Ocr = process.env.OCR_CLI ? cli : tjs;
    const labels = JSON.parse(readFileSync(path.join(root, "vision-data/labels.json"), "utf8")) as Record<string, { color: string; number: number }[]>;
    if (process.env.DIGIT_PX) setDigitPx(Number(process.env.DIGIT_PX));
    let good = 0, total = 0, found = 0;
    for (const [file, exp] of Object.entries(labels)) {
      if (file.startsWith("_")) continue;
      const { data, info } = await sharp(path.join(root, "vision-data/photos", file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const t0 = Date.now();
      const tiles = await recognizeLocal({ data, width: info.width, height: info.height }, ocr);
      const want = new Map<string, number>();
      for (const t of exp) want.set(`${t.color}-${t.number}`, (want.get(`${t.color}-${t.number}`) ?? 0) + 1);
      let g = 0;
      for (const t of tiles) {
        const k = `${t.color}-${t.number}`;
        if ((want.get(k) ?? 0) > 0) { want.set(k, want.get(k)! - 1); g++; }
      }
      good += g; total += exp.length; found += tiles.length;
      if (process.env.SHOW) console.log(tiles.map((t) => `${t.color.slice(0, 2)}${t.number}`).join(' '));
      console.log(`${file}: ${g}/${exp.length} goed, ${tiles.length} gevonden, ${Date.now() - t0} ms`);
    }
    console.log(`TOTAAL ${good}/${total} goed, ${found} gevonden`);
    await worker.terminate();
    expect(good / total).toBeGreaterThan(0.5); // cijferlezer zonder leren: alleen ter vergelijking
  }, 600_000);
});

describe.skipIf(!run)("geleerde herkenning (zelfde foto, controle van de keten)", () => {
  it("leert van een gelabelde foto en herkent die terug", async () => {
    const sharp = (await import("sharp")).default;
    const M = await import("./index");
    const labels = JSON.parse(readFileSync(path.join(root, "vision-data/labels.json"), "utf8")) as Record<string, { color: "red" | "yellow" | "blue" | "black"; number: number }[]>;
    const { data, info } = await sharp(path.join(root, "vision-data/photos/rek-wit-01.jpg")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const photo = { data, width: info.width, height: info.height };
    const prep = M.prepare(photo);
    const rowH = Math.max(...prep.groups.map((g) => g.digit)) * 1.2;
    const gs = [...prep.groups].sort((a, b) => Math.round(a.box[1] / rowH) - Math.round(b.box[1] / rowH) || a.box[0] - b.box[0]);
    expect(gs.length).toBe(21);
    const examples = gs.map((g, i) => ({ f: M.featureOf(prep, g, 0)!, n: labels["rek-wit-01.jpg"][i].number, c: labels["rek-wit-01.jpg"][i].color, rgb: M.inkColorOf(prep, g).rgb }));
    const found = M.recognizeLearned(photo, examples);
    const ok = found.filter((f, i) => !("fake" in f) && f.number === labels["rek-wit-01.jpg"][i]?.number).length;
    expect(ok).toBeGreaterThanOrEqual(19);
    // gedraaide foto (180°) moet ook lukken: de herkenning probeert alle draairichtingen
    const rot = await sharp(path.join(root, "vision-data/photos/rek-wit-01.jpg")).rotate(180).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const back = M.recognizeLearned({ data: rot.data, width: rot.info.width, height: rot.info.height }, examples);
    const want = new Map<number, number>();
    for (const l of labels["rek-wit-01.jpg"]) want.set(l.number, (want.get(l.number) ?? 0) + 1);
    let hit = 0;
    for (const f of back) if (!("fake" in f) && (want.get(f.number) ?? 0) > 0) { want.set(f.number, want.get(f.number)! - 1); hit++; }
    expect(hit).toBeGreaterThanOrEqual(15);
  }, 120_000);
});
