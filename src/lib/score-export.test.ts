import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { toXlsx } from "./score-export";

describe("xlsx-export", () => {
  it("maakt een geldig zip-bestand met getallen als getallen en tekst veilig", () => {
    const z = unzipSync(toXlsx({ title: "Spel <1> & co", header: ["Ronde", "Ali", "Veli"], rows: [[1, 12, -101], [2, null, 5]], footer: [["Totaal", 12, -96]] }));
    expect(Object.keys(z)).toContain("xl/worksheets/sheet1.xml");
    const xml = strFromU8(z["xl/worksheets/sheet1.xml"]);
    expect(xml).toContain('<c r="C4"><v>-101</v></c>');
    expect(xml).toContain("Spel &lt;1&gt; &amp; co");
    expect(xml).toContain('<c r="B5"/>');
    expect(xml).toContain('s="1"');
  });
});
