// Gratis steenherkenning op het toestel zelf (geen AI-dienst, foto verlaat de telefoon niet).
// Werkwijze (getest op Murats foto's, zie vision-data/ en docs/DECISIONS.md D-017):
//  1. tegelkleur zoeken (wit of geel);
//  2. "inkt" = plekken die in minstens één kleurkanaal donkerder zijn dan de tegel eromheen (black-hat);
//  3. inktvlekjes groeperen tot getallen (13 = "1" + "3"), alleen als ze op een tegel liggen;
//  4. kleur bepalen uit de donkerste inktpixels;
//  5. het getal laten lezen door een cijferlezer (Tesseract), in 4 draairichtingen.
// Puur rekenwerk op een RGBA-array, zodat het in de browser én in tests (Node) werkt.

import type { TileColor } from "@/server/game-engine/tiles";

export interface RgbaImage {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
}
export interface OcrResult {
  text: string;
  confidence: number;
}
/** Leest één zwart-op-wit uitsnede (RGBA). */
export type Ocr = (img: RgbaImage) => Promise<OcrResult>;

export interface LocalTile {
  color: TileColor;
  number: number;
  box: [number, number, number, number];
  confidence: number;
}

export const WORK_SIZE = 1400; // langste zijde waarop gerekend wordt

// ── Kleine beeldbewerkingen ───────────────────────────────────────────

/** Schuivend minimum of maximum over een venster (monotone wachtrij), langs één lijn. */
function slide(src: Uint8Array, dst: Uint8Array, start: number, step: number, n: number, r: number, max: boolean) {
  const q = new Int32Array(n);
  let qh = 0;
  let qt = 0;
  const better = (a: number, b: number) => (max ? a >= b : a <= b);
  let next = 0;
  for (let i = 0; i < n; i++) {
    const hi = Math.min(n - 1, i + r);
    while (next <= hi) {
      const v = src[start + next * step];
      while (qt > qh && better(v, src[start + q[qt - 1] * step])) qt--;
      q[qt++] = next;
      next++;
    }
    while (q[qh] < i - r) qh++;
    dst[start + i * step] = src[start + q[qh] * step];
  }
}

/** Grijswaarde-dilatie (max) of erosie (min) met een vierkant venster van (2r+1). */
function morph(src: Uint8Array, w: number, h: number, r: number, max: boolean): Uint8Array {
  const tmp = new Uint8Array(src.length);
  const out = new Uint8Array(src.length);
  for (let y = 0; y < h; y++) slide(src, tmp, y * w, 1, w, r, max);
  for (let x = 0; x < w; x++) slide(tmp, out, x, w, h, r, max);
  return out;
}

function otsu(values: Uint8Array): number {
  const hist = new Float64Array(256);
  for (let i = 0; i < values.length; i++) hist[values[i]]++;
  const total = values.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let thr = 0;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      thr = t;
    }
  }
  return thr;
}

/** RGB → HSV zoals OpenCV: H 0–180, S en V 0–255. */
function hsvOf(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const v = max;
  const s = max === 0 ? 0 : ((max - min) * 255) / max;
  let h = 0;
  const d = max - min;
  if (d) {
    if (max === r) h = (60 * (g - b)) / d;
    else if (max === g) h = 120 + (60 * (b - r)) / d;
    else h = 240 + (60 * (r - g)) / d;
    if (h < 0) h += 360;
  }
  return [h / 2, s, v];
}

interface Comp {
  label: number;
  x: number;
  y: number;
  w: number;
  h: number;
  area: number;
}

/** Losse stukjes (8-buren) met hun omsluitend vak. */
function components(bin: Uint8Array, w: number, h: number): { comps: Comp[]; labels: Int32Array } {
  const labels = new Int32Array(w * h);
  const comps: Comp[] = [];
  const stack = new Int32Array(w * h);
  let next = 0;
  for (let i = 0; i < bin.length; i++) {
    if (!bin[i] || labels[i]) continue;
    next++;
    let sp = 0;
    stack[sp++] = i;
    labels[i] = next;
    let x0 = w, y0 = h, x1 = 0, y1 = 0, area = 0;
    while (sp) {
      const p = stack[--sp];
      const px = p % w;
      const py = (p - px) / w;
      area++;
      if (px < x0) x0 = px;
      if (px > x1) x1 = px;
      if (py < y0) y0 = py;
      if (py > y1) y1 = py;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = py + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = px + dx;
          if (nx < 0 || nx >= w) continue;
          const q = ny * w + nx;
          if (bin[q] && !labels[q]) {
            labels[q] = next;
            stack[sp++] = q;
          }
        }
      }
    }
    comps.push({ label: next, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, area });
  }
  return { comps, labels };
}

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

