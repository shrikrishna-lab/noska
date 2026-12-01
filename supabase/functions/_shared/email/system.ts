/**
 * Noska Shared Email Design System (Deno & Browser / Edge-Function safe).
 *
 * Anti-slop checklist (required for every email):
 * 1. Monochrome first: paper (#f7f6f2), surface (#ffffff), near-black ink (#111110).
 *    No indigo, no purple, no blue buttons, no gradients, no coloured blobs.
 * 2. One idea per email: 3-second clarity — what happened, what to do, one black pill CTA.
 * 3. Real data shown like data: DataRows / LineItems / TicketStrip with tabular numerals
 *    and written-out dates ("1 Dec 2026"), never bare ISO strings.
 * 4. Plain headlines: no emoji in headlines, no filler sentences.
 * 5. Honest footer: Noska + what this email is + the one manage/unsubscribe link that fits.
 * 6. Dark-mode & 360px safe: explicit color-scheme + dark-mode overrides, no pure black/white.
 */

export const NOSKA_LOGO_URL = "https://www.noska.me/logo.png";

export function escEmail(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatEmailDate(value?: string | Date | null): string {
  if (!value) {
    return new Date().toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export interface DataRowItem {
  label: string;
  value: string;
}

export function renderDataRows(rows: DataRowItem[]): string {
  if (!rows.length) return "";
  const items = rows
    .map((r, i) => {
      const border = i < rows.length - 1 ? "border-bottom:1px solid #e5e3dc;" : "";
      return `<tr>
        <td style="padding:10px 0;${border}font-size:12px;line-height:1.5;color:#6b6963;width:42%;vertical-align:top;" class="noska-muted">${escEmail(r.label)}</td>
        <td style="padding:10px 0;${border}font-size:12px;line-height:1.5;color:#111110;font-weight:500;text-align:right;font-variant-numeric:tabular-nums;width:58%;vertical-align:top;" class="noska-ink">${escEmail(r.value)}</td>
      </tr>`;
    })
    .join("");
  return `<table width="100%" cellpadding="0" cellspacing="0" border="0" class="noska-surface-alt" style="background-color:#faf9f5;border:1px solid #e5e3dc;border-radius:12px;padding:4px 16px;margin:18px 0;">
    ${items}
  </table>`;
}

export interface LineItemRow {
  description: string;
  qty?: string;
  amount: string;
}

export function renderLineItems(
  items: LineItemRow[],
  totalValue: string,
  totalLabel = "Total",
): string {
  const rows = items
    .map(
      (item) => `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #e5e3dc;font-size:12px;color:#111110;" class="noska-ink">${escEmail(item.description)}</td>
        <td style="padding:10px 0;border-bottom:1px solid #e5e3dc;font-size:12px;color:#6b6963;text-align:right;font-variant-numeric:tabular-nums;" class="noska-muted">${escEmail(item.qty ?? "1")}</td>
        <td style="padding:10px 0;border-bottom:1px solid #e5e3dc;font-size:12px;color:#111110;font-weight:500;text-align:right;font-variant-numeric:tabular-nums;" class="noska-ink">${escEmail(item.amount)}</td>
      </tr>`,
    )
    .join("");

  return `<table width="100%" cellpadding="0" cellspacing="0" border="0" class="noska-surface-alt" style="background-color:#faf9f5;border:1px solid #e5e3dc;border-radius:12px;padding:12px 16px;margin:18px 0;">
    <tr>
      <th align="left" style="padding:0 0 8px 0;border-bottom:1px solid #e5e3dc;font-size:12px;font-weight:600;color:#6b6963;" class="noska-muted">Description</th>
      <th align="right" style="padding:0 0 8px 0;border-bottom:1px solid #e5e3dc;font-size:12px;font-weight:600;color:#6b6963;" class="noska-muted">Qty</th>
      <th align="right" style="padding:0 0 8px 0;border-bottom:1px solid #e5e3dc;font-size:12px;font-weight:600;color:#6b6963;" class="noska-muted">Amount</th>
    </tr>
    ${rows}
    <tr>
      <td colspan="2" style="padding:10px 0 0 0;font-size:12px;font-weight:600;color:#111110;" class="noska-ink">${escEmail(totalLabel)}</td>
      <td style="padding:10px 0 0 0;font-size:12px;font-weight:600;color:#111110;text-align:right;font-variant-numeric:tabular-nums;" class="noska-ink">${escEmail(totalValue)}</td>
    </tr>
  </table>`;
}

export function renderTicketStrip(
  label: string,
  value: string,
  metaRows?: DataRowItem[],
): string {
  const metaHtml =
    metaRows && metaRows.length > 0
      ? `<div style="border-top:1px dashed #e5e3dc;margin:16px 0 12px 0;" class="noska-hr"></div>
         <table width="100%" cellpadding="0" cellspacing="0" border="0">
           ${metaRows
             .map(
               (r) => `<tr>
                 <td style="padding:4px 0;font-size:12px;color:#6b6963;text-align:left;" class="noska-muted">${escEmail(r.label)}</td>
                 <td style="padding:4px 0;font-size:12px;color:#111110;font-weight:500;text-align:right;font-variant-numeric:tabular-nums;" class="noska-ink">${escEmail(r.value)}</td>
               </tr>`,
             )
             .join("")}
         </table>`
      : "";

  return `<div class="noska-surface-alt" style="background-color:#faf9f5;border:1px solid #e5e3dc;border-radius:12px;padding:20px 18px;margin:18px 0;text-align:center;">
    <p class="noska-muted" style="margin:0 0 8px 0;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#6b6963;">${escEmail(label)}</p>
    <p class="noska-ink" style="margin:0;font-size:26px;font-weight:600;letter-spacing:0.16em;line-height:1.2;color:#111110;font-variant-numeric:tabular-nums;">${escEmail(value)}</p>
    ${metaHtml}
  </div>`;
}

export function renderSecondaryBlock(
  title: string,
  body: string,
  linkLabel: string,
  linkUrl: string,
): string {
  return `<div class="noska-surface-alt" style="background-color:#faf9f5;border:1px solid #e5e3dc;border-radius:12px;padding:16px 18px;margin-top:22px;">
    <p class="noska-ink" style="margin:0 0 4px 0;font-size:14px;font-weight:600;color:#111110;">${escEmail(title)}</p>
    <p class="noska-muted" style="margin:0 0 8px 0;font-size:13px;line-height:1.5;color:#6b6963;">${escEmail(body)}</p>
    <a href="${escEmail(linkUrl)}" class="noska-ink" style="font-size:13px;font-weight:600;color:#111110;text-decoration:underline;">${escEmail(linkLabel)}</a>
  </div>`;
}

export interface EmailShellInput {
  preview?: string;
  eyebrow?: string;
  headline: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  ctaNote?: string;
  footerReason: string;
  footerLinkLabel?: string;
  footerLinkUrl?: string;
}

export function renderEmailShell(input: EmailShellInput): string {
  const preview = input.preview ? escEmail(input.preview) : escEmail(input.headline);
  const ctaHtml =
    input.ctaLabel && input.ctaUrl
      ? `<div style="margin:24px 0 ${input.ctaNote ? "10px" : "4px"} 0;">
           <a href="${escEmail(input.ctaUrl)}" class="noska-pill" style="display:inline-block;background-color:#111110;color:#ffffff;border-radius:9999px;padding:12px 24px;font-size:14px;font-weight:600;text-decoration:none;">${escEmail(input.ctaLabel)}</a>
         </div>`
      : "";
  const ctaNoteHtml = input.ctaNote
    ? `<p class="noska-muted" style="margin:6px 0 0 0;font-size:12px;line-height:1.5;color:#6b6963;">${escEmail(input.ctaNote)}</p>`
    : "";
  const footerLinkHtml =
    input.footerLinkLabel && input.footerLinkUrl
      ? ` <a href="${escEmail(input.footerLinkUrl)}" class="noska-muted" style="color:#6b6963;text-decoration:underline;">${escEmail(input.footerLinkLabel)}</a>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${escEmail(input.headline)}</title>
  <style>
    :root { color-scheme: light dark; supported-color-schemes: light dark; }
    @media (prefers-color-scheme: dark) {
      body, .noska-body { background-color: #111110 !important; color: #f4f3ef !important; }
      .noska-card { background-color: #191917 !important; border-color: #2c2b28 !important; }
      .noska-ink { color: #f4f3ef !important; }
      .noska-muted { color: #a3a098 !important; }
      .noska-surface-alt { background-color: #20201d !important; border-color: #2c2b28 !important; }
      .noska-hr { border-color: #2c2b28 !important; }
      .noska-pill { background-color: #f4f3ef !important; color: #111110 !important; }
    }
    @media only screen and (max-width: 480px) {
      .noska-container { padding: 16px 12px !important; }
      .noska-card { padding: 24px 20px !important; }
    }
  </style>
</head>
<body class="noska-body" style="margin:0;padding:0;background-color:#f7f6f2;color:#111110;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preview}</div>
  <table width="100%" cellpadding="0" cellspacing="0" border="0" class="noska-body" style="background-color:#f7f6f2;">
    <tr>
      <td align="center" class="noska-container" style="padding:32px 16px;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" class="noska-card" style="max-width:540px;background-color:#ffffff;border:1px solid #e5e3dc;border-radius:16px;">
          <tr>
            <td style="padding:36px 32px;">
              <table cellpadding="0" cellspacing="0" border="0" style="margin-bottom:24px;">
                <tr>
                  <td style="width:36px;vertical-align:middle;">
                    <img src="${NOSKA_LOGO_URL}" alt="Noska" width="28" height="28" style="display:block;border-radius:6px;" />
                  </td>
                  <td style="vertical-align:middle;">
                    <span class="noska-muted" style="font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#6b6963;">${escEmail(input.eyebrow ?? "Noska")}</span>
                  </td>
                </tr>
              </table>
              <h1 class="noska-ink" style="margin:0 0 14px 0;font-size:24px;font-weight:600;line-height:1.25;letter-spacing:-0.02em;color:#111110;">${escEmail(input.headline)}</h1>
              <div style="font-size:15px;line-height:1.6;color:#3d3c38;">
                ${input.bodyHtml}
              </div>
              ${ctaHtml}
              ${ctaNoteHtml}
              <div class="noska-hr" style="border-top:1px solid #e5e3dc;margin:28px 0 18px 0;"></div>
              <p class="noska-muted" style="margin:0;font-size:12px;line-height:1.5;color:#6b6963;">
                Noska — ${escEmail(input.footerReason)}${footerLinkHtml}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
