-- Phase C — Catalog accuracy: align DB connector descriptions & active flags with reality.
-- 1. Dual-mode DCR connectors (OAuth + Token) should not say "Paste a token to connect" only.
-- 2. Connectors missing static OAuth client secrets (asana, discord, dropbox) stay inactive
--    until their CONNECTOR_*_CLIENT_ID / CLIENT_SECRET secrets are provisioned.
-- 3. Remove Linear, Drive, and Higgsfield from custom-mcp's fallback examples now that
--    all three are first-class catalog connectors.

UPDATE public.connectors
SET
  description = CASE slug
    WHEN 'cloudflare' THEN 'Inspect and manage Workers, KV, R2, DNS and account settings through Cloudflare''s official hosted MCP server. Connect with OAuth or paste an API token.'
    WHEN 'linear' THEN 'Search issues, create and update work items, and inspect projects through Linear''s official hosted MCP server. Connect with OAuth or paste a Linear API key.'
    WHEN 'posthog' THEN 'Query product analytics, feature flags, experiments and session replays through PostHog''s official hosted MCP server. Connect with OAuth or paste a personal API key.'
    WHEN 'stripe' THEN 'Inspect balances, customers, payments and invoices through Stripe''s official hosted MCP server. Connect with OAuth or paste a restricted API key.'
    WHEN 'supabase' THEN 'Manage Supabase projects, tables, and edge functions, and run read-only SQL through Supabase''s official hosted MCP server. Connect with OAuth or paste a personal access token.'
    WHEN 'zapier' THEN 'Run Zapier workflows and connect to 8,000+ apps through Zapier''s official MCP server. Connect with OAuth or paste a Zapier connection token.'
    WHEN 'custom-mcp' THEN 'Connect any Streamable-HTTP MCP server by URL — self-hosted servers or any custom endpoint that speaks MCP. Paste the server URL and (optionally) a bearer token.'
    ELSE description
  END,
  updated_at = now()
WHERE slug IN ('cloudflare', 'linear', 'posthog', 'stripe', 'supabase', 'zapier', 'custom-mcp');

UPDATE public.connectors
SET
  is_active = false,
  updated_at = now()
WHERE slug IN ('asana', 'discord', 'dropbox');