/**
 * Verkleint met oppervlakte-middeling (zoals OpenCV INTER_AREA). Elke browser verkleint anders;
 * door het hier zelf te doen is de uitkomst op elk toestel gelijk (getest: scherpere verkleining = slechter).
 */
export function downscale(img: RgbaImage, longSide = WORK_SIZE): RgbaImage {
  const { width: W, height: H, data } = img;
  const s = longSide / Math.max(W, H);
  if (s >= 1) return img;
  const w = Math.round(W * s), h = Math.round(H * s);
  const axis = (from: number, to: number) => {
    // per doelpixel: lijst [bronindex, gewicht]
    const f = from / to;
    const out: [number, number][][] = [];
    for (let i = 0; i < to; i++) {
      const a = i * f, b = (i + 1) * f;
      const list: [number, number][] = [];
      for (let k = Math.floor(a); k < Math.min(from, Math.ceil(b)); k++) {
        const wgt = Math.min(b, k + 1) - Math.max(a, k);
        if (wgt > 0) list.push([k, wgt / f]);
      }
      out.push(list);
    }
    return out;
  };
  const ax = axis(W, w), ay = axis(H, h);
  const tmp = new Float32Array(w * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0;
      for (const [k, wt] of ax[x]) {
        const i = (y * W + k) * 4;
        r += data[i] * wt;
        g += data[i + 1] * wt;
        b += data[i + 2] * wt;
      }
      const o = (y * w + x) * 3;
      tmp[o] = r;
      tmp[o + 1] = g;
      tmp[o + 2] = b;
    }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0;
      for (const [k, wt] of ay[y]) {
        const i = (k * w + x) * 3;
        r += tmp[i] * wt;
        g += tmp[i + 1] * wt;
        b += tmp[i + 2] * wt;
      }
      const o = (y * w + x) * 4;
      out[o] = Math.round(r);
      out[o + 1] = Math.round(g);
      out[o + 2] = Math.round(b);
      out[o + 3] = 255;
    }
  return { data: out, width: w, height: h };
}

// ── Herkenning ────────────────────────────────────────────────────────

export interface Group {
  comps: Comp[];
  box: [number, number, number, number];
  digit: number; // hoogte van één cijfer
}

