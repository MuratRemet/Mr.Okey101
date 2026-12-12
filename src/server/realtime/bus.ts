import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/server/db";

// Realtime: een simpel 'er is iets veranderd'-seintje per kanaal, binnen dit serverproces.
// Er gaan GEEN gegevens mee: de browser haalt na het seintje zelf de nieuwe stand op (met de gewone rechtencontrole).
// Kanalen: t:<qr-code> (tafel), b:<zaak-id> (dashboard/bestellingen), tour:<toernooi-id>.
// Werkt binnen één Node-proces (zoals bij Hostinger). Bij meerdere servers later Redis o.i.d.; de app ververst daarnaast nog af en toe zelf.

type Listener = () => void;
const g = globalThis as unknown as { __oqtimeBus?: Map<string, Set<Listener>>; __oqtimeCodeBiz?: Map<string, string> };
const channels = (g.__oqtimeBus ??= new Map());
const codeToBiz = (g.__oqtimeCodeBiz ??= new Map());

export function subscribe(channel: string, fn: Listener): () => void {
  let set = channels.get(channel);
  if (!set) channels.set(channel, (set = new Set()));
  set.add(fn);
  return () => {
    set!.delete(fn);
    if (!set!.size) channels.delete(channel);
  };
}

export function publish(...chs: string[]) {
  for (const ch of chs)
    for (const fn of channels.get(ch) ?? []) {
      try {
        fn();
      } catch {}
    }
}

export const listenerCount = () => [...channels.values()].reduce((s, x) => s + x.size, 0);

/** Zaak bij een QR-code (gecachet). */
export async function businessOfCode(code: string): Promise<string | null> {
  if (codeToBiz.has(code)) return codeToBiz.get(code)!;
  const [row] = await getDb()
    .select({ b: schema.tableQrCodes.businessId })
    .from(schema.tableQrCodes)
    .where(and(eq(schema.tableQrCodes.code, code), eq(schema.tableQrCodes.active, true)))
    .limit(1);
  if (row) codeToBiz.set(code, row.b);
  return row?.b ?? null;
}

/** Tafel veranderd: seintje naar de tafel én het dashboard van de zaak. Fouten hier breken nooit de actie. */
export async function publishTable(code: string) {
  try {
    const biz = await businessOfCode(code);
    publish(`t:${code}`, ...(biz ? [`b:${biz}`] : []));
  } catch {}
}

/** Zaak veranderd (bestelling, afrekenen, tafel vrijgegeven, reservering…): seintje naar dashboard én alle tafels van die zaak. */
export function publishBusiness(businessId: string) {
  const tables = [...codeToBiz.entries()].filter(([, b]) => b === businessId).map(([c]) => `t:${c}`);
  publish(`b:${businessId}`, ...tables);
}
