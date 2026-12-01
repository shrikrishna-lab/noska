import * as React from "react";
import { Text } from "@react-email/components";
import { EmailShell, TicketStrip, TYPE_SCALE } from "./_shared/EmailSystem";

export interface VerifyEmailProps {
  name: string;
  verificationLink: string;
  verificationCode?: string;
}

export default function VerifyEmail({
  name,
  verificationLink,
  verificationCode,
}: VerifyEmailProps) {
  const displayCode = verificationCode || "VERIFY";
  return (
    <EmailShell
      preview="Verify your email address for Noska"
      eyebrow="Email verification"
      headline="Verify your email address"
      ctaLabel="Verify email"
      ctaUrl={verificationLink}
      footerReason="If you didn't ask for this verification, you can safely ignore this email."
    >
      <Text style={TYPE_SCALE.body}>
        Hi {name}, confirm your email address to finish setting up your Noska account.
      </Text>
      <TicketStrip
        label="Verification code"
        value={displayCode}
        metaRows={[
          { label: "Expires in", value: "15 minutes" },
          { label: "Account", value: name },
        ]}
      />
    </EmailShell>
  );
}
