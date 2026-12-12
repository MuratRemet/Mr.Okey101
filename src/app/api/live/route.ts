import { connection } from "next/server";
import { getCurrentUser } from "@/server/auth/session";
import { getRole } from "@/server/business/service";
import { rateLimit } from "@/server/auth/rate-limit";
import { businessOfCode, subscribe } from "@/server/realtime/bus";

// Server-Sent Events: de browser luistert hier op 'er is iets veranderd'.
// ?ch=t:<code> (tafel, iedereen met de code), b:<zaak> (alleen medewerkers), tour:<id> (openbaar).
export async function GET(req: Request) {
  await connection();
  const ch = new URL(req.url).searchParams.get("ch") ?? "";
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`live:${ip}`, 120, 60_000)) return new Response("rate limited", { status: 429 });
  const channels: string[] = [];
  let m: RegExpMatchArray | null;
  if ((m = ch.match(/^t:([A-Za-z0-9_-]{16,32})$/))) {
    const biz = await businessOfCode(m[1]);
    if (!biz) return new Response("not found", { status: 404 });
    channels.push(ch, `b:${biz}`);
  } else if ((m = ch.match(/^b:([0-9a-f-]{36})$/))) {
    const user = await getCurrentUser();
    if (!user || !(await getRole(user.id, m[1]))) return new Response("forbidden", { status: 403 });
    channels.push(ch);
  } else if (/^tour:[0-9a-f-]{36}$/.test(ch)) channels.push(ch);
  else return new Response("bad channel", { status: 400 });

  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      let last = 0;
      let pending: ReturnType<typeof setTimeout> | null = null;
      const send = (s: string) => {
        try {
          controller.enqueue(enc.encode(s));
        } catch {
          cleanup();
        }
      };
      // Seintjes kort bundelen (max. ~3 per seconde)
      const onChange = () => {
        if (pending) return;
        const wait = Math.max(0, 300 - (Date.now() - last));
        pending = setTimeout(() => {
          pending = null;
          last = Date.now();
          send(`event: change\ndata: ${last}\n\n`);
        }, wait);
      };
      const offs = channels.map((c) => subscribe(c, onChange));
      const ping = setInterval(() => send(`: ping\n\n`), 25_000);
      const maxLife = setTimeout(() => cleanup(), 30 * 60_000); // na 30 min opnieuw verbinden
      send(`retry: 3000\nevent: ready\ndata: ok\n\n`);
      cleanup = () => {
        offs.forEach((o) => o());
        clearInterval(ping);
        clearTimeout(maxLife);
        if (pending) clearTimeout(pending);
        try {
          controller.close();
        } catch {}
        cleanup = () => {};
      };
      req.signal.addEventListener("abort", () => cleanup());
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
