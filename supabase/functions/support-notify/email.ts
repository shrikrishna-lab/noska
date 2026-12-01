/**
 * Pure email builders for support notifications (no imports — unit-testable
 * from the web test suite by importing this file directly).
 */

import { renderEmailShell, renderDataRows, escEmail } from "../_shared/email/system.ts";

export interface TicketConfirmDetails {
  ticket_number: string;
  user_name: string;
  subject: string;
}

export interface AdminReplyDetails {
  ticket_number: string;
  user_name: string;
  subject: string;
  admin_name: string;
  reply_excerpt: string;
}

export function buildTicketConfirmEmail(t: TicketConfirmDetails): {
  subject: string;
  html: string;
  text: string;
} {
  const subject = `Your Noska support ticket ${t.ticket_number} is queued`;
  const html = renderEmailShell({
    preview: `Ticket ${t.ticket_number} received`,
    eyebrow: "Support",
    headline: `Ticket ${t.ticket_number} received`,
    bodyHtml: `<p style="margin:0 0 14px 0;">Hi ${escEmail(t.user_name)}, we've queued your request and our support team will reply shortly.</p>
      ${renderDataRows([
        { label: "Reference", value: t.ticket_number },
        { label: "Subject", value: t.subject },
        { label: "Typical response", value: "4-24 hours" },
      ])}`,
    ctaLabel: "Track ticket",
    ctaUrl: `https://www.noska.me/support?ticket=${encodeURIComponent(t.ticket_number)}`,
    footerReason: "Noska Help Desk — replies to this email are not monitored. Reply inside your ticket thread.",
  });
  const text =
    `Hi ${t.user_name},\n\nWe've queued your Noska support request (${t.ticket_number}, "${t.subject}"). ` +
    `The support team will pick it up shortly (usually within 4-24 hours).\n\n` +
    `— Noska Help Desk`;
  return { subject, html, text };
}

export function buildAdminReplyEmail(t: AdminReplyDetails): {
  subject: string;
  html: string;
  text: string;
} {
  const subject = `Support replied to your ticket ${t.ticket_number}`;
  const html = renderEmailShell({
    preview: `${t.admin_name} replied on ${t.ticket_number}`,
    eyebrow: "Support reply",
    headline: `New reply on ${t.ticket_number}`,
    bodyHtml: `<p style="margin:0 0 14px 0;">Hi ${escEmail(t.user_name)}, ${escEmail(t.admin_name)} from support replied to your request.</p>
      ${renderDataRows([
        { label: "Reference", value: t.ticket_number },
        { label: "Subject", value: t.subject },
        { label: "Replied by", value: t.admin_name },
      ])}
      <div class="noska-surface-alt" style="margin:16px 0;padding:14px 16px;border-left:3px solid #111110;background-color:#faf9f5;border-radius:0 10px 10px 0;font-size:14px;line-height:1.6;">
        ${escEmail(t.reply_excerpt)}
      </div>`,
    ctaLabel: "Open ticket thread",
    ctaUrl: `https://www.noska.me/support?ticket=${encodeURIComponent(t.ticket_number)}`,
    footerReason: "Noska Help Desk — replies to this email are not monitored. Reply inside your ticket thread.",
  });
  const text =
    `Hi ${t.user_name},\n\n${t.admin_name} from support replied to "${t.subject}" (${t.ticket_number}):\n\n` +
    `${t.reply_excerpt}\n\nOpen your ticket thread to respond.\n\n— Noska Help Desk`;
  return { subject, html, text };
}

/** Keep notification emails readable — cut long replies with an ellipsis. */
export function excerpt(message: string, max = 300): string {
  const clean = message.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}
