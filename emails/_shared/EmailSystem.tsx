/**
 * Noska Email Design System (React Email)
 *
 * Anti-slop checklist (required for every template):
 * 1. Monochrome first: paper (#f7f6f2), surface (#ffffff), near-black ink (#111110).
 *    No indigo, no purple, no blue buttons, no gradients, no coloured blobs.
 * 2. One idea per email: 3-second clarity — what happened, what to do, one black pill CTA.
 *    Any second idea uses SecondaryBlock with a single text link (never a second button).
 * 3. Real data shown like data: DataRows / LineItems / TicketStrip with tabular numerals
 *    and written-out dates ("1 Dec 2026"), never bare ISO strings.
 * 4. Plain headlines: no emoji in headlines, no "Welcome to the family!", no filler.
 * 5. Honest footer: Noska + why you received this + the one relevant manage/unsubscribe link.
 * 6. Dark-mode & 360px safe: explicit color-scheme + dark-mode overrides, no pure black/white.
 */
import * as React from "react";
import {
  Html,
  Head,
  Preview,
  Body,
  Container,
  Section,
  Text,
  Button,
  Hr,
  Img,
  Link,
  Row,
  Column,
} from "@react-email/components";

export const NOSKA_LOGO_URL = "https://www.noska.me/logo.png";

export const EMAIL_COLORS = {
  paper: "#f7f6f2",
  surface: "#ffffff",
  surfaceAlt: "#faf9f5",
  ink: "#111110",
  inkBody: "#3d3c38",
  inkMuted: "#6b6963",
  border: "#e5e3dc",
  pillBg: "#111110",
  pillText: "#ffffff",
} as const;

export const TYPE_SCALE = {
  display: {
    fontSize: "24px",
    fontWeight: "600",
    lineHeight: "1.25",
    letterSpacing: "-0.02em",
    color: EMAIL_COLORS.ink,
    margin: "0 0 14px 0",
  } satisfies React.CSSProperties,
  body: {
    fontSize: "15px",
    fontWeight: "400",
    lineHeight: "1.6",
    color: EMAIL_COLORS.inkBody,
    margin: "0 0 14px 0",
  } satisfies React.CSSProperties,
  small: {
    fontSize: "12px",
    fontWeight: "400",
    lineHeight: "1.5",
    color: EMAIL_COLORS.inkMuted,
    margin: "0",
  } satisfies React.CSSProperties,
} as const;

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

interface EmailShellProps {
  preview: string;
  headline: string;
  eyebrow?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  ctaNote?: string;
  footerReason: string;
  footerLinkLabel?: string;
  footerLinkUrl?: string;
  children: React.ReactNode;
}

