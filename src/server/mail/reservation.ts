import type { Locale } from "@/i18n/config";
import type { Mail } from "./index";

// Mails over reserveringen (bevestigd, aanvraag ontvangen, afgewezen, geannuleerd door de zaak).
export type ReservationMailKind = "confirmed" | "requested" | "declined" | "cancelled";

const T: Record<Locale, Record<ReservationMailKind, { subject: string; body: string }> & { button: string; footer: string }> = {
  nl: {
    confirmed: { subject: "Reservering bevestigd: {business}, {date} {time}", body: "Hoi {name}, je reservering bij {business} is bevestigd: {date} om {time}, {party} personen. Tot dan!" },
    requested: { subject: "Reservering aangevraagd: {business}, {date} {time}", body: "Hoi {name}, we hebben je aanvraag bij {business} ontvangen: {date} om {time}, {party} personen. De zaak bevestigt je reservering zo snel mogelijk; je krijgt dan weer een mail." },
    declined: { subject: "Reservering niet mogelijk: {business}, {date} {time}", body: "Hoi {name}, helaas kan {business} je reservering op {date} om {time} niet aannemen. Kies gerust een ander moment." },
    cancelled: { subject: "Reservering geannuleerd: {business}, {date} {time}", body: "Hoi {name}, {business} heeft je reservering op {date} om {time} geannuleerd. Neem bij vragen contact op met de zaak." },
    button: "Mijn reserveringen",
    footer: "Kun je niet komen? Annuleer dan via Mijn reserveringen, zodat een ander de tafel kan gebruiken.",
  },
  tr: {
    confirmed: { subject: "Rezervasyon onaylandı: {business}, {date} {time}", body: "Merhaba {name}, {business} rezervasyonun onaylandı: {date} saat {time}, {party} kişi. Görüşmek üzere!" },
    requested: { subject: "Rezervasyon talebi: {business}, {date} {time}", body: "Merhaba {name}, {business} için talebini aldık: {date} saat {time}, {party} kişi. İşletme en kısa sürede onaylayacak; o zaman yeni bir e-posta alacaksın." },
    declined: { subject: "Rezervasyon mümkün değil: {business}, {date} {time}", body: "Merhaba {name}, maalesef {business} {date} saat {time} için rezervasyonunu kabul edemiyor. Başka bir zaman seçebilirsin." },
    cancelled: { subject: "Rezervasyon iptal edildi: {business}, {date} {time}", body: "Merhaba {name}, {business} {date} saat {time} rezervasyonunu iptal etti. Sorun için işletmeyle iletişime geç." },
    button: "Rezervasyonlarım",
    footer: "Gelemeyecek misin? Masayı başkası kullanabilsin diye Rezervasyonlarım'dan iptal et.",
  },
  en: {
    confirmed: { subject: "Reservation confirmed: {business}, {date} {time}", body: "Hi {name}, your reservation at {business} is confirmed: {date} at {time}, {party} people. See you then!" },
    requested: { subject: "Reservation requested: {business}, {date} {time}", body: "Hi {name}, we received your request at {business}: {date} at {time}, {party} people. The venue will confirm as soon as possible; you'll get another email then." },
    declined: { subject: "Reservation not possible: {business}, {date} {time}", body: "Hi {name}, unfortunately {business} can't accept your reservation on {date} at {time}. Feel free to pick another time." },
    cancelled: { subject: "Reservation cancelled: {business}, {date} {time}", body: "Hi {name}, {business} has cancelled your reservation on {date} at {time}. Contact the venue if you have questions." },
    button: "My reservations",
    footer: "Can't make it? Cancel via My reservations so someone else can use the table.",
  },
  de: {
    confirmed: { subject: "Reservierung bestätigt: {business}, {date} {time}", body: "Hallo {name}, deine Reservierung bei {business} ist bestätigt: {date} um {time}, {party} Personen. Bis dann!" },
    requested: { subject: "Reservierung angefragt: {business}, {date} {time}", body: "Hallo {name}, wir haben deine Anfrage bei {business} erhalten: {date} um {time}, {party} Personen. Das Lokal bestätigt so schnell wie möglich; dann bekommst du eine weitere E-Mail." },
    declined: { subject: "Reservierung nicht möglich: {business}, {date} {time}", body: "Hallo {name}, leider kann {business} deine Reservierung am {date} um {time} nicht annehmen. Wähle gern eine andere Zeit." },
    cancelled: { subject: "Reservierung storniert: {business}, {date} {time}", body: "Hallo {name}, {business} hat deine Reservierung am {date} um {time} storniert. Bei Fragen wende dich an das Lokal." },
    button: "Meine Reservierungen",
    footer: "Du kannst nicht kommen? Storniere über Meine Reservierungen, damit jemand anderes den Tisch nutzen kann.",
  },
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function buildReservationMail(kind: ReservationMailKind, locale: Locale, to: string, v: Record<"name" | "business" | "date" | "time" | "party" | "link", string>): Mail {
  const t = T[locale];
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (m, k: string) => (v as Record<string, string>)[k] ?? m);
  const body = fill(t[kind].body);
  const html = `<!doctype html><html><body style="margin:0;background:#f5f6fa;font-family:Arial,sans-serif;color:#12153d">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="100%" style="max-width:520px;background:#ffffff;border-radius:16px" cellpadding="0" cellspacing="0"><tr><td style="padding:32px">
<p style="margin:0 0 8px;font-size:20px;font-weight:bold">OQTime · ${esc(v.business)}</p>
<p style="font-size:16px;line-height:1.5">${esc(body)}</p>
<p style="margin:28px 0"><a href="${esc(v.link)}" style="background:#ff8a1f;color:#12153d;text-decoration:none;font-weight:bold;padding:14px 22px;border-radius:12px;display:inline-block">${esc(t.button)}</a></p>
<p style="font-size:13px;color:#5b5f7a;line-height:1.5">${esc(t.footer)}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { to, subject: fill(t[kind].subject), text: `${body}\n\n${t.button}: ${v.link}\n\n${t.footer}\n\nOQTime`, html };
}
