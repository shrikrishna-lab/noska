-- Seed Wispr Flow as a first-class OAuth 2.1 + DCR MCP connector.
-- Official hosted MCP server: https://api.wisprflow.ai/connect/mcp (no trailing slash).
-- OAuth discovery verified via https://api.wisprflow.ai/.well-known/oauth-protected-resource
-- and https://mcp-auth.wisprflow.com/.well-known/oauth-authorization-server.

INSERT INTO public.connectors (
  slug,
  name,
  description,
  auth_modes,
  default_scopes,
  mcp_server_url,
  oauth_config,
  is_active
)
VALUES (
  'wispr-flow',
  'Wispr Flow',
  'Read Wispr Notetaker meetings, transcripts, summaries, tasks, Scratchpad notes, and calendar events via Wispr''s official MCP server. Included in Wispr Free; requires Notetaker (Mac/Windows) and SSO sign-in (Google, Apple, Microsoft, or enterprise SSO).',
  ARRAY['oauth']::text[],
  ARRAY['openid', 'offline_access', 'email', 'profile']::text[],
  'https://api.wisprflow.ai/connect/mcp',
  jsonb_build_object(
    'authorization_endpoint', 'https://mcp-auth.wisprflow.com/oauth2/authorize',
    'token_endpoint', 'https://mcp-auth.wisprflow.com/oauth2/token',
    'registration_endpoint', 'https://mcp-auth.wisprflow.com/oauth2/register',
    'revocation_endpoint', 'https://mcp-auth.wisprflow.com/oauth2/revoke'
  ),
  true
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  auth_modes = EXCLUDED.auth_modes,
  default_scopes = EXCLUDED.default_scopes,
  mcp_server_url = EXCLUDED.mcp_server_url,
  oauth_config = COALESCE(public.connectors.oauth_config, '{}'::jsonb) || EXCLUDED.oauth_config,
  is_active = true,
  updated_at = now();
