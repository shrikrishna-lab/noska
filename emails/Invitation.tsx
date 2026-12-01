import * as React from "react";
import { Text } from "@react-email/components";
import { EmailShell, DataRows, TYPE_SCALE } from "./_shared/EmailSystem";

export interface InvitationProps {
  inviterName: string;
  workspaceName: string;
  inviteLink: string;
  role?: string;
}

export default function Invitation({
  inviterName,
  workspaceName,
  inviteLink,
  role = "Member",
}: InvitationProps) {
  return (
    <EmailShell
      preview={`${inviterName} invited you to ${workspaceName}`}
      eyebrow="Workspace invitation"
      headline={`${inviterName} invited you to ${workspaceName}`}
      ctaLabel="Accept invite"
      ctaUrl={inviteLink}
      ctaNote="You'll join the workspace once you accept. Nothing is shared until you do."
      footerReason="If you weren't expecting this invitation, ignore this email — no account is created."
    >
      <Text style={TYPE_SCALE.body}>
        You have been invited to collaborate in {workspaceName} on Noska.
      </Text>
      <DataRows
        rows={[
          { label: "Invited by", value: inviterName },
          { label: "Workspace", value: workspaceName },
          { label: "Role", value: role },
        ]}
      />
    </EmailShell>
  );
}