export function EmailShell({
  preview,
  headline,
  eyebrow,
  ctaLabel,
  ctaUrl,
  ctaNote,
  footerReason,
  footerLinkLabel,
  footerLinkUrl,
  children,
}: EmailShellProps) {
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <style>{`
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
        `}</style>
      </Head>
      <Preview>{preview}</Preview>
      <Body
        className="noska-body"
        style={{
          backgroundColor: EMAIL_COLORS.paper,
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
          margin: 0,
          padding: 0,
          color: EMAIL_COLORS.ink,
        }}
      >
        <Container
          className="noska-container"
          style={{ maxWidth: "540px", margin: "0 auto", padding: "32px 16px" }}
        >
          <Section
            className="noska-card"
            style={{
              backgroundColor: EMAIL_COLORS.surface,
              border: `1px solid ${EMAIL_COLORS.border}`,
              borderRadius: "16px",
              padding: "36px 32px",
            }}
          >
            <Section style={{ marginBottom: "24px" }}>
              <Row>
                <Column style={{ width: "36px", verticalAlign: "middle" }}>
                  <Img
                    src={NOSKA_LOGO_URL}
                    alt="Noska"
                    width="28"
                    height="28"
                    style={{ display: "block", borderRadius: "6px" }}
                  />
                </Column>
                <Column style={{ verticalAlign: "middle" }}>
                  <Text
                    className="noska-muted"
                    style={{
                      ...TYPE_SCALE.small,
                      fontWeight: "600",
                      letterSpacing: "0.04em",
                      textTransform: "uppercase",
                    }}
                  >
                    {eyebrow || "Noska"}
                  </Text>
                </Column>
              </Row>
            </Section>

            <Text className="noska-ink" style={TYPE_SCALE.display}>
              {headline}
            </Text>

            {children}

            {ctaLabel && ctaUrl && (
              <Section style={{ marginTop: "24px", marginBottom: ctaNote ? "10px" : "4px" }}>
                <Button
                  href={ctaUrl}
                  className="noska-pill"
                  style={{
                    backgroundColor: EMAIL_COLORS.pillBg,
                    color: EMAIL_COLORS.pillText,
                    borderRadius: "9999px",
                    padding: "12px 24px",
                    fontSize: "14px",
                    fontWeight: "600",
                    textDecoration: "none",
                    display: "inline-block",
                  }}
                >
                  {ctaLabel}
                </Button>
              </Section>
            )}

            {ctaNote && (
              <Text className="noska-muted" style={{ ...TYPE_SCALE.small, marginTop: "6px" }}>
                {ctaNote}
              </Text>
            )}

            <ReceiptFooter
              reason={footerReason}
              linkLabel={footerLinkLabel}
              linkUrl={footerLinkUrl}
            />
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export function DataRows({
  rows,
}: {
  rows: Array<{ label: string; value: string }>;
}) {
  return (
    <Section
      className="noska-surface-alt"
      style={{
        backgroundColor: EMAIL_COLORS.surfaceAlt,
        border: `1px solid ${EMAIL_COLORS.border}`,
        borderRadius: "12px",
        padding: "4px 16px",
        margin: "18px 0",
      }}
    >
      {rows.map((row, idx) => (
        <Row
          key={row.label}
          style={{
            borderBottom: idx < rows.length - 1 ? `1px solid ${EMAIL_COLORS.border}` : "none",
            padding: "10px 0",
          }}
        >
          <Column style={{ width: "42%", verticalAlign: "top" }}>
            <Text className="noska-muted" style={TYPE_SCALE.small}>
              {row.label}
            </Text>
          </Column>
          <Column style={{ width: "58%", textAlign: "right", verticalAlign: "top" }}>
            <Text
              className="noska-ink"
              style={{
                ...TYPE_SCALE.small,
                color: EMAIL_COLORS.ink,
                fontWeight: "500",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {row.value}
            </Text>
          </Column>
        </Row>
      ))}
    </Section>
  );
}

export function TicketStrip({
  label,
  value,
  metaRows,
}: {
  label: string;
  value: string;
  metaRows?: Array<{ label: string; value: string }>;
}) {
  return (
    <Section
      className="noska-surface-alt"
      style={{
        backgroundColor: EMAIL_COLORS.surfaceAlt,
        border: `1px solid ${EMAIL_COLORS.border}`,
        borderRadius: "12px",
        padding: "20px 18px",
        margin: "18px 0",
        textAlign: "center",
      }}
    >
      <Text
        className="noska-muted"
        style={{
          ...TYPE_SCALE.small,
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          marginBottom: "8px",
        }}
      >
        {label}
      </Text>
      <Text
        className="noska-ink"
        style={{
          fontSize: "28px",
          fontWeight: "600",
          letterSpacing: "0.18em",
          lineHeight: "1.2",
          color: EMAIL_COLORS.ink,
          fontVariantNumeric: "tabular-nums",
          margin: "0",
        }}
      >
        {value}
      </Text>
      {metaRows && metaRows.length > 0 && (
        <>
          <Hr
            className="noska-hr"
            style={{
              border: "none",
              borderTop: `1px dashed ${EMAIL_COLORS.border}`,
              margin: "16px 0 12px 0",
            }}
          />
          {metaRows.map((row) => (
            <Row key={row.label} style={{ padding: "4px 0" }}>
              <Column style={{ width: "45%", textAlign: "left" }}>
                <Text className="noska-muted" style={TYPE_SCALE.small}>
                  {row.label}
                </Text>
              </Column>
              <Column style={{ width: "55%", textAlign: "right" }}>
                <Text
                  className="noska-ink"
                  style={{
                    ...TYPE_SCALE.small,
                    color: EMAIL_COLORS.ink,
                    fontWeight: "500",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {row.value}
                </Text>
              </Column>
            </Row>
          ))}
        </>
      )}
    </Section>
  );
}

export function SecondaryBlock({
  title,
  body,
  linkLabel,
  linkUrl,
}: {
  title: string;
  body: string;
  linkLabel: string;
  linkUrl: string;
}) {
  return (
    <Section
      className="noska-surface-alt"
      style={{
        backgroundColor: EMAIL_COLORS.surfaceAlt,
        border: `1px solid ${EMAIL_COLORS.border}`,
        borderRadius: "12px",
        padding: "16px 18px",
        marginTop: "22px",
      }}
    >
      <Text
        className="noska-ink"
        style={{ ...TYPE_SCALE.body, fontWeight: "600", fontSize: "14px", margin: "0 0 4px 0" }}
      >
        {title}
      </Text>
      <Text className="noska-muted" style={{ ...TYPE_SCALE.small, fontSize: "13px", margin: "0 0 8px 0" }}>
        {body}
      </Text>
      <Link
        href={linkUrl}
        className="noska-ink"
        style={{
          fontSize: "13px",
          fontWeight: "600",
          color: EMAIL_COLORS.ink,
          textDecoration: "underline",
        }}
      >
        {linkLabel}
      </Link>
    </Section>
  );
}

export function LineItems({
  items,
  totalLabel = "Total",
  totalValue,
}: {
  items: Array<{ description: string; qty?: string; rate?: string; amount: string }>;
  totalLabel?: string;
  totalValue: string;
}) {
  return (
    <Section
      className="noska-surface-alt"
      style={{
        backgroundColor: EMAIL_COLORS.surfaceAlt,
        border: `1px solid ${EMAIL_COLORS.border}`,
        borderRadius: "12px",
        padding: "12px 16px",
        margin: "18px 0",
      }}
    >
      <Row style={{ borderBottom: `1px solid ${EMAIL_COLORS.border}`, paddingBottom: "8px" }}>
        <Column style={{ width: "55%" }}>
          <Text className="noska-muted" style={{ ...TYPE_SCALE.small, fontWeight: "600" }}>
            Description
          </Text>
        </Column>
        <Column style={{ width: "15%", textAlign: "right" }}>
          <Text className="noska-muted" style={{ ...TYPE_SCALE.small, fontWeight: "600" }}>
            Qty
          </Text>
        </Column>
        <Column style={{ width: "30%", textAlign: "right" }}>
          <Text className="noska-muted" style={{ ...TYPE_SCALE.small, fontWeight: "600" }}>
            Amount
          </Text>
        </Column>
      </Row>
      {items.map((item, idx) => (
        <Row
          key={`${item.description}-${idx}`}
          style={{ borderBottom: `1px solid ${EMAIL_COLORS.border}`, padding: "10px 0" }}
        >
          <Column style={{ width: "55%" }}>
            <Text className="noska-ink" style={{ ...TYPE_SCALE.small, color: EMAIL_COLORS.ink }}>
              {item.description}
            </Text>
          </Column>
          <Column style={{ width: "15%", textAlign: "right" }}>
            <Text className="noska-muted" style={{ ...TYPE_SCALE.small, fontVariantNumeric: "tabular-nums" }}>
              {item.qty ?? "1"}
            </Text>
          </Column>
          <Column style={{ width: "30%", textAlign: "right" }}>
            <Text
              className="noska-ink"
              style={{
                ...TYPE_SCALE.small,
                color: EMAIL_COLORS.ink,
                fontWeight: "500",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {item.amount}
            </Text>
          </Column>
        </Row>
      ))}
      <Row style={{ paddingTop: "10px" }}>
        <Column style={{ width: "70%" }}>
          <Text className="noska-ink" style={{ ...TYPE_SCALE.small, fontWeight: "600", color: EMAIL_COLORS.ink }}>
            {totalLabel}
          </Text>
        </Column>
        <Column style={{ width: "30%", textAlign: "right" }}>
          <Text
            className="noska-ink"
            style={{
              ...TYPE_SCALE.small,
              fontWeight: "600",
              color: EMAIL_COLORS.ink,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {totalValue}
          </Text>
        </Column>
      </Row>
    </Section>
  );
}

export function ReceiptFooter({
  reason,
  linkLabel,
  linkUrl,
}: {
  reason: string;
  linkLabel?: string;
  linkUrl?: string;
}) {
  return (
    <>
      <Hr
        className="noska-hr"
        style={{
          border: "none",
          borderTop: `1px solid ${EMAIL_COLORS.border}`,
          margin: "28px 0 18px 0",
        }}
      />
      <Text className="noska-muted" style={TYPE_SCALE.small}>
        Noska — {reason}
        {linkLabel && linkUrl ? (
          <>
            {" "}
            <Link
              href={linkUrl}
              className="noska-muted"
              style={{ color: EMAIL_COLORS.inkMuted, textDecoration: "underline" }}
            >
              {linkLabel}
            </Link>
          </>
        ) : null}
      </Text>
    </>
  );
}
