-- Point Higgsfield connector at the official hosted MCP server with OAuth 2.1 + DCR
-- while preserving the 'token' auth mode for the BYOK REST video lane.

UPDATE public.connectors
SET
  description = 'Generate images, videos, and Soul characters through Higgsfield''s official MCP server (plan credits) or BYOK REST API (prepaid USD).',
  mcp_server_url = 'https://mcp.higgsfield.ai/mcp',
  oauth_config = jsonb_build_object(
    'authorization_endpoint', 'https://mcp.higgsfield.ai/oauth2/authorize',
    'token_endpoint', 'https://mcp.higgsfield.ai/oauth2/token',
    'registration_endpoint', 'https://mcp.higgsfield.ai/oauth2/register'
  ),
  default_scopes = ARRAY['openid', 'email', 'offline_access'],
  auth_modes = ARRAY['oauth', 'token'],
  is_active = true,
  updated_at = now()
WHERE slug = 'higgsfield';
