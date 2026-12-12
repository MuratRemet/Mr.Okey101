import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

// E-mail versturen via SMTP. Instellingen staan in omgevingsvariabelen (zie .env.example):
// SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM. Voor Gmail: smtp.gmail.com, poort 465, app-wachtwoord.

export function isMailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
}

// Waarden opschonen: Google toont het app-wachtwoord met spaties ("abcd efgh ijkl mnop"); die halen we weg.
const env = (k: string) => (process.env[k] ?? "").trim();
const smtpPass = () => env("SMTP_PASS").replace(/\s+/g, "");
const smtpPort = () => Number(env("SMTP_PORT") || 465);
const mailFrom = () => env("MAIL_FROM") || `OQTime <${env("SMTP_USER")}>`;

let transporter: Transporter | null = null;
function getTransporter(): Transporter {
  if (!transporter) {
    const port = smtpPort();
    transporter = nodemailer.createTransport({
      host: env("SMTP_HOST"),
      port,
      secure: port === 465,
      auth: { user: env("SMTP_USER"), pass: smtpPass() },
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
    });
  }
  return transporter;
}

/** Instellingen zonder het wachtwoord zelf: voor de beheerpagina. */
export function mailSettingsSummary() {
  return {
    configured: isMailConfigured(),
    host: env("SMTP_HOST"),
    port: smtpPort(),
    user: env("SMTP_USER"),
    from: mailFrom(),
    passLength: smtpPass().length,
  };
}

export type MailErrorKind = "auth" | "connection" | "notConfigured" | "other";

/** Stuurt een testmail en geeft bij een fout de melding terug (zonder wachtwoord). */
export async function sendTestMail(to: string): Promise<{ ok: true } | { ok: false; kind: MailErrorKind; message: string }> {
  if (!isMailConfigured()) return { ok: false, kind: "notConfigured", message: "SMTP_HOST / SMTP_USER / SMTP_PASS ontbreken" };
  try {
    await getTransporter().sendMail({
      from: mailFrom(),
      to,
      subject: "OQTime testmail",
      text: "Deze testmail laat zien dat het versturen van e-mail werkt.",
      html: "<p>Deze testmail laat zien dat het versturen van e-mail werkt. ✓</p>",
    });
    return { ok: true };
  } catch (error) {
    const e = error as { code?: string; message?: string };
    const message = (e.message ?? String(error)).replaceAll(smtpPass() || "\u0000", "***").slice(0, 300);
    console.error("[mail] Testmail mislukt:", message);
    const kind: MailErrorKind = e.code === "EAUTH" ? "auth" : ["ETIMEDOUT", "ECONNECTION", "ESOCKET", "EDNS", "ECONNREFUSED"].includes(e.code ?? "") ? "connection" : "other";
    return { ok: false, kind, message };
  }
}

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Verstuurt een mail. Geeft false terug als het niet lukte; de fout staat dan in de serverlog. */
export async function sendMail(mail: Mail): Promise<boolean> {
  if (!isMailConfigured()) {
    // Zonder mailinstellingen: alleen in ontwikkeling de inhoud tonen, zodat je de link kunt testen.
    if (process.env.NODE_ENV !== "production") console.log(`[mail] (niet verstuurd) aan ${mail.to}: ${mail.subject}\n${mail.text}`);
    else console.warn("[mail] Mail is niet ingesteld (SMTP_*): bericht niet verstuurd.");
    return false;
  }
  try {
    await getTransporter().sendMail({
      from: mailFrom(),
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
    return true;
  } catch (error) {
    console.error("[mail] Versturen mislukt:", error instanceof Error ? error.message : error);
    return false;
  }
}
