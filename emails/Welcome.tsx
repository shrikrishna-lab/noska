import * as React from "react";
import { Text, Link, Section } from "@react-email/components";
import { EmailShell, SecondaryBlock, TYPE_SCALE, EMAIL_COLORS } from "./_shared/EmailSystem";

export interface WelcomeProps {
  name: string;
  workspaceName?: string;
}

export default function Welcome({ name, workspaceName = "My Workspace" }: WelcomeProps) {
  return (
    <EmailShell
      preview={`Your workspace ${workspaceName} is ready`}
      eyebrow="Welcome"
      headline={`${workspaceName} is ready`}
      ctaLabel="Open Noska"
      ctaUrl="https://www.noska.me/my-workspace"
      footerReason="You're receiving this because you created a Noska account."
      footerLinkLabel="Manage notifications"
      footerLinkUrl="https://www.noska.me/settings"
    >
      <Text style={TYPE_SCALE.body}>
        Hi {name}, your workspace is set up. Three places to start:
      </Text>
      <Section style={{ margin: "12px 0 8px 0" }}>
        <Text style={{ ...TYPE_SCALE.body, margin: "0 0 8px 0" }}>
          1.{" "}
          <Link href="https://www.noska.me/my-workspace?new=page" style={{ color: EMAIL_COLORS.ink, textDecoration: "underline" }}>
            Create your first page
          </Link>{" "}
          with blocks, tasks, or a database.
        </Text>
        <Text style={{ ...TYPE_SCALE.body, margin: "0 0 8px 0" }}>
          2.{" "}
          <Link href="https://www.noska.me/my-workspace?share=1" style={{ color: EMAIL_COLORS.ink, textDecoration: "underline" }}>
            Invite a teammate
          </Link>{" "}
          with view, comment, or edit access.
        </Text>
        <Text style={{ ...TYPE_SCALE.body, margin: "0" }}>
          3.{" "}
          <Link href="https://www.noska.me/templates" style={{ color: EMAIL_COLORS.ink, textDecoration: "underline" }}>
            Try a starter kit
          </Link>{" "}
          to scaffold notes, projects, or wikis in one click.
        </Text>
      </Section>
      <SecondaryBlock
        title="While you settle in..."
        body="Explore the Thought Graph to see how your pages, tasks, and references connect across your workspace."
        linkLabel="Open Thought Graph"
        linkUrl="https://www.noska.me/my-workspace?view=graph"
      />
    </EmailShell>
  );
}
