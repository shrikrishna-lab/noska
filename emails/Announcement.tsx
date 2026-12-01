import * as React from "react";
import { Text } from "@react-email/components";
import { EmailShell, TYPE_SCALE } from "./_shared/EmailSystem";

export interface AnnouncementProps {
  title: string;
  message: string;
  ctaLabel?: string;
  ctaUrl?: string;
  recipientName?: string;
}

export default function Announcement({
  title,
  message,
  ctaLabel,
  ctaUrl,
  recipientName,
}: AnnouncementProps) {
  return (
    <EmailShell
      preview={title}
      eyebrow="Announcement"
      headline={title}
      ctaLabel={ctaLabel}
      ctaUrl={ctaUrl}
      footerReason="You're receiving this product update because you use Noska."
      footerLinkLabel="Manage notifications"
      footerLinkUrl="https://www.noska.me/settings"
    >
      {recipientName && <Text style={TYPE_SCALE.body}>Hi {recipientName},</Text>}
      <Text style={TYPE_SCALE.body}>{message}</Text>
    </EmailShell>
  );
}
