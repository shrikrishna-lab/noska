import * as React from "react";
import { Text, Link } from "@react-email/components";
import { EmailShell, DataRows, TYPE_SCALE, EMAIL_COLORS, formatEmailDate } from "./_shared/EmailSystem";

export interface PasswordChangedProps {
  name: string;
  changedAt?: string | Date;
}

export default function PasswordChanged({ name, changedAt }: PasswordChangedProps) {
  const when = formatEmailDate(changedAt);
  return (
    <EmailShell
      preview="Your Noska password was changed"
      eyebrow="Security notice"
      headline="Your password was changed"
      footerReason="This is a mandatory security notice for your Noska account."
    >
      <Text style={TYPE_SCALE.body}>
        Hi {name}, the password for your Noska account was updated.
      </Text>
      <DataRows
        rows={[
          { label: "Account", value: name },
          { label: "Event", value: "Password updated" },
          { label: "Date", value: when },
        ]}
      />
      <Text style={TYPE_SCALE.body}>
        If this wasn't you,{" "}
        <Link
          href="https://www.noska.me/support"
          style={{ color: EMAIL_COLORS.ink, fontWeight: "600", textDecoration: "underline" }}
        >
          reset your password and contact support
        </Link>{" "}
        right away.
      </Text>
    </EmailShell>
  );
}
