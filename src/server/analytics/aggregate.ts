// Bedrijfscijfers voor de zaak: puur rekenwerk (omzet, producten, drukte, reserveringen, sparen). Goed testbaar.
import { addDays, utcToLocal } from "../reservations/slots";

export interface BillRow { createdAt: Date; totalCents: number }
export interface OrderRow { createdAt: Date; totalCents: number; status: string }
export interface ItemRow { name: string; quantity: number; unitPriceCents: number; cancelled: boolean }
export interface ResRow { startAt: Date; status: string; partySize: number; source: string }
export interface LedgerRow { points: number; reason: string; userId: string }
export interface GameRow { startedAt: Date }

export type Bucket = "day" | "week" | "month";
export const bucketFor = (days: number): Bucket => (days <= 31 ? "day" : days <= 120 ? "week" : "month");

/** Sleutel van de periode waarin een lokale datum valt. Week = maandag van die week. */
export function bucketKey(date: string, b: Bucket): string {
  if (b === "day") return date;
  if (b === "month") return date.slice(0, 7);
  const [y, m, d] = date.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
  return addDays(date, 1 - wd);
}

/** Alle periodes van `from` t/m `to` (lokale datums), in volgorde. */
export function bucketsBetween(from: string, to: string, b: Bucket): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const k = bucketKey(d, b);
    if (out[out.length - 1] !== k) out.push(k);
  }
  return out;
}

export interface Analytics {
  bucket: Bucket;
  labels: string[];
  revenue: { totalCents: number; bills: number; avgBillCents: number; series: number[]; byHour: number[]; byWeekday: number[] };
  orders: { count: number; cancelled: number; avgOrderCents: number };
  topItems: { name: string; quantity: number; revenueCents: number }[];
  reservations: { total: number; guests: number; byStatus: Record<string, number>; noShowRate: number; onlineShare: number; series: number[] };
  games: { series: number[] };
  loyalty: { issued: number; redeemed: number; activeMembers: number };
}

export function buildAnalytics(
  input: { bills: BillRow[]; orders: OrderRow[]; items: ItemRow[]; reservations: ResRow[]; ledger: LedgerRow[]; games: GameRow[] },
  tz: string,
  days: number,
  now = new Date(),
): Analytics {
  const b = bucketFor(days);
  const to = utcToLocal(now, tz).date;
  const from = addDays(to, -(days - 1));
  const labels = bucketsBetween(from, to, b);
  const idx = new Map(labels.map((l, i) => [l, i]));
  const series = () => labels.map(() => 0);
  const local = (d: Date) => utcToLocal(d, tz);
  const pos = (d: Date) => idx.get(bucketKey(local(d).date, b));

  const rev = series(), byHour = Array(24).fill(0), byWeekday = Array(7).fill(0);
  let total = 0;
  for (const x of input.bills) {
    total += x.totalCents;
    const i = pos(x.createdAt);
    if (i !== undefined) rev[i] += x.totalCents;
    const l = local(x.createdAt);
    byHour[Number(l.time.slice(0, 2))] += x.totalCents;
    const [y, m, d] = l.date.split("-").map(Number);
    byWeekday[(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7] += x.totalCents; // maandag eerst
  }
  const valid = input.orders.filter((o) => o.status !== "cancelled");
  const itemMap = new Map<string, { name: string; quantity: number; revenueCents: number }>();
  for (const it of input.items) {
    if (it.cancelled) continue;
    const k = it.name.trim().toLowerCase();
    const e = itemMap.get(k) ?? { name: it.name.trim(), quantity: 0, revenueCents: 0 };
    e.quantity += it.quantity;
    e.revenueCents += it.quantity * it.unitPriceCents;
    itemMap.set(k, e);
  }
  const byStatus: Record<string, number> = {};
  const resSeries = series();
  let guests = 0, online = 0;
  for (const r of input.reservations) {
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    if (r.status === "confirmed" || r.status === "seated") guests += r.partySize;
    if (r.source === "online") online++;
    const i = pos(r.startAt);
    if (i !== undefined) resSeries[i]++;
  }
  const decided = (byStatus.seated ?? 0) + (byStatus.no_show ?? 0);
  const gamesSeries = series();
  for (const g of input.games) {
    const i = pos(g.startedAt);
    if (i !== undefined) gamesSeries[i]++;
  }
  return {
    bucket: b,
    labels,
    revenue: { totalCents: total, bills: input.bills.length, avgBillCents: input.bills.length ? Math.round(total / input.bills.length) : 0, series: rev, byHour, byWeekday },
    orders: { count: valid.length, cancelled: input.orders.length - valid.length, avgOrderCents: valid.length ? Math.round(valid.reduce((s, o) => s + o.totalCents, 0) / valid.length) : 0 },
    topItems: [...itemMap.values()].sort((a, c) => c.quantity - a.quantity || c.revenueCents - a.revenueCents).slice(0, 10),
    reservations: {
      total: input.reservations.length,
      guests,
      byStatus,
      noShowRate: decided ? Math.round(((byStatus.no_show ?? 0) / decided) * 100) : 0,
      onlineShare: input.reservations.length ? Math.round((online / input.reservations.length) * 100) : 0,
      series: resSeries,
    },
    games: { series: gamesSeries },
    loyalty: {
      issued: input.ledger.filter((l) => l.points > 0).reduce((s, l) => s + l.points, 0),
      redeemed: -input.ledger.filter((l) => l.reason === "redeem").reduce((s, l) => s + l.points, 0),
      activeMembers: new Set(input.ledger.map((l) => l.userId)).size,
    },
  };
}

/** CSV (puntkomma, Excel-vriendelijk) met één regel per periode. */
export function analyticsCsv(a: Analytics, head: string[]): string {
  const rows = a.labels.map((l, i) => [l, (a.revenue.series[i] / 100).toFixed(2), String(a.games.series[i]), String(a.reservations.series[i])]);
  return "﻿" + [head, ...rows].map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\r\n");
}
