import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PrintButton } from "@/components/business/PrintButton";
import { getCurrentUser } from "@/server/auth/session";
import { can } from "@/server/business/permissions";
import { AccessDenied, getBusinessOverview, tableUrl } from "@/server/business/service";

// Printbare pagina met één kaart per tafel. "Printen of opslaan als PDF" gebruikt de printfunctie van de browser.
export default function QrPage({ params }: PageProps<"/[lang]/business/[id]/qr">) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 print:max-w-none print:p-0">
      <Suspense fallback={<p className="text-muted">…</p>}>
        <Page params={params} />
      </Suspense>
    </main>
  );
}

async function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return <Sheet params={params} dict={await getDictionary(lang)} />;
}

async function Sheet({ params, dict }: { params: Promise<{ lang: string; id: string }>; dict: Dictionary }) {
  const { lang, id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/account/login`);
  let b;
  try {
    b = await getBusinessOverview(user.id, id);
  } catch (e) {
    if (e instanceof AccessDenied) notFound();
    throw e;
  }
  if (!can(b.role, "qr.manage")) notFound();
  const t = dict.business;

  const cards = await Promise.all(
    b.locations.flatMap((l) =>
      l.tables
        .filter((tb) => tb.qrCode)
        .map(async (tb) => ({
          key: tb.id,
          location: l.name,
          label: tb.label,
          url: tableUrl(tb.qrCode!),
          svg: await QRCode.toString(tableUrl(tb.qrCode!), { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#12153d", light: "#ffffff" } }),
        })),
    ),
  );

  return (
    <>
      <div className="mb-6 space-y-3 print:hidden">
        <Link href={`/${lang}/business/${b.id}`} className="text-sm font-semibold text-purple">← {b.name}</Link>
        <h1 className="text-2xl font-extrabold">{t.printTitle.replace("{business}", b.name)}</h1>
        <p className="text-muted">{t.printHint}</p>
        <PrintButton label={t.printButton} />
      </div>
      <div className="grid grid-cols-2 gap-4 print:gap-0">
        {cards.map((c) => (
          <article key={c.key} className="break-inside-avoid rounded-3xl border-2 border-navy p-5 text-center print:m-2 print:rounded-2xl">
            <p className="text-sm font-semibold text-muted">{b.name} · {c.location}</p>
            <p className="mt-1 text-4xl font-extrabold text-navy">{t.table} {c.label}</p>
            <div className="mx-auto my-3 w-48 max-w-full" aria-label={c.url} role="img" dangerouslySetInnerHTML={{ __html: c.svg }} />
            <p className="text-sm font-bold text-navy">Scan om te spelen · Oynamak için tara · Scan to play</p>
            <p className="mt-1 text-xs font-extrabold tracking-tight text-navy">OQTime</p>
          </article>
        ))}
      </div>
    </>
  );
}
