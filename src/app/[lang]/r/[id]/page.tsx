import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { BookingForm } from "@/components/reservations/BookingForm";
import { getCurrentUser } from "@/server/auth/session";
import { getBookingInfo } from "@/server/reservations/service";
import { listPublicTournaments } from "@/server/tournaments/service";
import { bookAction } from "./actions";

export default function BookPage({ params }: PageProps<"/[lang]/r/[id]">) {
  return (
    <Suspense fallback={<p className="p-6 text-muted">…</p>}>
      <Page params={params} />
    </Suspense>
  );
}

async function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.res.bookTitle}>
      <Booking lang={lang} id={id} t={dict.res} />
      <Tournaments lang={lang} id={id} t={dict.tour} />
    </PageShell>
  );
}

async function Booking({ lang, id, t }: { lang: string; id: string; t: Dictionary["res"] }) {
  await connection(); // beschikbaarheid hangt af van het huidige tijdstip: per verzoek
  const user = await getCurrentUser();
  const info = await getBookingInfo(id);
  if (!info) return <p className="rounded-3xl bg-white p-5 ring-1 ring-black/5">{t.notAvailable}</p>;
  return (
    <BookingForm
      t={t}
      lang={lang}
      businessId={info.id}
      businessName={info.name}
      today={info.today}
      maxDaysAhead={info.settings.maxDaysAhead}
      maxParty={Math.min(info.settings.maxPartySize, info.maxSeats)}
      autoConfirm={info.settings.autoConfirm}
      user={user ? { name: user.displayName, verified: user.emailVerified } : null}
      action={bookAction.bind(null, lang, info.id)}
    />
  );
}

/** Open en lopende toernooien van deze zaak. */
async function Tournaments({ lang, id, t }: { lang: string; id: string; t: Dictionary["tour"] }) {
  await connection();
  const list = await listPublicTournaments(id).catch(() => []);
  if (!list.length) return null;
  return (
    <section className="mt-6 space-y-2" aria-labelledby="tour-h">
      <h3 id="tour-h" className="text-xl font-extrabold">🏆 {t.title}</h3>
      {list.map((x) => (
        <a key={x.id} href={`/${lang}/tournament/${x.id}`} className="flex min-h-14 items-center justify-between rounded-3xl bg-white px-5 font-bold ring-1 ring-black/10">
          {x.name} <span className="text-sm font-semibold text-muted">{t.status[x.status]} →</span>
        </a>
      ))}
    </section>
  );
}

