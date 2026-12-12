import type { Locale } from "@/i18n/config";
import type { Mail } from "./index";

// E-mailteksten per taal. Bewust eenvoudig: werkt in elke mailapp, ook zonder afbeeldingen.

type Kind = "verify" | "reset";

const texts: Record<Locale, Record<Kind, { subject: string; intro: string; button: string; outro: string }>> = {
  nl: {
    verify: {
      subject: "Bevestig je e-mailadres voor OQTime",
      intro: "Welkom bij OQTime, {name}! Bevestig je e-mailadres met de knop hieronder. De link is 24 uur geldig.",
      button: "E-mailadres bevestigen",
      outro: "Heb je geen account aangemaakt? Dan kun je deze mail negeren.",
    },
    reset: {
      subject: "Nieuw wachtwoord voor OQTime",
      intro: "Hoi {name}, je hebt gevraagd om een nieuw wachtwoord. Kies een nieuw wachtwoord met de knop hieronder. De link is 1 uur geldig.",
      button: "Nieuw wachtwoord kiezen",
      outro: "Heb je dit niet gevraagd? Dan kun je deze mail negeren; je wachtwoord blijft hetzelfde.",
    },
  },
  tr: {
    verify: {
      subject: "OQTime için e-posta adresini doğrula",
      intro: "OQTime'a hoş geldin, {name}! Aşağıdaki düğmeyle e-posta adresini doğrula. Bağlantı 24 saat geçerlidir.",
      button: "E-posta adresini doğrula",
      outro: "Hesap oluşturmadıysan bu e-postayı yok sayabilirsin.",
    },
    reset: {
      subject: "OQTime için yeni şifre",
      intro: "Merhaba {name}, yeni bir şifre istedin. Aşağıdaki düğmeyle yeni şifreni belirle. Bağlantı 1 saat geçerlidir.",
      button: "Yeni şifre belirle",
      outro: "Bunu sen istemediysen bu e-postayı yok sayabilirsin; şifren değişmez.",
    },
  },
  en: {
    verify: {
      subject: "Confirm your email address for OQTime",
      intro: "Welcome to OQTime, {name}! Confirm your email address with the button below. The link is valid for 24 hours.",
      button: "Confirm email address",
      outro: "Didn't create an account? You can ignore this email.",
    },
    reset: {
      subject: "New password for OQTime",
      intro: "Hi {name}, you asked for a new password. Choose a new password with the button below. The link is valid for 1 hour.",
      button: "Choose new password",
      outro: "Didn't ask for this? You can ignore this email; your password stays the same.",
    },
  },
};

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function buildMail(kind: Kind, locale: Locale, to: string, name: string, link: string): Mail {
  const t = texts[locale][kind];
  const intro = t.intro.replace("{name}", name);
  const text = `${intro}\n\n${t.button}: ${link}\n\n${t.outro}\n\nOQTime`;
  const html = `<!doctype html><html><body style="margin:0;background:#f5f6fa;font-family:Arial,sans-serif;color:#12153d">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="100%" style="max-width:520px;background:#ffffff;border-radius:16px" cellpadding="0" cellspacing="0"><tr><td style="padding:32px">
<p style="margin:0 0 8px;font-size:20px;font-weight:bold">OQTime</p>
<p style="font-size:16px;line-height:1.5">${escapeHtml(intro)}</p>
<p style="margin:28px 0"><a href="${escapeHtml(link)}" style="background:#ff8a1f;color:#12153d;text-decoration:none;font-weight:bold;padding:14px 22px;border-radius:12px;display:inline-block">${escapeHtml(t.button)}</a></p>
<p style="font-size:13px;color:#5b5f7a;line-height:1.5">${escapeHtml(t.outro)}</p>
<p style="font-size:12px;color:#5b5f7a;word-break:break-all">${escapeHtml(link)}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { to, subject: t.subject, text, html };
}
