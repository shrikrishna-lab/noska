/**
 * Official vendor marks and brand SVG geometry.
 * Shared across Ecosystem Connections, Integrations Settings, Widgets, and AI Tool badges.
 * Logos remain trademarks of their respective owners.
 */
import React from "react";

/**
 * Normalizes any id, slug, or name into a canonical brand key.
 */
export function normalizeBrandKey(id?: string, name?: string): string {
  const raw = `${id || ""} ${name || ""}`.toLowerCase().trim();
  if (!raw) return "custom-mcp";

  // Pass 1: Explicit brand names (prevents generic nouns like "channel", "issue", "page", "task", "mailbox" from hijacking another vendor's pill)
  if (raw.includes("gmail")) return "gmail";
  if (raw.includes("googlecalendar") || raw.includes("google-calendar") || raw.includes("google calendar") || raw.includes("gcal") || raw.includes("m365_calendar")) return "googlecalendar";
  if (raw.includes("googlesheets") || raw.includes("google-sheets") || raw.includes("google sheets") || raw.includes("gsheet")) return "googlesheets";
  if (raw.includes("googledocs") || raw.includes("google-docs") || raw.includes("google docs") || raw.includes("gdoc")) return "googledocs";
  if (raw.includes("googledrive") || raw.includes("google-drive") || raw.includes("google drive") || raw.includes("gdrive")) return "googledrive";

  if (raw.includes("outlook")) return "outlook";
  if (raw.includes("onedrive") || raw.includes("one-drive")) return "onedrive";
  if (raw.includes("sharepoint") || raw.includes("share-point")) return "sharepoint";
  if (raw.includes("teams")) return "teams";

  if (raw.includes("jira")) return "jira";
  if (raw.includes("confluence")) return "confluence";
  if (raw.includes("trello")) return "trello";
  if (raw.includes("bitbucket")) return "bitbucket";
  if (raw.includes("atlassian")) return "atlassian";

  if (raw.includes("github")) return "github";
  if (raw.includes("gitlab")) return "gitlab";
  if (raw.includes("vercel")) return "vercel";
  if (raw.includes("supabase")) return "supabase";
  if (raw.includes("cloudflare")) return "cloudflare";
  if (raw.includes("posthog")) return "posthog";
  if (raw.includes("sentry")) return "sentry";

  if (raw.includes("discord") || raw.includes("guild")) return "discord";
  if (raw.includes("slack")) return "slack";
  if (raw.includes("zoom")) return "zoom";
  if (raw.includes("notion")) return "notion";
  if (raw.includes("linear")) return "linear";
  if (raw.includes("clickup")) return "clickup";
  if (raw.includes("asana")) return "asana";
  if (raw.includes("figma") || raw.includes("figjam")) return "figma";
  if (raw.includes("dropbox")) return "dropbox";
  if (/\bbox\b/.test(raw) || raw.includes("enterprise file")) return "box";
  if (raw.includes("airtable")) return "airtable";
  if (raw.includes("hubspot")) return "hubspot";
  if (raw.includes("salesforce") || raw.includes("sales_cloud")) return "salesforce";
  if (raw.includes("intercom")) return "intercom";
  if (raw.includes("zendesk")) return "zendesk";
  if (raw.includes("stripe")) return "stripe";
  if (raw.includes("shopify")) return "shopify";
  if (raw.includes("zapier")) return "zapier";
  if (/\bmake\b/.test(raw) || raw.includes("integromat")) return "make";
  if (raw.includes("n8n")) return "n8n";
  if (raw.includes("higgsfield")) return "higgsfield";
  if (raw.includes("wispr")) return "wispr";

  if (raw.includes("google") || raw.includes("gsuite")) return "google";
  if (raw.includes("microsoft") || raw.includes("m365") || raw.includes("office")) return "microsoft";
  if (raw.includes("custom-mcp") || raw.includes("custom mcp") || raw.includes("mcp")) return "custom-mcp";

  // Pass 2: Generic capability / resource nouns
  if (raw.includes("mailbox")) return "outlook";
  if (raw.includes("mail") || raw.includes("inbox")) return "gmail";
  if (raw.includes("calendar") || raw.includes("event")) return "googlecalendar";
  if (raw.includes("spreadsheet")) return "googlesheets";
  if (raw.includes("document")) return "googledocs";
  if (raw.includes("workspace")) return "google";
  if (raw.includes("repo") || raw.includes("pull_request") || raw.includes("pull request") || raw.includes("branch") || raw.includes("action")) return "github";
  if (raw.includes("deployment")) return "vercel";
  if (raw.includes("database") || raw.includes("postgres") || raw.includes("sql")) return "supabase";
  if (raw.includes("worker") || raw.includes("dns")) return "cloudflare";
  if (raw.includes("analytics") || raw.includes("flag")) return "posthog";
  if (raw.includes("error") || raw.includes("issue")) return "sentry";
  if (raw.includes("channel")) return "slack";
  if (raw.includes("meeting")) return "zoom";
  if (raw.includes("page")) return "notion";
  if (raw.includes("cycle")) return "linear";
  if (raw.includes("space")) return "clickup";
  if (raw.includes("portfolio") || raw.includes("task")) return "asana";
  if (raw.includes("design") || raw.includes("token")) return "figma";
  if (raw.includes("base")) return "airtable";
  if (raw.includes("crm") || raw.includes("contact") || raw.includes("deal")) return "hubspot";
  if (raw.includes("lead")) return "salesforce";
  if (raw.includes("conversation")) return "intercom";
  if (raw.includes("ticket")) return "zendesk";
  if (raw.includes("billing") || raw.includes("payment") || raw.includes("invoice")) return "stripe";
  if (raw.includes("store") || raw.includes("order") || raw.includes("product")) return "shopify";
  if (raw.includes("zap") || raw.includes("nla")) return "zapier";
  if (raw.includes("scenario")) return "make";
  if (raw.includes("workflow")) return "n8n";
  if (raw.includes("custom") || raw.includes("plug") || raw.includes("tool")) return "custom-mcp";

  // Default fallback matching
  return raw.replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-");
}

