"use client";

import Link from "next/link";
import { useLive } from "@/lib/use-live";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { money } from "@/lib/money";
import { placeOrderAction } from "@/app/[lang]/t/[code]/order-actions";
import type { MyOrder, TableMenu } from "@/server/orders/service";

type T = Dictionary["orders"];
interface Data {
  menu: TableMenu | null;
  myOrders: MyOrder[];
  user: { name: string; verified: boolean } | null;
}

/** Bestellen aan tafel: menukaart, winkelmandje en de status van je bestellingen (live, met verversen als vangnet). */
export function OrderPanel({ code, lang, t }: { code: string; lang: string; t: T }) {
  const [data, setData] = useState<Data | null>(null);
  const [open, setOpen] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/t/${encodeURIComponent(code)}/orders`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setData(await r.json());
  }, [code]);
  const live = useLive(`t:${code}`, () => void load());
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- eerste keer laden, daarna elke 8 s
    void load();
    const id = setInterval(() => document.visibilityState === "visible" && void load(), live ? 30000 : 8000);
    return () => clearInterval(id);
  }, [load, live]);

  const items = useMemo(() => new Map((data?.menu?.categories ?? []).flatMap((c) => c.items).map((i) => [i.id, i])), [data]);
  const lines = Object.entries(cart).filter(([id, q]) => q > 0 && items.has(id));
  const total = lines.reduce((s, [id, q]) => s + items.get(id)!.priceCents * q, 0);
  const cur = data?.menu?.currency ?? "EUR";
  const openOrders = (data?.myOrders ?? []).filter((o) => o.status !== "cancelled");
  const unpaid = openOrders.filter((o) => !o.paid).reduce((s, o) => s + o.totalCents, 0);

  if (!data?.menu?.enabled) return null; // zaak heeft bestellen (nog) niet aan
  const add = (id: string, d: number) => setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(20, (c[id] ?? 0) + d)) }));

  const submit = async () => {
    setBusy(true);
    setMsg(null);
    const r = await placeOrderAction(code, lines.map(([itemId, quantity]) => ({ itemId, quantity })), note);
    setBusy(false);
    if (r.ok) {
      setCart({});
      setNote("");
      setMsg({ ok: true, text: t.placed.replace("{amount}", money(r.totalCents, cur, lang)) });
      void load();
    } else setMsg({ ok: false, text: t.errors[r.error as keyof T["errors"]] ?? t.errors.unknown });
  };

  const statusLabel = (o: MyOrder) => (o.paid ? t.statusPaid : o.status === "placed" ? t.statusPlaced : o.status === "preparing" ? t.statusPreparing : t.statusServed);

  return (
    <section className="mt-6 rounded-3xl bg-white p-4 ring-1 ring-black/5" aria-labelledby="order-h">
      <button type="button" className="flex w-full items-center justify-between gap-2 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
        <h2 id="order-h" className="text-xl font-extrabold">🍵 {t.orderTitle}</h2>
        <span className="text-sm font-semibold text-purple">{open ? t.close : unpaid ? t.yourTab.replace("{amount}", money(unpaid, cur, lang)) : t.openMenu}</span>
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          {!data.user ? (
            <p className="rounded-2xl bg-orange/10 px-4 py-3 text-sm">
              {t.loginToOrder}{" "}
              <Link className="font-bold text-purple underline" href={`/${lang}/account/login?next=${encodeURIComponent(`/${lang}/t/${code}`)}`}>{t.login}</Link>
            </p>
          ) : !data.user.verified ? (
            <p className="rounded-2xl bg-orange/10 px-4 py-3 text-sm">{t.errors.verifyFirst}</p>
          ) : null}

          {data.menu.categories.map((c) => (
            <div key={c.id}>
              <h3 className="mb-1 font-extrabold">{c.name}</h3>
              <ul className="divide-y divide-black/5">
                {c.items.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block font-semibold">{i.name}</span>
                      {i.description && <span className="block text-xs text-muted">{i.description}</span>}
                      <span className="text-sm tabular-nums">{money(i.priceCents, cur, lang)}</span>
                    </span>
                    {data.user?.verified && (
                      <span className="flex shrink-0 items-center gap-2">
                        {(cart[i.id] ?? 0) > 0 && (
                          <>
                            <button type="button" className="h-10 w-10 rounded-full text-xl font-bold ring-1 ring-black/10" onClick={() => add(i.id, -1)} aria-label={`${t.less}: ${i.name}`}>−</button>
                            <span className="w-5 text-center font-bold tabular-nums" aria-live="polite">{cart[i.id]}</span>
                          </>
                        )}
                        <button type="button" className="h-10 w-10 rounded-full bg-orange text-xl font-bold text-navy" onClick={() => add(i.id, 1)} aria-label={`${t.more}: ${i.name}`}>+</button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {lines.length > 0 && (
            <div className="sticky bottom-0 -mx-4 space-y-2 border-t border-black/5 bg-white/95 px-4 py-3 backdrop-blur">
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder={t.notePlaceholder} className="block min-h-11 w-full rounded-xl border border-black/15 px-3 text-sm" aria-label={t.note} />
              <button type="button" disabled={busy} onClick={() => void submit()} className="min-h-14 w-full rounded-2xl bg-purple px-5 text-lg font-bold text-white disabled:opacity-60">
                {busy ? t.sending : t.placeOrder.replace("{amount}", money(total, cur, lang))}
              </button>
              <p className="text-xs text-muted">{t.payAtCounter}</p>
            </div>
          )}
          {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-2xl px-4 py-3 text-sm font-semibold ${msg.ok ? "bg-green-50 text-green-900" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}

          {openOrders.length > 0 && (
            <div>
              <h3 className="mb-1 font-extrabold">{t.myOrders}</h3>
              <ul className="space-y-2 text-sm">
                {openOrders.map((o) => (
                  <li key={o.id} className="rounded-2xl bg-black/5 px-3 py-2">
                    <div className="flex justify-between gap-2">
                      <span className="font-bold">{statusLabel(o)}</span>
                      <span className="tabular-nums">{money(o.totalCents, cur, lang)}</span>
                    </div>
                    <span className="text-muted">{o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</span>
                  </li>
                ))}
              </ul>
              {unpaid > 0 && <p className="mt-2 font-bold">{t.toPay.replace("{amount}", money(unpaid, cur, lang))}</p>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
