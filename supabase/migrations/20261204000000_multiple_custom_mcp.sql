-- Allow multiple live connections per connector when scoped by distinct
-- server_url_override (e.g. multiple Custom MCP Server endpoints), while
-- preserving the one-live-connection-per-user rule for named connectors
-- where server_url_override is NULL / empty.
-- Also add optional per-connection icon_url (validated as https:// SVG URL).

drop index if exists public.uq_user_connections_active;

create unique index if not exists uq_user_connections_active
  on public.user_connections (user_id, connector_id, coalesce(server_url_override, ''))
  where status <> 'revoked';

alter table public.user_connections
  add column if not exists icon_url text;
