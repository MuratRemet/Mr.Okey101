import { Suspense } from "react";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { TableApp } from "@/components/table/TableApp";
import { OrderPanel } from "@/components/orders/OrderPanel";
import { connection } from "next/server";
import { reservationNoticeForCode } from "@/server/reservations/service";
import type { Dictionary } from "@/i18n/dictionaries";

// Tafelpagina na het scannen van de QR-code (oqtime.muratremet.com/t/<code> → /<taal>/t/<code>).
// De tafelapp haalt de actuele stand zelf op via /api/t/<code> en ververst elke paar seconden.
export default function TablePage({ params }: PageProps<"/[lang]/t/[code]">) {
  return (
    <Suspense fallback={<p className="p-6 text-muted">…</p>}>
      <Page params={params} />
    </Suspense>
  );
}

async function Page({ params }: { params: Promise<{ lang: string; code: string }> }) {
  const { lang, code } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title="OQTime">
      <Suspense fallback={null}>
        <ReservedNotice code={code} t={dict.res} />
      </Suspense>
      <TableApp code={code} lang={lang} t={dict.table} s={dict.score} c={dict.calc} />
      <OrderPanel code={code} lang={lang} t={dict.orders} />
    </PageShell>
  );
}

/** Waarschuwing als deze tafel straks gereserveerd is (alleen de tijd, geen namen). */
async function ReservedNotice({ code, t }: { code: string; t: Dictionary["res"] }) {
  await connection();
  const n = await reservationNoticeForCode(code).catch(() => null);
  if (!n) return null;
  return (
    <p role="status" className={`mb-4 rounded-2xl px-4 py-3 font-semibold ${n.holding ? "bg-orange/20" : "bg-black/5"}`}>
      📅 {(n.holding ? t.tableHolding : t.tableSoon).replace("{time}", n.time)}
    </p>
  );
}