/** Stap 1–3: getallen op tegels vinden. Geeft ook de tussenresultaten terug voor stap 4–5. */
export function findNumbers(img: RgbaImage) {
  const { width: w, height: h, data } = img;
  const n = w * h;
  const ch = [new Uint8Array(n), new Uint8Array(n), new Uint8Array(n)];
  const H = new Float32Array(n);
  const S = new Float32Array(n);
  const V = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    ch[0][i] = r;
    ch[1][i] = g;
    ch[2][i] = b;
    const [hh, ss, vv] = hsvOf(r, g, b);
    H[i] = hh;
    S[i] = ss;
    V[i] = vv;
  }
  // 1. tegelkleur: geel, of wit (onverzadigd en bij de helderste grijstinten van de foto)
  const greyV: number[] = [];
  for (let i = 0; i < n; i += 7) if (S[i] < 60) greyV.push(V[i]);
  greyV.sort((a, b) => a - b);
  const vt = greyV.length ? greyV[Math.floor(greyV.length * 0.9)] : 200;
  const tile = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const yellow = H[i] >= 17 && H[i] <= 38 && S[i] > 95 && V[i] > 120;
    const white = S[i] < 55 && V[i] >= 0.82 * vt;
    tile[i] = yellow || white ? 255 : 0;
  }
  // 2. inkt: black-hat (sluiting − beeld) per kanaal, het sterkste kanaal telt
  const bh = new Uint8Array(n);
  for (const c of ch) {
    const closed = morph(morph(c, w, h, 10, true), w, h, 10, false);
    for (let i = 0; i < n; i++) {
      const d = closed[i] - c[i];
      if (d > bh[i]) bh[i] = d;
    }
  }
  const thr = Math.min(Math.max(otsu(bh), 28), 45);
  const near = morph(tile, w, h, 7, true);
  let ink: Uint8Array = new Uint8Array(n);
  for (let i = 0; i < n; i++) ink[i] = bh[i] > thr && near[i] ? 255 : 0;
  ink = morph(morph(ink, w, h, 1, false), w, h, 1, true); // ruis weg (opening 3×3)

  // 3. stukjes filteren en groeperen
  const { comps: all, labels } = components(ink, w, h);
  const comps = all.filter((c) => {
    if (c.area < n * 0.00015 || c.area > n * 0.02) return false;
    if (Math.max(c.w, c.h) / Math.max(1, Math.min(c.w, c.h)) > 8) return false;
    if (c.area / (c.w * c.h) < 0.12) return false;
    // de rand rond het cijfer moet tegel zijn
    const p = Math.floor(Math.max(c.w, c.h) / 3);
    let sum = 0, cnt = 0;
    for (let y = Math.max(0, c.y - p); y < Math.min(h, c.y + c.h + p); y++)
      for (let x = Math.max(0, c.x - p); x < Math.min(w, c.x + c.w + p); x++) {
        sum += tile[y * w + x];
        cnt++;
      }
    return cnt > 0 && sum / 255 / cnt > 0.45;
  });
  const parent = comps.map((_, i) => i);
  const find = (a: number): number => (parent[a] === a ? a : (parent[a] = find(parent[a])));
  for (let a = 0; a < comps.length; a++)
    for (let b = a + 1; b < comps.length; b++) {
      const A = comps[a], B = comps[b];
      const size = Math.max(A.w, A.h, B.w, B.h);
      const dx = Math.max(0, Math.max(A.x, B.x) - Math.min(A.x + A.w, B.x + B.w));
      const dy = Math.max(0, Math.max(A.y, B.y) - Math.min(A.y + A.h, B.y + B.h));
      if (dx < 0.25 * size && dy < 0.25 * size && Math.abs(Math.max(A.w, A.h) - Math.max(B.w, B.h)) < 0.45 * size) parent[find(a)] = find(b);
    }
  const byRoot = new Map<number, Comp[]>();
  comps.forEach((c, i) => byRoot.set(find(i), [...(byRoot.get(find(i)) ?? []), c]));
  let groups: Group[] = [...byRoot.values()].map((g) => {
    const x0 = Math.min(...g.map((c) => c.x)), y0 = Math.min(...g.map((c) => c.y));
    const x1 = Math.max(...g.map((c) => c.x + c.w)), y1 = Math.max(...g.map((c) => c.y + c.h));
    return { comps: g, box: [x0, y0, x1, y1] as [number, number, number, number], digit: Math.max(...g.map((c) => Math.max(c.w, c.h))) };
  });
  // alle cijfers op één foto zijn ongeveer even groot
  const med = median(groups.map((g) => g.digit).filter((d) => d > 5));
  groups = groups.filter((g) => g.digit >= 0.65 * med && g.digit <= 1.5 * med && Math.max(g.box[2] - g.box[0], g.box[3] - g.box[1]) <= 2.6 * g.digit);
  return { groups, labels, ch, bh, w, h };
}

/** Stap 4: kleur uit de donkerste helft van de inktpixels (minder menging met de tegelrand). */
function colorOf(group: Group, labels: Int32Array, ch: Uint8Array[], w: number): TileColor {
  return colorFromRgb(inkRgb(group, labels, ch, w));
}

export function colorFromRgb([r, g, b]: [number, number, number]): TileColor {
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  if (chroma < 30) return "black";
  if (b > r + 8 || g > r + 8) return "blue";
  if (g > 0.45 * r) return "yellow";
  return "red";
}

function inkRgb(group: Group, labels: Int32Array, ch: Uint8Array[], w: number): [number, number, number] {
  const ids = new Set(group.comps.map((c) => c.label));
  const [x0, y0, x1, y1] = group.box;
  const px: [number, number, number][] = [];
  for (let y = y0 + 1; y < y1 - 1; y++)
    for (let x = x0 + 1; x < x1 - 1; x++) {
      const i = y * w + x;
      // kern: pixel én zijn 4 buren horen bij het getal
      if (ids.has(labels[i]) && ids.has(labels[i - 1]) && ids.has(labels[i + 1]) && ids.has(labels[i - w]) && ids.has(labels[i + w])) px.push([ch[0][i], ch[1][i], ch[2][i]]);
    }
  if (px.length < 15)
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (ids.has(labels[y * w + x])) px.push([ch[0][y * w + x], ch[1][y * w + x], ch[2][y * w + x]]);
  const lum = px.map((p) => p[0] + p[1] + p[2]);
  const mid = median(lum);
  const dark = px.filter((_, i) => lum[i] <= mid);
  const [r, g, b] = [0, 1, 2].map((k) => dark.reduce((s, p) => s + p[k], 0) / Math.max(1, dark.length));
  return [Math.round(r), Math.round(g), Math.round(b)];
}

