import type { EmailBlockType } from "@/lib/types";

export interface BlockDefinition {
  type: EmailBlockType;
  label: string;
  icon: string;
  defaultContent: Record<string, unknown>;
  fields: BlockField[];
}

export interface BlockField {
  key: string;
  label: string;
  type: "text" | "textarea" | "color" | "url" | "image" | "number" | "select" | "boolean";
  options?: { value: string; label: string }[];
  defaultValue?: unknown;
}

export const BLOCK_DEFINITIONS: BlockDefinition[] = [
  {
    type: "logo",
    label: "Logo",
    icon: "🖼",
    defaultContent: { image_url: "https://www.noska.me/logo.png", alt_text: "Noska", max_width: 28, alignment: "left", eyebrow: "Noska" },
    fields: [
      { key: "image_url", label: "Image URL", type: "url", defaultValue: "https://www.noska.me/logo.png" },
      { key: "alt_text", label: "Alt Text", type: "text", defaultValue: "Noska" },
      { key: "eyebrow", label: "Eyebrow Label", type: "text", defaultValue: "Noska" },
      { key: "max_width", label: "Max Width (px)", type: "number", defaultValue: 28 },
      { key: "alignment", label: "Alignment", type: "select", options: [
        { value: "left", label: "Left" }, { value: "center", label: "Center" }, { value: "right", label: "Right" },
      ], defaultValue: "left" },
    ],
  },
  {
    type: "hero",
    label: "Hero Image",
    icon: "📸",
    defaultContent: { image_url: "", alt_text: "Hero", full_width: true },
    fields: [
      { key: "image_url", label: "Image URL", type: "url" },
      { key: "alt_text", label: "Alt Text", type: "text", defaultValue: "Hero" },
      { key: "full_width", label: "Full Width", type: "boolean", defaultValue: true },
    ],
  },
  {
    type: "heading",
    label: "Heading",
    icon: "H",
    defaultContent: { text: "Your heading here", level: "h1", color: "#111110", align: "left" },
    fields: [
      { key: "text", label: "Text", type: "text" },
      { key: "level", label: "Size", type: "select", options: [
        { value: "h1", label: "H1" }, { value: "h2", label: "H2" }, { value: "h3", label: "H3" },
      ], defaultValue: "h1" },
      { key: "color", label: "Color", type: "color", defaultValue: "#111110" },
      { key: "align", label: "Alignment", type: "select", options: [
        { value: "left", label: "Left" }, { value: "center", label: "Center" }, { value: "right", label: "Right" },
      ], defaultValue: "left" },
    ],
  },
  {
    type: "paragraph",
    label: "Paragraph",
    icon: "¶",
    defaultContent: { text: "Your paragraph text here.", color: "#3d3c38", font_size: 15 },
    fields: [
      { key: "text", label: "Text", type: "textarea" },
      { key: "color", label: "Color", type: "color", defaultValue: "#3d3c38" },
      { key: "font_size", label: "Font Size (px)", type: "number", defaultValue: 15 },
    ],
  },
  {
    type: "button",
    label: "Button",
    icon: "🔘",
    defaultContent: { text: "Open Noska", url: "https://noska.me", bg_color: "#111110", text_color: "#ffffff", border_radius: 9999, full_width: false },
    fields: [
      { key: "text", label: "Button Text", type: "text" },
      { key: "url", label: "Link URL", type: "url" },
      { key: "bg_color", label: "Background Color", type: "color", defaultValue: "#111110" },
      { key: "text_color", label: "Text Color", type: "color", defaultValue: "#ffffff" },
      { key: "border_radius", label: "Border Radius", type: "number", defaultValue: 9999 },
      { key: "full_width", label: "Full Width", type: "boolean", defaultValue: false },
    ],
  },
  {
    type: "divider",
    label: "Divider",
    icon: "—",
    defaultContent: { color: "#e5e3dc", thickness: 1, spacing: 24 },
    fields: [
      { key: "color", label: "Color", type: "color", defaultValue: "#e5e3dc" },
      { key: "thickness", label: "Thickness (px)", type: "number", defaultValue: 1 },
      { key: "spacing", label: "Spacing (px)", type: "number", defaultValue: 24 },
    ],
  },
  {
    type: "spacer",
    label: "Spacer",
    icon: "␣",
    defaultContent: { height: 20 },
    fields: [
      { key: "height", label: "Height (px)", type: "number", defaultValue: 20 },
    ],
  },
  {
    type: "feature_grid",
    label: "Feature Grid",
    icon: "⊞",
    defaultContent: { columns: 2, items: [{ icon: "✨", title: "Feature 1", desc: "Description" }, { icon: "🚀", title: "Feature 2", desc: "Description" }] },
    fields: [
      { key: "columns", label: "Columns", type: "select", options: [
        { value: "1", label: "1" }, { value: "2", label: "2" }, { value: "3", label: "3" },
      ], defaultValue: "2" },
    ],
  },
  {
    type: "card",
    label: "Card",
    icon: "🃏",
    defaultContent: { title: "Card Title", description: "Card description", image_url: "", button_text: "", button_url: "" },
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "description", label: "Description", type: "textarea" },
      { key: "image_url", label: "Image URL", type: "url" },
      { key: "button_text", label: "Button Text", type: "text" },
      { key: "button_url", label: "Button URL", type: "url" },
    ],
  },
  {
    type: "testimonial",
    label: "Testimonial",
    icon: "💬",
    defaultContent: { quote: "Amazing product!", author: "John Doe", role: "CEO, Company", avatar_url: "" },
    fields: [
      { key: "quote", label: "Quote", type: "textarea" },
      { key: "author", label: "Author", type: "text" },
      { key: "role", label: "Role", type: "text" },
      { key: "avatar_url", label: "Avatar URL", type: "url" },
    ],
  },
  {
    type: "faq",
    label: "FAQ",
    icon: "❓",
    defaultContent: { question: "What is Noska?", answer: "Noska is a modern collaboration platform." },
    fields: [
      { key: "question", label: "Question", type: "text" },
      { key: "answer", label: "Answer", type: "textarea" },
    ],
  },
  {
    type: "countdown",
    label: "Countdown",
    icon: "⏱",
    defaultContent: { target_date: "", label: "Launching in", bg_color: "#f3f4f6", text_color: "#1f2937" },
    fields: [
      { key: "target_date", label: "Target Date", type: "text" },
      { key: "label", label: "Label", type: "text", defaultValue: "Launching in" },
      { key: "bg_color", label: "Background Color", type: "color", defaultValue: "#f3f4f6" },
      { key: "text_color", label: "Text Color", type: "color", defaultValue: "#1f2937" },
    ],
  },
  {
    type: "referral_card",
    label: "Referral Card",
    icon: "🔗",
    defaultContent: { headline: "Share with friends", body: "Invite friends and earn rewards!", link_label: "Copy Referral Link", bg_color: "#fef3c7" },
    fields: [
      { key: "headline", label: "Headline", type: "text" },
      { key: "body", label: "Body", type: "textarea" },
      { key: "link_label", label: "Link Label", type: "text" },
      { key: "bg_color", label: "Background Color", type: "color", defaultValue: "#fef3c7" },
    ],
  },
  {
    type: "social_links",
    label: "Social Links",
    icon: "🔗",
    defaultContent: { show_twitter: true, show_github: true, show_discord: false, show_linkedin: false },
    fields: [
      { key: "show_twitter", label: "Show Twitter", type: "boolean", defaultValue: true },
      { key: "show_github", label: "Show GitHub", type: "boolean", defaultValue: true },
      { key: "show_discord", label: "Show Discord", type: "boolean", defaultValue: false },
      { key: "show_linkedin", label: "Show LinkedIn", type: "boolean", defaultValue: false },
    ],
  },
  {
    type: "footer",
    label: "Footer",
    icon: "📋",
    defaultContent: { text: "© 2026 Noska. All rights reserved.", show_unsubscribe: true, bg_color: "#f9fafb" },
    fields: [
      { key: "text", label: "Footer Text", type: "text" },
      { key: "show_unsubscribe", label: "Show Unsubscribe Link", type: "boolean", defaultValue: true },
      { key: "bg_color", label: "Background Color", type: "color", defaultValue: "#f9fafb" },
    ],
  },
  {
    type: "signature",
    label: "Signature",
    icon: "✍",
    defaultContent: { name: "The Noska Team", title: "", email: "hello@noska.me", avatar_url: "" },
    fields: [
      { key: "name", label: "Name", type: "text" },
      { key: "title", label: "Title", type: "text" },
      { key: "email", label: "Email", type: "text" },
      { key: "avatar_url", label: "Avatar URL", type: "url" },
    ],
  },
];