export function BrandIcon({
  id,
  name,
  className = "h-4 w-4",
}: {
  id?: string;
  name?: string;
  className?: string;
}) {
  const brand = normalizeBrandKey(id, name);

  switch (brand) {
    // ── Google ──
    case "google":
    case "google-workspace":
      return (
        <svg viewBox="0 0 24 24" role="img" aria-label={name || "Google"} className={className}>
          <path
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            fill="#4285F4"
          />
          <path
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            fill="#34A853"
          />
          <path
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            fill="#FBBC05"
          />
          <path
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            fill="#EA4335"
          />
        </svg>
      );

    case "gmail":
      return (
        <svg viewBox="0 0 512 512" role="img" aria-label={name || "Gmail"} className={className}><path d="M34.9 448h81.5V250.2L0 163v250.2C0 432.5 15.7 448 34.9 448" style={{ fill: "#4285f4" }}/><path d="M395.6 448h81.5c19.3 0 34.9-15.7 34.9-34.9V163l-116.4 87.3" style={{ fill: "#34a853" }}/><path d="M395.6 99v151.3L512 163v-46.5c0-43.2-49.3-67.8-83.8-41.9" style={{ fill: "#fbbc04" }}/><path d="M116.4 250.2V99L256 203.7 395.6 99v151.3L256 355" style={{ fill: "#ea4335" }}/><path d="M0 116.4V163l116.4 87.3V99L83.8 74.5C49.2 48.6 0 73.2 0 116.4" style={{ fill: "#c5221f" }}/></svg>
      );

    case "googledrive":
      return (
        <svg viewBox="0 0 512 512" role="img" aria-label={name || "Google Drive"} className={className}><path d="m38.7 419.3 22.6 39c4.7 8.2 11.4 14.7 19.4 19.4l80.6-139.6H0c0 9.1 2.3 18.2 7 26.4z" style={{ fill: "#0066da" }}/><path d="M256 173.9 175.4 34.3c-7.9 4.7-14.7 11.1-19.4 19.4L7 311.7c-4.6 8-7 17.1-7 26.4h161.3z" style={{ fill: "#00ac47" }}/><path d="M431.4 477.7c7.9-4.7 14.7-11.1 19.4-19.4l9.4-16.1 44.9-77.7c4.7-8.2 7-17.3 7-26.4H350.7l34.3 67.4z" style={{ fill: "#ea4335" }}/><path d="m256 173.9 80.6-139.6c-7.9-4.7-17-7-26.4-7H201.8c-9.4 0-18.5 2.6-26.4 7z" style={{ fill: "#00832d" }}/><path d="M350.7 338.1H161.3L80.6 477.7c7.9 4.7 17 7 26.4 7h298c9.4 0 18.5-2.6 26.4-7z" style={{ fill: "#2684fc" }}/><path d="M430.5 182.7 356 53.7c-4.7-8.2-11.4-14.7-19.4-19.4L256 173.9l94.7 164.2h161c0-9.1-2.3-18.2-7-26.4z" style={{ fill: "#ffba00" }}/></svg>
      );

    case "googlecalendar":
      return (
        <svg viewBox="0 0 512 512" role="img" aria-label={name || "Google Calendar"} className={className}><path d="M387 117.5 265.7 104l-148.2 13.5L104 252.2 117.5 387l134.7 16.8L387 387l13.5-138.1z" style={{ fill: "#fff" }} transform="translate(3.75 3.75)"/><path d="M176.55 330.35c-10.1-6.8-17-16.7-20.9-29.9l23.4-9.6c2.1 8.1 5.8 14.3 11.1 18.8 5.3 4.4 11.7 6.6 19.1 6.6 7.6 0 14.2-2.3 19.7-7s8.3-10.6 8.3-17.8q0-10.95-8.7-18c-5.8-4.6-13.1-7-21.8-7h-13.5v-23.1h12.1c7.5 0 13.8-2 18.9-6.1 5.1-4 7.7-9.6 7.7-16.6q0-9.45-6.9-15c-4.6-3.7-10.4-5.6-17.4-5.6-6.9 0-12.3 1.8-16.4 5.5-4 3.7-7 8.2-8.8 13.5l-23.1-9.6c3.1-8.7 8.7-16.4 16.9-23 8.3-6.6 18.8-10 31.6-10 9.5 0 18 1.8 25.5 5.5s13.5 8.8 17.8 15.2c4.3 6.5 6.4 13.8 6.4 21.9 0 8.3-2 15.2-6 21q-6 8.55-14.7 13.2v1.4c7.6 3.2 13.9 8.1 18.8 14.7s7.3 14.4 7.3 23.6-2.3 17.3-7 24.5c-4.6 7.2-11.1 12.8-19.2 16.9-8.2 4.1-17.4 6.2-27.6 6.2-11.6 0-22.5-3.4-32.6-10.2m143.4-116-25.5 18.6-12.8-19.5 46-33.2h17.7v156.7h-25.3v-122.6z" style={{ fill: "#1a73e8" }}/><path d="M387 508.2 508.2 387l-60.6-27-60.6 27-27 60.6z" style={{ fill: "#ea4335" }} transform="translate(3.75 3.75)"/><path d="m90.6 447.6 26.9 60.6H387V387H117.5z" style={{ fill: "#34a853" }} transform="translate(3.75 3.75)"/><path d="M36.7-3.8C14.3-3.8-3.8 14.3-3.8 36.7V387l60.6 26.9 60.6-26.9V117.5H387l26.9-60.6L387-3.8z" style={{ fill: "#4285f4" }} transform="translate(3.75 3.75)"/><path d="M-3.8 387v80.8c0 22.3 18.1 40.4 40.4 40.4h80.8V387z" style={{ fill: "#188038" }} transform="translate(3.75 3.75)"/><path d="M387 117.5V387h121.3V117.5l-60.6-26.9z" style={{ fill: "#fbbc04" }} transform="translate(3.75 3.75)"/><path d="M508.2 117.5V36.7c0-22.3-18.1-40.4-40.4-40.4H387v121.3h121.2z" style={{ fill: "#1967d2" }} transform="translate(3.75 3.75)"/></svg>
      );

    case "googledocs":
      return (
        <svg viewBox="0 0 47 65" role="img" aria-label={name || "Google Docs"} className={className}><defs><path id="bi_google_docs_a" d="M29.375 0H4.406C1.983 0 0 1.994 0 4.432v56.136C0 63.006 1.983 65 4.406 65h38.188C45.017 65 47 63.006 47 60.568v-42.84z"/><path id="bi_google_docs_c" d="M29.375 0H4.406C1.983 0 0 1.994 0 4.432v56.136C0 63.006 1.983 65 4.406 65h38.188C45.017 65 47 63.006 47 60.568v-42.84z"/><path id="bi_google_docs_f" d="M29.375 0H4.406C1.983 0 0 1.994 0 4.432v56.136C0 63.006 1.983 65 4.406 65h38.188C45.017 65 47 63.006 47 60.568v-42.84z"/><path id="bi_google_docs_h" d="M29.375 0H4.406C1.983 0 0 1.994 0 4.432v56.136C0 63.006 1.983 65 4.406 65h38.188C45.017 65 47 63.006 47 60.568v-42.84z"/><path id="bi_google_docs_j" d="M29.375 0H4.406C1.983 0 0 1.994 0 4.432v56.136C0 63.006 1.983 65 4.406 65h38.188C45.017 65 47 63.006 47 60.568v-42.84z"/><path id="bi_google_docs_l" d="M29.375 0H4.406C1.983 0 0 1.994 0 4.432v56.136C0 63.006 1.983 65 4.406 65h38.188C45.017 65 47 63.006 47 60.568v-42.84z"/><path id="bi_google_docs_n" d="M29.375 0H4.406C1.983 0 0 1.994 0 4.432v56.136C0 63.006 1.983 65 4.406 65h38.188C45.017 65 47 63.006 47 60.568v-42.84z"/><radialGradient id="bi_google_docs_p" cx="3.168%" cy="2.717%" r="161.249%" fx="3.168%" fy="2.717%" gradientTransform="matrix(1 0 0 .72308 0 .008)"><stop offset="0%" stopColor="#FFF" stopOpacity=".1"/><stop offset="100%" stopColor="#FFF" stopOpacity="0"/></radialGradient><linearGradient id="bi_google_docs_d" x1="50.005%" x2="50.005%" y1="8.586%" y2="100.014%"><stop offset="0%" stopColor="#1A237E" stopOpacity=".2"/><stop offset="100%" stopColor="#1A237E" stopOpacity=".02"/></linearGradient></defs><g fill="none" fillRule="evenodd"><mask id="bi_google_docs_b" fill="#fff"><use href="#bi_google_docs_a"/></mask><path fill="#4285F4" fillRule="nonzero" d="M29.375 0H4.406C1.983 0 0 1.994 0 4.432v56.136C0 63.006 1.983 65 4.406 65h38.188C45.017 65 47 63.006 47 60.568v-42.84L36.719 10.34z" mask="url(#bi_google_docs_b)"/><mask id="bi_google_docs_e" fill="#fff"><use href="#bi_google_docs_c"/></mask><path fill="url(#bi_google_docs_d)" fillRule="nonzero" d="M30.664 16.431 47 32.858V17.727z" mask="url(#bi_google_docs_e)"/><mask id="bi_google_docs_g" fill="#fff"><use href="#bi_google_docs_f"/></mask><path fill="#F1F1F1" fillRule="nonzero" d="M11.75 47.273h23.5v-2.955h-23.5zm0 5.909h17.625v-2.955H11.75zm0-20.682v2.955h23.5V32.5zm0 8.864h23.5v-2.955h-23.5z" mask="url(#bi_google_docs_g)"/><mask id="bi_google_docs_i" fill="#fff"><use href="#bi_google_docs_h"/></mask><g mask="url(#bi_google_docs_i)"><path fill="#A1C2FA" fillRule="nonzero" d="M29.375 0v13.295c0 2.449 1.972 4.432 4.406 4.432H47z"/></g><mask id="bi_google_docs_k" fill="#fff"><use href="#bi_google_docs_j"/></mask><path fill="#FFF" fillOpacity=".2" fillRule="nonzero" d="M4.406 0C1.983 0 0 1.994 0 4.432v.37C0 2.363 1.983.368 4.406.368h24.969V0z" mask="url(#bi_google_docs_k)"/><mask id="bi_google_docs_m" fill="#fff"><use href="#bi_google_docs_l"/></mask><path fill="#1A237E" fillOpacity=".2" fillRule="nonzero" d="M42.594 64.63H4.406C1.983 64.63 0 62.637 0 60.2v.37C0 63.005 1.983 65 4.406 65h38.188C45.017 65 47 63.006 47 60.568v-.37c0 2.438-1.983 4.433-4.406 4.433" mask="url(#bi_google_docs_m)"/><mask id="bi_google_docs_o" fill="#fff"><use href="#bi_google_docs_n"/></mask><path fill="#1A237E" fillOpacity=".1" fillRule="nonzero" d="M33.781 17.727c-2.434 0-4.406-1.983-4.406-4.432v.37c0 2.448 1.972 4.432 4.406 4.432H47v-.37z" mask="url(#bi_google_docs_o)"/><path fill="url(#bi_google_docs_p)" fillRule="nonzero" d="M29.375 0H4.406C1.983 0 0 1.994 0 4.432v56.136C0 63.006 1.983 65 4.406 65h38.188C45.017 65 47 63.006 47 60.568v-42.84z"/></g></svg>
      );

    case "googlesheets":
      return (
        <svg viewBox="0 0 49 67" role="img" aria-label={name || "Google Sheets"} className={className}><defs><path id="bi_google_sheets_a" d="M29.583 0H4.438A4.45 4.45 0 0 0 0 4.438v56.208a4.45 4.45 0 0 0 4.438 4.437h38.458a4.45 4.45 0 0 0 4.437-4.437V17.75z"/><path id="bi_google_sheets_c" d="M29.583 0H4.438A4.45 4.45 0 0 0 0 4.438v56.208a4.45 4.45 0 0 0 4.438 4.437h38.458a4.45 4.45 0 0 0 4.437-4.437V17.75z"/><path id="bi_google_sheets_e" d="M29.583 0H4.438A4.45 4.45 0 0 0 0 4.438v56.208a4.45 4.45 0 0 0 4.438 4.437h38.458a4.45 4.45 0 0 0 4.437-4.437V17.75z"/><path id="bi_google_sheets_h" d="M29.583 0H4.438A4.45 4.45 0 0 0 0 4.438v56.208a4.45 4.45 0 0 0 4.438 4.437h38.458a4.45 4.45 0 0 0 4.437-4.437V17.75z"/><path id="bi_google_sheets_j" d="M29.583 0H4.438A4.45 4.45 0 0 0 0 4.438v56.208a4.45 4.45 0 0 0 4.438 4.437h38.458a4.45 4.45 0 0 0 4.437-4.437V17.75z"/><path id="bi_google_sheets_l" d="M29.583 0H4.438A4.45 4.45 0 0 0 0 4.438v56.208a4.45 4.45 0 0 0 4.438 4.437h38.458a4.45 4.45 0 0 0 4.437-4.437V17.75z"/><path id="bi_google_sheets_n" d="M29.583 0H4.438A4.45 4.45 0 0 0 0 4.438v56.208a4.45 4.45 0 0 0 4.438 4.437h38.458a4.45 4.45 0 0 0 4.437-4.437V17.75z"/><radialGradient id="bi_google_sheets_p" cx="3.168%" cy="2.717%" r="161.249%" fx="3.168%" fy="2.717%" gradientTransform="matrix(1 0 0 .72727 0 .007)"><stop offset="0%" stopColor="#FFF" stopOpacity=".1"/><stop offset="100%" stopColor="#FFF" stopOpacity="0"/></radialGradient><linearGradient id="bi_google_sheets_f" x1="50.005%" x2="50.005%" y1="8.586%" y2="100.014%"><stop offset="0%" stopColor="#263238" stopOpacity=".2"/><stop offset="100%" stopColor="#263238" stopOpacity=".02"/></linearGradient></defs><g fill="none" fillRule="evenodd"><g transform="translate(.833 .958)"><mask id="bi_google_sheets_b" fill="#fff"><use href="#bi_google_sheets_a"/></mask><path fill="#0F9D58" fillRule="nonzero" d="M29.583 0H4.438A4.45 4.45 0 0 0 0 4.438v56.208a4.45 4.45 0 0 0 4.438 4.437h38.458a4.45 4.45 0 0 0 4.437-4.437V17.75L36.98 10.354z" mask="url(#bi_google_sheets_b)"/></g><g transform="translate(.833 .958)"><mask id="bi_google_sheets_d" fill="#fff"><use href="#bi_google_sheets_c"/></mask><path fill="#F1F1F1" fillRule="nonzero" d="M11.833 31.802V53.25H35.5V31.802zm10.355 18.49h-7.396v-3.698h7.396zm0-5.917h-7.396v-3.698h7.396zm0-5.917h-7.396V34.76h7.396zm10.354 11.834h-7.396v-3.698h7.396zm0-5.917h-7.396v-3.698h7.396zm0-5.917h-7.396V34.76h7.396z" mask="url(#bi_google_sheets_d)"/></g><g transform="translate(.833 .958)"><mask id="bi_google_sheets_g" fill="#fff"><use href="#bi_google_sheets_e"/></mask><path fill="url(#bi_google_sheets_f)" fillRule="nonzero" d="M30.881 16.452 47.333 32.9V17.75z" mask="url(#bi_google_sheets_g)"/></g><g transform="translate(.833 .958)"><mask id="bi_google_sheets_i" fill="#fff"><use href="#bi_google_sheets_h"/></mask><g mask="url(#bi_google_sheets_i)"><path fill="#87CEAC" fillRule="nonzero" d="M29.583 0v13.313a4.436 4.436 0 0 0 4.438 4.437h13.312z"/></g></g><g transform="translate(.833 .958)"><mask id="bi_google_sheets_k" fill="#fff"><use href="#bi_google_sheets_j"/></mask><path fill="#FFF" fillOpacity=".2" fillRule="nonzero" d="M4.438 0A4.45 4.45 0 0 0 0 4.438v.37A4.45 4.45 0 0 1 4.438.37h25.145V0z" mask="url(#bi_google_sheets_k)"/></g><g transform="translate(.833 .958)"><mask id="bi_google_sheets_m" fill="#fff"><use href="#bi_google_sheets_l"/></mask><path fill="#263238" fillOpacity=".2" fillRule="nonzero" d="M42.896 64.714H4.438A4.45 4.45 0 0 1 0 60.276v.37a4.45 4.45 0 0 0 4.438 4.437h38.458a4.45 4.45 0 0 0 4.437-4.437v-.37a4.45 4.45 0 0 1-4.437 4.438" mask="url(#bi_google_sheets_m)"/></g><g transform="translate(.833 .958)"><mask id="bi_google_sheets_o" fill="#fff"><use href="#bi_google_sheets_n"/></mask><path fill="#263238" fillOpacity=".1" fillRule="nonzero" d="M34.02 17.75a4.436 4.436 0 0 1-4.437-4.437v.37a4.436 4.436 0 0 0 4.438 4.437h13.312v-.37z" mask="url(#bi_google_sheets_o)"/></g><path fill="url(#bi_google_sheets_p)" fillRule="nonzero" d="M29.583 0H4.438A4.45 4.45 0 0 0 0 4.438v56.208a4.45 4.45 0 0 0 4.438 4.437h38.458a4.45 4.45 0 0 0 4.437-4.437V17.75z" transform="translate(.833 .958)"/></g></svg>
      );

    // ── Microsoft ──
    case "microsoft":
      return (
        <svg viewBox="0 0 24 24" role="img" aria-label={name || "Microsoft"} className={className}>
          <rect x="1.5" y="1.5" width="9.8" height="9.8" fill="#F25022" />
          <rect x="12.7" y="1.5" width="9.8" height="9.8" fill="#7FBA00" />
          <rect x="1.5" y="12.7" width="9.8" height="9.8" fill="#00A4EF" />
          <rect x="12.7" y="12.7" width="9.8" height="9.8" fill="#FFB900" />
        </svg>
      );

    case "outlook":
      return (
        <svg viewBox="60 90.4 570.02 539.67" role="img" aria-label={name || "Outlook"} className={className}><defs>
<linearGradient id="bi_outlook_linear0" gradientUnits="userSpaceOnUse" x1="9.98908" y1="22.364901" x2="30.932199" y2="9.37495" gradientTransform="matrix(15,0,0,15,0,0)">
<stop offset="0" style={{ stopColor: "rgb(12.54902%,65.490196%,98.039216%)", stopOpacity: "1" }}/>
<stop offset="0.4" style={{ stopColor: "rgb(23.137255%,83.529412%,100%)", stopOpacity: "1" }}/>
<stop offset="1" style={{ stopColor: "rgb(76.862745%,69.019608%,100%)", stopOpacity: "1" }}/>
</linearGradient>
<linearGradient id="bi_outlook_linear1" gradientUnits="userSpaceOnUse" x1="17.197201" y1="26.7945" x2="28.856199" y2="8.12575" gradientTransform="matrix(15,0,0,15,0,0)">
<stop offset="0" style={{ stopColor: "rgb(8.627451%,35.294118%,85.098039%)", stopOpacity: "1" }}/>
<stop offset="0.5008" style={{ stopColor: "rgb(9.411765%,50.196078%,89.803922%)", stopOpacity: "1" }}/>
<stop offset="1" style={{ stopColor: "rgb(52.156863%,52.941176%,100%)", stopOpacity: "1" }}/>
</linearGradient>
<linearGradient id="bi_outlook_linear2" gradientUnits="userSpaceOnUse" x1="25.7005" y1="27.048401" x2="12.7563" y2="16.501301" gradientTransform="matrix(15,0,0,15,0,0)">
<stop offset="0.236946" style={{ stopColor: "rgb(26.666667%,54.117647%,100%)", stopOpacity: "0" }}/>
<stop offset="0.792113" style={{ stopColor: "rgb(0%,19.607843%,69.411765%)", stopOpacity: "0.2" }}/>
</linearGradient>
<linearGradient id="bi_outlook_linear3" gradientUnits="userSpaceOnUse" x1="24.0534" y1="31.1099" x2="44.509998" y2="18.0177" gradientTransform="matrix(15,0,0,15,0,0)">
<stop offset="0" style={{ stopColor: "rgb(10.196078%,26.27451%,65.098039%)", stopOpacity: "1" }}/>
<stop offset="0.492267" style={{ stopColor: "rgb(12.54902%,32.156863%,79.607843%)", stopOpacity: "1" }}/>
<stop offset="1" style={{ stopColor: "rgb(37.254902%,12.54902%,79.607843%)", stopOpacity: "1" }}/>
</linearGradient>
<linearGradient id="bi_outlook_linear4" gradientUnits="userSpaceOnUse" x1="29.8281" y1="30.327299" x2="17.397499" y2="19.570801" gradientTransform="matrix(15,0,0,15,0,0)">
<stop offset="0" style={{ stopColor: "rgb(0%,27.058824%,72.54902%)", stopOpacity: "0" }}/>
<stop offset="0.669859" style={{ stopColor: "rgb(5.098039%,12.156863%,41.176471%)", stopOpacity: "0.2" }}/>
</linearGradient>
<radialGradient id="bi_outlook_radial0" gradientUnits="userSpaceOnUse" cx="0" cy="0" fx="0" fy="0" r="1" gradientTransform="matrix(0.000000000000024802,-405.040512,438.393002,0.000000000000026844,360.027008,102.268202)">
<stop offset="0.568182" style={{ stopColor: "rgb(15.294118%,37.254902%,94.117647%)", stopOpacity: "0" }}/>
<stop offset="0.992424" style={{ stopColor: "rgb(0%,12.941176%,46.666667%)", stopOpacity: "1" }}/>
</radialGradient>
<linearGradient id="bi_outlook_linear5" gradientUnits="userSpaceOnUse" x1="41.998001" y1="29.9431" x2="23.8517" y2="29.9431" gradientTransform="matrix(15,0,0,15,0,0)">
<stop offset="0" style={{ stopColor: "rgb(30.196078%,76.862745%,100%)", stopOpacity: "1" }}/>
<stop offset="0.196145" style={{ stopColor: "rgb(5.882353%,68.627451%,100%)", stopOpacity: "1" }}/>
</linearGradient>
<radialGradient id="bi_outlook_radial1" gradientUnits="userSpaceOnUse" cx="0" cy="0" fx="0" fy="0" r="1" gradientTransform="matrix(122.73959,-122.73959,122.73959,122.73959,421.392002,568.675518)">
<stop offset="0.259477" style={{ stopColor: "rgb(0%,37.647059%,81.960784%)", stopOpacity: "0.4" }}/>
<stop offset="0.908166" style={{ stopColor: "rgb(1.176471%,51.372549%,94.509804%)", stopOpacity: "0" }}/>
</radialGradient>
<radialGradient id="bi_outlook_radial2" gradientUnits="userSpaceOnUse" cx="0" cy="0" fx="0" fy="0" r="1" gradientTransform="matrix(357.407022,-468.445926,423.594568,323.187085,159.471002,697.080002)">
<stop offset="0.732317" style={{ stopColor: "rgb(95.686275%,65.490196%,96.862745%)", stopOpacity: "0" }}/>
<stop offset="1" style={{ stopColor: "rgb(95.686275%,65.490196%,96.862745%)", stopOpacity: "0.501961" }}/>
</radialGradient>
<radialGradient id="bi_outlook_radial3" gradientUnits="userSpaceOnUse" cx="0" cy="0" fx="0" fy="0" r="1" gradientTransform="matrix(-170.860868,259.725406,-674.018133,-443.404152,278.562012,412.978506)">
<stop offset="0" style={{ stopColor: "rgb(28.627451%,87.058824%,100%)", stopOpacity: "1" }}/>
<stop offset="0.724349" style={{ stopColor: "rgb(16.078431%,76.470588%,100%)", stopOpacity: "1" }}/>
</radialGradient>
<linearGradient id="bi_outlook_linear6" gradientUnits="userSpaceOnUse" x1="3.45756" y1="37.872299" x2="20.9291" y2="37.859699" gradientTransform="matrix(15,0,0,15,0,0)">
<stop offset="0.205882" style={{ stopColor: "rgb(42.352941%,87.843137%,100%)", stopOpacity: "1" }}/>
<stop offset="0.535" style={{ stopColor: "rgb(31.372549%,83.529412%,100%)", stopOpacity: "0" }}/>
</linearGradient>
<radialGradient id="bi_outlook_radial4" gradientUnits="userSpaceOnUse" cx="0" cy="0" fx="0" fy="0" r="1" gradientTransform="matrix(215.76719,230.769125,-230.769125,215.76719,59.143649,354.231005)">
<stop offset="0.038877" style={{ stopColor: "rgb(0%,56.862745%,100%)", stopOpacity: "1" }}/>
<stop offset="0.919119" style={{ stopColor: "rgb(9.411765%,23.921569%,67.843137%)", stopOpacity: "1" }}/>
</radialGradient>
<radialGradient id="bi_outlook_radial5" gradientUnits="userSpaceOnUse" cx="0" cy="0" fx="0" fy="0" r="1" gradientTransform="matrix(0.000000000000010287,167.999997,-193.782005,0.000000000000011866,180,491.158504)">
<stop offset="0.557796" style={{ stopColor: "rgb(5.882353%,64.705882%,96.862745%)", stopOpacity: "0" }}/>
<stop offset="1" style={{ stopColor: "rgb(45.490196%,77.647059%,100%)", stopOpacity: "0.501961" }}/>
</radialGradient>
</defs>
<g id="bi_outlook_surface1">
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_outlook_linear0)" }} d="M 463.984375 140.144531 L 119.636719 358.414062 L 90.023438 311.695312 L 90.023438 271.4375 C 90.023438 256.78125 97.445312 243.121094 109.742188 235.144531 L 309.910156 105.257812 C 340.40625 85.46875 379.6875 85.464844 410.1875 105.25 Z M 463.984375 140.144531 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_outlook_linear1)" }} d="M 407.101562 103.339844 C 408.136719 103.953125 409.164062 104.59375 410.183594 105.253906 L 566.398438 206.585938 L 179.0625 452.105469 L 119.625 358.335938 L 403.894531 177.800781 C 430.820312 160.699219 432 122.230469 407.101562 103.339844 Z M 407.101562 103.339844 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_outlook_linear2)" }} d="M 407.101562 103.339844 C 408.136719 103.953125 409.164062 104.59375 410.183594 105.253906 L 566.398438 206.585938 L 179.0625 452.105469 L 119.625 358.335938 L 403.894531 177.800781 C 430.820312 160.699219 432 122.230469 407.101562 103.339844 Z M 407.101562 103.339844 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_outlook_linear3)" }} d="M 333.601562 498.988281 L 179.066406 452.109375 L 507.628906 243.835938 C 535.300781 226.296875 535.230469 185.898438 507.496094 168.457031 L 506.015625 167.527344 L 510.277344 170.175781 L 610.273438 235.042969 C 622.574219 243.019531 629.996094 256.683594 629.996094 271.34375 L 629.996094 310.304688 Z M 333.601562 498.988281 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_outlook_linear4)" }} d="M 333.601562 498.988281 L 179.066406 452.109375 L 507.628906 243.835938 C 535.300781 226.296875 535.230469 185.898438 507.496094 168.457031 L 506.015625 167.527344 L 510.277344 170.175781 L 610.273438 235.042969 C 622.574219 243.019531 629.996094 256.683594 629.996094 271.34375 L 629.996094 310.304688 Z M 333.601562 498.988281 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_outlook_radial0)" }} d="M 410.1875 105.25 C 379.6875 85.464844 340.40625 85.46875 309.90625 105.257812 L 109.742188 235.144531 C 97.445312 243.121094 90.023438 256.78125 90.023438 271.4375 L 90.023438 273.40625 C 90.507812 288.121094 98.25 301.679688 110.757812 309.566406 L 359.644531 466.476562 L 609.160156 309.804688 C 622.121094 301.667969 629.984375 287.441406 629.984375 272.140625 L 629.984375 310.308594 L 629.992188 271.34375 C 629.992188 256.683594 622.566406 243.023438 610.269531 235.042969 Z M 410.1875 105.25 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_outlook_linear5)" }} d="M 315.769531 630.050781 L 536.21875 630.050781 C 587.996094 630.050781 629.96875 588.078125 629.96875 536.300781 L 629.96875 272.140625 C 629.96875 287.441406 622.105469 301.667969 609.148438 309.804688 L 281.242188 515.695312 C 263.554688 526.804688 252.820312 546.222656 252.820312 567.109375 C 252.824219 601.871094 281.003906 630.050781 315.769531 630.050781 Z M 315.769531 630.050781 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_outlook_radial1)" }} d="M 315.769531 630.050781 L 536.21875 630.050781 C 587.996094 630.050781 629.96875 588.078125 629.96875 536.300781 L 629.96875 272.140625 C 629.96875 287.441406 622.105469 301.667969 609.148438 309.804688 L 281.242188 515.695312 C 263.554688 526.804688 252.820312 546.222656 252.820312 567.109375 C 252.824219 601.871094 281.003906 630.050781 315.769531 630.050781 Z M 315.769531 630.050781 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_outlook_radial2)" }} d="M 315.769531 630.050781 L 536.21875 630.050781 C 587.996094 630.050781 629.96875 588.078125 629.96875 536.300781 L 629.96875 272.140625 C 629.96875 287.441406 622.105469 301.667969 609.148438 309.804688 L 281.242188 515.695312 C 263.554688 526.804688 252.820312 546.222656 252.820312 567.109375 C 252.824219 601.871094 281.003906 630.050781 315.769531 630.050781 Z M 315.769531 630.050781 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_outlook_radial3)" }} d="M 405.402344 630.035156 L 183.738281 630.035156 C 131.960938 630.035156 89.988281 588.0625 89.988281 536.285156 L 89.988281 271.945312 C 89.988281 287.21875 97.824219 301.421875 110.742188 309.566406 L 438.324219 516.085938 C 456.257812 527.390625 467.132812 547.113281 467.132812 568.3125 C 467.128906 602.402344 439.492188 630.035156 405.402344 630.035156 Z M 405.402344 630.035156 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_outlook_linear6)" }} d="M 405.402344 630.035156 L 183.738281 630.035156 C 131.960938 630.035156 89.988281 588.0625 89.988281 536.285156 L 89.988281 271.945312 C 89.988281 287.21875 97.824219 301.421875 110.742188 309.566406 L 438.324219 516.085938 C 456.257812 527.390625 467.132812 547.113281 467.132812 568.3125 C 467.128906 602.402344 439.492188 630.035156 405.402344 630.035156 Z M 405.402344 630.035156 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_outlook_radial4)" }} d="M 108.75 345 L 251.25 345 C 278.175781 345 300 366.824219 300 393.75 L 300 536.25 C 300 563.175781 278.175781 585 251.25 585 L 108.75 585 C 81.824219 585 60 563.175781 60 536.25 L 60 393.75 C 60 366.824219 81.824219 345 108.75 345 Z M 108.75 345 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_outlook_radial5)" }} d="M 108.75 345 L 251.25 345 C 278.175781 345 300 366.824219 300 393.75 L 300 536.25 C 300 563.175781 278.175781 585 251.25 585 L 108.75 585 C 81.824219 585 60 563.175781 60 536.25 L 60 393.75 C 60 366.824219 81.824219 345 108.75 345 Z M 108.75 345 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "rgb(100%,100%,100%)", fillOpacity: "1" }} d="M 179.386719 534 C 159.539062 534 143.25 527.789062 130.511719 515.375 C 117.773438 502.960938 111.402344 486.757812 111.402344 466.769531 C 111.402344 445.660156 117.867188 428.589844 130.796875 415.550781 C 143.730469 402.515625 160.660156 396 181.59375 396 C 201.375 396 217.472656 402.238281 229.890625 414.714844 C 242.375 427.191406 248.617188 443.644531 248.617188 464.066406 C 248.617188 485.050781 242.148438 501.964844 229.21875 514.816406 C 216.351562 527.605469 199.742188 534 179.386719 534 Z M 179.960938 507.648438 C 190.777344 507.648438 199.484375 503.953125 206.078125 496.566406 C 212.671875 489.179688 215.96875 478.902344 215.96875 465.742188 C 215.96875 452.023438 212.765625 441.347656 206.367188 433.710938 C 199.964844 426.074219 191.417969 422.257812 180.730469 422.257812 C 169.71875 422.257812 160.851562 426.199219 154.132812 434.082031 C 147.410156 441.90625 144.050781 452.273438 144.050781 465.183594 C 144.050781 478.285156 147.410156 488.652344 154.132812 496.285156 C 160.851562 503.859375 169.460938 507.648438 179.960938 507.648438 Z M 179.960938 507.648438 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "rgb(100%,100%,100%)", fillOpacity: "1" }} d="M 179.332031 535.847656 C 159.5625 535.847656 143.332031 529.472656 130.640625 516.71875 C 117.953125 503.964844 111.605469 487.320312 111.605469 466.789062 C 111.605469 445.105469 118.046875 427.570312 130.929688 414.179688 C 143.8125 400.785156 160.679688 394.089844 181.53125 394.089844 C 201.234375 394.089844 217.273438 400.5 229.644531 413.316406 C 242.082031 426.136719 248.296875 443.035156 248.296875 464.015625 C 248.296875 485.566406 241.855469 502.945312 228.976562 516.144531 C 216.15625 529.28125 199.609375 535.847656 179.332031 535.847656 Z M 179.902344 508.78125 C 190.679688 508.78125 199.355469 504.984375 205.921875 497.398438 C 212.492188 489.808594 215.773438 479.253906 215.773438 465.734375 C 215.773438 451.640625 212.585938 440.675781 206.210938 432.832031 C 199.832031 424.988281 191.320312 421.066406 180.671875 421.066406 C 169.699219 421.066406 160.867188 425.113281 154.171875 433.214844 C 147.476562 441.246094 144.128906 451.898438 144.128906 465.160156 C 144.128906 478.617188 147.476562 489.265625 154.171875 497.109375 C 160.867188 504.890625 169.445312 508.78125 179.902344 508.78125 Z M 179.902344 508.78125 "/>
</g></svg>
      );

    case "onedrive":
      return (
        <svg viewBox="35.98 139.2 648.03 430.85" role="img" aria-label={name || "OneDrive"} className={className}><defs>
<radialGradient id="bi_onedrive_radial0" gradientUnits="userSpaceOnUse" cx="0" cy="0" fx="0" fy="0" r="1" gradientTransform="matrix(130.864814,156.804864,-260.089994,217.063603,48.669602,228.766494)">
<stop offset="0" style={{ stopColor: "rgb(28.235294%,58.039216%,99.607843%)", stopOpacity: "1" }}/>
<stop offset="0.695072" style={{ stopColor: "rgb(3.529412%,20.392157%,70.196078%)", stopOpacity: "1" }}/>
</radialGradient>
<radialGradient id="bi_onedrive_radial1" gradientUnits="userSpaceOnUse" cx="0" cy="0" fx="0" fy="0" r="1" gradientTransform="matrix(-575.289668,663.594003,-491.728488,-426.294267,596.956501,-6.380235)">
<stop offset="0.165327" style={{ stopColor: "rgb(13.72549%,75.294118%,99.607843%)", stopOpacity: "1" }}/>
<stop offset="0.534" style={{ stopColor: "rgb(10.980392%,56.862745%,100%)", stopOpacity: "1" }}/>
</radialGradient>
<radialGradient id="bi_onedrive_radial2" gradientUnits="userSpaceOnUse" cx="0" cy="0" fx="0" fy="0" r="1" gradientTransform="matrix(-136.753383,-114.806698,262.816935,-313.057562,181.196995,240.395994)">
<stop offset="0" style={{ stopColor: "rgb(100%,100%,100%)", stopOpacity: "0.4" }}/>
<stop offset="0.660528" style={{ stopColor: "rgb(67.843137%,75.294118%,100%)", stopOpacity: "0" }}/>
</radialGradient>
<radialGradient id="bi_onedrive_radial3" gradientUnits="userSpaceOnUse" cx="0" cy="0" fx="0" fy="0" r="1" gradientTransform="matrix(-153.638428,-130.000063,197.433014,-233.332948,375.353994,451.43549)">
<stop offset="0" style={{ stopColor: "rgb(1.176471%,22.745098%,80%)", stopOpacity: "1" }}/>
<stop offset="1" style={{ stopColor: "rgb(21.176471%,55.686275%,100%)", stopOpacity: "0" }}/>
</radialGradient>
<radialGradient id="bi_onedrive_radial4" gradientUnits="userSpaceOnUse" cx="0" cy="0" fx="0" fy="0" r="1" gradientTransform="matrix(175.585899,405.198026,-437.434522,189.555055,169.378495,125.589294)">
<stop offset="0.592618" style={{ stopColor: "rgb(20.392157%,39.215686%,89.019608%)", stopOpacity: "0" }}/>
<stop offset="1" style={{ stopColor: "rgb(1.176471%,22.745098%,80%)", stopOpacity: "0.6" }}/>
</radialGradient>
<radialGradient id="bi_onedrive_radial5" gradientUnits="userSpaceOnUse" cx="0" cy="0" fx="0" fy="0" r="1" gradientTransform="matrix(-459.329491,459.329491,-719.614455,-719.614455,589.876499,39.484649)">
<stop offset="0" style={{ stopColor: "rgb(29.411765%,99.215686%,90.980392%)", stopOpacity: "0.898039" }}/>
<stop offset="0.543937" style={{ stopColor: "rgb(29.411765%,99.215686%,90.980392%)", stopOpacity: "0" }}/>
</radialGradient>
<linearGradient id="bi_onedrive_linear0" gradientUnits="userSpaceOnUse" x1="29.999701" y1="37.9823" x2="29.999701" y2="18.398199" gradientTransform="matrix(15,0,0,15,0,0)">
<stop offset="0" style={{ stopColor: "rgb(0%,52.54902%,100%)", stopOpacity: "1" }}/>
<stop offset="0.49" style={{ stopColor: "rgb(0%,73.333333%,100%)", stopOpacity: "1" }}/>
</linearGradient>
<radialGradient id="bi_onedrive_radial6" gradientUnits="userSpaceOnUse" cx="0" cy="0" fx="0" fy="0" r="1" gradientTransform="matrix(273.622108,108.513684,-205.488428,518.148261,296.488495,307.441492)">
<stop offset="0" style={{ stopColor: "rgb(100%,100%,100%)", stopOpacity: "0.4" }}/>
<stop offset="0.785262" style={{ stopColor: "rgb(100%,100%,100%)", stopOpacity: "0" }}/>
</radialGradient>
<radialGradient id="bi_onedrive_radial7" gradientUnits="userSpaceOnUse" cx="0" cy="0" fx="0" fy="0" r="1" gradientTransform="matrix(-305.683909,263.459223,-264.352324,-306.720147,674.845505,249.378004)">
<stop offset="0" style={{ stopColor: "rgb(29.411765%,99.215686%,90.980392%)", stopOpacity: "0.898039" }}/>
<stop offset="0.584724" style={{ stopColor: "rgb(29.411765%,99.215686%,90.980392%)", stopOpacity: "0" }}/>
</radialGradient>
</defs>
<g id="bi_onedrive_surface1">
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_onedrive_radial0)" }} d="M 215.078125 205.089844 C 116.011719 205.09375 41.957031 286.1875 36.382812 376.527344 C 39.835938 395.992188 51.175781 434.429688 68.941406 432.457031 C 91.144531 429.988281 147.066406 432.457031 194.765625 346.105469 C 229.609375 283.027344 301.285156 205.085938 215.078125 205.089844 Z M 215.078125 205.089844 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_onedrive_radial1)" }} d="M 192.171875 238.8125 C 158.871094 291.535156 114.042969 367.085938 98.914062 390.859375 C 80.929688 419.121094 33.304688 407.113281 37.25 366.609375 C 36.863281 369.894531 36.5625 373.210938 36.355469 376.546875 C 29.84375 481.933594 113.398438 569.453125 217.375 569.453125 C 331.96875 569.453125 605.269531 426.671875 577.609375 283.609375 C 548.457031 199.519531 466.523438 139.203125 373.664062 139.203125 C 280.808594 139.203125 221.296875 192.699219 192.171875 238.8125 Z M 192.171875 238.8125 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_onedrive_radial2)" }} d="M 192.171875 238.8125 C 158.871094 291.535156 114.042969 367.085938 98.914062 390.859375 C 80.929688 419.121094 33.304688 407.113281 37.25 366.609375 C 36.863281 369.894531 36.5625 373.210938 36.355469 376.546875 C 29.84375 481.933594 113.398438 569.453125 217.375 569.453125 C 331.96875 569.453125 605.269531 426.671875 577.609375 283.609375 C 548.457031 199.519531 466.523438 139.203125 373.664062 139.203125 C 280.808594 139.203125 221.296875 192.699219 192.171875 238.8125 Z M 192.171875 238.8125 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_onedrive_radial3)" }} d="M 192.171875 238.8125 C 158.871094 291.535156 114.042969 367.085938 98.914062 390.859375 C 80.929688 419.121094 33.304688 407.113281 37.25 366.609375 C 36.863281 369.894531 36.5625 373.210938 36.355469 376.546875 C 29.84375 481.933594 113.398438 569.453125 217.375 569.453125 C 331.96875 569.453125 605.269531 426.671875 577.609375 283.609375 C 548.457031 199.519531 466.523438 139.203125 373.664062 139.203125 C 280.808594 139.203125 221.296875 192.699219 192.171875 238.8125 Z M 192.171875 238.8125 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_onedrive_radial4)" }} d="M 192.171875 238.8125 C 158.871094 291.535156 114.042969 367.085938 98.914062 390.859375 C 80.929688 419.121094 33.304688 407.113281 37.25 366.609375 C 36.863281 369.894531 36.5625 373.210938 36.355469 376.546875 C 29.84375 481.933594 113.398438 569.453125 217.375 569.453125 C 331.96875 569.453125 605.269531 426.671875 577.609375 283.609375 C 548.457031 199.519531 466.523438 139.203125 373.664062 139.203125 C 280.808594 139.203125 221.296875 192.699219 192.171875 238.8125 Z M 192.171875 238.8125 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_onedrive_radial5)" }} d="M 192.171875 238.8125 C 158.871094 291.535156 114.042969 367.085938 98.914062 390.859375 C 80.929688 419.121094 33.304688 407.113281 37.25 366.609375 C 36.863281 369.894531 36.5625 373.210938 36.355469 376.546875 C 29.84375 481.933594 113.398438 569.453125 217.375 569.453125 C 331.96875 569.453125 605.269531 426.671875 577.609375 283.609375 C 548.457031 199.519531 466.523438 139.203125 373.664062 139.203125 C 280.808594 139.203125 221.296875 192.699219 192.171875 238.8125 Z M 192.171875 238.8125 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_onedrive_linear0)" }} d="M 215.699219 569.496094 C 215.699219 569.496094 489.320312 570.035156 535.734375 570.035156 C 619.960938 570.035156 684 501.273438 684 421.03125 C 684 340.789062 618.671875 272.445312 535.734375 272.445312 C 452.792969 272.445312 405.027344 334.492188 369.152344 402.226562 C 327.117188 481.59375 273.488281 568.546875 215.699219 569.496094 Z M 215.699219 569.496094 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_onedrive_radial6)" }} d="M 215.699219 569.496094 C 215.699219 569.496094 489.320312 570.035156 535.734375 570.035156 C 619.960938 570.035156 684 501.273438 684 421.03125 C 684 340.789062 618.671875 272.445312 535.734375 272.445312 C 452.792969 272.445312 405.027344 334.492188 369.152344 402.226562 C 327.117188 481.59375 273.488281 568.546875 215.699219 569.496094 Z M 215.699219 569.496094 "/>
<path style={{ stroke: "none", fillRule: "nonzero", fill: "url(#bi_onedrive_radial7)" }} d="M 215.699219 569.496094 C 215.699219 569.496094 489.320312 570.035156 535.734375 570.035156 C 619.960938 570.035156 684 501.273438 684 421.03125 C 684 340.789062 618.671875 272.445312 535.734375 272.445312 C 452.792969 272.445312 405.027344 334.492188 369.152344 402.226562 C 327.117188 481.59375 273.488281 568.546875 215.699219 569.496094 Z M 215.699219 569.496094 "/>
</g></svg>
      );

    case "sharepoint":
      return (
        <svg viewBox="0 5.9 512 500.1" role="img" aria-label={name || "SharePoint"} className={className}><circle cx="262" cy="148.8" r="142.9" style={{ fill: "#036c70" }}/><circle cx="381" cy="279.8" r="131" style={{ fill: "#1a9ba1" }}/><circle cx="279.8" cy="404.8" r="101.2" style={{ fill: "#37c6d0" }}/><path d="M285.8 134.9V389c-.1 8.8-5.4 16.8-13.6 20.1-2.6 1.1-5.4 1.7-8.2 1.7h-85.3c-.1-2-.1-3.9-.1-6 0-2 0-4 .2-6 2.2-38.1 25.6-71.6 60.6-86.8v-22.1c-77.8-12.3-131-85.4-118.6-163.3.1-.5.2-1.1.3-1.6.6-4 1.4-8 2.5-11.9H264c12 .1 21.7 9.8 21.8 21.8" style={{ opacity: ".1" }}/><path d="M252.1 125h-131c-13.2 77.7 39 151.4 116.7 164.7 2.4.4 4.7.7 7.1 1-36.9 17.5-63.8 67.2-66.1 108.2-.2 2-.3 4-.2 6 0 2 0 3.9.1 6 .2 4 .7 8 1.5 11.9H252c8.8-.1 16.8-5.4 20.1-13.6 1.1-2.6 1.7-5.4 1.7-8.2V146.8c0-12-9.7-21.7-21.7-21.8" style={{ opacity: ".2" }}/><path d="M252.1 125h-131c-13.2 77.7 39 151.4 116.8 164.7 1.6.3 3.2.5 4.8.7-35.7 18.8-61.6 68.4-63.8 108.5h73.2c12-.1 21.7-9.8 21.8-21.8V146.8c-.1-12-9.8-21.7-21.8-21.8" style={{ opacity: ".2" }}/><path d="M240.2 125H121.1c-12.5 73.4 33.5 144 105.6 162.3-27.3 31.2-44.1 70.2-47.9 111.5h61.3c12 0 21.7-9.8 21.8-21.8V146.8c0-12-9.7-21.8-21.7-21.8" style={{ opacity: ".2" }}/><linearGradient id="bi_sharepoint_SVGID_1_" x1="45.507" x2="216.447" y1="-1048.031" y2="-751.97" gradientTransform="translate(0 1156)" gradientUnits="userSpaceOnUse"><stop offset="0" style={{ stopColor: "#058f92" }}/><stop offset=".5" style={{ stopColor: "#038489" }}/><stop offset="1" style={{ stopColor: "#026d71" }}/></linearGradient><path d="M21.8 125h218.3c12.1 0 21.8 9.8 21.8 21.8v218.3c0 12.1-9.8 21.8-21.8 21.8H21.8C9.8 387 0 377.2 0 365.2V146.8c0-12 9.8-21.8 21.8-21.8" style={{ fill: "url(#bi_sharepoint_SVGID_1_)" }}/><path d="M97.5 253.3c-5.1-3.4-9.4-7.9-12.5-13.2-3-5.5-4.5-11.8-4.3-18.1-.3-8.5 2.6-16.9 8.1-23.4 5.8-6.6 13.2-11.4 21.5-14 9.5-3.1 19.4-4.7 29.4-4.5 13.1-.5 26.2 1.4 38.7 5.4v27.4c-5.4-3.3-11.3-5.7-17.5-7.1-6.7-1.6-13.6-2.5-20.5-2.5-7.3-.3-14.5 1.3-21 4.5-5 2.2-8.3 7.1-8.3 12.6 0 3.3 1.3 6.5 3.6 9 2.7 2.8 6 5.1 9.5 6.8 4 2 9.9 4.6 17.9 7.9.9.3 1.7.6 2.5 1q11.7 4.65 22.5 11.1c5.4 3.4 10 7.9 13.3 13.4 3.4 6.2 5 13.2 4.8 20.2.4 8.8-2.3 17.4-7.6 24.4-5.3 6.4-12.3 11.2-20.2 13.6-9.3 2.9-19.1 4.3-28.9 4.2-8.8 0-17.5-.7-26.2-2.1-7.3-1.2-14.4-3.3-21.2-6.2v-28.9c6.5 4.6 13.7 8.1 21.4 10.2 7.7 2.4 15.6 3.7 23.6 3.8 7.4.5 14.8-1.1 21.4-4.5 4.6-2.6 7.4-7.5 7.3-12.8 0-3.7-1.4-7.2-4-9.8-3.3-3.2-7-5.8-11.2-7.8-4.8-2.4-11.8-5.5-21-9.4-7.4-3.1-14.5-6.8-21.1-11.2" style={{ fill: "#fff" }}/></svg>
      );

    case "teams":
      return (
        <svg viewBox="4 4 36 38" role="img" aria-label={name || "Microsoft Teams"} className={className} fill="none"><path fill="url(#bi_microsoft_teams_a)" d="M21.9999 20h12c3.3137 0 6 2.6863 6 6v10c0 3.3137-2.6863 6-6 6s-6-2.6863-6-6V26c0-3.3137-2.6863-6-6-6"/><path fill="url(#bi_microsoft_teams_b)" d="M7.99988 24c0-3.3137 2.68632-6 6.00002-6h8c3.3137 0 6 2.6863 6 6v12c0 3.3137 2.6863 6 6 6l-16.0001-.0001c-5.5228 0-9.99992-4.4771-9.99992-10z"/><path fill="url(#bi_microsoft_teams_c)" fillOpacity=".7" d="M7.99988 24c0-3.3137 2.68632-6 6.00002-6h8c3.3137 0 6 2.6863 6 6v12c0 3.3137 2.6863 6 6 6l-16.0001-.0001c-5.5228 0-9.99992-4.4771-9.99992-10z"/><path fill="url(#bi_microsoft_teams_d)" fillOpacity=".7" d="M7.99988 24c0-3.3137 2.68632-6 6.00002-6h8c3.3137 0 6 2.6863 6 6v12c0 3.3137 2.6863 6 6 6l-16.0001-.0001c-5.5228 0-9.99992-4.4771-9.99992-10z"/><path fill="url(#bi_microsoft_teams_e)" d="M32.9999 18c2.7614 0 5-2.2386 5-5s-2.2386-5-5-5-5 2.2386-5 5 2.2386 5 5 5"/><path fill="url(#bi_microsoft_teams_f)" fillOpacity=".46" d="M32.9999 18c2.7614 0 5-2.2386 5-5s-2.2386-5-5-5-5 2.2386-5 5 2.2386 5 5 5"/><path fill="url(#bi_microsoft_teams_g)" fillOpacity=".4" d="M32.9999 18c2.7614 0 5-2.2386 5-5s-2.2386-5-5-5-5 2.2386-5 5 2.2386 5 5 5"/><path fill="url(#bi_microsoft_teams_h)" d="M17.9999 16c3.3137 0 6-2.6863 6-6 0-3.31371-2.6863-6-6-6s-6 2.68629-6 6c0 3.3137 2.6863 6 6 6"/><path fill="url(#bi_microsoft_teams_i)" fillOpacity=".6" d="M17.9999 16c3.3137 0 6-2.6863 6-6 0-3.31371-2.6863-6-6-6s-6 2.68629-6 6c0 3.3137 2.6863 6 6 6"/><path fill="url(#bi_microsoft_teams_j)" fillOpacity=".5" d="M17.9999 16c3.3137 0 6-2.6863 6-6 0-3.31371-2.6863-6-6-6s-6 2.68629-6 6c0 3.3137 2.6863 6 6 6"/><rect width="16" height="16" x="4" y="23" fill="url(#bi_microsoft_teams_k)" rx="3.25"/><rect width="16" height="16" x="4" y="23" fill="url(#bi_microsoft_teams_l)" fillOpacity=".7" rx="3.25"/><path fill="#fff" d="M15.4792 28.1054h-2.4471v7.466h-2.0648v-7.466H8.52014v-1.6768h6.95906z"/><defs><radialGradient id="bi_microsoft_teams_a" cx="0" cy="0" r="1" gradientTransform="matrix(13.4784 0 0 33.2694 39.7967 22.1739)" gradientUnits="userSpaceOnUse"><stop stopColor="#a98aff"/><stop offset=".14" stopColor="#8c75ff"/><stop offset=".565" stopColor="#5f50e2"/><stop offset=".9" stopColor="#3c2cb8"/></radialGradient><radialGradient id="bi_microsoft_teams_b" cx="0" cy="0" r="1" gradientTransform="rotate(68.1539 -7.71566095 14.71355834)scale(32.752 33.1231)" gradientUnits="userSpaceOnUse"><stop stopColor="#85c2ff"/><stop offset=".69" stopColor="#7588ff"/><stop offset="1" stopColor="#6459fe"/></radialGradient><radialGradient id="bi_microsoft_teams_d" cx="0" cy="0" r="1" gradientTransform="rotate(113.326 8.09285255 17.64474501)scale(19.2186 15.4273)" gradientUnits="userSpaceOnUse"><stop stopColor="#bd96ff"/><stop offset=".686685" stopColor="#bd96ff" stopOpacity="0"/></radialGradient><radialGradient id="bi_microsoft_teams_e" cx="0" cy="0" r="1" gradientTransform="matrix(0 -10 12.6216 0 32.9999 11.5714)" gradientUnits="userSpaceOnUse"><stop offset=".268201" stopColor="#6868f7"/><stop offset="1" stopColor="#3923b1"/></radialGradient><radialGradient id="bi_microsoft_teams_f" cx="0" cy="0" r="1" gradientTransform="rotate(40.0516 -.03068196 44.8729095)scale(7.14629 10.3363)" gradientUnits="userSpaceOnUse"><stop offset=".270711" stopColor="#a1d3ff"/><stop offset=".813393" stopColor="#a1d3ff" stopOpacity="0"/></radialGradient><radialGradient id="bi_microsoft_teams_g" cx="0" cy="0" r="1" gradientTransform="rotate(-41.6581 32.11799918 -43.41948423)scale(8.51275 20.8824)" gradientUnits="userSpaceOnUse"><stop stopColor="#e3acfd"/><stop offset=".816041" stopColor="#9fa2ff" stopOpacity="0"/></radialGradient><radialGradient id="bi_microsoft_teams_h" cx="0" cy="0" r="1" gradientTransform="matrix(0 -12 15.146 0 17.9999 8.28571)" gradientUnits="userSpaceOnUse"><stop offset=".268201" stopColor="#8282ff"/><stop offset="1" stopColor="#3923b1"/></radialGradient><radialGradient id="bi_microsoft_teams_i" cx="0" cy="0" r="1" gradientTransform="rotate(40.0516 -3.15465147 21.41641466)scale(8.57554 12.4035)" gradientUnits="userSpaceOnUse"><stop offset=".270711" stopColor="#a1d3ff"/><stop offset=".813393" stopColor="#a1d3ff" stopOpacity="0"/></radialGradient><radialGradient id="bi_microsoft_teams_j" cx="0" cy="0" r="1" gradientTransform="rotate(-41.6581 20.38180375 -26.51566158)scale(10.2153 25.0589)" gradientUnits="userSpaceOnUse"><stop stopColor="#e3acfd"/><stop offset=".816041" stopColor="#9fa2ff" stopOpacity="0"/></radialGradient><radialGradient id="bi_microsoft_teams_k" cx="0" cy="0" r="1" gradientTransform="rotate(45 -25.76345597 16.32842712)scale(22.6274)" gradientUnits="userSpaceOnUse"><stop offset=".046875" stopColor="#688eff"/><stop offset=".946875" stopColor="#230f94"/></radialGradient><radialGradient id="bi_microsoft_teams_l" cx="0" cy="0" r="1" gradientTransform="matrix(0 11.2 -13.0702 0 12 32.6)" gradientUnits="userSpaceOnUse"><stop offset=".570647" stopColor="#6965f6" stopOpacity="0"/><stop offset="1" stopColor="#8f8fff"/></radialGradient><linearGradient id="bi_microsoft_teams_c" x1="20.5936" x2="20.5936" y1="18" y2="42" gradientUnits="userSpaceOnUse"><stop offset=".801159" stopColor="#6864f6" stopOpacity="0"/><stop offset="1" stopColor="#5149de"/></linearGradient></defs></svg>
      );

    // ── Atlassian ──
    case "atlassian":
    case "jira":
      return (
        <svg viewBox="0 0 512 512" role="img" aria-label={name || "Jira"} className={className}>
          <path d="M490.6 7.4H243.9c0 59.6 49.9 108 111.2 108h45.6v42.2c0 59.6 49.9 108 111.2 108V28.1c.1-11.7-9.2-20.7-21.3-20.7" fill="#2684ff" />
          <linearGradient id="bi_jira_a" x1="380.896" x2="279.145" y1="390.609" y2="282.574" gradientTransform="matrix(1 0 0 -1 0 514)" gradientUnits="userSpaceOnUse">
            <stop offset=".176" stopColor="#0052cc" />
            <stop offset="1" stopColor="#2684ff" />
          </linearGradient>
          <path d="M368.7 126.5H121.9c0 59.6 49.9 108 111.2 108h45.6v42.9c0 59.6 49.9 108 111.2 108V147.3c.2-11.1-9.1-20.8-21.2-20.8" fill="url(#bi_jira_a)" />
          <linearGradient id="bi_jira_b" x1="265.965" x2="148.117" y1="270.661" y2="152.607" gradientTransform="matrix(1 0 0 -1 0 514)" gradientUnits="userSpaceOnUse">
            <stop offset=".176" stopColor="#0052cc" />
            <stop offset="1" stopColor="#2684ff" />
          </linearGradient>
          <path d="M246.7 246.3H0c0 59.6 49.9 108 111.2 108h45.6v42.2c0 59.6 49.9 108 111.2 108V267.1c.1-11.8-9.9-20.8-21.3-20.8" fill="url(#bi_jira_b)" />
        </svg>
      );

    case "confluence":
      return (
        <svg viewBox="0 0 512 512" role="img" aria-label={name || "Confluence"} className={className}>
          <linearGradient id="bi_confluence_a" x1="486.536" x2="166.129" y1="-19.126" y2="164.988" gradientTransform="matrix(1 0 0 -1 0 514.17)" gradientUnits="userSpaceOnUse">
            <stop offset=".18" stopColor="#0052cc" />
            <stop offset="1" stopColor="#2684ff" />
          </linearGradient>
          <path d="M18.6 385.6c-5.3 8.6-11.2 18.7-16.3 26.6-4.5 7.6-2.1 17.5 5.5 22.2l105.9 65.2c7.7 4.7 17.7 2.4 22.4-5.3 0-.1.1-.2.1-.2 4.2-7.1 9.7-16.3 15.6-26.2 42-69.2 84.2-60.8 160.2-24.4l105 49.9c8.1 3.9 17.8.4 21.7-7.7.1-.1.1-.3.2-.4l50.4-114.1c3.6-8.1-.1-17.6-8.1-21.3-22.2-10.4-66.2-31.2-105.9-50.3-142.6-69.5-263.9-65-356.7 86" fill="url(#bi_confluence_a)" />
          <linearGradient id="bi_confluence_b" x1="159.132" x2="-161.357" y1="2387.814" y2="2572.01" gradientTransform="matrix(-1 0 0 1 184.52 -2408.71)" gradientUnits="userSpaceOnUse">
            <stop offset=".18" stopColor="#0052cc" />
            <stop offset="1" stopColor="#2684ff" />
          </linearGradient>
          <path d="M493.4 126.8c5.3-8.6 11.2-18.7 16.3-26.6 4.5-7.6 2.1-17.5-5.5-22.2L398.4 12.8c-7.5-5-17.6-3.1-22.6 4.4-.2.3-.4.6-.6 1-4.2 7.1-9.7 16.3-15.6 26.2-42 69.2-84.2 60.8-160.2 24.4L94.6 19.1c-8.1-3.9-17.8-.4-21.7 7.7-.1.1-.1.3-.2.4L22.2 141.3c-3.6 8.1.1 17.6 8.1 21.3 22.2 10.4 66.3 31.2 106 50.4 143 69.2 264.3 64.6 357.1-86.2" fill="url(#bi_confluence_b)" />
        </svg>
      );

    case "trello":
      return (
        <svg viewBox="0 0 512 512" role="img" aria-label={name || "Trello"} className={className}><path d="M50 53h411v381H50z" style={{ fillRule: "evenodd", clipRule: "evenodd", fill: "#fff" }}/><linearGradient id="bi_trello_trello_svg__a" x1="-36.91" x2="-36.91" y1="627.368" y2="647.678" gradientTransform="matrix(25.2082 0 0 -25.1919 1186.435 16316.43)" gradientUnits="userSpaceOnUse"><stop offset="0" style={{ stopColor: "#0052cc" }}/><stop offset="1" style={{ stopColor: "#2684ff" }}/></linearGradient><path d="M451.2.2H60.9C27.3.2 0 27.4 0 60.9v389.8c-.1 16.2 6.3 31.7 17.7 43.2s26.9 17.9 43.1 17.9h390.4c16.2 0 31.7-6.5 43.1-17.9s17.8-27 17.7-43.2V60.9C512 27.4 484.8.2 451.2.2M220.8 368.7c0 5.4-2.2 10.6-6 14.4s-9.1 5.9-14.5 5.9H115c-11.2 0-20.2-9.1-20.2-20.3V114.8c0-11.2 9-20.2 20.2-20.3h85.3c11.2 0 20.2 9.1 20.3 20.3zm196.9-116.6c0 5.4-2.2 10.6-6 14.4-3.9 3.8-9.1 5.9-14.5 5.8h-85.3c-11.2 0-20.2-9.1-20.3-20.3V114.8c0-11.2 9.1-20.2 20.3-20.3h85.3c11.2 0 20.2 9.1 20.2 20.3z" style={{ fillRule: "evenodd", clipRule: "evenodd", fill: "url(#bi_trello_trello_svg__a)" }}/></svg>
      );

    case "bitbucket":
      return (
        <svg viewBox="0 25.8 511.9 460.3" role="img" aria-label={name || "Bitbucket"} className={className}>
          <path d="M202.5 330.9h106.9l25.8-150.6H174.1z" fill="none" />
          <path d="M16.6 25.8C7.6 25.7.1 32.9 0 42c0 1 .1 1.9.2 2.8l69.6 422.7c1.8 10.7 11 18.5 21.8 18.6h334.1c8.1.1 15.1-5.8 16.4-13.8l69.6-427.5c1.4-8.9-4.6-17.4-13.6-18.8-.9-.2-1.9-.2-2.8-.2zm293.2 305.5H203.2l-28.9-150.8h161.3z" fill="#2684ff" />
          <linearGradient id="bi_bitbucket_a" x1="-703.576" x2="-703.703" y1="796.173" y2="796.039" gradientTransform="matrix(1996.6343 0 0 -1480.3047 1405309.125 1178801.625)" gradientUnits="userSpaceOnUse">
            <stop offset=".18" stopColor="#0052cc" />
            <stop offset="1" stopColor="#2684ff" />
          </linearGradient>
          <path d="M489.2 180.3H335.4L309.6 331H203L77.2 480.3c4 3.4 9.1 5.4 14.3 5.4h333.9c8.1.1 15.1-5.8 16.4-13.8z" fill="url(#bi_bitbucket_a)" />
        </svg>
      );

    // ── Dev Platforms ──
    case "github":
      return (
        <svg viewBox="0 0 24 24" role="img" aria-label={name || "GitHub"} className={className} fill="currentColor">
          <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
        </svg>
      );

    case "gitlab":
      return (
        <svg viewBox="93.97 97.52 192.05 184.99" role="img" aria-label={name || "GitLab"} className={className}>
          <path d="m282.83 170.73-.27-.69-26.14-68.22a6.8 6.8 0 0 0-2.69-3.24 7 7 0 0 0-8 .43 7 7 0 0 0-2.32 3.52l-17.65 54h-71.47l-17.65-54a6.86 6.86 0 0 0-2.32-3.53 7 7 0 0 0-8-.43 6.87 6.87 0 0 0-2.69 3.24L97.44 170l-.26.69a48.54 48.54 0 0 0 16.1 56.1l.09.07.24.17 39.82 29.82 19.7 14.91 12 9.06a8.07 8.07 0 0 0 9.76 0l12-9.06 19.7-14.91 40.06-30 .1-.08a48.56 48.56 0 0 0 16.08-56.04" fill="#e24329" />
          <path d="m282.83 170.73-.27-.69a88.3 88.3 0 0 0-35.15 15.8L190 229.25c19.55 14.79 36.57 27.64 36.57 27.64l40.06-30 .1-.08a48.56 48.56 0 0 0 16.1-56.08" fill="#fc6d26" />
          <path d="m153.43 256.89 19.7 14.91 12 9.06a8.07 8.07 0 0 0 9.76 0l12-9.06 19.7-14.91S209.55 244 190 229.25c-19.55 14.75-36.57 27.64-36.57 27.64" fill="#fca326" />
          <path d="M132.58 185.84A88.2 88.2 0 0 0 97.44 170l-.26.69a48.54 48.54 0 0 0 16.1 56.1l.09.07.24.17 39.82 29.82L190 229.21Z" fill="#fc6d26" />
        </svg>
      );

    case "vercel":
      return (
        <svg viewBox="0 0 24 24" role="img" aria-label={name || "Vercel"} className={className} fill="currentColor">
          <path d="M12 2L23 21H1L12 2z" />
        </svg>
      );

    case "supabase":
      return (
        <svg viewBox="0 0 512 512" role="img" aria-label={name || "Supabase"} className={className}>
          <linearGradient id="bi_supabase_a" x1="237.109" x2="419.106" y1="223.219" y2="146.89" gradientTransform="matrix(1 0 0 -1 0 513)" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#249361" />
            <stop offset="1" stopColor="#3ecf8e" />
          </linearGradient>
          <path d="M297.6 501c-12.9 16.3-39.2 7.4-39.5-13.4L253.6 183h204.8c37.1 0 57.8 42.8 34.7 71.9z" fill="url(#bi_supabase_a)" />
          <linearGradient id="bi_supabase_b" x1="245.829" x2="328.829" y1="411.681" y2="255.438" gradientTransform="matrix(1 0 0 -1 0 513)" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#000" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </linearGradient>
          <path d="M297.6 501c-12.9 16.3-39.2 7.4-39.5-13.4L253.6 183h204.8c37.1 0 57.8 42.8 34.7 71.9z" fill="url(#bi_supabase_b)" fillOpacity=".2" />
          <path d="M214.4 11c12.9-16.3 39.2-7.4 39.5 13.4l2 304.5H53.7c-37.1 0-57.8-42.8-34.7-71.9z" fill="#3ecf8e" />
        </svg>
      );

    case "cloudflare":
      return (
        <svg viewBox="0 140.2 512 231.6" role="img" aria-label={name || "Cloudflare"} className={className}><path d="m404.7 240-10.6-4.2c-49.9 112.3-248.5 44-260.5 77.5-2 22.6 108.5 4.3 187.4 8.1 24.1 1.2 36.2 19.3 25.9 49l20.1.1c23.2-72.4 97.4-35.5 100.5-59.4-5-15.8-85.1-.1-62.8-71.1" style={{ fill: "#fff" }} transform="translate(0 -1)"/><path d="M352.7 357.9c3.2-10.6 2.1-21.2-3.2-27.6s-12.7-10.6-22.3-11.7l-184.8-2.1c-1.1 0-2.1-1.1-3.2-1.1-1.1-1.1-1.1-2.1 0-3.2 1.1-2.1 2.1-3.2 4.2-3.2l185.9-2.1c22.3-1.1 45.7-19.1 54.2-40.4l10.6-27.6c0-1.1 1.1-2.1 0-3.2-11.7-54.2-60.5-94.5-117.9-94.5-53.1 0-98.8 34-114.7 81.8-10.6-7.4-23.4-11.7-38.2-10.6-25.5 2.1-45.7 23.4-48.9 48.9-1.1 6.4 0 12.7 1.1 19.1-41.5 1-75.5 35-75.5 77.5 0 4.2 0 7.4 1.1 11.7 0 2.1 2.1 3.2 3.2 3.2h341c2.1 0 4.3-1.1 4.3-3.2z" style={{ fill: "#f4811f" }} transform="translate(0 -1)"/><path d="M411.1 238.9h-5.3c-1.1 0-2.1 1.1-3.2 2.1l-7.4 25.5c-3.2 10.6-2.1 21.2 3.2 27.6s12.7 10.6 22.3 11.7L460 308c1.1 0 2.1 1.1 3.2 1.1 1.1 1.1 1.1 2.1 0 3.2-1.1 2.1-2.1 3.2-4.2 3.2l-40.4 2.1c-22.3 1.1-45.7 19.1-54.2 40.4l-2.1 9.6c-1.1 1.1 0 3.2 2.1 3.2h140.2c2.1 0 3.2-1.1 3.2-3.2 2.1-8.5 4.2-18.1 4.2-27.6 0-55.4-45.7-101.1-100.9-101.1" style={{ fill: "#faad3f" }} transform="translate(0 -1)"/></svg>
      );

    case "posthog":
      return (
        <svg viewBox="0 0 52 28" role="img" aria-label={name || "PostHog"} className={className}><path fill="url(#bi_posthog_logo-jump-p6)" d="M10.74 7.16 4.54.8A2.66 2.66 0 0 0 0 2.66V7.5l10.74 11.18z"/><path fill="url(#bi_posthog_logo-jump-p7)" d="M9.19 28h1.55v-9.32L0 7.5v10.73z"/><path fill="url(#bi_posthog_logo-jump-p8)" d="M0 25.41A2.6 2.6 0 0 0 2.58 28H9.2L0 18.23z"/><path fill="url(#bi_posthog_logo-jump-p3)" d="M10.74 2.66v4.5l11.22 11.52V7.63L15.3.8a2.66 2.66 0 0 0-4.56 1.86"/><path fill="url(#bi_posthog_logo-jump-p4)" d="M10.74 28h8.96l-8.96-9.32z"/><path fill="url(#bi_posthog_logo-jump-p5)" d="M10.74 7.16v11.52L19.7 28h2.26v-9.32z"/><path fill="url(#bi_posthog_logo-jump-p0)" d="M21.96 2.67v4.96l11.3 11.6h.02V7.75L26.63.85a2.8 2.8 0 0 0-2-.85 2.67 2.67 0 0 0-2.67 2.67"/><path fill="url(#bi_posthog_logo-jump-p1)" d="M21.96 7.63v11.05L31.03 28h2.25v-8.75z"/><path fill="url(#bi_posthog_logo-jump-p2)" d="M21.96 28h9.07l-9.07-9.32z"/><path fill="#111" d="M51.66 25.22A1.9 1.9 0 0 0 50 23.33l-.34-.04c-1-.13-1.94-.6-2.65-1.33L33.28 7.75V28H49a2.66 2.66 0 0 0 2.67-2.67zM39.2 23.54h-.09a1.78 1.78 0 1 1 .1 0"/><defs><linearGradient id="bi_posthog_logo-jump-p0" x1="21.96" x2="33.28" y1="9.62" y2="9.62" gradientUnits="userSpaceOnUse"><stop stopColor="#ffd849"/><stop offset=".96" stopColor="#fbae01"/></linearGradient><linearGradient id="bi_posthog_logo-jump-p1" x1="21.96" x2="33.28" y1="17.81" y2="17.81" gradientUnits="userSpaceOnUse"><stop stopColor="#ffb700"/><stop offset="1" stopColor="#f9aa01"/></linearGradient><linearGradient id="bi_posthog_logo-jump-p2" x1="21.96" x2="31.03" y1="23.34" y2="23.34" gradientUnits="userSpaceOnUse"><stop stopColor="#ff9500"/><stop offset="1" stopColor="#f8aa00"/></linearGradient><linearGradient id="bi_posthog_logo-jump-p3" x1="10.74" x2="21.96" y1="9.34" y2="9.34" gradientUnits="userSpaceOnUse"><stop stopColor="#ff651e"/><stop offset="1" stopColor="#e4400a"/></linearGradient><linearGradient id="bi_posthog_logo-jump-p4" x1="10.74" x2="19.7" y1="23.34" y2="23.34" gradientUnits="userSpaceOnUse"><stop stopColor="#c42c00"/><stop offset="1" stopColor="#d63600"/></linearGradient><linearGradient id="bi_posthog_logo-jump-p5" x1="10.74" x2="21.96" y1="17.58" y2="17.58" gradientUnits="userSpaceOnUse"><stop stopColor="#ef3c00"/><stop offset="1" stopColor="#d63601"/></linearGradient><linearGradient id="bi_posthog_logo-jump-p6" x1="0" x2="10.74" y1="9.34" y2="9.34" gradientUnits="userSpaceOnUse"><stop stopColor="#3f80ff"/><stop offset="1" stopColor="#084fe0"/></linearGradient><linearGradient id="bi_posthog_logo-jump-p7" x1="0" x2="10.74" y1="17.75" y2="17.75" gradientUnits="userSpaceOnUse"><stop stopColor="#0255ff"/><stop offset="1" stopColor="#0145d2"/></linearGradient><linearGradient id="bi_posthog_logo-jump-p8" x1="0" x2="9.19" y1="23.11" y2="23.11" gradientUnits="userSpaceOnUse"><stop stopColor="#0041c6"/><stop offset="1" stopColor="#0045d0"/></linearGradient></defs></svg>
      );

    case "sentry":
      return (
        <svg viewBox="-0.05 27.99 512.05 456.01" role="img" aria-label={name || "Sentry"} className={className}><path d="M505.4 460.4c8.8-14.8 8.8-33.2 0-48L296.8 51c-8.4-14.6-24.1-23.4-40.9-23-16.8-.2-32.4 8.5-40.9 23l-67.2 117.1 16.6 10.2c50.3 28.9 92 70.6 120.9 120.9 25.8 44.3 40.7 94 43.5 145.2h-47.3c-3-42.8-15.7-84.4-37.1-121.5-24.6-43.4-60.4-79.4-103.6-104.3l-17.3-9.6-62.7 108.7L77.4 328c42.4 24.8 70.9 67.8 77.4 116.4H46.1c-2.7-.1-5.1-1.5-6.4-3.8-1.6-2.5-1.6-5.8 0-8.3l30.7-51.2c-10.2-8.8-21.9-15.8-34.5-20.5L6.4 413c-8.6 14.6-8.6 32.7 0 47.3 8.3 14.7 24 23.8 40.9 23.7h148.4v-20.5c0-34.3-8.8-68-25.6-97.9-14.1-24.1-33-45-55.6-61.4l23.7-40.9c29.6 20.5 54.3 47.4 72.3 78.7 21.3 37 32.6 78.9 32.6 121.5v19.2h126v-19.2c-.1-64.7-17.3-128.3-49.9-184.2-28.7-50.7-69-93.9-117.7-126l48-83.2c1.3-2.3 3.7-3.8 6.4-3.8 2.7.1 5.1 1.5 6.4 3.8l209.2 361.4c1.4 2.4 1.4 5.3 0 7.7a6.88 6.88 0 0 1-6.4 3.8h-49.3v39.7h49.3c16.8.2 32.3-8.9 40.3-23.7z"/></svg>
      );

    // ── Communication & Productivity ──
    case "slack":
      return (
        <svg viewBox="0 0 512 512" role="img" aria-label={name || "Slack"} className={className}>
          <path d="M107.9 323.6c0 29.7-24 53.8-53.8 53.8S.3 353.4.3 323.6c0-29.7 24-53.8 53.8-53.8h53.8zm26.9 0c0-29.7 24-53.8 53.8-53.8s53.8 24 53.8 53.8V458c0 29.7-24 53.8-53.8 53.8s-53.8-24-53.8-53.8z" fill="#e01e5a" />
          <path d="M188.6 107.7c-29.7 0-53.8-24-53.8-53.8S158.8.1 188.6.1s53.8 24 53.8 53.8v53.8zm0 27.3c29.7 0 53.8 24 53.8 53.8s-24 53.8-53.8 53.8H53.8C24 242.6 0 218.5 0 188.8S24 135 53.8 135z" fill="#36c5f0" />
          <path d="M404.1 188.8c0-29.7 24-53.8 53.8-53.8s53.8 24 53.8 53.8-24 53.8-53.8 53.8h-53.8zm-26.9 0c0 29.7-24 53.8-53.8 53.8-29.7 0-53.8-24-53.8-53.8V54c0-29.7 24-53.8 53.8-53.8s53.8 24 53.8 53.8z" fill="#2eb67d" />
          <path d="M323.4 404.3c29.7 0 53.8 24 53.8 53.8 0 29.7-24 53.8-53.8 53.8-29.7 0-53.8-24-53.8-53.8v-53.8zm0-26.9c-29.7 0-53.8-24-53.8-53.8s24-53.8 53.8-53.8h134.8c29.7 0 53.8 24 53.8 53.8 0 29.7-24 53.8-53.8 53.8z" fill="#ecb22e" />
        </svg>
      );

    case "discord":
      return (
        <svg viewBox="0.02 57.8 511.92 396.3" role="img" aria-label={name || "Discord"} className={className}>
          <path d="M433.7 91a416.5 416.5 0 0 0-105.6-33.2c-4.6 8.2-9.9 19.3-13.5 28.1-39.4-5.9-78.4-5.9-117.1 0-3.7-8.8-9.1-19.9-13.7-28.1-37.1 6.4-72.6 17.7-105.7 33.3-66.8 101-85 199.5-75.9 296.6 44.3 33.1 87.3 53.2 129.6 66.4 10.4-14.4 19.7-29.6 27.7-45.7-15.3-5.8-29.9-13-43.7-21.3 3.7-2.7 7.2-5.6 10.7-8.5 84.2 39.4 175.8 39.4 259 0 3.5 2.9 7.1 5.8 10.7 8.5-13.9 8.3-28.5 15.5-43.8 21.3 8 16 17.3 31.3 27.7 45.7 42.3-13.2 85.3-33.3 129.6-66.4 10.8-112.5-18-210.1-76-296.7M170.9 328c-25.3 0-46-23.6-46-52.4s20.3-52.4 46-52.4 46.5 23.6 46 52.4c.1 28.8-20.2 52.4-46 52.4m170.2 0c-25.3 0-46-23.6-46-52.4s20.3-52.4 46-52.4 46.5 23.6 46 52.4c0 28.8-20.3 52.4-46 52.4" fill="#5865f2" />
        </svg>
      );

    case "zoom":
      return (
        <svg viewBox="0 0 512 512" role="img" aria-label={name || "Zoom"} className={className}><path d="m256 512c141.4 0 256-114.6 256-256S397.4 0 256 0 0 114.6 0 256s114.6 256 256 256" fill="#2196f3"/><path d="m150.2 329.2h169.3V205c0-18.7-15.2-33.9-33.9-33.9H116.4v124.2c0 18.7 15.1 33.9 33.8 33.9M342.1 284l67.7 45.1v-158l-67.7 45.2z" fill="#fff" fillRule="evenodd"/></svg>
      );

    case "notion":
      return (
        <svg viewBox="0 0 24 24" role="img" aria-label={name || "Notion"} className={className} fill="currentColor">
          <path d="M4.46 4.21c.75.6 1.03.56 2.43.46l13.22-.79c.28 0 .05-.28-.05-.33L17.86 1.97c-.42-.33-.98-.7-2.06-.61L3.01 2.3c-.47.04-.56.28-.37.46zm.79 3.08v13.9c0 .75.38 1.03 1.22.98l14.52-.84c.84-.05.94-.56.94-1.17V6.35c0-.6-.24-.93-.75-.89l-15.18.89c-.56.05-.75.33-.75.93zm14.34.75c.09.42 0 .84-.42.88l-.7.14v10.27c-.61.33-1.17.51-1.64.51-.75 0-.93-.23-1.5-.93l-4.57-7.19v6.95L12.21 19s0 .84-1.17.84l-3.22.19c-.1-.19 0-.66.33-.75l.84-.24V9.85l-1.17-.09c-.1-.42.14-1.03.8-1.08l3.45-.23 4.76 7.28v-6.44l-1.21-.14c-.1-.51.28-.89.74-.93zM1.94 1.03l13.3-.98c1.64-.14 2.06-.05 3.09.7l4.25 2.99c.7.51.93.65.93 1.21v16.38c0 1.03-.37 1.63-1.68 1.73l-15.46.93c-.98.05-1.45-.09-1.96-.75l-3.13-4.06c-.56-.75-.79-1.3-.79-1.96V2.67c0-.84.37-1.54 1.45-1.64z" />
        </svg>
      );

    case "linear":
      return (
        <svg viewBox="0 0 100 100" role="img" aria-label={name || "Linear"} className={className} fill="none">
          <path fill="currentColor" d="M1.22541 61.5228c-.2225-.9485.90748-1.5459 1.59638-.857L39.3342 97.1782c.6889.6889.0915 1.8189-.857 1.5964C20.0515 94.4522 5.54779 79.9485 1.22541 61.5228ZM.00189135 46.8891c-.01764375.2833.08887215.5599.28957165.7606L52.3503 99.7085c.2007.2007.4773.3075.7606.2896 2.3692-.1476 4.6938-.46 6.9624-.9259.7645-.157 1.0301-1.0963.4782-1.6481L2.57595 39.4485c-.55186-.5519-1.49117-.2863-1.648174.4782-.465915 2.2686-.77832 4.5932-.92588465 6.9624ZM4.21093 29.7054c-.16649.3738-.08169.8106.20765 1.1l64.77602 64.776c.2894.2894.7262.3742 1.1.2077 1.7861-.7956 3.5171-1.6927 5.1855-2.684.5521-.328.6373-1.0867.1832-1.5407L8.43566 24.3367c-.45409-.4541-1.21271-.3689-1.54074.1832-.99132 1.6684-1.88843 3.3994-2.68399 5.1855ZM12.6587 18.074c-.3701-.3701-.393-.9637-.0443-1.3541C21.7795 6.45931 35.1114 0 49.9519 0 77.5927 0 100 22.4073 100 50.0481c0 14.8405-6.4593 28.1724-16.7199 37.3375-.3903.3487-.984.3258-1.3542-.0443L12.6587 18.074Z" />
        </svg>
      );

    case "clickup":
      return (
        <svg viewBox="0 0 54.8 65.8" role="img" aria-label={name || "ClickUp"} className={className}>
 
 <g>
  <linearGradient id="bi_clickup_SVGID_1_" gradientUnits="userSpaceOnUse" x1="0" y1="15.0492" x2="54.8446" y2="15.0492" gradientTransform="matrix(1 0 0 -1 0 69.3604)">
   <stop offset="0" style={{ stopColor: "#8930FD" }}>
   </stop>
   <stop offset="1" style={{ stopColor: "#49CCF9" }}>
   </stop>
  </linearGradient>
  <path style={{ fillRule: "evenodd", clipRule: "evenodd", fill: "url(#bi_clickup_SVGID_1_)" }} d="M0,50.6l10.1-7.8c5.4,7,11.1,10.3,17.4,10.3c6.3,0,11.9-3.2,17-10.2l10.3,7.6c-7.4,10-16.6,15.3-27.3,15.3
		C16.9,65.8,7.6,60.5,0,50.6z">
  </path>
  <linearGradient id="bi_clickup_SVGID_2_" gradientUnits="userSpaceOnUse" x1="1.1953" y1="53.166" x2="53.7447" y2="53.166" gradientTransform="matrix(1 0 0 -1 0 69.3604)">
   <stop offset="0" style={{ stopColor: "#FF02F0" }}>
   </stop>
   <stop offset="1" style={{ stopColor: "#FFC800" }}>
   </stop>
  </linearGradient>
  <path style={{ fillRule: "evenodd", clipRule: "evenodd", fill: "url(#bi_clickup_SVGID_2_)" }} d="M27.5,16.9l-18,15.5l-8.3-9.7L27.6,0l26.2,22.7l-8.4,9.6L27.5,16.9z">
  </path>
 </g></svg>
      );

    case "asana":
      return (
        <svg viewBox="781.36 0 944.89 873.38" role="img" aria-label={name || "Asana"} className={className}><radialGradient id="bi_asana_a" cx="943.992" cy="1221.416" r=".663" gradientTransform="matrix(944.8934 0 0 -873.3772 -890717.875 1067234.75)" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#ffb900"/><stop offset=".6" stopColor="#f95d8f"/><stop offset=".999" stopColor="#f95353"/></radialGradient><path fill="url(#bi_asana_a)" d="M1520.766 462.371c-113.508 0-205.508 92-205.508 205.488 0 113.499 92 205.518 205.508 205.518 113.489 0 205.488-92.019 205.488-205.518 0-113.488-91.999-205.488-205.488-205.488m-533.907.01c-113.489.01-205.498 91.99-205.498 205.488 0 113.489 92.009 205.498 205.498 205.498 113.498 0 205.508-92.009 205.508-205.498 0-113.499-92.01-205.488-205.518-205.488zm472.447-256.883c0 113.489-91.999 205.518-205.488 205.518-113.508 0-205.508-92.029-205.508-205.518S1140.31 0 1253.817 0c113.489 0 205.479 92.009 205.479 205.498z"/></svg>
      );

    case "figma":
      return (
        <svg viewBox="0 0 24 24" role="img" aria-label={name || "Figma"} className={className}>
          <path d="M5 5a3.5 3.5 0 0 1 3.5-3.5H12v7H8.5A3.5 3.5 0 0 1 5 5z" fill="#F24E1E" />
          <path d="M12 1.5h3.5a3.5 3.5 0 1 1 0 7H12v-7z" fill="#FF7262" />
          <path d="M5 12a3.5 3.5 0 0 1 3.5-3.5H12v7H8.5A3.5 3.5 0 0 1 5 12z" fill="#A259FF" />
          <circle cx="15.5" cy="12" r="3.5" fill="#1ABCFE" />
          <path d="M5 19a3.5 3.5 0 0 1 3.5-3.5H12v3.5a3.5 3.5 0 1 1-7 0z" fill="#0ACF83" />
        </svg>
      );

    case "dropbox":
      return (
        <svg viewBox="0 17.5 512 477.1" role="img" aria-label={name || "Dropbox"} className={className}>
          <path d="M150.9 17.5 0 115.3l105.1 84.5L256 105.7zM0 282l150.9 99L256 292.8l-150.9-93zm256 10.8L362.3 381 512 283.2l-103.8-83.3c0-.1-152.2 92.9-152.2 92.9m256-177.5L362.3 17.5 256 105.7l152.2 94.2zM257.2 312.2l-106.3 88.2-44.7-30.2V404l150.9 90.6L408 404v-33.8l-45.9 30.2c.2-.1-104.9-88.2-104.9-88.2" fill="#007ee5" />
        </svg>
      );

    case "box":
      return (
        <svg viewBox="0 0 512 512" role="img" aria-label={name || "Box"} className={className}><path d="m435.2 512H76.8C34.4 512 0 477.6 0 435.2V76.8C0 34.4 34.4 0 76.8 0h358.5C477.6 0 512 34.4 512 76.8v358.5c0 42.3-34.4 76.7-76.8 76.7" fill="#0071f7"/><path d="m432 331.1c4.5 6.3 3.6 14.3-1.8 18.8-6.3 4.5-15.2 3.6-19.7-1.8l-31.3-40.3-30.4 39.4c-4.5 6.3-13.4 6.3-19.7 1.8s-7.2-12.5-2.7-18.8l35.8-46.5-35.8-46.5c-4.5-6.3-2.7-15.2 2.7-19.7 6.3-4.5 15.2-2.7 19.7 2.7l30.4 40.3 31.3-38.5c4.5-6.3 12.5-7.2 19.7-2.7 6.3 4.5 6.3 13.4 1.8 19.7l-34.9 45.6zm-162.8-5.4c-23.3 0-42.1-17.9-42.1-41.2 0-22.4 18.8-41.2 42.1-41.2s42.1 18.8 42.1 41.2c-1 23.3-19.7 41.2-42.1 41.2m-123.5 0c-23.3 0-42.1-17.9-42.1-41.2 0-22.4 18.8-41.2 42.1-41.2s42.1 18.8 42.1 41.2c0 23.3-18.8 41.2-42.1 41.2m123.5-109.2c-25.9 0-49.2 14.3-60.8 35.8-11.6-21.5-34.9-35.8-61.7-35.8-16.1 0-30.4 5.4-42.1 13.4v-57.3c0-7.2-6.3-13.4-13.4-13.4-8.1 0-14.3 6.3-14.3 13.4v112.7c.9 37.6 31.3 67.1 68.9 67.1 26.8 0 50.1-15.2 61.7-36.7 11.6 21.5 34.9 36.7 60.8 36.7 38.5 0 69.8-30.4 69.8-68.9.9-36.5-30.4-67-68.9-67" fill="#fff"/></svg>
      );

    case "airtable":
      return (
        <svg viewBox="0 41.8 512 428.4" role="img" aria-label={name || "Airtable"} className={className}><path d="m228.6 47.2-190.9 79c-10.6 4.4-10.5 19.5.2 23.7l191.7 76c16.8 6.7 35.6 6.7 52.4 0l191.7-76c10.7-4.2 10.8-19.3.2-23.7L283 47.2c-17.4-7.2-37-7.2-54.4 0" style={{ fill: "#fcb400" }}/><path d="M272.8 267.5v189.9c0 9 9.1 15.2 17.5 11.9l213.6-82.9c4.9-1.9 8.1-6.6 8.1-11.9V184.6c0-9-9.1-15.2-17.5-11.9l-213.6 82.9c-4.9 1.9-8.1 6.6-8.1 11.9" style={{ fill: "#18bfff" }}/><path d="m222.9 277.3-63.4 30.6-6.4 3.1-133.8 64.1C10.8 379.2 0 373 0 363.6V185.4c0-3.4 1.7-6.4 4.1-8.6 1-1 2.1-1.8 3.2-2.4 3.2-1.9 7.8-2.4 11.6-.9l202.9 80.4c10.4 4.1 11.2 18.5 1.1 23.4" style={{ fill: "#f82b60" }}/><path d="m222.9 277.3-63.4 30.6L4.1 176.8c1-1 2.1-1.8 3.2-2.4 3.2-1.9 7.8-2.4 11.6-.9l202.9 80.4c10.4 4.1 11.2 18.5 1.1 23.4" style={{ opacity: ".29" }}/></svg>
      );

    case "hubspot":
      return (
        <svg viewBox="0 0 24 24" role="img" aria-label={name || "HubSpot"} className={className} fill="#FF7A59"><path d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z"/></svg>
      );

    case "salesforce":
      return (
        <svg viewBox="0 0 256 180" role="img" aria-label={name || "Salesforce"} className={className}>
          <path fill="#00a1e0" d="M106.553 19.651c8.248-8.594 19.731-13.924 32.43-13.924c16.883 0 31.612 9.414 39.455 23.389a54.5 54.5 0 0 1 22.3-4.74c30.449 0 55.134 24.9 55.134 55.615c0 30.719-24.685 55.62-55.134 55.62a54.7 54.7 0 0 1-10.86-1.083c-6.908 12.321-20.07 20.645-35.178 20.645a40.1 40.1 0 0 1-17.632-4.058c-7.002 16.47-23.316 28.019-42.33 28.019c-19.8 0-36.674-12.529-43.152-30.1c-2.83.602-5.763.915-8.772.915c-23.574 0-42.686-19.308-42.686-43.13a43.2 43.2 0 0 1 21.345-37.36a49.4 49.4 0 0 1-4.088-19.727C17.385 22.336 39.626.128 67.06.128c16.106 0 30.42 7.658 39.494 19.523" />
          <path fill="#fff" d="M37.17 92.956c-.16.419.058.506.11.58c.48.349.968.6 1.46.88c2.609 1.385 5.071 1.79 7.647 1.79c5.246 0 8.503-2.79 8.503-7.283v-.087c0-4.153-3.676-5.662-7.126-6.75l-.448-.147c-2.601-.845-4.845-1.573-4.845-3.286v-.09c0-1.465 1.311-2.544 3.344-2.544c2.259 0 4.94.75 6.667 1.705c0 0 .506.328.692-.164c.102-.262.976-2.615 1.068-2.87c.098-.277-.077-.481-.255-.59c-1.971-1.2-4.696-2.019-7.516-2.019l-.525.004c-4.801 0-8.153 2.9-8.153 7.057v.087c0 4.383 3.698 5.803 7.162 6.794l.558.172c2.524.775 4.7 1.442 4.7 3.22v.087c0 1.625-1.414 2.835-3.695 2.835c-.885 0-3.708-.018-6.758-1.946c-.368-.215-.583-.371-.867-.542c-.15-.095-.524-.26-.688.236zm76.8 0c-.16.419.058.506.11.58c.48.349.968.6 1.46.88c2.608 1.385 5.071 1.79 7.647 1.79c5.246 0 8.503-2.79 8.503-7.283v-.087c0-4.153-3.676-5.662-7.126-6.75l-.448-.147c-2.601-.845-4.846-1.573-4.846-3.286v-.09c0-1.465 1.312-2.544 3.345-2.544c2.259 0 4.94.75 6.667 1.705c0 0 .506.328.692-.164c.102-.262.976-2.615 1.067-2.87c.099-.277-.076-.481-.255-.59c-1.97-1.2-4.696-2.019-7.515-2.019l-.525.004c-4.802 0-8.153 2.9-8.153 7.057v.087c0 4.383 3.697 5.803 7.162 6.794l.557.172c2.525.775 4.704 1.442 4.704 3.22v.087c0 1.625-1.418 2.835-3.698 2.835a12.4 12.4 0 0 1-6.758-1.946c-.368-.215-.587-.364-.863-.542c-.095-.062-.54-.234-.693.236zm52.429-8.799c0 2.54-.474 4.54-1.406 5.953c-.922 1.4-2.317 2.08-4.263 2.08c-1.949 0-3.337-.677-4.244-2.08c-.918-1.41-1.384-3.413-1.384-5.953c0-2.535.466-4.532 1.384-5.93c.907-1.385 2.295-2.059 4.244-2.059c1.946 0 3.34.674 4.266 2.058c.93 1.4 1.403 3.396 1.403 5.931m4.379-4.707c-.43-1.453-1.1-2.735-1.993-3.803c-.893-1.071-2.022-1.93-3.363-2.557c-1.337-.623-2.918-.94-4.692-.94c-1.778 0-3.359.317-4.696.94c-1.34.626-2.47 1.486-3.366 2.557c-.889 1.071-1.56 2.354-1.993 3.803c-.426 1.447-.64 3.028-.64 4.707c0 1.68.214 3.265.64 4.707c.434 1.45 1.1 2.732 1.997 3.804a9.4 9.4 0 0 0 3.362 2.535c1.34.609 2.918.918 4.696.918c1.774 0 3.352-.31 4.692-.918a9.4 9.4 0 0 0 3.363-2.535c.893-1.068 1.563-2.35 1.993-3.804c.43-1.446.645-3.03.645-4.707c0-1.675-.215-3.26-.645-4.707m35.959 12.063c-.145-.426-.557-.266-.557-.266c-.637.244-1.315.47-2.036.583a16 16 0 0 1-2.401.171c-2.12 0-3.804-.63-5.01-1.876c-1.209-1.246-1.887-3.26-1.88-5.986c.008-2.48.606-4.346 1.68-5.767c1.068-1.413 2.692-2.138 4.86-2.138c1.807 0 3.184.207 4.627.663c0 0 .346.15.51-.303c.382-1.063.667-1.825 1.075-2.994c.116-.332-.168-.474-.27-.514c-.568-.222-1.909-.583-2.922-.736c-.947-.145-2.054-.222-3.286-.222c-1.84 0-3.479.313-4.882.94c-1.399.623-2.586 1.483-3.526 2.554s-1.654 2.353-2.131 3.803c-.474 1.446-.714 3.035-.714 4.714c0 3.632.98 6.569 2.914 8.718c1.938 2.157 4.85 3.253 8.645 3.253c2.244 0 4.547-.455 6.2-1.107c0 0 .318-.153.18-.521zm7.663-9.788c.207-1.41.597-2.583 1.198-3.497c.907-1.388 2.291-2.15 4.237-2.15c1.945 0 3.231.765 4.153 2.15c.612.914.878 2.138.983 3.497zm14.743-3.1c-.372-1.403-1.294-2.82-1.898-3.468c-.955-1.028-1.887-1.746-2.813-2.146a10.8 10.8 0 0 0-4.248-.86c-1.85 0-3.53.31-4.892.95c-1.366.642-2.514 1.516-3.414 2.606c-.9 1.085-1.577 2.379-2.007 3.847c-.434 1.46-.652 3.053-.652 4.732c0 1.709.226 3.3.674 4.732c.451 1.443 1.173 2.715 2.15 3.767c.972 1.06 2.225 1.891 3.726 2.47c1.49.576 3.3.875 5.38.871c4.281-.015 6.537-.969 7.465-1.483c.164-.09.321-.251.124-.71l-.969-2.714c-.145-.405-.557-.255-.557-.255c-1.06.393-2.568 1.1-6.084 1.093c-2.299-.004-4.004-.682-5.071-1.742c-1.097-1.085-1.632-2.68-1.727-4.932l14.824.014s.39-.007.43-.386c.014-.16.51-3.046-.441-6.386m-133.46 3.1c.211-1.41.597-2.583 1.199-3.497c.907-1.388 2.291-2.15 4.236-2.15c1.946 0 3.232.765 4.157 2.15c.609.914.875 2.138.98 3.497zm14.74-3.1c-.372-1.403-1.29-2.82-1.895-3.468c-.954-1.028-1.887-1.746-2.812-2.146a10.8 10.8 0 0 0-4.248-.86c-1.847 0-3.53.31-4.892.95c-1.367.642-2.514 1.516-3.414 2.606-.9 1.085-1.577 2.379-2.007 3.847c-.43 1.46-.652 3.053-.652 4.732c0 1.709.225 3.3.674 4.732c.451 1.443 1.173 2.715 2.149 3.767c.973 1.06 2.226 1.891 3.727 2.47c1.49.576 3.3.875 5.38.871c4.281-.015 6.536-.969 7.465-1.483c.164-.09.32-.251.124-.71l-.965-2.714c-.15-.405-.561-.255-.561-.255c-1.06.393-2.565 1.1-6.088 1.093c-2.295-.004-4-.682-5.067-1.742c-1.097-1.085-1.633-2.68-1.727-4.932l14.823.014s.39-.007.43-.386c.015-.16.51-3.046-.444-6.386M63.642 91.431c-.58-.462-.66-.579-.856-.878c-.292-.455-.441-1.104-.441-1.927c0-1.304.43-2.24 1.322-2.87c-.01.003 1.275-1.112 4.3-1.072c2.123.03 4.021.343 4.021.343v6.74h.004s-1.884.404-4.004.531c-3.017.182-4.357-.87-4.346-.867m5.898-10.415c-.601-.044-1.38-.07-2.313-.07c-1.272 0-2.5.16-3.65.47a9.5 9.5 0 0 0-3.097 1.436a7.15 7.15 0 0 0-2.15 2.444c-.524.977-.79 2.128-.79 3.417c0 1.312.225 2.452.677 3.385a6.1 6.1 0 0 0 1.935 2.317c.823.601 1.84 1.042 3.02 1.308c1.162.266 2.48.4 3.923.4c1.52 0 3.035-.123 4.503-.375a94 94 0 0 0 3.734-.721c.492-.117 1.039-.266 1.039-.266c.368-.091.338-.485.338-.485l-.007-13.555c0-2.973-.794-5.177-2.357-6.543c-1.555-1.363-3.847-2.051-6.809-2.051c-1.11 0-2.9.153-3.97.368c0 0-3.24.626-4.573 1.668c0 0-.291.182-.131.59l1.05 2.82c.13.364.484.24.484.24s.113-.043.244-.12c2.852-1.552 6.459-1.504 6.459-1.504c1.603 0 2.834.32 3.665.958c.809.619 1.22 1.555 1.22 3.53v.626c-1.275-.182-2.444-.287-2.444-.287m119.56-7.639a.4.4 0 0 0-.223-.532c-.251-.098-1.512-.364-2.485-.426c-1.861-.113-2.896.2-3.821.616c-.918.415-1.938 1.085-2.507 1.847v-1.804c0-.251-.178-.451-.426-.451h-3.8c-.247 0-.426.2-.426.451v22.11c0 .248.204.452.452.452h3.894a.45.45 0 0 0 .448-.452V84.142c0-1.482.164-2.962.492-3.89c.32-.919.758-1.654 1.297-2.183a4.55 4.55 0 0 1 1.833-1.1c.688-.211 1.45-.28 1.989-.28c.776 0 1.628.2 1.628.2c.284.033.445-.142.54-.4c.254-.678.976-2.708 1.114-3.112" />
          <path fill="#fff" d="M152.544 63.13a13 13 0 0 0-1.465-.35a11.6 11.6 0 0 0-2.014-.152c-2.682 0-4.795.757-6.277 2.251c-1.476 1.486-2.478 3.749-2.98 6.725l-.183 1.002h-3.366s-.408-.015-.495.43l-.55 3.086c-.04.291.087.477.48.477h3.276l-3.323 18.55c-.258 1.494-.557 2.722-.889 3.654c-.324.918-.64 1.607-1.034 2.11c-.38.48-.736.838-1.356 1.045c-.51.172-1.1.252-1.745.252c-.357 0-.834-.059-1.187-.131a3.5 3.5 0 0 1-.802-.26s-.382-.145-.535.238c-.12.317-.995 2.717-1.1 3.013c-.102.295.043.524.229.593c.437.153.761.255 1.355.397c.824.194 1.52.204 2.172.204c1.362 0 2.608-.193 3.639-.564c1.035-.375 1.938-1.028 2.74-1.91c.863-.954 1.406-1.952 1.923-3.318c.514-1.348.955-3.024 1.304-4.976l3.341-18.897h4.882s.411.014.495-.434l.554-3.082c.036-.295-.087-.477-.485-.477h-4.74c.026-.106.241-1.774.784-3.344c.233-.667.67-1.21 1.038-1.581a3.1 3.1 0 0 1 1.243-.773c.47-.153 1.005-.226 1.592-.226c.444 0 .885.051 1.216.12c.46.099.638.15.758.186c.485.146.55.004.645-.23l1.133-3.11c.117-.335-.171-.478-.273-.518M86.322 95.19c0 .247-.179.448-.426.448h-3.931c-.248 0-.423-.2-.423-.448V63.553c0-.247.175-.448.423-.448h3.93c.248 0 .427.2.427.448z" />
        </svg>
      );

    case "intercom":
      return (
        <svg viewBox="0 0 24 24" role="img" aria-label={name || "Intercom"} className={className} fill="#6AFDEF"><path d="M21 0H3C1.343 0 0 1.343 0 3v18c0 1.658 1.343 3 3 3h18c1.658 0 3-1.342 3-3V3c0-1.657-1.342-3-3-3zm-5.801 4.399c0-.44.36-.8.802-.8.44 0 .8.36.8.8v10.688c0 .442-.36.801-.8.801-.443 0-.802-.359-.802-.801V4.399zM11.2 3.994c0-.44.357-.799.8-.799s.8.359.8.799v11.602c0 .44-.357.8-.8.8s-.8-.36-.8-.8V3.994zm-4 .405c0-.44.359-.8.799-.8.443 0 .802.36.802.8v10.688c0 .442-.36.801-.802.801-.44 0-.799-.359-.799-.801V4.399zM3.199 6c0-.442.36-.8.802-.8.44 0 .799.358.799.8v7.195c0 .441-.359.8-.799.8-.443 0-.802-.36-.802-.8V6zM20.52 18.202c-.123.105-3.086 2.593-8.52 2.593-5.433 0-8.397-2.486-8.521-2.593-.335-.288-.375-.792-.086-1.128.285-.334.79-.375 1.125-.09.047.041 2.693 2.211 7.481 2.211 4.848 0 7.456-2.186 7.479-2.207.334-.289.839-.25 1.128.086.289.336.25.84-.086 1.128zm.281-5.007c0 .441-.36.8-.801.8-.441 0-.801-.36-.801-.8V6c0-.442.361-.8.801-.8.441 0 .801.357.801.8v7.195z"/></svg>
      );

    case "zendesk":
      return (
        <svg viewBox="0 0 1393 1055.77" role="img" aria-label={name || "Zendesk"} className={className}>
          <path fill="currentColor" d="M643.51 278.74v777H0zm0-278.74c0 177.57-143.84 321.41-321.41 321.41S0 177.57 0 0zm106 1055.77c0-177.57 143.84-321.41 321.41-321.41s321.41 143.84 321.41 321.41zm0-278.74V0H1393z" />
        </svg>
      );

    case "stripe":
      return (
        <svg viewBox="0 0 24 24" role="img" aria-label={name || "Stripe"} className={className} fill="#635BFF">
          <path d="M13.98 9.15c-2.17-.8-3.36-1.43-3.36-2.4 0-.84.68-1.31 1.9-1.31 2.23 0 4.52.86 6.09 1.63l.89-5.5C18.25.98 15.7 0 12.17 0 9.67 0 7.59.65 6.1 1.87 4.56 3.15 3.76 5 3.76 7.22c0 4.04 2.46 5.76 6.47 7.22 2.59.92 3.45 1.57 3.45 2.58 0 .98-.84 1.55-2.35 1.55-1.88 0-4.97-.92-6.99-2.11l-.9 5.56C5.18 23 8.39 24 11.71 24c2.64 0 4.84-.62 6.33-1.81 1.66-1.3 2.53-3.24 2.53-5.73 0-4.13-2.53-5.85-6.6-7.31z" />
        </svg>
      );

    case "shopify":
      return (
        <svg viewBox="0 0 24 24" role="img" aria-label={name || "Shopify"} className={className} fill="#95BF47">
          <path d="M15.34 23.98l7.21-1.56s-2.6-17.61-2.62-17.73c-.02-.12-.12-.2-.21-.2s-1.93-.13-1.93-.13-1.28-1.27-1.44-1.41a.3.3 0 0 0-.12-.08l-.92 21.11h.03zm-3.63-12.67s-.8-.43-1.77-.43c-1.45 0-1.5.9-1.5 1.14 0 1.23 3.24 1.72 3.24 4.63 0 2.3-1.44 3.76-3.4 3.76-2.36 0-3.55-1.47-3.55-1.47l.65-2.08s1.24 1.06 2.28 1.06c.67 0 .97-.54.97-.93 0-1.62-2.65-1.7-2.65-4.36 0-2.24 1.57-4.42 4.83-4.42 1.25 0 1.87.36 1.87.36l-.94 2.72h-.03zm-.54-10.48c.14 0 .27.04.4.14-.98.46-2.06 1.64-2.5 4-.66.2-1.3.4-1.9.57.8-1.79 2.05-4.7 4.27-4.7v-.01zm1.24 2.95v.13c-.76.23-1.59.49-2.4.74.47-1.78 1.34-2.65 2.09-2.97.2.5.31 1.18.31 2.1zm.54-2.23c.7.07 1.14.86 1.43 1.75-.35.12-.74.23-1.16.37v-.25c0-.76-.1-1.38-.27-1.87zm2.99 1.29c-.02 0-.06.02-.08.02s-.29.08-.71.21c-.43-1.23-1.18-2.37-2.51-2.37h-.12C12.13.21 11.67 0 11.26 0 8.16 0 6.68 3.88 6.21 5.85c-1.2.36-2.06.63-2.16.67-.68.21-.7.23-.77.87-.08.46-1.83 14.06-1.83 14.06L15.01 24l.93-21.17z" />
        </svg>
      );

    case "zapier":
      return (
        <svg viewBox="0 0 24 24" role="img" aria-label={name || "Zapier"} className={className}>
          <g stroke="#FF4F00" strokeWidth="2.8" strokeLinecap="round">
            <line x1="12" y1="12" x2="21.5" y2="12" />
            <line x1="12" y1="12" x2="2.5" y2="12" />
            <line x1="12" y1="12" x2="12" y2="21.5" />
            <line x1="12" y1="12" x2="12" y2="2.5" />
            <line x1="12" y1="12" x2="18.7" y2="18.7" />
            <line x1="12" y1="12" x2="5.3" y2="5.3" />
            <line x1="12" y1="12" x2="5.3" y2="18.7" />
            <line x1="12" y1="12" x2="18.7" y2="5.3" />
          </g>
          <circle cx="12" cy="12" r="2.2" fill="#FF4F00" />
        </svg>
      );

    case "make":
      return (
        <svg viewBox="0 0 24 24" role="img" aria-label={name || "Make"} className={className}><path d="M6.989 4.036L.062 17.818a.577.577 0 00.257.774l3.733 1.876a.577.577 0 00.775-.256L11.753 6.43a.577.577 0 00-.257-.775L7.763 3.78a.575.575 0 00-.774.257z" fill="url(#bi_make_lobe-icons-make-0-_R_0_)"></path><path d="M19.245 3.832h4.179c.318 0 .577.26.577.577v15.425a.578.578 0 01-.577.578h-4.179a.578.578 0 01-.577-.578V4.41c0-.318.259-.577.577-.577z" fill="url(#bi_make_lobe-icons-make-1-_R_0_)"></path><path d="M12.815 4.085L9.85 19.108a.576.576 0 00.453.677l4.095.826c.314.063.62-.14.681-.454l2.964-15.022a.577.577 0 00-.453-.677l-4.096-.827a.577.577 0 00-.68.454z" fill="url(#bi_make_lobe-icons-make-2-_R_0_)"></path><defs><linearGradient gradientUnits="userSpaceOnUse" id="bi_make_lobe-icons-make-0-_R_0_" x1="1.5" x2="12" y1="19.5" y2="0"><stop stopColor="#F0F"></stop><stop offset=".17" stopColor="#E90CF9"></stop><stop offset=".54" stopColor="#C023ED"></stop><stop offset=".73" stopColor="#B02DE9"></stop><stop offset="1" stopColor="#B02DE9"></stop></linearGradient><linearGradient gradientUnits="userSpaceOnUse" id="bi_make_lobe-icons-make-1-_R_0_" x1="0" x2="24" y1="24" y2="0"><stop stopColor="#B02DE9"></stop><stop offset=".02" stopColor="#B02DE9"></stop><stop offset=".8" stopColor="#6D00CC"></stop><stop offset="1" stopColor="#6D00CC"></stop></linearGradient><linearGradient gradientUnits="userSpaceOnUse" id="bi_make_lobe-icons-make-2-_R_0_" x1="0" x2="24" y1="24" y2="0"><stop stopColor="#F0F"></stop><stop offset=".02" stopColor="#F0F"></stop><stop offset=".09" stopColor="#E90CF9"></stop><stop offset=".23" stopColor="#C023ED"></stop><stop offset=".3" stopColor="#B02DE9"></stop><stop offset=".42" stopColor="#A42BE3"></stop><stop offset=".63" stopColor="#8626D5"></stop><stop offset=".85" stopColor="#6021C3"></stop><stop offset="1" stopColor="#6021C3"></stop></linearGradient></defs></svg>
      );

    case "n8n":
      return (
        <svg viewBox="0 121.3 512.1 269.6" role="img" aria-label={name || "n8n"} className={className}><path d="M458.1 229.1c-25.1 0-46.2-17.2-52.2-40.4h-61.8c-13.2 0-24.4 9.5-26.6 22.5l-2.2 13.3c-2 12.2-8.2 23.4-17.5 31.6 9.3 8.2 15.5 19.3 17.5 31.6l2.2 13.3c2.2 13 13.4 22.5 26.6 22.5h7.9c6-23.2 27.1-40.4 52.2-40.4 29.8 0 53.9 24.1 53.9 53.9s-24.1 53.9-53.9 53.9c-25.1 0-46.2-17.2-52.2-40.4h-7.9c-26.3 0-48.8-19-53.2-45l-2.2-13.3c-2.2-13-13.4-22.5-26.6-22.5h-21.4c-6 23.2-27.1 40.4-52.2 40.4s-46.2-17.2-52.2-40.4H106c-6 23.2-27.1 40.4-52.2 40.4C24.1 309.9 0 285.8 0 256s24.1-53.9 53.9-53.9c25.1 0 46.2 17.2 52.2 40.4h30.3c6-23.2 27.1-40.4 52.2-40.4s46.2 17.2 52.2 40.4h21.4c13.2 0 24.4-9.5 26.6-22.5l2.2-13.3c4.3-26 26.8-45 53.2-45H406c6-23.2 27.1-40.4 52.2-40.4 29.8 0 53.9 24.1 53.9 53.9s-24.2 53.9-54 53.9m0-27c14.9 0 26.9-12.1 26.9-26.9s-12.1-26.9-26.9-26.9-26.9 12.1-26.9 26.9 12 26.9 26.9 26.9M53.9 282.9c14.9 0 26.9-12.1 26.9-26.9s-12.1-26.9-26.9-26.9-27 12-27 26.9 12.1 26.9 27 26.9M215.6 256c0 14.9-12.1 26.9-26.9 26.9s-26.9-12.1-26.9-26.9 12.1-26.9 26.9-26.9 26.9 12 26.9 26.9m215.6 80.8c0 14.9-12.1 26.9-26.9 26.9-14.9 0-26.9-12.1-26.9-26.9s12.1-26.9 26.9-26.9 26.9 12.1 26.9 26.9" style={{ fillRule: "evenodd", clipRule: "evenodd", fill: "#ea4b71" }}/></svg>
      );

    case "higgsfield":
      return (
        <svg viewBox="0 0 512 512" role="img" aria-label={name || "Higgsfield"} className={className} fill="none">
          <rect width="512" height="512" rx="92" fill="#D1FE17" />
          <path d="M419.055 253.911L418.753 250.505C415.893 217.823 395.28 156.334 338.099 156.334C295.668 156.334 263.614 199.548 235.326 237.647C212.754 268.158 193.196 294.333 171.676 294.333C165.956 293.715 158.585 290.771 154.073 284.112C150.009 278.069 148.957 270.326 151.062 261.032C154.37 246.318 173.332 232.688 193.343 218.129C204.325 210.386 215.613 202.176 223.438 194.278C246.011 171.82 257.446 155.557 257.446 129.383C257.446 103.21 243.453 90.1964 231.716 84.6198C208.242 73.471 173.785 79.9756 151.817 99.4937C148.508 102.593 145.195 105.532 142.185 108.32C120.065 128.611 105.17 142.397 71.0117 131.861V174.298C116.304 194.899 154.375 155.557 168.821 137.437C179.954 125.512 191.691 118.541 200.421 118.541H200.874C204.787 118.696 208.095 120.246 210.506 123.034C214.419 127.683 215.924 133.104 215.169 139.142C213.513 151.845 200.723 166.71 177.249 182.974C149.712 202.025 103.669 233.931 100.055 274.046C97.3457 302.857 111.792 331.664 134.364 342.813C187.028 368.523 219.082 324.227 253.085 277.452C279.117 241.364 303.795 207.136 338.103 207.136C368.949 207.136 380.385 233.465 380.385 250.039V253.294L377.375 253.911C302.591 267.542 261.812 339.718 261.812 373.016C261.812 406.317 289.198 434.817 322.903 434.817C362.328 434.817 411.079 400.122 418.905 302.546L419.207 298.986H450.354V253.915L419.055 253.911ZM378.276 303.936C372.259 362.326 343.215 389.588 325.611 389.588C317.636 389.588 306.504 382.771 306.504 370.073C306.504 355.826 327.117 312.612 373.462 299.758L378.879 298.364L378.276 303.936Z" fill="#000000" />
        </svg>
      );

    case "wispr":
    case "wispr-flow":
      return (
        <svg viewBox="0 0 126 125" role="img" aria-label={name || "Wispr Flow"} className={className} fill="currentColor">
          <path d="M8.98429 0C4.02176 0 0 4.01378 0 8.96647V115.286C0 120.239 4.02176 124.252 8.98429 124.252C13.9468 124.252 17.9686 120.239 17.9686 115.286V8.96647C17.9686 4.01378 13.9468 0 8.98429 0Z" />
          <path d="M62.9648 20.3242C58.0022 20.3242 53.9805 24.338 53.9805 29.2907V94.1185C53.9805 99.0712 58.0022 103.085 62.9648 103.085C67.9273 103.085 71.9491 99.0712 71.9491 94.1185V29.2907C71.9491 24.338 67.9273 20.3242 62.9648 20.3242Z" />
          <path d="M35.9765 56.9089C31.0139 56.9089 26.9922 60.9227 26.9922 65.8754V102.832C26.9922 107.785 31.0139 111.798 35.9765 111.798C40.939 111.798 44.9608 107.785 44.9608 102.832V65.8754C44.9608 60.9227 40.939 56.9089 35.9765 56.9089Z" />
          <path d="M116.943 0C111.981 0 107.959 4.01378 107.959 8.96647V115.286C107.959 120.239 111.981 124.252 116.943 124.252C121.906 124.252 125.928 120.239 125.928 115.286V8.96647C125.928 4.01378 121.906 0 116.943 0Z" />
          <path d="M89.955 56.9089C84.9925 56.9089 80.9707 60.9227 80.9707 65.8754V102.832C80.9707 107.785 84.9925 111.798 89.955 111.798C94.9175 111.798 98.9393 107.785 98.9393 102.832V65.8754C98.9393 60.9227 94.9175 56.9089 89.955 56.9089Z" />
        </svg>
      );

    case "custom-mcp":
      return (
        <svg viewBox="0 0 24 24" role="img" aria-label={name || "Custom MCP Server"} className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22v-5" />
          <path d="M9 8V2" />
          <path d="M15 8V2" />
          <path d="M18 8v5a6 6 0 0 1-12 0V8Z" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 24 24" role="img" aria-label={name || id || "Integration"} className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" strokeOpacity="0.35" />
          <circle cx="12" cy="12" r="3" fill="currentColor" fillOpacity="0.2" />
        </svg>
      );
  }
}

const KNOWN_BRAND_KEYS = new Set([
  "google", "google-workspace", "gmail", "googledrive", "googlecalendar", "googledocs", "googlesheets",
  "microsoft", "outlook", "onedrive", "sharepoint", "teams",
  "atlassian", "jira", "confluence", "trello", "bitbucket",
  "github", "gitlab", "vercel", "supabase", "cloudflare", "posthog", "sentry",
  "slack", "discord", "zoom", "notion", "linear", "clickup", "asana", "figma",
  "dropbox", "box", "airtable", "hubspot", "salesforce", "intercom", "zendesk",
  "stripe", "shopify", "zapier", "make", "n8n", "higgsfield", "wispr", "wispr-flow", "custom-mcp",
]);

/**
 * Returns true if the brand has a recognized vector logo in the registry.
 */
export function hasBrandIcon(id?: string, name?: string): boolean {
  const brand = normalizeBrandKey(id, name);
  return KNOWN_BRAND_KEYS.has(brand);
}
