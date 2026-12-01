import * as React from "react";
import { Text, Link } from "@react-email/components";
import { EmailShell, TYPE_SCALE, EMAIL_COLORS } from "./_shared/EmailSystem";

export interface WaitlistRejectedProps {
  name: string;
}

export default function WaitlistRejected({ name }: WaitlistRejectedProps) {
  return (
    <EmailShell
      preview="An update on your Noska waitlist request"
      eyebrow="Waitlist update"
      headline="We can't offer access just yet"
      footerReason="You're receiving this because you joined the Noska waitlist."
    >
      <Text style={TYPE_SCALE.body}>
        Hi {name}, thank you for requesting access to Noska. We're onboarding in small batches and aren't able to open a seat for you right now.
      </Text>
      <Text style={TYPE_SCALE.body}>
        You can{" "}
        <Link
          href="https://www.noska.me/launch"
          style={{ color: EMAIL_COLORS.ink, fontWeight: "600", textDecoration: "underline" }}
        >
          rejoin the waitlist or follow our public launch
        </Link>{" "}
        as new spots open up.
      </Text>
    </EmailShell>
  );
}
