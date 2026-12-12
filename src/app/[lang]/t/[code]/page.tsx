import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { isDatabaseConfigured } from "@/server/db";
import { getTableByCode } from "@/server/business/service";

// Tafelpagina na het scannen van de QR-code (oqtime.muratremet.com/t/<code> → /<taal>/t/<code>).
// Toont alleen de zaak en het tafelnummer. Spel starten volgt in de volgende stap (backlog D).
export default function TablePage({ params }: PageProps<"/[lang]/t/[code]">) {
  return (
    <Suspense fallback={<p className="p-6 text-muted">…</p>}>
      <Page params={params} />
    </Suspense>
  );
}

async function Page({ params }: { params: Promise<{ lang: string; code: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title="OQTime">
      <TableInfo params={params} dict={dict} />
    </PageShell>
  );
}

async function TableInfo({ params, dict }: { params: Promise<{ lang: string; code: string }>; dict: Dictionary }) {
  await connection();
  const { lang, code } = await params;
  const t = dict.table;
  const table = isDatabaseConfigured() ? await getTableByCode(code) : null;
  if (!table) {
    return <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-red-800">{t.notFound}</p>;
  }
  return (
    <div className="space-y-4 text-center">
      <p className="text-sm font-semibold text-muted">
        {t.at.replace("{business}", table.businessName).replace("{location}", table.locationName)}
      </p>
      <h2 className="text-5xl font-extrabold text-navy">{t.title.replace("{label}", table.tableLabel)}</h2>
      {!table.businessActive ? (
        <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-red-800">{t.closed}</p>
      ) : table.blocked ? (
        <p role="alert" className="rounded-2xl bg-orange/10 px-4 py-3">{t.blocked}</p>
      ) : (
        <>
          <p className="rounded-2xl bg-white p-5 text-left ring-1 ring-black/5">{t.comingSoon}</p>
          <Link href={`/${lang}/score`} className="inline-flex min-h-14 items-center rounded-2xl bg-orange px-6 text-lg font-bold text-navy">
            {t.scoreboard}
          </Link>
        </>
      )}
    </div>
  );
}
