/**
 * Mailtrap üzerinden e-posta gönderimi. MAILTRAP_API_TOKEN ayarlanmamışsa
 * gönderim sessizce atlanır — buyback bildirimleri ve kurumsal teklif
 * e-postaları bu durumda "simulated" olarak işaretlenir, hata fırlatmaz.
 */

import nodemailer from "nodemailer";
import { MailtrapTransport } from "mailtrap";

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;

export function isMailEnabled(): boolean {
  return Boolean(process.env.MAILTRAP_API_TOKEN);
}

function getTransport() {
  if (transport) return transport;
  const token = process.env.MAILTRAP_API_TOKEN;
  if (!token) throw new Error("MAILTRAP_API_TOKEN env eksik");
  transport = nodemailer.createTransport(MailtrapTransport({ token }));
  return transport;
}

export function getMailFrom() {
  return {
    address: process.env.MAIL_FROM_ADDRESS ?? "hello@demomailtrap.co",
    name: process.env.MAIL_FROM_NAME ?? "VibeGSM",
  };
}

export interface SendMailInput {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  /** Mailtrap panelindeki e-posta günlüklerinde gruplamak için. */
  category?: string;
  attachments?: Array<{ filename: string; content: Buffer | string; contentType?: string }>;
}

export async function sendMail(input: SendMailInput) {
  const t = getTransport();
  return t.sendMail({
    from: getMailFrom(),
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
    category: input.category,
    attachments: input.attachments,
  } as any);
}
