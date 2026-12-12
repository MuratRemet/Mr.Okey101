import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

// E-mail versturen via SMTP. Instellingen staan in omgevingsvariabelen (zie .env.example):
// SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM. Voor Gmail: smtp.gmail.com, poort 465, app-wachtwoord.

export function isMailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

let transporter: Transporter | null = null;
function getTransporter(): Transporter {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT ?? 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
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
      from: process.env.MAIL_FROM ?? `OQTime <${process.env.SMTP_USER}>`,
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