/** Cijferhoogte voor de cijferlezer: rond 40 px leest Tesseract het best (veel groter gaat juist mis). */
export let DIGIT_PX = 40;
export const setDigitPx = (n: number) => (DIGIT_PX = n);

/** Uitsnede van het getal: zwart op wit, geschaald tot DIGIT_PX cijferhoogte, in de gevraagde draaiing. */
function digitImage(group: Group, bh: Uint8Array, gl: Int32Array, w: number, h: number, rot: 0 | 90 | 180 | 270): RgbaImage | null {
  const [bx0, by0, bx1, by1] = group.box;
  const p = Math.floor(0.3 * group.digit);
  const x0 = Math.max(0, bx0 - p), y0 = Math.max(0, by0 - p), x1 = Math.min(w, bx1 + p), y1 = Math.min(h, by1 + p);
  const cw = x1 - x0, chh = y1 - y0;
  if (cw < 3 || chh < 3) return null;
  const crop = new Uint8Array(cw * chh);
  for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) crop[y * cw + x] = bh[(y0 + y) * w + x0 + x];
  const t = otsu(crop);
  const bin = new Uint8Array(cw * chh);
  for (let i = 0; i < bin.length; i++) bin[i] = crop[i] > t ? 255 : 0;
  // alleen stukjes die grotendeels samenvallen met de gevonden cijfer-inkt (geen tegelranden of buren)
  const ids = new Set(group.comps.map((c) => c.label));
  const { comps, labels } = components(bin, cw, chh);
  const overlap = new Map<number, number>();
  for (let y = 0; y < chh; y++)
    for (let x = 0; x < cw; x++) {
      const l = labels[y * cw + x];
      if (l && ids.has(gl[(y0 + y) * w + x0 + x])) overlap.set(l, (overlap.get(l) ?? 0) + 1);
    }
  const keep = new Set(comps.filter((c) => c.area > 8 && (overlap.get(c.label) ?? 0) >= 0.3 * c.area).map((c) => c.label));
  if (!keep.size) return null;
  const scale = DIGIT_PX / Math.max(1, group.digit);
  const border = 16;
  const sw = Math.round(cw * scale), sh = Math.round(chh * scale);
  const W = (rot === 90 || rot === 270 ? sh : sw) + 2 * border;
  const Hh = (rot === 90 || rot === 270 ? sw : sh) + 2 * border;
  const out = new Uint8ClampedArray(W * Hh * 4).fill(255);
  // vloeiend opschalen (bilineair) en daarna weer zwart/wit: gladde randen lezen veel beter dan blokjes
  const on = (x: number, y: number) => (x >= 0 && y >= 0 && x < cw && y < chh && keep.has(labels[y * cw + x]) ? 1 : 0);
  for (let y = 0; y < sh; y++)
    for (let x = 0; x < sw; x++) {
      const fx = (x + 0.5) / scale - 0.5, fy = (y + 0.5) / scale - 0.5;
      const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const v = on(ix, iy) * (1 - tx) * (1 - ty) + on(ix + 1, iy) * tx * (1 - ty) + on(ix, iy + 1) * (1 - tx) * ty + on(ix + 1, iy + 1) * tx * ty;
      if (v < 0.5) continue;
      let ox = x, oy = y;
      if (rot === 90) [ox, oy] = [sh - 1 - y, x];
      else if (rot === 180) [ox, oy] = [sw - 1 - x, sh - 1 - y];
      else if (rot === 270) [ox, oy] = [y, sw - 1 - x];
      const o = ((oy + border) * W + ox + border) * 4;
      out[o] = out[o + 1] = out[o + 2] = 0;
    }
  return { data: out, width: W, height: Hh };
}

