import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { ActionForm, ItemButton } from "@/components/business/ActionForm";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied, getBusinessOverview } from "@/server/business/service";
import { getMenuAdmin } from "@/server/orders/service";
import { money } from "@/lib/money";
import { menuAction } from "../../order-actions";

export default function MenuPage({ params }: PageProps<"/[lang]/business/[id]/menu">) {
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
    <PageShell lang={lang} title={dict.orders.menuTitle} narrow={false}>
      <Menu params={params} dict={dict} />
    </PageShell>
  );
}

const input = "mt-1 block min-h-12 w-full rounded-xl border border-black/15 bg-white px-3 text-base font-normal";

async function Menu({ params, dict }: { params: Promise<{ lang: string; id: string }>; dict: Dictionary }) {
  const user = await getCurrentUser();
  const { lang, id } = await params;
  if (!user) redirect(`/${lang}/account/login`);
  let b, m;
  try {
    b = await getBusinessOverview(user.id, id);
    m = await getMenuAdmin(user.id, id);
  } catch (e) {
    if (e instanceof AccessDenied) notFound();
    throw e;
  }
  const t = dict.orders;
  const errors = { ...dict.business.errors, ...t.errors };
  const act = menuAction.bind(null, lang, id);
  const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5";
  const itemCount = m.categories.reduce((n, c) => n + c.items.length, 0);
  return (
    <div className="space-y-6">
      <div>
        <Link href={`/${lang}/business/${id}`} className="text-sm font-semibold text-purple">← {b.name}</Link>
        <h2 className="text-2xl font-extrabold">{t.menuHeading.replace("{business}", b.name)}</h2>
        <p className="text-muted">{t.menuLead}</p>
      </div>

      <section className={`${card} flex flex-wrap items-center justify-between gap-3 ${m.ordersEnabled ? "ring-2 ring-green-500" : ""}`}>
        <div>
          <p className="font-extrabold">{m.ordersEnabled ? `✓ ${t.ordersOn}` : t.ordersOff}</p>
          <p className="text-sm text-muted">{m.ordersEnabled ? t.ordersOnHint : t.ordersOffHint}</p>
        </div>
        {m.canManage && (
          <ItemButton action={act} op={m.ordersEnabled ? "ordersOff" : "ordersOn"} id={id} label={m.ordersEnabled ? t.turnOff : t.turnOn} tone={m.ordersEnabled ? "danger" : "neutral"} errors={errors} />
        )}
      </section>

      {m.canManage && (
        <section className={card} aria-labelledby="cat-h">
          <h3 id="cat-h" className="mb-3 text-lg font-extrabold">{t.addCategory}</h3>
          <ActionForm action={act} submitLabel={t.add} busyLabel={dict.auth.busy} messages={{ saved: t.saved }} errors={errors}>
            <input type="hidden" name="op" value="addCategory" />
            <label className="block text-sm font-bold">
              {t.categoryName}
              <input name="name" required minLength={2} maxLength={60} placeholder={t.categoryExample} className={input} />
            </label>
          </ActionForm>
        </section>
      )}

      {m.canManage && m.categories.length > 0 && (
        <section className={card} aria-labelledby="item-h">
          <h3 id="item-h" className="mb-3 text-lg font-extrabold">{t.addItem}</h3>
          <ActionForm action={act} submitLabel={t.add} busyLabel={dict.auth.busy} messages={{ saved: t.saved }} errors={errors} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="op" value="saveItem" />
            <label className="block text-sm font-bold">
              {t.category}
              <select name="categoryId" className={input}>
                {m.categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-bold">
              {t.itemName}
              <input name="name" required minLength={2} maxLength={80} placeholder={t.itemExample} className={input} />
            </label>
            <label className="block text-sm font-bold">
              {t.price} ({m.currency})
              <input name="price" required inputMode="decimal" placeholder="2,50" className={input} />
            </label>
            <label className="block text-sm font-bold">
              {t.description}
              <input name="description" maxLength={200} className={input} />
            </label>
          </ActionForm>
        </section>
      )}

      {m.categories.length === 0 ? (
        <p className="text-muted">{t.noMenu}</p>
      ) : (
        m.categories.map((c) => (
          <section key={c.id} className={card} aria-labelledby={`c-${c.id}`}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 id={`c-${c.id}`} className="text-xl font-extrabold">{c.name}</h3>
              {m.canManage && c.items.length === 0 && <ItemButton action={act} op="archiveCategory" id={c.id} label={t.remove} tone="danger" errors={errors} />}
            </div>
            {c.items.length === 0 ? (
              <p className="text-sm text-muted">{t.noItems}</p>
            ) : (
              <ul className="divide-y divide-black/5">
                {c.items.map((i) => (
                  <li key={i.id} className="py-3">
                    <details>
                      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                        <span className={i.available ? "font-bold" : "font-bold text-muted line-through"}>
                          {i.name} {!i.available && <span className="ml-1 text-xs no-underline">({t.soldOut})</span>}
                        </span>
                        <span className="font-bold tabular-nums">{money(i.priceCents, m.currency, lang)}</span>
                      </summary>
                      {i.description && <p className="mt-1 text-sm text-muted">{i.description}</p>}
                      {m.canManage && (
                        <div className="mt-3 space-y-3">
                          <div className="flex flex-wrap gap-2">
                            <ItemButton action={act} op={i.available ? "hide" : "show"} id={i.id} label={i.available ? t.markSoldOut : t.markAvailable} errors={errors} />
                            <ItemButton action={act} op="archiveItem" id={i.id} label={t.remove} tone="danger" errors={errors} confirmText={t.removeConfirm.replace("{name}", i.name)} />
                          </div>
                          <ActionForm action={act} submitLabel={t.saveChanges} busyLabel={dict.auth.busy} messages={{ saved: t.saved }} errors={errors} className="grid gap-2 sm:grid-cols-3">
                            <input type="hidden" name="op" value="saveItem" />
                            <input type="hidden" name="id" value={i.id} />
                            <input type="hidden" name="categoryId" value={c.id} />
                            <input name="name" defaultValue={i.name} required maxLength={80} aria-label={t.itemName} className={input} />
                            <input name="price" defaultValue={(i.priceCents / 100).toFixed(2).replace(".", ",")} required inputMode="decimal" aria-label={t.price} className={input} />
                            <input name="description" defaultValue={i.description ?? ""} maxLength={200} aria-label={t.description} className={input} />
                          </ActionForm>
                        </div>
                      )}
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))
      )}
      <p className="text-xs text-muted">{t.itemCount.replace("{n}", String(itemCount))}</p>
    </div>
  );
}
