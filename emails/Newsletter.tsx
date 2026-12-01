import * as React from "react";
import { Text, Link, Section } from "@react-email/components";
import { EmailShell, SecondaryBlock, TYPE_SCALE, EMAIL_COLORS } from "./_shared/EmailSystem";

export interface NewsletterProps {
  title: string;
  previewText: string;
  sections: Array<{ heading: string; body: string; ctaLabel?: string; ctaUrl?: string }>;
  unsubscribeLink: string;
}

export default function Newsletter({
  title,
  previewText,
  sections,
  unsubscribeLink,
}: NewsletterProps) {
  const [lead, second, ...rest] = sections;
  return (
    <EmailShell
      preview={previewText}
      eyebrow="Noska Dispatch"
      headline={title}
      ctaLabel={lead?.ctaLabel}
      ctaUrl={lead?.ctaUrl}
      footerReason="You're receiving this because you subscribed to Noska updates."
      footerLinkLabel="Unsubscribe"
      footerLinkUrl={unsubscribeLink}
    >
      {lead && (
        <Section style={{ marginBottom: "8px" }}>
          <Text style={{ ...TYPE_SCALE.body, fontWeight: "600", color: EMAIL_COLORS.ink, marginBottom: "6px" }}>
            {lead.heading}
          </Text>
          <Text style={TYPE_SCALE.body}>{lead.body}</Text>
        </Section>
      )}
      {second && (
        <SecondaryBlock
          title={second.heading}
          body={second.body}
          linkLabel={second.ctaLabel || "Read more"}
          linkUrl={second.ctaUrl || "https://www.noska.me"}
        />
      )}
      {rest.map((section, idx) => (
        <Section key={`${section.heading}-${idx}`} style={{ marginTop: "18px" }}>
          <Text style={{ ...TYPE_SCALE.body, fontWeight: "600", color: EMAIL_COLORS.ink, marginBottom: "4px" }}>
            {section.heading}
          </Text>
          <Text style={TYPE_SCALE.body}>{section.body}</Text>
          {section.ctaLabel && section.ctaUrl && (
            <Link
              href={section.ctaUrl}
              style={{ color: EMAIL_COLORS.ink, fontSize: "13px", fontWeight: "600", textDecoration: "underline" }}
            >
              {section.ctaLabel}
            </Link>
          )}
        </Section>
      ))}
    </EmailShell>
  );
}
