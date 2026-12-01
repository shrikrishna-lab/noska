import * as React from "react";
import { Text } from "@react-email/components";
import { EmailShell, TicketStrip, DataRows, TYPE_SCALE } from "./_shared/EmailSystem";

export interface WaitlistApprovedProps {
  name: string;
  inviteCode: string;
}

export default function WaitlistApproved({ name, inviteCode }: WaitlistApprovedProps) {
  const inviteUrl = `https://www.noska.me/invite/${inviteCode}`;
  return (
    <EmailShell
      preview="Your invite to Noska is ready."
      eyebrow="Waitlist"
      headline="You're in"
      ctaLabel="Open Noska"
      ctaUrl={inviteUrl}
      ctaNote={`Or enter your invite code at https://www.noska.me/code`}
      footerReason="If you didn't request access to Noska, ignore this email."
    >
      <Text style={TYPE_SCALE.body}>
        Hi {name}, your waitlist request has been approved. Use the invite code below to activate your workspace.
      </Text>
      <TicketStrip label="Invite code" value={inviteCode} />
      <DataRows
        rows={[
          { label: "Status", value: "Approved" },
          { label: "Workspace", value: "Ready to claim" },
          { label: "Invite link", value: `/invite/${inviteCode}` },
        ]}
      />
    </EmailShell>
  );
}