export function getBlockDefinition(type: EmailBlockType): BlockDefinition | undefined {
  return BLOCK_DEFINITIONS.find((b) => b.type === type);
}

export function blocksToHtml(blocks: Array<{ type: EmailBlockType; content: Record<string, unknown> }>, branding?: { primary_color?: string; secondary_color?: string; accent_color?: string; company_name?: string; footer_text?: string; logo_url?: string }): string {
  const primary = branding?.primary_color && branding.primary_color !== "#6366f1" ? branding.primary_color : "#111110";
  const secondary = branding?.secondary_color ?? "#6b6963";
  const accent = branding?.accent_color ?? "#111110";
  const company = branding?.company_name ?? "Noska";
  const footer = branding?.footer_text ?? "Noska — Sent from your workspace.";
  const logoUrl = branding?.logo_url || "https://www.noska.me/logo.png";

  const renderedBlocks = blocks.map((block) => renderBlock(block, { primary, secondary, accent, company, footer, logoUrl })).join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${esc(company)}</title>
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
      .noska-card-pad { padding: 24px 20px !important; }
    }
  </style>
</head>
<body class="noska-body" style="margin:0;padding:0;background-color:#f7f6f2;color:#111110;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="noska-body" style="background-color:#f7f6f2;">
    <tr>
      <td align="center" class="noska-container" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="noska-card" style="max-width:540px;background-color:#ffffff;border:1px solid #e5e3dc;border-radius:16px;">
          <tr>
            <td class="noska-card-pad" style="padding:36px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${renderedBlocks}
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderBlock(block: { type: EmailBlockType; content: Record<string, unknown> }, theme: Record<string, string | undefined>): string {
  const c = block.content;
  switch (block.type) {
    case "logo": {
      const src = (c.image_url as string) || theme.logoUrl || "https://www.noska.me/logo.png";
      const eyebrow = (c.eyebrow as string) || theme.company || "Noska";
      const width = Number(c.max_width) > 0 && Number(c.max_width) <= 64 ? Number(c.max_width) : 28;
      return `<tr><td style="padding:0 0 24px 0;">
        <table cellpadding="0" cellspacing="0" border="0" style="${c.alignment === "center" ? "margin:0 auto;" : ""}">
          <tr>
            <td style="width:${width + 8}px;vertical-align:middle;">
              <img src="${esc(src)}" alt="${esc((c.alt_text as string) || "Noska")}" width="${width}" height="${width}" style="display:block;border-radius:6px;border:0;" />
            </td>
            <td style="vertical-align:middle;">
              <span class="noska-muted" style="font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#6b6963;">${esc(eyebrow)}</span>
            </td>
          </tr>
        </table>
      </td></tr>`;
    }
    case "hero":
      if (!c.image_url) return "";
      return `<tr><td style="padding:0 0 18px 0;"><img src="${esc(c.image_url as string)}" alt="${esc((c.alt_text as string) || "Hero")}" style="width:100%;max-width:540px;height:auto;display:block;border-radius:12px;border:1px solid #e5e3dc;" /></td></tr>`;
    case "heading": {
      const level = (c.level as string) || "h1";
      const sizes: Record<string, string> = { h1: "24px", h2: "20px", h3: "16px" };
      const rawColor = (c.color as string) || "#111110";
      const ink = rawColor === "#1a1a2e" ? "#111110" : rawColor;
      return `<tr><td style="padding:0 0 12px 0;text-align:${(c.align as string) || "left"};"><${level} class="noska-ink" style="margin:0;color:${ink};font-size:${sizes[level] || "24px"};font-weight:600;line-height:1.25;letter-spacing:-0.02em;">${esc(c.text as string)}</${level}></td></tr>`;
    }
    case "paragraph": {
      const rawColor = (c.color as string) || "#3d3c38";
      const bodyColor = rawColor === "#555" ? "#3d3c38" : rawColor;
      return `<tr><td style="padding:0 0 14px 0;text-align:left;"><p class="noska-ink" style="margin:0;color:${bodyColor};font-size:${c.font_size || 15}px;line-height:1.6;">${esc(c.text as string)}</p></td></tr>`;
    }
    case "button": {
      const rawBg = (c.bg_color as string) || theme.primary || "#111110";
      const bg = rawBg === "#6366f1" ? "#111110" : rawBg;
      const radius = Number(c.border_radius) === 6 ? 9999 : (c.border_radius ?? 9999);
      const full = c.full_width ? "width:100%;box-sizing:border-box;text-align:center;" : "";
      return `<tr><td style="padding:10px 0 18px 0;text-align:left;"><a href="${esc((c.url as string) || "#")}" class="noska-pill" style="display:inline-block;padding:12px 24px;background-color:${bg};color:${(c.text_color as string) || "#ffffff"};text-decoration:none;border-radius:${radius}px;font-size:14px;font-weight:600;${full}">${esc(c.text as string)}</a></td></tr>`;
    }
    case "divider": {
      const rawColor = (c.color as string) || "#e5e3dc";
      const borderColor = rawColor === "#e5e7eb" ? "#e5e3dc" : rawColor;
      return `<tr><td style="padding:${c.spacing || 20}px 0;"><div class="noska-hr" style="border-top:${c.thickness || 1}px solid ${borderColor};"></div></td></tr>`;
    }
    case "spacer":
      return `<tr><td style="padding:0;height:${c.height || 20}px;font-size:1px;">&nbsp;</td></tr>`;
    case "feature_grid": {
      const items = (c.items as Array<{ icon: string; title: string; desc: string }>) || [];
      const cols = Math.min(+(c.columns || 2), 3);
      const rows: string[] = [];
      for (let i = 0; i < items.length; i += cols) {
        const rowItems = items.slice(i, i + cols).map((item) =>
          `<td width="${Math.floor(476 / cols)}" style="padding:10px;vertical-align:top;text-align:left;"><p class="noska-ink" style="margin:0;font-weight:600;font-size:13px;color:#111110;">${esc(item.title)}</p><p class="noska-muted" style="margin:4px 0 0;font-size:12px;line-height:1.5;color:#6b6963;">${esc(item.desc)}</p></td>`
        ).join("");
        rows.push(`<tr>${rowItems}</tr>`);
      }
      return `<tr><td style="padding:12px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="noska-surface-alt" style="background-color:#faf9f5;border:1px solid #e5e3dc;border-radius:12px;padding:8px;">${rows.join("")}</table></td></tr>`;
    }
    case "card":
      return `<tr><td style="padding:12px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="noska-surface-alt" style="background-color:#faf9f5;border:1px solid #e5e3dc;border-radius:12px;"><tr><td style="padding:16px 18px;">${c.image_url ? `<img src="${esc(c.image_url as string)}" style="width:100%;max-height:180px;object-fit:cover;border-radius:8px;margin-bottom:10px;" />` : ""}<p class="noska-ink" style="margin:0 0 4px;font-size:14px;font-weight:600;color:#111110;">${esc(c.title as string)}</p><p class="noska-muted" style="margin:0;font-size:13px;line-height:1.5;color:#6b6963;">${esc(c.description as string)}</p>${c.button_text ? `<a href="${esc((c.button_url as string) || "#")}" class="noska-ink" style="display:inline-block;margin-top:8px;font-size:13px;font-weight:600;color:#111110;text-decoration:underline;">${esc(c.button_text as string)}</a>` : ""}</td></tr></table></td></tr>`;
    case "testimonial":
      return `<tr><td style="padding:12px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="noska-surface-alt" style="background-color:#faf9f5;border:1px solid #e5e3dc;border-radius:12px;"><tr><td style="padding:16px 18px;"><p class="noska-ink" style="margin:0;font-size:14px;line-height:1.5;color:#111110;">"${esc(c.quote as string)}"</p><p class="noska-muted" style="margin:6px 0 0;font-size:12px;color:#6b6963;">— ${esc(c.author as string)}${c.role ? `, ${esc(c.role as string)}` : ""}</p></td></tr></table></td></tr>`;
    case "faq":
      return `<tr><td style="padding:8px 0;"><p class="noska-ink" style="margin:0;font-weight:600;font-size:14px;color:#111110;">${esc(c.question as string)}</p><p class="noska-muted" style="margin:4px 0 0;font-size:13px;line-height:1.5;color:#6b6963;">${esc(c.answer as string)}</p></td></tr>`;
    case "countdown":
      return `<tr><td style="padding:12px 0;"><div class="noska-surface-alt" style="background-color:#faf9f5;border:1px solid #e5e3dc;border-radius:12px;padding:18px;text-align:center;"><p class="noska-muted" style="margin:0 0 6px 0;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#6b6963;">${esc(c.label as string)}</p><p class="noska-ink" style="margin:0;font-size:24px;font-weight:600;color:#111110;font-variant-numeric:tabular-nums;">${c.target_date ? new Date(c.target_date as string).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "TBD"}</p></div></td></tr>`;
    case "referral_card":
      return `<tr><td style="padding:12px 0;"><div class="noska-surface-alt" style="background-color:#faf9f5;border:1px solid #e5e3dc;border-radius:12px;padding:16px 18px;"><p class="noska-ink" style="margin:0 0 4px 0;font-size:14px;font-weight:600;color:#111110;">${esc(c.headline as string)}</p><p class="noska-muted" style="margin:0 0 8px 0;font-size:13px;line-height:1.5;color:#6b6963;">${esc(c.body as string)}</p><a href="{{referral.link}}" class="noska-ink" style="font-size:13px;font-weight:600;color:#111110;text-decoration:underline;">${esc(c.link_label as string)}</a></div></td></tr>`;
    case "social_links": {
      const links: string[] = [];
      if (c.show_twitter) links.push('<a href="{{company.website}}" class="noska-muted" style="text-decoration:underline;color:#6b6963;font-size:12px;margin-right:12px;">X</a>');
      if (c.show_github) links.push('<a href="{{company.website}}" class="noska-muted" style="text-decoration:underline;color:#6b6963;font-size:12px;margin-right:12px;">GitHub</a>');
      if (c.show_discord) links.push('<a href="{{company.website}}" class="noska-muted" style="text-decoration:underline;color:#6b6963;font-size:12px;margin-right:12px;">Discord</a>');
      if (c.show_linkedin) links.push('<a href="{{company.website}}" class="noska-muted" style="text-decoration:underline;color:#6b6963;font-size:12px;">LinkedIn</a>');
      return `<tr><td style="padding:8px 0;text-align:left;font-size:12px;">${links.join("")}</td></tr>`;
    }
    case "footer":
      return `<tr><td style="padding:18px 0 0 0;border-top:1px solid #e5e3dc;" class="noska-hr"><p class="noska-muted" style="margin:0;font-size:12px;line-height:1.5;color:#6b6963;">${esc((c.text as string) || theme.footer || "")}${c.show_unsubscribe ? ' <a href="#" class="noska-muted" style="color:#6b6963;text-decoration:underline;">Unsubscribe</a>' : ""}</p></td></tr>`;
    case "signature":
      return `<tr><td style="padding:12px 0;"><p class="noska-ink" style="margin:0;font-weight:600;font-size:13px;color:#111110;">${esc(c.name as string)}</p>${c.title ? `<p class="noska-muted" style="margin:2px 0 0;font-size:12px;color:#6b6963;">${esc(c.title as string)}</p>` : ""}${c.email ? `<p class="noska-muted" style="margin:2px 0 0;font-size:12px;color:#6b6963;">${esc(c.email as string)}</p>` : ""}</td></tr>`;
    default:
      return "";
  }
}

function esc(s: string): string {
  if (!s) return "";
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export const SYSTEM_VARIABLES = [
  { key: "{{user.name}}", label: "User Name" },
  { key: "{{user.email}}", label: "User Email" },
  { key: "{{user.avatar}}", label: "User Avatar" },
  { key: "{{workspace.name}}", label: "Workspace Name" },
  { key: "{{workspace.url}}", label: "Workspace URL" },
  { key: "{{invite.link}}", label: "Invite Link" },
  { key: "{{waitlist.position}}", label: "Waitlist Position" },
  { key: "{{waitlist.status}}", label: "Waitlist Status" },
  { key: "{{launch.date}}", label: "Launch Date" },
  { key: "{{referral.link}}", label: "Referral Link" },
  { key: "{{company.name}}", label: "Company Name" },
  { key: "{{company.website}}", label: "Company Website" },
  { key: "{{support.email}}", label: "Support Email" },
];
