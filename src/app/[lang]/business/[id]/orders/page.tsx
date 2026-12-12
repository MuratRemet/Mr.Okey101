import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { ItemButton } from "@/components/business/ActionForm";
import { AutoRefresh } from "@/components/business/AutoRefresh";
import { StaffAlerts } from "@/components/business/StaffAlerts";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied, getBusinessOverview } from "@/server/business/service";
import { getBoard } from "@/server/orders/service";
import { money } from "@/lib/money";
import { boardAction } from "../../order-actions";

export default function OrdersPage({ params }: PageProps<"/[lang]/business/[id]/orders">) {
  return (
    <Suspense fallback={<p className="p-6 text-muted">…</p>}>
      <Page params={params} />
    </Suspense>
  );
}

async function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.orders.boardTitle} narrow={false}>
      <BoardView params={params} dict={dict} />
    </PageShell>
  );
}

const time = (iso: string, lang: string) => new Date(iso).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" });

async function BoardView({ params, dict }: { params: Promise<{ lang: string; id: string }>; dict: Dictionary }) {
  const user = await getCurrentUser();
  const { lang, id } = await params;
  if (!user) redirect(`/${lang}/account/login`);
  let b, board;
  try {
    b = await getBusinessOverview(user.id, id);
    board = await getBoard(user.id, id);
  } catch (e) {
    if (e instanceof AccessDenied) notFound();
    throw e;
  }
  const t = dict.orders;
  const errors = { ...dict.business.errors, ...t.errors };
  const act = boardAction.bind(null, lang, id);
  const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5";
  return (
    <div className="space-y-6">
      <AutoRefresh seconds={5} channel={`b:${id}`} />
      <StaffAlerts businessId={id} t={dict.alerts} />
      <div>
        <Link href={`/${lang}/business/${id}`} className="text-sm font-semibold text-purple">← {b.name}</Link>
        <h2 className="text-2xl font-extrabold">{t.boardHeading.replace("{business}", b.name)}</h2>
        {!board.ordersEnabled && <p className="mt-2 rounded-2xl bg-orange/10 px-4 py-3 text-sm">{t.boardOff}</p>}
      </div>

      <section aria-labelledby="open-h" className="space-y-3">
        <h3 id="open-h" className="text-xl font-extrabold">{t.openOrders.replace("{n}", String(board.open.length))}</h3>
        {board.open.length === 0 ? (
          <p className="text-muted">{t.noOpen}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {board.open.map((o) => (
              <li key={o.id} className={`${card} ${o.status === "placed" ? "ring-2 ring-orange" : ""}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-lg font-extrabold">{dict.history.table.replace("{label}", o.tableLabel)}</p>
                  <span className="text-sm text-muted">{time(o.createdAt, lang)}</span>
                </div>
                <p className="text-sm text-muted">{o.customerName} · {o.status === "placed" ? t.statusPlaced : t.statusPreparing}</p>
                <ul className="mt-2 text-base">
                  {o.items.map((i, k) => (
                    <li key={k}><span className="font-bold">{i.quantity}×</span> {i.name}</li>
                  ))}
                </ul>
                {o.note && <p className="mt-1 rounded-xl bg-black/5 px-3 py-2 text-sm">📝 {o.note}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {o.status === "placed" && <ItemButton action={act} op="preparing" id={o.id} label={t.toPreparing} errors={errors} />}
                  <ItemButton action={act} op="served" id={o.id} label={`✓ ${t.toServed}`} errors={errors} />
                  <ItemButton action={act} op="cancelled" id={o.id} label={t.cancel} tone="danger" errors={errors} confirmText={t.cancelConfirm} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="tabs-h">
        <h3 id="tabs-h" className="mb-2 text-xl font-extrabold">{t.tabs}</h3>
        {board.tabs.length === 0 ? (
          <p className="text-muted">{t.noTabs}</p>
        ) : (
          <ul className="divide-y divide-black/5">
            {board.tabs.map((tab) => (
              <li key={tab.tableId} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <span className="font-bold">{dict.history.table.replace("{label}", tab.tableLabel)}</span>{" "}
                  <span className="text-sm text-muted">· {t.ordersN.replace("{n}", String(tab.orders))}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-lg font-extrabold tabular-nums">{money(tab.totalCents, board.currency, lang)}</span>
                  {board.canSettle && (
                    <ItemButton action={act} op="settle" id={tab.tableId} label={t.settle} errors={errors} confirmText={t.settleConfirm.replace("{table}", tab.tableLabel).replace("{amount}", money(tab.totalCents, board.currency, lang))} />
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {board.recentBills.length > 0 && (
        <section className={card} aria-labelledby="bills-h">
          <h3 id="bills-h" className="mb-2 text-lg font-extrabold">{t.recentBills}</h3>
          <ul className="divide-y divide-black/5 text-sm">
            {board.recentBills.map((r) => (
              <li key={r.id} className="flex justify-between gap-2 py-2">
                <span>{time(r.createdAt, lang)} · {dict.history.table.replace("{label}", r.tableLabel)} · {r.settledBy}</span>
                <span className="font-bold tabular-nums">{money(r.totalCents, board.currency, lang)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
