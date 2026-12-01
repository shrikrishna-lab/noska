/**
 * Noska Widget Platform — Action & Automation Widgets.
 * Powered by reusable ActionPrimitive; every action executes a real operation.
 */
import React from "react";
import { Sparkles, RefreshCw, Plus, FilePlus2 } from "lucide-react";
import { ActionPrimitive, type ActionItem } from "../primitives/ActionPrimitive";
import { ProviderSyncManager } from "../providers/syncManager";
import type { WidgetProps } from "../types";

export function ActionButtonsWidget({ size, ctx }: WidgetProps) {
  const actions: ActionItem[] = [
    {
      id: "act-sync-cache",
      label: "Resync Connected Data",
      description: "Refresh GitHub, Google & workspace cache",
      actionType: "provider_action",
      icon: RefreshCw,
    },
    {
      id: "act-ai-digest",
      label: "Ask Noska AI",
      description: "Open AI assistant for workspace",
      actionType: "ai_prompt",
      icon: Sparkles,
    },
    {
      id: "act-task",
      label: "Create New Task",
      description: "Add a todo block to workspace",
      actionType: "create_record",
      icon: Plus,
    },
    {
      id: "act-page",
      label: "Create New Page",
      description: "Start a fresh blank page",
      actionType: "create_record",
      icon: FilePlus2,
    },
  ];

  return (
    <ActionPrimitive
      title="Quick Workspace Actions"
      actions={actions}
      size={size}
      onExecute={async (act) => {
        if (act.id === "act-sync-cache") {
          await ProviderSyncManager.refreshAll();
          ctx.actions.onToast?.("Connected data synchronized");
        } else if (act.id === "act-ai-digest") {
          ctx.actions.onAI();
        } else if (act.id === "act-task") {
          ctx.actions.onNew("todo");
        } else if (act.id === "act-page") {
          ctx.actions.onNew("page");
        }
      }}
    />
  );
}