/** Stap 5: getal lezen; rechtop eerst, daarna omgekeerd en gekanteld. Stopt bij een zeker antwoord. */
async function readNumber(group: Group, bh: Uint8Array, gl: Int32Array, w: number, h: number, ocr: Ocr): Promise<{ number: number; confidence: number } | null> {
  let best: { number: number; confidence: number } | null = null;
  for (const rot of [0, 180, 90, 270] as const) {
    const img = digitImage(group, bh, gl, w, h, rot);
    if (!img) return null;
    const r = await ocr(img);
    const txt = r.text.replace(/\s+/g, "");
    if (!/^\d{1,2}$/.test(txt)) continue;
    const num = Number(txt);
    if (num < 1 || num > 13) continue;
    const conf = r.confidence + (rot === 0 ? 5 : 0);
    if (!best || conf > best.confidence) best = { number: num, confidence: conf };
    if (conf >= 85) break;
  }
  return best;
}

/** Volledige herkenning. Stenen die niet leesbaar zijn, worden weggelaten (liever missen dan verzinnen). */
export async function recognizeLocal(photo: RgbaImage, ocr: Ocr, onProgress?: (done: number, total: number) => void): Promise<LocalTile[]> {
  const { groups, labels, ch, bh, w, h } = findNumbers(downscale(photo));
  // leesvolgorde: rij voor rij, van links naar rechts
  const rowH = median(groups.map((g) => g.digit)) || 1;
  groups.sort((a, b) => Math.round(a.box[1] / (rowH * 1.5)) - Math.round(b.box[1] / (rowH * 1.5)) || a.box[0] - b.box[0]);
  const out: LocalTile[] = [];
  let done = 0;
  for (const g of groups.slice(0, 40)) {
    const r = await readNumber(g, bh, labels, w, h, ocr);
    onProgress?.(++done, Math.min(groups.length, 40));
    if (!r) continue;
    out.push({ color: colorOf(g, labels, ch, w), number: r.number, box: g.box, confidence: r.confidence });
  }
  return out;
}

// ── Leren van gelabelde stenen (leer-tool in het beheer) ──────────────

export const FEAT = 24; // kenmerk = 24×24 grijswaarden van het cijfer

export interface Prepared {
  work: RgbaImage;
  groups: Group[];
  labels: Int32Array;
  ch: Uint8Array[];
  bh: Uint8Array;
  tile: Uint8Array | null;
  w: number;
  h: number;
}

/** Verkleint de foto en zoekt de getallen (zonder te lezen). */
export function prepare(photo: RgbaImage, longSide = WORK_SIZE): Prepared {
  const work = downscale(photo, longSide);
  const r = findNumbers(work);
  return { work, ...r, tile: null };
}

/** Een los vak (bijv. een steen die de gebruiker zelf aanwees) als groep behandelen. */
export function groupForBox(prep: Prepared, box: [number, number, number, number]): Group {
  const inside = prep.groups.find((g) => {
    const cx = (g.box[0] + g.box[2]) / 2, cy = (g.box[1] + g.box[3]) / 2;
    return cx >= box[0] && cx <= box[2] && cy >= box[1] && cy <= box[3];
  });
  if (inside) return inside;
  return { comps: [], box, digit: Math.max(box[2] - box[0], box[3] - box[1]) };
}

/** Kenmerk van het getal in een bepaalde draaiing: 24×24 bedekking (0–255). */
export function featureOf(prep: Prepared, group: Group, rot: 0 | 90 | 180 | 270 = 0): Uint8Array | null {
  const img = group.comps.length ? digitImage(group, prep.bh, prep.labels, prep.w, prep.h, rot) : manualDigitImage(prep, group, rot);
  if (!img) return null;
  // omsluitend vak van de zwarte pixels
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++)
      if (img.data[(y * img.width + x) * 4] < 128) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  const bw = x1 - x0 + 1, bhh = y1 - y0 + 1, side = Math.max(bw, bhh);
  const ox = x0 - (side - bw) / 2, oy = y0 - (side - bhh) / 2;
  const out = new Uint8Array(FEAT * FEAT);
  for (let fy = 0; fy < FEAT; fy++)
    for (let fx = 0; fx < FEAT; fx++) {
      let sum = 0, cnt = 0;
      const sx0 = ox + (fx * side) / FEAT, sx1 = ox + ((fx + 1) * side) / FEAT;
      const sy0 = oy + (fy * side) / FEAT, sy1 = oy + ((fy + 1) * side) / FEAT;
      for (let y = Math.floor(sy0); y < Math.ceil(sy1); y++)
        for (let x = Math.floor(sx0); x < Math.ceil(sx1); x++) {
          cnt++;
          if (x >= 0 && y >= 0 && x < img.width && y < img.height && img.data[(y * img.width + x) * 4] < 128) sum++;
        }
      out[fy * FEAT + fx] = cnt ? Math.round((255 * sum) / cnt) : 0;
    }
  return out;
}

