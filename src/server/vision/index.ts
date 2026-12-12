import "server-only";
import { extractJson, parseRecognition, type Recognition } from "./parse";

// Stenen herkennen op een foto met een AI die afbeeldingen kan lezen (standaard Claude van Anthropic).
// Werkt alleen als ANTHROPIC_API_KEY is ingesteld bij Hostinger. Foto's worden niet opgeslagen of gelogd.
// Later kan hier een eigen herkenningsmodel komen: de rest van de app gebruikt alleen recognizeTiles().

export type VisionError = "notConfigured" | "failed" | "timeout";

export function isVisionConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

const PROMPT = `You are looking at a photo of one player's tiles in the Turkish tile game Okey (101 Okey),
often on an electric Okey table. The tiles stand on a rack or lie on the table in a group.
List every tile of the player's group, row by row from left to right (top row first).

How the tiles look:
- The tile body is white or yellow. Each tile has a number from 1 to 13 and a small round dimple.
- There are exactly four number colours: "red", "black", "blue" and "yellow".
  On many sets "blue" looks turquoise/teal/green and "yellow" looks orange. Report teal/green as "blue" and orange as "yellow".
  On yellow tiles the orange numbers are "yellow", not red.
- Tiles may be rotated or upside down. The dimple is BELOW the number when the tile is upright:
  use it to tell 6 from 9 and to read rotated tiles.
- A "false okey" (sahte okey) has no number but a symbol (for example a cup/trophy, star, clover, heart or logo): report it as {"fake": true}.
- A plain tile with no number and no symbol is lying face down: ignore it.

Ignore: the indicator tile on the round centre disc, stacks/piles of tiles, tiles in other players' areas,
tiles that are only partly visible, hands and other objects. Never guess a tile you cannot read.

Answer with JSON only, no other text, in exactly this shape:
{"tiles":[{"color":"red","number":7},{"fake":true}],"uncertain":0}
"uncertain" is how many tiles you were unsure about.`;

export async function recognizeTiles(imageBase64: string, mediaType: "image/jpeg" | "image/png" | "image/webp"): Promise<{ ok: true; result: Recognition } | { ok: false; error: VisionError }> {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) return { ok: false, error: "notConfigured" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    // ANTHROPIC_BASE_URL alleen voor tests met een nep-server; normaal leeg.
    const base = process.env.ANTHROPIC_BASE_URL?.trim() || "https://api.anthropic.com";
    const res = await fetch(`${base}/v1/messages`, {
      method: "POST",
      signal: controller.signal,
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_VISION_MODEL?.trim() || "claude-sonnet-5-5",
        max_tokens: 1500,
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: mediaType, data: imageBase64 } },
              { type: "text", text: PROMPT },
            ],
          },
        ],
      }),
    });
    if (!res.ok) {
      // Alleen de status loggen, nooit de foto of de sleutel.
      console.error(`[vision] Herkenning mislukt: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      return { ok: false, error: "failed" };
    }
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    const text = (data.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n");
    return { ok: true, result: parseRecognition(extractJson(text)) };
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") return { ok: false, error: "timeout" };
    console.error("[vision] Herkenning mislukt:", e instanceof Error ? e.message : e);
    return { ok: false, error: "failed" };
  } finally {
    clearTimeout(timer);
  }
}
