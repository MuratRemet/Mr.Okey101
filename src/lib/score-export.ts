// Scoreblad exporteren als echt Excel-bestand (.xlsx) en als afbeelding (PNG). Zonder server: alles op het toestel.
import { strToU8, zipSync } from "fflate";

export interface ScoreSheet {
  title: string;
  /** Kolomkoppen, bijv. ["Ronde", "Ali", "Veli"]. */
  header: string[];
  rows: (string | number | null)[][];
  /** Vetgedrukte regels onderaan (totaal, teams, winnaar). */
  footer: (string | number | null)[][];
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function colName(i: number) {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
function cell(v: string | number | null, ref: string, style: number) {
  const st = style ? ` s="${style}"` : "";
  if (v === null || v === "") return `<c r="${ref}"${st}/>`;
  if (typeof v === "number" && Number.isFinite(v)) return `<c r="${ref}"${st}><v>${v}</v></c>`;
  return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${esc(String(v))}</t></is></c>`;
}

/** Minimaal, geldig .xlsx (Office Open XML) met één werkblad. Koppen en totalen vet. */
export function toXlsx(sheet: ScoreSheet): Uint8Array {
  const all: { r: (string | number | null)[]; s: number }[] = [
    { r: [sheet.title], s: 1 },
    { r: [], s: 0 },
    { r: sheet.header, s: 1 },
    ...sheet.rows.map((r) => ({ r, s: 0 })),
    ...sheet.footer.map((r) => ({ r, s: 1 })),
  ];
  const width = Math.max(1, ...all.map((x) => x.r.length));
  const rowsXml = all.map((x, i) => `<row r="${i + 1}">${x.r.map((v, j) => cell(v, `${colName(j)}${i + 1}`, x.s)).join("")}</row>`).join("");
  const cols = `<cols><col min="1" max="1" width="14" customWidth="1"/>${width > 1 ? `<col min="2" max="${width}" width="14" customWidth="1"/>` : ""}</cols>`;
  const files: Record<string, string> = {
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="OQTime" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    "xl/worksheets/sheet1.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${rowsXml}</sheetData></worksheet>`,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), { level: 6 });
}

/** Tekent het scoreblad op een canvas (alleen in de browser) en geeft een PNG terug. */
export async function toPng(sheet: ScoreSheet, opts: { highlight?: number[]; footnote?: string } = {}): Promise<Blob> {
  const cols = Math.max(sheet.header.length, ...sheet.rows.map((r) => r.length));
  const colW = cols > 5 ? 120 : 150;
  const firstW = 140;
  const rowH = 44, pad = 32, titleH = 70;
  const lines = sheet.rows.length + sheet.footer.length + 1;
  const W = pad * 2 + firstW + colW * (cols - 1);
  const H = pad * 2 + titleH + rowH * lines + (opts.footnote ? 40 : 0);
  const scale = 2;
  const c = document.createElement("canvas");
  c.width = W * scale;
  c.height = H * scale;
  const g = c.getContext("2d")!;
  g.scale(scale, scale);
  g.fillStyle = "#f6f7fb";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#12153d";
  g.fillRect(0, 0, W, titleH + pad / 2);
  g.fillStyle = "#ffffff";
  g.font = "800 26px system-ui, sans-serif";
  g.textBaseline = "middle";
  g.fillText(sheet.title, pad, (titleH + pad / 2) / 2);
  g.fillStyle = "#f08c00";
  g.font = "700 16px system-ui, sans-serif";
  g.textAlign = "right";
  g.fillText("OQTime", W - pad, (titleH + pad / 2) / 2);
  const x0 = (j: number) => pad + (j === 0 ? 0 : firstW + colW * (j - 1));
  const w = (j: number) => (j === 0 ? firstW : colW);
  let y = titleH + pad;
  const draw = (r: (string | number | null)[], kind: "head" | "row" | "foot", i: number) => {
    g.fillStyle = kind === "head" ? "#e8e9f2" : kind === "foot" ? "#fff4e0" : i % 2 ? "#ffffff" : "#fbfbfd";
    g.fillRect(pad, y, W - pad * 2, rowH);
    for (let j = 0; j < cols; j++) {
      const v = r[j];
      if (kind === "head" && j > 0 && opts.highlight?.includes(j - 1)) {
        g.fillStyle = "#7c3aed22";
        g.fillRect(x0(j), y, w(j), rowH);
      }
      g.fillStyle = typeof v === "number" && v < 0 ? "#b91c1c" : "#12153d";
      g.font = `${kind === "row" ? 500 : 800} ${kind === "row" ? 18 : 17}px system-ui, sans-serif`;
      g.textAlign = j === 0 ? "left" : "center";
      const txt = v === null || v === undefined ? (kind === "row" ? "–" : "") : String(v);
      const tx = j === 0 ? x0(j) + 12 : x0(j) + w(j) / 2;
      g.save();
      g.beginPath();
      g.rect(x0(j), y, w(j), rowH);
      g.clip();
      g.fillText(txt, tx, y + rowH / 2);
      g.restore();
    }
    g.strokeStyle = "#00000012";
    g.beginPath();
    g.moveTo(pad, y + rowH);
    g.lineTo(W - pad, y + rowH);
    g.stroke();
    y += rowH;
  };
  draw(sheet.header, "head", 0);
  sheet.rows.forEach((r, i) => draw(r, "row", i));
  sheet.footer.forEach((r, i) => draw(r, "foot", i));
  if (opts.footnote) {
    g.fillStyle = "#6b7280";
    g.font = "500 14px system-ui, sans-serif";
    g.textAlign = "left";
    g.fillText(opts.footnote, pad, y + 24);
  }
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("png"))), "image/png"));
}

/** Bestand opslaan, of delen via het deelmenu van de telefoon (WhatsApp e.d.) als dat kan. */
export async function saveOrShare(blob: Blob, filename: string, share: boolean) {
  const file = new File([blob], filename, { type: blob.type });
  if (share && typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: "OQTime" }).catch(() => {});
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