/** Voor een zelf aangewezen vak: alle inkt binnen het vak. */
function manualDigitImage(prep: Prepared, group: Group, rot: 0 | 90 | 180 | 270): RgbaImage | null {
  const [x0, y0, x1, y1] = group.box.map((v) => Math.round(v)) as [number, number, number, number];
  const ids = new Set<number>();
  for (let y = Math.max(0, y0); y < Math.min(prep.h, y1); y++)
    for (let x = Math.max(0, x0); x < Math.min(prep.w, x1); x++) {
      const l = prep.labels[y * prep.w + x];
      if (l) ids.add(l);
    }
  if (!ids.size) {
    // geen inkt gevonden: maak een tijdelijke groep van de black-hat binnen het vak
    return null;
  }
  const comps = [...ids].map((label) => ({ label, x: x0, y: y0, w: x1 - x0, h: y1 - y0, area: 1 }));
  return digitImage({ comps, box: group.box, digit: group.digit }, prep.bh, prep.labels, prep.w, prep.h, rot);
}

export function inkColorOf(prep: Prepared, group: Group): { rgb: [number, number, number]; color: TileColor } {
  if (!group.comps.length) return { rgb: [0, 0, 0], color: "black" };
  const rgb = inkRgb(group, prep.labels, prep.ch, prep.w);
  return { rgb, color: colorFromRgb(rgb) };
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function toB64(a: Uint8Array): string {
  let s = "";
  for (let i = 0; i < a.length; i += 3) {
    const n = (a[i] << 16) | ((a[i + 1] ?? 0) << 8) | (a[i + 2] ?? 0);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < a.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < a.length ? B64[n & 63] : "=");
  }
  return s;
}
export function fromB64(s: string): Uint8Array {
  const clean = s.replace(/=+$/, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n = (B64.indexOf(clean[i]) << 18) | (B64.indexOf(clean[i + 1]) << 12) | ((B64.indexOf(clean[i + 2] ?? "A") & 63) << 6) | (B64.indexOf(clean[i + 3] ?? "A") & 63);
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

/** Geleerde voorbeelden: kenmerk + getal (+ inktkleur). n = 0 betekent sahte okey. */
export interface Example {
  f: Uint8Array;
  n: number;
  c: TileColor;
  rgb?: [number, number, number];
  /** Van welke foto (alle stenen op één foto liggen meestal dezelfde kant op). */
  src?: string;
}

const rawDist = (a: Uint8Array, b: Uint8Array) => {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
  return d / a.length;
};

/** Aantal gaten in het cijfer (8 = 2, 6/9/0/4 = 1, 1/2/3/5/7 = 0). Werkt op het 24×24-kenmerk. */
const holeCache = new WeakMap<Uint8Array, number>();
export function holes(f: Uint8Array): number {
  const cached = holeCache.get(f);
  if (cached !== undefined) return cached;
  const n = FEAT + 2; // rand van 1 eromheen, zodat de buitenkant één geheel is
  const bg = new Uint8Array(n * n);
  for (let y = 0; y < FEAT; y++) for (let x = 0; x < FEAT; x++) bg[(y + 1) * n + x + 1] = f[y * FEAT + x] >= 110 ? 0 : 1;
  for (let i = 0; i < n; i++) bg[i] = bg[(n - 1) * n + i] = bg[i * n] = bg[i * n + n - 1] = 1;
  const seen = new Uint8Array(n * n);
  let regions = 0;
  const stack: number[] = [];
  for (let i = 0; i < n * n; i++) {
    if (!bg[i] || seen[i]) continue;
    regions++;
    let size = 0;
    stack.push(i);
    seen[i] = 1;
    while (stack.length) {
      const p = stack.pop()!;
      size++;
      const x = p % n, y = (p - x) / n;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const q = ny * n + nx;
        if (bg[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
      }
    }
    if (size < 2) regions--; // piepklein gaatje telt niet
  }
  const h = Math.max(0, regions - 1); // min de buitenkant
  holeCache.set(f, h);
  return h;
}

/** Afstand tussen twee kenmerken: vormverschil plus straf als het aantal gaten niet klopt. */
const dist = (a: Uint8Array, b: Uint8Array) => rawDist(a, b) + HOLE_PENALTY * Math.abs(holes(a) - holes(b));
export let HOLE_PENALTY = 10; // gemeten op Murats 19 leerfoto's (D-017)
export const setHolePenalty = (v: number) => (HOLE_PENALTY = v);

/** Getal raden met de dichtstbijzijnde voorbeelden (k = 3), in alle 4 draairichtingen. */
export function classifyNumber(prep: Prepared, group: Group, examples: Example[]): { number: number; distance: number } | null {
  if (!examples.length) return null;
  let best: { number: number; distance: number } | null = null;
  for (const rot of [0, 180, 90, 270] as const) {
    const f = featureOf(prep, group, rot);
    if (!f) continue;
    const near = examples.map((e) => ({ n: e.n, d: dist(f, e.f) })).sort((a, b) => a.d - b.d).slice(0, 3);
    const votes = new Map<number, number>();
    for (const x of near) votes.set(x.n, (votes.get(x.n) ?? 0) + 1 / (1 + x.d));
    const [num] = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
    const d = near.find((x) => x.n === num)!.d * (rot === 0 ? 0.95 : 1); // rechtop iets voorrang
    if (!best || d < best.distance) best = { number: num, distance: d };
  }
  return best;
}

/** Kleur raden: geleerde voorbeelden (dichtstbijzijnde inktkleur), anders de vaste regels. */
export function classifyColor(rgb: [number, number, number], examples: Example[]): TileColor {
  const withRgb = examples.filter((e) => e.rgb);
  if (withRgb.length < 20) return colorFromRgb(rgb);
  const near = withRgb
    .map((e) => ({ c: e.c, d: Math.hypot(e.rgb![0] - rgb[0], e.rgb![1] - rgb[1], e.rgb![2] - rgb[2]) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 5);
  const votes = new Map<TileColor, number>();
  for (const x of near) votes.set(x.c, (votes.get(x.c) ?? 0) + 1);
  return [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

/** Is er genoeg geleerd om zonder AI te herkennen? Elk getal 1–13 minstens een paar keer. */
export function modelReady(examples: Example[], perNumber = 3): boolean {
  for (let n = 1; n <= 13; n++) if (examples.filter((e) => e.n === n).length < perNumber) return false;
  return true;
}

export type LearnedTile = { color: TileColor; number: number; box: [number, number, number, number] } | { fake: true; box: [number, number, number, number] };

/** Gratis herkenning met de geleerde voorbeelden (geen cijferlezer, geen AI, foto blijft op het toestel). */
export function recognizeLearned(photo: RgbaImage, examples: Example[], maxDistance = 70, longSide = WORK_SIZE, canonical?: Example[]): LearnedTile[] {
  const prep = prepare(photo, longSide);
  const rowH = Math.max(1, median(prep.groups.map((g) => g.digit))) * 1.5;
  const groups = [...prep.groups].sort((a, b) => Math.round(a.box[1] / rowH) - Math.round(b.box[1] / rowH) || a.box[0] - b.box[0]);
  const out: LearnedTile[] = [];
  const canon = canonical ?? canonicalize(examples);
  const use = groups.slice(0, 40);
  const results = classifyAll(prep, use, canon);
  for (let k = 0; k < use.length; k++) {
    const g = use[k];
    const r = results[k];
    if (!r || r.distance > maxDistance) continue; // te onzeker: liever weglaten
    if (r.number === 0) {
      out.push({ fake: true, box: g.box });
      continue;
    }
    const { rgb } = inkColorOf(prep, g);
    out.push({ color: classifyColor(rgb, examples.filter((e) => e.n > 0)), number: r.number, box: g.box });
  }
  return out;
}

// ── Draairichting: voorbeelden rechtzetten en per foto één richting kiezen ──

export type Rot = 0 | 90 | 180 | 270;
const ROTS: Rot[] = [0, 90, 180, 270];

/** Draait een kenmerk (vierkant FEAT×FEAT) met de klok mee. */
export function rotateFeat(f: Uint8Array, rot: Rot): Uint8Array {
  if (rot === 0) return f;
  const n = FEAT, out = new Uint8Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const v = f[y * n + x];
      if (rot === 90) out[x * n + (n - 1 - y)] = v;
      else if (rot === 180) out[(n - 1 - y) * n + (n - 1 - x)] = v;
      else out[(n - 1 - x) * n + y] = v;
    }
  return out;
}

/**
 * Zet alle voorbeelden van hetzelfde getal in dezelfde stand (de stand die de meeste voorbeelden al hebben).
 * Zo kan per foto de draairichting worden bepaald, en worden 6 en 9 niet meer verwisseld.
 */
export function canonicalize(examples: Example[]): Example[] {
  // Per foto één draairichting kiezen, zodat alle foto's zo goed mogelijk met elkaar overeenkomen.
  const photos = new Map<string, number[]>();
  examples.forEach((e, i) => {
    const k = e.src ?? `#${i}`;
    photos.set(k, [...(photos.get(k) ?? []), i]);
  });
  const rot = new Map<string, Rot>([...photos.keys()].map((k) => [k, 0 as Rot]));
  const keys = [...photos.keys()].sort((a, b) => photos.get(b)!.length - photos.get(a)!.length); // grootste foto eerst = anker
  for (let iter = 0; iter < 3; iter++) {
    for (const k of keys.slice(iter === 0 ? 1 : 0)) {
      // gemiddeld beeld per getal uit de andere foto's
      const sum = new Map<number, Float32Array>(), cnt = new Map<number, number>();
      for (const [ok, idx] of photos) {
        if (ok === k) continue;
        for (const i of idx) {
          const f = rotateFeat(examples[i].f, rot.get(ok)!);
          const acc = sum.get(examples[i].n) ?? new Float32Array(FEAT * FEAT);
          for (let t = 0; t < f.length; t++) acc[t] += f[t];
          sum.set(examples[i].n, acc);
          cnt.set(examples[i].n, (cnt.get(examples[i].n) ?? 0) + 1);
        }
      }
      let best: Rot = rot.get(k)!, bd = Infinity;
      for (const r of ROTS) {
        let d = 0, m = 0;
        for (const i of photos.get(k)!) {
          const acc = sum.get(examples[i].n);
          if (!acc) continue;
          const c = cnt.get(examples[i].n)!;
          const mean = Uint8Array.from(acc, (v) => Math.round(v / c));
          d += rawDist(rotateFeat(examples[i].f, r), mean);
          m++;
        }
        if (m && d / m < bd) { bd = d / m; best = r; }
      }
      rot.set(k, best);
    }
  }
  return examples.map((e, i) => ({ ...e, f: rotateFeat(e.f, rot.get(e.src ?? `#${i}`)!) }));
}

export let K_NEAR = 3;
export let ROT_PENALTY = 1.3;
export const setTuning = (k: number, rp: number) => { K_NEAR = k; ROT_PENALTY = rp; };
function nearest(q: Uint8Array, examples: Example[]): { number: number; distance: number } {
  const near = examples.map((e) => ({ n: e.n, d: dist(q, e.f) })).sort((a, b) => a.d - b.d).slice(0, K_NEAR);
  const votes = new Map<number, number>();
  for (const x of near) votes.set(x.n, (votes.get(x.n) ?? 0) + 1 / (1 + x.d));
  const [num] = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
  return { number: num, distance: near.find((x) => x.n === num)!.d };
}

/**
 * Alle getallen van één foto tegelijk lezen. Eerst per getal de best passende draairichting;
 * de meest voorkomende richting (zonder de twijfelgevallen 6/9) geldt daarna voor de hele foto.
 */
export function classifyAll(prep: Prepared, groups: Group[], canonical: Example[]): ({ number: number; distance: number } | null)[] {
  if (!canonical.length) return groups.map(() => null);
  const feats = groups.map((g) => featureOf(prep, g, 0));
  const perRot = feats.map((f) => (f ? ROTS.map((r) => ({ r, ...nearest(rotateFeat(f, r), canonical) })) : null));
  // richting van de hele foto: de richting met de kleinste totale afstand
  let dominant: Rot = 0, bestSum = Infinity;
  for (const r of ROTS) {
    let sum = 0;
    for (const pr of perRot) if (pr) sum += pr.find((x) => x.r === r)!.distance;
    if (sum < bestSum) { bestSum = sum; dominant = r; }
  }
  return perRot.map((pr) => {
    if (!pr) return null;
    // de foto-richting krijgt flink voorrang; een andere richting alleen bij een duidelijk betere match
    const scored = pr.map((x) => ({ ...x, s: x.distance * (x.r === dominant ? 1 : ROT_PENALTY) })).sort((a, b) => a.s - b.s);
    return { number: scored[0].number, distance: scored[0].distance };
  });
}
