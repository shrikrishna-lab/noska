-- Restore full Google Calendar MCP scopes (calendar list, free/busy, and events
-- read/write) so calendarmcp.googleapis.com/mcp/v1 authorizes list_calendars,
-- suggest_time, list_events, create_event, update_event, delete_event, and search_events.

UPDATE public.connectors
SET
  default_scopes = ARRAY[
    'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
    'https://www.googleapis.com/auth/calendar.events.freebusy',
    'https://www.googleapis.com/auth/calendar.events'
  ],
  updated_at = now()
WHERE slug = 'google-calendar';
